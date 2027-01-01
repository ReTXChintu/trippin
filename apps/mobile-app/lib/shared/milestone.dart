import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'svg_path.dart';

/// Trippin's logo: a highway milestone with a yellow cap and a T. [height] includes the outline.
/// On its own it takes the look's colours; [onPhoto] is the fixed white stone, for app icons,
/// photos and coloured panels.
class MilestoneMark extends StatelessWidget {
  const MilestoneMark({super.key, this.height = 38, this.onPhoto = false, this.label});
  final double height;
  final bool onPhoto;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Semantics(
      label: label,
      image: label != null,
      excludeSemantics: true,
      child: CustomPaint(
        size: Size(height * MilestonePainter.aspect, height),
        painter: onPhoto ? const MilestonePainter() : MilestonePainter(body: c.card, outline: c.ink, letter: c.link),
      ),
    );
  }
}

/// The drawing behind [MilestoneMark], on the prototype's 34 by 38 grid plus the outline's lower half.
class MilestonePainter extends CustomPainter {
  const MilestonePainter({this.body = TrippinColors.stone, this.outline = TrippinColors.stoneInk, this.letter = TrippinColors.stoneLetter, this.cap = TrippinColors.cap});
  final Color body, outline, letter, cap;

  static const _box = Size(30.5, 39.5); // x 1.75..32.25, y -0.25..39.25
  static const aspect = 30.5 / 39.5;

  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..scale(size.width / _box.width, size.height / _box.height)
      ..translate(-1.75, .25);
    final line = Paint()
      ..color = outline
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5;
    final stone = svgPath('M3 38V15a14 14 0 0 1 28 0v23z');
    final top = svgPath('M3 17v-2a14 14 0 0 1 28 0v2z');
    canvas
      ..drawPath(stone, Paint()..color = body)
      ..drawPath(stone, line)
      ..drawPath(top, Paint()..color = cap)
      ..drawPath(top, line..strokeJoin = StrokeJoin.round)
      ..drawPath(
        svgPath('M10.5 23h13M17 23v10'),
        Paint()
          ..color = letter
          ..style = PaintingStyle.stroke
          ..strokeWidth = 4
          ..strokeCap = StrokeCap.round,
      );
  }

  @override
  bool shouldRepaint(MilestonePainter old) => old.body != body || old.outline != outline || old.letter != letter || old.cap != cap;
}

/// The same stone doing a job: a short [place] on the cap, a big [number], and a [unit] under it.
/// "GOA, 23, days" counts down to a trip. White and yellow in every look, as it sits on pictures.
class MilestoneCount extends StatelessWidget {
  const MilestoneCount({super.key, required this.place, required this.number, required this.unit, this.width = 74, this.label});
  final String place, unit;
  final int number;
  final double width;

  /// For the screen reader; "Goa, 23 days" when not given.
  final String? label;

  @override
  Widget build(BuildContext context) {
    final k = width / 74;
    // The stone is a picture of a stone: its words scale with it, not with the text size.
    Text words(String t, TextStyle s) => Text(t, style: s, maxLines: 1, textScaler: TextScaler.noScaling);
    final small = TextStyle(fontFamily: Ds.sans, fontSize: 11.5 * k, height: 1.4, color: TrippinColors.stoneInk);
    Widget fit(double w, Widget child) => SizedBox(width: w * k, child: FittedBox(fit: BoxFit.scaleDown, child: child));
    return Semantics(
      label: label ?? '$place, $number $unit',
      excludeSemantics: true,
      child: CustomPaint(
        size: Size(width, 84 * k),
        painter: const _StonePainter(),
        child: SizedBox(
          width: width,
          height: 84 * k,
          child: Column(children: [
            SizedBox(height: 15 * k),
            fit(54, words(place.trim().split(RegExp(r'[\s,]+')).first.toUpperCase(), small.copyWith(fontWeight: FontWeight.w800))),
            SizedBox(height: 5 * k),
            fit(60, words('$number', context.head(27 * k, color: TrippinColors.stoneInk).copyWith(height: 1))),
            fit(60, words(unit, small.copyWith(fontWeight: FontWeight.w700))),
          ]),
        ),
      ),
    );
  }
}

class _StonePainter extends CustomPainter {
  const _StonePainter();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 74, size.height / 84);
    canvas
      ..drawPath(svgPath('M3 84V37a34 34 0 0 1 68 0v47z'), Paint()..color = TrippinColors.stone)
      ..drawPath(svgPath('M3 38v-1a34 34 0 0 1 68 0v1z'), Paint()..color = TrippinColors.cap);
  }

  @override
  bool shouldRepaint(_StonePainter old) => false;
}

/// The logo and the name side by side, as in the top bar.
class TrippinWordmark extends StatelessWidget {
  const TrippinWordmark({super.key, this.size = 25});

  /// The word's font size; the stone follows it.
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
        header: true,
        label: 'Trippin',
        excludeSemantics: true,
        // Large phone text makes the name smaller to fit rather than run off the bar.
        child: FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            MilestoneMark(height: size * 1.52),
            SizedBox(width: size * .36),
            Text('Trippin', style: context.head(size)),
          ]),
        ),
      );
}
