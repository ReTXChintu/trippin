import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'motion.dart';

/// One piece of a day, in minutes from midnight. A piece that ends after midnight may end past
/// 1440, or simply before it starts. [travel] draws it thinner and pale.
class SkyBlock {
  const SkyBlock(this.start, this.end, {this.travel = false, this.color});
  final int start, end;
  final bool travel;

  /// Instead of the bar's own colour.
  final Color? color;

  int get until => end < start ? end + 1440 : end;
}

/// "6:25 pm" for 1105 minutes ("9 am" on the hour; [short] leaves out am/pm).
String clock(int minutes, {bool short = false}) {
  final m = minutes % 1440;
  final h = m ~/ 60, rest = m % 60;
  final hour = h % 12 == 0 ? 12 : h % 12;
  final time = rest == 0 ? '$hour' : '$hour:${rest.toString().padLeft(2, '0')}';
  return short ? time : '$time ${h < 12 ? 'am' : 'pm'}';
}

/// A day as a strip of sky (`.sb`): morning light to night, the stops as blocks on it, and a white
/// line at sunset. The bar covers 7 am to midnight, and stretches when the day starts earlier or
/// ends later. The colours turn at [sunset] when it's known.
class SkyBar extends StatelessWidget {
  const SkyBar({super.key, required this.blocks, this.sunset, this.color, this.height = 26, this.showTimes = false, this.label});
  final List<SkyBlock> blocks;

  /// Minutes from midnight.
  final int? sunset;

  /// The blocks' colour, usually `context.ds.day(n)`.
  final Color? color;
  final double height;

  /// Writes the start, noon, sunset and the end under the bar.
  final bool showTimes;

  /// For the screen reader; a plain summary when not given.
  final String? label;

  String _summary() {
    final stops = blocks.where((b) => !b.travel).toList();
    final parts = <String>[
      if (stops.isEmpty) 'Nothing planned' else '${stops.length} ${stops.length == 1 ? 'stop' : 'stops'} between ${clock(stops.map((b) => b.start).reduce(math.min))} and ${clock(stops.map((b) => b.until).reduce(math.max))}',
      if (sunset != null) 'sunset ${clock(sunset!)}',
    ];
    return parts.join(', ');
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    // Whole hours, so the ends read as times.
    final from = math.min(420, blocks.fold(420, (a, b) => math.min(a, b.start)) ~/ 60 * 60);
    final to = math.max(1440, (blocks.fold(1440, (a, b) => math.max(a, b.until)) / 60).ceil() * 60);
    double at(num m) => ((m - from) / (to - from)).clamp(0.0, 1.0);
    final dusk = at(sunset ?? 1105);
    // The prototype's stops, with everything measured from its sunset at 67.2%.
    final stops = [0.0, dusk * .327, dusk * .774, math.max(dusk * .774, dusk - .012), dusk + (1 - dusk) * .207, 1.0];
    const day = [Color(0xFFFFE3A3), Color(0xFFBFE8F2), Color(0xFF9ADDEE), Color(0xFFFFB184), Color(0xFF7C6FB8), Color(0xFF3B3F78)];
    final sky = c.isDark ? [for (final s in day) Color.lerp(Colors.black, s, .82)!] : day;
    final move = motion(context, const Duration(milliseconds: 500));

    return Semantics(
      container: true,
      label: label ?? _summary(),
      excludeSemantics: true,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
        LayoutBuilder(builder: (context, box) {
          final w = box.maxWidth;
          return Container(
            height: height,
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(Ds.rSm), gradient: LinearGradient(colors: sky, stops: stops)),
            child: Stack(children: [
              for (final (i, b) in blocks.indexed)
                AnimatedPositioned(
                  key: ValueKey(i),
                  duration: move,
                  curve: Ds.ease,
                  left: math.min(at(b.start) * w, w - 4),
                  width: math.max(4, (at(b.until) - at(b.start)) * w),
                  top: b.travel ? height * .385 : 4,
                  bottom: b.travel ? height * .385 : 4,
                  child: DecoratedBox(
                    decoration: b.travel
                        ? BoxDecoration(color: const Color(0xB8FFFFFF), borderRadius: BorderRadius.circular(5))
                        : BoxDecoration(
                            color: b.color ?? color ?? c.day(1),
                            borderRadius: BorderRadius.circular(5),
                            boxShadow: const [BoxShadow(color: Color(0xCCFFFFFF), spreadRadius: 1.5)],
                          ),
                  ),
                ),
              if (sunset != null)
                AnimatedPositioned(
                  key: const ValueKey('sunset'),
                  duration: move,
                  curve: Ds.ease,
                  left: at(sunset!) * w,
                  width: 2,
                  top: 0,
                  bottom: 0,
                  child: const ColoredBox(color: Colors.white),
                ),
            ]),
          );
        }),
        if (showTimes) _Times(from: from, to: to, sunset: sunset, at: at),
      ]),
    );
  }
}

/// The times under the bar. Sunset matters most, so the others step aside when there's no room.
class _Times extends StatelessWidget {
  const _Times({required this.from, required this.to, required this.sunset, required this.at});
  final int from, to;
  final int? sunset;
  final double Function(num) at;

  @override
  Widget build(BuildContext context) {
    final style = context.sub.copyWith(fontSize: 11.5, height: 1.5);
    final dusk = style.copyWith(color: context.ds.sunInk, fontWeight: FontWeight.w700);
    final scaler = MediaQuery.textScalerOf(context);
    final direction = Directionality.of(context);
    return LayoutBuilder(builder: (context, box) {
      final w = box.maxWidth;
      double wide(String t, TextStyle s) {
        final p = TextPainter(text: TextSpan(text: t, style: s), textDirection: direction, textScaler: scaler, maxLines: 1)..layout();
        final width = p.width;
        p.dispose();
        return width + 1;
      }

      final placed = <(double, double)>[];
      final out = <Widget>[];
      void put(String text, TextStyle s, double Function(double width) left) {
        final width = wide(text, s);
        if (width > w) return;
        final x = left(width).clamp(0.0, w - width);
        if (placed.any((p) => x < p.$2 + 6 && p.$1 < x + width + 6)) return;
        placed.add((x, x + width));
        out.add(Positioned(left: x, top: 0, child: Text(text, style: s, maxLines: 1, softWrap: false)));
      }

      if (sunset != null) put('sunset ${clock(sunset!, short: true)}', dusk, (tw) => at(sunset!) * w - tw / 2);
      put(clock(from), style, (_) => 0);
      put(to == 1440 ? 'midnight' : clock(to), style, (tw) => w - tw);
      put('noon', style, (tw) => at(720) * w - tw / 2);
      return SizedBox(height: scaler.scale(11.5) * 1.5 + 1, child: Stack(children: out));
    });
  }
}
