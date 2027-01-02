import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../../../data/assistant.dart' show AskAbout;
import '../../ask/ask_sheet.dart';
import '../kit/place_kit.dart';
import '../plan/plan_hands.dart';
import '../plan/timeline.dart';
import 'move_sheet.dart';
import 'opening.dart';
import 'place_parts.dart';
import 'sheet_kit.dart';
import 'swap_sheet.dart';
import 'talk.dart';
import 'time_sheet.dart';

/// Opens a stop. A meal with no place yet goes straight to picking one.
Future<void> openStop(BuildContext page, {required TripBundle trip, required Day day, required Stop stop}) {
  final box = ProviderScope.containerOf(page, listen: false);
  final edits = trip.roleOf(box.read(sessionProvider).user?['id'] as String?) != 'viewer';
  if (stop.isMealSlot && edits) return showSwapSheet(page, trip: trip, day: day, stop: stop);
  return showTSheet(page, builder: (_) => _StopSheet(page: page, tripId: trip.id, stopId: stop.id, edits: edits));
}

class _StopSheet extends ConsumerStatefulWidget {
  const _StopSheet({required this.page, required this.tripId, required this.stopId, required this.edits});
  final BuildContext page;
  final String tripId, stopId;
  final bool edits;

  @override
  ConsumerState<_StopSheet> createState() => _StopSheetState();
}

class _StopSheetState extends ConsumerState<_StopSheet> {
  late final _hands = PlanHands(widget.page, widget.tripId);
  final _note = TextEditingController();
  final _noteFocus = FocusNode();
  String? _noteWas;

  /// How long to stay, while you're still tapping + and -.
  int? _minutes;
  Timer? _settle;

  @override
  void initState() {
    super.initState();
    _noteFocus.addListener(() {
      if (!_noteFocus.hasFocus) _saveNote();
    });
  }

  @override
  void dispose() {
    // Closing the sheet keeps what was typed and tapped.
    _saveNote();
    if (_settle?.isActive ?? false) {
      _settle!.cancel();
      Future.microtask(_saveMinutes);
    }
    _note.dispose();
    _noteFocus.dispose();
    super.dispose();
  }

  int _day = 1;

  void _saveNote() {
    final text = _note.text.trim();
    if (_noteWas == null || text == _noteWas) return;
    _noteWas = text;
    final body = {'action': 'updateStop', 'dayNumber': _day, 'stopId': widget.stopId, 'notes': text};
    // Not at once: this also runs while the sheet is being taken down.
    Future.microtask(() => _hands.act(body, quiet: true));
  }

  void _stay(int now, int by) {
    setState(() => _minutes = ((_minutes ?? now) + by).clamp(15, 720));
    _settle?.cancel();
    _settle = Timer(const Duration(milliseconds: 650), _saveMinutes);
  }

  Future<void> _saveMinutes() async {
    final m = _minutes;
    if (m == null) return;
    await _hands.act({'action': 'updateStop', 'dayNumber': _day, 'stopId': widget.stopId, 'durationMinutes': m}, quiet: true);
    if (mounted && _minutes == m) setState(() => _minutes = null);
  }

  void _then(void Function() next) {
    Navigator.pop(context);
    next();
  }

  Future<void> _status(Stop stop, String? status) async {
    try {
      await ref.read(tripServiceProvider).setStatus(widget.tripId, _day, stop.id, status);
      if (!mounted) return;
      Navigator.pop(context);
      if (widget.page.mounted && status != null) showToast(widget.page, status == 'done' ? '${shortName(stop.name)}, done. Nice one' : '${shortName(stop.name)} skipped');
    } catch (e) {
      if (mounted) showToast(context, '$e');
    }
  }

  /// Swaps places with the stop before or after.
  void _shift(Day day, Stop stop, int by) {
    final ids = [for (final s in day.stops) if (s.kind != StopKind.ret) s.id];
    final i = ids.indexOf(stop.id), j = i + by;
    if (j < 0 || j >= ids.length || day.stops[j].kind == StopKind.transfer) {
      return showToast(context, 'It’s already ${by < 0 ? 'first' : 'last'}');
    }
    ids.insert(j, ids.removeAt(i));
    for (final s in day.stops) {
      if (s.kind == StopKind.ret) ids.add(s.id);
    }
    _hands.act({'action': 'reorder', 'dayNumber': day.number, 'stopIds': ids}, quiet: true);
  }

  @override
  Widget build(BuildContext context) {
    final trip = ref.watch(bundleProvider(widget.tripId)).valueOrNull;
    final day = trip?.days.where((d) => d.stops.any((s) => s.id == widget.stopId)).firstOrNull;
    if (trip == null || day == null) {
      return const TSheet(title: 'It’s gone', subtitle: 'Someone took this stop off the plan', children: []);
    }
    _day = day.number;
    final stop = day.stops.firstWhere((s) => s.id == widget.stopId);
    if (_noteWas == null) _note.text = _noteWas = stop.notes ?? '';
    final c = context.ds;
    final color = c.day(day.number);
    final place = trip.places[stop.placeId];
    final review = trip.review.days[day.number];
    final look = placeLook(kind: place?.kind, category: stop.category, name: stop.name);
    final busy = ref.watch(planBusyProvider).contains(trip.id);
    final edits = widget.edits && stop.editable;
    final meal = stop.kind == StopKind.meal;
    final from = minutesOf(stop.arrival) ?? 0, to = minutesOf(stop.departure) ?? from;
    final stay = _minutes ?? (to >= from ? to - from : to - from + 1440);
    final issues = [for (final i in review?.issues ?? const <DayIssue>[]) if (i.stopId == stop.id) i];
    final open = stop.done || stop.skipped;
    final started = day.date.compareTo(todayYmd()) <= 0;
    final about = place?.description;

    void go(String path, {Object? extra}) => _then(() => widget.page.push(path, extra: extra));
    Widget tile(String text, TIconData icon, VoidCallback? onTap, {TButtonKind kind = TButtonKind.tonal, bool on = false}) => _ActTile(text, icon, onTap: onTap, danger: kind == TButtonKind.danger, on: on);
    final acts = <Widget>[
      if (stop.point != null) tile('Directions', TIcons.nav, () => go('/trip/${trip.id}/navigate?day=${day.number}&stop=${stop.id}')),
      if (edits) ...[
        tile('Swap it', TIcons.swap, () => _then(() => showSwapSheet(widget.page, trip: trip, day: day, stop: stop))),
        if (!meal || stop.placeId.isNotEmpty) tile('Other day', TIcons.move, stop.locked ? () => showToast(context, 'It’s pinned to this day. Unpin it first') : () => _then(() => showMoveSheet(widget.page, trip: trip, day: day, stop: stop))),
        tile(stop.locked ? 'Unpin' : 'Pin it', TIcons.lock, busy ? null : () => _hands.act({'action': 'setLock', 'dayNumber': day.number, 'stopId': stop.id, 'locked': !stop.locked}, quiet: true), on: stop.locked),
        tile('Set time', TIcons.clock, () => _then(() => showTimeSheet(widget.page, trip: trip, day: day, stop: stop))),
        tile('Take out', TIcons.trash, () {
          _then(() => _hands.act({'action': 'removeStop', 'dayNumber': day.number, 'stopId': stop.id}, said: meal ? '${shortName(stop.name)} is off the plan' : '${shortName(stop.name)} is back in your ideas'));
        }, kind: TButtonKind.danger),
      ],
    ];

    return TSheet(
      title: stop.title,
      gap: 12,
      hero: PlaceHero(
        tripId: trip.id,
        title: meal && !stop.isMealSlot ? stop.name : stop.title,
        subtitle: [if (meal && !stop.isMealSlot) stop.mealLabel, dayWords(day.date), clock(from)].join(', '),
        photoName: place?.photoName,
        group: look.group,
        icon: stopIcon(stop, place),
      ),
      children: [
        if (stop.editable) PlaceTags(label: look.label, place: place, stop: stop),
        for (final i in issues) SheetNote(i.text, bad: i.level == IssueLevel.bad),
        if (issues.isEmpty) for (final w in stop.warnings) SheetNote(w),
        if (about != null) Text(about, style: TextStyle(fontFamily: Ds.sans, fontSize: 14, height: 1.45, color: c.ink)),
        if (stop.editable) OpenBar(from: from, to: from + stay, hours: hoursOn(stop, place, day.date), color: color, sunset: review?.sunset),
        if (edits && !open)
          TCard(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            child: Row(children: [
              TIconButton(TIcons.minus, label: 'Stay 15 minutes less', bg: c.soft, onTap: stay <= 15 ? null : () => _stay(stay, -15)),
              Expanded(
                child: Column(children: [
                  Text(spell(stay), style: context.head(19)),
                  if (review != null) Text(_minutes != null || busy ? 'Working out the rest of the day' : 'Day ends ${clock(review.endMin)}, ${review.verdict.label.toLowerCase()}', textAlign: TextAlign.center, style: context.sub),
                ]),
              ),
              TIconButton(TIcons.plus, label: 'Stay 15 minutes more', bg: c.soft, onTap: () => _stay(stay, 15)),
            ]),
          ),
        if (stop.editable) WhyBox(title: 'Why now', intel: stop.intel, place: place, stop: stop),
        if (stop.editable)
          AskAboutButton(from: AskFrom(context, name: 'The trip, one stop on Day ${day.number}', tripId: trip.id, tab: 'plan', day: day.number, placeId: stop.placeId.isEmpty ? null : stop.placeId, stopId: stop.id, about: AskAbout(shortName(stop.isMealSlot ? stop.title : stop.name), placeId: stop.placeId.isEmpty ? null : stop.placeId, day: day.number))),
        if (acts.isNotEmpty) _Grid(acts),
        if (stop.point != null)
          Row(children: [
            Expanded(child: TButton.tonal('Google Maps', icon: TIcons.link, small: true, wide: true, onTap: () => openDirections(context, stop.point!, label: stop.name))),
            const SizedBox(width: 8),
            Expanded(child: TButton.tonal('Show a driver', icon: TIcons.cab, small: true, wide: true, onTap: () => go('/driver', extra: (name: stop.kind == StopKind.ret ? stop.title.replaceFirst('Back to ', '') : stop.name, address: place?.address ?? '')))),
          ]),
        if (edits && !open)
          Row(children: [
            Expanded(child: TButton.tonal('Go earlier', small: true, wide: true, onTap: busy || stop.locked ? null : () => _shift(day, stop, -1))),
            const SizedBox(width: 8),
            Expanded(child: TButton.tonal('Go later', small: true, wide: true, onTap: busy || stop.locked ? null : () => _shift(day, stop, 1))),
          ]),
        if (widget.edits && stop.kind == StopKind.visit && (started || open))
          open
              ? TButton.tonal(stop.done ? 'Not been here yet' : 'Put it back', icon: TIcons.undo, wide: true, onTap: () => _status(stop, null))
              : Row(children: [
                  Expanded(child: TButton('Been here', icon: TIcons.check, wide: true, onTap: () => _status(stop, 'done'))),
                  const SizedBox(width: 8),
                  Expanded(child: TButton.tonal('Skip it', wide: true, onTap: () => _status(stop, 'skipped'))),
                ]),
        if (edits)
          SheetField(label: 'Note for everyone', controller: _note, focus: _noteFocus, lines: 2, hint: 'Booked under Riya’s name')
        else if (stop.notes != null)
          TCard(child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [TIcon(TIcons.note, size: 18, color: c.sub), const SizedBox(width: 10), Expanded(child: Text(stop.notes!, style: TextStyle(fontFamily: Ds.sans, fontSize: 14, height: 1.4, color: c.ink)))])),
        if (stop.placeId.isNotEmpty && stop.editable) PlaceTalk(trip: trip, placeId: stop.placeId, name: shortName(stop.name), stopId: stop.id),
      ],
    );
  }
}

/// Three in a row, each as tall as the tallest.
class _Grid extends StatelessWidget {
  const _Grid(this.tiles);
  final List<Widget> tiles;

  @override
  Widget build(BuildContext context) => Column(children: [
        for (var i = 0; i < tiles.length; i += 3) ...[
          if (i > 0) const SizedBox(height: 8),
          IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              for (var j = i; j < i + 3; j++) ...[
                if (j > i) const SizedBox(width: 8),
                if (j < tiles.length) Expanded(child: tiles[j]) else if (tiles.length > 1) const Spacer(),
              ],
            ]),
          ),
        ],
      ]);
}

class _ActTile extends StatelessWidget {
  const _ActTile(this.text, this.icon, {required this.onTap, this.danger = false, this.on = false});
  final String text;
  final TIconData icon;
  final VoidCallback? onTap;
  final bool danger, on;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final fg = on ? c.onFill : (danger ? c.bad : c.ink);
    return Pressable(
      onTap: onTap,
      radius: 16,
      child: AnimatedContainer(
        duration: motion(context, Ds.dur),
        constraints: const BoxConstraints(minHeight: 72),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
        decoration: BoxDecoration(color: on ? c.fill : c.card, borderRadius: BorderRadius.circular(16), border: Border.all(color: on ? c.fill : c.line)),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          TIcon(icon, size: 22, color: fg),
          const SizedBox(height: 4),
          Text(text, textAlign: TextAlign.center, style: TextStyle(fontFamily: Ds.sans, fontSize: 12.5, height: 1.3, fontWeight: FontWeight.w700, color: fg)),
        ]),
      ),
    );
  }
}
