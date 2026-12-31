// Not part of the test suite: draws the screens in each look to PNG files under build/look/, so a
// change to the theme can be looked at without a phone.
//
//   flutter test tool/look_shots_test.dart
//   flutter test tool/look_shots_test.dart --plain-name home     (just that screen)
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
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
import 'package:itinerary_planner/data/suite_models.dart';
import 'package:itinerary_planner/data/tile_service.dart';
import 'package:itinerary_planner/data/updates.dart';
import 'package:itinerary_planner/features/navigate/location.dart';
import 'package:itinerary_planner/features/trip/connected_apps.dart';
import 'package:itinerary_planner/router.dart';
import 'package:itinerary_planner/shared/widgets.dart';
import 'package:latlong2/latlong.dart';

import '../test/fonts.dart';

String _day(int fromToday) {
  final d = DateTime.now().add(Duration(days: fromToday));
  return '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
}

final _trips = [
  TripSummary(
    id: 'goa',
    title: 'Goa, the slow way',
    city: 'Goa',
    startDate: _day(23),
    endDate: _day(28),
    transport: 'Private cab',
    people: const [TripPerson(name: 'Riya Sen'), TripPerson(name: 'Kabir Rao'), TripPerson(name: 'Meher Ali'), TripPerson(name: 'Dev Nair')],
    legs: [
      LegSummary(name: 'North Goa', startDate: _day(23), endDate: _day(26), stay: 'Anjuna'),
      LegSummary(name: 'South Goa', startDate: _day(26), endDate: _day(28)),
    ],
    checklist: [ChecklistItem(text: 'Book the ferry', done: false, category: 'todo'), ChecklistItem(text: 'Sunscreen', done: false, category: 'todo'), ChecklistItem(text: 'Passport copies', done: true, category: 'todo')],
    hasPlan: true,
    links: const {'spendlog': 'linked'},
  ),
  TripSummary(id: 'coorg', title: 'Coorg long weekend', city: 'Coorg', startDate: _day(60), endDate: _day(63), hasPlan: false, links: const {'spendlog': 'linked', 'inframe': 'pending'}),
  TripSummary(id: 'spiti', title: 'Spiti by road with everyone', city: 'Kaza', startDate: _day(150), endDate: _day(159)),
  TripSummary(id: 'hampi', title: 'Hampi', city: 'Hampi', startDate: _day(-80), endDate: _day(-76), status: 'completed'),
  TripSummary(id: 'pondi', title: 'Pondicherry', city: 'Puducherry', startDate: _day(-400), endDate: _day(-396)),
];

class _Store extends OfflineStore {
  _Store(this.saved);
  final List<SavedTrip> saved;
  @override
  Future<List<SavedTrip>> savedTrips() async => saved;
  @override
  Future<SavedTrip?> savedTrip(String id) async => saved.where((s) => s.summary.id == id).firstOrNull;
  @override
  Future<List<TripSummary>> cachedTripList() async => const [];
  @override
  Future<AppSettings> settings() async => AppSettings();
}

class _Tokens extends TokenStorage {
  @override
  Future<String?> read() async => null;
}

class _Tiles extends TileService {
  @override
  Future<void> init() async {}
  @override
  Widget layer() => const ColoredBox(color: Color(0xFFEDE9DD), child: SizedBox.expand());
  @override
  Future<double> sizeMb() async => 38.4;
}

class _Alerts extends AlertsNotifier {
  static bool quiet = false;
  @override
  Future<Alerts> build() async {
    TripAlert a(String type, String title, String message, int minutes, {bool read = false}) =>
        TripAlert(id: title, type: type, title: title, message: message, tripId: 'goa', read: read, at: DateTime.now().subtract(Duration(minutes: minutes)));
    return Alerts(quiet
        ? const []
        : [
            a('trip_comment', 'Kabir commented on Goa, the slow way', 'Can we swap the fort and lunch? The sun is brutal at noon.', 12),
            a('trip_changed', 'Goa, the slow way moved', 'It now starts one day later.', 140),
            a('trip_member_joined', 'Meher joined Goa, the slow way', 'That makes four of you.', 60 * 26, read: true),
            a('trip_member_left', 'Tara left Coorg long weekend', '', 60 * 24 * 4, read: true),
          ]);
  }
}

class _Keys extends OwnKeysNotifier {
  @override
  Future<OwnKeys> build() async => {OwnKey.gemini: '4f2a'};
}

class _Links extends TripLinksNotifier {
  @override
  Future<TripLinks> build(String arg) async => TripLinks.fromJson({'canManage': true, 'apps': <String, Object>{}});
}

class _Looks extends LookStore {
  @override
  Future<void> write(TrippinLook look) async {}
}

TripBundle _bundle(int starts) {
  final text = File('test/indore_bundle.json').readAsStringSync().replaceAllMapped(RegExp(r'2026-10-(\d\d)'), (m) => _day(int.parse(m[1]!) - 16 + starts));
  return TripBundle.fromJson(jsonDecode(text) as Json);
}

typedef _Act = Future<void> Function(WidgetTester t);

void main() {
  var fonts = false;
  final out = Directory('build/look')..createSync(recursive: true);

  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    dotenv.testLoad(fileInput: 'API_BASE_URL=http://example.test/api/v1\nWEB_URL=https://trippin.example.test');
    fonts = await loadFonts();
  });

  Future<void> shoot(
    WidgetTester t,
    String name,
    String location, {
    TrippinLook look = TrippinLook.pop,
    Size size = const Size(390, 844),
    double text = 1,
    bool signedIn = true,
    bool expired = false,
    List<TripSummary>? trips,
    List<TripBundle> saved = const [],
    _Act? then,
  }) async {
    if (!fonts) return markTestSkipped('Flutter fonts not available');
    t.view
      ..physicalSize = size * 2
      ..devicePixelRatio = 2
      ..padding = const FakeViewPadding(top: 48)
      ..viewPadding = const FakeViewPadding(top: 48);
    // Real soft shadows; tests draw them as solid blocks otherwise.
    debugDisableShadows = false;
    t.platformDispatcher.textScaleFactorTestValue = text;
    addTearDown(t.view.reset);
    addTearDown(t.platformDispatcher.clearAllTestValues);
    final store = _Store([for (final b in saved) SavedTrip(summary: b.summary, version: b.version, savedAt: DateTime.now().subtract(const Duration(hours: 2)), mapsSaved: true, sizeKb: 52)]);
    final container = ProviderContainer(overrides: [
      storeProvider.overrideWithValue(store),
      tokensProvider.overrideWithValue(_Tokens()),
      tilesProvider.overrideWithValue(_Tiles()),
      lookStoreProvider.overrideWithValue(_Looks()),
      savedLookProvider.overrideWithValue(look),
      tripListProvider.overrideWith((ref) async => TripList([for (final b in saved) b.summary, ...trips ?? _trips])),
      bundleProvider.overrideWith((ref, id) async => saved.firstWhere((b) => b.id == id, orElse: () => _bundle(0))),
      tripLinksProvider.overrideWith(_Links.new),
      alertsProvider.overrideWith(_Alerts.new),
      ownKeysProvider.overrideWith(_Keys.new),
      locationProvider.overrideWith((ref) => Stream.value(const Fix(LatLng(23.1990, 75.7700), 8, 0, 0))),
      headingProvider.overrideWith((ref) => Stream.value(35.0)),
      appVersionProvider.overrideWith((ref) async => '0.13.0 (31)'),
      updateProvider.overrideWith((ref) async => null),
      sessionProvider.overrideWith((ref) => SessionNotifier(ref,
          initial: Session(user: signedIn ? const {'name': 'Riya Sen', 'email': 'riya@example.com'} : null, loading: false, needsSignIn: expired))),
    ]);
    addTearDown(container.dispose);
    final router = container.read(routerProvider);
    final key = GlobalKey();
    await t.pumpWidget(UncontrolledProviderScope(
      container: container,
      child: RepaintBoundary(
        key: key,
        child: Consumer(builder: (_, ref, _) => MaterialApp.router(theme: ref.watch(lookProvider).theme, debugShowCheckedModeBanner: false, routerConfig: router)),
      ),
    ));
    router.go(location);
    Future<void> settle() async {
      for (var i = 0; i < 12; i++) {
        await t.pump(const Duration(milliseconds: 100));
      }
    }

    await settle();
    if (then != null) {
      await then(t);
      await settle();
    }
    await t.runAsync(() async {
      final image = await (key.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage();
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      File('${out.path}/$name.png').writeAsBytesSync(bytes!.buffer.asUint8List());
    });
    debugDisableShadows = true;
  }

  _Act scroll(double by) => (t) => t.drag(find.byType(Scrollable).first, Offset(0, -by));
  _Act tap(Finder f) => (t) => t.tap(f.last);
  Future<void> open(WidgetTester t, String row) async {
    await t.scrollUntilVisible(find.text(row), 100, scrollable: find.byType(Scrollable).first);
    await Scrollable.ensureVisible(t.element(find.text(row)), alignment: .5);
    await t.pump(const Duration(milliseconds: 100));
    await t.tap(find.text(row));
  }

  final goa = _bundle(23);

  void each(String name, String location, {_Act? then, bool signedIn = true, bool expired = false, List<TripBundle> saved = const [], List<TripSummary>? trips}) {
    for (final look in TrippinLook.values) {
      testWidgets('$name ${look.name}', (t) => shoot(t, '$name-${look.name}', location, look: look, then: then, signedIn: signedIn, expired: expired, saved: saved, trips: trips));
    }
    testWidgets('$name big text', (t) => shoot(t, '$name-big', location, text: 1.3, then: then, signedIn: signedIn, expired: expired, saved: saved, trips: trips));
    testWidgets('$name narrow', (t) => shoot(t, '$name-narrow', location, size: const Size(320, 640), then: then, signedIn: signedIn, expired: expired, saved: saved, trips: trips));
  }

  each('home', '/');
  each('homelow', '/', then: scroll(600));
  each('homesaved', '/', saved: [_bundle(12)]);
  each('homenow', '/', saved: [_bundle(-1)]);
  each('homeempty', '/', trips: const []);
  each('newtrip', '/', then: tap(find.text('New trip')));
  each('alerts', '/alerts');
  each('me', '/me');
  each('melow', '/me', then: scroll(560));
  each('meend', '/me', then: (t) async {
    await scroll(3000)(t);
    await t.pump(const Duration(milliseconds: 400));
    await scroll(3000)(t);
  });
  each('key', '/me', then: (t) async {
    await open(t, 'Google Gemini');
  });
  each('links', '/me', then: (t) => open(t, 'SpendLog'));
  each('saved', '/me', saved: [_bundle(12)], then: (t) => open(t, '1 saved trip'));
  each('login', '/login', signedIn: false);
  each('loginagain', '/login', expired: true);
  each('trip', '/trip/${goa.id}', saved: [_bundle(0)]);
  each('day', '/trip/${goa.id}?day=1', saved: [_bundle(0)]);
  each('map', '/trip/${goa.id}/map?day=1', saved: [_bundle(0)]);
  each('widgets', '/', then: (t) async {
    final context = t.element(find.byType(Scaffold).first);
    Navigator.of(context, rootNavigator: true).push(PageRouteBuilder<void>(pageBuilder: (_, _, _) => const _Gallery(), transitionDuration: Duration.zero));
    showToast(context, 'Lunch moved to 1:30', undo: () {});
  });
}

/// Every shared widget on one page.
class _Gallery extends StatelessWidget {
  const _Gallery();

  @override
  Widget build(BuildContext context) {
    void no() {}
    return Scaffold(
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 40, 16, 16), children: [
        for (final w in <Widget>[
          Row(children: [Expanded(child: TButton('Save', wide: true, onTap: no)), const SizedBox(width: 8), Expanded(child: TButton.tonal('Later', wide: true, icon: TIcons.clock, onTap: no)), const SizedBox(width: 8), Expanded(child: TButton.danger('Delete', wide: true, onTap: no))]),
          Row(children: [
            Expanded(child: TButton('Go', stacked: true, wide: true, icon: TIcons.nav, onTap: no)),
            const SizedBox(width: 8),
            Expanded(child: TButton.tonal('Swap', stacked: true, wide: true, icon: TIcons.swap, onTap: no)),
            const SizedBox(width: 8),
            Expanded(child: TButton('Idea', kind: TButtonKind.accent, stacked: true, wide: true, icon: TIcons.spark, onTap: no)),
          ]),
          Wrap(spacing: 6, runSpacing: 6, children: [TChip('Beach', selected: true, onTap: no), TChip('Food', icon: TIcons.eat, onTap: no), TChip('Forts', onTap: no)]),
          Wrap(spacing: 6, runSpacing: 6, children: [for (final v in DayVerdict.values) VerdictTag(v), const Tag('New', tone: TagTone.gem), const Tag('3 stops')]),
          SegmentedTabs<int>(tabs: const {0: 'Plan', 1: 'Map', 2: 'Crew'}, value: 0, onChanged: (_) {}, label: 'View'),
          DayStrip(days: [for (var i = 1; i <= 7; i++) DayTab.date(i, _day(20 + i))], selected: 2, onChanged: (_) {}, padding: EdgeInsets.zero),
          TCard(child: SkyBar(blocks: const [SkyBlock(540, 660), SkyBlock(660, 700, travel: true), SkyBlock(720, 820), SkyBlock(960, 1110)], sunset: 1104, color: context.ds.day(2))),
          const Wrap(spacing: 16, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
            MilestoneMark(height: 60),
            TrippinWordmark(),
            AvatarStack(people: [(name: 'Riya', url: null), (name: 'Kabir', url: null), (name: 'Meher', url: null), (name: 'Dev', url: null), (name: 'Tara', url: null)]),
          ]),
          const TCard(child: EmptyState(mark: TIcons.pin, title: 'Nothing here yet', text: 'Add a stop to start the day.')),
        ]) ...[w, const SizedBox(height: 14)],
      ]),
    );
  }
}
