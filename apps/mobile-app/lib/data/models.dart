import 'package:latlong2/latlong.dart';

import '../core/geo.dart';
import 'plan.dart';

typedef Json = Map<String, dynamic>;

LatLng? _point(dynamic v) {
  if (v is! Map) return null;
  final lat = (v['lat'] as num?)?.toDouble();
  final lng = (v['lng'] as num?)?.toDouble();
  return lat == null || lng == null ? null : LatLng(lat, lng);
}

String? _str(dynamic v) {
  final s = v?.toString().trim();
  return s == null || s.isEmpty ? null : s;
}

List<Json> _list(dynamic v) => (v as List?)?.whereType<Map>().map((e) => e.cast<String, dynamic>()).toList() ?? const [];

/// Someone on a trip.
class TripPerson {
  const TripPerson({this.id = '', required this.name, this.avatar, this.role = 'editor'});
  factory TripPerson.fromJson(Json j) => TripPerson(id: _str(j['id']) ?? '', name: _str(j['name']) ?? '', avatar: _str(j['avatar']), role: _str(j['role']) ?? 'editor');
  final String id, name;
  final String? avatar;

  /// owner, editor or viewer.
  final String role;
}

/// One city of a trip, as short as a ticket needs it.
class LegSummary {
  const LegSummary({required this.name, required this.startDate, required this.endDate, this.leaves, this.stay});
  factory LegSummary.fromJson(Json j) => LegSummary.of(Leg.fromJson(j));
  factory LegSummary.of(Leg l) => LegSummary(name: l.name, startDate: l.startDate.split('T').first, endDate: l.endDate.split('T').first, leaves: l.leaves.split('T').first, stay: l.stays.firstOrNull?.name);

  final String name, startDate, endDate;

  /// The day you move on, when it isn't [endDate].
  final String? leaves;

  /// Where you sleep there, when it's booked.
  final String? stay;

  int get nights {
    final a = DateTime.tryParse(startDate), b = DateTime.tryParse(leaves ?? endDate);
    return a == null || b == null ? 0 : (b.difference(a).inHours / 24).round();
  }

  Json toJson() => {
        'name': name,
        'startDate': startDate,
        'endDate': endDate,
        if (stay != null) 'stays': [{'name': stay}],
      };
}

/// A trip as the trips list shows it. Everything after [status] comes with the list from the server
/// and is empty for trips cached by an older version of the app.
class TripSummary {
  TripSummary({
    required this.id,
    required this.title,
    required this.city,
    required this.startDate,
    required this.endDate,
    this.status,
    this.transport = '',
    this.people = const [],
    this.legs = const [],
    this.checklist = const [],
    this.hasPlan,
    this.links = const {},
  });

  factory TripSummary.fromJson(Json j) => TripSummary(
        id: j['id'] as String,
        title: _str(j['title']) ?? 'Trip',
        city: _str(j['destinationCity']) ?? '',
        startDate: (j['startDate'] as String? ?? '').split('T').first,
        endDate: (j['endDate'] as String? ?? '').split('T').first,
        status: _str(j['status']),
        transport: _str(j['transportationMode']) ?? '',
        people: _list(j['people']).map((p) => TripPerson(name: _str(p['name']) ?? '', avatar: _str(p['avatar']))).toList(),
        legs: _legs(j['legs']).map(LegSummary.of).toList(),
        checklist: _list(j['checklist']).map(ChecklistItem.fromJson).where((c) => c.text.isNotEmpty).toList(),
        hasPlan: j['planInfo'] is Map ? (j['planInfo'] as Map)['hasPlan'] == true : null,
        links: {
          if (j['links'] is Map)
            for (final e in (j['links'] as Map).entries)
              if (e.value is Map && (e.value as Map)['enabled'] == true) '${e.key}': _str((e.value as Map)['status']) ?? 'pending',
        },
      );

  final String id, title, city, startDate, endDate, transport;
  final String? status;

  /// Who's going, the owner first (the server sends at most six).
  final List<TripPerson> people;
  final List<LegSummary> legs;
  final List<ChecklistItem> checklist;

  /// Whether there's a day-by-day plan; null when the server didn't say.
  final bool? hasPlan;

  /// The apps this trip is linked to: "spendlog" or "inframe" → "linked", "pending" or "error".
  final Map<String, String> links;

  /// The checklist items still to do.
  List<ChecklistItem> get todo => checklist.where((c) => !c.done).toList();

  Json toJson() => {
        'id': id,
        'title': title,
        'destinationCity': city,
        'startDate': startDate,
        'endDate': endDate,
        'status': status,
        'transportationMode': transport,
        'people': [for (final p in people) {'name': p.name, 'avatar': p.avatar}],
        'legs': [for (final l in legs) l.toJson()],
        'checklist': [for (final c in checklist) {'text': c.text, 'done': c.done, 'category': c.category}],
        if (hasPlan != null) 'planInfo': {'hasPlan': hasPlan},
        'links': {for (final e in links.entries) e.key: {'enabled': true, 'status': e.value}},
      };
}

class Stay {
  Stay({this.id = '', required this.name, this.address, this.point, this.checkInDate, this.checkOutDate, this.checkInTime, this.confirmation, this.notes});
  factory Stay.fromJson(Json j) => Stay(
        id: _str(j['id']) ?? '',
        name: _str(j['name']) ?? 'Stay',
        address: _str(j['address']),
        point: _point(j['coordinates']),
        checkInDate: _str(j['checkInDate']),
        checkOutDate: _str(j['checkOutDate']),
        checkInTime: _str(j['checkInTime']),
        confirmation: _str(j['confirmationNumber']),
        notes: _str(j['notes']),
      );
  final String id, name;
  final String? address, checkInDate, checkOutDate, checkInTime, confirmation, notes;
  final LatLng? point;

  /// The stay you sleep at on [date] (check-in ≤ date < check-out).
  bool covers(String date) =>
      (checkInDate == null || checkInDate!.compareTo(date) <= 0) && (checkOutDate == null || date.compareTo(checkOutDate!) < 0);
}

class DayTrip {
  DayTrip({required this.name, this.date, this.point});
  factory DayTrip.fromJson(Json j) => DayTrip(name: _str(j['name']) ?? '', date: _str(j['date']), point: _point(j['coordinates']));
  final String name;
  final String? date;
  final LatLng? point;
}

/// A trip's cities in order, each knowing when you leave it.
List<Leg> _legs(dynamic json) {
  final legs = _list(json);
  String day(Json l, String key) => (_str(l[key]) ?? '').split('T').first;
  return [
    for (final (i, l) in legs.indexed)
      Leg.fromJson(l, leaves: i + 1 < legs.length && day(legs[i + 1], 'startDate').compareTo(day(l, 'endDate')) > 0 && DateTime.tryParse(day(l, 'endDate')) != null ? _nextDay(day(l, 'endDate')) : null),
  ];
}

String _nextDay(String ymd) {
  final d = DateTime.parse('${ymd}T12:00:00Z').add(const Duration(days: 1));
  return d.toIso8601String().split('T').first;
}

class Leg {
  Leg({required this.id, required this.name, required this.baseCity, required this.startDate, required this.endDate, required this.stays, required this.dayTrips, String? leaves}) : leaves = leaves ?? endDate;
  factory Leg.fromJson(Json j, {String? leaves}) {
    final stays = _list(j['stays']).map(Stay.fromJson).toList();
    // Older trips keep a single hotel on the city instead of a stays list.
    if (stays.isEmpty && _str(j['hotelName']) != null) {
      stays.add(Stay(name: j['hotelName'] as String, address: _str(j['hotelAddress']), point: _point(j['hotelCoordinates'])));
    }
    return Leg(
      id: j['id'] as String? ?? '',
      name: _str(j['name']) ?? _str(j['baseCity']) ?? '',
      baseCity: _str(j['baseCity']) ?? '',
      startDate: _str(j['startDate']) ?? '',
      endDate: _str(j['endDate']) ?? '',
      leaves: leaves,
      stays: stays,
      dayTrips: _list(j['dayTrips']).map(DayTrip.fromJson).where((d) => d.name.isNotEmpty).toList(),
    );
  }
  final String id, name, baseCity, startDate, endDate;

  /// The day you move on. The day of a move belongs to the next city, so this can be the day after
  /// [endDate].
  final String leaves;
  final List<Stay> stays;
  final List<DayTrip> dayTrips;

  Stay? stayOn(String date) {
    for (final s in stays) {
      if (s.covers(date)) return s;
    }
    return stays.isEmpty ? null : stays.first;
  }
}

class Booking {
  Booking({this.id = '', this.raw = const {}, required this.type, required this.title, this.provider, this.confirmation, this.startDate, this.startTime, this.fromPlace, this.toPlace, this.notes});
  factory Booking.fromJson(Json j) => Booking(
        id: _str(j['id']) ?? '',
        raw: j,
        type: _str(j['type']) ?? 'other',
        title: _str(j['title']) ?? 'Booking',
        provider: _str(j['provider']),
        confirmation: _str(j['confirmationNumber']),
        startDate: _str(j['startDate']),
        startTime: _str(j['startTime']),
        fromPlace: _str(j['fromPlace']),
        toPlace: _str(j['toPlace']),
        notes: _str(j['notes']),
      );
  /// Everything the server keeps about it, to send back when it's edited.
  final Json raw;
  final String id, type, title;
  final String? provider, confirmation, startDate, startTime, fromPlace, toPlace, notes;
}

class ChecklistItem {
  ChecklistItem({this.id = '', this.assigneeId, required this.text, required this.done, required this.category});
  factory ChecklistItem.fromJson(Json j) =>
      ChecklistItem(id: _str(j['id']) ?? '', assigneeId: _str(j['assigneeId']), text: _str(j['text']) ?? _str(j['title']) ?? '', done: j['done'] == true, category: _str(j['category']) ?? 'todo');
  final String id, text, category;
  final String? assigneeId;
  final bool done;
}

class VisitIntel {
  VisitIntel({this.bestTime, this.avoidTime, this.why, this.tips = const [], this.entryFee, this.hype});
  factory VisitIntel.fromJson(Json j) => VisitIntel(
        bestTime: _str(j['bestTime']),
        avoidTime: _str(j['avoidTime']),
        why: _str(j['why']),
        tips: (j['tips'] as List?)?.map((e) => e.toString()).toList() ?? const [],
        entryFee: _str(j['entryFee']),
        hype: _str(j['hypeLevel']),
      );
  final String? bestTime, avoidTime, why, entryFee, hype;
  final List<String> tips;
}

enum StopKind { visit, meal, ret, transfer }

class Stop {
  Stop({
    required this.id,
    required this.placeId,
    required this.name,
    required this.arrival,
    required this.departure,
    required this.visitMinutes,
    required this.travelMinutes,
    required this.kind,
    this.point,
    this.category,
    this.mealType,
    this.notes,
    this.intel,
    this.hoursToday,
    this.travelKm,
    this.status,
    this.warnings = const [],
    this.locked = false,
    this.fixedStart,
    this.cost,
    this.autoPicked = false,
    this.forSunset = false,
    this.estimated = false,
  });

  factory Stop.fromJson(Json j) {
    final type = j['stopType'] as String?;
    return Stop(
      id: j['id'] as String,
      placeId: j['placeId'] as String? ?? '',
      name: _str(j['placeName']) ?? 'Stop',
      arrival: j['arrivalTime'] as String? ?? '',
      departure: j['departureTime'] as String? ?? '',
      visitMinutes: (j['visitDurationMinutes'] as num?)?.round() ?? 0,
      travelMinutes: (j['travelDurationMinutes'] as num?)?.round() ?? 0,
      kind: switch (type) { 'meal' => StopKind.meal, 'return' => StopKind.ret, 'transfer' => StopKind.transfer, _ => StopKind.visit },
      point: _point(j['coordinates']),
      category: _str(j['category']),
      mealType: _str(j['mealType']),
      notes: _str(j['notes']),
      intel: j['visitIntel'] is Map ? VisitIntel.fromJson((j['visitIntel'] as Map).cast<String, dynamic>()) : null,
      hoursToday: _str(j['openingHoursToday']),
      travelKm: (j['travelDistanceKm'] as num?)?.toDouble(),
      status: _str(j['status']),
      warnings: (j['warnings'] as List?)?.map((e) => e.toString()).toList() ?? const [],
      locked: j['locked'] == true,
      fixedStart: _str(j['fixedStartTime']),
      cost: (j['cost'] as num?)?.toDouble(),
      autoPicked: j['autoPicked'] == true,
      forSunset: j['forSunset'] == true,
      estimated: j['travelSource'] == 'estimate',
    );
  }

  final String id, placeId, name, arrival, departure;
  final int visitMinutes, travelMinutes;
  final StopKind kind;
  final LatLng? point;
  final String? category, mealType, notes, hoursToday, status;
  final VisitIntel? intel;
  final double? travelKm;
  final List<String> warnings;

  /// Pinned: planning again keeps it on this day.
  final bool locked;

  /// A booked time the day works around, HH:mm.
  final String? fixedStart;
  final double? cost;

  /// The planner chose this restaurant and may change it when the day changes.
  final bool autoPicked;

  /// Timed so you're here as the sun goes down.
  final bool forSunset;

  /// The way here is worked out from the distance, not from a real route.
  final bool estimated;

  /// Can be dragged, moved, swapped or taken out. The way between cities and back can't.
  bool get editable => kind == StopKind.visit || kind == StopKind.meal;

  bool get isMealSlot => kind == StopKind.meal && placeId.isEmpty;
  bool get done => status == 'done';
  bool get skipped => status == 'skipped';

  /// "Breakfast", "Lunch" … for meal stops.
  String get mealLabel => switch (mealType) { 'breakfast' => 'Breakfast', 'tiffin' => 'Snacks', 'dinner' => 'Dinner', _ => 'Lunch' };

  String get title => switch (kind) {
        StopKind.meal => placeId.isEmpty ? mealLabel : '$mealLabel · $name',
        StopKind.ret => name.replaceFirst(RegExp(r'^Return to\s+', caseSensitive: false), 'Back to '),
        _ => name,
      };
}

class Day {
  Day({required this.number, required this.date, required this.stops, this.legId, this.legName, this.dressCode, this.transferLabel, this.type, this.startTime});
  factory Day.fromJson(Json j) => Day(
        number: (j['dayNumber'] as num).toInt(),
        date: (j['date'] as String? ?? '').split('T').first,
        stops: _list(j['stops']).map(Stop.fromJson).toList(),
        legId: _str(j['legId']),
        legName: _str(j['legName']),
        dressCode: _str(j['dressCode']),
        transferLabel: _str(j['transferLabel']),
        type: _str(j['dayType']),
        startTime: _str(j['startTime']),
      );
  final int number;
  final String date;
  final List<Stop> stops;
  final String? legId, legName, dressCode, transferLabel;

  /// sightseeing, transfer or free.
  final String? type;

  /// This day's own start, HH:mm, when it isn't the trip's usual one.
  final String? startTime;

  /// A day spent getting from one city to the next, or one with nothing to do, takes no stops.
  bool get takesStops => type != 'transfer' && type != 'free';

  List<Stop> get visits => stops.where((s) => s.kind == StopKind.visit).toList();
}

class Place {
  Place({required this.id, required this.name, this.address, this.point, this.category, this.rating, this.ratingCount, this.weekdayHours = const [], this.entryFee, this.priceLevel, this.description, this.photoName, this.kind, this.minutes});
  factory Place.fromJson(Json j) => Place(
        id: j['googlePlaceId'] as String,
        name: _str(j['name']) ?? '',
        address: _str(j['address']),
        point: _point(j['coordinates']),
        category: _str(j['category']),
        rating: (j['rating'] as num?)?.toDouble(),
        ratingCount: (j['userRatingCount'] as num?)?.toInt(),
        weekdayHours: (j['weekdayDescriptions'] as List?)?.map((e) => e.toString()).toList() ?? const [],
        entryFee: _str(j['entryFee']),
        priceLevel: _str(j['priceLevel']),
        description: _str(j['description']),
        photoName: _str(j['photoName']),
        kind: _str(j['kind']),
        minutes: (j['minutes'] as num?)?.round(),
      );
  final String id, name;
  final String? address, category, entryFee, priceLevel, description;

  /// For [placePhotoUrl].
  final String? photoName;

  /// beach, fort, temple… (the planner's word for it).
  final String? kind;

  /// How long to plan for it.
  final int? minutes;
  final LatLng? point;
  final double? rating;
  final int? ratingCount;
  final List<String> weekdayHours;
}

class DayRoute {
  DayRoute({required this.dayNumber, required this.points, required this.km, required this.minutes});
  factory DayRoute.fromJson(Json j) {
    final overview = j['overviewPolyline'] as String? ?? '';
    final segments = (j['segmentPolylines'] as List?)?.map((e) => e.toString()).toList() ?? const [];
    final points = overview.isNotEmpty ? decodePolyline(overview) : segments.expand(decodePolyline).toList();
    return DayRoute(
      dayNumber: (j['dayNumber'] as num).toInt(),
      points: points,
      km: (j['totalDistanceKm'] as num?)?.toDouble() ?? 0,
      minutes: (j['totalDurationMinutes'] as num?)?.round() ?? 0,
    );
  }
  final int dayNumber;
  final List<LatLng> points;
  final double km;
  final int minutes;
}

class DayWeather {
  DayWeather({required this.date, required this.icon, required this.summary, required this.max, required this.min, this.rainChance, required this.forecast, this.sunrise, this.sunset});
  factory DayWeather.fromJson(Json j) => DayWeather(
        date: j['date'] as String,
        icon: j['icon'] as String? ?? '',
        summary: j['summary'] as String? ?? '',
        max: (j['tempMaxC'] as num?)?.round() ?? 0,
        min: (j['tempMinC'] as num?)?.round() ?? 0,
        rainChance: (j['rainChance'] as num?)?.round(),
        forecast: j['kind'] == 'forecast',
        sunrise: _str(j['sunrise']),
        sunset: _str(j['sunset']),
      );
  final String date, icon, summary;
  final int max, min;
  final int? rainChance;
  final bool forecast;
  /// Local time, HH:mm.
  final String? sunrise, sunset;
}

class SafetyPlace {
  SafetyPlace({required this.kind, required this.name, required this.point, required this.near, this.phone});
  factory SafetyPlace.fromJson(Json j) => SafetyPlace(
        kind: j['kind'] as String? ?? 'hospital',
        name: _str(j['name']) ?? '',
        point: _point(j['coordinates']) ?? const LatLng(0, 0),
        near: _str(j['near']) ?? '',
        phone: _str(j['phone']),
      );
  final String kind, name, near;
  final LatLng point;
  final String? phone;
}

class EmergencyNumber {
  EmergencyNumber(this.label, this.number);
  final String label, number;
}

/// Everything about one trip, as saved on the phone.
class TripBundle {
  TripBundle({
    required this.raw,
    required this.version,
    required this.id,
    required this.title,
    required this.city,
    required this.country,
    required this.startDate,
    required this.endDate,
    required this.transport,
    required this.legs,
    required this.bookings,
    required this.checklist,
    required this.days,
    required this.places,
    required this.routes,
    required this.weather,
    required this.safety,
    required this.emergency,
    required this.generatedAt,
  });

  factory TripBundle.fromJson(Json j) {
    final trip = (j['trip'] as Map).cast<String, dynamic>();
    final itinerary = j['itinerary'] is Map ? (j['itinerary'] as Map).cast<String, dynamic>() : null;
    final legs = _legs(trip['legs']);
    if (legs.isEmpty) {
      // Single-city trips from before legs existed.
      legs.add(Leg.fromJson({
        'id': '',
        'name': trip['destinationCity'],
        'baseCity': trip['destinationCity'],
        'startDate': trip['startDate'],
        'endDate': trip['endDate'],
        'hotelName': trip['hotelName'],
        'hotelAddress': trip['hotelAddress'],
        'hotelCoordinates': trip['hotelCoordinates'],
      }));
    }
    return TripBundle(
      raw: j,
      version: j['version'] as String? ?? '',
      id: trip['id'] as String,
      title: _str(trip['title']) ?? 'Trip',
      city: _str(trip['destinationCity']) ?? '',
      country: _str(trip['destinationCountry']) ?? '',
      startDate: (trip['startDate'] as String? ?? '').split('T').first,
      endDate: (trip['endDate'] as String? ?? '').split('T').first,
      transport: _str(trip['transportationMode']) ?? '',
      legs: legs,
      bookings: _list(trip['bookings']).map(Booking.fromJson).toList(),
      checklist: _list(trip['checklist']).map(ChecklistItem.fromJson).where((c) => c.text.isNotEmpty).toList(),
      days: _list(itinerary?['days']).map(Day.fromJson).toList(),
      places: {for (final p in _list(j['places']).map(Place.fromJson)) p.id: p},
      routes: {for (final r in _list(j['routes']).map(DayRoute.fromJson)) r.dayNumber: r},
      weather: {for (final w in _list(j['weather']).map(DayWeather.fromJson)) w.date: w},
      safety: _list(j['safety']).map(SafetyPlace.fromJson).toList(),
      emergency: _list(j['emergencyNumbers']).map((e) => EmergencyNumber(e['label'] as String, e['number'] as String)).toList(),
      generatedAt: DateTime.tryParse(j['generatedAt'] as String? ?? '') ?? DateTime.now(),
    );
  }

  final Json raw;
  final String version, id, title, city, country, startDate, endDate, transport;
  final List<Leg> legs;
  final List<Booking> bookings;
  final List<ChecklistItem> checklist;
  final List<Day> days;
  final Map<String, Place> places;
  final Map<int, DayRoute> routes;
  final Map<String, DayWeather> weather;
  final List<SafetyPlace> safety;
  final List<EmergencyNumber> emergency;
  final DateTime generatedAt;

  Json get _trip => (raw['trip'] as Map).cast<String, dynamic>();
  Json? get _plan => raw['itinerary'] is Map ? (raw['itinerary'] as Map).cast<String, dynamic>() : null;

  /// Each day's verdict and what's worth fixing. Empty for trips saved by an older version.
  late final PlanReview review = PlanReview.fromJson(raw['review'] is Map ? (raw['review'] as Map).cast<String, dynamic>() : null);

  /// Everyone on the trip, the owner first.
  late final List<TripPerson> people = _list(raw['people']).map(TripPerson.fromJson).toList();

  /// Picked for the trip, or taken off a day: not on the plan, with the reason.
  late final List<WaitingPlace> waiting = _list(_plan?['optionalPlaces']).map(WaitingPlace.fromJson).where((p) => p.placeId.isNotEmpty).toList();

  /// Who wants to go: place → people's ids.
  late final Map<String, List<String>> votes = {
    if (_trip['placeVotes'] is Map)
      for (final e in (_trip['placeVotes'] as Map).entries) '${e.key}': (e.value as List? ?? const []).map((v) => '$v').toList(),
  };

  /// The last change, when it can be undone ("Move Chapora Fort to Wed").
  String? get undoLabel => _str(_plan?['undoLabel']);

  /// Place ids picked for each city, by its id.
  late final Map<String, Set<String>> picked = {
    for (final l in _list(_trip['legs'])) _str(l['id']) ?? '': {for (final id in (l['selectedPlaceIds'] as List? ?? const [])) '$id'},
  };

  /// Place id → the day it's on.
  late final Map<String, ({Day day, Stop stop})> onPlan = {
    for (final d in days)
      for (final s in d.stops)
        if (s.placeId.isNotEmpty) s.placeId: (day: d, stop: s),
  };

  /// "owner", "editor", "viewer"; the owner when the trip was saved by an older version.
  String roleOf(String? userId) {
    if (userId == null || _trip['userId'] == null || '${_trip['userId']}' == userId) return 'owner';
    return (_trip['viewerIds'] as List? ?? const []).any((v) => '$v' == userId) ? 'viewer' : 'editor';
  }

  /// The trip as the server keeps it, for the settings sheet.
  Json get tripJson => _trip;

  Day? dayNumber(int n) => days.where((d) => d.number == n).firstOrNull;

  TripSummary get summary => TripSummary(
        id: id,
        title: title,
        city: city,
        startDate: startDate,
        endDate: endDate,
        transport: transport,
        legs: legs.map(LegSummary.of).toList(),
        checklist: checklist,
        hasPlan: days.isNotEmpty,
      );

  Leg legFor(Day day) => legs.firstWhere((l) => l.id == day.legId, orElse: () => legs.first);

  /// Where you sleep the night of [day] — where "take me back" goes.
  Stay? stayFor(Day day) => legFor(day).stayOn(day.date);

  /// "Day trip to Ujjain" when the day is one of the city's fixed day trips.
  String? dayTripName(Day day) {
    for (final d in legFor(day).dayTrips) {
      if (d.date == day.date) return d.name;
    }
    return null;
  }

  Day? dayOn(String date) {
    for (final d in days) {
      if (d.date == date) return d;
    }
    return null;
  }

  /// Every point worth having map tiles for.
  List<LatLng> get allPoints => [
        for (final d in days) ...d.stops.map((s) => s.point).whereType<LatLng>(),
        for (final l in legs) ...l.stays.map((s) => s.point).whereType<LatLng>(),
      ];
}

/// Something that happened on a trip while you were away (GET /notifications).
class TripAlert {
  const TripAlert({required this.id, required this.type, required this.title, required this.message, this.tripId, required this.read, required this.at});
  factory TripAlert.fromJson(Json j) => TripAlert(
        id: '${j['id'] ?? ''}',
        type: _str(j['type']) ?? '',
        title: _str(j['title']) ?? 'Trippin',
        message: _str(j['message']) ?? '',
        tripId: _str(j['tripId']),
        read: j['read'] == true,
        at: DateTime.tryParse('${j['createdAt'] ?? ''}')?.toLocal() ?? DateTime.now(),
      );
  final String id, type, title, message;
  final String? tripId;
  final bool read;
  final DateTime at;

  TripAlert asRead() => TripAlert(id: id, type: type, title: title, message: message, tripId: tripId, read: true, at: at);
  Json toJson() => {'id': id, 'type': type, 'title': title, 'message': message, 'tripId': tripId, 'read': read, 'createdAt': at.toUtc().toIso8601String()};
}
