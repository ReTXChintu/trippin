import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';

import '../../core/theme.dart';
import '../../data/app_state.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../navigate/location.dart';
import '../trip/plan/day_plan.dart';
import '../trip/plan/map_layers.dart';
import '../trip/plan/timeline.dart';
import '../trip/plan/trip_map.dart';
import '../trip/sheets/stop_sheet.dart';

/// The big map: pinch and drag it, step through the days, see where you are.
class DayMapScreen extends ConsumerStatefulWidget {
  const DayMapScreen({super.key, required this.tripId, this.dayNumber});
  final String tripId;

  /// Null for the whole trip.
  final int? dayNumber;

  @override
  ConsumerState<DayMapScreen> createState() => _DayMapScreenState();
}

class _DayMapScreenState extends ConsumerState<DayMapScreen> with SingleTickerProviderStateMixin {
  final _map = MapController();
  late final _draw = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500));
  late var _day = widget.dayNumber;
  var _tiles = false;
  TripWays? _ways;

  @override
  void initState() {
    super.initState();
    ref.read(tilesProvider).init().catchError((_) {}).then((_) {
      if (mounted) setState(() => _tiles = true);
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => _play());
  }

  @override
  void dispose() {
    _draw.dispose();
    _map.dispose();
    super.dispose();
  }

  void _play() {
    if (!mounted) return;
    reduceMotion(context) ? _draw.value = 1 : _draw.forward(from: 0);
  }

  static const _room = EdgeInsets.fromLTRB(36, 136, 76, 170);

  CameraFit? _fit(TripBundle trip) {
    final day = _day == null ? null : trip.dayNumber(_day!);
    final points = day != null ? viewOf(trip, day) : trip.allPoints;
    return points.isEmpty ? null : CameraFit.coordinates(coordinates: points, padding: _room, maxZoom: 16);
  }

  void _show(TripBundle trip) {
    if (_fit(trip) case final f?) _map.fitCamera(f);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final trip = ref.watch(bundleProvider(widget.tripId)).valueOrNull;
    final here = ref.watch(locationProvider).valueOrNull;
    if (trip == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    if (!identical(_ways?.trip, trip)) _ways = TripWays(trip);
    final day = _day == null ? null : trip.dayNumber(_day!);
    final line = day == null ? null : timelineOf(day, review: trip.review.days[day.number], sunset: trip.weather[day.date]?.sunset);
    final route = day == null ? null : trip.routes[day.number];
    final fit = _fit(trip);

    return Scaffold(
      body: Stack(children: [
        FlutterMap(
          mapController: _map,
          options: MapOptions(
            initialCameraFit: fit,
            initialCenter: const LatLng(20.59, 78.96),
            initialZoom: 4,
            maxZoom: 18,
            backgroundColor: c.land,
            interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
          ),
          children: [
            if (_tiles) LookTiles(child: ref.read(tilesProvider).layer()),
            AnimatedBuilder(
              animation: _draw,
              builder: (_, _) => WayLayer(
                drawn: Curves.easeInOutCubic.transform(_draw.value),
                lines: [
                  for (final d in trip.days)
                    if (day == null || d.number == day.number)
                      if (_ways![d.number] case final w?) WayLine(w, c.day(d.number), width: day == null ? 3.5 : 5),
                ],
              ),
            ),
            for (final d in day == null ? trip.days : [day])
              PinLayer(
                key: ValueKey((day == null, d.number)),
                keepInside: false,
                pins: pinsOf(day == null ? timelineOf(d) : line!),
                beds: bedsOf(trip, d),
                color: c.day(d.number),
                onTap: (p) {
                  final stop = d.stops.where((s) => s.id == p.id).firstOrNull;
                  if (stop != null) openStop(context, trip: trip, day: d, stop: stop);
                },
              ),
            if (here != null)
              MarkerLayer(markers: [
                Marker(
                  point: here.point,
                  width: 26,
                  height: 26,
                  child: Semantics(
                    label: 'You are here',
                    child: Container(decoration: BoxDecoration(color: c.link, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 3), boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 6)])),
                  ),
                ),
              ]),
            Positioned(left: 10, bottom: (day == null ? 10 : 118) + MediaQuery.paddingOf(context).bottom, child: const MapCredit()),
          ],
        ),
        // The days, over the top of the map.
        Positioned(
          left: 0,
          right: 0,
          top: 0,
          child: DecoratedBox(
            decoration: BoxDecoration(color: c.bg.withValues(alpha: .94), borderRadius: const BorderRadius.vertical(bottom: Radius.circular(22)), boxShadow: const [BoxShadow(color: Color(0x1F08302C), blurRadius: 14, offset: Offset(0, 4))]),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(4, 4, 0, 8),
                child: Row(children: [
                  TIconButton(TIcons.back, label: 'Back', onTap: () => context.canPop() ? context.pop() : context.go('/trip/${trip.id}')),
                  Expanded(
                    child: DayStrip(
                      padding: const EdgeInsets.only(left: 4, right: 12),
                      days: [for (final d in trip.days) DayTab.date(d.number, d.date)],
                      selected: day?.number,
                      onChanged: (n) {
                        setState(() => _day = n);
                        _play();
                        _show(trip);
                      },
                    ),
                  ),
                ]),
              ),
            ),
          ),
        ),
        Positioned(
          left: 16,
          right: 16,
          bottom: 14 + MediaQuery.paddingOf(context).bottom,
          child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            MapControl(tooltip: day == null ? 'Show the whole trip' : 'Show the whole day', icon: Icons.zoom_out_map, onPressed: fit == null ? null : () => _show(trip)),
            const SizedBox(height: 8),
            MapControl(
              tooltip: 'Where am I',
              icon: Icons.my_location,
              onPressed: () {
                if (here != null) {
                  _map.move(here.point, 16);
                } else {
                  final err = ref.read(locationProvider).error;
                  showToast(context, err is LocationError ? err.message : 'Finding you…');
                }
              },
            ),
            if (day != null) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(c.rad), boxShadow: c.shade),
                child: TCard(
                  onTap: () => context.canPop() ? context.pop() : context.go('/trip/${trip.id}?day=${day.number}'),
                  child: Row(children: [
                    DayDisc(day.number, size: 40),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(dayTitle(trip, day), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.head(16.5)),
                        Text([dayTotals(line!, home: false), if (route != null && route.km > 0) '${route.km.round()} km'].join(', '), maxLines: 2, style: context.sub),
                      ]),
                    ),
                  ]),
                ),
              ),
            ],
          ]),
        ),
      ]),
    );
  }
}
