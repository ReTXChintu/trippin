import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../../core/geo.dart';
import '../../core/theme.dart';
import '../../data/app_state.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../today/today_screen.dart' show hereProvider;
import 'location.dart';

/// Where to go: a stop on a day (with the road route into it), or any point (a stay, a hospital).
class NavTarget {
  NavTarget({required this.name, required this.point, this.address, this.route = const [], this.dayNumber, this.stopId});
  final String name;
  final LatLng point;
  final String? address;
  final List<LatLng> route;
  final int? dayNumber;
  final String? stopId;
}

/// Builds the target from the URL: `?day=&stop=` or `?lat=&lng=&name=`.
NavTarget? resolveTarget(TripBundle trip, Map<String, String> q) {
  final lat = double.tryParse(q['lat'] ?? ''), lng = double.tryParse(q['lng'] ?? '');
  if (lat != null && lng != null) return NavTarget(name: q['name'] ?? 'Destination', point: LatLng(lat, lng));
  final day = trip.days.where((d) => '${d.number}' == q['day']).firstOrNull;
  if (day == null) return null;
  final i = day.stops.indexWhere((s) => s.id == q['stop']);
  if (i < 0 || day.stops[i].point == null) return null;
  final stop = day.stops[i];
  // The road route into this stop: from the previous stop with a location (or the stay) to it.
  LatLng? from;
  for (var j = i - 1; j >= 0; j--) {
    if (day.stops[j].point != null) {
      from = day.stops[j].point;
      break;
    }
  }
  from ??= trip.stayFor(day)?.point;
  final route = routeBetween(trip.routes[day.number]?.points ?? const [], from, stop.point!);
  return NavTarget(
    name: stop.title,
    point: stop.point!,
    address: trip.places[stop.placeId]?.address,
    route: route,
    dayNumber: day.number,
    stopId: stop.id,
  );
}

/// Compass navigation that works with no internet: GPS + compass point you at the stop, the saved
/// route shows the road, and you're told when you've wandered off it.
class NavigateScreen extends ConsumerStatefulWidget {
  const NavigateScreen({super.key, required this.tripId, required this.query});
  final String tripId;
  final Map<String, String> query;
  @override
  ConsumerState<NavigateScreen> createState() => _NavigateScreenState();
}

class _NavigateScreenState extends ConsumerState<NavigateScreen> {
  static const offRouteM = 150.0;
  static const arrivedM = 40.0;
  final _map = MapController();
  // Start with you, the stop and the road in view; follow you once you ask (or get close).
  bool _follow = false;
  bool _fitted = false;
  // The arrow's rotation, kept continuous so 359° → 1° is a small nudge, not a full spin.
  double _turns = 0;

  double _arrowTurns(double relativeDeg) {
    final target = relativeDeg / 360;
    final delta = ((target - _turns) % 1 + 1.5) % 1 - 0.5;
    return _turns += delta;
  }
  bool _tilesReady = false;

  @override
  void initState() {
    super.initState();
    WakelockPlus.enable().catchError((_) {});
    ref.read(tilesProvider).init().whenComplete(() {
      if (mounted) setState(() => _tilesReady = true);
    });
  }

  /// On the day itself, Today takes over: how long to stay, then the stamp. Any other day just
  /// ticks the stop off.
  Future<void> _arrive(TripBundle trip, NavTarget target) async {
    if (trip.dayOn(todayYmd())?.number == target.dayNumber) {
      ref.read(hereProvider.notifier).update((m) => {...m, trip.id: target.stopId!});
      return context.go('/trip/${trip.id}/today');
    }
    try {
      await ref.read(tripServiceProvider).setStatus(trip.id, target.dayNumber!, target.stopId!, 'done');
      if (mounted) Navigator.pop(context);
    } catch (e) {
      if (mounted) showToast(context, '$e');
    }
  }

  @override
  void dispose() {
    WakelockPlus.disable().catchError((_) {});
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final trip = ref.watch(bundleProvider(widget.tripId)).valueOrNull;
    final target = trip == null ? null : resolveTarget(trip, widget.query);
    final loc = ref.watch(locationProvider);
    final heading = ref.watch(headingProvider).valueOrNull;

    if (trip == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    if (target == null) {
      return Scaffold(appBar: AppBar(), body: const EmptyState(mark: TIcons.pin, title: 'No spot on the map', text: 'This stop has no address yet. Open it on the trip page and pick the place.'));
    }

    final fix = loc.valueOrNull;
    final distance = fix == null ? null : distanceM(fix.point, target.point);
    final bearing = fix == null ? null : bearingDeg(fix.point, target.point);
    // Facing: the compass; when it's missing, the direction you're moving.
    final facing = heading ?? ((fix?.speed ?? 0) > 1 ? fix!.heading : null);
    final onRoute = fix != null && target.route.length >= 2 ? nearestOnLine(fix.point, target.route) : null;
    final offRoute = onRoute != null && onRoute.distanceM > offRouteM && (distance ?? 0) > 300;
    final roadLeft = onRoute != null && !offRoute ? remainingAlong(target.route, onRoute) + onRoute.distanceM : null;
    final arrived = distance != null && distance <= arrivedM + (fix?.accuracy ?? 0) / 2;
    final walkMin = distance == null ? null : ((roadLeft ?? distance * 1.3) / 75).ceil(); // ~4.5 km/h

    if (fix != null && _tilesReady) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        try {
          if (!_fitted) {
            _fitted = true;
            _map.fitCamera(CameraFit.bounds(
              bounds: LatLngBounds.fromPoints([fix.point, target.point, ...target.route]),
              padding: const EdgeInsets.all(40),
              maxZoom: 17,
            ));
          } else if (_follow) {
            _map.move(fix.point, _map.camera.zoom);
          }
        } catch (_) {}
      });
    }

    return Scaffold(
      appBar: AppBar(title: Text(target.name, overflow: TextOverflow.ellipsis)),
      body: Column(children: [
        // ---- the compass ----
        Container(
          width: double.infinity,
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
          child: Column(children: [
            if (loc.hasError)
              _LocationProblem(error: loc.error)
            else if (fix == null)
              const Padding(padding: EdgeInsets.all(32), child: Column(children: [CircularProgressIndicator(), SizedBox(height: 12), Text('Finding you. This works without internet.')]))
            else ...[
              SizedBox(
                height: 170,
                child: Stack(alignment: Alignment.center, children: [
                  Container(
                    width: 170,
                    height: 170,
                    decoration: BoxDecoration(shape: BoxShape.circle, color: arrived ? context.ds.goodSoft : context.ds.soft),
                  ),
                  if (arrived)
                    TIcon(TIcons.pin, size: 84, color: context.ds.good)
                  else if (facing != null && bearing != null)
                    AnimatedRotation(
                      turns: _arrowTurns((bearing - facing) % 360),
                      duration: const Duration(milliseconds: 250),
                      child: Icon(Icons.navigation_rounded, size: 110, color: offRoute ? context.ds.warnFill : context.ds.fill),
                    )
                  else
                    Column(mainAxisSize: MainAxisSize.min, children: [
                      Text(bearing == null ? '' : compassPoint(bearing),
                          style: context.head(44).copyWith(color: context.ds.link)),
                      Text('Head this way', style: context.sub),
                    ]),
                ]),
              ),
              const SizedBox(height: 12),
              Text(
                arrived ? 'You’re here' : formatDistance(roadLeft ?? distance!),
                style: context.head(34).copyWith(fontFeatures: Ds.tabular),
              ),
              Text(
                arrived
                    ? target.name
                    : [
                        roadLeft != null ? 'by road' : 'in a straight line, ${compassPoint(bearing!)}',
                        if (walkMin != null) 'about ${formatMinutes(walkMin)} on foot',
                        if (fix.accuracy > 50) 'give or take ${fix.accuracy.round()} m',
                      ].join(', '),
                style: context.sub.copyWith(fontSize: 14.5, fontFeatures: Ds.tabular),
                textAlign: TextAlign.center,
              ),
              if (facing == null && !arrived)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text('No compass on this phone. Start walking and the arrow follows you.',
                      style: context.sub, textAlign: TextAlign.center),
                ),
            ],
            if (offRoute) ...[
              const SizedBox(height: 12),
              Notice(
                text: 'You’re ${formatDistance(onRoute.distanceM)} off the planned road. The arrow points straight at the stop. If the way is blocked, head back to the drawn road.',
                icon: Icons.alt_route,
                tone: 'warn',
              ),
            ],
          ]),
        ),
        // ---- the map ----
        Expanded(
          child: _tilesReady
              ? Stack(children: [
                  FlutterMap(
                    mapController: _map,
                    options: MapOptions(
                      initialCenter: fix?.point ?? target.point,
                      initialZoom: 16,
                      maxZoom: 18,
                      onPositionChanged: (_, gesture) {
                        if (gesture && _follow) setState(() => _follow = false);
                      },
                    ),
                    children: [
                      LookTiles(child: ref.read(tilesProvider).layer()),
                      PolylineLayer(polylines: [
                        if (target.route.length >= 2) Polyline(points: target.route, color: context.isDark ? TrippinColors.routeNight : TrippinColors.route, strokeWidth: 6),
                        if (fix != null)
                          Polyline(
                            points: [fix.point, target.point],
                            color: context.ds.ac.withValues(alpha: 0.7),
                            strokeWidth: 2.5,
                            pattern: StrokePattern.dashed(segments: const [8, 8]),
                          ),
                      ]),
                      MarkerLayer(markers: [
                        // The stop: an ink pin (red is kept for problems).
                        Marker(point: target.point, width: 40, height: 40, alignment: Alignment.topCenter, child: Icon(Icons.location_on, size: 40, color: target.dayNumber == null ? context.ds.ink : context.ds.day(target.dayNumber!))),
                        if (fix != null)
                          Marker(
                            point: fix.point,
                            width: 30,
                            height: 30,
                            child: Transform.rotate(
                              angle: (facing ?? 0) * math.pi / 180,
                              child: Container(
                                decoration: BoxDecoration(
                                  color: context.ds.ac,
                                  shape: BoxShape.circle,
                                  border: Border.all(color: Colors.white, width: 3),
                                  boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 6)],
                                ),
                                child: facing != null ? Icon(Icons.arrow_drop_up, color: context.ds.acTx, size: 20) : null,
                              ),
                            ),
                          ),
                      ]),
                    ],
                  ),
                  if (!_follow && fix != null)
                    Positioned(
                      right: 12,
                      top: 12,
                      child: MapControl(
                        tooltip: 'Follow me',
                        icon: Icons.my_location,
                        onPressed: () {
                          setState(() => _follow = true);
                          _map.move(fix.point, _map.camera.zoom < 15 ? 16 : _map.camera.zoom);
                        },
                      ),
                    ),
                ])
              : const Center(child: CircularProgressIndicator()),
        ),
        // ---- actions ----
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
            child: Row(children: [
              Expanded(
                child: arrived && target.stopId != null && target.dayNumber != null
                    ? TButton('We’re here', icon: TIcons.check, wide: true, onTap: () => _arrive(trip, target))
                    : TButton('Open Google Maps', icon: TIcons.route, wide: true, onTap: () => openDirections(context, target.point, label: target.name)),
              ),
              const SizedBox(width: 8),
              TIconButton(TIcons.cab, label: 'Show it to a driver', bg: context.ds.soft, fg: context.ds.link, size: 52, onTap: () => context.push('/driver', extra: (name: target.name, address: target.address ?? ''))),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _LocationProblem extends StatelessWidget {
  const _LocationProblem({required this.error});
  final Object? error;
  @override
  Widget build(BuildContext context) {
    final e = error;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 24),
      child: Column(children: [
        IconDisc(TIcons.pin, size: 48, bg: context.ds.warnSoft, fg: context.ds.warn),
        const SizedBox(height: 10),
        Text(e is LocationError ? e.message : 'Couldn’t get your location.', textAlign: TextAlign.center),
        if (e is LocationError) ...[
          const SizedBox(height: 10),
          TButton('Open settings', onTap: () => openLocationSettings(e.issue)),
        ],
      ]),
    );
  }
}

/// Big, plain text to show a taxi or auto driver where you're going.
class DriverCard extends StatefulWidget {
  const DriverCard({super.key, required this.name, required this.address});
  final String name, address;
  @override
  State<DriverCard> createState() => _DriverCardState();
}

class _DriverCardState extends State<DriverCard> {
  @override
  void initState() {
    super.initState();
    WakelockPlus.enable().catchError((_) {});
  }

  @override
  void dispose() {
    WakelockPlus.disable().catchError((_) {});
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        // One bright card in every look: it's held up to someone in the sun.
        backgroundColor: _paper,
        appBar: AppBar(backgroundColor: _paper, foregroundColor: _type, title: Text('Show this to your driver', style: context.head(18).copyWith(color: _type))),
        body: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 32),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text('Please take us to', style: context.strong.copyWith(color: _type, fontSize: 20)),
              const SizedBox(height: 10),
              Text(widget.name, style: context.head(46).copyWith(color: _type, height: 1.1)),
              if (widget.address.isNotEmpty) ...[
                const SizedBox(height: 20),
                Text(widget.address, style: context.strong.copyWith(color: _type, fontSize: 23, height: 1.35)),
              ],
            ]),
          ),
        ),
      );

  static const _paper = Color(0xFFFFD43B), _type = Color(0xFF08302C);
}
