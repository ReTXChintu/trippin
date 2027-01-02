import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../sheets/stop_sheet.dart';
import 'day_plan.dart';
import 'plan_hands.dart';
import 'planning.dart';
import 'timeline.dart';
import 'trip_map.dart';
import 'whole_trip.dart';

/// The Plan tab: the days along the top, then the whole trip on its map, or one day with the map
/// held in place above it.
class PlanTab extends ConsumerStatefulWidget {
  const PlanTab({super.key, required this.trip, required this.day, required this.canEdit, required this.onDay, required this.onPlaces, required this.onBooked, required this.onSave, required this.onRefresh});
  final TripBundle trip;

  /// The day that's open; null for the whole trip.
  final int? day;
  final bool canEdit;
  final ValueChanged<int?> onDay;
  final VoidCallback onPlaces, onBooked, onSave;
  final Future<void> Function() onRefresh;

  @override
  ConsumerState<PlanTab> createState() => _PlanTabState();
}

class _PlanTabState extends ConsumerState<PlanTab> {
  final _mapKey = GlobalKey(debugLabel: 'trip map');
  final _dayKey = GlobalKey<DayPlanState>(debugLabel: 'day plan');
  final _listKey = GlobalKey(debugLabel: 'day list');
  final _scroll = ScrollController();
  final _active = ValueNotifier<String?>(null);

  /// The day's stops as just dragged, until the server has answered.
  List<String>? _order;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_follow);
  }

  @override
  void didUpdateWidget(PlanTab old) {
    super.didUpdateWidget(old);
    if (old.day != widget.day) {
      _order = null;
      _active.value = null;
      if (_scroll.hasClients) _scroll.jumpTo(0);
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    _active.dispose();
    super.dispose();
  }

  /// The pin of the stop you're reading about stands out.
  void _follow() {
    if (widget.day == null) return;
    final box = _listKey.currentContext?.findRenderObject();
    if (box is! RenderBox || !box.attached) return;
    _active.value = _scroll.offset < 120 ? null : _dayKey.currentState?.stopAt(box.localToGlobal(Offset.zero).dy);
  }

  Future<void> _reorder(List<String> ids, Stop moved) async {
    setState(() => _order = ids);
    await PlanHands(context, widget.trip.id).act({'action': 'reorder', 'dayNumber': widget.day, 'stopIds': ids}, tell: (t) {
      final day = t.dayNumber(widget.day!);
      final now = day?.stops.where((s) => s.id == moved.id).firstOrNull;
      if (now == null) return null;
      final wrong = t.review.days[widget.day]?.issueFor(moved.id);
      if (wrong?.level == IssueLevel.bad) return wrong!.text;
      return '${shortName(now.kind == StopKind.meal && now.isMealSlot ? now.mealLabel : now.name)} is now at ${clock(minutesOf(now.arrival) ?? 0)}. The rest moved to fit.';
    });
    if (mounted) setState(() => _order = null);
  }

  @override
  Widget build(BuildContext context) {
    final trip = widget.trip;
    if (trip.days.isEmpty) return NoPlanYet(trip: trip, canEdit: widget.canEdit, onRefresh: widget.onRefresh, onPlaces: widget.onPlaces);
    final day = widget.day == null ? null : trip.dayNumber(widget.day!);
    final line = day == null ? null : timelineOf(day, review: trip.review.days[day.number], sunset: trip.weather[day.date]?.sunset, order: _order);
    final busy = ref.watch(planBusyProvider).contains(trip.id);
    final tall = (MediaQuery.sizeOf(context).height * .48).clamp(300.0, 410.0);

    final map = TripMap(
      key: _mapKey,
      trip: trip,
      day: day,
      timeline: line,
      height: day == null ? tall : 206,
      active: _active,
      onDay: widget.onDay,
      onStay: widget.onBooked,
      onStop: (id) {
        final stop = day?.stops.where((s) => s.id == id).firstOrNull;
        if (stop != null) openStop(context, trip: trip, day: day!, stop: stop);
      },
      onOpen: () => context.push('/trip/${trip.id}/map${day == null ? '' : '?day=${day.number}'}'),
    );

    return Column(children: [
      Padding(
        padding: const EdgeInsets.only(top: 2, bottom: 8),
        child: DayStrip(days: [for (final d in trip.days) DayTab.date(d.number, d.date)], selected: day?.number, onChanged: widget.onDay),
      ),
      if (day != null) map,
      Expanded(
        child: Stack(children: [
          RefreshIndicator(
            key: _listKey,
            onRefresh: widget.onRefresh,
            child: CustomScrollView(
              controller: _scroll,
              physics: const AlwaysScrollableScrollPhysics(),
              slivers: [
                if (day == null) ...[
                  SliverToBoxAdapter(child: map),
                  WholeTrip(trip: trip, canEdit: widget.canEdit, onDay: widget.onDay, onPlaces: widget.onPlaces, onBooked: widget.onBooked, onSave: widget.onSave),
                ] else
                  DayPlan(
                    key: _dayKey,
                    trip: trip,
                    day: day,
                    timeline: line!,
                    active: _active,
                    canEdit: widget.canEdit,
                    order: _order,
                    onReorder: _reorder,
                    onBooked: widget.onBooked,
                  ),
              ],
            ),
          ),
          if (busy) Positioned(left: 0, right: 0, top: 0, child: LinearProgressIndicator(minHeight: 3, color: day == null ? context.ds.fill : context.ds.day(day.number), backgroundColor: context.ds.soft)),
        ]),
      ),
    ]);
  }
}
