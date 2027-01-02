import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../plan/timeline.dart' show shortName;
import 'day_tray.dart';

/// A place in someone's hand.
class HeldPlace {
  const HeldPlace({required this.id, required this.name, this.photoName, this.group = PlaceGroup.other, this.legId});
  factory HeldPlace.of(Place p, {String? legId}) => HeldPlace(id: p.id, name: p.name, photoName: p.photoName, group: lookOfPlace(p).group, legId: legId);
  final String id, name;
  final String? photoName, legId;
  final PlaceGroup group;
}

/// "Day 2, Sun 24".
String dayMark(Day d) => 'Day ${d.number}, ${dayWords(d.date)}';

/// Hold [child] and the trip's days come up; drop the place on one. If it was on another day it
/// moves: the new day replaces the old one. Nothing to hold for someone who can only look.
class PlaceDrag extends StatefulWidget {
  const PlaceDrag({super.key, required this.trip, required this.place, required this.enabled, required this.child, this.onSaid, this.exceptRight = 0});
  final TripBundle trip;
  final HeldPlace place;
  final bool enabled;
  final Widget child;

  /// This much of its right side has a handle of its own, and isn't held by this.
  final double exceptRight;

  /// Says what happened somewhere else than at the bottom of the page (inside a sheet, say).
  final void Function(String text, {VoidCallback? undo})? onSaid;

  @override
  State<PlaceDrag> createState() => _PlaceDragState();
}

class _PlaceDragState extends State<PlaceDrag> {
  OverlayEntry? _tray;
  final _hand = ValueNotifier<Offset>(Offset.zero);
  final _trayKey = GlobalKey<DayTrayState>();
  Offset _from = Offset.zero;

  @override
  void dispose() {
    _close();
    _hand.dispose();
    super.dispose();
  }

  void _close() {
    _tray?.remove();
    _tray?.dispose();
    _tray = null;
  }

  bool _mayHold(Offset at) {
    final box = context.findRenderObject();
    return box is RenderBox && box.globalToLocal(at).dx < box.size.width - widget.exceptRight;
  }

  void _start(LongPressStartDetails d) {
    final box = ProviderScope.containerOf(context, listen: false);
    if (box.read(planBusyProvider).contains(widget.trip.id)) return;
    FocusManager.instance.primaryFocus?.unfocus();
    HapticFeedback.mediumImpact();
    _from = _hand.value = d.globalPosition;
    // The overlay isn't under this page's theme when a sheet is open, so it is carried along.
    final themes = InheritedTheme.capture(from: context, to: Navigator.of(context, rootNavigator: true).context);
    _tray = OverlayEntry(builder: (_) => themes.wrap(DayTray(key: _trayKey, trip: widget.trip, place: widget.place, hand: _hand)));
    Overlay.of(context, rootOverlay: true).insert(_tray!);
    setState(() {});
  }

  void _move(LongPressMoveUpdateDetails d) {
    // The days may come up right under the finger: it has to go somewhere first.
    if ((d.globalPosition - _from).distance < 20 && _hand.value == _from) return;
    _hand.value = d.globalPosition;
  }

  Future<void> _end() async {
    final drop = _trayKey.currentState?.drop;
    _close();
    if (mounted) setState(() {});
    if (drop == null) return;
    final root = Navigator.of(context, rootNavigator: true).context;
    void say(String text, {VoidCallback? undo}) {
      if (widget.onSaid != null && mounted) return widget.onSaid!(text, undo: undo);
      if (root.mounted) showToast(root, text, undo: undo);
    }

    await dropPlace(root, trip: widget.trip, place: widget.place, drop: drop, say: say);
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.enabled) return widget.child;
    return RawGestureDetector(
      excludeFromSemantics: true,
      behavior: HitTestBehavior.translucent,
      gestures: {
        _Hold: GestureRecognizerFactoryWithHandlers<_Hold>(
          () => _Hold(_mayHold),
          (r) => r
            ..onLongPressStart = _start
            ..onLongPressMoveUpdate = _move
            ..onLongPressEnd = ((_) => _end())
            ..onLongPressCancel = _close,
        ),
      },
      child: AnimatedOpacity(opacity: _tray == null ? 1 : .4, duration: motion(context, const Duration(milliseconds: 150)), child: widget.child),
    );
  }
}

class _Hold extends LongPressGestureRecognizer {
  _Hold(this.allowed) : super(duration: const Duration(milliseconds: 380));
  final bool Function(Offset) allowed;

  @override
  bool isPointerAllowed(PointerDownEvent event) => allowed(event.position) && super.isPointerAllowed(event);
}

/// Where a place was let go: on a day, or off the one it was on.
class TrayDrop {
  const TrayDrop.on(Day this.day, {this.index}) : off = false;
  const TrayDrop.off()
      : day = null,
        index = null,
        off = true;
  final Day? day;
  final int? index;
  final bool off;
}

/// Makes the change a drop asks for, and says how it went.
Future<void> dropPlace(BuildContext root, {required TripBundle trip, required HeldPlace place, required TrayDrop drop, required void Function(String text, {VoidCallback? undo}) say}) async {
  final plan = ProviderScope.containerOf(root, listen: false).read(planServiceProvider);
  final on = trip.onPlan[place.id];
  final name = shortName(place.name);
  final day = drop.day;
  if (day != null && !day.takesStops) return say(day.type == 'free' ? 'That day has no town yet. Pick another day' : 'That’s a travel day. Pick another day');
  if (day != null && on?.day.number == day.number) return say('$name is already on ${dayMark(day)}');
  if (on != null && on.stop.locked) return say('$name is pinned to ${dayMark(on.day)}. Unpin it first');
  void undo() => plan.undo(trip.id).then((_) => say('Back as it was'), onError: (Object e) => say('$e'));
  try {
    if (drop.off) {
      if (on == null) return;
      await plan.act(trip.id, {'action': 'removeStop', 'dayNumber': on.day.number, 'stopId': on.stop.id});
      return say('$name is off ${dayMark(on.day)}', undo: undo);
    }
    await plan.act(trip.id, {'action': 'movePlaceToDay', 'placeId': place.id, 'toDayNumber': day!.number, 'targetIndex': ?drop.index});
    final now = (await plan.current(trip.id)).onPlan[place.id];
    final at = now == null ? null : minutesOf(now.stop.arrival);
    say('$name ${on == null ? 'is on' : 'moved to'} ${dayMark(now?.day ?? day)}${at == null ? '' : ', ${clock(at)}'}', undo: undo);
  } catch (e) {
    say('$e');
  }
}
