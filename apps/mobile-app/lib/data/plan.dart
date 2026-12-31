import 'package:latlong2/latlong.dart';

import '../shared/chips.dart' show DayVerdict;
import 'models.dart';

/// What the server thinks of a plan: each day's verdict and numbers, and what's worth fixing. It is
/// worked out fresh with every answer (docs/redesign-2026-12, "API").

String? _text(dynamic v) {
  final s = v?.toString().trim();
  return s == null || s.isEmpty ? null : s;
}

int _int(dynamic v) => (v as num?)?.round() ?? 0;
List<Json> _maps(dynamic v) => (v as List?)?.whereType<Map>().map((e) => e.cast<String, dynamic>()).toList() ?? const [];

/// Minutes from midnight for "09:30"; null when it isn't a time.
int? minutesOf(String? hhmm) {
  final m = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(hhmm ?? '');
  return m == null ? null : int.parse(m[1]!) * 60 + int.parse(m[2]!);
}

/// "09:30" for 570. Past midnight wraps round.
String hhmm(int minutes) {
  final m = ((minutes % 1440) + 1440) % 1440;
  return '${(m ~/ 60).toString().padLeft(2, '0')}:${(m % 60).toString().padLeft(2, '0')}';
}

DayVerdict verdictOf(String? name) => DayVerdict.values.where((v) => v.label == name).firstOrNull ?? DayVerdict.comfortable;

enum IssueLevel {
  bad,
  warn,
  note;

  static IssueLevel of(dynamic v) => values.where((l) => l.name == v).firstOrNull ?? note;
}

class DayIssue {
  const DayIssue({this.stopId, required this.level, required this.text});
  factory DayIssue.fromJson(Json j) => DayIssue(stopId: _text(j['stopId']), level: IssueLevel.of(j['level']), text: _text(j['text']) ?? '');
  final String? stopId;
  final IssueLevel level;
  final String text;
}

/// Free time in a day, and something that would fit in it.
class FreeGap {
  const FreeGap({required this.beforeStopId, required this.minutes, this.ideaId, this.ideaName, this.extraMinutes = 0});
  factory FreeGap.fromJson(Json j) {
    final idea = j['idea'] is Map ? (j['idea'] as Map).cast<String, dynamic>() : null;
    return FreeGap(
      beforeStopId: _text(j['beforeStopId']) ?? '',
      minutes: _int(j['minutes']),
      ideaId: _text(idea?['placeId']),
      ideaName: _text(idea?['name']),
      extraMinutes: _int(idea?['extraMinutes']),
    );
  }
  final String beforeStopId;
  final int minutes, extraMinutes;
  final String? ideaId, ideaName;
}

/// The ready-made changes a day can take.
enum DayChange {
  order('Best order'),
  later('Sleep in'),
  drive('Less driving'),
  easy('Fewer stops'),
  beach('More beach time'),
  cheap('Spend less');

  const DayChange(this.label);
  final String label;
  static DayChange? of(dynamic v) => values.where((c) => c.name == v).firstOrNull;
}

/// The ride there on the first day, or home on the last: what the day starts or stops for.
class Journey {
  const Journey({required this.title, required this.type, required this.at, required this.free});
  static Journey? of(dynamic j, String freeKey) {
    if (j is! Map) return null;
    final at = minutesOf(j['at'] as String?), free = minutesOf(j[freeKey] as String?);
    if (at == null || free == null) return null;
    return Journey(title: _text(j['title']) ?? 'Your ride', type: _text(j['type']) ?? '', at: at, free: free);
  }

  final String title, type;

  /// When it gets in, or leaves; and when you're ready to go out, or have to set off. Minutes from
  /// midnight.
  final int at, free;
}

class DayReview {
  const DayReview({
    required this.dayNumber,
    required this.verdict,
    this.visits = 0,
    this.driveMinutes = 0,
    this.km = 0,
    this.startMin = 0,
    this.endMin = 0,
    this.sunset,
    this.arrival,
    this.home,
    this.issues = const [],
    this.gaps = const [],
    this.changes = const [],
  });
  factory DayReview.fromJson(Json j) => DayReview(
        dayNumber: _int(j['dayNumber']),
        verdict: verdictOf(j['verdict'] as String?),
        visits: _int(j['visits']),
        driveMinutes: _int(j['driveMinutes']),
        km: (j['km'] as num?)?.toDouble() ?? 0,
        startMin: _int(j['startMin']),
        endMin: _int(j['endMin']),
        sunset: minutesOf(j['sunset'] as String?),
        arrival: Journey.of(j['arrival'], 'ready'),
        home: Journey.of(j['home'], 'leaveBy'),
        issues: _maps(j['issues']).map(DayIssue.fromJson).where((i) => i.text.isNotEmpty).toList(),
        gaps: _maps(j['gaps']).map(FreeGap.fromJson).toList(),
        changes: [for (final c in (j['changes'] as List?) ?? const []) ?DayChange.of(c)],
      );

  final int dayNumber;
  final DayVerdict verdict;
  final int visits, driveMinutes;
  final double km;

  /// Minutes from midnight. A day that ends after midnight ends past 1440.
  final int startMin, endMin;
  final int? sunset;
  final Journey? arrival, home;
  final List<DayIssue> issues;
  final List<FreeGap> gaps;
  final List<DayChange> changes;

  /// The worst thing to say about one stop, if there is one.
  DayIssue? issueFor(String stopId) {
    final mine = issues.where((i) => i.stopId == stopId).toList()..sort((a, b) => a.level.index - b.level.index);
    return mine.firstOrNull;
  }
}

/// A one-tap fix. Anything but "open" is sent back to the server as it came.
class PlanFix {
  const PlanFix(this.raw);
  final Json raw;
  String get label => _text(raw['label']) ?? 'Fix it';
  String get action => _text(raw['action']) ?? '';

  /// "stays" or "bookings", for a fix that only the traveller can make.
  String? get opens => action == 'open' ? _text(raw['screen']) : null;

  Json get request => {...raw}..remove('label');
}

class PlanCheck {
  const PlanCheck({required this.id, required this.level, this.dayNumber, this.stopId, required this.title, required this.detail, this.fix});
  factory PlanCheck.fromJson(Json j) => PlanCheck(
        id: _text(j['id']) ?? '',
        level: IssueLevel.of(j['level']),
        dayNumber: (j['dayNumber'] as num?)?.toInt(),
        stopId: _text(j['stopId']),
        title: _text(j['title']) ?? '',
        detail: _text(j['detail']) ?? '',
        fix: j['fix'] is Map ? PlanFix((j['fix'] as Map).cast<String, dynamic>()) : null,
      );
  final String id, title, detail;
  final IssueLevel level;
  final int? dayNumber;
  final String? stopId;
  final PlanFix? fix;
}

class PlanReview {
  const PlanReview({this.days = const {}, this.checks = const []});
  factory PlanReview.fromJson(Json? j) => PlanReview(
        days: {for (final d in _maps(j?['days']).map(DayReview.fromJson)) d.dayNumber: d},
        checks: _maps(j?['checks']).map(PlanCheck.fromJson).where((c) => c.title.isNotEmpty).toList(),
      );
  final Map<int, DayReview> days;
  final List<PlanCheck> checks;
}

enum FitVerdict {
  yes('Fits'),
  tight('Tight'),
  no('Doesn’t fit');

  const FitVerdict(this.label);
  final String label;
  static FitVerdict of(dynamic v) => values.where((f) => f.name == v).firstOrNull ?? no;
}

/// One day a place could go on, and what it would do to that day.
class DayFit {
  const DayFit({required this.dayNumber, required this.date, required this.index, this.addMinutes = 0, this.laterMinutes = 0, this.arrival = '', required this.verdict, required this.pace, required this.why});
  factory DayFit.fromJson(Json j) => DayFit(
        dayNumber: _int(j['dayNumber']),
        date: (_text(j['date']) ?? '').split('T').first,
        index: _int(j['index']),
        addMinutes: _int(j['addMinutes']),
        laterMinutes: _int(j['laterMinutes']),
        arrival: _text(j['arrivalTime']) ?? '',
        verdict: FitVerdict.of(j['verdict']),
        pace: verdictOf(j['pace'] as String?),
        why: _text(j['why']) ?? '',
      );
  final int dayNumber, index, addMinutes, laterMinutes;
  final String date, arrival, why;
  final FitVerdict verdict;
  final DayVerdict pace;

  /// "After Dropadi, at 2:15 pm, 12 min more on the road".
  String get line => [why, if (verdict != FitVerdict.no && addMinutes >= 5) '$addMinutes min more on the road'].join(', ');
}

/// Something that isn't on the plan, with the days it would fit.
class IdeaFit {
  const IdeaFit({required this.placeId, this.stopId, required this.name, this.category, this.point, this.rating, this.minutes = 0, this.reason, this.fits = const []});
  factory IdeaFit.fromJson(Json j) {
    final at = j['coordinates'];
    return IdeaFit(
      placeId: _text(j['placeId']) ?? '',
      stopId: _text(j['stopId']),
      name: _text(j['name']) ?? '',
      category: _text(j['category']),
      point: at is Map && at['lat'] is num && at['lng'] is num ? LatLng((at['lat'] as num).toDouble(), (at['lng'] as num).toDouble()) : null,
      rating: (j['rating'] as num?)?.toDouble(),
      minutes: _int(j['minutes']),
      reason: _text(j['reason']),
      fits: _maps(j['fits']).map(DayFit.fromJson).toList(),
    );
  }
  final String placeId, name;
  final String? stopId, category, reason;
  final LatLng? point;
  final double? rating;
  final int minutes;
  final List<DayFit> fits;

  DayFit? get best => fits.where((f) => f.verdict != FitVerdict.no).firstOrNull;
}

/// What a change would do to a day, before anything is saved.
/// A stop still to come, when you run late.
class LateLine {
  LateLine._(Json j)
      : name = _text(j['name']) ?? 'Stop',
        before = minutesOf(j['before'] as String?) ?? 0,
        after = minutesOf(j['after'] as String?) ?? 0,
        trouble = _text(j['trouble']);
  final String name;

  /// Minutes from midnight.
  final int before, after;
  final String? trouble;
}

/// The rest of a day when you set off later, before anything is changed.
class LatePreview {
  LatePreview.fromJson(Json j)
      : lines = [for (final l in _maps(j['lines'])) LateLine._(l)],
        skip = switch (j['skip']) {
          final Map s when _text(s['stopId']) != null => (stopId: _text(s['stopId'])!, name: _text(s['name']) ?? 'it', sunset: s['saves'] == 'sunset'),
          _ => null,
        };
  final List<LateLine> lines;

  /// Leaving this one out saves the sunset, or puts the rest right.
  final ({String stopId, String name, bool sunset})? skip;
}

class ChangePreview {
  const ChangePreview({required this.possible, this.reason, this.notes = const [], required this.day, required this.before, required this.after});
  factory ChangePreview.fromJson(Json j) => ChangePreview(
        possible: j['possible'] == true,
        reason: _text(j['reason']),
        notes: [for (final n in _maps(j['notes'])) if (_text(n['text']) != null) (kind: _text(n['kind']) ?? '', text: _text(n['text'])!)],
        day: Day.fromJson((j['day'] as Map).cast<String, dynamic>()),
        before: DayReview.fromJson((j['before'] as Map).cast<String, dynamic>()),
        after: DayReview.fromJson((j['after'] as Map).cast<String, dynamic>()),
      );
  final bool possible;
  final String? reason;
  final List<({String kind, String text})> notes;
  final Day day;
  final DayReview before, after;
}

/// A restaurant offered for a meal (GET /itinerary/meal-suggestions).
class MealIdea {
  const MealIdea({required this.placeId, required this.name, this.cuisine, this.rating, this.ratingCount, this.km, this.walkMinutes, this.price, this.hours, this.open, this.photoName});
  factory MealIdea.fromJson(Json j) => MealIdea(
        placeId: _text(j['googlePlaceId']) ?? '',
        name: _text(j['name']) ?? '',
        cuisine: _text(j['cuisine']),
        rating: (j['rating'] as num?)?.toDouble(),
        ratingCount: (j['userRatingCount'] as num?)?.toInt(),
        km: (j['distanceKm'] as num?)?.toDouble(),
        walkMinutes: (j['walkMinutes'] as num?)?.round(),
        price: _text(j['priceLevel']),
        hours: _text(j['hoursToday']),
        open: j['openAtMealTime'] as bool?,
        photoName: Uri.tryParse(_text(j['photoUrl']) ?? '')?.queryParameters['name'],
      );
  final String placeId, name;
  final double? rating, km;
  final int? ratingCount, walkMinutes;
  final String? cuisine, price, hours, photoName;

  /// Open at the meal's time; null when the hours aren't known.
  final bool? open;
}

/// Something the traveller picked, or the planner took off, that isn't on a day.
class WaitingPlace {
  const WaitingPlace({required this.placeId, required this.name, this.reason, this.legId});
  factory WaitingPlace.fromJson(Json j) => WaitingPlace(placeId: _text(j['placeId']) ?? '', name: _text(j['placeName']) ?? '', reason: _text(j['reason']), legId: _text(j['legId']));
  final String placeId, name;
  final String? reason, legId;
}
