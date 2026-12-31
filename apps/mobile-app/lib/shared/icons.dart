import 'package:flutter/material.dart';

import 'svg_path.dart';

part 'icons_data.dart';

/// An icon's outline, as SVG path data on a 24-unit square. The set is [TIcons].
class TIconData {
  const TIconData(this.path);
  final String path;
}

/// Draws one of [TIcons]. Like [Icon], it takes its size and colour from the [IconTheme] around it
/// unless told otherwise, and is hidden from screen readers unless it has a [label].
class TIcon extends StatelessWidget {
  const TIcon(this.icon, {super.key, this.size, this.color, this.label});
  final TIconData icon;
  final double? size;
  final Color? color;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final theme = IconTheme.of(context);
    final s = size ?? theme.size ?? 22;
    return Semantics(
      label: label,
      excludeSemantics: true,
      child: CustomPaint(size: Size.square(s), painter: _IconPainter(icon.path, color ?? theme.color ?? const Color(0xFF000000))),
    );
  }
}

class _IconPainter extends CustomPainter {
  const _IconPainter(this.data, this.color);
  final String data;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24, size.height / 24);
    canvas.drawPath(
      svgPath(data),
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(_IconPainter old) => old.data != data || old.color != color;
}
