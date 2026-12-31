import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';

import '../../../data/models.dart';
import '../../../data/plan.dart' show DayFit, IdeaFit;
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../sheets/place_sheet.dart';
import 'tab_kit.dart';

/// What Places, the swipe screen and "most wanted" all need to know about a trip's places.

/// One part of the trip: a town, or a day out from it.
class PlaceArea {
  PlaceArea({required this.legId, required this.areaId, required this.title, required this.days, required this.places});
  final String legId;

  /// The day trip's id, or "base" for the town itself.
  final String areaId;
  final String title;

  /// The days spent there, in order.
  final List<Day> days;
  final List<Place> places;
}

/// The trip's places by town and day trip, in the order you visit them.
List<PlaceArea> areasOf(TripBundle trip) {
  final raw = {for (final l in (trip.tripJson['legs'] as List? ?? const []).whereType<Map>()) '${l['id'] ?? ''}': l};
  final home = <String, (String, String)>{};
  for (final e in raw.entries) {
    final areas = e.value['placeAreas'] is Map ? e.value['placeAreas'] as Map : const {};
    for (final pool in const ['selectedPlaceIds', 'discoveryPoolIds', 'marketPoolIds', 'foodPoolIds']) {
      for (final id in e.value[pool] as List? ?? const []) {
        home.putIfAbsent('$id', () => (e.key, '${areas['$id'] ?? 'base'}'));
      }
    }
  }
  final out = <PlaceArea>[];
  final firstLeg = trip.legs.firstOrNull?.id ?? '';
  final waiting = {for (final w in trip.waiting) w.placeId: w.legId};
  final at = <(String, String), List<Place>>{};
  final trips = {
    for (final e in raw.entries)
      e.key: [for (final d in (e.value['dayTrips'] as List? ?? const []).whereType<Map>()) (id: '${d['id']}', name: '${d['name'] ?? ''}', date: d['date'] as String?)],
  };
  bool known(String leg, String area) => area == 'base' || (trips[leg] ?? const []).any((d) => d.id == area);
  for (final p in trip.places.values) {
    if (p.name.isEmpty) continue;
    var (leg, area) = home[p.id] ?? (trip.onPlan[p.id]?.day.legId ?? waiting[p.id] ?? firstLeg, 'base');
    if (!known(leg, area)) area = 'base';
    // Something on a day trip's day belongs with that day trip.
    final day = trip.onPlan[p.id]?.day;
    if (area == 'base' && day != null) area = (trips[leg] ?? const []).where((d) => d.date != null && d.date == day.date).firstOrNull?.id ?? 'base';
    (at[(leg, area)] ??= []).add(p);
  }
  for (final leg in trip.legs) {
    final out0 = trips[leg.id] ?? const [];
    final outDates = {for (final d in out0) d.date};
    out.add(PlaceArea(
      legId: leg.id,
      areaId: 'base',
      title: leg.name,
      days: trip.days.where((d) => (d.legId ?? firstLeg) == leg.id && d.takesStops && !outDates.contains(d.date)).toList(),
      places: at[(leg.id, 'base')] ?? const [],
    ));
    for (final d in out0) {
      out.add(PlaceArea(legId: leg.id, areaId: d.id, title: d.name, days: trip.days.where((x) => x.date == d.date).toList(), places: at[(leg.id, d.id)] ?? const []));
    }
  }
  return out;
}

/// "Day 2, Sun", "Days 1 to 3", "Days 1, 4 and 5"; null when there's no plan there.
String? daysWords(List<Day> days) {
  if (days.isEmpty) return null;
  if (days.length == 1) return 'Day ${days.first.number}, ${weekday(days.first.date)}';
  final n = days.map((d) => d.number).toList();
  if (n.last - n.first == n.length - 1) return n.length == 2 ? 'Days ${n.first} and ${n.last}' : 'Days ${n.first} to ${n.last}';
  return n.length <= 3 ? 'Days ${andList([for (final x in n) '$x'])}' : null;
}

/// "Sun".
String weekday(String ymd) => dayWords(ymd).split(' ').first;

/// "Sun 10:45 am".
String whenWords(Day day, Stop stop) => [weekday(day.date), ?timeWords(stop.arrival)].join(' ');

/// "Beach, about ₹200", "Fort, free", "Temple, rated 4.6".
String placeLine(TripBundle trip, Place p) {
  final cost = trip.onPlan[p.id]?.stop.cost;
  final fee = p.entryFee;
  final more = cost != null && cost > 0
      ? 'about ${money(cost, '${trip.tripJson['currency'] ?? 'INR'}')}'
      : fee != null && RegExp('free', caseSensitive: false).hasMatch(fee) && fee.length < 24
          ? 'free'
          : fee != null && fee.length <= 12
              ? fee
              : p.rating != null
                  ? 'rated ${p.rating!.toStringAsFixed(1)}'
                  : null;
  return [lookOfPlace(p).label, ?more].join(', ');
}

/// "Hidden gem" or "Worth it", when the plan's notes say so.
String? gemWord(TripBundle trip, String placeId) => switch (trip.onPlan[placeId]?.stop.intel?.hype) { 'hidden-gem' => 'Hidden gem', 'worth-it' => 'Worth it', _ => null };

/// How sure people are of a place: its rating, weighed by how many said so.
double fameOf(Place p) => (p.rating ?? 0) * math.log((p.ratingCount ?? 0) + 2);

bool isFood(Place p) => lookOfPlace(p).group == PlaceGroup.food;

/// The people who want to go to a place, you first.
List<TripPerson> wantedBy(TripBundle trip, List<String> ids, String? me) =>
    [for (final p in trip.people) if (ids.contains(p.id)) p]..sort((a, b) => (b.id == me ? 1 : 0) - (a.id == me ? 1 : 0));

List<({String name, String? url})> faces(List<TripPerson> people) => [for (final p in people) (name: p.name, url: p.avatar)];

/// Puts a place on its best day and says where it went, with an Undo. When no day has room, says so
/// and opens the place, which lists every day. True when it's on the plan.
Future<bool> putOnBestDay(BuildContext context, WidgetRef ref, {required String tripId, required Place place}) async {
  final home = lastingContext(context), plan = ref.read(planServiceProvider);
  final known = ref.read(ideasProvider(tripId)).valueOrNull;
  try {
    final idea = known?.where((i) => i.placeId == place.id).firstOrNull ?? await plan.daysFor(tripId, placeId: place.id);
    final best = idea?.best;
    if (best == null) {
      if (!home.mounted) return false;
      showToast(home, 'No day has room for ${place.name} yet');
      if (context.mounted) await showPlaceSheet(context, tripId: tripId, placeId: place.id);
      return false;
    }
    await plan.act(tripId, {'action': 'movePlaceToDay', 'placeId': place.id, 'toDayNumber': best.dayNumber, 'targetIndex': best.index});
    if (home.mounted) {
      showToast(home, '${place.name} is on ${fitWords(best)}', undo: () => tryChange(home, () => plan.undo(tripId)));
    }
    return true;
  } catch (e) {
    if (home.mounted) showToast(home, sayError(e));
    return false;
  }
}

/// "Sun, 4:05 pm".
String fitWords(DayFit f) => [weekday(f.date), ?timeWords(f.arrival)].join(', ');

/// "Fits Sun, 4:05 pm" for something not on the plan; null when nobody knows yet.
String? fitLine(IdeaFit? idea) {
  if (idea == null || idea.fits.isEmpty) return null;
  final best = idea.best;
  return best == null ? 'No day has room yet' : 'Fits ${fitWords(best)}';
}

double kmBetween(LatLng a, LatLng b) => const Distance().as(LengthUnit.Meter, a, b) / 1000;
