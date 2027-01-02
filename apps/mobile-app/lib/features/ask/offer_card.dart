import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../data/assistant.dart';
import '../../shared/widgets.dart';
import '../trip/kit/place_kit.dart';

/// What the assistant would change, what each day becomes, and the button that does it.
class OfferCard extends StatelessWidget {
  const OfferCard({super.key, required this.offer, required this.edits, required this.busy, required this.locked, required this.canUndo, required this.onAnswer});
  final Offer offer;
  final bool edits, locked, canUndo;

  /// "do", "undo" or "dismiss", while that is on its way.
  final String? busy;
  final ValueChanged<String> onAnswer;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final done = offer.state == 'done', off = offer.state == 'dismissed';
    return Opacity(
      opacity: off ? .6 : 1,
      child: TCard(
        padding: EdgeInsets.zero,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 13, 14, 12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(offer.title, style: context.head(17.5)),
              for (final l in offer.lines)
                Padding(
                  padding: const EdgeInsets.only(top: 7),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Padding(padding: const EdgeInsets.only(top: 1), child: TIcon(done ? TIcons.check : (offer.bag ? TIcons.bag : TIcons.next), size: 17, color: done ? c.good : c.link)),
                    const SizedBox(width: 8),
                    Expanded(child: Text(l, style: context.strong.copyWith(fontSize: 13.5, fontWeight: FontWeight.w600))),
                  ]),
                ),
            ]),
          ),
          if (offer.effects.isNotEmpty && !off)
            Container(
              color: c.soft,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                for (final (i, e) in offer.effects.indexed) ...[if (i > 0) const SizedBox(height: 12), _Effect(e, done: done)],
              ]),
            ),
          if (edits && !off)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
              child: done
                  ? Row(children: [
                      TIcon(TIcons.check, size: 18, color: c.good),
                      const SizedBox(width: 6),
                      Expanded(child: Text('Done', style: context.strong.copyWith(color: c.good))),
                      if (canUndo) TButton.tonal('Undo', icon: TIcons.undo, small: true, busy: busy == 'undo', onTap: locked ? null : () => onAnswer('undo')),
                    ])
                  : Row(children: [
                      Expanded(child: TButton(busy == 'do' ? 'Doing it' : 'Do it', icon: TIcons.check, wide: true, busy: busy == 'do', onTap: locked ? null : () => onAnswer('do'))),
                      const SizedBox(width: 8),
                      Expanded(child: TButton.tonal('No thanks', wide: true, busy: busy == 'dismiss', onTap: locked ? null : () => onAnswer('dismiss'))),
                    ]),
            ),
        ]),
      ),
    );
  }
}

/// One day, before and after. Only what is different is said.
class _Effect extends StatelessWidget {
  const _Effect(this.e, {required this.done});
  final OfferEffect e;
  final bool done;

  static String _stops(int n) => '$n ${n == 1 ? 'stop' : 'stops'}';

  @override
  Widget build(BuildContext context) {
    final c = context.ds, a = e.before, b = e.after;
    final ends = minutesOf(b.ends), ended = minutesOf(a.ends);
    String was(String before, String after) => done ? after : '$before → $after';
    final facts = [
      if (a.stops != b.stops) was(_stops(a.stops), done ? _stops(b.stops) : '${b.stops}'),
      if (ends != null && ends != ended) ended == null ? 'Ends ${clock(ends)}' : (done ? 'Ends ${clock(ends)}' : 'Ends ${clock(ended)} → ${clock(ends)}'),
      if ((a.driveMinutes - b.driveMinutes).abs() >= 5) a.driveMinutes == 0 || done ? '${spell(b.driveMinutes)} travel' : '${spell(a.driveMinutes)} travel → ${spell(b.driveMinutes)}',
    ];
    final date = DateTime.tryParse(e.date);
    Widget line(String text, Color color) => Text(text, style: context.strong.copyWith(fontSize: 13, color: color));
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      SizedBox(
        width: 42,
        child: DecoratedBox(
          decoration: BoxDecoration(color: c.day(e.dayNumber), borderRadius: const BorderRadius.vertical(top: Radius.circular(21), bottom: Radius.circular(9))),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(2, 6, 2, 5),
            child: MediaQuery.withNoTextScaling(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Text('${date?.day ?? e.dayNumber}', style: context.head(17, color: c.onDay).copyWith(height: 1.05)),
                Text(dayWords(e.date).split(' ').first, style: context.strong.copyWith(fontSize: 10.5, height: 1.2, color: c.onDay)),
              ]),
            ),
          ),
        ),
      ),
      const SizedBox(width: 11),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(done || a.verdict == b.verdict || a.ends.isEmpty ? b.verdict : '${a.verdict}, then ${b.verdict.toLowerCase()}', style: context.strong),
          for (final f in facts) Text(f, semanticsLabel: f.replaceAll('→', 'becomes'), style: context.sub.copyWith(fontSize: 13)),
          if (e.plan.isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Table(
                columnWidths: const {0: IntrinsicColumnWidth(), 1: FlexColumnWidth()},
                children: [
                  for (final s in e.plan)
                    TableRow(children: [
                      Padding(
                        padding: const EdgeInsets.only(right: 10, bottom: 2),
                        child: Text(minutesOf(s.time) == null ? '' : clock(minutesOf(s.time)!), textAlign: TextAlign.right, style: context.sub.copyWith(fontSize: 13)),
                      ),
                      Text(s.name, style: context.strong.copyWith(fontSize: 13)),
                    ]),
                ],
              ),
            ),
          for (final s in e.solves.take(2)) line('Fixes: $s', c.good),
          for (final s in e.brings.take(2)) line('Watch out: $s', c.warn),
        ]),
      ),
    ]);
  }
}
