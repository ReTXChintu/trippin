import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme.dart';
import '../../shared/widgets.dart';

/// The stamp comes down on the whole screen. A tap anywhere carries on.
Future<void> showStamp(BuildContext context, {required Widget Function(double size) stamp, required String line}) => Navigator.of(context, rootNavigator: true).push(
      PageRouteBuilder<void>(
        transitionDuration: motion(context, Ds.dur),
        reverseTransitionDuration: motion(context, Ds.dur),
        pageBuilder: (_, _, _) => _StampMoment(stamp: stamp, line: line),
        transitionsBuilder: (_, a, _, child) => FadeTransition(opacity: a, child: child),
      ),
    );

class _StampMoment extends StatefulWidget {
  const _StampMoment({required this.stamp, required this.line});
  final Widget Function(double size) stamp;
  final String line;

  @override
  State<_StampMoment> createState() => _StampMomentState();
}

class _StampMomentState extends State<_StampMoment> with SingleTickerProviderStateMixin {
  late final _go = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_go.isAnimating || _go.isCompleted) return;
    if (reduceMotion(context)) {
      _go.value = 1;
      return;
    }
    _go.forward();
    // As it lands.
    Future<void>.delayed(const Duration(milliseconds: 300), () {
      if (mounted) HapticFeedback.heavyImpact();
    });
  }

  @override
  void dispose() {
    _go.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final size = math.min(268.0, MediaQuery.sizeOf(context).width * .68);
    final down = CurvedAnimation(parent: _go, curve: const Interval(0, .32, curve: Curves.easeInCubic));
    final burst = CurvedAnimation(parent: _go, curve: const Interval(.3, 1, curve: Curves.easeOutCubic));
    final words = CurvedAnimation(parent: _go, curve: const Interval(.4, .75, curve: Curves.easeOut));
    return Scaffold(
      body: Semantics(
        button: true,
        label: 'Stamped. ${widget.line}. Carry on',
        excludeSemantics: true,
        onTap: () => Navigator.of(context).pop(),
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => Navigator.of(context).pop(),
          child: SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(24),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  AnimatedBuilder(
                    animation: _go,
                    builder: (_, child) => CustomPaint(
                      painter: _Bits(burst.value, [c.tag, c.sun, c.fill, c.days[2]]),
                      child: Opacity(opacity: (down.value * 3).clamp(0, 1), child: Transform.scale(scale: 2.4 - 1.4 * down.value, child: child)),
                    ),
                    child: widget.stamp(size),
                  ),
                  const SizedBox(height: 18),
                  FadeTransition(
                    opacity: words,
                    child: Column(children: [
                      Text('Stamped', style: context.head(28)),
                      const SizedBox(height: 4),
                      Text(widget.line, textAlign: TextAlign.center, style: context.sub.copyWith(fontSize: 14)),
                      const SizedBox(height: 26),
                      IgnorePointer(child: TButton('Carry on', onTap: () {})),
                    ]),
                  ),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Paper dots thrown out from under the stamp; gone once it has settled.
class _Bits extends CustomPainter {
  const _Bits(this.t, this.colors);
  final double t;
  final List<Color> colors;

  @override
  void paint(Canvas canvas, Size size) {
    if (t <= 0 || t >= 1) return;
    final mid = size.center(Offset.zero);
    for (var i = 0; i < 16; i++) {
      final angle = i * math.pi / 8, far = size.width * (.45 + i % 3 * .1) * (.35 + .65 * t);
      canvas.drawCircle(mid + Offset(math.cos(angle), math.sin(angle)) * far, 5.5 * (1 - t * .5), Paint()..color = colors[i % 4].withValues(alpha: 1 - t));
    }
  }

  @override
  bool shouldRepaint(_Bits old) => old.t != t;
}

/// "23 JAN" from a yyyy-mm-dd date.
String stampDate(String ymd) {
  final d = DateTime.tryParse(ymd);
  return d == null ? '' : '${d.day} ${const ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.month - 1]}';
}
