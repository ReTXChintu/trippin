import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../data/plan_service.dart';
import '../../../data/trip_days.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../kit/place_photo.dart';
import '../plan/timeline.dart' show shortName;
import 'place_drag.dart';

/// Over everything while a place is held: the place by the finger, and the trip's days along the
/// bottom, each saying whether it fits.
class DayTray extends ConsumerStatefulWidget {
  const DayTray({super.key, required this.trip, required this.place, required this.hand});
  final TripBundle trip;
  final HeldPlace place;
  final ValueNotifier<Offset> hand;

  @override
  ConsumerState<DayTray> createState() => DayTrayState();
}

class DayTrayState extends ConsumerState<DayTray> {
  late final _days = daysOf(widget.trip);
  late final _on = widget.trip.onPlan[widget.place.id];
  late final _keys = [for (final _ in _days) GlobalKey()];
  final _offKey = GlobalKey(), _listKey = GlobalKey(), _trayKey = GlobalKey();
  final _scroll = ScrollController();
  late final Offset _from = widget.hand.value;
  Timer? _edge;

  /// The day under the finger: its index, or -1 for "Take it off".
  int? _over;
  List<DayFit>? _fits;
  var _asked = false;

  @override
  void initState() {
    super.initState();
    widget.hand.addListener(_look);
    _ask();
    _edge = Timer.periodic(const Duration(milliseconds: 16), (_) => _slide());
    // Starts at the day it's on, or at the first of its town.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final i = _days.indexWhere((d) => _on != null ? d.number == _on.day.number : widget.place.legId != null && d.legId == widget.place.legId);
      if (i > 0 && mounted && _scroll.hasClients) _scroll.jumpTo(math.min(_scroll.position.maxScrollExtent, i * (_DayDrop.width + 8) - 20).clamp(0, double.infinity));
    });
  }

  @override
  void dispose() {
    widget.hand.removeListener(_look);
    _edge?.cancel();
    _scroll.dispose();
    super.dispose();
  }

  /// What was let go of now would do.
  TrayDrop? get drop {
    final i = _over;
    if (i == null) return null;
    if (i < 0) return const TrayDrop.off();
    final fit = _fitOn(_days[i]);
    return TrayDrop.on(_days[i], index: fit == null || fit.verdict == FitVerdict.no ? null : fit.index);
  }

  Future<void> _ask() async {
    if (widget.trip.days.isEmpty) return;
    try {
      final known = ref.read(ideasProvider(widget.trip.id)).valueOrNull?.where((i) => i.placeId == widget.place.id).firstOrNull;
      final idea = known ?? await ref.read(planServiceProvider).daysFor(widget.trip.id, stopId: _on?.stop.id, placeId: _on == null ? widget.place.id : null);
      if (mounted) setState(() => _fits = idea?.fits ?? const []);
    } catch (_) {
      // The days still take it; they just don't say how well it fits.
    }
    if (mounted) setState(() => _asked = true);
  }

  DayFit? _fitOn(Day d) => _fits?.where((f) => f.dayNumber == d.number).firstOrNull;

  static Rect? _rect(GlobalKey key) {
    final box = key.currentContext?.findRenderObject();
    return box is RenderBox && box.attached && box.hasSize ? box.localToGlobal(Offset.zero) & box.size : null;
  }

  void _look() {
    final at = widget.hand.value;
    int? over;
    if (at != _from) {
      if (_on != null && (_rect(_offKey)?.contains(at) ?? false)) over = -1;
      // Below the cards is still that card: fingers are big.
      final list = _rect(_listKey);
      if (over == null && list != null && at.dy >= list.top - 12) {
        for (final (i, k) in _keys.indexed) {
          final r = _rect(k);
          if (r != null && at.dx >= r.left - 4 && at.dx < r.right + 4) over = i;
        }
      }
    }
    if (over != _over) {
      if (over != null) HapticFeedback.selectionClick();
      _over = over;
    }
    setState(() {});
  }

  /// Near either end the days slide along.
  void _slide() {
    final list = _rect(_listKey);
    if (list == null || !_scroll.hasClients || widget.hand.value == _from || widget.hand.value.dy < list.top - 12) return;
    final x = widget.hand.value.dx;
    final by = x < list.left + 44 ? -7.0 : (x > list.right - 44 ? 7.0 : 0.0);
    final to = (_scroll.offset + by).clamp(0.0, _scroll.position.maxScrollExtent);
    if (by == 0 || to == _scroll.offset) return;
    _scroll.jumpTo(to);
    _look();
  }

  (String, Color) _words(Day d) {
    final c = context.ds;
    if (!d.takesStops) return (d.type == 'free' ? 'No town' : 'Travel day', c.sub);
    if (_on?.day.number == d.number) return ('It’s here now', c.ink);
    final fit = _fitOn(d);
    if (fit != null) {
      final min = minutesOf(fit.arrival);
      // The time keeps to one line.
      final at = min == null ? null : clock(min).replaceAll(' ', '\u00A0');
      return switch (fit.verdict) {
        FitVerdict.no => ('A stretch', c.bad),
        FitVerdict.tight => (at == null ? 'Tight' : 'Tight, $at', c.warn),
        FitVerdict.yes => (at == null ? 'Fits' : 'Fits, $at', c.good),
      };
    }
    final leg = widget.place.legId;
    if (leg != null && leg.isNotEmpty && d.legId != null && d.legId != leg) return ('In ${d.legName ?? 'another town'}', c.sub);
    return (widget.trip.days.isEmpty || _asked ? (d.legName ?? 'Drop it here') : 'Checking', c.sub);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final media = MediaQuery.of(context);
    final at = widget.hand.value;
    final over = _over == null || _over! < 0 ? null : _days[_over!];
    final why = over == null ? null : _fitOn(over)?.line;
    final title = _over == -1
        ? 'Take it off ${dayMark(_on!.day)}'
        : over == null
            ? (_on == null ? 'Drop it on a day' : 'Move it to another day')
            : dayMark(over);
    final sub = _over == -1
        ? 'It stays on your list'
        : over == null
            ? (_on == null ? shortName(widget.place.name) : 'It’s on ${dayMark(_on.day)} now')
            : (why != null && why.isNotEmpty ? why : _words(over).$1);
    return Material(
      type: MaterialType.transparency,
      child: Stack(children: [
        Positioned.fill(child: IgnorePointer(child: ColoredBox(color: c.scrim.withValues(alpha: .28)))),
        Positioned(
          left: 0,
          right: 0,
          bottom: 0,
          child: Entrance(
            child: Container(
              key: _trayKey,
              padding: EdgeInsets.only(top: 14, bottom: 14 + media.padding.bottom),
              decoration: BoxDecoration(color: c.bg, borderRadius: const BorderRadius.vertical(top: Radius.circular(Ds.rSheet)), boxShadow: c.shade),
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Row(children: [
                    Expanded(
                      child: Semantics(
                        liveRegion: true,
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.head(18)),
                          Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.sub),
                        ]),
                      ),
                    ),
                    if (_on != null && !_on.stop.locked)
                      AnimatedContainer(
                        key: _offKey,
                        duration: motion(context, Ds.durFast),
                        constraints: const BoxConstraints(minHeight: 48),
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                        decoration: BoxDecoration(color: _over == -1 ? c.bad : c.badSoft, borderRadius: BorderRadius.circular(99)),
                        child: Row(mainAxisSize: MainAxisSize.min, children: [
                          TIcon(TIcons.trash, size: 18, color: _over == -1 ? c.onBad : c.bad),
                          const SizedBox(width: 6),
                          Text('Take off', textScaler: TextScaler.noScaling, style: context.strong.copyWith(fontSize: 13, color: _over == -1 ? c.onBad : c.bad)),
                        ]),
                      ),
                  ]),
                ),
                const SizedBox(height: 12),
                SingleChildScrollView(
                  key: _listKey,
                  controller: _scroll,
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: IntrinsicHeight(
                    child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      for (final (i, d) in _days.indexed) ...[
                        if (i > 0) const SizedBox(width: 8),
                        _DayDrop(key: _keys[i], day: d, on: _over == i, now: _on?.day.number == d.number, words: _words(d)),
                      ],
                    ]),
                  ),
                ),
              ]),
            ),
          ),
        ),
        Positioned(
          left: (at.dx - 92).clamp(8.0, math.max(8.0, media.size.width - 192)),
          // Over the days it stays above them, so what they say can be read.
          top: math.max(media.padding.top + 4, math.min(at.dy - 84, (_rect(_trayKey)?.top ?? double.infinity) - 70)),
          child: IgnorePointer(child: _InHand(trip: widget.trip, place: widget.place)),
        ),
      ]),
    );
  }
}

class _DayDrop extends StatelessWidget {
  const _DayDrop({super.key, required this.day, required this.on, required this.now, required this.words});
  static const width = 92.0;
  final Day day;
  final bool on, now;
  final (String, Color) words;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final color = c.day(day.number);
    final full = on && day.takesStops;
    final fg = full ? c.onDay : c.ink;
    final date = DateTime.tryParse(day.date);
    final stops = day.visits.length + day.stops.where((s) => s.kind == StopKind.meal).length;
    return Opacity(
      opacity: day.takesStops ? 1 : .55,
      child: AnimatedContainer(
        duration: motion(context, Ds.durFast),
        width: width,
        constraints: const BoxConstraints(minHeight: 112),
        padding: const EdgeInsets.fromLTRB(6, 10, 6, 10),
        decoration: BoxDecoration(
          color: full ? color : c.card,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(34), bottom: Radius.circular(16)),
          border: Border.all(color: full || now ? color : c.line, width: now || full ? 2 : 1),
        ),
        child: MediaQuery.withClampedTextScaling(
          maxScaleFactor: 1.15,
          child: Column(children: [
            Text('${date?.day ?? day.number}', style: context.head(24, color: full ? c.onDay : color).copyWith(height: 1.05)),
            Text(dayWords(day.date).split(' ').first, style: context.strong.copyWith(fontSize: 12, height: 1.2, color: fg)),
            const SizedBox(height: 2),
            Text(stops == 0 ? 'Day ${day.number}' : '$stops ${stops == 1 ? 'stop' : 'stops'}', style: context.sub.copyWith(fontSize: 11.5, color: full ? c.onDay : c.sub)),
            const Spacer(),
            Text(words.$1, maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: context.strong.copyWith(fontSize: 11.5, height: 1.25, color: full ? c.onDay : words.$2)),
          ]),
        ),
      ),
    );
  }
}

/// The place under the finger.
class _InHand extends StatelessWidget {
  const _InHand({required this.trip, required this.place});
  final TripBundle trip;
  final HeldPlace place;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Transform.rotate(
      angle: reduceMotion(context) ? 0 : -.035,
      child: Container(
        width: 184,
        padding: const EdgeInsets.all(7),
        decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(18), border: Border.all(color: c.fill, width: 2), boxShadow: c.shade),
        child: Row(children: [
          ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 46, height: 46, child: PlacePhoto(tripId: trip.id, photoName: place.photoName, group: place.group))),
          const SizedBox(width: 9),
          Expanded(child: Text(shortName(place.name), textScaler: TextScaler.noScaling, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.strong.copyWith(fontSize: 13.5, height: 1.25))),
        ]),
      ),
    );
  }
}
