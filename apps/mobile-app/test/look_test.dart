// The three looks, the shared widgets drawn from them, and what Home works out from the trips.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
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
import 'package:itinerary_planner/data/tile_service.dart';
import 'package:itinerary_planner/data/updates.dart';
import 'package:itinerary_planner/features/home/home_trips.dart';
import 'package:itinerary_planner/features/me/me_screen.dart';
import 'package:itinerary_planner/router.dart';
import 'package:itinerary_planner/shared/widgets.dart';

class _Looks extends LookStore {
  final written = <TrippinLook>[];
  @override
  Future<void> write(TrippinLook look) async => written.add(look);
}

class _Store extends OfflineStore {
  @override
  Future<List<SavedTrip>> savedTrips() async => const [];
  @override
  Future<List<TripSummary>> cachedTripList() async => const [];
  @override
  Future<AppSettings> settings() async => AppSettings();
  @override
  Future<void> setCachedTripList(List<TripSummary> trips) async {}
  @override
  Future<void> setCachedAlerts(List<TripAlert> items) async {}
  @override
  Future<List<PendingStatus>> pending() async => const [];
}

class _Tokens extends TokenStorage {
  @override
  Future<String?> read() async => null;
}

class _Tiles extends TileService {
  @override
  Future<double> sizeMb() async => 0;
}

class _Api extends ApiClient {
  _Api() : super(_Tokens());
  final sent = <String, Object?>{};

  @override
  Future<Map<String, dynamic>> get(String path, {Map<String, dynamic>? query}) async => switch (path) {
        '/notifications' => {
            'notifications': [
              {'id': 'n1', 'type': 'trip_comment', 'title': 'Kabir commented on Goa', 'message': 'Fort at sunset?', 'tripId': 't1', 'read': false, 'createdAt': '2027-01-02T10:00:00.000Z'},
              {'id': 'n2', 'type': 'trip_changed', 'title': 'Goa moved', 'message': '', 'tripId': 't1', 'read': true, 'createdAt': '2027-01-01T10:00:00.000Z'},
            ],
            'unreadCount': 1,
          },
        '/profile' => {
            'profile': {'id': 'u1', 'name': 'Asha Rao', 'hasGeminiKey': true, 'geminiApiKeyLast4': '4f2a'},
          },
        _ => {},
      };

  @override
  Future<Map<String, dynamic>> post(String path, {Object? body}) async {
    sent[path] = body;
    return {};
  }

  @override
  Future<Map<String, dynamic>> put(String path, {Object? body}) async {
    sent[path] = body;
    return {
      'profile': {'hasGeminiKey': true, 'geminiApiKeyLast4': '4f2a', 'hasOpenaiKey': true, 'openaiApiKeyLast4': '9999'},
    };
  }
}

Widget _app(Widget child, {TrippinLook look = TrippinLook.pop, bool still = false}) => MaterialApp(
      theme: look.theme,
      home: Builder(
        builder: (context) => MediaQuery(
          data: MediaQuery.of(context).copyWith(disableAnimations: still),
          child: Scaffold(body: Padding(padding: const EdgeInsets.all(16), child: child)),
        ),
      ),
    );

TripSummary _trip(String id, String start, String end, {String? status, bool? hasPlan, List<LegSummary> legs = const [], List<ChecklistItem> checklist = const []}) =>
    TripSummary(id: id, title: id, city: 'Goa', startDate: start, endDate: end, status: status, hasPlan: hasPlan, legs: legs, checklist: checklist);

void main() {
  setUpAll(() => dotenv.testLoad(fileInput: 'API_BASE_URL=http://example.test/api/v1\nWEB_URL=http://example.test'));

  group('looks', () {
    test('each look has its own page, main colour and heading face', () {
      expect(DsColors.pop.bg, const Color(0xFFF1FAF6));
      expect(DsColors.night.bg, const Color(0xFF0C1519));
      expect(DsColors.clean.bg, const Color(0xFFFFFFFF));
      expect(TrippinLook.values.map((l) => l.colors.display).toSet(), hasLength(3));
      expect(TrippinLook.night.theme.brightness, Brightness.dark);
      expect(TrippinLook.byName('gone'), TrippinLook.pop);
      expect(TrippinLook.byName(null), TrippinLook.pop);
      for (final look in TrippinLook.values) {
        expect(look.colors.days.length, greaterThanOrEqualTo(6));
        // Day 1's colour comes round again on longer trips.
        expect(look.colors.day(look.colors.days.length + 1), look.colors.day(1));
      }
    });

    test('words can be read on their backgrounds in every look', () {
      double contrast(Color a, Color b) {
        final x = a.computeLuminance(), y = b.computeLuminance();
        return x > y ? (x + .05) / (y + .05) : (y + .05) / (x + .05);
      }

      for (final look in TrippinLook.values) {
        final c = look.colors;
        final pairs = {
          'ink on page': (c.ink, c.bg),
          'quiet text on page': (c.sub, c.bg),
          'quiet text on card': (c.sub, c.card),
          'link on card': (c.link, c.card),
          'main button': (c.onFill, c.fill),
          'tag': (c.onTag, c.tag),
          'good': (c.good, c.goodSoft),
          'warn': (c.warn, c.warnSoft),
          'bad': (c.bad, c.badSoft),
          for (final (i, d) in c.days.indexed) 'day ${i + 1}': (c.onDay, d),
        };
        pairs.forEach((what, p) => expect(contrast(p.$1, p.$2), greaterThanOrEqualTo(4.5), reason: '${look.label}: $what'));
      }
    });

    testWidgets('picking a look changes the app at once and is kept', (tester) async {
      final store = _Looks();
      late BuildContext inside;
      await tester.pumpWidget(ProviderScope(
        overrides: [lookStoreProvider.overrideWithValue(store)],
        child: Consumer(
          builder: (_, ref, _) => MaterialApp(
            theme: ref.watch(lookProvider).theme,
            home: Scaffold(body: Builder(builder: (c) {
              inside = c;
              return const LookPicker();
            })),
          ),
        ),
      ));
      expect(inside.ds.bg, DsColors.pop.bg);
      expect(tester.getSemantics(find.bySemanticsLabel('Pop look')), isSemantics(isSelected: true, isButton: true));

      await tester.tap(find.bySemanticsLabel('Night look'));
      await tester.pumpAndSettle();
      expect(inside.ds.bg, DsColors.night.bg);
      expect(inside.isDark, isTrue);
      expect(store.written, [TrippinLook.night]);
      expect(tester.getSemantics(find.bySemanticsLabel('Night look')), isSemantics(isSelected: true));
    });
  });

  group('logo', () {
    testWidgets('takes the look’s colours, or stays white on photos', (tester) async {
      MilestonePainter painter() => tester.widget<CustomPaint>(find.descendant(of: find.byType(MilestoneMark), matching: find.byType(CustomPaint))).painter! as MilestonePainter;

      await tester.pumpWidget(_app(const MilestoneMark(height: 79), look: TrippinLook.night));
      expect(painter().body, DsColors.night.card);
      expect(painter().cap, TrippinColors.cap);
      expect(tester.getSize(find.byType(MilestoneMark)), const Size(61, 79));

      await tester.pumpWidget(_app(const MilestoneMark(onPhoto: true, label: 'Trippin'), look: TrippinLook.night));
      await tester.pumpAndSettle();
      expect(painter().body, TrippinColors.stone);
      expect(find.bySemanticsLabel('Trippin'), findsOneWidget);
    });

    testWidgets('counts the days on its face', (tester) async {
      await tester.pumpWidget(_app(const Align(child: MilestoneCount(place: 'New Delhi, India', number: 23, unit: 'days'))));
      expect(find.text('NEW'), findsOneWidget);
      expect(find.text('23'), findsOneWidget);
      expect(find.bySemanticsLabel('New Delhi, India, 23 days'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  group('sky bar', () {
    double left(WidgetTester t, Key key) => t.widget<AnimatedPositioned>(find.byKey(key)).left!;

    testWidgets('puts stops and sunset where their times are', (tester) async {
      await tester.pumpWidget(_app(
        const SizedBox(width: 340, child: SkyBar(blocks: [SkyBlock(420, 540), SkyBlock(540, 600, travel: true), SkyBlock(930, 1110)], sunset: 1095)),
        still: true,
      ));
      final width = tester.getSize(find.byType(SkyBar)).width;
      // 7 am to midnight is 1020 minutes.
      expect(left(tester, const ValueKey(0)), 0);
      expect(left(tester, const ValueKey(2)), moreOrLessEquals(width * (930 - 420) / 1020, epsilon: .5));
      expect(left(tester, const ValueKey('sunset')), moreOrLessEquals(width * (1095 - 420) / 1020, epsilon: .5));
      expect(find.bySemanticsLabel('2 stops between 7 am and 6:30 pm, sunset 6:15 pm'), findsOneWidget);
    });

    testWidgets('stretches for an early start and a stop past midnight', (tester) async {
      await tester.pumpWidget(_app(const SkyBar(blocks: [SkyBlock(270, 400), SkyBlock(1380, 30)], showTimes: true), still: true));
      expect(find.text('4 am'), findsOneWidget);
      expect(find.text('1 am'), findsOneWidget);
      expect(find.byKey(const ValueKey('sunset')), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('an empty day says so', (tester) async {
      await tester.pumpWidget(_app(const SkyBar(blocks: []), still: true));
      expect(find.bySemanticsLabel('Nothing planned'), findsOneWidget);
    });
  });

  group('shared widgets', () {
    testWidgets('a key field hides the key until the eye button is tapped', (tester) async {
      await tester.pumpWidget(_app(SecretField(label: 'Google Gemini key', controller: TextEditingController(text: 'secret'))));
      expect(tester.widget<TextField>(find.byType(TextField)).obscureText, isTrue);
      await tester.tap(find.bySemanticsLabel('Show password'));
      await tester.pumpAndSettle();
      expect(tester.widget<TextField>(find.byType(TextField)).obscureText, isFalse);
      expect(find.bySemanticsLabel('Hide password'), findsOneWidget);
      expect(find.bySemanticsLabel('Show password'), findsNothing);
    });

    testWidgets('day strip gives back the day, or null for the whole trip', (tester) async {
      final picked = <int?>[];
      await tester.pumpWidget(_app(DayStrip(days: [DayTab.date(1, '2027-01-23'), DayTab.date(2, '2027-01-24')], selected: 1, onChanged: picked.add)));
      await tester.tap(find.bySemanticsLabel('Day 2, Sun 24 January'));
      await tester.tap(find.bySemanticsLabel('Whole trip'));
      expect(picked, [2, null]);
    });

    testWidgets('a toast offers Undo and then goes away', (tester) async {
      var undone = 0;
      await tester.pumpWidget(_app(Builder(builder: (context) => TButton('Remove', onTap: () => showToast(context, 'Stop removed', undo: () => undone++)))));
      await tester.tap(find.text('Remove'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Undo'));
      await tester.pumpAndSettle();
      expect(undone, 1);
      expect(find.text('Stop removed'), findsNothing);
      await tester.tap(find.text('Remove'));
      await tester.pumpAndSettle();
      await tester.pump(const Duration(seconds: 7));
      await tester.pumpAndSettle();
      expect(find.text('Stop removed'), findsNothing);
    });

    testWidgets('everything you tap is at least 44 px', (tester) async {
      await tester.pumpWidget(_app(Wrap(children: [
        TButton('Go', onTap: () {}),
        TButton('Go', small: true, onTap: () {}),
        TIconButton(TIcons.close, label: 'Close', onTap: () {}),
        TChip('5', onTap: () {}),
        TLink('All', onTap: () {}),
      ])));
      for (final e in find.byType(Pressable).evaluate()) {
        expect(e.size!.width, greaterThanOrEqualTo(44));
        expect(e.size!.height, greaterThanOrEqualTo(44));
      }
    });

    testWidgets('with animations removed nothing moves', (tester) async {
      await tester.pumpWidget(_app(const Entrance(index: 6, child: Bob(child: Text('Goa'))), still: true));
      expect(tester.hasRunningAnimations, isFalse);
      expect(find.text('Goa'), findsOneWidget);
    });
  });

  group('home', () {
    const today = '2027-01-10';

    test('sorts trips into next, coming up and past', () {
      final h = HomeTrips.sort([
        _trip('later', '2027-03-01', '2027-03-04'),
        _trip('next', '2027-01-23', '2027-01-28'),
        _trip('old', '2026-05-01', '2026-05-03'),
        _trip('recent', '2026-12-01', '2027-01-09'),
        _trip('put away', '2027-02-01', '2027-02-03', status: 'archived'),
      ], const [], today);
      expect(h.next!.id, 'next');
      expect(h.coming.map((t) => t.id), ['later']);
      expect(h.past.map((t) => t.id), ['put away', 'recent', 'old']);
    });

    test('a trip that ends today is still on', () {
      final h = HomeTrips.sort([_trip('t', '2027-01-08', today)], const [], today);
      expect(h.next!.id, 't');
      final c = countdown(h.next!, today);
      expect((c.place, c.number, c.unit), ('Day', 3, 'of 3'));
    });

    test('counts down', () {
      expect(countdown(_trip('t', '2027-01-23', '2027-01-28'), today).number, 13);
      final tomorrow = countdown(_trip('t', '2027-01-11', '2027-01-12'), today);
      expect((tomorrow.unit, tomorrow.label), ('day', 'Starts tomorrow'));
    });

    test('says dates in words', () {
      expect(dateSpan('2027-01-23', '2027-01-28'), 'Sat 23 to Thu 28 January');
      expect(dateSpan('2027-01-30', '2027-02-02'), 'Sat 30 January to Tue 2 February');
      expect(doneIn('2027-01-05', today), 'Done in January');
      expect(doneIn('2026-10-05', today), 'Done in October 2026');
    });

    test('nudges come from the trip’s own gaps', () {
      final t = _trip('t', '2027-01-23', '2027-01-28', hasPlan: false, legs: [
        LegSummary(name: 'Anjuna', startDate: '2027-01-23', endDate: '2027-01-26', stay: 'Kensington'),
        LegSummary(name: 'Palolem', startDate: '2027-01-26', endDate: '2027-01-28'),
      ], checklist: [
        ChecklistItem(text: 'Sunscreen', done: false, category: 'todo'),
        ChecklistItem(text: 'Tickets', done: true, category: 'todo'),
      ]);
      expect(nudgesFor(t, saved: false, today: today).map((n) => n.title), ['No day plan yet', 'No stay in Palolem yet', '1 thing left on your list', 'Keep it on this phone']);
      // Nothing to say when the server didn't say (an older saved list).
      expect(nudgesFor(_trip('t', '2027-01-23', '2027-01-28'), saved: true, today: today), isEmpty);
    });

    test('warnings on past days are left alone', () {
      final bundle = TripBundle.fromJson(jsonDecode(File('test/indore_bundle.json').readAsStringSync()) as Json);
      final all = nudgesFor(bundle.summary, bundle: bundle, saved: true, today: '2026-10-01').first;
      expect(all.title, contains('to look at in the plan'));
      final after = nudgesFor(bundle.summary, bundle: bundle, saved: true, today: '2027-01-01').first;
      expect(after.title, 'The plan looks good');
    });
  });

  group('account', () {
    late _Api api;
    ProviderContainer container() {
      api = _Api();
      final c = ProviderContainer(overrides: [
        apiProvider.overrideWithValue(api),
        storeProvider.overrideWithValue(_Store()),
        tokensProvider.overrideWithValue(_Tokens()),
        tilesProvider.overrideWithValue(_Tiles()),
        lookStoreProvider.overrideWithValue(_Looks()),
        appVersionProvider.overrideWith((ref) async => '1.0.0 (1)'),
        updateProvider.overrideWith((ref) async => null),
        sessionProvider.overrideWith((ref) => SessionNotifier(ref, initial: const Session(user: {'name': 'Asha Rao', 'email': 'asha@example.com'}, loading: false))),
      ]);
      addTearDown(c.dispose);
      return c;
    }

    test('alerts count what’s unread and mark it read', () async {
      final c = container();
      expect((await c.read(alertsProvider.future)).unread, 1);
      await c.read(alertsProvider.notifier).markRead('n1');
      expect(c.read(alertsProvider).value!.unread, 0);
      expect(api.sent.keys, ['/notifications/n1/read']);
    });

    test('own keys show only their last letters', () async {
      final c = container();
      c.listen(ownKeysProvider, (_, _) {});
      expect(await c.read(ownKeysProvider.future), {OwnKey.gemini: '4f2a'});
      await c.read(ownKeysProvider.notifier).save(OwnKey.openai, ' sk-test-9999 ');
      expect(api.sent['/profile/api-keys'], {'openaiApiKey': 'sk-test-9999'});
      expect(c.read(ownKeysProvider).value, {OwnKey.gemini: '4f2a', OwnKey.openai: '9999'});
    });

    testWidgets('the tabs keep their place, and back goes to Trips first', (tester) async {
      final c = container();
      final router = c.read(routerProvider);
      String at() => router.state.matchedLocation;
      await tester.pumpWidget(UncontrolledProviderScope(container: c, child: MaterialApp.router(theme: TrippinLook.pop.theme, routerConfig: router)));
      await tester.pumpAndSettle();
      expect(find.text('Where to first?'), findsOneWidget);

      await tester.tap(find.bySemanticsLabel('Alerts, 1 new'));
      await tester.pumpAndSettle();
      expect(at(), '/alerts');
      expect(find.text('Kabir commented on Goa'), findsOneWidget);

      await tester.tap(find.bySemanticsLabel('Me'));
      await tester.pumpAndSettle();
      expect(at(), '/me');
      expect(find.text('asha@example.com'), findsOneWidget);

      await tester.tap(find.bySemanticsLabel('New trip'));
      await tester.pumpAndSettle();
      expect(find.text('Open the website'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(at(), '/me');

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(at(), '/');

      router.go('/settings');
      await tester.pumpAndSettle();
      expect(at(), '/me');
    });
  });
}
