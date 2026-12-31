import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../shared/icons.dart';
import '../../shared/svg_path.dart';

const _shapes = [
  'M48 6a42 42 0 1 0 0 84 42 42 0 0 0 0-84z',
  'M48 5l37 21.500v43L48 91 11 69.500v-43z',
  'M18 12h60a10 10 0 0 1 10 10v52a10 10 0 0 1-10 10H18A10 10 0 0 1 8 74V22a10 10 0 0 1 10-10z',
  'M12 90V44a36 36 0 0 1 72 0v46z',
];

/// A passport stamp for a place: its icon, its name and the day. One that's still to come is a faint
/// dashed outline.
class StampMark extends StatelessWidget {
  const StampMark({super.key, required this.name, required this.date, required this.icon, required this.color, required this.seed, this.stamped = true, this.size = 96});
  final String name;

  /// "23 JAN".
  final String date;
  final TIconData icon;
  final Color color;

  /// The place's id: the same place always gets the same shape and tilt.
  final String seed;
  final bool stamped;
  final double size;

  @override
  Widget build(BuildContext context) {
    final n = seed.codeUnits.fold(7, (a, b) => (a * 31 + b) & 0x7fffffff);
    return Semantics(
      label: '$name, ${stamped ? 'stamped $date' : 'not yet'}',
      excludeSemantics: true,
      child: Opacity(
        opacity: stamped ? 1 : .55,
        child: Transform.rotate(
          angle: ((n >> 4) % 13 - 6) * 3.14159 / 180,
          child: SizedBox.square(
            dimension: size,
            child: CustomPaint(
              painter: _Outline(_shapes[n % _shapes.length], color, dashed: !stamped),
              child: Padding(
                padding: EdgeInsets.fromLTRB(size * .17, size * .2, size * .17, size * .14),
                child: MediaQuery.withNoTextScaling(
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    TIcon(icon, size: size * .23, color: color),
                    SizedBox(height: size * .02),
                    // Long names shrink to fit the stamp.
                    Flexible(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: ConstrainedBox(
                          constraints: BoxConstraints(maxWidth: size * .82),
                          child: Text(name, textAlign: TextAlign.center, maxLines: 2, style: TextStyle(fontFamily: Ds.sans, fontSize: size * .118, height: 1.12, fontWeight: FontWeight.w800, color: color)),
                        ),
                      ),
                    ),
                    Text(date, style: TextStyle(fontFamily: Ds.sans, fontSize: size * .105, height: 1.25, fontWeight: FontWeight.w600, color: color, fontFeatures: Ds.tabular)),
                  ]),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Outline extends CustomPainter {
  const _Outline(this.shape, this.color, {required this.dashed});
  final String shape;
  final Color color;
  final bool dashed;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 96, size.height / 96);
    final path = svgPath(shape);
    final pen = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeJoin = StrokeJoin.round;
    if (dashed) {
      for (final m in path.computeMetrics()) {
        for (var at = 0.0; at < m.length; at += 9) {
          canvas.drawPath(m.extractPath(at, at + 4), pen..strokeWidth = 2.6);
        }
      }
      return;
    }
    canvas.drawPath(path, pen..strokeWidth = 3);
    canvas.translate(48, 48);
    canvas.scale(.86);
    canvas.translate(-48, -48);
    canvas.drawPath(path, pen..strokeWidth = 1.5);
  }

  @override
  bool shouldRepaint(_Outline old) => old.shape != shape || old.color != color || old.dashed != dashed;
}
