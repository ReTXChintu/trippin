import 'package:flutter/material.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../plan/plan_hands.dart';
import 'sheet_kit.dart';

/// "Change Saturday": pick a change, see the day before and after side by side, then decide.
Future<void> showChangeDaySheet(BuildContext page, {required TripBundle trip, required Day day}) =>
    showTSheet(page, builder: (_) => _ChangeSheet(hands: PlanHands(page, trip.id), trip: trip, day: day));

class _ChangeSheet extends StatefulWidget {
  const _ChangeSheet({required this.hands, required this.trip, required this.day});
  final PlanHands hands;
  final TripBundle trip;
  final Day day;

  @override
  State<_ChangeSheet> createState() => _ChangeSheetState();
}

class _ChangeSheetState extends State<_ChangeSheet> {
  final _say = TextEditingController();
  DayChange? _change;
  Future<ChangePreview>? _preview;
  var _saving = false;

  String get _weekday => dayWords(widget.day.date, long: true).split(' ').first;

  @override
  void dispose() {
    _say.dispose();
    super.dispose();
  }

  void _try(DayChange c) => setState(() {
        _change = c;
        _preview = widget.hands.service.preview(widget.trip.id, widget.day.number, c);
      });

  Future<void> _send(Json body, {String? said}) async {
    setState(() => _saving = true);
    final ok = await widget.hands.act(body, said: said);
    if (!mounted) return;
    ok ? Navigator.pop(context) : setState(() => _saving = false);
  }

  void _own() {
    final words = _say.text.trim();
    if (words.isEmpty) return showToast(context, 'Say what you’d like to change');
    FocusScope.of(context).unfocus();
    _send({'action': 'aiEdit', 'instruction': 'On day ${widget.day.number} (${widget.day.date}): $words'});
  }

  @override
  Widget build(BuildContext context) {
    final offered = widget.trip.review.days[widget.day.number]?.changes ?? const <DayChange>[];
    return TSheet(
      title: 'Change $_weekday',
      subtitle: 'Nothing changes until you say so',
      gap: 12,
      children: [
        if (offered.isNotEmpty)
          Wrap(spacing: 8, runSpacing: 8, children: [for (final c in offered) TChip(c.label, selected: _change == c, onTap: _saving ? null : () => _try(c))]),
        if (_preview == null) ...[
          SheetField(label: offered.isEmpty ? 'Say what you’d like' : 'Or say it your way', controller: _say, hint: 'Maa joins us, so fewer stairs', lines: 2),
          TButton('Make the change', icon: TIcons.spark, wide: true, busy: _saving, onTap: _saving ? null : _own),
        ] else
          FutureBuilder(
            future: _preview,
            builder: (context, now) {
              if (now.connectionState != ConnectionState.done) return const SheetWait('Trying a few versions of the day');
              if (now.hasError) return SheetWait('', error: now.error, retry: () => _try(_change!));
              final p = now.data!;
              if (!p.possible) {
                return TCard(child: Row(children: [IconDisc(TIcons.check, bg: context.ds.goodSoft, fg: context.ds.good), const SizedBox(width: 12), Expanded(child: Text(p.reason ?? 'This day is already as good as it gets that way.', style: context.strong))]));
              }
              return Entrance(
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  _Compare(before: p.before, after: p.after, notes: p.notes),
                  const SizedBox(height: 12),
                  Row(children: [
                    Expanded(child: TButton.tonal('Keep mine', wide: true, onTap: _saving ? null : () => Navigator.pop(context))),
                    const SizedBox(width: 8),
                    Expanded(child: TButton('Use this day', wide: true, busy: _saving, onTap: _saving ? null : () => _send({'action': 'changeDay', 'dayNumber': widget.day.number, 'change': _change!.name}, said: '$_weekday updated'))),
                  ]),
                ]),
              );
            },
          ),
        if (_preview != null) Center(child: TLink('Say it your way instead', onTap: _saving ? null : () => setState(() => (_preview = null, _change = null)))),
      ],
    );
  }
}

/// The day now and the day it would be, number by number, and what's different.
class _Compare extends StatelessWidget {
  const _Compare({required this.before, required this.after, required this.notes});
  final DayReview before, after;
  final List<({String kind, String text})> notes;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    Widget side(String head, DayReview r, DayReview other, {required bool fresh}) {
      Widget line(String big, String small, {bool moved = false}) => Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(big, style: context.head(18, color: fresh && moved ? c.good : null)),
              Text(small, style: TextStyle(fontFamily: Ds.sans, fontSize: 11.5, height: 1.35, color: fresh ? c.ink : c.sub)),
            ]),
          );
      return Container(
        padding: const EdgeInsets.all(14),
        color: fresh ? c.goodSoft : null,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(head, style: TextStyle(fontFamily: Ds.sans, fontSize: 12.5, fontWeight: FontWeight.w700, color: fresh ? c.good : c.sub)),
          line('${r.visits} ${r.visits == 1 ? 'stop' : 'stops'}', r.verdict.label, moved: r.visits != other.visits),
          line(spell(r.driveMinutes), 'on the road', moved: r.driveMinutes != other.driveMinutes),
          line(clock(r.startMin), 'first stop', moved: r.startMin != other.startMin),
          line(clock(r.endMin), 'home by', moved: r.endMin != other.endMin),
        ]),
      );
    }

    return TCard(
      padding: EdgeInsets.zero,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Expanded(child: side('Now', before, after, fresh: false)),
            Expanded(child: side('New', after, before, fresh: true)),
          ]),
        ),
        if (notes.isNotEmpty) ...[
          const Divider(),
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
            child: Column(children: [
              for (final n in notes)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 3),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Padding(
                      padding: const EdgeInsets.only(top: 1),
                      child: switch (n.kind) {
                        'removed' => TIcon(TIcons.minus, size: 18, color: c.bad),
                        'longer' => TIcon(TIcons.plus, size: 18, color: c.good),
                        'moved' || 'swapped' => TIcon(TIcons.swap, size: 18, color: c.good),
                        'start' => TIcon(TIcons.sun, size: 18, color: c.warn),
                        _ => TIcon(TIcons.check, size: 18, color: c.good),
                      },
                    ),
                    const SizedBox(width: 8),
                    Expanded(child: Text(n.text, style: TextStyle(fontFamily: Ds.sans, fontSize: 13.5, height: 1.4, color: c.ink))),
                  ]),
                ),
            ]),
          ),
        ],
      ]),
    );
  }
}
