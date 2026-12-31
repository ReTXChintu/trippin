import '../../../data/models.dart';

/// A stretch of the day a place is open, minutes from midnight; past 1440 when it's after midnight.
typedef Window = ({int from, int to});

/// Reads opening hours as the planner writes them ("09:00–13:00, 17:00–22:30") or as Google does
/// ("9:00 AM – 5:30 PM, 7:00 – 11:00 PM"). Null when they can't be read, empty when it's closed.
List<Window>? openWindows(String? text) {
  final t = (text ?? '').replaceAll(RegExp(r'[\u202f\u2009\u00a0]'), ' ').trim().toLowerCase();
  if (t.isEmpty) return null;
  if (t.startsWith('closed')) return const [];
  if (t.contains('24 hours')) return const [(from: 0, to: 1440)];
  final out = <Window>[];
  final range = RegExp(r'(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[–—-]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?');
  int at(String h, String? m, String? half) {
    var hour = int.parse(h);
    if (half != null) hour = hour % 12 + (half == 'pm' ? 12 : 0);
    return hour * 60 + int.parse(m ?? '0');
  }

  for (final m in range.allMatches(t)) {
    // "7:00 – 11:00 PM" leaves the first half of the day out when both are the same.
    var from = at(m[1]!, m[2], m[3] ?? m[6]);
    var to = at(m[4]!, m[5], m[6]);
    if (m[3] == null && m[6] != null && from > to) from -= 720;
    if (to <= from) to += 1440;
    out.add((from: from, to: to));
  }
  return out.isEmpty ? null : out;
}

/// The place's hours on [date]: the planner's, else Google's line for that weekday.
String? hoursOn(Stop? stop, Place? place, String date) {
  if (stop?.hoursToday != null) return stop!.hoursToday;
  final d = DateTime.tryParse(date);
  if (d == null || place == null) return null;
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  final day = names[d.weekday - 1];
  for (final line in place.weekdayHours) {
    if (line.startsWith(day)) return line.substring(day.length + 1).trim();
  }
  return null;
}

/// What it costs to go in: the planner's estimate, Google's, or what's usual for places like it.
/// Null when nobody knows.
String? entryFeeFor(Stop? stop, Place? place) {
  if (stop?.intel?.entryFee != null) return stop!.intel!.entryFee!;
  final t = '${stop?.category ?? ''} ${place?.category ?? ''} ${stop?.name ?? place?.name ?? ''}'.toLowerCase();
  if (RegExp(r'temple|mandir|church|mosque|masjid|gurudwara|dargah|worship').hasMatch(t)) return 'Usually free. A special darshan may cost extra';
  if (place?.entryFee != null) return place!.entryFee!;
  if (RegExp(r'ghat|sangam|river|beach|market|bazaar|bazar|street|dukan|chowk|square').hasMatch(t)) return 'Free';
  return null;
}
