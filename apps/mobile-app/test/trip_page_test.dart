// The trip page with a plan the server really made: the whole trip, each day, the sheets, dragging,
// looking only, and no signal. Set TRIPPIN_SHOTS to a folder to get pictures of all of it.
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
import 'package:itinerary_planner/features/trip/connected_apps.dart';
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

class _Api extends ApiClient {
  _Api(this.bundle) : super(_Tokens());
  Json bundle;
  bool offline = false;
  final sent = <Sent>[];

  List<Json> get days => [for (final d in (bundle['itinerary'] as Json)['days'] as List) d as Json];

  @override
  Future<Uint8List?> bytes(String path, {Map<String, dynamic>? query}) async => null;

  @override
  Future<({Map<String, dynamic> data, String? message})> postFull(String path, {Object? body}) async => (data: await request('POST', path, body: body), message: null);

  @override
  Future<Map<String, dynamic>> request(String method, String path, {Object? body, Map<String, dynamic>? query}) async {
    if (path == '/trips/goa/offline-bundle') return bundle;
    if (offline) throw ApiException('No connection', offline: true);
    final b = body == null ? const <String, dynamic>{} : (jsonDecode(jsonEncode(body)) as Map).cast<String, dynamic>();
    if (method != 'GET') sent.add((method: method, path: path, body: b));
    final fits = [
      for (final (i, d) in days.indexed)
        {'dayNumber': d['dayNumber'], 'date': d['date'], 'index': 2, 'addMinutes': const [12, 25, 48, 95, 8, 60][i], 'laterMinutes': 0, 'arrivalTime': '16:40', 'verdict': const ['yes', 'yes', 'tight', 'no', 'yes', 'no'][i], 'pace': const ['Full', 'Comfortable', 'Full', 'Too much', 'Comfortable', 'Full'][i], 'why': const ['After La Dolce Vita, at 4:40 pm', 'After Martin’s Corner, at 3:10 pm', 'After lunch, at 3 pm', '95 min more on the road', 'After Eva Café, at 2:35 pm', 'It would make you miss your flight'][i]},
    ];
    if (path == '/trips/goa/itinerary' && method == 'POST') {
      if (b['action'] == 'reorder') {
        final n = b['dayNumber'], ids = (b['stopIds'] as List).cast<String>();
        for (final d in days) {
          if (d['dayNumber'] != n) continue;
          final stops = {for (final s in d['stops'] as List) (s as Json)['id'] as String: s};
          d['stops'] = [for (final id in ids) stops[id]!];
        }
      }
      return {'itinerary': bundle['itinerary'], 'review': bundle['review']};
    }
    return switch (path) {
      '/trips/goa/itinerary/fits' => {
          'ideas': [
            {'placeId': query?['placeId'] ?? '', 'stopId': query?['stopId'], 'name': 'This', 'minutes': 60, 'fits': fits},
            for (final id in ['ashwem', 'reis', 'patnem']) {'placeId': id, 'name': const {'ashwem': 'Ashwem Beach', 'reis': 'Reis Magos Fort', 'patnem': 'Patnem Beach'}[id], 'category': 'Beach', 'rating': 4.5, 'minutes': 75, 'fits': fits},
          ].skip(query?['insteadOf'] == null && query?.isEmpty == false ? 0 : 1).toList(),
        },
      '/trips/goa/itinerary/change-preview' => {
          'possible': true,
          'notes': [
            {'kind': 'removed', 'text': 'Duck n Chill comes off'},
            {'kind': 'moved', 'text': 'Bobby’s Bar moves to 8:05 pm'},
          ],
          'day': days.first,
          'before': ((bundle['review'] as Json)['days'] as List).first,
          'after': {...((bundle['review'] as Json)['days'] as List).first as Json, 'verdict': 'Comfortable', 'visits': 6, 'endMin': 1320},
        },
      '/trips/goa/itinerary/meal-suggestions' => {'suggestions': <Json>[]},
      '/trips/goa/comments' => {
          'comments': [
            {'id': 'm1', 'targetType': 'stop', 'targetId': '', 'userId': 'u3', 'userName': 'Kabir Rao', 'text': 'We are recreating the DCH shot. Non-negotiable.', 'createdAt': '2026-12-30T10:00:00.000Z'},
          ],
        },
      '/trips/goa/share' => {'trip': bundle['trip'], 'shareUrl': 'https://example.test/s/abc'},
      _ => <String, dynamic>{},
    };
  }
}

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

  Finder scroller() => find.byType(CustomScrollView);

  testWidgets('the whole trip, then a day, then back', (t) async {
    await open(t);
    expect(find.text('Goa, the slow way'), findsOneWidget);
    expect(find.text('23 to 28 January, five of you'), findsOneWidget);
    await shot(t, 'trip');
    await t.drag(scroller(), const Offset(0, -520));
    await settle(t);
    await shot(t, 'trip-2');
    await t.drag(scroller(), const Offset(0, -700));
    await settle(t);
    await shot(t, 'trip-3');
    await t.drag(scroller(), const Offset(0, -900));
    await settle(t);
    await shot(t, 'trip-4');
    await t.drag(scroller(), const Offset(0, 4000));
    await settle(t);
    await t.tap(find.text('23').first);
    await settle(t, 20);
    expect(find.textContaining('stops'), findsWidgets);
    expect(find.text('Butterfly Beach'), findsWidgets);
    await shot(t, 'day1');
    // Back goes to the whole trip before it leaves.
    await t.binding.handlePopRoute();
    await settle(t);
    expect(find.text('Goa, the slow way'), findsOneWidget);
    expect(find.text('Change this day'), findsNothing);
    await close(t);
  });

  for (var n = 1; n <= 6; n++) {
    testWidgets('day $n reads from top to bottom', (t) async {
      final api = await open(t, at: '/trip/goa?day=$n');
      await shot(t, 'day$n-a');
      final stops = (api.days[n - 1]['stops'] as List).cast<Json>();
      for (var i = 1; i < 6; i++) {
        await t.drag(scroller(), const Offset(0, -480));
        await settle(t, 8);
        if (n < 4 || n == 6) await shot(t, 'day$n-${'abcdef'[i]}');
      }
      final last = stops.last;
      if (last['stopType'] == 'return') expect(find.text((last['placeName'] as String).replaceFirst('Return', 'Back')), findsOneWidget);
      if (n == 6) {
        expect(find.text('Flight home'), findsOneWidget);
        expect(find.textContaining('Leave for the airport by 5:10 pm'), findsOneWidget);
      }
      await close(t);
    });
  }

  testWidgets('a stop opens, and moves to another day', (t) async {
    final api = await open(t, at: '/trip/goa?day=1');
    await t.dragUntilVisible(find.text('Butterfly Beach'), find.byType(CustomScrollView).first, const Offset(0, -120));
    await settle(t, 6);
    await t.tap(find.text('Butterfly Beach').last);
    await settle(t);
    await shot(t, 'stop');
    await t.tap(find.text('Other day'));
    await settle(t);
    await shot(t, 'move');
    await t.tap(find.textContaining('Sun 24').last);
    await settle(t);
    expect(api.sent.last.body['action'], 'moveStop');
    expect(api.sent.last.body['toDayNumber'], 2);
    await close(t);
  });

  testWidgets('changing a day shows what happens first', (t) async {
    final api = await open(t, at: '/trip/goa?day=1');
    await t.tap(find.text('Change this day'));
    await settle(t);
    await shot(t, 'change');
    await t.tap(find.text('Fewer stops'));
    await settle(t);
    await shot(t, 'change-2');
    expect(api.sent, isEmpty);
    expect(find.text('Duck n Chill comes off'), findsOneWidget);
    await close(t);
  });

  testWidgets('adding a stop offers what fits', (t) async {
    await open(t, at: '/trip/goa?day=1');
    await t.tap(find.text('Add a stop'));
    await settle(t);
    await shot(t, 'add');
    expect(find.text('Ashwem Beach'), findsOneWidget);
    await close(t);
  });

  testWidgets('dragging a stop sends the new order', (t) async {
    final api = await open(t, at: '/trip/goa?day=1', size: const Size(390, 1500));
    final ids = [for (final s in api.days.first['stops'] as List) (s as Json)['id'] as String];
    final grip = find.bySemanticsLabel(RegExp('^Drag to move')).at(1);
    final g = await t.startGesture(t.getCenter(grip));
    await t.pump(const Duration(milliseconds: 100));
    for (var i = 0; i < 12; i++) {
      await g.moveBy(const Offset(0, 22));
      await t.pump(const Duration(milliseconds: 30));
    }
    await shot(t, 'drag');
    await g.up();
    await settle(t);
    final sent = api.sent.single.body;
    expect(sent['action'], 'reorder');
    expect(sent['stopIds'], isNot(ids));
    expect((sent['stopIds'] as List).toSet(), ids.toSet());
    await shot(t, 'drag-2');
    await close(t);
  });

  testWidgets('more: a link to look at, and the plan as a message', (t) async {
    final copied = <String>[];
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') copied.add((call.arguments as Map)['text'] as String);
      return null;
    });
    await open(t);
    await t.tap(find.bySemanticsLabel('Share and trip options').first);
    await settle(t);
    await shot(t, 'more');
    await t.tap(find.text('Copy for WhatsApp'));
    await settle(t);
    expect(copied.single, startsWith('*Goa, the slow way*\n23 to 28 January\n\n*Saturday'));
    expect(copied.single, contains('4:40 pm  Agonda Beach'));
    await t.tap(find.bySemanticsLabel('Share and trip options').first);
    await settle(t);
    await t.tap(find.text('Copy a view-only link'));
    await settle(t);
    expect(copied.last, 'https://example.test/s/abc');
    await close(t);
  });

  testWidgets('someone who only looks sees no way to change it', (t) async {
    await open(t, at: '/trip/goa?day=1', me: 'u5');
    expect(find.text('Change this day'), findsNothing);
    expect(find.text('Add a stop'), findsNothing);
    expect(find.bySemanticsLabel(RegExp('^Drag to move')), findsNothing);
    await t.tap(find.bySemanticsLabel('Share and trip options').first);
    await settle(t);
    expect(find.text('Copy a view-only link'), findsNothing);
    expect(find.text('Copy for WhatsApp'), findsOneWidget);
    await close(t);
  });

  testWidgets('a change with no signal says so and changes nothing', (t) async {
    final api = await open(t, at: '/trip/goa?day=1');
    api.offline = true;
    await t.tap(find.bySemanticsLabel(RegExp('^Undo:')).first);
    await settle(t, 6);
    expect(find.textContaining(RegExp('connection|signal|offline', caseSensitive: false)), findsWidgets);
    await close(t);
  });

  testWidgets('no plan yet', (t) async {
    await open(t, bundle: goa()..['itinerary'] = null..['review'] = null..['routes'] = <Json>[]);
    await shot(t, 'noplan');
    expect(t.takeException(), isNull);
    await close(t);
  });

  testWidgets('the big map', (t) async {
    await open(t, at: '/trip/goa/map?day=2');
    await shot(t, 'map-day');
    await t.tap(find.text('26').first);
    await settle(t);
    await shot(t, 'map-day4');
    await close(t);
    await open(t, at: '/trip/goa/map');
    await shot(t, 'map');
    await close(t);
  });

  testWidgets('an older link to a day opens that day', (t) async {
    await open(t, at: '/trip/goa/day/2');
    expect(find.text('Change this day'), findsOneWidget);
    await close(t);
  });

  for (final tab in ['places', 'booked', 'crew', 'pack']) {
    testWidgets('the $tab tab opens', (t) async {
      await open(t, at: '/trip/goa?tab=$tab');
      await shot(t, 'tab-$tab');
      expect(t.takeException(), isNull);
      await close(t);
    });
  }

  // Nothing overflows: every look, small phones, big letters, no animations.
  for (final (name, look, size, text) in [
    ('night', TrippinLook.night, const Size(390, 844), 1.0),
    ('clean', TrippinLook.clean, const Size(411, 890), 1.0),
    ('small', TrippinLook.pop, const Size(320, 640), 1.0),
    ('big', TrippinLook.pop, const Size(360, 780), 1.5),
  ]) {
    testWidgets('fits: $name', (t) async {
      await open(t, look: look, size: size, text: text, still: name == 'big');
      await shot(t, 'trip-$name');
      for (var i = 0; i < 6; i++) {
        await t.drag(scroller(), const Offset(0, -500));
        await settle(t, 4);
        if (i == 1 || i == 3) await shot(t, 'trip-$name-$i');
      }
      await close(t);
      await open(t, at: '/trip/goa?day=2', look: look, size: size, text: text, still: name == 'big');
      await shot(t, 'day-$name');
      for (var i = 0; i < 8; i++) {
        await t.drag(scroller(), const Offset(0, -400));
        await settle(t, 4);
        if (i == 1) await shot(t, 'day-$name-$i');
      }
      await close(t);
    });
  }
}
