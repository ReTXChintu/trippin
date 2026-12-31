import '../../../data/models.dart';
import 'tab_kit.dart';

/// The trip as its form: PATCH /trips/:id takes all of it, so everything that isn't changed goes
/// back as it came. A copy: changing it leaves the trip alone.
Json tripForm(Json trip) {
  final hotel = trip['hotelCoordinates'];
  final form = (withoutNulls({
    for (final k in const [
      'title', 'destinationCity', 'destinationState', 'destinationCountry', 'arrivalTime', 'departureTime', 'hotelName', 'hotelAddress', //
      'dailyStartTime', 'dailyEndTime', 'useFlexibleSchedule', 'transportationMode', 'travelStyle', 'budgetLevel', 'currency', 'budgetAmount', 'notes', 'status',
    ])
      k: trip[k],
    'startDate': '${trip['startDate'] ?? ''}'.split('T').first,
    'endDate': '${trip['endDate'] ?? ''}'.split('T').first,
    if (hotel is Map && hotel['lat'] is num && hotel['lng'] is num) ...{'hotelLat': '${hotel['lat']}', 'hotelLng': '${hotel['lng']}'},
    'legs': trip['legs'] ?? const [],
    'transfers': trip['transfers'] ?? const [],
    'interests': trip['interests'] ?? const [],
    'mustVisitPlaces': trip['mustVisitPlaces'] ?? const [],
    'excludedPlaces': trip['excludedPlaces'] ?? const [],
  }) as Map)
      .cast<String, dynamic>();
  final legs = [for (final l in form['legs'] as List) (l as Map).cast<String, dynamic>()];
  for (final l in legs) {
    l['startDate'] = '${l['startDate'] ?? ''}'.split('T').first;
    l['endDate'] = '${l['endDate'] ?? ''}'.split('T').first;
    // The server takes a town's times as HH:mm or not at all.
    for (final k in const ['arrivalTime', 'departureTime']) {
      if (l[k] == '') l.remove(k);
    }
  }
  legs.sort((a, b) => ((a['order'] as num?) ?? 0).compareTo((b['order'] as num?) ?? 0));
  form['legs'] = legs;
  form['transfers'] = [for (final t in form['transfers'] as List) (t as Map).cast<String, dynamic>()];
  return form;
}

List<Json> legsOf(Json form) => (form['legs'] as List).cast<Json>();
List<Json> _hops(Json form) => (form['transfers'] as List).cast<Json>();

/// The day you move on from a town: the day of a move belongs to the next one.
String _leaves(List<Json> legs, int at) {
  final end = legs[at]['endDate'] as String;
  return at + 1 < legs.length && (legs[at + 1]['startDate'] as String).compareTo(end) > 0 ? addDays(end, 1) : end;
}

int nightsIn(List<Json> legs, int at) => daysBetween(legs[at]['startDate'] as String, _leaves(legs, at));

void _shift(Json j, String key, int days) {
  final v = j[key];
  if (v is String && DateTime.tryParse(v) != null) j[key] = addDays(v.split('T').first, days);
}

/// Moves a town and everything dated in it: its stays and its day trips.
void _shiftLeg(Json leg, int days) {
  _shift(leg, 'startDate', days);
  _shift(leg, 'endDate', days);
  for (final s in (leg['stays'] as List? ?? const []).whereType<Map>()) {
    _shift(s.cast<String, dynamic>(), 'checkInDate', days);
    _shift(s.cast<String, dynamic>(), 'checkOutDate', days);
  }
  for (final d in (leg['dayTrips'] as List? ?? const []).whereType<Map>()) {
    _shift(d.cast<String, dynamic>(), 'date', days);
  }
}

/// The trip runs from its first town to its last.
void _span(Json form) {
  final legs = legsOf(form);
  if (legs.isEmpty) return;
  for (final (i, l) in legs.indexed) {
    l['order'] = i;
  }
  form['startDate'] = legs.first['startDate'];
  form['endDate'] = legs.last['endDate'];
}

/// The whole trip starts on another day; everything in it moves along.
void moveTrip(Json form, String start) {
  final days = daysBetween(form['startDate'] as String, start);
  if (days == 0) return;
  for (final l in legsOf(form)) {
    _shiftLeg(l, days);
  }
  for (final t in _hops(form)) {
    _shift(t, 'date', days);
  }
  _shift(form, 'startDate', days);
  _shift(form, 'endDate', days);
  _span(form);
}

/// More or fewer nights in a town; the towns after it move. Answers with the stays that no longer
/// fit: they come off.
List<String> setNights(Json form, int at, int nights) {
  final legs = legsOf(form);
  final leg = legs[at];
  final change = nights - nightsIn(legs, at);
  if (change == 0 || nights < 0) return const [];
  final oldEnd = _leaves(legs, at), end = addDays(oldEnd, change);
  _shift(leg, 'endDate', change);
  final lost = <String>[];
  final stays = <Json>[];
  for (final s in (leg['stays'] as List? ?? const []).whereType<Map>().map((s) => s.cast<String, dynamic>())) {
    if ('${s['checkInDate']}'.compareTo(end) >= 0) {
      lost.add('${s['name']}');
      continue;
    }
    // The stay you leave from goes with the day you leave.
    if ('${s['checkOutDate']}'.compareTo(end) > 0 || (change > 0 && s['checkOutDate'] == oldEnd)) s['checkOutDate'] = end;
    stays.add(s);
  }
  leg['stays'] = stays;
  for (final d in (leg['dayTrips'] as List? ?? const []).whereType<Map>()) {
    if (d['date'] is String && (d['date'] as String).compareTo(end) > 0) d.remove('date');
  }
  final later = legs.skip(at + 1).toList();
  for (final l in later) {
    _shiftLeg(l, change);
  }
  final ids = {for (final l in later) l['id']};
  for (final t in _hops(form)) {
    if (ids.contains(t['toLegId'])) _shift(t, 'date', change);
  }
  _span(form);
  return lost;
}

Json _hop(Json from, Json to) => {
      'id': newId(),
      'date': to['startDate'],
      'fromLegId': from['id'],
      'toLegId': to['id'],
      'label': 'Travel from ${from['baseCity']} to ${to['baseCity']}',
    };

/// Another town at the end of the trip.
void addTown(Json form, {required String name, String? state, String? country, int nights = 2}) {
  final legs = legsOf(form);
  final start = legs.last['endDate'] as String;
  // The day you move is the new town's.
  if (start.compareTo(legs.last['startDate'] as String) > 0) _shift(legs.last, 'endDate', -1);
  final leg = <String, dynamic>{
    'id': newId(),
    'name': name,
    'baseCity': name,
    'dayTripAreas': <String>[],
    'startDate': start,
    'endDate': addDays(start, nights),
    'state': ?state,
    'country': country ?? form['destinationCountry'],
    'order': legs.length,
    'discoveryPoolIds': <String>[],
    'foodPoolIds': <String>[],
    'marketPoolIds': <String>[],
    'selectedPlaceIds': <String>[],
    'stays': <Json>[],
  };
  form['transfers'] = [..._hops(form), _hop(legs.last, leg)];
  form['legs'] = [...legs, leg];
  _span(form);
}

/// Takes a town out; the ones after it move up.
void removeTown(Json form, int at) {
  final legs = [...legsOf(form)];
  if (legs.length < 2) return;
  final gone = legs[at], next = at + 1 < legs.length ? legs[at + 1] : null;
  if (next != null) {
    final days = daysBetween(next['startDate'] as String, gone['startDate'] as String);
    final ids = {for (final l in legs.skip(at + 1)) l['id']};
    for (final l in legs.skip(at + 1)) {
      _shiftLeg(l, days);
    }
    for (final t in _hops(form)) {
      if (ids.contains(t['toLegId'])) _shift(t, 'date', days);
    }
  }
  // The last town gone: the one before gets its leaving day back.
  if (next == null) legs[at - 1]['endDate'] = _leaves(legs, at - 1);
  legs.removeAt(at);
  form['legs'] = legs;
  form['transfers'] = [
    for (final t in _hops(form))
      if (t['fromLegId'] != gone['id'] && t['toLegId'] != gone['id']) t,
    if (next != null && at > 0) _hop(legs[at - 1], next),
  ];
  _span(form);
}

List<Json> dayOutsOf(Json leg) => [for (final d in (leg['dayTrips'] as List? ?? const []).whereType<Map>()) d.cast<String, dynamic>()];

/// A day out from a town you sleep in. The planner chooses the day.
void addDayOut(Json leg, {required String name, num? lat, num? lng}) {
  final now = dayOutsOf(leg);
  if (now.any((d) => '${d['name']}'.toLowerCase() == name.toLowerCase())) return;
  _setDayOuts(leg, [
    ...now,
    {
      'id': newId(),
      'name': name,
      if (lat != null && lng != null) 'coordinates': {'lat': lat, 'lng': lng},
    },
  ]);
}

void removeDayOut(Json leg, String id) => _setDayOuts(leg, [for (final d in dayOutsOf(leg)) if (d['id'] != id) d]);

void _setDayOuts(Json leg, List<Json> outs) {
  leg['dayTrips'] = outs;
  leg['dayTripAreas'] = [for (final d in outs) d['name']];
}
