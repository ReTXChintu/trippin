import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'icons.dart';
import 'motion.dart';

/// One tab on the [BottomBar].
class BottomTab {
  const BottomTab(this.label, this.icon, {this.action = false, this.badge = 0});
  final String label;
  final TIconData icon;

  /// The filled one in the middle ("New trip"): it starts something instead of opening a tab.
  final bool action;

  /// Shows a dot, and is read out as "2 new".
  final int badge;
}

/// The bar along the bottom (`nav` and `.tab`). The app's main tabs use it, and so can a trip's own.
class BottomBar extends StatelessWidget {
  const BottomBar({super.key, required this.tabs, required this.index, required this.onTap});
  final List<BottomTab> tabs;

  /// Which tab is open.
  final int index;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return DecoratedBox(
      decoration: BoxDecoration(color: c.card, border: Border(top: BorderSide(color: c.line))),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(6, 2, 6, 6),
          child: MediaQuery.withClampedTextScaling(
            maxScaleFactor: 1.3,
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              for (final (i, t) in tabs.indexed) Expanded(child: _Tab(t, on: i == index, onTap: () => onTap(i))),
            ]),
          ),
        ),
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab(this.tab, {required this.on, required this.onTap});
  final BottomTab tab;
  final bool on;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final color = on ? c.link : c.sub;
    return Pressable(
      onTap: onTap,
      selected: tab.action ? null : on,
      label: tab.badge > 0 ? '${tab.label}, ${tab.badge} new' : tab.label,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 58),
        child: Column(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
          Stack(clipBehavior: Clip.none, children: [
            AnimatedContainer(
              duration: motion(context, Ds.dur),
              width: 54,
              height: 30,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: tab.action ? c.fill : (on ? c.soft : c.soft.withValues(alpha: 0)), borderRadius: BorderRadius.circular(99)),
              child: TIcon(tab.icon, color: tab.action ? c.onFill : color),
            ),
            if (tab.badge > 0)
              Positioned(
                right: 12,
                top: 2,
                child: Container(width: 11, height: 11, decoration: BoxDecoration(shape: BoxShape.circle, color: c.sun, border: Border.all(color: c.card, width: 1.5))),
              ),
          ]),
          const SizedBox(height: 3),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 3), child: FittedBox(fit: BoxFit.scaleDown, child: Text(tab.label, maxLines: 1, style: TextStyle(fontFamily: Ds.sans, fontSize: 11.5, height: 1.35, fontWeight: FontWeight.w700, color: color)))),
        ]),
      ),
    );
  }
}
