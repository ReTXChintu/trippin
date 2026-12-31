import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import 'plan_hands.dart';

/// A trip with no days planned: one button makes the plan, and says what it's doing meanwhile.
class NoPlanYet extends ConsumerStatefulWidget {
  const NoPlanYet({super.key, required this.trip, required this.canEdit, required this.onRefresh});
  final TripBundle trip;
  final bool canEdit;
  final Future<void> Function() onRefresh;

  @override
  ConsumerState<NoPlanYet> createState() => _NoPlanYetState();
}

class _NoPlanYetState extends ConsumerState<NoPlanYet> {
  @override
  Widget build(BuildContext context) {
    final making = ref.watch(planBusyProvider).contains(widget.trip.id);
    return RefreshIndicator(
      onRefresh: widget.onRefresh,
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 24, 16, 32), children: [
        ClipRRect(borderRadius: BorderRadius.circular(context.ds.rad), child: SizedBox(height: 190, child: TripScene(seed: widget.trip.id))),
        const SizedBox(height: 20),
        if (making)
          const PlanningSteps()
        else ...[
          Text('Ready when you are', textAlign: TextAlign.center, style: context.head(24)),
          const SizedBox(height: 6),
          Text(
            widget.canEdit
                ? 'Trippin groups places that are close together, gets you there while they’re open, and keeps a good spot for every sunset. You can change all of it.'
                : 'Nobody has planned the days yet. They’ll show up here.',
            textAlign: TextAlign.center,
            style: context.sub.copyWith(fontSize: 14),
          ),
          if (widget.canEdit) ...[
            const SizedBox(height: 20),
            TButton('Plan my trip', icon: TIcons.spark, wide: true, onTap: () => PlanHands(context, widget.trip.id).act({'action': 'generate'}, said: 'Your trip is ready')),
          ],
        ],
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
