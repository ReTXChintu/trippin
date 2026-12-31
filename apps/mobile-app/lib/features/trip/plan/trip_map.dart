import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../shared/widgets.dart';
import 'map_layers.dart';
import 'timeline.dart';

/// How far the pins and lines stay from the edges, for one day and for the whole trip (whose left
/// side holds the days' labels).
const _dayRoom = EdgeInsets.fromLTRB(40, 36, 40, 34);
const mapSheetLap = 24.0;

/// The days whose way is known, as shapes that are worked out once.
class TripWays {
  TripWays(this.trip) {
    for (final d in trip.days) {
      final road = trip.routes[d.number]?.points ?? const <LatLng>[];
      _shapes[d.number] = road.length >= 2 ? WayShape(road, guessed: false) : WayShape(_stops(trip, d), guessed: true);
    }
  }
  final TripBundle trip;
  final _shapes = <int, WayShape>{};
  WayShape? operator [](int day) => _shapes[day];

  /// Bed, every stop, bed.
  static List<LatLng> _stops(TripBundle trip, Day d) {
    final from = trip.dayNumber(d.number - 1);
    return [
      ?(from == null ? trip.stayFor(d)?.point : trip.stayFor(from)?.point),
      for (final s in d.stops) ?s.point,
    ];
  }
}

/// The pins of a day, numbered as in its list.
List<MapPin> pinsOf(DayTimeline day) => [
      for (final b in day.blocks)
        if (b.number != null && b.stop.point != null)
          MapPin(id: b.stop.id, number: b.number!, name: b.stop.title, point: b.stop.point!, done: b.stop.done || b.stop.skipped),
    ];

/// Where a day starts and ends its night, once each.
List<({LatLng point, String name})> bedsOf(TripBundle trip, Day day) {
  final before = trip.dayNumber(day.number - 1);
  final out = <({LatLng point, String name})>[];
  for (final s in [if (before != null) trip.stayFor(before), trip.stayFor(day)]) {
    if (s?.point != null && !out.any((b) => b.point == s!.point)) out.add((point: s!.point!, name: s.name));
  }
  return out;
}

/// What the camera shows for a day: its stops, tonight's bed and the roads between, but not a bed
/// far away that the day only starts from.
List<LatLng> viewOf(TripBundle trip, Day day) {
  final pins = [for (final s in day.stops) if (s.kind != StopKind.transfer && s.kind != StopKind.ret) ?s.point];
  final bed = trip.stayFor(day)?.point;
  final before = trip.dayNumber(day.number - 1);
  final moved = before != null && before.legId != day.legId;
  final all = [...pins, ?bed, if (!moved && pins.isNotEmpty) ...?trip.routes[day.number]?.points];
  return all.isEmpty ? [for (final s in day.stops) ?s.point] : all;
}

/// The trip page's map. [day] null shows the whole trip with a label for each day; otherwise one
/// day with its numbered stops. The camera flies from one to the next and the way draws itself.
///
/// It doesn't move under a finger (the page scrolls); a tap opens the big one.
class TripMap extends ConsumerStatefulWidget {
  const TripMap({super.key, required this.trip, required this.day, required this.timeline, required this.height, required this.active, required this.onDay, required this.onStop, required this.onStay, required this.onOpen, this.lap = 0});
  final TripBundle trip;
  final Day? day;
  final DayTimeline? timeline;
  final double height;

  /// How much of a day's map is under a card at the bottom.
  final double lap;

  /// The id of the stop being read about; its pin stands out.
  final ValueNotifier<String?> active;
  final ValueChanged<int> onDay;
  final ValueChanged<String> onStop;
  final VoidCallback onStay, onOpen;

  @override
  ConsumerState<TripMap> createState() => _TripMapState();
}

class _TripMapState extends ConsumerState<TripMap> with TickerProviderStateMixin {
  final _map = MapController();
  late final _fly = AnimationController(vsync: this, duration: const Duration(milliseconds: 950));
  late final _draw = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500));
  late final _cab = AnimationController(vsync: this);
  late TripWays _ways = TripWays(widget.trip);
  var _tiles = false, _placed = false;

  @override
  void initState() {
    super.initState();
    ref.read(tilesProvider).init().catchError((_) {}).then((_) {
      if (mounted) setState(() => _tiles = true);
    });
  }

  @override
  void didUpdateWidget(TripMap old) {
    super.didUpdateWidget(old);
    final day = widget.day?.number;
    final reshaped = !identical(old.trip, widget.trip);
    if (reshaped) _ways = TripWays(widget.trip);
    if (old.day?.number != day || old.height != widget.height) {
      _arrive(fly: true);
    } else if (reshaped) {
      final a = old.day == null ? null : viewOf(old.trip, old.day!), b = widget.day == null ? null : viewOf(widget.trip, widget.day!);
      if ('$a' != '$b') _arrive(fly: true, redraw: false);
    }
  }

  @override
  void dispose() {
    _fly.dispose();
    _draw.dispose();
    _cab.dispose();
    _map.dispose();
    super.dispose();
  }

  bool get _labelled => widget.day == null && widget.trip.days.length <= 7;

  CameraFit? get _fit {
    final trip = widget.trip;
    final day = widget.day;
    final points = day != null ? viewOf(trip, day) : [for (final d in trip.days) ...viewOf(trip, d), for (final l in trip.legs) for (final s in l.stays) ?s.point];
    if (points.isEmpty) return null;
    return CameraFit.coordinates(
      coordinates: points,
      maxZoom: 15,
      padding: day != null ? _dayRoom + EdgeInsets.only(bottom: widget.lap) : EdgeInsets.fromLTRB(_labelled ? 150 : 40, 34, 34, 34 + mapSheetLap),
    );
  }

  /// Goes to what should be in view, once this frame's size is known.
  void _arrive({required bool fly, bool redraw = true}) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_placed) return;
      // Under another page from the start, so never laid out: it opens on the right place by itself.
      if (_map.camera.nonRotatedSize == MapCamera.kImpossibleSize) {
        _draw.value = 1;
        return;
      }
      final still = reduceMotion(context);
      final from = _map.camera;
      final to = _fit?.fit(from);
      if (to != null) {
        if (!fly || still) {
          _map.move(to.center, to.zoom);
        } else {
          final zoom = Tween(begin: from.zoom, end: to.zoom);
          // Straight across the map as drawn, so nearby days slide instead of swinging round.
          final a = from.projectAtZoom(from.center, 10), b = from.projectAtZoom(to.center, 10);
          final ease = CurvedAnimation(parent: _fly, curve: const Cubic(.45, .05, .2, 1));
          void step() => _map.move(from.unprojectAtZoom(Offset.lerp(a, b, ease.value)!, 10), zoom.transform(ease.value));
          _fly.stop();
          _fly.reset();
          _fly.addListener(step);
          _fly.forward().whenCompleteOrCancel(() {
            _fly.removeListener(step);
            ease.dispose();
          });
        }
      }
      if (redraw) _play(still);
    });
  }

  void _play(bool still) {
    _cab.reset();
    if (still) {
      _draw.value = 1;
      return;
    }
    _draw.forward(from: 0).whenComplete(() {
      if (!mounted || widget.day == null) return;
      // A cab drives the day twice, then rests: enough to show which way round it goes.
      final stops = widget.timeline?.stops ?? 4;
      _cab
        ..duration = Duration(milliseconds: math.max(9000, stops * 1800) * 2)
        ..forward(from: 0);
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final trip = widget.trip, day = widget.day;
    final fit = _fit;
    return SizedBox(
      height: widget.height,
      child: Semantics(
        label: day == null ? 'Map of the whole trip' : 'Map of day ${day.number}',
        container: true,
        explicitChildNodes: true,
        child: FlutterMap(
          mapController: _map,
          options: MapOptions(
            initialCameraFit: fit,
            initialCenter: const LatLng(20.59, 78.96),
            initialZoom: 4,
            maxZoom: 18,
            backgroundColor: c.land,
            interactionOptions: const InteractionOptions(flags: InteractiveFlag.none),
            onTap: (_, _) => widget.onOpen(),
            onMapReady: () {
              _placed = true;
              _arrive(fly: false);
            },
          ),
          children: [
            if (_tiles) LookTiles(child: ref.read(tilesProvider).layer()),
            AnimatedBuilder(
              animation: Listenable.merge([_draw, _cab]),
              builder: (_, _) => WayLayer(
                drawn: Curves.easeInOutCubic.transform(_draw.value),
                cab: day != null && _cab.isAnimating ? (_cab.value * 2) % 1 : null,
                lines: [
                  if (day != null)
                    if (_ways[day.number] case final w?) WayLine(w, c.day(day.number)),
                  if (day == null)
                    for (final d in trip.days)
                      if (_ways[d.number] case final w?) WayLine(w, c.day(d.number), width: 3),
                ],
              ),
            ),
            if (day != null) ...[
              PinLayer(
                key: ValueKey(day.number),
                pins: pinsOf(widget.timeline!),
                beds: bedsOf(trip, day),
                color: c.day(day.number),
                active: widget.active,
                onTap: (p) => widget.onStop(p.id),
              ),
              Positioned(left: 10, bottom: widget.lap + 4, child: const MapCredit()),
            ] else ...[
              if (_labelled) _DayLabels(trip: trip, onDay: widget.onDay) else _DayDots(trip: trip, onDay: widget.onDay),
              _Beds(trip: trip, onTap: widget.onStay),
              const Positioned(left: 10, bottom: mapSheetLap + 8, child: MapCredit()),
              // The page's own surface comes up over the map with round shoulders.
              Positioned(
                left: 0,
                right: 0,
                bottom: -1,
                child: Container(height: mapSheetLap + 1, decoration: BoxDecoration(color: c.bg, borderRadius: const BorderRadius.vertical(top: Radius.circular(Ds.rSheet)))),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// The stop nearest to all the others: the middle of the day, on a real place.
LatLng? heartOf(Day day) {
  final p = [for (final s in day.visits) ?s.point];
  if (p.isEmpty) return day.stops.map((s) => s.point).whereType<LatLng>().firstOrNull;
  double far(LatLng a) => p.fold(0, (sum, b) => sum + (a.latitude - b.latitude).abs() + (a.longitude - b.longitude).abs());
  return p.reduce((a, b) => far(a) <= far(b) ? a : b);
}

/// Tops for a column of labels [high] tall, each as near as it can be to where it [wants] to be, in
/// order, none overlapping and all between [top] and [bottom].
List<double> stackLabels(List<double> wants, {required double high, required double top, required double bottom, double gap = 5}) {
  final n = wants.length;
  final step = math.min(high + gap, n < 2 ? high + gap : (bottom - top - high) / (n - 1));
  final y = [...wants];
  for (var i = 0; i < n; i++) {
    y[i] = math.max(y[i], i == 0 ? top : y[i - 1] + step);
  }
  for (var i = n - 1; i >= 0; i--) {
    y[i] = math.min(y[i], i == n - 1 ? bottom - high : y[i + 1] - step);
  }
  return y;
}

/// Each day's label down the side, north at the top, with a dotted line to where it happens.
class _DayLabels extends StatelessWidget {
  const _DayLabels({required this.trip, required this.onDay});
  final TripBundle trip;
  final ValueChanged<int> onDay;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final camera = MapCamera.of(context);
    final size = camera.nonRotatedSize;
    final scaler = MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.3);
    final high = math.max(44.0, 14 + scaler.scale(12.5) * 1.2 + scaler.scale(11.5) * 1.2);
    final spots = [
      for (final d in trip.days)
        if (heartOf(d) case final p?) (day: d, at: camera.latLngToScreenOffset(p)),
    ]..sort((a, b) => a.at.dy.compareTo(b.at.dy));
    final tops = stackLabels([for (final s in spots) s.at.dy - high / 2], high: high, top: 12, bottom: size.height - mapSheetLap - 30);
    return Stack(children: [
      IgnorePointer(
        child: CustomPaint(
          size: Size.infinite,
          painter: _Leaders([for (final (i, s) in spots.indexed) (from: Offset(70, tops[i] + high / 2), to: s.at, color: c.day(s.day.number))]),
        ),
      ),
      for (final (i, s) in spots.indexed)
        Positioned(
          key: ValueKey(s.day.number),
          left: 10,
          top: tops[i],
          child: Entrance(
            index: i,
            child: MediaQuery(
              data: MediaQuery.of(context).copyWith(textScaler: scaler),
              child: Pressable(
                onTap: () => onDay(s.day.number),
                label: 'Day ${s.day.number}, ${shortDate(s.day.date)}, ${dayWhere(trip, s.day)}',
                radius: 15,
                child: Container(
                  height: high,
                  constraints: BoxConstraints(maxWidth: math.min(168, size.width * .42)),
                  padding: const EdgeInsets.fromLTRB(6, 0, 12, 0),
                  decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(15), boxShadow: const [BoxShadow(color: Color(0x2908302C), offset: Offset(0, 3), blurRadius: 10)]),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    DayDisc(s.day.number),
                    const SizedBox(width: 8),
                    Flexible(
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(_when(s.day.date), maxLines: 1, style: TextStyle(fontFamily: Ds.sans, fontSize: 12.5, height: 1.2, fontWeight: FontWeight.w700, color: c.ink)),
                        Text(dayWhere(trip, s.day), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.sub.copyWith(fontSize: 11.5, height: 1.2)),
                      ]),
                    ),
                  ]),
                ),
              ),
            ),
          ),
        ),
    ]);
  }

  static String _when(String date) => shortDate(date).split(' ').take(2).join(' ');
}

/// A day's number on its colour.
class DayDisc extends StatelessWidget {
  const DayDisc(this.day, {super.key, this.size = 28});
  final int day;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: context.ds.day(day)),
        child: Text('$day', textScaler: TextScaler.noScaling, style: TextStyle(fontFamily: Ds.sans, fontWeight: FontWeight.w800, fontSize: size * .46, height: 1, color: context.ds.onDay)),
      );
}

class _Leaders extends CustomPainter {
  const _Leaders(this.lines);
  final List<({Offset from, Offset to, Color color})> lines;

  @override
  void paint(Canvas canvas, Size size) {
    for (final l in lines) {
      final way = l.to - l.from;
      final paint = Paint()..color = l.color;
      for (var d = 0.0; d < way.distance - 3; d += 6) {
        canvas.drawCircle(l.from + way * (d / way.distance), 1.1, paint);
      }
      canvas.drawCircle(l.to, 3.5, paint);
    }
  }

  @override
  bool shouldRepaint(_Leaders old) => true;
}

/// A long trip has too many days for labels: a numbered dot where each happens.
class _DayDots extends StatelessWidget {
  const _DayDots({required this.trip, required this.onDay});
  final TripBundle trip;
  final ValueChanged<int> onDay;

  @override
  Widget build(BuildContext context) {
    final camera = MapCamera.of(context);
    final spots = [for (final d in trip.days) if (heartOf(d) case final p?) (day: d, at: camera.latLngToScreenOffset(p))];
    final at = spreadOut([for (final s in spots) s.at], 27);
    return Stack(children: [
      for (final (i, s) in spots.indexed)
        Positioned(
          left: at[i].dx - 22,
          top: at[i].dy - 22,
          child: Semantics(
            button: true,
            label: 'Day ${s.day.number}, ${shortDate(s.day.date)}, ${dayWhere(trip, s.day)}',
            excludeSemantics: true,
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => onDay(s.day.number),
              child: SizedBox.square(
                dimension: Ds.touch,
                child: Center(
                  child: MapDisc(
                    size: 26,
                    color: context.ds.day(s.day.number),
                    child: Text('${s.day.number}', textScaler: TextScaler.noScaling, style: TextStyle(fontFamily: Ds.sans, fontWeight: FontWeight.w800, fontSize: 12, height: 1, color: context.ds.onDay)),
                  ),
                ),
              ),
            ),
          ),
        ),
    ]);
  }
}

class _Beds extends StatelessWidget {
  const _Beds({required this.trip, required this.onTap});
  final TripBundle trip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final camera = MapCamera.of(context);
    final stays = [for (final l in trip.legs) for (final s in l.stays) if (s.point != null) s];
    return Stack(children: [
      for (final s in stays)
        if (camera.latLngToScreenOffset(s.point!) case final o)
          Positioned(
            // Beside the stay, so it doesn't hide where the day's line begins.
            left: math.min(o.dx + 12, camera.nonRotatedSize.width - 24) - 22,
            top: o.dy - 22,
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: onTap,
              child: SizedBox.square(dimension: Ds.touch, child: Center(child: BedMark(name: s.name, size: 28))),
            ),
          ),
    ]);
  }
}
