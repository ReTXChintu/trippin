import '../../data/models.dart';
import '../../data/offline_store.dart';
import '../../shared/icons.dart';
import '../../shared/widgets.dart' show shortDate;

/// Home's trips, sorted out: the one on the ticket, the others coming up, and the ones that are over.
class HomeTrips {
  const HomeTrips({this.next, this.coming = const [], this.past = const []});

  /// Puts the account's list and the trips saved on the phone together. The list wins: it knows who's
  /// going. [today] is "yyyy-mm-dd", which sorts like a date.
  factory HomeTrips.sort(List<TripSummary> list, List<SavedTrip> saved, String today) {
    final known = {for (final t in list) t.id};
    final all = [...list, for (final s in saved) if (!known.contains(s.summary.id)) s.summary]..sort((a, b) => a.startDate.compareTo(b.startDate));
    bool over(TripSummary t) => t.endDate.compareTo(today) < 0 || t.status == 'archived' || t.status == 'completed';
    final ahead = all.where((t) => !over(t)).toList();
    return HomeTrips(next: ahead.firstOrNull, coming: ahead.skip(1).toList(), past: all.where(over).toList().reversed.toList());
  }

  final TripSummary? next;
  final List<TripSummary> coming, past;

  bool get isEmpty => next == null && past.isEmpty;
}

/// Whole days from [today] to [date]; 0 is today, below 0 is behind us.
int daysUntil(String date, String today) {
  final a = DateTime.tryParse('${today}T00:00:00Z'), b = DateTime.tryParse('${date}T00:00:00Z');
  return a == null || b == null ? 0 : b.difference(a).inDays;
}

/// What the stone on the ticket says: days to go, or which day of the trip it is.
({String place, int number, String unit, String label}) countdown(TripSummary t, String today) {
  final left = daysUntil(t.startDate, today);
  if (left > 0) return (place: t.city.isEmpty ? 'Trip' : t.city, number: left, unit: left == 1 ? 'day' : 'days', label: left == 1 ? 'Starts tomorrow' : 'Starts in $left days');
  final total = daysUntil(t.endDate, t.startDate) + 1;
  return (place: 'Day', number: 1 - left, unit: 'of $total', label: 'Day ${1 - left} of $total');
}

const _months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/// "Sat 23 to Thu 28 January", with the month twice only when it changes on the way.
String dateSpan(String start, String end) {
  final a = DateTime.tryParse(start), b = DateTime.tryParse(end);
  if (a == null || b == null) return '';
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  final to = '${days[b.weekday - 1]} ${b.day} ${_months[b.month - 1]}';
  if (a == b) return to;
  return '${days[a.weekday - 1]} ${a.day}${a.month == b.month ? '' : ' ${_months[a.month - 1]}'} to $to';
}

/// "Done in October", with the year when it isn't this one.
String doneIn(String end, String today) {
  final d = DateTime.tryParse(end);
  if (d == null) return 'Done';
  return 'Done in ${_months[d.month - 1]}${today.startsWith('${d.year}') ? '' : ' ${d.year}'}';
}

/// Something worth doing about the next trip, worked out from the trip itself.
class Nudge {
  const Nudge(this.icon, this.title, this.subtitle, {this.day, this.saves = false});
  final TIconData icon;
  final String title, subtitle;

  /// The day it's about; tapping opens it. Otherwise the trip opens.
  final int? day;

  /// Tapping saves the trip on the phone.
  final bool saves;
}

/// [bundle] is the saved copy, when there is one: only that has the stops and their warnings.
List<Nudge> nudgesFor(TripSummary t, {TripBundle? bundle, required bool saved, required String today}) {
  final out = <Nudge>[];
  if (bundle != null && bundle.days.isNotEmpty) {
    final found = [
      for (final d in bundle.days)
        if (d.date.compareTo(today) >= 0)
          for (final s in d.stops)
            if (!s.done && !s.skipped)
              for (final w in s.warnings) (day: d.number, text: w),
    ];
    if (found.isEmpty) {
      out.add(const Nudge(TIcons.check, 'The plan looks good', 'No warnings on any stop'));
    } else {
      final sameDay = found.every((f) => f.day == found.first.day);
      out.add(Nudge(TIcons.warn, '${found.length} ${found.length == 1 ? 'thing' : 'things'} to look at in the plan', found.first.text, day: sameDay ? found.first.day : null));
    }
  } else if ((bundle != null && bundle.days.isEmpty) || t.hasPlan == false) {
    out.add(const Nudge(TIcons.route, 'No day plan yet', 'Make one on the Trippin website and it shows up here'));
  }

  final bare = t.legs.where((l) => l.nights > 0 && l.stay == null && l.endDate.compareTo(today) > 0).toList();
  if (bare.length == 1) {
    final l = bare.first;
    out.add(Nudge(TIcons.bed, 'No stay in ${l.name} yet', '${l.nights} ${l.nights == 1 ? 'night' : 'nights'} from ${shortDate(l.startDate)}'));
  } else if (bare.length > 1) {
    out.add(Nudge(TIcons.bed, '${bare.length} places still need a stay', bare.map((l) => l.name).join(', ')));
  }

  final todo = t.todo;
  if (todo.isNotEmpty) {
    out.add(Nudge(TIcons.bag, '${todo.length} ${todo.length == 1 ? 'thing' : 'things'} left on your list', todo.take(2).map((c) => c.text).join(', ')));
  }
  if (!saved) out.add(const Nudge(TIcons.save, 'Keep it on this phone', 'The plan and maps then open with no signal', saves: true));
  return out;
}
