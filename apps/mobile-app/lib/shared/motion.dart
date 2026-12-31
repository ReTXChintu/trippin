import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/theme.dart';

/// True when the phone is set to remove animations.
bool reduceMotion(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) ?? false;

/// [d], or no time at all when the phone removes animations.
Duration motion(BuildContext context, Duration d) => reduceMotion(context) ? Duration.zero : d;

/// Anything you can tap: shrinks a little while pressed (`.tap`), shows a ring for keyboard focus,
/// and reads as a button. With [label] the screen reader says that instead of what's inside.
class Pressable extends StatefulWidget {
  const Pressable({super.key, required this.child, required this.onTap, this.onLongPress, this.label, this.selected, this.radius = 16, this.scale = 0.97});
  final Widget child;
  final VoidCallback? onTap, onLongPress;
  final String? label;
  final bool? selected;

  /// Corner radius of the focus ring.
  final double radius;

  /// How small it gets while pressed.
  final double scale;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false, _focused = false;

  @override
  Widget build(BuildContext context) {
    final shape = BorderRadius.circular(widget.radius);
    return Semantics(
      container: true,
      button: true,
      enabled: widget.onTap != null,
      selected: widget.selected,
      label: widget.label,
      onTap: widget.label == null ? null : widget.onTap,
      onLongPress: widget.label == null ? null : widget.onLongPress,
      excludeSemantics: widget.label != null,
      child: AnimatedScale(
        scale: _down && !reduceMotion(context) ? widget.scale : 1,
        duration: motion(context, Ds.durFast),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: widget.onTap,
            onLongPress: widget.onLongPress,
            onHighlightChanged: (v) => setState(() => _down = v),
            onFocusChange: (v) => setState(() => _focused = v),
            splashFactory: NoSplash.splashFactory,
            overlayColor: const WidgetStatePropertyAll(Colors.transparent),
            borderRadius: shape,
            child: Container(
              foregroundDecoration: _focused && FocusManager.instance.highlightMode == FocusHighlightMode.traditional
                  ? BoxDecoration(borderRadius: shape, border: Border.all(color: context.ds.link, width: 3))
                  : null,
              child: widget.child,
            ),
          ),
        ),
      ),
    );
  }
}

/// Slides up and fades in once, when it first appears (`.up`). Give the items of a list their
/// [index] and they come in one after another. Late items don't wait longer than the eighth.
class Entrance extends StatelessWidget {
  const Entrance({super.key, required this.child, this.index = 0, this.step = const Duration(milliseconds: 60)});
  final Widget child;
  final int index;
  final Duration step;

  @override
  Widget build(BuildContext context) {
    if (reduceMotion(context)) return child;
    const run = Duration(milliseconds: 400);
    final wait = step * math.min(index, 8);
    final total = run + wait;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: total,
      curve: Interval(wait.inMicroseconds / total.inMicroseconds, 1, curve: Ds.ease),
      builder: (_, t, child) => Opacity(
        opacity: (0.3 + 0.7 * t).clamp(0.0, 1.0),
        child: Transform.translate(offset: Offset(0, 20 * (1 - t)), child: child),
      ),
      child: child,
    );
  }
}

/// A slow float up and down (`.bob`), for the countdown stone. It settles after [times] rounds so it
/// doesn't keep the screen busy.
class Bob extends StatefulWidget {
  const Bob({super.key, required this.child, this.times = 3});
  final Widget child;
  final int times;

  @override
  State<Bob> createState() => _BobState();
}

class _BobState extends State<Bob> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 3400) * widget.times);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (reduceMotion(context)) {
      _c.value = 1;
    } else if (_c.value == 0) {
      _c.forward();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _c,
        builder: (_, child) => Transform.translate(
          offset: Offset(0, -2.5 * (1 - math.cos(_c.value * widget.times * 2 * math.pi))),
          child: child,
        ),
        child: widget.child,
      );
}
