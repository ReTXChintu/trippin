import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../shared/widgets.dart' show SkyBlock;

/// A part of the day. The light changes, and so does the line down the timeline.
enum DayPart {
  morning('Morning'),
  afternoon('Afternoon'),
  golden('Golden hour'),
  night('Night');

  const DayPart(this.label);
  final String label;
}

/// When the sun sets if nobody knows better: close to it all over India.
const usualSunset = 18 * 60 + 20;

/// One stop with everything drawn above it: a new part of the day, free time, and the way here.
class StopBlock {
  const StopBlock({required this.stop, required this.arrive, required this.leave, required this.part, this.opensPart = false, this.number, this.hop, this.gap, this.issue});
  final Stop stop;

  /// Minutes from midnight; past 1440 after midnight.
  final int arrive, leave;
  final DayPart part;

  /// The first stop of its part: a heading goes above.
  final bool opensPart;

  /// Its number on the map. Travel between cities has none.
  final int? number;
  final Hop? hop;
  final FreeGap? gap;
  final DayIssue? issue;

  bool get travels => stop.kind == StopKind.transfer;
}

/// Getting from one stop to the next.
class Hop {
  const Hop({required this.minutes, this.km, this.leaveAt, this.estimated = false});
  final int minutes;
  final double? km;

  /// When to set off, from the second stop on.
  final int? leaveAt;

  /// Worked out from the distance, not from a real route.
  final bool estimated;

  bool get walks => km != null && km! < 0.9;
}

/// A day ready to draw.
class DayTimeline {
  const DayTimeline({required this.blocks, this.back, required this.sunset});
  final List<StopBlock> blocks;

  /// The way back to bed, when the day ends there.
  final ({Stop stop, int arrive, Hop? hop})? back;
  final int sunset;

  /// The day as blocks on the sky bar.
  List<SkyBlock> get sky => [for (final b in blocks) SkyBlock(b.arrive, b.leave, travel: b.travels)];

  /// How long travelling takes in all, minutes.
  int get travel => blocks.fold(back?.hop?.minutes ?? 0, (sum, b) => sum + (b.hop?.minutes ?? 0) + (b.travels ? b.leave - b.arrive : 0));

  int get end => back?.arrive ?? (blocks.isEmpty ? 0 : blocks.last.leave);
  int get stops => blocks.where((b) => !b.travels).length;
}

DayPart partOf(int minutes, int sunset, {bool forSunset = false}) {
  if (forSunset) return DayPart.golden;
  if (minutes < 720) return DayPart.morning;
  if (minutes < sunset - 100) return DayPart.afternoon;
  if (minutes < sunset + 20) return DayPart.golden;
  return DayPart.night;
}

/// Lays a day out. [order] draws the stops in another order while a drag is being saved, with times
/// that follow on from each other until the real ones arrive.
DayTimeline timelineOf(Day day, {DayReview? review, String? sunset, List<String>? order}) {
  final dusk = review?.sunset ?? minutesOf(sunset) ?? usualSunset;
  final stops = [...day.stops];
  if (order != null) {
    final place = {for (final (i, id) in order.indexed) id: i};
    stops.sort((a, b) => (place[a.id] ?? 999).compareTo(place[b.id] ?? 999));
  }
  final gaps = {for (final g in review?.gaps ?? const <FreeGap>[]) g.beforeStopId: g};

  final blocks = <StopBlock>[];
  ({Stop stop, int arrive, Hop? hop})? back;
  var clock = 0, number = 0;
  DayPart? part;

  /// Times only go forwards: one that seems to go far back is after midnight.
  int onwards(int minutes, {int from = 0}) => minutes + 720 < from ? minutes + 1440 : minutes;

  for (final (i, s) in stops.indexed) {
    var arrive = onwards(minutesOf(s.arrival) ?? clock, from: clock);
    var leave = onwards(minutesOf(s.departure) ?? arrive, from: arrive);
    if (order != null) {
      final stay = (minutesOf(s.departure) ?? 0) - (minutesOf(s.arrival) ?? 0);
      arrive = i == 0 ? minutesOf(day.stops.first.arrival) ?? 540 : clock + s.travelMinutes;
      leave = arrive + (stay < 0 ? stay + 1440 : stay);
    }
    final hop = s.travelMinutes <= 0 ? null : Hop(minutes: s.travelMinutes, km: s.travelKm, estimated: s.estimated, leaveAt: i == 0 ? null : arrive - s.travelMinutes);
    if (s.kind == StopKind.ret && i == stops.length - 1) {
      back = (stop: s, arrive: arrive, hop: hop);
      break;
    }
    var now = partOf(arrive, dusk, forSunset: s.forSunset);
    if (part != null && now.index < part.index) now = part; // the light never goes back
    blocks.add(StopBlock(
      stop: s,
      arrive: arrive,
      leave: leave < arrive ? arrive : leave,
      part: now,
      opensPart: now != part,
      number: s.kind == StopKind.transfer || s.kind == StopKind.ret ? null : ++number,
      hop: hop,
      gap: order == null ? gaps[s.id] : null,
      issue: review?.issueFor(s.id),
    ));
    part = now;
    clock = leave;
  }
  return DayTimeline(blocks: blocks, back: back, sunset: dusk);
}

/// What to call a stop on its own: the restaurant, not "Lunch · La Dolce Vita".
String placeName(Stop s) => s.kind == StopKind.meal && !s.isMealSlot ? s.name : s.title;

/// A name short enough for a title: "Lal Bagh Palace, Indore" is "Lal Bagh Palace".
String shortName(String name) {
  final cut = name.split(RegExp(r'\s*[,|(]\s*|\s+[-–—:]\s+')).first.trim();
  return cut.length < 3 ? name.trim() : cut;
}

/// The [count] best-known stops of a day, in the order you see them.
List<String> _knownFor(TripBundle trip, Day day, int count) {
  final visits = day.visits.where((s) => !s.skipped).toList();
  int fame(Stop s) => trip.places[s.placeId]?.ratingCount ?? 0;
  final known = [...visits]..sort((a, b) => fame(b).compareTo(fame(a)));
  final top = known.take(count).toSet();
  return visits.where(top.contains).map((s) => shortName(s.name)).toSet().toList();
}

/// What a day is about: the day trip, the move, or its two best-known stops.
String dayTitle(TripBundle trip, Day day) {
  final out = trip.dayTripName(day);
  if (out != null) return 'Day trip to $out';
  if (day.type == 'transfer' && day.transferLabel != null) return day.transferLabel!;
  final two = _knownFor(trip, day, 2);
  if (two.isEmpty) return day.transferLabel ?? (day.stops.isEmpty ? 'A free day' : 'An easy day in ${day.legName ?? trip.city}');
  return two.join(' and ');
}

/// A day in a word or two, for the map's labels: the day trip, the city when it's the only day
/// there, or the best-known stop. "North Goa" four times over says nothing.
String dayWhere(TripBundle trip, Day day) {
  final city = trip.dayTripName(day) ?? day.legName ?? trip.legFor(day).name;
  if (trip.dayTripName(day) != null || trip.days.where((d) => d.legId == day.legId).length < 2) return city;
  return _knownFor(trip, day, 1).firstOrNull ?? city;
}
