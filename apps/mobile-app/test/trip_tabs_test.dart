// The trip's Places, Booked, Crew and Pack tabs, swiping, and trip settings: full, empty, for
// someone who can only look, and with no signal. Set TRIPPIN_TABS_OUT to a folder to get pictures.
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
import 'package:itinerary_planner/core/theme.dart';
import 'package:itinerary_planner/data/app_state.dart';
import 'package:itinerary_planner/data/models.dart';
import 'package:itinerary_planner/data/offline_store.dart';
import 'package:itinerary_planner/data/suite_models.dart';
import 'package:itinerary_planner/data/tile_service.dart';
import 'package:itinerary_planner/features/trip/connected_apps.dart';
import 'package:itinerary_planner/features/trip/tabs/booked_tab.dart';
import 'package:itinerary_planner/features/trip/tabs/crew_tab.dart';
import 'package:itinerary_planner/features/trip/tabs/pack_tab.dart';
import 'package:itinerary_planner/features/trip/tabs/places_tab.dart';
import 'package:itinerary_planner/features/trip/tabs/swipe_screen.dart';
import 'package:itinerary_planner/features/trip/tabs/trip_form.dart';
import 'package:itinerary_planner/features/trip/tabs/trip_ideas.dart';
import 'package:itinerary_planner/features/trip/tabs/trip_settings_screen.dart';
import 'package:itinerary_planner/shared/widgets.dart';

import 'fonts.dart';

const _photos = '../../docs/redesign-2026-12/prototype/img';

Json _place(String id, String name, String kind, String photo, {double rating = 4.4, int count = 900, String? fee}) =>
    {'googlePlaceId': id, 'name': name, 'kind': kind, 'photoName': photo, 'rating': rating, 'userRatingCount': count, 'entryFee': ?fee, 'coordinates': {'lat': 15.0, 'lng': 74.0}, 'minutes': 60};

Json _stop(String id, String place, String name, String at, {num? cost, String? hype}) => {
      'id': id, 'placeId': place, 'placeName': name, 'arrivalTime': at, 'departureTime': at, 'visitDurationMinutes': 60, 'travelDurationMinutes': 10, 'stopType': 'sight', 'cost': ?cost, //
      if (hype != null) 'visitIntel': {'hypeLevel': hype},
    };

/// Five friends in Goa: two towns, a day out, one hotel missing.
Json goa() => {
      'version': 'v1',
      'trip': {
        'id': 't1', 'userId': 'me', 'title': 'Goa with the gang', 'destinationCity': 'Palolem', 'destinationCountry': 'India', 'startDate': '2027-01-23', 'endDate': '2027-01-28', //
        'transportationMode': 'Cab', 'travelStyle': 'Balanced', 'budgetLevel': 'moderate', 'currency': 'INR', 'dailyStartTime': '09:30', 'dailyEndTime': '22:00', 'useFlexibleSchedule': false, 'status': 'active',
        'interests': ['Food', 'Nature'], 'mustVisitPlaces': ['Chapora Fort'], 'excludedPlaces': <String>[], 'notes': null, 'budgetAmount': null, 'viewerIds': ['zoya'],
        'legs': [
          {
            'id': 'south', 'name': 'Palolem', 'baseCity': 'Palolem', 'country': 'India', 'order': 0, 'startDate': '2027-01-23', 'endDate': '2027-01-26', 'arrivalTime': '',
            'selectedPlaceIds': ['agonda', 'cabo', 'menezes', 'joecons', 'lake'], 'discoveryPoolIds': ['betalbatim', 'butterfly'], 'foodPoolIds': ['dropadi'], 'marketPoolIds': <String>[],
            'placeAreas': {'menezes': 'colva', 'joecons': 'colva', 'betalbatim': 'colva'}, 'dayTrips': [{'id': 'colva', 'name': 'Colva', 'date': '2027-01-24'}], 'dayTripAreas': ['Colva'],
            'stays': [
              {'id': 's1', 'name': 'Palm Grove Huts', 'address': 'Palolem Beach Road, Canacona', 'coordinates': {'lat': 15.01, 'lng': 74.02}, 'checkInDate': '2027-01-23', 'checkOutDate': '2027-01-26', 'checkInTime': '14:00', 'confirmationNumber': 'HX 88213', 'pricePerNight': 3200, 'currency': 'INR', 'googlePlaceId': 'gp1'},
            ],
          },
          {
            'id': 'north', 'name': 'Anjuna', 'baseCity': 'Anjuna', 'country': 'India', 'order': 1, 'startDate': '2027-01-26', 'endDate': '2027-01-28',
            'selectedPlaceIds': ['chapora'], 'discoveryPoolIds': ['flea', 'ashwem', 'morjim', 'arambol', 'vagator', 'sinquerim'], 'foodPoolIds': ['gunpowder'], 'marketPoolIds': ['flea'], 'stays': <Json>[],
          },
        ],
        'transfers': [{'id': 'x1', 'date': '2027-01-26', 'fromLegId': 'south', 'toLegId': 'north', 'label': 'Travel from Palolem to Anjuna'}],
        'bookings': [
          {'id': 'b1', 'type': 'flight', 'title': '6E 5324', 'provider': 'IndiGo', 'startDate': '2027-01-23', 'startTime': '07:10', 'endDate': '2027-01-23', 'endTime': '08:25', 'fromPlace': 'Bengaluru', 'toPlace': 'Goa', 'confirmationNumber': 'QX7P2L', 'cost': 18400, 'currency': 'INR'},
          {'id': 'b2', 'type': 'restaurant', 'title': 'Martin’s Corner', 'startDate': '2027-01-24', 'startTime': '12:20', 'notes': 'Table for five'},
        ],
        'checklist': [
          {'id': 'c1', 'text': 'Swimwear and a dry bag', 'category': 'packing', 'done': false},
          {'id': 'c2', 'text': 'Proper shoes', 'category': 'packing', 'done': true, 'assigneeId': 'aarav'},
          {'id': 'c3', 'text': 'Photo ID for everyone', 'category': 'documents', 'done': true},
          {'id': 'c4', 'text': 'Book a scooter for Anjuna', 'category': 'todo', 'done': false, 'dueDate': '2027-01-20', 'assigneeId': 'me'},
        ],
        'placeVotes': {'ashwem': ['aarav', 'meera'], 'chapora': ['aarav', 'meera', 'kabir', 'zoya', 'me'], 'butterfly': ['kabir']},
      },
      'itinerary': {
        'updatedAt': 'u1',
        'days': [
          {'dayNumber': 1, 'date': '2027-01-23', 'legId': 'south', 'dayType': 'sightseeing', 'stops': [_stop('p1', 'butterfly', 'Butterfly Beach', '10:30'), _stop('p2', 'agonda', 'Agonda Beach', '16:50', cost: 200), _stop('p3', 'cabo', 'Cabo de Rama Fort', '19:10', hype: 'worth-it')]},
          {'dayNumber': 2, 'date': '2027-01-24', 'legId': 'south', 'dayType': 'sightseeing', 'stops': [_stop('p4', 'menezes', 'Menezes Braganza House', '10:45', cost: 300, hype: 'hidden-gem'), _stop('p5', 'betalbatim', 'Betalbatim Beach', '14:00')]},
          {'dayNumber': 3, 'date': '2027-01-25', 'legId': 'south', 'dayType': 'sightseeing', 'stops': <Json>[]},
          {'dayNumber': 4, 'date': '2027-01-26', 'legId': 'north', 'dayType': 'transfer', 'stops': <Json>[]},
          {'dayNumber': 5, 'date': '2027-01-27', 'legId': 'north', 'dayType': 'sightseeing', 'stops': [_stop('p6', 'chapora', 'Chapora Fort', '15:40')]},
        ],
        'optionalPlaces': [{'placeId': 'lake', 'placeName': 'Carambolim Lake', 'reason': 'No day had room', 'legId': 'south'}],
      },
      'places': [
        _place('butterfly', 'Butterfly Beach', 'beach', 'butterfly'), _place('agonda', 'Agonda Beach', 'beach', 'agonda', rating: 4.7), _place('cabo', 'Cabo de Rama Fort', 'fort', 'cabo'), //
        _place('menezes', 'Menezes Braganza House', 'palace', 'mansion'), _place('joecons', 'Joecons Beach Shack', 'bar', 'shack', fee: 'Free entry'), _place('betalbatim', 'Betalbatim Beach', 'beach', 'palms'),
        _place('lake', 'Carambolim Lake', 'waterside', 'lake'), _place('dropadi', 'Dropadi', 'restaurant', 'bowl'), _place('chapora', 'Chapora Fort', 'fort', 'chapora'), _place('flea', 'Anjuna Flea Market', 'market', 'flea'),
        _place('ashwem', 'Ashwem Beach', 'beach', 'ashwem'), _place('morjim', 'Morjim Beach', 'beach', 'morjim'), _place('arambol', 'Arambol Sweet Water Lake', 'waterside', 'arambolsun'), _place('vagator', 'Vagator Beach', 'beach', 'vagator'),
        _place('sinquerim', 'Sinquerim Beach', 'beach', 'aguada'), _place('gunpowder', 'Gunpowder', 'restaurant', 'thali'),
      ],
      'people': [
        {'id': 'me', 'name': 'Asha Rao', 'role': 'owner'}, {'id': 'aarav', 'name': 'Aarav Shah', 'role': 'editor'}, {'id': 'meera', 'name': 'Meera Nair', 'role': 'editor'}, //
        {'id': 'kabir', 'name': 'Kabir Singh', 'role': 'editor'}, {'id': 'zoya', 'name': 'Zoya Khan', 'role': 'viewer'},
      ],
    };

/// A new trip for one: a town, dates, and nothing else.
Json bare() {
  final g = goa();
  final trip = g['trip'] as Json;
  final leg = {...(trip['legs'] as List).last as Json, 'selectedPlaceIds': <String>[], 'discoveryPoolIds': <String>[], 'foodPoolIds': <String>[], 'marketPoolIds': <String>[]};
  return {
    'version': 'v0',
    'trip': {...trip, 'legs': [leg], 'transfers': <Json>[], 'bookings': <Json>[], 'checklist': <Json>[], 'placeVotes': <String, dynamic>{}, 'startDate': '2027-01-26', 'viewerIds': ['zoya']},
    'places': <Json>[],
    'people': [(g['people'] as List).first],
  };
}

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
  Future<double> sizeMb() async => 0;
}

typedef _Call = ({String method, String path, Object? body, Map<String, dynamic>? query});

class _Api extends ApiClient {
  _Api(this.bundle) : super(_Tokens());
  Json bundle;

  /// No signal: everything but the trip itself fails.
  bool offline = false;
  final sent = <_Call>[];
  final comments = <Json>[
    {'id': 'm1', 'targetType': 'stop', 'targetId': 'p6', 'targetLabel': 'Chapora Fort', 'userId': 'aarav', 'userName': 'Aarav Shah', 'text': 'We are recreating the DCH shot. Non-negotiable.', 'createdAt': '2026-12-30T10:00:00.000Z'},
    {'id': 'm2', 'targetType': 'trip', 'targetId': '', 'userId': 'me', 'userName': 'Asha Rao', 'text': 'Who is bringing the speaker?', 'createdAt': '2026-12-31T08:00:00.000Z'},
  ];

  Json get trip => bundle['trip'] as Json;
  Json answer(Json change) {
    bundle = {...bundle, 'trip': {...trip, ...change}};
    return {'trip': trip};
  }

  @override
  Future<Uint8List?> bytes(String path, {Map<String, dynamic>? query}) async => null;

  @override
  Future<({Map<String, dynamic> data, String? message})> postFull(String path, {Object? body}) async => (data: await request('POST', path, body: body), message: null);

  @override
  Future<Map<String, dynamic>> request(String method, String path, {Object? body, Map<String, dynamic>? query}) async {
    if (path == '/trips/t1/offline-bundle') return bundle;
    if (offline) throw ApiException('No connection', offline: true);
    if (method != 'GET') sent.add((method: method, path: path, body: jsonDecode(jsonEncode(body)), query: query));
    final list = [for (final c in trip['checklist'] as List) c as Json];
    final b = body is Map ? body.cast<String, dynamic>() : const <String, dynamic>{};
    if (method == 'GET') {
      return switch (path) {
        '/trips/t1/comments' => {'comments': comments},
        '/trips/t1/members' => {
            'members': [{'id': 'aarav', 'name': 'Aarav Shah', 'email': 'aarav@example.com', 'role': 'editor'}],
            'pending': [if ((bundle['people'] as List).length > 1) {'email': 'rohan@example.com', 'role': 'editor', 'invitedAt': '2026-12-30T10:00:00.000Z'}],
          },
        '/trips/t1/checklist/suggestions' => {
            'suggestions': [
              {'text': 'ID / passport', 'category': 'documents'},
              {'text': 'Sunscreen, sunglasses & a hat', 'category': 'packing', 'reason': 'Up to 32°C expected'},
              {'text': 'Boarding passes / e-tickets', 'category': 'documents', 'reason': 'You have flights booked'},
            ],
          },
        '/trips/t1/itinerary/fits' => {
            'ideas': [
              for (final id in ['lake', 'joecons', 'ashwem'])
                {'placeId': id, 'name': id, 'minutes': 60, 'fits': [{'dayNumber': 3, 'date': '2027-01-25', 'index': 0, 'arrivalTime': '16:05', 'verdict': 'yes', 'pace': 'Easy', 'why': 'First thing, at 4:05 pm'}]},
            ],
          },
        '/places/search' => {
            'results': [{'googlePlaceId': 'new1', 'name': 'Reis Magos Fort', 'address': 'Verem, Anjuna, Goa', 'primaryType': 'historical_landmark'}],
          },
        '/places/cities' => {'cities': [{'name': 'Hampi', 'state': 'Karnataka', 'country': 'India', 'countryCode': 'IN', 'lat': 15.3, 'lng': 76.4}]},
        _ => <String, dynamic>{},
      };
    }
    if (path.startsWith('/trips/t1/checklist')) {
      final id = path.split('/').last;
      return answer({
        'checklist': switch (method) {
          'PATCH' => [for (final c in list) c['id'] == id ? {...c, ...b} : c],
          'DELETE' => [for (final c in list) if (c['id'] != id) c],
          _ => [...list, for (final (i, x) in (b['items'] as List).indexed) {'id': 'n$i${list.length}', 'done': false, ...x as Map}],
        },
      });
    }
    if (path == '/trips/t1/votes') {
      final votes = {...trip['placeVotes'] as Map};
      votes[b['placeId']] = [...(votes[b['placeId']] as List? ?? const []).where((v) => v != 'me'), if (b['voted'] == true) 'me'];
      return answer({'placeVotes': votes});
    }
    if (path.endsWith('/hotels/search')) {
      return {
        'hotels': [{'googlePlaceId': 'h1', 'name': 'Garden homestay', 'address': 'Anjuna', 'coordinates': {'lat': 15.5, 'lng': 73.7}, 'rating': 4.6, 'avgMinutesToPlaces': 8, 'photoUrl': 'http://example.test/photo?name=garden', 'bookingUrl': 'http://example.test/book'}],
      };
    }
    if (path == '/trips/t1/comments') {
      comments.add({'id': 'm9', 'targetType': 'trip', 'targetId': '', 'userId': 'me', 'userName': 'Asha Rao', 'text': b['text'], 'createdAt': '2026-12-31T09:00:00.000Z'});
      return {'comment': comments.last};
    }
    if (path == '/trips/t1/invites') return {'role': b['role'], 'url': 'http://example.test/join/abc', 'expiresAt': '2027-01-14', 'uses': 0};
    if (path == '/trips/t1') return answer(b);
    if (path.startsWith('/trips/t1/bookings')) return answer(const {});
    if (path.contains('/stays')) return answer(const {});
    return {};
  }

  Iterable<_Call> to(String path) => sent.where((c) => c.path == path);
}

/// InFrame linked, SpendLog too: the cards the app has today.
class _Links extends TripLinksNotifier {
  @override
  Future<TripLinks> build(String arg) async => TripLinks.fromJson({
        'canManage': false,
        'apps': {
          'spendlog': {'name': 'SpendLog', 'tagline': 'Split the trip.', 'enabled': true, 'status': 'linked', 'url': 'http://example.test/s', 'hasAccount': true, 'summary': {'totalSpentMinor': 1845000, 'currency': 'INR', 'myShareMinor': 615000, 'iOweMinor': 0, 'owedToMeMinor': 185000}},
        },
      });
}

class _NoLinks extends TripLinksNotifier {
  @override
  Future<TripLinks> build(String arg) async => throw ApiException('No connection', offline: true);
}

void main() {
  var fonts = false;
  final out = Platform.environment['TRIPPIN_TABS_OUT'];
  setUpAll(() async {
    dotenv.testLoad(fileInput: 'API_BASE_URL=http://example.test/api/v1\nWEB_URL=http://example.test');
    fonts = await loadFonts();
    if (out != null) Directory(out).createSync(recursive: true);
  });

  final shot = GlobalKey();

  Future<_Api> open(WidgetTester tester, Widget Function(TripBundle trip, bool canEdit) tab,
      {Json? bundle, String me = 'me', bool offline = false, TrippinLook look = TrippinLook.pop, Size size = const Size(411, 890), double letters = 1, bool still = true, bool page = false}) async {
    tester.view.physicalSize = size * 2;
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    final api = _Api(bundle ?? goa())..offline = offline;
    await tester.pumpWidget(ProviderScope(
      overrides: [
        storeProvider.overrideWithValue(_Store()),
        tokensProvider.overrideWithValue(_Tokens()),
        tilesProvider.overrideWithValue(_Tiles()),
        apiProvider.overrideWithValue(api),
        tripLinksProvider.overrideWith(offline ? _NoLinks.new : _Links.new),
        promoDismissalsProvider.overrideWith(_Dismissed.new),
        sessionProvider.overrideWith((ref) => SessionNotifier(ref, initial: Session(user: {'id': me, 'name': 'Asha Rao', 'email': 'asha@example.com'}, loading: false))),
      ],
      child: RepaintBoundary(
        key: shot,
        child: MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: look.theme,
          builder: (context, child) => MediaQuery(data: MediaQuery.of(context).copyWith(disableAnimations: still, textScaler: TextScaler.linear(letters)), child: child!),
          home: Consumer(builder: (context, ref, _) {
            final trip = ref.watch(bundleProvider('t1')).valueOrNull;
            if (trip == null) return const Scaffold();
            final body = tab(trip, trip.roleOf(me) != 'viewer');
            return page ? body : Scaffold(body: SafeArea(child: body));
          }),
        ),
      ),
    ));
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    return api;
  }

  /// Lets a tap's call, answer and catch-up happen.
  Future<void> settle(WidgetTester tester, [int ms = 600]) async {
    for (var i = 0; i < ms ~/ 50; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
  }

  Future<void> tapOn(WidgetTester tester, Finder f) async {
    await tester.ensureVisible(f.first);
    await tester.pump(const Duration(milliseconds: 50));
    await tester.tap(f.first);
    await settle(tester);
  }

  Future<void> picture(WidgetTester tester, String name) async {
    if (out == null || !fonts) return;
    await tester.runAsync(() async {
      for (final e in find.byType(Image).evaluate().toList()) {
        await precacheImage((e.widget as Image).image, e, onError: (_, _) {});
      }
    });
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 500));
    await tester.runAsync(() async {
      final image = await (shot.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 1.5);
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      File('$out/$name.png').writeAsBytesSync(bytes!.buffer.asUint8List());
    });
  }

  Widget places(TripBundle t, bool e) => PlacesTab(trip: t, canEdit: e);
  Widget booked(TripBundle t, bool e) => BookedTab(trip: t, canEdit: e);
  Widget crew(TripBundle t, bool e) => CrewTab(trip: t, canEdit: e);
  Widget pack(TripBundle t, bool e) => PackTab(trip: t, canEdit: e);
  Widget settings(TripBundle t, bool e) => const TripSettingsScreen(tripId: 't1');
  Widget swipe(TripBundle t, bool e) => const SwipeScreen(tripId: 't1');
  final all = {'places': places, 'booked': booked, 'crew': crew, 'pack': pack, 'settings': settings, 'swipe': swipe};
  const pages = {'settings', 'swipe'};

  group('fits', () {
    for (final look in TrippinLook.values) {
      for (final wide in [360.0, 411.0]) {
        for (final letters in [1.0, 1.3]) {
          testWidgets('${look.name} at $wide, letters x$letters', (t) async {
            if (!fonts) return markTestSkipped('Flutter fonts not available');
            for (final e in all.entries) {
              for (final b in [goa(), bare()]) {
                // Tall, so everything is laid out.
                await open(t, e.value, bundle: b, look: look, size: Size(wide, e.key == 'swipe' ? 740 : 4200), letters: letters, page: pages.contains(e.key));
                expect(t.takeException(), isNull, reason: '${e.key}, ${b['version']}');
                await t.pumpWidget(const SizedBox());
              }
            }
          });
        }
      }
    }

    testWidgets('the sheets, small phone and large letters', (t) async {
      if (!fonts) return markTestSkipped('Flutter fonts not available');
      final sheets = <Future<void> Function(BuildContext, TripBundle)>[
        (c, trip) => showAddBooking(c, tripId: 't1'),
        (c, trip) => showAddBooking(c, tripId: 't1', edit: trip.bookings.first),
        (c, trip) => showAddBooking(c, tripId: 't1', hopId: 'x1'),
        (c, trip) => showAddStay(c, tripId: 't1', legId: 'north'),
        (c, trip) => showStay(c, trip: trip, leg: trip.legs.first, stay: trip.legs.first.stays.first, raw: const {'pricePerNight': 3200}, canEdit: true),
        (c, trip) => showBooking(c, trip: trip, booking: trip.bookings.first, canEdit: true),
        (c, trip) => showInvite(c, trip: trip),
        (c, trip) => showPackItem(c, trip: trip, item: trip.checklist.first, onDelete: () {}),
        (c, trip) async => confirmPlanAgain(c),
      ];
      for (final s in sheets) {
        await open(t, (trip, e) => Builder(builder: (c) => Center(child: TextButton(onPressed: () => s(c, trip), child: const Text('go')))), size: const Size(360, 640), letters: 1.3);
        await t.tap(find.text('go'));
        await settle(t);
        expect(t.takeException(), isNull);
        expect(find.byType(TSheet), findsOneWidget);
        await t.pumpWidget(const SizedBox());
      }
    });
  });

  group('places', () {
    testWidgets('by town and day out, with the day each is on', (t) async {
      final api = await open(t, places);
      expect(find.text('Palolem'), findsOneWidget);
      expect(find.text('Colva'), findsOneWidget);
      expect(find.text('Day 2, Sun'), findsOneWidget);
      expect(find.text('Added to Day 2, Sun 24'), findsNWidgets(2));
      expect(find.text('Palace, about ₹300'), findsOneWidget);
      expect(find.text('Hidden gem'), findsOneWidget);
      expect(find.textContaining('have picked. Your turn.'), findsOneWidget);
      expect(find.text('Picked, no day yet'), findsOneWidget);
      expect(api.sent, isEmpty);
    });

    testWidgets('a plus puts it on its best day, with an Undo', (t) async {
      final api = await open(t, places, size: const Size(411, 3000));
      await tapOn(t, find.bySemanticsLabel('Put Joecons Beach Shack on its best day').last);
      expect(api.to('/trips/t1/itinerary').single.body, {'action': 'movePlaceToDay', 'placeId': 'joecons', 'toDayNumber': 3, 'targetIndex': 0});
      expect(find.text('Joecons Beach Shack is on Mon, 4:05 pm'), findsOneWidget);
      await tapOn(t, find.text('Undo'));
      expect(api.to('/trips/t1/itinerary').last.body, {'action': 'undo'});
      await settle(t, 1600);
    });

    testWidgets('filter, search the trip, then the map, and add', (t) async {
      final api = await open(t, places, size: const Size(411, 2400));
      await tapOn(t, find.text('Forts and history'));
      expect(find.text('Cabo de Rama Fort'), findsOneWidget);
      expect(find.text('Agonda Beach'), findsNothing);
      await tapOn(t, find.text('All'));
      await t.enterText(find.byType(TextField), 'reis');
      await settle(t, 900);
      expect(find.text('Reis Magos Fort'), findsOneWidget);
      await tapOn(t, find.text('Add'));
      expect(api.to('/trips/t1/places/from-search').single.body, {'legId': 'north', 'placeId': 'new1'});
      await t.enterText(find.byType(TextField), 'zz');
      await settle(t);
      expect(find.text('Nothing by that name yet'), findsOneWidget);
      await settle(t, 1600);
    });

    testWidgets('take a picked place off the list', (t) async {
      final api = await open(t, places);
      await tapOn(t, find.bySemanticsLabel('Take Carambolim Lake off the list'));
      expect(api.to('/trips/t1/places').single.query, {'legId': 'south', 'placeId': 'lake'});
      await settle(t, 1600);
    });

    testWidgets('someone who can only look can still want things', (t) async {
      final api = await open(t, places, me: 'zoya', size: const Size(411, 3000));
      expect(find.bySemanticsLabel(RegExp('on its best day')), findsNothing);
      expect(find.bySemanticsLabel(RegExp('off the list')), findsNothing);
      await tapOn(t, find.bySemanticsLabel(RegExp('^Say you want to go to Ashwem')));
      expect(api.to('/trips/t1/votes').single.body, {'placeId': 'ashwem', 'voted': true});
      await settle(t, 1600);
    });

    testWidgets('no signal: the heart goes back and says so', (t) async {
      await open(t, places, offline: true, size: const Size(411, 3000));
      await tapOn(t, find.bySemanticsLabel(RegExp('^Say you want to go to Ashwem')));
      expect(find.text('You’re offline. Changes need a connection.'), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp('^Say you want to go to Ashwem')), findsOneWidget);
    });

    testWidgets('a new trip: find places', (t) async {
      final api = await open(t, places, bundle: bare());
      await tapOn(t, find.text('Find places'));
      expect(api.to('/trips/t1/places/discover').single.body, {'legId': 'north'});
      await settle(t, 1600);
    });

    test('day words', () {
      final trip = TripBundle.fromJson(goa());
      expect(daysWords(trip.days.take(1).toList()), 'Day 1, Sat');
      expect(daysWords(trip.days.take(3).toList()), 'Days 1 to 3');
      expect(daysWords([trip.days[0], trip.days[2]]), 'Days 1 and 3');
      expect(daysWords(const []), isNull);
      expect(areasOf(trip).map((a) => a.title), ['Palolem', 'Colva', 'Anjuna']);
    });
  });

  group('swipe', () {
    testWidgets('buttons and swiping do the same, and the crew’s picks follow', (t) async {
      final api = await open(t, swipe, page: true);
      final deck = swipeDeck(TripBundle.fromJson(goa()), 'me');
      expect(deck.first.id, 'ashwem');
      expect(deck.map((p) => p.id), isNot(contains('chapora')));
      expect(find.text('1 of ${deck.length}'), findsOneWidget);
      expect(find.text('2 of the crew say yes'), findsOneWidget);
      await tapOn(t, find.bySemanticsLabel('Yes please'));
      expect(api.to('/trips/t1/votes').single.body, {'placeId': 'ashwem', 'voted': true});
      await t.drag(find.text(deck[1].name), const Offset(160, 0));
      await settle(t);
      expect(api.to('/trips/t1/votes').last.body, {'placeId': deck[1].id, 'voted': true});
      await t.drag(find.text(deck[2].name), const Offset(-160, 0));
      await settle(t);
      expect(api.to('/trips/t1/votes'), hasLength(2));
      expect(find.text('4 of ${deck.length}'), findsOneWidget);
      // A small nudge isn't an answer.
      await t.drag(find.text(deck[3].name), const Offset(60, 0));
      await settle(t);
      expect(find.text('4 of ${deck.length}'), findsOneWidget);
      for (var i = 3; i < deck.length; i++) {
        await tapOn(t, find.bySemanticsLabel('Skip it'));
      }
      expect(find.text('The crew has picked'), findsOneWidget);
      expect(find.text('3 of 5 say yes. Fits Mon, 4:05 pm'), findsOneWidget);
      await settle(t, 1600);
    });
  });

  group('booked', () {
    testWidgets('nights, stays, tickets and what’s missing', (t) async {
      await open(t, booked, size: const Size(411, 1800));
      expect(find.text('Two nights need a bed'), findsOneWidget);
      expect(find.text('3 of 5'), findsOneWidget);
      expect(find.text('Palm Grove Huts'), findsOneWidget);
      expect(find.text('A bed in Anjuna'), findsOneWidget);
      expect(find.text('Palolem to Anjuna'), findsOneWidget);
      expect(find.text('1 h 15 min'), findsOneWidget);
      expect(find.text('Martin’s Corner'), findsOneWidget);
    });

    testWidgets('add a stay: the town keeps its whole list', (t) async {
      final api = await open(t, booked, size: const Size(411, 1800));
      await tapOn(t, find.text('Add yours'));
      await t.enterText(find.byType(TextField).first, 'Aunty’s place');
      await tapOn(t, find.text('Save'));
      final body = api.to('/trips/t1/legs/north/stays').single.body as Map;
      final stay = (body['stays'] as List).single as Map;
      expect(stay..remove('id'), {'name': 'Aunty’s place', 'checkInDate': '2027-01-26', 'checkOutDate': '2027-01-28'});
      await settle(t, 1600);
    });

    testWidgets('find a stay nearby, and it fills the form', (t) async {
      final api = await open(t, booked, size: const Size(411, 1800));
      await tapOn(t, find.text('Find one'));
      expect(api.to('/trips/t1/legs/north/hotels/search').single.body, {'checkInDate': '2027-01-26', 'checkOutDate': '2027-01-28'});
      expect(find.text('About 8 min to your places, rated 4.6'), findsOneWidget);
      await tapOn(t, find.text('Garden homestay'));
      await tapOn(t, find.text('Save'));
      final stay = ((api.to('/trips/t1/legs/north/stays').single.body as Map)['stays'] as List).single as Map;
      expect(stay['googlePlaceId'], 'h1');
      expect(stay['coordinates'], {'lat': 15.5, 'lng': 73.7});
      expect(find.byType(TSheet), findsNothing);
      await settle(t, 1600);
    });

    testWidgets('change a stay without losing what isn’t shown', (t) async {
      final api = await open(t, booked, size: const Size(411, 1800));
      await tapOn(t, find.text('Palm Grove Huts'));
      expect(find.text('Take me back'), findsOneWidget);
      expect(find.text('Show to a driver'), findsOneWidget);
      await tapOn(t, find.text('Change it'));
      await tapOn(t, find.text('Save'));
      final stay = ((api.to('/trips/t1/legs/south/stays').single.body as Map)['stays'] as List).single as Map;
      expect(stay, ((goa()['trip'] as Map)['legs'] as List).first['stays'].first);
      await settle(t, 1600);
    });

    testWidgets('add a ticket for the way between towns', (t) async {
      final api = await open(t, booked, size: const Size(411, 1800));
      await tapOn(t, find.text('Palolem to Anjuna'));
      await tapOn(t, find.text('Bus'));
      await tapOn(t, find.text('Save'));
      expect(api.to('/trips/t1/bookings').single.body, {'type': 'bus', 'title': 'Palolem to Anjuna', 'startDate': '2027-01-26', 'fromPlace': 'Palolem', 'toPlace': 'Anjuna', 'transferId': 'x1'});
      await settle(t, 1600);
    });

    testWidgets('change and remove a booking', (t) async {
      final api = await open(t, booked, size: const Size(411, 1800));
      await tapOn(t, find.text('6E 5324'));
      expect(find.text('₹18,400'), findsOneWidget);
      await tapOn(t, find.text('Change it'));
      await tapOn(t, find.text('Save'));
      final raw = {...((goa()['trip'] as Map)['bookings'] as List).first as Map}..remove('id');
      expect(api.to('/trips/t1/bookings/b1').single.body, raw);
      await settle(t, 3600);
      await tapOn(t, find.text('6E 5324'));
      await tapOn(t, find.text('Change it'));
      await tapOn(t, find.text('Remove this booking'));
      expect(api.to('/trips/t1/bookings/b1').last.method, 'DELETE');
      await tapOn(t, find.text('Undo'));
      expect(api.to('/trips/t1/bookings').single.body, raw);
      await settle(t, 1600);
    });

    testWidgets('someone who can only look sees it all and changes nothing', (t) async {
      await open(t, booked, me: 'zoya', size: const Size(411, 1800));
      expect(find.text('Palm Grove Huts'), findsOneWidget);
      for (final s in ['Add a booking', 'Add yours', 'Find one']) {
        expect(find.text(s), findsNothing);
      }
      await tapOn(t, find.text('Palm Grove Huts'));
      expect(find.text('Take me back'), findsOneWidget);
      expect(find.text('Change it'), findsNothing);
    });

    testWidgets('nothing booked', (t) async {
      await open(t, booked, bundle: bare());
      expect(find.text('No beds yet'), findsOneWidget);
      expect(find.text('0 of 2'), findsOneWidget);
      await t.pumpWidget(const SizedBox());
      await open(t, booked, bundle: bare(), me: 'zoya');
      expect(find.text('Nothing booked yet'), findsOneWidget);
    });

    testWidgets('no signal: the form stays and says so', (t) async {
      await open(t, booked, offline: true, size: const Size(411, 1800));
      await tapOn(t, find.text('Add yours'));
      await t.enterText(find.byType(TextField).first, 'Aunty’s place');
      await tapOn(t, find.text('Save'));
      expect(find.text('You’re offline. Changes need a connection.'), findsOneWidget);
      expect(find.text('Aunty’s place'), findsOneWidget);
    });
  });

  group('crew', () {
    testWidgets('people, most wanted, apps and what’s said', (t) async {
      final api = await open(t, crew, size: const Size(411, 2000));
      expect(find.text('Can vote'), findsOneWidget);
      expect(find.text('rohan@example.com'), findsOneWidget);
      expect(find.textContaining('Everyone wants to go, Wed 3:40 pm'), findsOneWidget);
      expect(find.byType(ConnectedAppsSection), findsOneWidget);
      expect(find.textContaining('on Chapora Fort', findRichText: true), findsOneWidget);
      await t.enterText(find.byType(TextField), 'I have one');
      await settle(t, 100);
      await tapOn(t, find.text('Send'));
      expect(api.to('/trips/t1/comments').single.body, {'targetType': 'trip', 'targetId': '', 'text': 'I have one'});
      expect(find.text('I have one'), findsOneWidget);
    });

    testWidgets('the owner changes what someone can do', (t) async {
      final api = await open(t, crew);
      await tapOn(t, find.bySemanticsLabel(RegExp('^Aarav')));
      expect(find.text('aarav@example.com'), findsOneWidget);
      await tapOn(t, find.text('View and vote'));
      await tapOn(t, find.text('Save'));
      expect(api.to('/trips/t1/members/aarav/role').single.body, {'role': 'viewer'});
      await settle(t, 1600);
    });

    testWidgets('invite by link and by email', (t) async {
      final copied = <String>[];
      t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') copied.add((call.arguments as Map)['text'] as String);
        return null;
      });
      addTearDown(() => t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null));
      final api = await open(t, crew);
      await tapOn(t, find.text('Invite someone'));
      await tapOn(t, find.text('Copy the link'));
      expect(api.to('/trips/t1/invites').single.body, {'role': 'editor'});
      expect(copied, ['http://example.test/join/abc']);
      await t.enterText(find.byType(TextField).last, 'kabir@example.com');
      await tapOn(t, find.text('Send invite'));
      expect(api.to('/trips/t1/members').single.body, {'email': 'kabir@example.com'});
      await tapOn(t, find.text('View and vote'));
      expect(find.text('Send invite'), findsNothing);
      await settle(t, 1600);
    });

    testWidgets('someone who can only look still talks, but invites nobody', (t) async {
      await open(t, crew, me: 'zoya', size: const Size(411, 2000));
      expect(find.text('Invite someone'), findsNothing);
      expect(find.bySemanticsLabel(RegExp('^Aarav.*Change')), findsNothing);
      expect(find.text('Send'), findsOneWidget);
    });

    testWidgets('just you, and no signal', (t) async {
      await open(t, crew, bundle: bare(), offline: true);
      expect(find.text('Just you so far. Better with company?'), findsOneWidget);
      expect(find.text('No connection'), findsOneWidget);
      expect(find.text('Try again'), findsOneWidget);
    });
  });

  group('pack', () {
    testWidgets('a tick shows at once and is sent', (t) async {
      final api = await open(t, pack, size: const Size(411, 1500));
      expect(find.text('2 of 4 in the bag'), findsOneWidget);
      expect(find.text('Aarav has this'), findsOneWidget);
      await t.tap(find.text('Swimwear and a dry bag'));
      await t.pump();
      expect(find.text('3 of 4 in the bag'), findsOneWidget);
      await settle(t);
      expect(api.to('/trips/t1/checklist/c1').single.body, {'done': true});
      expect(find.text('3 of 4 in the bag'), findsOneWidget);
      await settle(t, 1600);
      expect(find.text('3 of 4 in the bag'), findsOneWidget);
    });

    testWidgets('fast ticks all count', (t) async {
      final api = await open(t, pack, size: const Size(411, 1500));
      await t.tap(find.text('Swimwear and a dry bag'));
      await t.tap(find.text('Book a scooter for Anjuna'));
      await t.pump();
      expect(find.text('All packed'), findsOneWidget);
      await settle(t, 2400);
      expect(api.sent, hasLength(2));
      expect(find.text('All packed'), findsOneWidget);
    });

    testWidgets('no signal: the tick goes back and says so', (t) async {
      await open(t, pack, offline: true, size: const Size(411, 1500));
      await t.tap(find.text('Swimwear and a dry bag'));
      await settle(t);
      expect(find.text('2 of 4 in the bag'), findsOneWidget);
      expect(find.text('You’re offline. Changes need a connection.'), findsOneWidget);
    });

    testWidgets('delete, then Undo puts it back as it was', (t) async {
      final api = await open(t, pack, size: const Size(411, 1500));
      await t.drag(find.text('Book a scooter for Anjuna'), const Offset(-400, 0));
      await settle(t);
      expect(api.to('/trips/t1/checklist/c4').single.method, 'DELETE');
      expect(find.text('Book a scooter for Anjuna'), findsNothing);
      await tapOn(t, find.text('Undo'));
      expect(api.to('/trips/t1/checklist').single.body, {'items': [{'text': 'Book a scooter for Anjuna', 'category': 'todo', 'done': false, 'dueDate': '2027-01-20', 'assigneeId': 'me'}]});
      await settle(t, 1600);
      expect(find.text('Book a scooter for Anjuna'), findsOneWidget);
    });

    testWidgets('add something, and hand it to someone', (t) async {
      final api = await open(t, pack, size: const Size(411, 1500));
      await tapOn(t, find.text('Add something'));
      await t.enterText(find.byType(TextField), 'Snorkel');
      await tapOn(t, find.text('Kabir'));
      await tapOn(t, find.text('Add'));
      expect(api.to('/trips/t1/checklist').single.body, {'items': [{'text': 'Snorkel', 'category': 'packing', 'assigneeId': 'kabir'}]});
      await settle(t, 1600);
    });

    testWidgets('ideas come from the plan', (t) async {
      final api = await open(t, pack, bundle: bare());
      expect(find.text('An empty bag'), findsOneWidget);
      await tapOn(t, find.bySemanticsLabel('Add Sunscreen, sunglasses & a hat'));
      expect(api.to('/trips/t1/checklist').single.body, {'items': [{'text': 'Sunscreen, sunglasses & a hat', 'category': 'packing'}]});
      await settle(t, 1600);
      expect(find.text('0 of 1 in the bag'), findsOneWidget);
    });

    testWidgets('someone who can only look can’t tick', (t) async {
      final api = await open(t, pack, me: 'zoya', size: const Size(411, 1500));
      await t.tap(find.text('Swimwear and a dry bag'));
      await settle(t);
      expect(api.sent, isEmpty);
      expect(find.text('Add something'), findsNothing);
      expect(find.text('Because of your plan'), findsNothing);
    });
  });

  group('trip settings', () {
    test('the form sends back everything it doesn’t change', () {
      final trip = goa()['trip'] as Json;
      final form = tripForm(trip);
      expect(form.containsKey('notes'), isFalse, reason: 'null isn’t taken');
      expect(legsOf(form).first.containsKey('arrivalTime'), isFalse);
      expect(legsOf(form).first['stays'], (trip['legs'] as List).first['stays']);
      expect(legsOf(form).first['selectedPlaceIds'], hasLength(5));
      expect(form['transfers'], trip['transfers']);
      moveTrip(form, '2027-02-01');
      expect((trip['legs'] as List).first['startDate'], '2027-01-23', reason: 'the trip itself is left alone');
    });

    test('moving the trip moves everything in it', () {
      final form = tripForm(goa()['trip'] as Json);
      moveTrip(form, '2027-01-30');
      expect((form['startDate'], form['endDate']), ('2027-01-30', '2027-02-04'));
      final south = legsOf(form).first;
      expect(((south['stays'] as List).first as Map)['checkOutDate'], '2027-02-02');
      expect(dayOutsOf(south).single['date'], '2027-01-31');
      expect(((form['transfers'] as List).single as Map)['date'], '2027-02-02');
    });

    test('nights: later towns follow, and a stay that no longer fits comes off', () {
      final form = tripForm(goa()['trip'] as Json);
      expect(setNights(form, 0, 4), isEmpty);
      expect(form['endDate'], '2027-01-29');
      expect(((legsOf(form).first['stays'] as List).single as Map)['checkOutDate'], '2027-01-27');
      expect(legsOf(form).last['startDate'], '2027-01-27');
      expect(((form['transfers'] as List).single as Map)['date'], '2027-01-27');
      setNights(form, 0, 1);
      expect(((legsOf(form).first['stays'] as List).single as Map)['checkOutDate'], '2027-01-24');
      final late = tripForm(goa()['trip'] as Json);
      (legsOf(late).first['stays'] as List).add({'id': 's2', 'name': 'Late Lodge', 'checkInDate': '2027-01-25', 'checkOutDate': '2027-01-26'});
      expect(setNights(late, 0, 2), ['Late Lodge']);
    });

    test('towns come and go', () {
      final form = tripForm(goa()['trip'] as Json);
      addTown(form, name: 'Hampi', state: 'Karnataka', country: 'India');
      expect(form['endDate'], '2027-01-30');
      expect((form['transfers'] as List), hasLength(2));
      removeTown(form, 1);
      expect(legsOf(form).map((l) => l['name']), ['Palolem', 'Hampi']);
      expect(legsOf(form).last['startDate'], '2027-01-26');
      expect(((form['transfers'] as List).single as Map)['toLegId'], legsOf(form).last['id']);
      expect(form['endDate'], '2027-01-28');
      addDayOut(legsOf(form).first, name: 'Hampi', lat: 1, lng: 2);
      expect(legsOf(form).first['dayTripAreas'], ['Colva', 'Hampi']);
    });

    testWidgets('one night more, saved, and offers to plan again', (t) async {
      final api = await open(t, settings, page: true, size: const Size(411, 2600));
      await tapOn(t, find.bySemanticsLabel('One night more in Palolem'));
      await tapOn(t, find.text('Packed'));
      await tapOn(t, find.text('Save'));
      final body = api.to('/trips/t1').single.body as Map;
      expect(body['endDate'], '2027-01-29');
      expect(body['travelStyle'], 'Fast Paced');
      expect(body['title'], 'Goa with the gang');
      expect((body['legs'] as List).first['stays'], hasLength(1));
      expect(find.text('Plan the days again?'), findsOneWidget);
      await tapOn(t, find.text('Plan again'));
      expect(api.to('/trips/t1/itinerary').single.body, {'action': 'generate'});
      await settle(t, 1600);
    });

    testWidgets('add a town', (t) async {
      await open(t, settings, page: true, size: const Size(411, 2600));
      await tapOn(t, find.text('Add a town or a day trip'));
      await t.enterText(find.byType(TextField).last, 'Hampi');
      await settle(t, 800);
      await tapOn(t, find.text('Hampi').last);
      await tapOn(t, find.text('Sleep there'));
      expect(find.text('Hampi'), findsOneWidget);
      expect(find.textContaining('23 to 30 January'), findsOneWidget);
    });

    testWidgets('delete asks first', (t) async {
      final api = await open(t, settings, page: true, size: const Size(411, 2600));
      await tapOn(t, find.text('Delete this trip'));
      expect(api.sent, isEmpty);
      await tapOn(t, find.text('Delete'));
      expect(api.sent.single.method, 'DELETE');
      expect(api.sent.single.path, '/trips/t1');
    });

    testWidgets('someone who can only look can save it and leave', (t) async {
      final api = await open(t, settings, page: true, me: 'zoya');
      expect(find.byType(TextField), findsNothing);
      expect(find.text('Save for offline'), findsOneWidget);
      await tapOn(t, find.text('Leave this trip'));
      await tapOn(t, find.text('Leave'));
      expect(api.to('/trips/t1/leave'), hasLength(1));
    });

    testWidgets('no signal: nothing is lost', (t) async {
      final api = await open(t, settings, page: true, size: const Size(411, 2600));
      await t.enterText(find.byType(TextField).first, 'Goa again');
      await settle(t, 100);
      api.offline = true;
      await tapOn(t, find.text('Save'));
      expect(find.text('You’re offline. Changes need a connection.'), findsOneWidget);
      expect(find.text('Goa again'), findsOneWidget);
    });
  });

  group('pictures', () {
    for (final look in TrippinLook.values) {
      testWidgets(look.name, (t) async {
        if (out == null || !fonts) return markTestSkipped('Set TRIPPIN_TABS_OUT to a folder for pictures');
        for (final e in all.entries) {
          await open(t, e.value, look: look, size: Size(411, e.key == 'swipe' ? 800 : (e.key == 'places' ? 2300 : 1700)), page: pages.contains(e.key));
          await picture(t, '${e.key}-${look.name}');
          await t.pumpWidget(const SizedBox());
        }
      });
    }
    testWidgets('empty, viewer, offline, large', (t) async {
      if (out == null || !fonts) return markTestSkipped('Set TRIPPIN_TABS_OUT to a folder for pictures');
      for (final e in all.entries) {
        for (final (name, who, b, off, letters) in [('empty', 'me', bare(), false, 1.0), ('viewer', 'zoya', goa(), false, 1.0), ('offline', 'me', goa(), true, 1.0), ('large', 'me', goa(), false, 1.3)]) {
          await open(t, e.value, bundle: b, me: who, offline: off, letters: letters, size: Size(360, e.key == 'swipe' ? 740 : 1500), page: pages.contains(e.key));
          await picture(t, '${e.key}-$name');
          await t.pumpWidget(const SizedBox());
        }
      }
    });
    testWidgets('sheets', (t) async {
      if (out == null || !fonts) return markTestSkipped('Set TRIPPIN_TABS_OUT to a folder for pictures');
      final sheets = <String, Future<void> Function(BuildContext, TripBundle)>{
        'booking-choose': (c, trip) => showAddBooking(c, tripId: 't1'),
        'booking-edit': (c, trip) => showAddBooking(c, tripId: 't1', edit: trip.bookings.first),
        'booking-view': (c, trip) => showBooking(c, trip: trip, booking: trip.bookings.first, canEdit: true),
        'stay-add': (c, trip) => showAddStay(c, tripId: 't1', legId: 'north'),
        'stay-view': (c, trip) => showStay(c, trip: trip, leg: trip.legs.first, stay: trip.legs.first.stays.first, raw: const {'pricePerNight': 3200, 'bookingUrl': 'https://example.test/x'}, canEdit: true),
        'stay-find': (c, trip) => showFindStay(c, tripId: 't1', legId: 'north'),
        'invite': (c, trip) => showInvite(c, trip: trip),
        'pack-item': (c, trip) => showPackItem(c, trip: trip, item: trip.checklist[1], onDelete: () {}),
      };
      for (final e in sheets.entries) {
        await open(t, (trip, _) => Builder(builder: (c) => Center(child: TextButton(onPressed: () => e.value(c, trip), child: const Text('go')))));
        await t.tap(find.text('go'));
        await settle(t);
        await picture(t, 'sheet-${e.key}');
        await t.pumpWidget(const SizedBox());
      }
    });
  });
}

class _Dismissed extends PromoDismissals {
  @override
  Future<Map<String, DateTime>> build() async => const {};
}
