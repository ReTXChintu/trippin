import 'package:flutter/material.dart';

import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../shared/widgets.dart';
import '../plan/plan_hands.dart';
import '../plan/timeline.dart';
import 'sheet_kit.dart';

/// "Move Chapora Fort": every other day, best first, with what it would do to that day.
Future<void> showMoveSheet(BuildContext page, {required TripBundle trip, required Day day, required Stop stop}) =>
    showTSheet(page, builder: (_) => _MoveSheet(hands: PlanHands(page, trip.id), trip: trip, day: day, stop: stop));

class _MoveSheet extends StatefulWidget {
  const _MoveSheet({required this.hands, required this.trip, required this.day, required this.stop});
  final PlanHands hands;
  final TripBundle trip;
  final Day day;
  final Stop stop;

  @override
  State<_MoveSheet> createState() => _MoveSheetState();
}

class _MoveSheetState extends State<_MoveSheet> {
  late var _fits = _ask();
  int? _saving;

  Future<List<DayFit>> _ask() async => (await widget.hands.service.daysFor(widget.trip.id, stopId: widget.stop.id))?.fits ?? const [];

  Future<void> _pick(DayFit f) async {
    setState(() => _saving = f.dayNumber);
    final ok = await widget.hands.act(
      {'action': 'moveStop', 'stopId': widget.stop.id, 'fromDayNumber': widget.day.number, 'toDayNumber': f.dayNumber, 'targetIndex': f.index},
      tell: (t) => '${shortName(widget.stop.name)} moved to ${whenOf(t, stopId: widget.stop.id, placeId: widget.stop.placeId) ?? shortDate(f.date)}',
    );
    if (!mounted) return;
    ok ? Navigator.pop(context) : setState(() => _saving = null);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder(
        future: _fits,
        builder: (context, now) {
          final fits = now.data ?? const <DayFit>[];
          final some = fits.any((f) => f.verdict != FitVerdict.no);
          return TSheet(
            title: 'Move ${shortName(widget.stop.name)}',
            subtitle: !now.hasData
                ? 'Looking at every other day'
                : fits.isEmpty
                    ? 'There’s no other day to move it to'
                    : some
                        ? 'Best day first. Trippin picks the right time.'
                        : '${shortDate(widget.day.date).split(' ').first} is already the best day for it. You can still move it.',
            children: [
              if (now.connectionState != ConnectionState.done)
                const SheetWait('Trying it on every day')
              else if (now.hasError)
                SheetWait('', error: now.error, retry: () => setState(() => _fits = _ask()))
              else
                FitList(trip: widget.trip, fits: fits, saving: _saving, onPick: _pick),
            ],
          );
        },
      );
}
