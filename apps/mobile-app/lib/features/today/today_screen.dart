import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme.dart';
import '../../data/app_state.dart';
import '../../data/models.dart';
import '../../data/plan_service.dart';
import '../../shared/widgets.dart';
import '../ask/ask_sheet.dart';
import '../passport/stamp_mark.dart';
import '../passport/stamp_moment.dart';
import '../trip/kit/place_kit.dart';
import '../trip/kit/place_photo.dart';
import '../trip/plan/stop_rows.dart' show km, stopLine;
import '../trip/plan/timeline.dart';
import '../trip/plan/trip_map.dart';
import '../trip/sheets/stop_sheet.dart';
import 'day_now.dart';
import 'late_sheet.dart';

/// The stop you've said you're at, by trip. Forgotten when the app closes: the clock takes over.
final hereProvider = StateProvider<Map<String, String>>((_) => const {});

/// Today: what's next and how long you have, on the map, with a stamp for every place you leave.
class TodayScreen extends ConsumerStatefulWidget {
  const TodayScreen({super.key, required this.tripId, this.late = false});
  final String tripId;

  /// Opened by "Running late" on a notification.
  final bool late;

  @override
  ConsumerState<TodayScreen> createState() => _TodayScreenState();
}

class _TodayScreenState extends ConsumerState<TodayScreen> with WidgetsBindingObserver {
  final _active = ValueNotifier<String?>(null);
  late final Timer _tick;
  late var _askLate = widget.late;
  var _stamping = false;

  /// How far the card rides up over the map.
  static const _lap = 34.0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _tick = Timer.periodic(const Duration(seconds: 20), (_) => setState(() {}));
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      try {
        await ref.read(bundleProvider(widget.tripId).future);
        await ref.read(planServiceProvider).refresh(widget.tripId);
      } catch (_) {
        // What's on the phone will do.
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _tick.cancel();
    _active.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) setState(() {});
  }

  void _here(String? stopId) => ref.read(hereProvider.notifier).update((m) => stopId == null ? ({...m}..remove(widget.tripId)) : {...m, widget.tripId: stopId});

  /// Ticks a stop off. A place gets its stamp on screen first; a meal just makes way for what's next.
  Future<void> _done(TripBundle trip, Day day, Stop stop, {bool big = true}) async {
    if (_stamping) return;
    setState(() => _stamping = true);
    try {
      await ref.read(tripServiceProvider).setStatus(trip.id, day.number, stop.id, 'done');
      if (ref.read(hereProvider)[trip.id] == stop.id) _here(null);
      if (!mounted) return;
      if (big && stop.kind == StopKind.visit) {
        final n = trip.days.expand((d) => d.stops).where((s) => s.kind == StopKind.visit && s.done && s.id != stop.id).length + 1;
        await showStamp(
          context,
          stamp: (size) => StampMark(
            name: shortName(stop.name),
            date: stampDate(day.date),
            icon: placeLook(kind: trip.places[stop.placeId]?.kind, category: stop.category, name: stop.name).group.icon,
            color: context.ds.day(day.number),
            seed: stop.placeId.isEmpty ? stop.name : stop.placeId,
            size: size,
          ),
          line: n == 1 ? 'The first one of this trip' : '$n places on this trip so far',
        );
      } else {
        showToast(context, '${shortName(stop.name)} is ticked off');
      }
    } catch (e) {
      if (mounted) showToast(context, '$e');
    } finally {
      if (mounted) setState(() => _stamping = false);
    }
  }

  void _late(TripBundle trip, Day day, StopBlock next, int now) => showLateSheet(context, trip: trip, day: day, next: next.stop, leave: leaveFor(next), now: now);

  @override
  Widget build(BuildContext context) {
    final loaded = ref.watch(bundleProvider(widget.tripId));
    final trip = loaded.valueOrNull;
    final day = trip?.dayOn(todayYmd());
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: overlayStyle(context.ds),
      child: Scaffold(
        resizeToAvoidBottomInset: false,
        floatingActionButton: trip == null ? null : AskButton(from: () => AskFrom(this.context, name: 'Today, during the trip', tripId: widget.tripId, tab: 'today', day: day?.number)),
        body: SafeArea(
          bottom: false,
          child: Column(children: [
            _Header(trip: trip, day: day, saved: ref.watch(savedTripsProvider).any((t) => t.summary.id == widget.tripId)),
            Expanded(
              child: trip == null
                  ? (loaded.hasError
                      ? Center(child: EmptyState(mark: TIcons.wifioff, title: 'Can’t open this trip', text: '${loaded.error}', action: TButton('Try again', onTap: () => ref.invalidate(bundleProvider(widget.tripId)))))
                      : const Center(child: CircularProgressIndicator()))
                  : day == null || day.stops.isEmpty
                      ? Center(
                          child: SingleChildScrollView(
                            child: EmptyState(
                              mark: TIcons.sun,
                              title: day == null ? 'You’re not on this trip today' : 'Nothing planned today',
                              text: day == null ? 'This page comes alive between ${spanWords(trip.startDate, trip.endDate)}.' : 'A day with no alarm. Or pick something from Places.',
                              action: TButton('See the plan', onTap: () => context.go('/trip/${trip.id}')),
                            ),
                          ),
                        )
                      : _body(trip, day),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _body(TripBundle trip, Day day) {
    final c = context.ds;
    final line = timelineOf(day, review: trip.review.days[day.number], sunset: trip.weather[day.date]?.sunset);
    final at = clockNow();
    final now = at.hour * 60 + at.minute;
    final here = ref.watch(hereProvider)[trip.id];
    final d = dayNow(line, now, here: here, say: clock);
    final edits = trip.roleOf(ref.watch(sessionProvider).user?['id'] as String?) != 'viewer';
    final heading = d.heading;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _active.value = d.block?.stop.id;
      if (_askLate && heading != null && edits) {
        _askLate = false;
        _late(trip, day, heading, now);
      }
    });

    final sun = line.blocks.where((b) => b.stop.forSunset && !b.stop.skipped).firstOrNull;
    final help = '/trip/${trip.id}/safety';
    final driver = heading?.stop ?? line.back?.stop;
    final toShow = driver == null ? null : (name: driver.kind == StopKind.ret ? _stay(driver.title) : driver.name, address: trip.places[driver.placeId]?.address ?? trip.stayFor(day)?.address ?? '');
    final wide = MediaQuery.sizeOf(context).width >= 720;

    final top = <Widget>[
      _NowCard(
        trip: trip,
        day: day,
        now: d,
        line: line,
        busy: _stamping,
        edits: edits,
        onHere: () {
          HapticFeedback.lightImpact();
          _here(d.block!.stop.id);
        },
        onDone: () => _done(trip, day, d.block!.stop),
      ),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (edits && heading != null && !heading.travels) ...[
          Expanded(child: TButton.tonal('Running late', icon: TIcons.clock, stacked: true, wide: true, onTap: () => _late(trip, day, heading, now))),
          const SizedBox(width: 8),
        ],
        if (toShow != null) ...[
          Expanded(child: TButton.tonal('Show driver', icon: TIcons.cab, stacked: true, wide: true, onTap: () => context.push('/driver', extra: toShow))),
          const SizedBox(width: 8),
        ],
        Expanded(child: TButton.tonal('Get help', icon: TIcons.phone, stacked: true, wide: true, onTap: () => context.push(help))),
      ]),
      if (sun != null && now < line.sunset)
        TCard(
          color: c.sunSoft,
          borderColor: Colors.transparent,
          child: Row(children: [
            TIcon(TIcons.sunset, size: 24, color: c.sunInk),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('Sunset at ${clock(line.sunset)}, ${shortName(sun.stop.name)}', style: context.strong),
                Text(_sunWords(sun, line.sunset, now, d), style: context.sub.copyWith(color: c.ink)),
              ]),
            ),
          ]),
        ),
    ];
    final rest = <Widget>[
      if (d.missed.isNotEmpty) ...[
        const SectionHeader('Been to these?', size: 19, subtitle: 'They’re not ticked off yet'),
        TCardList(children: [
          for (final b in d.missed)
            _Row(trip: trip, block: b, onTap: () => openStop(context, trip: trip, day: day, stop: b.stop), trailing: edits ? TLink(b.stop.kind == StopKind.visit ? 'Stamp it' : 'Tick it off', onTap: _stamping ? null : () => _done(trip, day, b.stop, big: false)) : null),
        ]),
      ],
      if (d.after.isNotEmpty || (line.back != null && d.phase != NowPhase.over)) ...[
        const SectionHeader('After this', size: 19),
        TCardList(children: [
          for (final b in d.after) _Row(trip: trip, block: b, onTap: () => openStop(context, trip: trip, day: day, stop: b.stop)),
          if (line.back case final back?)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Row(children: [
                _Time(back.arrive),
                Expanded(child: Text(back.stop.title, style: context.strong)),
                TIcon(TIcons.bed, size: 20, color: c.sub),
              ]),
            ),
        ]),
      ],
      TButton.tonal('See the whole day', icon: TIcons.route, wide: true, onTap: () => context.go('/trip/${trip.id}?day=${day.number}')),
    ];

    final map = TripMap(
      trip: trip,
      day: day,
      timeline: line,
      height: wide ? 340 : 256,
      lap: _lap,
      active: _active,
      onDay: (_) {},
      onStay: () => context.go('/trip/${trip.id}?tab=booked'),
      onStop: (id) {
        final stop = day.stops.where((s) => s.id == id).firstOrNull;
        if (stop != null) openStop(context, trip: trip, day: day, stop: stop);
      },
      onOpen: () => context.push('/trip/${trip.id}/map?day=${day.number}'),
    );
    Widget column(List<Widget> children) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final (i, w) in children.indexed) Padding(padding: const EdgeInsets.only(bottom: 14), child: Entrance(index: i, child: w))]);

    return ListView(padding: EdgeInsets.only(bottom: 84 + MediaQuery.paddingOf(context).bottom), children: [
      map,
      Transform.translate(
        offset: const Offset(0, -_lap),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: wide
              ? Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: column(top)), const SizedBox(width: 20), Expanded(child: Padding(padding: const EdgeInsets.only(top: 44), child: column(rest)))])
              : column([...top, ...rest]),
        ),
      ),
    ]);
  }

  static String _sunWords(StopBlock sun, int sunset, int now, DayNow d) {
    if (d.phase == NowPhase.here && d.block == sun) return 'You’re in the right place. Phones down for the last two minutes.';
    if (sun.stop.done) return 'You’ve been. Look west from wherever you are.';
    final spare = sunset - sun.arrive;
    return spare > 0 ? 'The plan has you there ${spell(spare)} before' : 'The plan gets you there too late. Tap Running late to fix it.';
  }
}

/// Too little room for words side by side.
bool _large(BuildContext context) => MediaQuery.textScalerOf(context).scale(1) * 320 > MediaQuery.sizeOf(context).width;

String _stay(String title) => title.replaceFirst(RegExp(r'^(Back|Return) to\s+', caseSensitive: false), '');

class _Header extends StatelessWidget {
  const _Header({required this.trip, required this.day, required this.saved});
  final TripBundle? trip;
  final Day? day;
  final bool saved;

  @override
  Widget build(BuildContext context) {
    final t = trip, d = day;
    final weather = t?.weather[d?.date];
    const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    final where = t == null || d == null ? null : t.dayTripName(d) ?? d.legName ?? t.city;
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 6, 14, 6),
      child: Row(children: [
        TIconButton(TIcons.back, label: 'Back', onTap: () => context.canPop() ? context.pop() : context.go('/')),
        const SizedBox(width: 2),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Semantics(header: true, child: Text(where == null ? (t?.title ?? 'Today') : '${names[clockNow().weekday - 1]} in $where', maxLines: 2, overflow: TextOverflow.ellipsis, style: context.head(19))),
            if (t != null && d != null) Text(['Day ${d.number} of ${t.days.length}', if (weather != null) '${weather.max}° by day'].join(', '), style: context.sub.copyWith(fontSize: 12)),
          ]),
        ),
        if (saved) ...[const SizedBox(width: 8), const Tag('Offline', tone: TagTone.good, icon: TIcons.save)],
      ]),
    );
  }
}

/// What's next, how long there is, and the one thing to press.
class _NowCard extends StatelessWidget {
  const _NowCard({required this.trip, required this.day, required this.now, required this.line, required this.busy, required this.edits, required this.onHere, required this.onDone});
  final TripBundle trip;
  final Day day;
  final DayNow now;
  final DayTimeline line;
  final bool busy, edits;
  final VoidCallback onHere, onDone;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final b = now.block;
    final back = line.back;
    final large = _large(context);
    final here = now.phase == NowPhase.here, late = now.phase == NowPhase.late;
    void take(Stop s) => context.push('/trip/${trip.id}/navigate?day=${day.number}&stop=${s.id}');

    final Widget child;
    if (b == null) {
      final seen = day.visits.where((s) => s.done).length;
      child = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          IconDisc(TIcons.moon, size: 52, bg: c.soft, fg: c.link),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('That’s the day', style: context.head(22)),
              Text(seen == 0 ? 'Nothing left on the plan' : '$seen ${seen == 1 ? 'stop' : 'stops'} ticked off. Sleep well.', style: context.sub),
            ]),
          ),
        ]),
        if (back?.stop.point != null) ...[const SizedBox(height: 14), TButton('Take me to ${_stay(shortName(back!.stop.title))}', icon: TIcons.nav, wide: true, onTap: () => take(back.stop))],
      ]);
    } else {
      final s = b.stop;
      final place = trip.places[s.placeId];
      final hop = b.hop;
      final title = placeName(s);
      final facts = here || hop == null
          ? stopLine(b, place, '${trip.tripJson['currency'] ?? 'INR'}')
          : [spell(hop.minutes) + (hop.walks ? ' on foot' : ''), if (hop.km != null) km(hop.km!)].join(', ');
      final trouble = here ? null : b.issue;
      child = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          _Ring(minutes: now.minutes, share: now.share, color: here ? c.fill : (late ? c.warnFill : c.sun), late: late),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(now.lead, style: TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.3, fontWeight: FontWeight.w700, color: here ? c.link : (late ? c.warn : c.sunInk), fontFeatures: Ds.tabular)),
              Text(title, style: context.head(22)),
              const SizedBox(height: 2),
              Text(facts, style: context.sub),
              if (trouble != null && trouble.text.isNotEmpty) Text(trouble.text, style: context.sub.copyWith(color: c.warn, fontWeight: FontWeight.w600)),
            ]),
          ),
        ]),
        if (!b.travels) ...[
          const SizedBox(height: 14),
          if (here && edits)
            TButton(s.kind == StopKind.visit ? 'Stamp it and move on' : 'Done, what’s next?', icon: s.kind == StopKind.visit ? TIcons.passport : TIcons.check, wide: true, busy: busy, onTap: busy ? null : onDone)
          else if (!here)
            // One under the other when the words are too big to share a line.
            Flex(
              direction: large ? Axis.vertical : Axis.horizontal,
              mainAxisSize: large ? MainAxisSize.min : MainAxisSize.max,
              crossAxisAlignment: large ? CrossAxisAlignment.stretch : CrossAxisAlignment.center,
              spacing: 8,
              children: [
                if (s.point != null) Flexible(flex: large ? 0 : 1, fit: large ? FlexFit.loose : FlexFit.tight, child: TButton('Take me there', icon: TIcons.nav, wide: true, onTap: () => take(s))),
                if (edits) TButton.tonal('We’re here', wide: large, onTap: onHere),
              ],
            ),
        ],
      ]);
    }
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(c.rad + 4), boxShadow: c.shade, border: c.isDark ? Border.all(color: c.line) : null),
      child: AnimatedSwitcher(
        duration: motion(context, Ds.durSlow),
        layoutBuilder: (now, before) => Stack(alignment: Alignment.topLeft, children: [...before, ?now]),
        child: KeyedSubtree(key: ValueKey('${b?.stop.id}$here'), child: child),
      ),
    );
  }
}

/// Minutes left, as a ring that runs down.
class _Ring extends StatelessWidget {
  const _Ring({required this.minutes, required this.share, required this.color, required this.late});
  final int minutes;
  final double share;
  final Color color;
  final bool late;

  @override
  Widget build(BuildContext context) {
    final long = minutes >= 100;
    final top = long ? '${minutes ~/ 60} h' : '$minutes', under = long ? (minutes % 60 == 0 ? '' : '${minutes % 60} min') : 'min';
    return Semantics(
      label: '${spell(minutes)}${late ? ' late' : ''}',
      excludeSemantics: true,
      child: MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.15,
        child: SizedBox.square(
          dimension: 84,
          child: TweenAnimationBuilder(
            tween: Tween(end: share),
            duration: motion(context, const Duration(milliseconds: 600)),
            builder: (_, v, child) => CustomPaint(painter: _RingPainter(v, color, context.ds.soft), child: child),
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              Text(top, style: context.head(long ? 21 : 25).copyWith(height: 1, fontFeatures: Ds.tabular)),
              if (under.isNotEmpty) Text(late && !long ? 'min late' : under, style: context.sub.copyWith(fontSize: 11.5, height: 1.1)),
            ]),
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  const _RingPainter(this.share, this.color, this.under);
  final double share;
  final Color color, under;

  @override
  void paint(Canvas canvas, Size size) {
    final box = Rect.fromCircle(center: size.center(Offset.zero), radius: size.width / 2 - 6);
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 9
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(box, 0, 6.2832, false, pen..color = under);
    if (share > .005) canvas.drawArc(box, -1.5708, 6.2832 * share, false, pen..color = color);
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.share != share || old.color != color || old.under != under;
}

class _Time extends StatelessWidget {
  const _Time(this.minutes);
  final int minutes;

  @override
  Widget build(BuildContext context) =>
      SizedBox(width: 78 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 1.6), child: Text(clock(minutes), style: context.strong.copyWith(fontSize: 13.5, fontWeight: FontWeight.w800, fontFeatures: Ds.tabular)));
}

/// A stop in the list of what's to come.
class _Row extends StatelessWidget {
  const _Row({required this.trip, required this.block, required this.onTap, this.trailing});
  final TripBundle trip;
  final StopBlock block;
  final VoidCallback onTap;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final s = block.stop;
    final place = trip.places[s.placeId];
    final hop = block.hop;
    final below = trailing != null && _large(context);
    final row = Row(children: [
      Expanded(
        child: Pressable(
          onTap: onTap,
          radius: 12,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 62),
            child: Row(children: [
              _Time(block.arrive),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                    Text(placeName(s), style: context.strong),
                    Text(trailing != null || hop == null ? stopLine(block, place, '${trip.tripJson['currency'] ?? 'INR'}') : '${spell(hop.minutes)} ${hop.walks ? 'on foot' : 'on the road'}', style: context.sub),
                  ]),
                ),
              ),
              if (trailing == null) ...[
                const SizedBox(width: 10),
                ClipRRect(
                  borderRadius: BorderRadius.circular(11),
                  child: SizedBox.square(dimension: 44, child: PlacePhoto(tripId: trip.id, photoName: place?.photoName, group: placeLook(kind: place?.kind, category: s.category, name: s.name).group, icon: stopIcon(s, place))),
                ),
              ],
            ]),
          ),
        ),
      ),
      if (!below) ?trailing,
    ]);
    return below ? Column(crossAxisAlignment: CrossAxisAlignment.end, children: [row, trailing!]) : row;
  }
}
