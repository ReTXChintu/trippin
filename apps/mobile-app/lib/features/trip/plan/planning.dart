import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../data/trip_days.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../tabs/trip_ideas.dart' show isFood;
import 'plan_hands.dart';
import 'trip_map.dart' show DayDisc;

/// A trip with no days planned: its days, still empty, and the two ways to fill them.
class NoPlanYet extends ConsumerStatefulWidget {
  const NoPlanYet({super.key, required this.trip, required this.canEdit, required this.onRefresh, required this.onPlaces});
  final TripBundle trip;
  final bool canEdit;
  final Future<void> Function() onRefresh;
  final VoidCallback onPlaces;

  @override
  ConsumerState<NoPlanYet> createState() => _NoPlanYetState();
}

class _NoPlanYetState extends ConsumerState<NoPlanYet> {
  @override
  Widget build(BuildContext context) {
    final trip = widget.trip;
    final making = ref.watch(planBusyProvider).contains(trip.id);
    final days = emptyDaysOf(trip);
    return RefreshIndicator(
      onRefresh: widget.onRefresh,
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 96), children: [
        if (making) ...[
          ClipRRect(borderRadius: BorderRadius.circular(context.ds.rad), child: SizedBox(height: 190, child: TripScene(seed: trip.id))),
          const SizedBox(height: 20),
          const PlanningSteps(),
        ] else ...[
          Text(days.length == 1 ? 'Your day' : 'Your ${countWord(days.length)} days', style: context.head(24)),
          Text(widget.canEdit ? 'Choose places first. Then plan them yourself, or let Trippin do it' : 'Nobody has planned the days yet. They’ll show up here.', style: context.sub.copyWith(fontSize: 14)),
          const SizedBox(height: 14),
          if (widget.canEdit) ...[
            PlanMyDays(trip: trip),
            const SizedBox(height: 10),
            TButton.tonal('Choose places', icon: TIcons.heart, wide: true, onTap: widget.onPlaces),
            const SizedBox(height: 16),
          ],
          TCardList(children: [
            for (final d in days)
              TRow(
                leading: DayDisc(d.number, size: 34),
                title: dayWords(d.date, long: true),
                subtitle: switch (d.type) { 'transfer' => d.transferLabel ?? 'A travel day', 'free' => 'No town yet', _ => 'In ${d.legName ?? trip.city}, nothing planned yet' },
                onTap: widget.canEdit && d.takesStops ? widget.onPlaces : null,
              ),
          ]),
        ],
      ]),
    );
  }
}

/// How full each town's days would be with what's picked, and the button that plans them all.
class PlanMyDays extends StatefulWidget {
  const PlanMyDays({super.key, required this.trip, this.onPlanned});
  final TripBundle trip;
  final VoidCallback? onPlanned;

  @override
  State<PlanMyDays> createState() => _PlanMyDaysState();
}

class _PlanMyDaysState extends State<PlanMyDays> {
  var _working = false;

  Future<void> _plan() async {
    setState(() => _working = true);
    final ok = await PlanHands(context, widget.trip.id).act({'action': 'generate'}, said: 'Your days are planned');
    if (!mounted) return;
    setState(() => _working = false);
    if (ok) widget.onPlanned?.call();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds, trip = widget.trip;
    if (_working) return const TCard(padding: EdgeInsets.all(18), child: PlanningSteps());
    final beds = trip.legs.fold(0, (n, l) => n + l.stays.length);
    final picked = trip.picked.values.fold(0, (n, s) => n + s.length);
    return TCard(
      padding: const EdgeInsets.all(14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final leg in trip.legs)
          if (roomIn(trip, leg, food: isFood) case final r when r.days > 0) ...[
            Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(leg.name, style: context.strong),
                  Text('${r.picked} picked. ${r.low} to ${r.high} fill ${r.days} ${r.days == 1 ? 'day' : 'days'} nicely', style: context.sub),
                ]),
              ),
              const SizedBox(width: 8),
              Tag(r.picked < r.low ? 'A few more' : (r.picked > r.high ? 'A lot' : 'About right'), tone: r.picked < r.low || r.picked > r.high ? TagTone.warn : TagTone.good),
            ]),
            const SizedBox(height: 7),
            ClipRRect(
              borderRadius: BorderRadius.circular(9),
              child: LinearProgressIndicator(value: (r.picked / (r.high * 1.15)).clamp(0, 1), minHeight: 6, color: r.picked < r.low || r.picked > r.high ? c.warn : c.link, backgroundColor: c.soft),
            ),
            const SizedBox(height: 14),
          ],
        TButton('Plan my days', icon: TIcons.route, kind: TButtonKind.accent, wide: true, onTap: _plan),
        const SizedBox(height: 6),
        Text(picked == 0 ? 'Trippin picks good places for you' : 'Made from your $picked ${picked == 1 ? 'place' : 'places'}${beds == 0 ? '' : ' and $beds ${beds == 1 ? 'stay' : 'stays'}'}', textAlign: TextAlign.center, style: context.sub),
      ]),
    );
  }
}

/// What the planner does, one line lighting up after the other. The last stays lit until it's done:
/// nobody knows how long it takes, so it doesn't pretend to.
class PlanningSteps extends StatefulWidget {
  const PlanningSteps({super.key});

  @override
  State<PlanningSteps> createState() => _PlanningStepsState();
}

class _PlanningStepsState extends State<PlanningSteps> {
  static const _steps = ['Grouping places that are close together', 'Checking what is open, and when', 'Saving a good spot for every sunset', 'Leaving time to eat and do nothing'];
  var _at = 0;
  late final _timer = Timer.periodic(const Duration(milliseconds: 2600), (_) {
    if (_at < _steps.length - 1) setState(() => _at++);
  });

  @override
  void initState() {
    super.initState();
    _timer;
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Semantics(
      liveRegion: true,
      child: Column(children: [
        Text('Putting your days together', textAlign: TextAlign.center, style: context.head(24)),
        const SizedBox(height: 14),
        for (final (i, s) in _steps.indexed)
          AnimatedOpacity(
            opacity: i <= _at ? 1 : .4,
            duration: motion(context, Ds.durSlow),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 7),
              child: Row(children: [
                AnimatedContainer(
                  duration: motion(context, Ds.durSlow),
                  width: 28,
                  height: 28,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: i < _at ? c.fill : c.soft),
                  child: i < _at
                      ? TIcon(TIcons.check, size: 16, color: c.onFill)
                      : i == _at
                          ? SizedBox.square(dimension: 14, child: CircularProgressIndicator(strokeWidth: 2.5, color: c.link))
                          : null,
                ),
                const SizedBox(width: 12),
                Expanded(child: Text(s, style: context.strong)),
              ]),
            ),
          ),
        const SizedBox(height: 8),
        Text('This can take a minute. You can leave this page, the plan will be here.', textAlign: TextAlign.center, style: context.sub),
      ]),
    );
  }
}
