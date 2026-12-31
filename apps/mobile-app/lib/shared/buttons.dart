import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'icons.dart';
import 'motion.dart';

/// `fill` is the one main thing to do, `tonal` everything else, `accent` the yellow one for a good
/// idea (`.btna`), `danger` a quiet button with red words for removing things.
enum TButtonKind { fill, tonal, accent, danger }

/// The redesign's button. [small] is 44 high instead of 48; [wide] fills the width; [stacked] puts
/// the icon over the words (three in a row); [busy] shows a spinner and stops taps.
class TButton extends StatelessWidget {
  const TButton(this.text, {super.key, required this.onTap, this.kind = TButtonKind.fill, this.icon, this.small = false, this.wide = false, this.stacked = false, this.busy = false, this.label});
  const TButton.tonal(this.text, {super.key, required this.onTap, this.icon, this.small = false, this.wide = false, this.stacked = false, this.busy = false, this.label}) : kind = TButtonKind.tonal;
  const TButton.danger(this.text, {super.key, required this.onTap, this.icon, this.small = false, this.wide = false, this.stacked = false, this.busy = false, this.label}) : kind = TButtonKind.danger;

  final String text;
  final VoidCallback? onTap;
  final TButtonKind kind;
  final TIconData? icon;
  final bool small, wide, stacked, busy;

  /// What the screen reader says, when the words alone aren't enough ("Save Goa trip").
  final String? label;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final off = onTap == null && !busy;
    final (bg, fg) = off
        ? (c.soft, c.sub)
        : switch (kind) {
            TButtonKind.fill => (c.fill, c.onFill),
            TButtonKind.tonal => (c.soft, c.ink),
            TButtonKind.accent => (c.tag, c.onTag),
            TButtonKind.danger => (c.soft, c.bad),
          };
    final radius = small && !stacked ? Ds.rMd : Ds.rButton;
    final mark = busy
        ? SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.4, color: fg, backgroundColor: Colors.transparent))
        : icon != null
            ? TIcon(icon!, size: small && !stacked ? 18 : 22, color: fg)
            : null;
    final words = Text(
      text,
      textAlign: TextAlign.center,
      style: TextStyle(fontFamily: Ds.sans, fontSize: stacked ? 12.5 : (small ? 13.5 : 14.5), height: 1.25, fontWeight: FontWeight.w700, color: fg),
    );
    return Pressable(
      onTap: busy ? null : onTap,
      label: label ?? (busy ? '$text, working' : null),
      radius: radius,
      child: Container(
        constraints: BoxConstraints(minHeight: stacked ? 70 : (small ? Ds.touch : 48), minWidth: wide ? double.infinity : Ds.touch),
        padding: EdgeInsets.symmetric(horizontal: stacked ? 6 : (wide ? 10 : (small ? 14 : 18)), vertical: 8),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(radius)),
        child: stacked
            ? Column(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [if (mark != null) ...[mark, const SizedBox(height: 4)], words])
            : Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
                if (mark != null) ...[mark, const SizedBox(width: 8)],
                Flexible(child: words),
              ]),
      ),
    );
  }
}

/// A round 44 px icon button (`.ib`). [label] is required: there are no words to read.
class TIconButton extends StatelessWidget {
  const TIconButton(this.icon, {super.key, required this.label, required this.onTap, this.bg, this.fg, this.size = Ds.touch, this.iconSize = 22});
  final TIconData icon;
  final String label;
  final VoidCallback? onTap;
  final Color? bg, fg;
  final double size, iconSize;

  @override
  Widget build(BuildContext context) => Tooltip(
        message: label,
        excludeFromSemantics: true,
        child: Pressable(
          onTap: onTap,
          label: label,
          radius: size / 2,
          scale: 0.92,
          child: Container(
            width: size,
            height: size,
            alignment: Alignment.center,
            decoration: BoxDecoration(shape: BoxShape.circle, color: bg),
            child: TIcon(icon, size: iconSize, color: onTap == null ? context.ds.line2 : (fg ?? context.ds.ink)),
          ),
        ),
      );
}

/// Words you can tap (`.lk`), such as "Mark all read" beside a heading.
class TLink extends StatelessWidget {
  const TLink(this.text, {super.key, required this.onTap, this.icon});
  final String text;
  final VoidCallback? onTap;
  final TIconData? icon;

  @override
  Widget build(BuildContext context) {
    final color = onTap == null ? context.ds.sub : context.ds.link;
    return Pressable(
      onTap: onTap,
      radius: 8,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: Ds.touch, minWidth: Ds.touch),
        child: Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.end, children: [
          if (icon != null) ...[TIcon(icon!, size: 18, color: color), const SizedBox(width: 6)],
          Flexible(child: Text(text, style: TextStyle(fontFamily: Ds.sans, fontSize: 13.5, height: 1.3, fontWeight: FontWeight.w700, color: color))),
        ]),
      ),
    );
  }
}
