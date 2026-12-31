import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart' hide Path;

import '../../../core/theme.dart';
import '../../../shared/widgets.dart';

/// The zoom the lines are worked out at, once. Drawing them at another zoom only scales them, so the
/// map can fly without working anything out again.
const _worldZoom = 13.0;

Offset _world(LatLng p) => const Epsg3857().latLngToOffset(p, _worldZoom);

/// One day's way, ready to draw at any zoom.
class WayShape {
  WayShape(List<LatLng> points, {required this.guessed}) : origin = points.isEmpty ? Offset.zero : _world(points.first) {
    var last = Offset.infinite;
    for (final (i, p) in points.indexed) {
      final at = _world(p) - origin;
      if (i == 0) {
        path.moveTo(at.dx, at.dy);
      } else if ((at - last).distance >= .8 || i == points.length - 1) {
        path.lineTo(at.dx, at.dy);
      } else {
        continue;
      }
      last = at;
    }
  }

  final Path path = Path();
  final Offset origin;

  /// Straight from stop to stop, because the real roads aren't known (yet): drawn as dashes.
  final bool guessed;

  late final List<ui.PathMetric> _metrics = path.computeMetrics().toList();
  late final double length = _metrics.fold(0, (sum, m) => sum + m.length);

  /// The first [t] of the way (0 to 1), in dashes when [dash] is given.
  Path part(double t, {double? dash}) {
    if (t >= 1 && dash == null) return path;
    final out = Path();
    var left = length * t;
    for (final m in _metrics) {
      if (left <= 0) break;
      final to = math.min(left, m.length);
      if (dash == null) {
        out.addPath(m.extractPath(0, to), Offset.zero);
      } else {
        // A very long way in short dashes would be thousands of them.
        final step = math.max(dash, m.length / 600);
        for (var d = 0.0; d < to; d += step * 1.9) {
          out.addPath(m.extractPath(d, math.min(d + step, to)), Offset.zero);
        }
      }
      left -= m.length;
    }
    return out;
  }

  /// The point [t] of the way along.
  Offset? at(double t) {
    var left = length * t;
    for (final m in _metrics) {
      if (left <= m.length) return m.getTangentForOffset(left)?.position;
      left -= m.length;
    }
    return null;
  }
}

/// A day's way on the map, in its colour.
class WayLine {
  const WayLine(this.shape, this.color, {this.width = 4.5, this.opacity = 1});
  final WayShape shape;
  final Color color;
  final double width, opacity;
}

/// Draws [lines]; [drawn] of each (0 to 1) and, when [cab] is set, a cab that far along the first.
class WayLayer extends StatelessWidget {
  const WayLayer({super.key, required this.lines, this.drawn = 1, this.cab});
  final List<WayLine> lines;
  final double drawn;
  final double? cab;

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: CustomPaint(size: Size.infinite, painter: _WayPainter(MapCamera.of(context), lines, drawn, cab, context.ds.card)),
      );
}

class _WayPainter extends CustomPainter {
  const _WayPainter(this.camera, this.lines, this.drawn, this.cab, this.edge);
  final MapCamera camera;
  final List<WayLine> lines;
  final double drawn;
  final double? cab;
  final Color edge;

  @override
  void paint(Canvas canvas, Size size) {
    final scale = camera.getZoomScale(camera.zoom, _worldZoom);
    canvas.clipRect(Offset.zero & size);
    for (final l in lines) {
      if (l.opacity <= 0 || l.shape.length == 0) continue;
      final from = l.shape.origin * scale - camera.pixelOrigin;
      canvas
        ..save()
        ..translate(from.dx, from.dy)
        ..scale(scale);
      final path = l.shape.part(drawn, dash: l.shape.guessed ? 8 / scale : null);
      final paint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
      // A thin light edge keeps the line apart from the map's own roads.
      if (!l.shape.guessed) canvas.drawPath(path, paint..color = edge.withValues(alpha: .75 * l.opacity)..strokeWidth = (l.width + 2.5) / scale);
      canvas.drawPath(path, paint..color = l.color.withValues(alpha: l.opacity)..strokeWidth = l.width / scale);
      canvas.restore();
    }
    final along = cab == null || lines.isEmpty ? null : lines.first.shape.at(cab!);
    if (along != null) {
      final at = (lines.first.shape.origin + along) * scale - camera.pixelOrigin;
      canvas
        ..drawCircle(at, 8.5, Paint()..color = Colors.white)
        ..drawCircle(at, 6, Paint()..color = const Color(0xFFFFD43B))
        ..drawCircle(
            at,
            6,
            Paint()
              ..color = const Color(0xFF08302C)
              ..style = PaintingStyle.stroke
              ..strokeWidth = 2);
    }
  }

  @override
  bool shouldRepaint(_WayPainter old) => old.camera != camera || old.lines != lines || old.drawn != drawn || old.cab != cab || old.edge != edge;
}

/// A numbered stop on the map.
class MapPin {
  const MapPin({required this.id, required this.number, required this.name, required this.point, this.done = false});
  final String id, name;
  final int number;
  final LatLng point;

  /// Visited or skipped: it steps back.
  final bool done;
}

/// Moves points apart until none is closer than [least], keeping them near where they belong.
List<Offset> spreadOut(List<Offset> points, double least) {
  final p = [...points];
  for (var round = 0; round < 60; round++) {
    var hit = false;
    for (var i = 0; i < p.length; i++) {
      for (var j = i + 1; j < p.length; j++) {
        var d = p[j] - p[i];
        if (d.distance >= least) continue;
        hit = true;
        if (d.distance < .5) d = Offset(1, (j - i).toDouble());
        final push = d * ((least - d.distance) / 2 / d.distance);
        p[i] -= push;
        p[j] += push;
      }
    }
    if (!hit) break;
  }
  return p;
}

/// The day's stops as numbered pins that never sit on top of each other, and [beds] where you sleep.
/// The pin whose id is in [active] stands out.
class PinLayer extends StatelessWidget {
  const PinLayer({super.key, required this.pins, required this.color, required this.onTap, this.beds = const [], this.active, this.inset = const EdgeInsets.fromLTRB(18, 20, 18, 18), this.keepInside = true});
  final List<MapPin> pins;
  final Color color;
  final ValueChanged<MapPin> onTap;
  final List<({LatLng point, String name})> beds;
  final ValueNotifier<String?>? active;
  final EdgeInsets inset;

  /// Holds pins at the map's edge. Off for a map you can move, where they'd pile up there.
  final bool keepInside;

  @override
  Widget build(BuildContext context) {
    final camera = MapCamera.of(context);
    final size = camera.nonRotatedSize;
    final c = context.ds;
    Offset hold(Offset o) => keepInside && size.width > 60 && size.height > 60
        ? Offset(o.dx.clamp(inset.left, size.width - inset.right), o.dy.clamp(inset.top, size.height - inset.bottom))
        : o;
    final spots = spreadOut([for (final p in pins) camera.latLngToScreenOffset(p.point)], 29).map(hold).toList();
    final sleep = [
      for (final b in beds)
        if (camera.latLngToScreenOffset(b.point) case final o when (Offset.zero & size).deflate(8).contains(o) && !spots.any((s) => (s - o).distance < 22)) (o, b.name),
    ];
    Widget pin(int i, String? on) => Positioned(
          left: spots[i].dx - 22,
          top: spots[i].dy - 22,
          child: Entrance(
            index: i,
            child: Semantics(
              button: true,
              label: '${pins[i].number}, ${pins[i].name}',
              excludeSemantics: true,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => onTap(pins[i]),
                child: SizedBox.square(
                  dimension: Ds.touch,
                  child: Center(
                    child: AnimatedScale(
                      scale: on == pins[i].id ? 1.42 : 1,
                      duration: motion(context, const Duration(milliseconds: 250)),
                      curve: const Cubic(.3, 1.6, .5, 1),
                      child: MapDisc(color: pins[i].done ? Color.lerp(color, c.land, .55)! : color, child: Text('${pins[i].number}', textScaler: TextScaler.noScaling, style: TextStyle(fontFamily: Ds.sans, fontWeight: FontWeight.w800, fontSize: 13, height: 1, color: c.onDay))),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
    Widget stack(String? on) => Stack(clipBehavior: Clip.hardEdge, children: [
          for (final (o, name) in sleep) Positioned(left: o.dx - 13, top: o.dy - 13, child: BedMark(name: name)),
          for (var i = pins.length - 1; i >= 0; i--)
            if (pins[i].id != on) pin(i, on),
          for (var i = 0; i < pins.length; i++)
            if (pins[i].id == on) pin(i, on),
        ]);
    return active == null ? stack(null) : ValueListenableBuilder(valueListenable: active!, builder: (_, on, _) => stack(on));
  }
}

/// A round marker with a light ring.
class MapDisc extends StatelessWidget {
  const MapDisc({super.key, required this.color, required this.child, this.size = 28});
  final Color color;
  final Widget child;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: color,
          shape: BoxShape.circle,
          border: Border.all(color: context.ds.card, width: 2),
          boxShadow: const [BoxShadow(color: Color(0x40000000), offset: Offset(0, 2), blurRadius: 6)],
        ),
        child: child,
      );
}

/// Where you sleep: a bed on an ink square.
class BedMark extends StatelessWidget {
  const BedMark({super.key, required this.name, this.size = 26});
  final String name;
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
        label: name,
        child: Container(
          width: size,
          height: size,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: context.ds.ink, borderRadius: BorderRadius.circular(9), border: Border.all(color: context.ds.card, width: 2)),
          child: TIcon(TIcons.bed, size: 14, color: context.ds.bg),
        ),
      );
}

/// Who drew the map, in one line that doesn't grow off it.
class MapCredit extends StatelessWidget {
  const MapCredit({super.key});

  @override
  Widget build(BuildContext context) => MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.15,
        child: Text('© OpenStreetMap', style: TextStyle(fontFamily: Ds.sans, fontSize: 11.5, fontWeight: FontWeight.w600, color: context.ds.mapInk)),
      );
}
