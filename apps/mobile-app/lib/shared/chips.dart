import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'icons.dart';
import 'motion.dart';

/// A choice you tap on or off (`.chip`). For one of several, give each its [selected].
class TChip extends StatelessWidget {
  const TChip(this.text, {super.key, required this.onTap, this.selected = false, this.icon, this.label});
  final String text;
  final VoidCallback? onTap;
  final bool selected;
  final TIconData? icon;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final fg = selected ? c.bg : c.ink;
    return Pressable(
      onTap: onTap,
      selected: selected,
      label: label,
      radius: 99,
      child: AnimatedContainer(
        duration: motion(context, Ds.dur),
        constraints: const BoxConstraints(minHeight: Ds.touch, minWidth: Ds.touch),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        decoration: BoxDecoration(color: selected ? c.ink : c.soft, borderRadius: BorderRadius.circular(99)),
        child: Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
          if (icon != null) ...[TIcon(icon!, size: 18, color: fg), const SizedBox(width: 6)],
          Flexible(child: Text(text, style: TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.3, fontWeight: FontWeight.w600, color: fg))),
        ]),
      ),
    );
  }
}

/// The small label's colours. `gem` is the yellow one.
enum TagTone { quiet, good, warn, bad, gem }

/// A small label (`.tag`), not for tapping.
class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, this.tone = TagTone.quiet, this.icon});
  final String text;
  final TagTone tone;
  final TIconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final (bg, fg) = switch (tone) {
      TagTone.quiet => (c.soft, c.ink),
      TagTone.good => (c.goodSoft, c.good),
      TagTone.warn => (c.warnSoft, c.warn),
      TagTone.bad => (c.badSoft, c.bad),
      TagTone.gem => (c.tag, c.onTag),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[TIcon(icon!, size: 15, color: fg), const SizedBox(width: 4)],
        Flexible(
          child: Text(text,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontFamily: Ds.sans, fontSize: 11.5, height: 1.35, fontWeight: FontWeight.w700, color: fg, fontFeatures: Ds.tabular)),
        ),
      ]),
    );
  }
}

/// How a day feels, in the prototype's words and colours.
enum DayVerdict {
  easy('Easy', TagTone.good),
  comfortable('Comfortable', TagTone.good),
  full('Full', TagTone.warn),
  tooMuch('Too much', TagTone.bad),
  needsFix('Needs a fix', TagTone.bad);

  const DayVerdict(this.label, this.tone);
  final String label;
  final TagTone tone;
}

/// "Easy", "Full", "Too much"…, in its colour.
class VerdictTag extends StatelessWidget {
  const VerdictTag(this.verdict, {super.key});
  final DayVerdict verdict;

  @override
  Widget build(BuildContext context) => Tag(verdict.label, tone: verdict.tone);
}
