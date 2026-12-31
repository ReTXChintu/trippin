import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/theme.dart';

/// A drawn road-trip picture for trips that have no photo: sky, sun, two hills and the road from
/// the logo. [seed] (the trip's id) picks one of six skies, so a trip always looks the same.
class TripScene extends StatelessWidget {
  const TripScene({super.key, required this.seed, this.faded = false});
  final String seed;

  /// Quieter, for trips that are over.
  final bool faded;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: CustomPaint(size: Size.infinite, painter: _ScenePainter(seed.codeUnits.fold(7, (a, b) => (a * 31 + b) & 0x7fffffff), context.isDark, faded)),
      );
}

class _ScenePainter extends CustomPainter {
  const _ScenePainter(this.seed, this.dark, this.faded);
  final int seed;
  final bool dark, faded;

  // Sky top, sky bottom, sun, far hill, near hill.
  static const _skies = [
    [Color(0xFFF08A6B), Color(0xFFFFD9A0), Color(0xFFFFD43B), Color(0xFF1F7F78), Color(0xFF08504A)], // sunset
    [Color(0xFF7CCDE0), Color(0xFFE6F6EC), Color(0xFFFFD43B), Color(0xFF35B39A), Color(0xFF0E7C6C)], // morning
    [Color(0xFF5B5BA8), Color(0xFFF5A28C), Color(0xFFFFE08A), Color(0xFF3F4C8C), Color(0xFF232B5C)], // dusk
    [Color(0xFFF6B65B), Color(0xFFFFF0C7), Color(0xFFFF6B4A), Color(0xFFC98343), Color(0xFF85502A)], // desert
    [Color(0xFF58B7C9), Color(0xFFD8F1E4), Color(0xFFFFF3C4), Color(0xFF6BAA5E), Color(0xFF2F6E45)], // hills
    [Color(0xFFE58AA0), Color(0xFFFFE3D0), Color(0xFFFFD43B), Color(0xFF8E5B8F), Color(0xFF50305F)], // pink evening
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    Color tone(Color c) {
      var out = faded ? Color.lerp(c, const Color(0xFF8FA5A2), .45)! : c;
      if (dark) out = Color.lerp(out, Colors.black, .22)!;
      return out;
    }

    final sky = [for (final c in _skies[seed % _skies.length]) tone(c)];
    final shift = ((seed ~/ 7) % 100) / 100;
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    canvas.drawRect(Offset.zero & size, Paint()..shader = LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [sky[0], sky[1]], stops: const [0, .72]).createShader(Offset.zero & size));
    final sun = Offset(w * (.22 + .3 * shift), h * .5), r = math.min(w, h) * .17;
    canvas
      ..drawCircle(sun, r * 1.7, Paint()..color = sky[2].withValues(alpha: .22))
      ..drawCircle(sun, r, Paint()..color = sky[2])
      ..drawPath(
        Path()
          ..moveTo(0, h * (.66 - .1 * shift))
          ..cubicTo(w * .25, h * .5, w * .5, h * (.6 + .12 * shift), w * .68, h * .62)
          ..cubicTo(w * .85, h * .62, w * .92, h * .5, w, h * (.52 + .08 * shift))
          ..lineTo(w, h)
          ..lineTo(0, h)
          ..close(),
        Paint()..color = sky[3],
      )
      ..drawPath(
        Path()
          ..moveTo(0, h * .86)
          ..cubicTo(w * .3, h * .66, w * .62, h * .78, w, h * .7)
          ..lineTo(w, h)
          ..lineTo(0, h)
          ..close(),
        Paint()..color = sky[4],
      );
    // The road, coming over the near hill towards you.
    final top = Offset(w * .62, h * .748);
    canvas.drawPath(
      Path()
        ..moveTo(top.dx - w * .008, top.dy)
        ..quadraticBezierTo(w * .72, h * .85, w * .52, h)
        ..lineTo(w * .78, h)
        ..quadraticBezierTo(w * .8, h * .85, top.dx + w * .008, top.dy)
        ..close(),
      Paint()..color = Color.lerp(sky[4], Colors.black, .35)!,
    );
    final dash = Paint()
      ..color = tone(TrippinColors.cap)
      ..strokeCap = StrokeCap.round;
    for (var i = 0; i < 5; i++) {
      Offset on(double t) => Offset(w * (.62 + .24 * t * (1 - t) + .03 * t), h * (.748 + .252 * t));
      final t = .16 + i * .18;
      dash.strokeWidth = 1 + t * 2.2;
      canvas.drawLine(on(t), on(t + .08), dash);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_ScenePainter old) => old.seed != seed || old.dark != dark || old.faded != faded;
}
