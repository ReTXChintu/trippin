import 'models.dart';

/// The trip's days before anything is planned, numbered the way the server will number them.
List<Day> emptyDaysOf(TripBundle trip) {
  final from = DateTime.tryParse('${trip.startDate}T12:00:00Z'), to = DateTime.tryParse('${trip.endDate}T12:00:00Z');
  if (from == null || to == null || to.isBefore(from)) return const [];
  String day(dynamic v) => '${v ?? ''}'.split('T').first;
  final moves = {for (final t in (trip.tripJson['transfers'] as List? ?? const []).whereType<Map>()) day(t['date']): t};
  final out = <Day>[];
  for (var d = from; !d.isAfter(to) && out.length < 120; d = d.add(const Duration(days: 1))) {
    final date = d.toIso8601String().split('T').first;
    final leg = trip.legs.where((l) => day(l.startDate).compareTo(date) <= 0 && date.compareTo(day(l.endDate)) <= 0).firstOrNull;
    final move = moves[date];
    // The day of a move belongs to the town it ends in, when that town starts that day.
    final type = move != null && !(leg != null && move['toLegId'] == leg.id)
        ? 'transfer'
        : leg != null
            ? 'sightseeing'
            : 'free';
    out.add(Day(number: out.length + 1, date: date, stops: const [], legId: type == 'sightseeing' ? leg!.id : null, legName: type == 'sightseeing' ? leg!.name : null, type: type, transferLabel: move?['label'] as String?));
  }
  return out;
}

/// The planned days, or the empty ones when nothing is planned.
List<Day> daysOf(TripBundle trip) => trip.days.isEmpty ? emptyDaysOf(trip) : trip.days;

/// How many picked places fill a town's days nicely, and how many there are.
({int picked, int days, int low, int high}) roomIn(TripBundle trip, Leg leg, {required bool Function(Place) food}) {
  final days = daysOf(trip).where((d) => d.legId == leg.id && d.takesStops).length;
  final most = switch ('${trip.tripJson['travelStyle']}') { 'Relaxed' => 3, 'Fast Paced' => 7, _ => 5 };
  final picked = (trip.picked[leg.id] ?? const <String>{}).where((id) => trip.places[id] == null || !food(trip.places[id]!)).length;
  return (picked: picked, days: days, low: days * 2, high: days * most);
}
