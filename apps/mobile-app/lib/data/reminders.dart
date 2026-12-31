import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

import '../core/theme.dart';
import '../features/home/home_trips.dart' show dateSpan;
import '../features/today/day_now.dart' show leaveFor;
import '../features/trip/kit/place_kit.dart' show spell;
import '../features/trip/plan/timeline.dart';
import '../shared/widgets.dart' show clock;
import 'models.dart';
import 'offline_store.dart';
import 'voices.dart';

/// What a reminder is for; each has its own switch in Me.
enum PingKind { leave, morning, sunset, countdown }

/// A reminder ready to go: when (a day, and minutes from its midnight), what it says and what it opens.
class PlannedPing {
  const PlannedPing({required this.kind, required this.date, required this.minutes, required this.ping, required this.open, this.directions, this.late});
  final PingKind kind;
  final String date;
  final int minutes;
  final Ping ping;

  /// App paths: for a tap, and for the "Directions" and "Running late" buttons.
  final String open;
  final String? directions, late;
}

/// Nothing buzzes between 10 at night and 8 in the morning but "time to leave".
const quietFrom = 22 * 60, quietTo = 8 * 60;

const _countdownDays = [30, 7, 3, 1];

/// Everything a trip will say, in the traveller's voice. Kept apart from the phone's own scheduling
/// so it can be checked.
List<PlannedPing> pingsFor(TripBundle trip, AppSettings s) {
  final out = <PlannedPing>[];
  final home = '/trip/${Uri.encodeComponent(trip.id)}';

  if (s.extras) {
    final todo = trip.summary.todo.length;
    for (final days in _countdownDays) {
      final date = _shift(trip.startDate, -days);
      if (date == null) continue;
      out.add(PlannedPing(
        kind: PingKind.countdown,
        date: date,
        minutes: 10 * 60,
        ping: countdownPing(s.voice, trip: trip.title, days: days, starts: dateSpan(trip.startDate, trip.startDate), todo: todo, seed: '${trip.id}$days'),
        open: todo > 0 ? '$home?tab=pack' : home,
      ));
    }
  }

  for (final day in trip.days) {
    final review = trip.review.days[day.number];
    final line = timelineOf(day, review: review, sunset: trip.weather[day.date]?.sunset);
    final open = [for (final b in line.blocks) if (!b.stop.done && !b.stop.skipped) b];
    final here = '$home/today';
    String way(Stop stop) => '$home/navigate?day=${day.number}&stop=${Uri.encodeComponent(stop.id)}';
    final back = line.back;

    if (s.morningBrief && open.isNotEmpty && open.length == line.blocks.length) {
      final first = open.first;
      final leave = first.travels ? first.arrive : leaveFor(first);
      if (leave - 45 >= quietTo) {
        out.add(PlannedPing(
          kind: PingKind.morning,
          date: day.date,
          minutes: leave - 45,
          ping: morningPing(
            s.voice,
            about: dayTitle(trip, day),
            town: day.legName ?? trip.city,
            stops: line.stops,
            first: shortName(placeName(first.stop)),
            firstAt: clock(first.arrive),
            road: line.travel >= 30 ? spell(line.travel) : null,
            home: back == null ? null : clock(line.end),
            seed: day.date,
          ),
          open: here,
        ));
      } else if (_shift(day.date, -1) case final eve?) {
        out.add(PlannedPing(
          kind: PingKind.morning,
          date: eve,
          minutes: 20 * 60 + 30,
          ping: earlyPing(s.voice, leave: clock(leave), first: shortName(placeName(first.stop)), seed: day.date),
          open: '$home?day=${day.number}',
        ));
      }
    }

    if (s.reminders) {
      for (final b in open) {
        final minutes = b.hop?.minutes ?? 0;
        if (b.travels || minutes < 5) continue;
        final leave = leaveFor(b);
        out.add(PlannedPing(
          kind: PingKind.leave,
          date: day.date,
          minutes: leave - s.leadMinutes,
          ping: leavePing(s.voice, place: shortName(placeName(b.stop)), leave: clock(leave), away: spell(minutes), arrive: clock(b.arrive), seed: b.stop.id),
          open: here,
          directions: b.stop.point == null ? null : way(b.stop),
          late: '$here?late=1',
        ));
      }
      if (back != null && (back.hop?.minutes ?? 0) >= 5) {
        final leave = back.arrive - back.hop!.minutes;
        out.add(PlannedPing(
          kind: PingKind.leave,
          date: day.date,
          minutes: leave - s.leadMinutes,
          ping: backPing(s.voice, stay: back.stop.title.replaceFirst(RegExp(r'^(Back|Return) to\s+', caseSensitive: false), ''), leave: clock(leave), away: spell(back.hop!.minutes), seed: day.date),
          open: here,
          directions: back.stop.point == null ? null : way(back.stop),
        ));
      }
      if (review?.home case final ride?) {
        out.add(PlannedPing(
          kind: PingKind.leave,
          date: day.date,
          minutes: ride.free - 60,
          ping: homePing(ride: ride.title, leave: clock(ride.free), at: clock(ride.at)),
          open: '$home?tab=booked',
        ));
      }
    }

    if (s.sunset) {
      final b = open.where((b) => b.stop.forSunset).firstOrNull;
      if (b != null) {
        out.add(PlannedPing(kind: PingKind.sunset, date: day.date, minutes: line.sunset - 60, ping: sunsetPing(s.voice, place: shortName(b.stop.name), at: clock(line.sunset), seed: b.stop.id), open: here));
      }
    }
  }
  return out;
}

String? _shift(String ymd, int days) {
  final d = DateTime.tryParse('${ymd}T00:00:00Z')?.add(Duration(days: days));
  return d?.toIso8601String().substring(0, 10);
}

/// The trips' notifications, scheduled on the phone so they arrive with no signal.
class Reminders {
  final _plugin = FlutterLocalNotificationsPlugin();
  bool _ready = false;

  /// Opens an app path when a notification, or a button on one, is tapped.
  void Function(String link)? onOpen;

  static const _channel = AndroidNotificationChannel('trippin_plan', 'Trip plan', description: 'When to leave, the morning plan, sunsets and the countdown', importance: Importance.high);

  Future<void> init() async {
    if (_ready) return;
    tzdata.initializeTimeZones();
    try {
      final local = await FlutterTimezone.getLocalTimezone();
      tz.setLocalLocation(tz.getLocation(local.identifier));
    } catch (_) {
      // Fall back to UTC; times may then be off, but nothing crashes.
    }
    await _plugin.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings('ic_stat_trippin')),
      onDidReceiveNotificationResponse: _tapped,
    );
    _ready = true;
    // Opened by a tap while the app was closed.
    final launch = await _plugin.getNotificationAppLaunchDetails();
    if (launch?.didNotificationLaunchApp == true && launch!.notificationResponse != null) _tapped(launch.notificationResponse!);
  }

  void _tapped(NotificationResponse r) {
    final link = linkFor(r.payload, r.actionId);
    if (link != null) onOpen?.call(link);
  }

  /// Where a tap goes: the button's own page, else the notification's.
  static String? linkFor(String? payload, String? action) {
    try {
      final p = jsonDecode(payload ?? '') as Map;
      final link = (action == null || action.isEmpty ? null : p[action]) ?? p['open'];
      return link is String && link.startsWith('/') && !link.startsWith('//') ? link : null;
    } catch (_) {
      return null;
    }
  }

  Future<bool> requestPermission() async {
    await init();
    final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    return await android?.requestNotificationsPermission() ?? true;
  }

  /// Replaces every scheduled reminder with ones for the saved trips' coming days.
  Future<void> reschedule(List<TripBundle> trips, AppSettings settings) async {
    await init();
    await _plugin.cancelAll();
    final now = tz.TZDateTime.now(tz.local);
    final due = <(tz.TZDateTime, PlannedPing)>[];
    for (final trip in trips) {
      for (final p in pingsFor(trip, settings)) {
        final d = DateTime.tryParse(p.date);
        if (d == null) continue;
        final at = tz.TZDateTime(tz.local, d.year, d.month, d.day, 0, p.minutes);
        final soon = now.add(Duration(days: p.kind == PingKind.countdown ? 35 : 10));
        if (at.isAfter(now) && at.isBefore(soon)) due.add((at, p));
      }
    }
    // The phone only keeps so many waiting: the nearest ones matter.
    due.sort((a, b) => a.$1.compareTo(b.$1));
    await Future.wait([
      for (final (i, (at, p)) in due.take(400).indexed)
        _plugin
            .zonedSchedule(
              id: i + 1,
              scheduledDate: at,
              notificationDetails: NotificationDetails(
                android: AndroidNotificationDetails(
                  _channel.id,
                  _channel.name,
                  channelDescription: _channel.description,
                  importance: Importance.high,
                  priority: Priority.high,
                  color: TrippinColors.lagoon,
                  styleInformation: BigTextStyleInformation(p.ping.body),
                  actions: [
                    if (p.directions != null) const AndroidNotificationAction('directions', 'Directions', showsUserInterface: true),
                    if (p.late != null) const AndroidNotificationAction('late', 'Running late', showsUserInterface: true),
                  ],
                ),
              ),
              // Inexact: no special alarm permission, may fire a few minutes late.
              androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
              title: p.ping.title,
              body: p.ping.body,
              payload: jsonEncode({'open': p.open, 'directions': ?p.directions, 'late': ?p.late}),
            )
            .catchError((Object e) => debugPrint('reminder failed: $e')),
    ]);
  }

  Future<void> cancelAll() async {
    await init();
    await _plugin.cancelAll();
  }
}
