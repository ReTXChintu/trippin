import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'motion.dart';

/// Two to four views of the same thing, side by side in one track. The thumb slides.
class SegmentedTabs<T> extends StatelessWidget {
  const SegmentedTabs({super.key, required this.tabs, required this.value, required this.onChanged, this.label});

  /// Each value and its words, in order.
  final Map<T, String> tabs;
  final T value;
  final ValueChanged<T> onChanged;

  /// What the group is, for the screen reader ("Show").
  final String? label;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final keys = tabs.keys.toList();
    final at = keys.indexOf(value);
    return Semantics(
      container: true,
      explicitChildNodes: true,
      label: label,
      child: Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(color: c.soft, borderRadius: BorderRadius.circular(Ds.rButton + 4)),
        child: Stack(children: [
          if (at >= 0)
            Positioned.fill(
              child: AnimatedAlign(
                duration: motion(context, const Duration(milliseconds: 250)),
                curve: Ds.ease,
                alignment: Alignment(keys.length == 1 ? 0 : at / (keys.length - 1) * 2 - 1, 0),
                child: FractionallySizedBox(
                  widthFactor: 1 / keys.length,
                  heightFactor: 1,
                  child: DecoratedBox(
                    decoration: BoxDecoration(color: c.isDark ? c.line : c.card, borderRadius: BorderRadius.circular(Ds.rButton), border: Border.all(color: c.line)),
                  ),
                ),
              ),
            ),
          Row(children: [
            for (final k in keys)
              Expanded(
                child: Pressable(
                  onTap: () => onChanged(k),
                  selected: k == value,
                  radius: Ds.rButton,
                  child: Container(
                    constraints: const BoxConstraints(minHeight: Ds.touch),
                    alignment: Alignment.center,
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
                    child: Text(
                      tabs[k]!,
                      textAlign: TextAlign.center,
                      style: TextStyle(fontFamily: Ds.sans, fontSize: 13.5, height: 1.25, fontWeight: FontWeight.w700, color: k == value ? c.ink : c.sub),
                    ),
                  ),
                ),
              ),
          ]),
        ]),
      ),
    );
  }
}
