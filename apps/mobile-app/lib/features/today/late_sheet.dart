import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/plan.dart';
import '../../shared/widgets.dart';
import '../trip/kit/place_kit.dart' show spell;
import '../trip/plan/plan_hands.dart';
import '../trip/plan/timeline.dart';
import '../trip/sheets/sheet_kit.dart';

/// "How late are you?": the rest of the day at its new times, before any of it changes. [next] is
/// the stop you're setting off for and [leave] when the plan had you leaving, in minutes.
Future<void> showLateSheet(BuildContext page, {required TripBundle trip, required Day day, required Stop next, required int leave, required int now}) =>
    showTSheet(page, builder: (_) => _LateSheet(hands: PlanHands(page, trip.id), day: day, next: next, leave: leave, now: now));

class _LateSheet extends StatefulWidget {
  const _LateSheet({required this.hands, required this.day, required this.next, required this.leave, required this.now});
  final PlanHands hands;
  final Day day;
  final Stop next;
  final int leave, now;

  @override
  State<_LateSheet> createState() => _LateSheetState();
}

const _choices = [15, 30, 60, 90];

class _LateSheetState extends State<_LateSheet> {
  /// Already late by the clock: start from the first choice that covers it.
  late var _by = _choices.where((m) => m >= widget.now - widget.leave).firstOrNull ?? _choices.last;
  late var _plan = _ask();
  var _saving = false;

  /// Never in the past, on the five minutes, and today.
  String get _time {
    final at = math.max(widget.leave + _by, widget.now);
    return hhmm(math.min((at / 5).ceil() * 5, 1435));
  }

  Future<LatePreview> _ask() => widget.hands.service.latePreview(widget.hands.tripId, widget.day.number, time: _time, fromStopId: widget.next.id);

  Future<void> _use({String? skip}) async {
    setState(() => _saving = true);
    final ok = await widget.hands.act(
      {'action': 'replanFromNow', 'dayNumber': widget.day.number, 'time': _time, 'fromStopId': widget.next.id, 'skipStopId': ?skip},
      said: 'Done. The crew sees the new times too',
    );
    if (!mounted) return;
    ok ? Navigator.pop(context) : setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder(
        future: _plan,
        builder: (context, now) {
          final ready = now.connectionState == ConnectionState.done;
          final plan = ready ? now.data : null;
          return TSheet(
            title: 'How late are you?',
            subtitle: 'The rest of the day moves with you',
            footer: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              if (plan?.skip case final skip?) ...[
                TButton(
                  skip.sunset ? 'Skip ${shortName(skip.name)}, catch the sunset' : 'Skip ${shortName(skip.name)}, keep the rest',
                  kind: TButtonKind.accent,
                  icon: skip.sunset ? TIcons.sunset : TIcons.next,
                  wide: true,
                  onTap: _saving ? null : () => _use(skip: skip.stopId),
                ),
                const SizedBox(height: 8),
              ],
              TButton('Use these times', wide: true, busy: _saving, onTap: plan == null || _saving ? null : _use),
            ]),
            gap: 12,
            children: [
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final m in _choices)
                  TChip(
                    spell(m),
                    label: '${spell(m)} late',
                    selected: m == _by,
                    onTap: _saving
                        ? null
                        : () => setState(() {
                              _by = m;
                              _plan = _ask();
                            }),
                  ),
              ]),
              if (!ready)
                const SheetWait('Moving the rest of the day')
              else if (now.hasError)
                SheetWait('', error: now.error, retry: () => setState(() => _plan = _ask()))
              else
                TCardList(children: [for (final l in plan!.lines) _Line(l)]),
            ],
          );
        },
      );
}

class _Line extends StatelessWidget {
  const _Line(this.line);
  final LateLine line;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final same = line.before == line.after;
    final wide = 66 * MediaQuery.textScalerOf(context).scale(1);
    return MergeSemantics(
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 54),
        child: Row(children: [
          SizedBox(
            width: wide,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              Text(clock(line.after), style: context.strong.copyWith(fontSize: 13.5, fontFeatures: Ds.tabular)),
              if (!same) Text(clock(line.before), semanticsLabel: 'instead of ${clock(line.before)}', style: context.sub.copyWith(fontSize: 11.5, decoration: TextDecoration.lineThrough, fontFeatures: Ds.tabular)),
            ]),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text(shortName(line.name), style: context.strong),
                if (line.trouble != null) Text(line.trouble!, style: TextStyle(fontFamily: Ds.sans, fontSize: 12.5, height: 1.35, fontWeight: FontWeight.w600, color: c.bad)) else if (same) Text('No change', style: context.sub),
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}
