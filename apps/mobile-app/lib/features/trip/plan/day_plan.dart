import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../../../data/assistant.dart' show AskAbout;
import '../../ask/ask_sheet.dart';
import '../drag/place_drag.dart';
import '../kit/place_kit.dart';
import '../sheets/add_sheet.dart';
import '../sheets/change_day_sheet.dart';
import '../sheets/stop_sheet.dart';
import 'plan_hands.dart';
import 'stop_rows.dart';
import 'timeline.dart';

/// One day under the map: what it adds up to, then every stop in order. Slivers for the page's
/// scroll view.
class DayPlan extends ConsumerStatefulWidget {
  const DayPlan({super.key, required this.trip, required this.day, required this.timeline, required this.active, required this.canEdit, required this.order, required this.onReorder, this.onBooked});
  final TripBundle trip;
  final Day day;
  final DayTimeline timeline;

  /// The id of the stop being read about.
  final ValueNotifier<String?> active;
  final bool canEdit;

  /// Set while a drag is being saved: the day in its new order.
  final List<String>? order;
  final Future<void> Function(List<String> ids, Stop moved) onReorder;

  /// To what's booked, from a ride.
  final VoidCallback? onBooked;

  @override
  ConsumerState<DayPlan> createState() => DayPlanState();
}

class DayPlanState extends ConsumerState<DayPlan> {
  final _keys = <String, GlobalKey>{};
  int? _dragging;

  /// The stop at the top of the page, given the y on screen where the list starts to show.
  String? stopAt(double y) {
    String? found;
    for (final b in widget.timeline.blocks) {
      final box = _keys[b.stop.id]?.currentContext?.findRenderObject();
      if (box is! RenderBox || !box.attached) continue;
      if (box.localToGlobal(Offset.zero).dy < y + 90) found = b.stop.id;
    }
    return found;
  }

  PlanHands get _hands => PlanHands(context, widget.trip.id);

  /// Where a new stop before block [i] goes, as the server counts: travel doesn't count.
  int _slot(int i) => widget.timeline.blocks.take(i).where((b) => !b.travels).length;

  void _dropped(int from, int to) {
    final blocks = widget.timeline.blocks;
    // Travel between cities is booked: nothing goes above it when it opens the day.
    final first = blocks.takeWhile((b) => b.travels).length;
    final at = to < first ? first : to;
    if (at == from) return;
    final ids = [for (final b in blocks) b.stop.id];
    final moved = blocks[from].stop;
    ids.insert(at, ids.removeAt(from));
    if (widget.timeline.back case final b?) ids.add(b.stop.id);
    widget.onReorder(ids, moved);
  }

  @override
  Widget build(BuildContext context) {
    final trip = widget.trip, day = widget.day, line = widget.timeline;
    final color = context.ds.day(day.number);
    final review = trip.review.days[day.number];
    final edits = widget.canEdit && day.takesStops;
    final busy = widget.order != null || ref.watch(planBusyProvider).contains(trip.id);
    return SliverMainAxisGroup(slivers: [
      SliverPadding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
        sliver: SliverToBoxAdapter(child: _DayHead(trip: trip, day: day, timeline: line, canEdit: edits)),
      ),
      if (line.blocks.isEmpty)
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
          sliver: SliverToBoxAdapter(
            child: EmptyState(mark: TIcons.beach, title: 'Nothing planned', text: edits ? 'Keep it free, add a stop, or hold a place in Places and drop it here.' : 'A day to do as you like.'),
          ),
        ),
      if (review?.arrival case final there?)
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
          sliver: SliverToBoxAdapter(child: RideRow(ride: there, home: false, sunset: line.sunset, faded: _dragging != null, onTap: widget.onBooked)),
        ),
      SliverPadding(
        padding: const EdgeInsets.symmetric(horizontal: 12),
        sliver: SliverReorderableList(
          itemCount: line.blocks.length,
          onReorderStart: (i) {
            HapticFeedback.mediumImpact();
            setState(() => _dragging = i);
          },
          onReorderEnd: (_) => setState(() => _dragging = null),
          onReorderItem: _dropped,
          proxyDecorator: (child, i, _) => _Lifted(row: child, trip: trip, block: line.blocks[i], color: color, sunset: line.sunset),
          itemBuilder: (context, i) {
            final b = line.blocks[i];
            final faded = _dragging != null;
            final fixed = b.stop.locked || b.travels;
            return Column(key: ValueKey(b.stop.id), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              // Free time belongs to the light it starts in.
              if (b.gap != null)
                GapRow(
                  gap: b.gap!,
                  part: i == 0 ? b.part : line.blocks[i - 1].part,
                  faded: faded,
                  onFill: !edits || busy || b.gap!.ideaId == null
                      ? null
                      : () => _hands.act(
                            {'action': 'movePlaceToDay', 'placeId': b.gap!.ideaId, 'toDayNumber': day.number, 'targetIndex': _slot(i)},
                            tell: (t) => '${shortName(b.gap!.ideaName!)} is on ${whenOf(t, placeId: b.gap!.ideaId) ?? 'the plan'}',
                          ),
                ),
              if (b.opensPart) PartHeading(b.part, sunset: line.sunset),
              if (b.hop != null) HopRow(block: b, transport: trip.transport, faded: faded, onAdd: !edits || busy ? null : () => showAddSheet(context, trip: trip, day: day, slot: _slot(i), before: b.stop, after: i == 0 ? null : line.blocks[i - 1].stop)),
              if (b.hop == null && b.gap == null && !b.opensPart) SpineRow(part: b.part, child: const SizedBox(height: 10)),
              KeyedSubtree(
                key: _keys.putIfAbsent(b.stop.id, () => GlobalKey(debugLabel: 'stop')),
                child: SpineRow(
                  part: b.part,
                  minutes: b.arrive,
                  mark: StopMark(block: b, color: color),
                  child: ValueListenableBuilder(
                    valueListenable: widget.active,
                    builder: (context, on, _) => PlaceDrag(
                      trip: trip,
                      place: trip.places[b.stop.placeId] == null ? HeldPlace(id: b.stop.placeId, name: b.stop.name, legId: day.legId) : HeldPlace.of(trip.places[b.stop.placeId]!, legId: day.legId),
                      enabled: edits && !busy && !fixed && b.stop.placeId.isNotEmpty && b.stop.editable,
                      exceptRight: Ds.touch + 8,
                      child: StopCard(
                      trip: trip,
                      block: b,
                      color: color,
                      sunset: line.sunset,
                      active: on == b.stop.id,
                      onTap: () => openStop(context, trip: trip, day: day, stop: b.stop),
                      grip: !edits
                          ? null
                          : fixed
                              ? TIconButton(TIcons.lock, label: b.travels ? '${b.stop.title} is booked' : '${b.stop.title} is pinned', fg: context.ds.sub, iconSize: 18, onTap: () => showToast(context, b.travels ? 'Your way to the next city stays put' : '${shortName(b.stop.name)} is pinned. Unpin it to move it'))
                              : _Grip(index: i, name: b.stop.title, enabled: !busy),
                      ),
                    ),
                  ),
                ),
              ),
            ]);
          },
        ),
      ),
      if (line.back case final back?)
        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          sliver: SliverToBoxAdapter(
            child: SpineRow(
              part: DayPart.night,
              last: true,
              faded: _dragging != null,
              minutes: back.arrive,
              mark: Container(
                width: 28,
                height: 28,
                alignment: Alignment.center,
                decoration: BoxDecoration(shape: BoxShape.circle, color: context.ds.ink, boxShadow: [BoxShadow(color: context.ds.bg, spreadRadius: 3)]),
                child: TIcon(TIcons.bed, size: 15, color: context.ds.bg),
              ),
              child: Pressable(
                onTap: back.stop.point == null ? null : () => context.push('/trip/${trip.id}/navigate?day=${day.number}&stop=${back.stop.id}'),
                radius: 12,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(4, 12, 0, 8),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(back.stop.title, style: context.strong.copyWith(fontSize: 14.5)),
                    if (back.hop case final h?) Text([spell(h.minutes), if (h.km != null) km(h.km!)].join(', '), style: context.sub),
                  ]),
                ),
              ),
            ),
          ),
        ),
      if (review?.gaps.where((g) => g.beforeStopId == 'home').firstOrNull case final gap? when widget.order == null && line.blocks.isNotEmpty)
        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          sliver: SliverToBoxAdapter(
            child: GapRow(
              gap: gap,
              part: line.blocks.last.part,
              faded: _dragging != null,
              onFill: !edits || busy || gap.ideaId == null
                  ? null
                  : () => _hands.act(
                        {'action': 'movePlaceToDay', 'placeId': gap.ideaId, 'toDayNumber': day.number, 'targetIndex': _slot(line.blocks.length)},
                        tell: (t) => '${shortName(gap.ideaName!)} is on ${whenOf(t, placeId: gap.ideaId) ?? 'the plan'}',
                      ),
            ),
          ),
        ),
      if (review?.home case final home?)
        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          sliver: SliverToBoxAdapter(child: RideRow(ride: home, home: true, sunset: line.sunset, faded: _dragging != null, onTap: widget.onBooked)),
        ),
      const SliverToBoxAdapter(child: SizedBox(height: 88)),
    ]);
  }
}

/// The handle a stop is dragged by.
class _Grip extends StatelessWidget {
  const _Grip({required this.index, required this.name, required this.enabled});
  final int index;
  final String name;
  final bool enabled;

  @override
  Widget build(BuildContext context) => Semantics(
        container: true,
        label: 'Drag to move $name',
        child: ReorderableDragStartListener(
          index: index,
          enabled: enabled,
          child: SizedBox(width: Ds.touch, height: 72, child: Center(child: TIcon(TIcons.grip, size: 20, color: context.ds.sub))),
        ),
      );
}

/// The card under your finger. The row it came from also holds what's above the stop, so the card
/// sits at its foot, where it was.
class _Lifted extends StatelessWidget {
  const _Lifted({required this.row, required this.trip, required this.block, required this.color, required this.sunset});
  /// The row itself, kept out of sight for its height.
  final Widget row;
  final TripBundle trip;
  final StopBlock block;
  final Color color;
  final int sunset;

  @override
  Widget build(BuildContext context) => Material(
        type: MaterialType.transparency,
        child: Stack(children: [
          ExcludeSemantics(child: Opacity(opacity: 0, child: row)),
          Positioned(
            left: timeColumn(context) + 44,
            right: 0,
            bottom: 0,
            child: StopCard(
              trip: trip,
              block: block,
              color: color,
              sunset: sunset,
              lifted: true,
              onTap: () {},
              grip: SizedBox(width: Ds.touch, height: 72, child: Center(child: TIcon(TIcons.grip, size: 20, color: color))),
            ),
          ),
        ]),
      );
}

/// The day's title, its totals, the sky bar, and what you can do with it.
class _DayHead extends StatelessWidget {
  const _DayHead({required this.trip, required this.day, required this.timeline, required this.canEdit});
  final TripBundle trip;
  final Day day;
  final DayTimeline timeline;
  final bool canEdit;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final review = trip.review.days[day.number];
    final weather = trip.weather[day.date];
    final today = day.date == todayYmd();
    final ask = TIconButton(TIcons.chat, label: 'Ask about Day ${day.number}', bg: c.soft, fg: c.link, onTap: () => showAsk(AskFrom(context.findAncestorStateOfType<DayPlanState>()?.context ?? context, name: 'The trip, Day ${day.number}', tripId: trip.id, tab: 'plan', day: day.number, about: AskAbout('Day ${day.number}, ${dayWords(day.date)}', day: day.number))));
    final issues = [for (final i in review?.issues ?? const <DayIssue>[]) if (i.stopId == null && i.level != IssueLevel.note) i];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Semantics(header: true, child: Text(dayTitle(trip, day), style: context.head(21))),
            const SizedBox(height: 2),
            Text(dayTotals(timeline), style: context.sub),
          ]),
        ),
        if (review != null && timeline.blocks.isNotEmpty) ...[const SizedBox(width: 10), Padding(padding: const EdgeInsets.only(top: 3), child: VerdictTag(review.verdict))],
      ]),
      if (timeline.blocks.isNotEmpty) ...[
        const SizedBox(height: 10),
        SkyBar(blocks: timeline.sky, sunset: timeline.sunset, color: c.day(day.number), showTimes: true),
      ],
      if (weather != null) ...[
        const SizedBox(height: 6),
        _Fact(TIcons.sun, '${weather.max}° by day, ${weather.min}° at night. ${weather.summary}${weather.forecast && weather.rainChance != null && weather.rainChance! >= 20 ? ', ${weather.rainChance}% chance of rain' : ''}'),
      ],
      if (day.dressCode != null) ...[const SizedBox(height: 4), _Fact(TIcons.note, day.dressCode!)],
      for (final i in issues) ...[
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(color: i.level == IssueLevel.bad ? c.badSoft : c.warnSoft, borderRadius: BorderRadius.circular(14)),
          child: Row(children: [
            TIcon(TIcons.warn, size: 18, color: i.level == IssueLevel.bad ? c.bad : c.warn),
            const SizedBox(width: 10),
            Expanded(child: Text(i.text, style: TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.35, fontWeight: FontWeight.w600, color: i.level == IssueLevel.bad ? c.bad : c.warn))),
          ]),
        ),
      ],
      if (today && timeline.blocks.isNotEmpty) ...[
        const SizedBox(height: 10),
        TButton('What’s next', icon: TIcons.nav, wide: true, onTap: () => context.push('/trip/${trip.id}/today')),
      ],
      if (!canEdit && timeline.blocks.isNotEmpty) Align(alignment: Alignment.centerLeft, child: Padding(padding: const EdgeInsets.only(top: 8), child: ask)),
      if (canEdit) ...[
        const SizedBox(height: 8),
        Row(children: [
          Expanded(child: TButton.tonal('Add a stop', icon: TIcons.plus, small: true, wide: true, onTap: () => showAddSheet(context, trip: trip, day: day))),
          const SizedBox(width: 8),
          Expanded(child: TButton.tonal('Change this day', icon: TIcons.spark, small: true, wide: true, onTap: () => showChangeDaySheet(context, trip: trip, day: day))),
          const SizedBox(width: 8),
          ask,
        ]),
      ],
    ]);
  }
}

/// "9 stops, 2 h 59 min travel, home 11:30 pm".
String dayTotals(DayTimeline t, {bool home = true}) {
  if (t.blocks.isEmpty) return 'Free all day';
  return [
    '${t.stops} ${t.stops == 1 ? 'stop' : 'stops'}',
    if (t.travel > 0) '${spell(t.travel)} travel',
    if (home) '${t.back == null ? 'done' : 'home'} ${clock(t.end)}',
  ].join(', ');
}

class _Fact extends StatelessWidget {
  const _Fact(this.icon, this.text);
  final TIconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Padding(padding: const EdgeInsets.only(top: 1), child: TIcon(icon, size: 16, color: context.ds.sub)),
        const SizedBox(width: 8),
        Expanded(child: Text(text, style: context.sub)),
      ]);
}
