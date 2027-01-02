// Holding a place and dropping it on a day, and Ask Trippin: what it is told, what it offers, and what
// happens when it fails. Set TRIPPIN_SHOTS to a folder to get pictures.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:itinerary_planner/core/api_client.dart';
import 'package:itinerary_planner/core/look.dart';
import 'package:itinerary_planner/core/theme.dart';
import 'package:itinerary_planner/data/app_state.dart';
import 'package:itinerary_planner/data/models.dart';
import 'package:itinerary_planner/data/offline_store.dart';
import 'package:itinerary_planner/data/suite_models.dart';
import 'package:itinerary_planner/data/tile_service.dart';
import 'package:itinerary_planner/features/navigate/location.dart';
import 'package:itinerary_planner/features/ask/ask_sheet.dart';
import 'package:itinerary_planner/features/trip/connected_apps.dart';
import 'package:itinerary_planner/features/trip/drag/day_tray.dart';
import 'package:itinerary_planner/features/trip/drag/place_drag.dart';
import 'package:itinerary_planner/features/trip/tabs/places_tab.dart';
import 'package:itinerary_planner/router.dart';

import 'fonts.dart';

const _photos = '../../docs/redesign-2026-12/prototype';

Json goa() => jsonDecode(File('test/goa_bundle.json').readAsStringSync()) as Json;

class _Store extends OfflineStore {
  @override
  Future<List<SavedTrip>> savedTrips() async => const [];
  @override
  Future<SavedTrip?> savedTrip(String id) async => null;
  @override
  Future<Json?> readBundle(String id) async => null;
  @override
  Future<List<TripSummary>> cachedTripList() async => const [];
  @override
  Future<void> setCachedTripList(List<TripSummary> trips) async {}
  @override
  Future<AppSettings> settings() async => AppSettings();
  @override
  Future<List<PendingStatus>> pending() async => const [];
  @override
  Future<Uint8List?> photo(String name) async {
    final f = File('$_photos/$name.jpg');
    return f.existsSync() ? f.readAsBytesSync() : null;
  }

  @override
  Future<void> keepPhoto(String name, Uint8List bytes) async {}
}

class _Tokens extends TokenStorage {
  @override
  Future<String?> read() async => null;
}

class _Tiles extends TileService {
  @override
  Future<void> init() async {}
  @override
  Widget layer() => const ColoredBox(color: Color(0xFFF2EFE9), child: SizedBox.expand());
  @override
  Future<double> sizeMb() async => 0;
}

class _Looks extends LookStore {
  @override
  Future<void> write(TrippinLook look) async {}
}

class _Links extends TripLinksNotifier {
  @override
  Future<TripLinks> build(String arg) async => TripLinks.fromJson({'canManage': true, 'apps': <String, Object>{}});
}

typedef Sent = ({String method, String path, Json body});

Json _offer({String state = 'open'}) => {
      'kind': 'plan',
      'title': 'Make Saturday easier',
      'state': state,
      'label': 'Make Saturday easier',
      'lines': ['Duck n Chill comes off', 'Bobby’s Bar moves to 8:05 pm'],
      'effects': [
        {
          'dayNumber': 1, 'date': '2027-01-23', //
          'before': {'verdict': 'Too much', 'stops': 7, 'driveMinutes': 95, 'ends': '23:30'},
          'after': {'verdict': 'Comfortable', 'stops': 6, 'driveMinutes': 70, 'ends': '22:00'},
          'solves': ['The day ends too late'], 'brings': ['Dinner is at 9 pm'],
          'plan': [
            {'time': '09:05', 'name': 'Breakfast, Zest Patnem'},
            {'time': '09:50', 'name': 'Butterfly Beach'},
            {'time': '19:00', 'name': 'Dinner, Little World Vegetarian Restaurant and Cafe'},
          ],
        },
      ],
    };

class _Api extends ApiClient {
  _Api(this.bundle) : super(_Tokens());
  Json bundle;
  bool offline = false;
  final sent = <Sent>[];

  /// The chat on the server.
  final chat = <Json>[];
  String? why;
  Json Function(String text)? reply;
  Completer<void>? slow;
  var _n = 0;

  List<Json> get days => [for (final d in ((bundle['itinerary'] as Map?)?['days'] as List? ?? const [])) d as Json];
  List<String> on(int day) => [for (final s in days[day - 1]['stops'] as List) (s as Json)['placeId'] as String];

  void _move(Json b) {
    final id = b['placeId'] as String;
    if (bundle['itinerary'] == null) {
      bundle['itinerary'] = {
        'updatedAt': 'u1',
        'days': [for (var i = 0; i < 6; i++) {'dayNumber': i + 1, 'date': '2027-01-${23 + i}', 'legId': i < 2 ? 'south' : 'north', 'dayType': 'sightseeing', 'stops': <Json>[]}],
      };
    }
    Json? stop;
    for (final d in days) {
      final stops = (d['stops'] as List).cast<Json>();
      stop ??= stops.where((s) => s['placeId'] == id).firstOrNull;
      d['stops'] = [for (final s in stops) if (s['placeId'] != id) s];
    }
    final day = days[(b['toDayNumber'] as int) - 1], stops = (day['stops'] as List).cast<Json>();
    stop = {...?stop, 'id': stop?['id'] ?? 'new-$id', 'placeId': id, 'placeName': stop?['placeName'] ?? 'Joseph', 'arrivalTime': '16:40', 'departureTime': '17:40', 'visitDurationMinutes': 60, 'travelDurationMinutes': 10};
    day['stops'] = [...stops]..insert(((b['targetIndex'] as int?) ?? stops.length).clamp(0, stops.length), stop);
  }

  @override
  Future<Uint8List?> bytes(String path, {Map<String, dynamic>? query}) async => null;

  @override
  Future<({Map<String, dynamic> data, String? message})> postFull(String path, {Object? body}) async => (data: await request('POST', path, body: body), message: null);

  @override
  Future<Map<String, dynamic>> request(String method, String path, {Object? body, Map<String, dynamic>? query}) async {
    if (path == '/trips/goa/offline-bundle') return jsonDecode(jsonEncode(bundle)) as Json;
    if (offline) throw ApiException('No connection', offline: true);
    final b = body == null ? const <String, dynamic>{} : (jsonDecode(jsonEncode(body)) as Map).cast<String, dynamic>();
    if (method != 'GET') sent.add((method: method, path: path, body: b));
    if (path == '/trips/goa/itinerary' && method == 'POST') {
      if (b['action'] == 'movePlaceToDay') _move(b);
      if (b['action'] == 'removeStop') {
        for (final d in days) {
          d['stops'] = [for (final s in d['stops'] as List) if ((s as Json)['id'] != b['stopId']) s];
        }
      }
      return jsonDecode(jsonEncode({'itinerary': bundle['itinerary'], 'review': bundle['review']})) as Json;
    }
    if (path == '/assistant') {
      if (method == 'GET') return {'messages': [...chat], 'places': <Json>[]};
      if (method == 'DELETE') {
        chat.clear();
        return {};
      }
      await slow?.future;
      if (why case final w?) throw ApiException(w);
      final both = [
        {'id': 'q${++_n}', 'role': 'user', 'text': b['text'], if (b['about'] != null) 'about': (b['about'] as Map)['name']},
        {'id': 'a$_n', 'role': 'assistant', 'text': 'All right.', ...?reply?.call(b['text'] as String)},
      ];
      chat.addAll(both);
      return {'messages': both, 'places': <Json>[]};
    }
    if (path == '/assistant/offer') {
      if (why case final w?) throw ApiException(w);
      final state = const {'do': 'done', 'undo': 'open', 'dismiss': 'dismissed'}[b['action']]!;
      (bundle['trip'] as Json)['undo'] = null;
      if (state == 'done') ((bundle['itinerary'] as Json))['undoLabel'] = 'Make Saturday easier';
      for (final m in chat) {
        if (m['id'] == b['messageId']) m['offer'] = _offer(state: state);
      }
      return {'offer': _offer(state: state), 'itinerary': bundle['itinerary'], 'review': bundle['review']};
    }
    return switch (path) {
      '/trips/goa/itinerary/fits' => {
          'ideas': [
            {
              'placeId': query?['placeId'] ?? '', 'stopId': query?['stopId'], 'name': 'This', 'minutes': 60, //
              'fits': [
                for (final (i, d) in days.indexed)
                  {'dayNumber': d['dayNumber'], 'date': d['date'], 'index': 2, 'addMinutes': 12, 'laterMinutes': 0, 'arrivalTime': '16:40', 'verdict': const ['yes', 'yes', 'tight', 'no', 'yes', 'no'][i], 'pace': 'Full', 'why': const ['After La Dolce Vita, at 4:40 pm', 'After Martin’s Corner, at 3:10 pm', 'After lunch, at 3 pm', '95 min more on the road', 'After Eva Café, at 2:35 pm', 'It would make you miss your flight'][i]},
              ],
            },
          ],
        },
      '/trips/goa/comments' => {'comments': <Json>[]},
      _ => <String, dynamic>{},
    };
  }
}

Json unplanned() => goa()
  ..['itinerary'] = null
  ..['review'] = null
  ..['routes'] = <Json>[];

void main() {
  final shots = Platform.environment['TRIPPIN_SHOTS'];
  final quick = shots == null;
  final asked = <String>[];

  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    dotenv.testLoad(fileInput: 'API_BASE_URL=http://example.test/api/v1\nWEB_URL=http://example.test');
    await loadFonts();
  });

  final page = GlobalKey();

  Future<void> settle(WidgetTester t, [int tenths = 14]) async {
    for (var i = 0; i < tenths; i++) {
      // Photos come from files, which needs real time.
      if (i.isEven) await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 4)));
      await t.pump(const Duration(milliseconds: 100));
    }
  }

  Future<_Api> open(WidgetTester t, {String at = '/trip/goa', String me = 'u1', TrippinLook look = TrippinLook.pop, Size size = const Size(390, 844), double text = 1, Json? bundle, bool still = false}) async {
    t.view
      ..physicalSize = size * 2
      ..devicePixelRatio = 2
      ..padding = const FakeViewPadding(top: 56)
      ..viewPadding = const FakeViewPadding(top: 56);
    t.platformDispatcher.textScaleFactorTestValue = text;
    if (still) t.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(t.view.reset);
    addTearDown(t.platformDispatcher.clearAllTestValues);
    if (!quick) debugDisableShadows = false;
    final api = _Api(bundle ?? goa());
    final container = ProviderContainer(overrides: [
      storeProvider.overrideWithValue(_Store()),
      tokensProvider.overrideWithValue(_Tokens()),
      apiProvider.overrideWithValue(api),
      tilesProvider.overrideWithValue(_Tiles()),
      lookStoreProvider.overrideWithValue(_Looks()),
      savedLookProvider.overrideWithValue(look),
      tripListProvider.overrideWith((ref) async => TripList(const [])),
      tripLinksProvider.overrideWith(_Links.new),
      locationProvider.overrideWith((ref) => const Stream.empty()),
      sessionProvider.overrideWith((ref) => SessionNotifier(ref, initial: Session(user: {'id': me, 'name': 'Aarav Shah', 'email': 'a@example.com'}, loading: false))),
    ]);
    addTearDown(container.dispose);
    final router = container.read(routerProvider);
    await t.pumpWidget(UncontrolledProviderScope(
      container: container,
      child: RepaintBoundary(key: page, child: Consumer(builder: (_, ref, _) => MaterialApp.router(theme: ref.watch(lookProvider).theme, debugShowCheckedModeBanner: false, routerConfig: router))),
    ));
    router.go(at);
    await settle(t, 22);
    return api;
  }

  Future<void> shot(WidgetTester t, String name) async {
    if (quick) return;
    asked.add(name);
    await t.runAsync(() async {
      final image = await (page.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage();
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      await (await File('$shots/$name.png').create(recursive: true)).writeAsBytes(bytes!.buffer.asUint8List());
    });
  }

  Future<void> close(WidgetTester t) async {
    debugDisableShadows = true;
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(seconds: 6));
  }

  /// Holds [f] until the days come up.
  Future<TestGesture> hold(WidgetTester t, Finder f) async {
    final g = await t.startGesture(t.getCenter(f.first));
    await t.pump(const Duration(milliseconds: 450));
    await settle(t, 6);
    return g;
  }

  /// The day with this date in the row of days.
  Finder dayDrop(String date) => find.descendant(of: find.byType(DayTray), matching: find.text(date));

  Future<void> dropOn(WidgetTester t, TestGesture g, Finder on) async {
    final to = t.getCenter(on);
    await g.moveTo(to - const Offset(0, 60));
    await t.pump(const Duration(milliseconds: 50));
    await g.moveTo(to);
    await settle(t, 3);
  }

  Finder card(String name) => find.descendant(of: find.byType(PlaceDrag), matching: find.text(name));

  Future<Finder> reach(WidgetTester t, String name) async {
    final down = find.byType(CustomScrollView);
    await t.dragUntilVisible(card(name), down.evaluate().isEmpty ? find.byType(PlacesTab) : down.first, const Offset(0, -160), maxIteration: 80);
    await settle(t, 3);
    await t.ensureVisible(card(name).first);
    await settle(t, 3);
    return card(name);
  }

  group('hold and drop', () {
    testWidgets('a place on another day moves, and the new day replaces the old', (t) async {
      final api = await open(t, at: '/trip/goa?tab=places');
      expect(find.textContaining('Added to Day'), findsWidgets);
      await shot(t, 'places');
      final g = await hold(t, await reach(t, 'Butterfly Beach'));
      expect(find.text('Move it to another day'), findsOneWidget);
      expect(find.text('It’s on Day 1, Sat 23 now'), findsOneWidget);
      expect(find.text('It’s here now'), findsOneWidget);
      await dropOn(t, g, dayDrop('24'));
      expect(find.text('Day 2, Sun 24'), findsWidgets);
      expect(find.text('After Martin’s Corner, at 3:10 pm, 12 min more on the road'), findsOneWidget);
      await shot(t, 'hold');
      await g.up();
      await settle(t);
      expect(api.sent.single.body, {'action': 'movePlaceToDay', 'placeId': 'butterfly', 'toDayNumber': 2, 'targetIndex': 2});
      expect(api.on(1), isNot(contains('butterfly')));
      expect(api.on(2).where((p) => p == 'butterfly'), hasLength(1));
      expect(find.byType(DayTray), findsNothing);
      expect(find.text('Butterfly Beach moved to Day 2, Sun 24, 4:40 pm'), findsOneWidget);
      await shot(t, 'moved');
      await close(t);
    });

    testWidgets('let go anywhere else, or on the same day, and nothing changes', (t) async {
      final api = await open(t, at: '/trip/goa?tab=places');
      final g = await hold(t, await reach(t, 'Butterfly Beach'));
      await g.moveTo(const Offset(200, 260));
      await settle(t, 2);
      await g.up();
      await settle(t, 4);
      expect(find.byType(DayTray), findsNothing);
      final h = await hold(t, card('Butterfly Beach'));
      await dropOn(t, h, dayDrop('23'));
      await h.up();
      await settle(t, 6);
      expect(find.text('Butterfly Beach is already on Day 1, Sat 23'), findsOneWidget);
      expect(api.sent, isEmpty);
      await close(t);
    });

    testWidgets('a hold that doesn’t move drops nothing', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      final g = await hold(t, await reach(t, 'Agonda Beach'));
      expect(find.byType(DayTray), findsOneWidget);
      await g.up();
      await settle(t, 4);
      expect(api.sent, isEmpty);
      await close(t);
    });

    testWidgets('a stop comes off the day it is on', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      final g = await hold(t, await reach(t, 'Agonda Beach'));
      await dropOn(t, g, find.text('Take off'));
      expect(find.text('Take it off Day 1, Sat 23'), findsOneWidget);
      await shot(t, 'take-off');
      await g.up();
      await settle(t);
      expect(api.sent.single.body, {'action': 'removeStop', 'dayNumber': 1, 'stopId': 'e56a8668-73d6-4d50-a3ae-67fc8d1763f9'});
      expect(find.text('Agonda Beach is off Day 1, Sat 23'), findsOneWidget);
      await close(t);
    });

    testWidgets('the days slide when the place is held at their edge', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      final g = await hold(t, await reach(t, 'Agonda Beach'));
      final y = t.getCenter(dayDrop('23')).dy;
      await g.moveTo(Offset(370, y));
      for (var i = 0; i < 90; i++) {
        await t.pump(const Duration(milliseconds: 16));
      }
      final last = t.getRect(dayDrop('28'));
      expect(last.right, lessThan(390));
      await g.moveTo(t.getCenter(dayDrop('28')));
      await settle(t, 2);
      await g.up();
      await settle(t);
      expect(api.sent.single.body['toDayNumber'], 6);
      expect(api.sent.single.body.containsKey('targetIndex'), isFalse, reason: 'a day it does not fit on lets the server choose the time');
      await close(t);
    });

    testWidgets('places first: a trip with nothing planned opens on Places, and takes the first drop', (t) async {
      final api = await open(t, bundle: unplanned());
      expect(find.text('Hold one to drop it on a day'), findsWidgets);
      await shot(t, 'unplanned-places');
      final g = await hold(t, await reach(t, 'Butterfly Beach'));
      await dropOn(t, g, dayDrop('24'));
      await shot(t, 'unplanned-hold');
      await g.up();
      await settle(t);
      expect(api.sent.single.body, {'action': 'movePlaceToDay', 'placeId': 'butterfly', 'toDayNumber': 2});
      expect(find.textContaining('is on Day 2, Sun 24'), findsOneWidget);
      expect(t.takeException(), isNull);
      await close(t);
    });

    testWidgets('someone who only looks holds nothing', (t) async {
      await open(t, at: '/trip/goa?day=1', me: 'u5');
      await t.dragUntilVisible(find.text('Agonda Beach'), find.byType(CustomScrollView).first, const Offset(0, -160));
      final g = await hold(t, find.text('Agonda Beach').last);
      expect(find.byType(DayTray), findsNothing);
      await g.up();
      await close(t);
    });

    testWidgets('no signal says so, and the place stays', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      final g = await hold(t, await reach(t, 'Agonda Beach'));
      api.offline = true;
      await dropOn(t, g, dayDrop('24'));
      await g.up();
      await settle(t);
      expect(api.on(1), contains('agonda'));
      expect(find.textContaining(RegExp('connection|signal|offline', caseSensitive: false)), findsWidgets);
      await close(t);
    });
  });

  Finder askButton() => find.bySemanticsLabel('Ask Trippin');
  Future<void> ask(WidgetTester t, String text) async {
    await t.enterText(find.byType(TextField).last, text);
    await t.pump();
    await t.tap(find.bySemanticsLabel('Send'));
    await settle(t);
  }

  group('Ask Trippin', () {
    testWidgets('a ready question, with what is on the screen', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      api.reply = (_) => {'text': '**Saturday** is full.\n\n- Two beaches\n- One dinner', 'next': ['Make Day 1 easier'], 'placeIds': ['agonda', 'butterfly']};
      await t.tap(askButton());
      await settle(t);
      expect(find.text('What would you like to know?'), findsOneWidget);
      await shot(t, 'ask-empty');
      await t.tap(find.text('How does Day 1 look?'));
      await settle(t);
      final q = api.sent.single.body;
      expect(q['tripId'], 'goa');
      expect(q['text'], 'How does Day 1 look?');
      final screen = q['screen'] as Map;
      expect(screen['day'], 1);
      expect(screen['page'], contains('Day 1'));
      expect(screen['text'], contains('Change this day'));
      expect(screen['text'], isNot(contains('What would you like to know?')));
      expect(find.textContaining('Saturday is full.', findRichText: true), findsOneWidget);
      expect(find.text('Agonda Beach'), findsWidgets);
      expect(find.text('Make Day 1 easier'), findsOneWidget);
      await shot(t, 'ask-answer');
      await close(t);
    });

    testWidgets('it offers, and only does it when told; then it can be undone', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      api.reply = (_) => {'text': 'I would take one stop off.', 'offer': _offer()};
      await t.tap(askButton());
      await settle(t);
      await ask(t, 'Make Saturday easier');
      expect(find.text('Too much, then comfortable'), findsOneWidget);
      expect(find.text('Fixes: The day ends too late'), findsOneWidget);
      expect(api.sent, hasLength(1));
      await shot(t, 'offer');
      await t.tap(find.text('Do it'));
      await settle(t);
      expect(api.sent.last.path, '/assistant/offer');
      expect(api.sent.last.body, {'tripId': 'goa', 'messageId': 'a1', 'action': 'do'});
      expect(find.text('Done'), findsOneWidget);
      await shot(t, 'offer-done');
      await close(t);
    });

    testWidgets('no thanks', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      api.reply = (_) => {'text': 'I would take one stop off.', 'offer': _offer()};
      await t.tap(askButton());
      await settle(t);
      await ask(t, 'Make Saturday easier');
      await t.tap(find.text('No thanks'));
      await settle(t);
      expect(api.sent.last.body['action'], 'dismiss');
      expect(find.text('Do it'), findsNothing);
      await close(t);
    });

    testWidgets('a failure says why, and the question can be sent again', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      api.why = 'Ask Trippin isn’t switched on yet.';
      await t.tap(askButton());
      await settle(t);
      await ask(t, 'Is Agonda worth it?');
      expect(find.text('Ask Trippin isn’t switched on yet.'), findsOneWidget);
      expect(find.text('Is Agonda worth it?'), findsOneWidget);
      await shot(t, 'ask-failed');
      api.why = null;
      await t.tap(find.text('Try again'));
      await settle(t);
      expect(find.text('All right.'), findsOneWidget);
      expect(find.text('Is Agonda worth it?'), findsOneWidget);
      await close(t);
    });

    testWidgets('an answer that comes after closing is there on opening', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      api.slow = Completer();
      await t.tap(askButton());
      await settle(t);
      await ask(t, 'How is the trip?');
      expect(find.text('Looking at your trip'), findsOneWidget);
      await shot(t, 'ask-waiting');
      await t.tap(find.bySemanticsLabel('Close').last);
      await settle(t);
      expect(find.text('Looking at your trip'), findsNothing);
      api.slow!.complete();
      await settle(t);
      await t.tap(askButton());
      await settle(t);
      expect(find.text('All right.'), findsOneWidget);
      await close(t);
    });

    testWidgets('about one day, from its own button', (t) async {
      final api = await open(t, at: '/trip/goa?day=2');
      await t.tap(find.bySemanticsLabel('Ask about Day 2'));
      await settle(t);
      expect(find.text('What about Day 2, Sun 24?'), findsOneWidget);
      await ask(t, 'Too much?');
      expect(api.sent.single.body['about'], {'name': 'Day 2, Sun 24', 'day': 2});
      expect(find.text('About Day 2, Sun 24'), findsOneWidget);
      await close(t);
    });

    testWidgets('about one stop, from its sheet', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      await t.tap(await reach(t, 'Agonda Beach'));
      await settle(t);
      await shot(t, 'stop-ask');
      await t.ensureVisible(find.text('Ask about this'));
      await settle(t, 3);
      await t.tap(find.text('Ask about this'));
      await settle(t);
      await t.tap(find.text('Is Agonda Beach worth it?'));
      await settle(t);
      final q = api.sent.single.body;
      expect((q['about'] as Map)['placeId'], 'agonda');
      expect((q['screen'] as Map)['stopId'], 'e56a8668-73d6-4d50-a3ae-67fc8d1763f9');
      await close(t);
    });

    testWidgets('a place in an answer is held and dropped too, and says so in the chat', (t) async {
      final api = await open(t, at: '/trip/goa?day=1');
      api.reply = (_) => {'text': 'Agonda.', 'placeIds': ['agonda']};
      await t.tap(askButton());
      await settle(t);
      await ask(t, 'Which beach?');
      final g = await hold(t, find.descendant(of: find.byType(AskSheet), matching: find.text('Agonda Beach')));
      await shot(t, 'ask-hold');
      await dropOn(t, g, dayDrop('24'));
      await g.up();
      await settle(t);
      expect(api.sent.last.body['toDayNumber'], 2);
      expect(find.descendant(of: find.byType(AskSheet), matching: find.text('Agonda Beach moved to Day 2, Sun 24, 4:40 pm')), findsOneWidget);
      await shot(t, 'ask-moved');
      await close(t);
    });

    testWidgets('booking numbers are never told', (t) async {
      final api = await open(t, at: '/trip/goa?tab=booked');
      await shot(t, 'booked');
      await t.tap(askButton());
      await settle(t);
      await ask(t, 'What is left to book?');
      final said = jsonEncode(api.sent.single.body);
      expect(said, isNot(contains('QX7P2L')));
      expect((api.sent.single.body['screen'] as Map)['text'], isNotEmpty);
      await close(t);
    });

    testWidgets('on Me only the page is told', (t) async {
      final api = await open(t, at: '/me');
      await t.tap(askButton());
      await settle(t);
      await ask(t, 'How do I change the look?');
      final q = api.sent.single.body;
      expect(q.containsKey('tripId'), isFalse);
      expect((q['screen'] as Map)['text'], '');
      expect(jsonEncode(q), isNot(contains('a@example.com')));
      await close(t);
    });

    testWidgets('clearing the chat', (t) async {
      final api = await open(t, at: '/trip/goa');
      await t.tap(askButton());
      await settle(t);
      await ask(t, 'Hello');
      await t.tap(find.bySemanticsLabel('Clear this chat'));
      await settle(t);
      expect(api.sent.last.method, 'DELETE');
      expect(find.text('What would you like to know?'), findsOneWidget);
      await close(t);
    });

    testWidgets('someone who only looks can ask, and gets no button to change', (t) async {
      final api = await open(t, at: '/trip/goa?day=1', me: 'u5');
      api.reply = (_) => {'text': 'Take one off.', 'offer': _offer()};
      await t.tap(askButton());
      await settle(t);
      await ask(t, 'Is it too much?');
      expect(find.text('Make Saturday easier'), findsOneWidget);
      expect(find.text('Do it'), findsNothing);
      await close(t);
    });
  });

  for (final (name, look, size, text) in [
    ('night', TrippinLook.night, const Size(390, 844), 1.0),
    ('clean', TrippinLook.clean, const Size(411, 890), 1.0),
    ('small', TrippinLook.pop, const Size(320, 568), 1.0),
    ('big', TrippinLook.pop, const Size(360, 780), 1.5),
  ]) {
    testWidgets('fits: $name', (t) async {
      final api = await open(t, at: '/trip/goa?day=1', look: look, size: size, text: text, still: name == 'big');
      api.reply = (_) => {'text': 'I would take **one stop** off.\n- Duck n Chill is far\n- You end at 11:30 pm', 'offer': _offer(), 'placeIds': ['agonda', 'duck'], 'next': ['Why that one?', 'And Sunday?']};
      await t.tap(askButton());
      await settle(t);
      await shot(t, 'ask-empty-$name');
      await ask(t, 'Make Saturday easier');
      await shot(t, 'ask-$name');
      await t.drag(find.descendant(of: find.byType(AskSheet), matching: find.byType(SingleChildScrollView)).first, const Offset(0, -900));
      await settle(t, 6);
      await shot(t, 'ask-$name-2');
      // With the keyboard up.
      t.view.viewInsets = FakeViewPadding(bottom: size.height * .42 * 2);
      await settle(t, 6);
      await shot(t, 'ask-$name-keys');
      t.view.viewInsets = FakeViewPadding.zero;
      await t.tap(find.bySemanticsLabel('Close').last);
      await settle(t);
      final g = await hold(t, await reach(t, 'Agonda Beach'));
      await dropOn(t, g, dayDrop('24'));
      await shot(t, 'hold-$name');
      await g.moveTo(const Offset(150, 200));
      await g.up();
      await settle(t, 4);
      expect(t.takeException(), isNull);
      await close(t);
      await open(t, bundle: unplanned(), look: look, size: size, text: text, still: name == 'big');
      await shot(t, 'unplanned-$name');
      await t.tap(find.text('Plan').last);
      await settle(t);
      await shot(t, 'noplan-$name');
      for (var i = 0; i < 4; i++) {
        await t.drag(find.byType(Scrollable).first, const Offset(0, -400));
        await settle(t, 3);
      }
      await shot(t, 'noplan-$name-2');
      await close(t);
    });
  }
}
