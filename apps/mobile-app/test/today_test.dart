// The travelling days: what's next by the clock, running late, stamps and the passport, and the
// notifications a trip will send. Set TRIPPIN_SHOTS to a folder to get pictures.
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
import 'package:itinerary_planner/data/account.dart';
import 'package:itinerary_planner/data/alerts.dart';
import 'package:itinerary_planner/data/app_state.dart';
import 'package:itinerary_planner/data/models.dart';
import 'package:itinerary_planner/data/offline_store.dart';
import 'package:itinerary_planner/data/reminders.dart';
import 'package:itinerary_planner/data/tile_service.dart';
import 'package:itinerary_planner/data/updates.dart';
import 'package:itinerary_planner/data/voices.dart';
import 'package:itinerary_planner/features/navigate/location.dart';
import 'package:itinerary_planner/features/today/day_now.dart';
import 'package:itinerary_planner/features/trip/plan/timeline.dart';
import 'package:itinerary_planner/router.dart';
import 'package:itinerary_planner/shared/widgets.dart';

import 'fonts.dart';

const _photos = '../../docs/redesign-2026-12/prototype';

Json goa() => jsonDecode(File('test/goa_bundle.json').readAsStringSync()) as Json;

class _Store extends OfflineStore {
  AppSettings now = AppSettings();
  Json? passport;
  final waiting = <PendingStatus>[];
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
  Future<AppSettings> settings() async => now;
  @override
  Future<void> setSettings(AppSettings s) async => now = s;
  @override
  Future<List<PendingStatus>> pending() async => waiting;
  @override
  Future<Json?> cachedPassport() async => passport;
  @override
  Future<void> setCachedPassport(Json p) async => passport = p;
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

class _Alerts extends AlertsNotifier {
  @override
  Future<Alerts> build() async => const Alerts([]);
}

class _Keys extends OwnKeysNotifier {
  @override
  Future<OwnKeys> build() async => const {};
}

/// Never touches the phone's own scheduler.
class _Reminders extends Reminders {
  int planned = 0;
  @override
  Future<void> init() async {}
  @override
  Future<bool> requestPermission() async => true;
  @override
  Future<void> reschedule(List<TripBundle> trips, AppSettings settings) async => planned++;
  @override
  Future<void> cancelAll() async {}
}

typedef Sent = ({String method, String path, Json body});

class _Api extends ApiClient {
  _Api(this.bundle) : super(_Tokens());
  final Json bundle;
  bool offline = false;
  final sent = <Sent>[];
  final asked = <Json>[];

  List<Json> get days => [for (final d in (bundle['itinerary'] as Json)['days'] as List) d as Json];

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
    if (path.endsWith('/late-preview')) {
      asked.add({...?query});
      return {
        'lines': [
          {'stopId': 'a', 'name': 'Zeebop by the Sea', 'before': '12:00', 'after': '12:30'},
          {'stopId': 'b', 'name': 'Butterfly Beach', 'before': '16:40', 'after': '17:55', 'trouble': 'You’d miss most of the sunset'},
          {'stopId': 'c', 'name': 'Martin’s Corner', 'before': '19:00', 'after': '19:00'},
        ],
        'skip': {'stopId': 'a', 'name': 'Zeebop by the Sea', 'saves': 'sunset'},
        'endsAt': '23:55',
      };
    }
    if (path == '/passport') return {'passport': _passport()};
    if (b['status'] == 'done') {
      for (final s in [for (final d in days) ...(d['stops'] as List).cast<Json>()]) {
        if (path.contains(s['id'] as String) || b['stopId'] == s['id']) s['status'] = 'done';
      }
    }
    return {'itinerary': bundle['itinerary'], 'review': bundle['review'], 'profile': <String, dynamic>{}};
  }

  Json _passport() {
    Json stamp(String name, String category, String date, int day, bool got) => {'stopId': name, 'placeId': name, 'name': name, 'category': category, 'date': date, 'dayNumber': day, 'stamped': got};
    return {
      'places': 9,
      'walkedKm': 11.4,
      'mealsOut': 6,
      'pages': [
        {
          'tripId': 'goa', 'title': 'Goa, the slow way', 'city': 'Goa', 'startDate': '2027-01-23', 'endDate': '2027-01-28',
          'stamps': [
            for (final (i, d) in days.indexed)
              for (final s in (d['stops'] as List).cast<Json>().where((s) => !const ['Food', 'Transfer'].contains(s['category'])).take(3)) stamp('${s['placeName']}', '${s['category']}', '${d['date']}', i + 1, i < 2),
          ],
        },
        {
          'tripId': 'x', 'title': 'Udaipur, two nights', 'city': 'Udaipur', 'startDate': '2026-08-08', 'endDate': '2026-08-10',
          'stamps': [stamp('City Palace', 'History', '2026-08-08', 1, true), stamp('Lake Pichola', 'Nature', '2026-08-09', 2, true), stamp('Jagdish Temple', 'Temple', '2026-08-09', 2, false)],
        },
      ],
    };
  }
}

void main() {
  final shots = Platform.environment['TRIPPIN_SHOTS'];
  final page = GlobalKey();

  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    dotenv.testLoad(fileInput: 'API_BASE_URL=http://example.test/api/v1\nWEB_URL=http://example.test');
    await loadFonts();
  });
  tearDown(() => clockNow = DateTime.now);

  Future<void> settle(WidgetTester t, [int tenths = 14]) async {
    for (var i = 0; i < tenths; i++) {
      if (i.isEven) await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 4)));
      await t.pump(const Duration(milliseconds: 100));
    }
  }

  late _Store store;
  late _Reminders reminders;

  Future<_Api> open(WidgetTester t, {String at = '/trip/goa/today', String time = '09:40', String me = 'u1', TrippinLook look = TrippinLook.pop, Size size = const Size(390, 844), double text = 1, Json? bundle}) async {
    clockNow = () => DateTime.parse('2027-01-23 $time:00');
    t.view
      ..physicalSize = size * 2
      ..devicePixelRatio = 2
      ..padding = const FakeViewPadding(top: 56)
      ..viewPadding = const FakeViewPadding(top: 56);
    t.platformDispatcher.textScaleFactorTestValue = text;
    addTearDown(t.view.reset);
    addTearDown(t.platformDispatcher.clearAllTestValues);
    if (shots != null) debugDisableShadows = false;
    final api = _Api(bundle ?? goa());
    store = _Store();
    reminders = _Reminders();
    final container = ProviderContainer(overrides: [
      storeProvider.overrideWithValue(store),
      tokensProvider.overrideWithValue(_Tokens()),
      apiProvider.overrideWithValue(api),
      tilesProvider.overrideWithValue(_Tiles()),
      remindersProvider.overrideWithValue(reminders),
      lookStoreProvider.overrideWithValue(_Looks()),
      savedLookProvider.overrideWithValue(look),
      alertsProvider.overrideWith(_Alerts.new),
      ownKeysProvider.overrideWith(_Keys.new),
      appVersionProvider.overrideWith((ref) async => '0.3.0 (3)'),
      updateProvider.overrideWith((ref) async => null),
      tripListProvider.overrideWith((ref) async => TripList([TripBundle.fromJson(api.bundle).summary])),
      locationProvider.overrideWith((ref) => const Stream.empty()),
      headingProvider.overrideWith((ref) => const Stream.empty()),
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
    if (shots == null) return;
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

  group('what the clock says', () {
    final trip = TripBundle.fromJson(goa());
    final day = trip.days.first;
    final line = timelineOf(day, review: trip.review.days[1], sunset: trip.weather[day.date]?.sunset);
    DayNow at(int h, int m, {String? here}) => dayNow(line, h * 60 + m, here: here, say: clock);
    final blocks = line.blocks;

    test('first the way there, then the wait, then late', () {
      // Breakfast 9:05 to 9:35, then the beach at 9:50.
      expect(at(7, 0).block, blocks[0]);
      expect(at(7, 0).phase, NowPhase.wait);
      expect((at(9, 36).block, at(9, 36).phase, at(9, 36).lead), (blocks[1], NowPhase.wait, 'Leave by 9:37 am'));
      final going = at(9, 40);
      expect((going.block, going.phase), (blocks[1], NowPhase.going));
      expect(going.minutes, 10);
      expect(going.missed, [blocks[0]]);
      final late = at(10, 30);
      expect((late.block, late.phase, late.minutes), (blocks[1], NowPhase.late, 40));
    });

    test('saying you’re there counts down to leaving, and running late is about the stop after', () {
      final here = at(10, 30, here: blocks[1].stop.id);
      expect((here.phase, here.minutes), (NowPhase.here, 80));
      expect(here.heading, blocks[2]);
      expect(at(10, 30).heading, blocks[1]);
      // Overstaying never shows a minus.
      expect(at(13, 0, here: blocks[1].stop.id).minutes, 0);
    });

    test('after the last stop the day is over', () {
      expect(at(23, 50).phase, NowPhase.over);
      expect(at(23, 50).block, isNull);
    });
  });

  group('notifications', () {
    final trip = TripBundle.fromJson(goa());
    List<PlannedPing> plan(AppSettings s) => pingsFor(trip, s);

    test('nothing but “time to leave” from 10 pm to 8 am, and never more than three things before the trip', () {
      final all = plan(AppSettings());
      expect(all, isNotEmpty);
      for (final p in all.where((p) => p.kind != PingKind.leave)) {
        expect(p.minutes >= quietTo && p.minutes < quietFrom, isTrue, reason: '${p.kind} at ${p.minutes}');
      }
      final before = <String, int>{};
      for (final p in all.where((p) => p.date.compareTo(trip.startDate) < 0)) {
        before.update(p.date, (n) => n + 1, ifAbsent: () => 1);
      }
      expect(before.values.every((n) => n <= 3), isTrue);
    });

    test('every kind has its switch', () {
      expect(plan(AppSettings()).map((p) => p.kind).toSet(), PingKind.values.toSet());
      expect(plan(AppSettings(reminders: false)).any((p) => p.kind == PingKind.leave), isFalse);
      expect(plan(AppSettings(morningBrief: false)).any((p) => p.kind == PingKind.morning), isFalse);
      expect(plan(AppSettings(sunset: false)).any((p) => p.kind == PingKind.sunset), isFalse);
      expect(plan(AppSettings(extras: false)).any((p) => p.kind == PingKind.countdown), isFalse);
      expect(plan(AppSettings(reminders: false, morningBrief: false, sunset: false, extras: false)), isEmpty);
    });

    test('says the time to leave, as early as you asked, in every voice', () {
      final day = trip.days.first;
      final line = timelineOf(day, review: trip.review.days[1], sunset: trip.weather[day.date]?.sunset);
      final far = line.blocks.firstWhere((b) => (b.hop?.minutes ?? 0) >= 5);
      for (final v in TrippinVoice.values) {
        final pings = plan(AppSettings(voice: v, leadMinutes: 15));
        final p = pings.firstWhere((p) => p.kind == PingKind.leave && p.date == day.date);
        expect(p.minutes, leaveFor(far) - 15);
        expect(p.ping.title, contains(clock(leaveFor(far))));
        expect('${p.ping.title} ${p.ping.body}', contains(shortName(placeName(far.stop))));
        // The same plan always gives the same words.
        expect([for (final x in plan(AppSettings(voice: v, leadMinutes: 15))) x.ping], [for (final x in pings) x.ping]);
        for (final x in pings) {
          expect('${x.ping.title}${x.ping.body}', isNot(contains('null')));
          expect(x.ping.title.length, lessThan(60), reason: x.ping.title);
        }
      }
    });

    test('what’s ticked off stays quiet', () {
      final b = goa();
      final day = ((b['itinerary'] as Json)['days'] as List).first as Json;
      for (final s in day['stops'] as List) {
        (s as Json)['status'] = 'done';
      }
      final left = pingsFor(TripBundle.fromJson(b), AppSettings()).where((p) => p.date == day['date'] && p.kind != PingKind.countdown);
      expect(left.where((p) => p.kind == PingKind.sunset || p.kind == PingKind.morning), isEmpty);
    });

    test('a tap opens the page, a button opens its own, and only pages of this app', () {
      final p = jsonEncode({'open': '/trip/goa/today', 'directions': '/trip/goa/navigate?day=1&stop=a', 'late': '/trip/goa/today?late=1'});
      expect(Reminders.linkFor(p, null), '/trip/goa/today');
      expect(Reminders.linkFor(p, 'directions'), startsWith('/trip/goa/navigate'));
      expect(Reminders.linkFor(p, 'late'), endsWith('late=1'));
      expect(Reminders.linkFor(jsonEncode({'open': 'https://example.test'}), null), isNull);
      expect(Reminders.linkFor(jsonEncode({'open': '//example.test'}), null), isNull);
      expect(Reminders.linkFor('1|2', null), isNull);
      expect(Reminders.linkFor(null, null), isNull);
    });
  });

  testWidgets('today: what’s next, here, a stamp, and on to the next', (t) async {
    final api = await open(t);
    expect(find.text('Saturday in Goa'), findsNothing); // it names the part of Goa you're in
    expect(find.textContaining('Saturday in'), findsOneWidget);
    expect(find.text('Take me there'), findsOneWidget);
    expect(find.text('Been to these?'), findsOneWidget);
    await shot(t, 'today-going');
    await t.tap(find.text('We’re here'));
    await settle(t);
    expect(find.text('Stamp it and move on'), findsOneWidget);
    await shot(t, 'today-here');
    await t.tap(find.text('Stamp it and move on'));
    await settle(t, 16);
    expect(find.text('The first one of this trip'), findsOneWidget);
    await shot(t, 'today-stamp');
    expect(api.sent.last.body['status'], 'done');
    await t.tapAt(const Offset(195, 60));
    await settle(t, 40);
    expect(find.text('The first one of this trip'), findsNothing);
    expect(find.text('Stamp it and move on'), findsNothing);
    await t.drag(find.byType(ListView), const Offset(0, -560));
    await settle(t);
    await shot(t, 'today-down');
    await close(t);
  });

  testWidgets('running late: the new times first, then the choice', (t) async {
    final api = await open(t, at: '/trip/goa/today?late=1', time: '10:30');
    expect(find.text('How late are you?'), findsOneWidget);
    // 53 minutes behind already, so an hour is the first choice that covers it.
    expect(api.asked.single['time'], '10:40');
    expect(find.text('Skip Zeebop by the Sea, catch the sunset'), findsOneWidget);
    expect(find.text('You’d miss most of the sunset'), findsOneWidget);
    await shot(t, 'late');
    await t.tap(find.text('1 h 30 min'));
    await settle(t);
    expect(api.asked.last['time'], '11:10');
    await t.tap(find.text('Use these times'));
    await settle(t, 20);
    final b = api.sent.single.body;
    expect((b['action'], b['dayNumber'], b['time'], b.containsKey('skipStopId')), ('replanFromNow', 1, '11:10', false));
    expect(find.text('How late are you?'), findsNothing);
    await close(t);
  });

  testWidgets('running late with no signal says so and changes nothing', (t) async {
    final api = await open(t);
    api.offline = true;
    await t.tap(find.text('Running late'));
    await settle(t);
    expect(find.text('Use these times'), findsOneWidget);
    await t.tap(find.text('Use these times'), warnIfMissed: false);
    await settle(t);
    expect(api.sent, isEmpty);
    expect(find.textContaining('No connection'), findsWidgets);
    await shot(t, 'late-offline');
    await close(t);
  });

  testWidgets('only looking: no stamps and no running late', (t) async {
    final b = goa();
    ((b['trip'] as Json))['viewerIds'] = ['u9'];
    await open(t, me: 'u9', bundle: b);
    expect(find.text('Take me there'), findsOneWidget);
    expect(find.text('We’re here'), findsNothing);
    expect(find.text('Running late'), findsNothing);
    expect(find.text('Stamp it'), findsNothing);
    expect(find.text('Get help'), findsOneWidget);
    await close(t);
  });

  testWidgets('the end of the day, and a day you’re not travelling', (t) async {
    await open(t, time: '23:58');
    expect(find.text('That’s the day'), findsOneWidget);
    await shot(t, 'today-over');
    await close(t);
    clockNow = () => DateTime(2026, 12, 31);
  });

  testWidgets('help and the driver’s card', (t) async {
    await open(t);
    await t.tap(find.text('Show driver'));
    await settle(t);
    expect(find.text('Please take us to'), findsOneWidget);
    await shot(t, 'driver');
    await t.binding.handlePopRoute();
    await settle(t);
    await t.tap(find.text('Get help'));
    await settle(t);
    expect(find.text('112'), findsOneWidget);
    await shot(t, 'help');
    await close(t);
  });

  testWidgets('the passport, and how it was when there’s no signal', (t) async {
    final api = await open(t, at: '/passport');
    expect(find.text('Your passport'), findsOneWidget);
    expect(find.text('places stamped'), findsOneWidget);
    await shot(t, 'passport');
    await t.drag(find.byType(ListView).last, const Offset(0, -700));
    await settle(t);
    await shot(t, 'passport-2');
    expect(store.passport, isNotNull);
    api.offline = true;
    await t.drag(find.byType(ListView).last, const Offset(0, 900));
    await settle(t);
    await t.fling(find.byType(ListView).last, const Offset(0, 400), 1000);
    await settle(t, 20);
    expect(find.textContaining('You’re offline'), findsOneWidget);
    await close(t);
  });

  testWidgets('home and the trip page point at today', (t) async {
    await open(t, at: '/');
    await shot(t, 'home-today');
    await t.tap(find.textContaining('Be there by'));
    await settle(t);
    expect(find.text('Take me there'), findsOneWidget);
    await close(t);
  });

  testWidgets('the voice: a sample to read, kept here and told to the server', (t) async {
    final api = await open(t, at: '/me');
    await t.scrollUntilVisible(find.text('Hinglish'), 300, scrollable: find.byType(Scrollable).first);
    await settle(t);
    await t.ensureVisible(find.text('How Trippin talks to you'));
    await settle(t);
    await shot(t, 'me-voice');
    await t.ensureVisible(find.text('Hinglish'));
    await settle(t);
    await t.tap(find.text('Hinglish'));
    await settle(t);
    expect(find.textContaining('nikal'), findsWidgets);
    expect(store.now.voice, TrippinVoice.hinglish);
    expect(store.now.synced, isTrue);
    expect(api.sent.last.path, '/profile/notifications');
    expect(api.sent.last.body, {'voice': 'hinglish', 'crewPush': true});
    // The phone's own switches are nobody else's business.
    final before = api.sent.length;
    await t.ensureVisible(find.text('Sunset nudge'));
    await settle(t);
    await t.tap(find.text('Sunset nudge'));
    await settle(t);
    expect(store.now.sunset, isFalse);
    expect(api.sent.length, before);
    // With no signal the change waits.
    api.offline = true;
    await t.ensureVisible(find.text('News from the crew'));
    await settle(t);
    await t.tap(find.text('News from the crew'));
    await settle(t);
    expect((store.now.crew, store.now.synced), (false, false));
    expect(reminders.planned, 3);
    await close(t);
  });

  testWidgets('every look, a small phone and large text hold up', (t) async {
    for (final look in TrippinLook.values.skip(1)) {
      await open(t, look: look, time: '15:20');
      await shot(t, 'today-${look.name}');
      await close(t);
      await open(t, at: '/passport', look: look);
      await shot(t, 'passport-${look.name}');
      await close(t);
    }
    await open(t, size: const Size(320, 640), text: 1.5);
    await shot(t, 'today-small');
    await t.drag(find.byType(ListView), const Offset(0, -500));
    await settle(t);
    await shot(t, 'today-small-2');
    await close(t);
    await open(t, at: '/passport', size: const Size(320, 640), text: 1.5);
    await shot(t, 'passport-small');
    await close(t);
    await open(t, at: '/trip/goa/today?late=1', size: const Size(320, 640), text: 1.5);
    await shot(t, 'late-small');
    await close(t);
    await open(t, at: '/trip/goa/safety', size: const Size(320, 640), text: 1.5);
    await shot(t, 'help-small');
    await close(t);
    await open(t, at: '/me', size: const Size(320, 640), text: 1.5);
    await t.scrollUntilVisible(find.text('Hinglish'), 200, scrollable: find.byType(Scrollable).first);
    await settle(t);
    await shot(t, 'me-small');
    await close(t);
    await open(t, size: const Size(800, 1100));
    await shot(t, 'today-tablet');
    await close(t);
  });
}
