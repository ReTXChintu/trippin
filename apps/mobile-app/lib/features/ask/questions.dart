import '../../data/assistant.dart';
import '../../data/models.dart';
import '../../data/plan.dart';
import '../../shared/widgets.dart';
import '../trip/kit/place_kit.dart';
import '../trip/plan/timeline.dart' show shortName;

List<String> _some(List<String?> list) => {for (final x in list) ?x}.take(4).toList();

/// "Saturday".
String _weekday(String ymd) => dayWords(ymd, long: true).split(' ').first;

/// Questions worth asking about what is on the screen right now. [tab] is the trip page's.
List<String> questionsFor(TripBundle? trip, {required bool edits, AskAbout? about, int? day, String? tab}) {
  if (trip == null) return const ['Which trip is next?', 'What is left to do for it?', 'How do I plan a trip here?'];
  final review = trip.review;
  final planned = trip.days.any((d) => d.stops.isNotEmpty);

  if (about?.placeId case final id?) {
    final name = shortName(about!.name), on = trip.onPlan[id];
    return _some(['Is $name worth it?', on != null ? 'Is Day ${on.day.number} the best day for $name?' : 'Which day is best for $name?', 'What is near $name?', if (on != null && edits) 'What could we do instead of $name?']);
  }
  if (tab == 'today') return const ['What’s next?', 'We’re running late. What can we skip?', 'Where should we eat now?'];

  final n = about?.day ?? day;
  if (n != null) {
    final d = trip.dayNumber(n);
    if (d == null || d.stops.isEmpty) return ['What should we do on Day $n?', 'Which of our places fit on it?'];
    final r = review.days[n];
    final gap = ([...?r?.gaps]..sort((a, b) => b.minutes - a.minutes)).firstOrNull;
    final trouble = r != null && (r.verdict.tone != TagTone.good || r.issues.any((i) => i.level != IssueLevel.note));
    return _some(['How does Day $n look?', if (trouble && edits) 'Fix Day $n', if (gap != null && d.takesStops) 'What fits in the ${spell(gap.minutes)} that are free?', 'Where should we eat on ${_weekday(d.date)}?', if (edits) 'Make Day $n easier']);
  }

  if (tab == 'pack') return _some([if (edits) 'What should we pack?', 'What are we forgetting?', 'Will it rain?']);
  if (tab == 'booked') return const ['What is left to book?', 'Are we within the budget?', 'Who owes who?'];
  if (tab == 'crew') return const ['What does everyone want to see?', 'Who owes who?', 'How do I invite someone?'];
  final town = trip.legs.firstOrNull?.name ?? trip.city;
  if (tab == 'places' || !planned) return _some(['What should we not miss in $town?', 'Which of our places should we drop?', 'What is missing from our list?', if (!planned) 'How many places fit in a day?']);

  final worst = trip.days.where((d) => review.days[d.number]?.issues.any((i) => i.level == IssueLevel.bad) ?? false).firstOrNull ?? trip.days.where((d) => review.days[d.number]?.verdict == DayVerdict.tooMuch).firstOrNull;
  String? bare;
  for (final l in trip.legs) {
    for (final d in trip.days.where((d) => d.legId == l.id && d.date.compareTo(l.leaves.split('T').first) < 0)) {
      if (!l.stays.any((s) => s.covers(d.date))) bare ??= d.date;
    }
  }
  return _some(['How does the whole trip look?', if (worst != null && edits) 'Fix Day ${worst.number}', if (bare != null) 'Where should we sleep on ${_weekday(bare)}?', 'What would you change?', 'Which day is the hardest?']);
}
