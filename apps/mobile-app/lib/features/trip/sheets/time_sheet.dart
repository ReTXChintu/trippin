import 'package:flutter/material.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../shared/widgets.dart';
import '../plan/plan_hands.dart';
import '../plan/timeline.dart';
import 'sheet_kit.dart';

/// "Set a time for Zest": when you get there and leave, and what it costs. The day moves around it.
Future<void> showTimeSheet(BuildContext page, {required TripBundle trip, required Day day, required Stop stop}) =>
    showTSheet(page, builder: (_) => _TimeSheet(hands: PlanHands(page, trip.id), trip: trip, day: day, stop: stop));

class _TimeSheet extends StatefulWidget {
  const _TimeSheet({required this.hands, required this.trip, required this.day, required this.stop});
  final PlanHands hands;
  final TripBundle trip;
  final Day day;
  final Stop stop;

  @override
  State<_TimeSheet> createState() => _TimeSheetState();
}

class _TimeSheetState extends State<_TimeSheet> {
  late var _from = minutesOf(widget.stop.arrival) ?? 600;
  late var _to = minutesOf(widget.stop.departure) ?? _from + 60;
  late final _cost = TextEditingController(text: widget.stop.cost == null || widget.stop.cost == 0 ? '' : widget.stop.cost!.round().toString());
  var _saving = false;

  @override
  void dispose() {
    _cost.dispose();
    super.dispose();
  }

  Future<void> _pick(bool arrive) async {
    final at = arrive ? _from : _to;
    final t = await showTimePicker(context: context, helpText: arrive ? 'Arrive' : 'Leave', initialTime: TimeOfDay(hour: at ~/ 60 % 24, minute: at % 60));
    if (t == null || !mounted) return;
    final m = t.hour * 60 + t.minute;
    setState(() {
      if (arrive) {
        final stay = _to - _from;
        _from = m;
        _to = (m + (stay > 0 ? stay : stay + 1440)) % 1440;
      } else {
        _to = m;
      }
    });
  }

  int get _stay => _to > _from ? _to - _from : _to - _from + 1440;

  Future<void> _save({bool clear = false}) async {
    setState(() => _saving = true);
    final stop = widget.stop;
    final cost = double.tryParse(_cost.text.replaceAll(RegExp(r'[^0-9.]'), ''));
    final body = stop.kind == StopKind.meal
        ? {'action': 'updateMealSlot', 'dayNumber': widget.day.number, 'stopId': stop.id, 'arrivalTime': hhmm(_from), 'departureTime': hhmm(_to)}
        : {
            'action': 'updateStop',
            'dayNumber': widget.day.number,
            'stopId': stop.id,
            'fixedStartTime': clear ? null : hhmm(_from),
            'durationMinutes': _stay,
            if (cost != null || stop.cost != null) 'cost': cost ?? 0,
          };
    final name = shortName(stop.isMealSlot ? stop.mealLabel : stop.name);
    final ok = await widget.hands.act(body, said: clear ? '$name can move with the day again' : '$name is at ${clock(_from)}. The rest moved to fit.');
    if (!mounted) return;
    ok ? Navigator.pop(context) : setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) {
    final stop = widget.stop;
    Widget box(String label, int at, VoidCallback onTap) => Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            ExcludeSemantics(child: Text(label, style: context.strong.copyWith(fontSize: 13))),
            const SizedBox(height: 6),
            Pressable(
              onTap: onTap,
              label: '$label, ${clock(at)}',
              radius: Ds.rLg,
              child: Container(
                width: double.infinity,
                constraints: const BoxConstraints(minHeight: 48),
                alignment: Alignment.centerLeft,
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(color: context.ds.card, border: Border.all(color: context.ds.line), borderRadius: BorderRadius.circular(Ds.rLg)),
                child: Text(clock(at), style: context.head(17)),
              ),
            ),
          ]),
        );
    return TSheet(
      title: 'Set a time for ${stop.isMealSlot ? stop.mealLabel.toLowerCase() : shortName(stop.name)}',
      subtitle: 'The day moves around it',
      gap: 14,
      footer: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
        TButton('Keep this time', wide: true, busy: _saving, onTap: _saving ? null : _save),
        if (stop.fixedStart != null) ...[const SizedBox(height: 8), TButton.tonal('Let it move with the day', wide: true, onTap: _saving ? null : () => _save(clear: true))],
      ]),
      children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [box('Arrive', _from, () => _pick(true)), const SizedBox(width: 12), box('Leave', _to, () => _pick(false))]),
        if (stop.kind == StopKind.visit) SheetField(label: 'What it costs each of you', controller: _cost, hint: 'Leave empty if you don’t know', keyboard: TextInputType.number),
      ],
    );
  }
}
