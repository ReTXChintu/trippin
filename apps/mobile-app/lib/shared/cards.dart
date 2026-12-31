import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'icons.dart';
import 'motion.dart';

/// The flat card (`.card`): surface, hairline, the look's corners. With [onTap] it's a button.
class TCard extends StatelessWidget {
  const TCard({super.key, required this.child, this.padding = const EdgeInsets.all(14), this.onTap, this.label, this.color, this.borderColor, this.radius});
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final String? label;
  final Color? color, borderColor;
  final double? radius;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final shape = BorderRadius.circular(radius ?? c.rad);
    // The line goes over the content, so a photo that fills the card keeps its edge.
    final card = Container(
      width: double.infinity,
      decoration: BoxDecoration(color: color ?? c.card, borderRadius: shape),
      foregroundDecoration: BoxDecoration(borderRadius: shape, border: Border.all(color: borderColor ?? c.line)),
      clipBehavior: Clip.antiAlias,
      padding: padding,
      child: Material(type: MaterialType.transparency, child: child),
    );
    return onTap == null ? card : Pressable(onTap: onTap, label: label, radius: radius ?? c.rad, child: card);
  }
}

/// A card of rows with a hairline between them.
class TCardList extends StatelessWidget {
  const TCardList({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => TCard(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final (i, w) in children.indexed) ...[if (i > 0) const Divider(), w],
        ]),
      );
}

/// An icon in a soft circle (the prototype's 38 px `.ib`).
class IconDisc extends StatelessWidget {
  const IconDisc(this.icon, {super.key, this.size = 38, this.bg, this.fg});
  final TIconData icon;
  final double size;
  final Color? bg, fg;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: bg ?? context.ds.soft),
        child: TIcon(icon, size: size >= 44 ? 22 : 18, color: fg ?? context.ds.link),
      );
}

/// Icon, title, a line under it, and something at the end (an arrow when it opens a page and
/// nothing else is given). The row the prototype uses everywhere: nudges, sheets, Me.
class TRow extends StatelessWidget {
  const TRow({super.key, required this.title, this.subtitle, this.icon, this.leading, this.trailing, this.onTap, this.arrow = true, this.minHeight = 58, this.titleColor});
  final String title;
  final String? subtitle;
  final TIconData? icon;

  /// Instead of [icon].
  final Widget? leading;
  final Widget? trailing;
  final VoidCallback? onTap;
  final bool arrow;
  final double minHeight;
  final Color? titleColor;

  @override
  Widget build(BuildContext context) {
    final lead = leading ?? (icon == null ? null : IconDisc(icon!));
    final end = trailing ?? (onTap != null && arrow ? TIcon(TIcons.next, size: 18, color: context.ds.ink) : null);
    final row = ConstrainedBox(
      constraints: BoxConstraints(minHeight: minHeight),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(children: [
          if (lead != null) ...[lead, const SizedBox(width: 10)],
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
              Text(title, style: context.strong.copyWith(color: titleColor)),
              if (subtitle != null) Text(subtitle!, style: context.sub),
            ]),
          ),
          if (end != null) ...[const SizedBox(width: 10), end],
        ]),
      ),
    );
    return onTap == null ? row : Pressable(onTap: onTap, scale: 0.985, radius: 12, child: row);
  }
}

/// A row with a switch at the end. The whole row flips it.
class TSwitchRow extends StatelessWidget {
  const TSwitchRow({super.key, required this.title, this.subtitle, required this.value, required this.onChanged});
  final String title;
  final String? subtitle;
  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) => MergeSemantics(
        child: Semantics(
          toggled: value,
          child: InkWell(
            onTap: onChanged == null ? null : () => onChanged!(!value),
            splashFactory: NoSplash.splashFactory,
            overlayColor: const WidgetStatePropertyAll(Colors.transparent),
            child: TRow(title: title, subtitle: subtitle, minHeight: 62, trailing: ExcludeSemantics(child: TSwitch(value))),
          ),
        ),
      );
}

/// The switch itself (`.sw`), drawn only: [TSwitchRow] takes the taps.
class TSwitch extends StatelessWidget {
  const TSwitch(this.on, {super.key});
  final bool on;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return AnimatedContainer(
      duration: motion(context, Ds.dur),
      width: 50,
      height: 30,
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(color: on ? c.fill : c.line, borderRadius: BorderRadius.circular(99)),
      child: AnimatedAlign(
        duration: motion(context, Ds.dur),
        curve: const Cubic(.3, 1.5, .6, 1),
        alignment: on ? Alignment.centerRight : Alignment.centerLeft,
        child: Container(width: 24, height: 24, decoration: BoxDecoration(shape: BoxShape.circle, color: c.card)),
      ),
    );
  }
}

/// A heading over a group of cards, with an optional link or tag at the end.
class SectionHeader extends StatelessWidget {
  const SectionHeader(this.text, {super.key, this.trailing, this.size = 20, this.subtitle});
  final String text;
  final Widget? trailing;
  final double size;
  final String? subtitle;

  @override
  Widget build(BuildContext context) => Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Semantics(header: true, child: Text(text, style: context.head(size))),
            if (subtitle != null) Text(subtitle!, style: context.sub),
          ]),
        ),
        if (trailing != null) ...[const SizedBox(width: 10), trailing!],
      ]);
}
