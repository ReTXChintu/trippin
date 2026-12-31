import 'package:flutter/material.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../plan/plan_hands.dart';
import '../plan/timeline.dart';
import 'sheet_kit.dart';
import 'time_sheet.dart';

/// "Instead of Chapora Fort": places close by that fit the same part of the day. For a meal, the
/// restaurants near it that are open then.
Future<void> showSwapSheet(BuildContext page, {required TripBundle trip, required Day day, required Stop stop}) =>
    showTSheet(page, builder: (_) => _SwapSheet(page: page, trip: trip, day: day, stop: stop));

typedef _Choice = ({String id, String name, String line, String? photo, PlaceGroup group, Widget? tag});

class _SwapSheet extends StatefulWidget {
  const _SwapSheet({required this.page, required this.trip, required this.day, required this.stop});
  final BuildContext page;
  final TripBundle trip;
  final Day day;
  final Stop stop;

  @override
  State<_SwapSheet> createState() => _SwapSheetState();
}

class _SwapSheetState extends State<_SwapSheet> {
  late final _hands = PlanHands(widget.page, widget.trip.id);
  late var _choices = _ask();
  String? _saving;

  bool get _meal => widget.stop.kind == StopKind.meal;

  Future<List<_Choice>> _ask() async {
    final trip = widget.trip, stop = widget.stop;
    if (_meal) {
      final ideas = await _hands.service.mealIdeas(trip.id, widget.day.number, stop.id);
      return [
        for (final m in ideas)
          if (m.placeId != stop.placeId)
            (
              id: m.placeId,
              name: m.name,
              line: [
                ?m.cuisine,
                if (m.rating != null) '${m.rating!.toStringAsFixed(1)} on Google',
                if (m.walkMinutes != null && m.walkMinutes! <= 15) '${m.walkMinutes! < 1 ? 1 : m.walkMinutes} min on foot' else if (m.km != null) '${m.km! < 10 ? m.km!.toStringAsFixed(1) : m.km!.round()} km away',
              ].join(', '),
              photo: m.photoName ?? trip.places[m.placeId]?.photoName,
              group: PlaceGroup.food,
              tag: switch (m.open) { true => const Tag('Open then', tone: TagTone.good), false => const Tag('Shut then', tone: TagTone.bad), null => null },
            ),
      ];
    }
    final ideas = await _hands.service.insteadOf(trip.id, stop.id);
    return [
      for (final i in ideas)
        (
          id: i.placeId,
          name: i.name,
          line: i.fits.firstOrNull?.line ?? i.reason ?? '',
          photo: trip.places[i.placeId]?.photoName,
          group: placeLook(kind: trip.places[i.placeId]?.kind, category: i.category, name: i.name).group,
          tag: i.fits.isEmpty ? null : fitTag(i.fits.first.verdict),
        ),
    ];
  }

  Future<void> _use(_Choice c) async {
    setState(() => _saving = c.id);
    final stop = widget.stop;
    final ok = await _hands.act(
      _meal
          ? {'action': 'updateMealSlot', 'dayNumber': widget.day.number, 'stopId': stop.id, 'placeId': c.id}
          : {'action': 'swapStop', 'dayNumber': widget.day.number, 'stopId': stop.id, 'placeId': c.id},
      said: stop.isMealSlot ? '${shortName(c.name)} for ${stop.mealLabel.toLowerCase()}' : '${shortName(c.name)} replaces ${shortName(stop.name)}',
    );
    if (!mounted) return;
    ok ? Navigator.pop(context) : setState(() => _saving = null);
  }

  Future<void> _free() async {
    setState(() => _saving = 'free');
    final stop = widget.stop;
    final ok = await _hands.act(
      _meal ? {'action': 'updateMealSlot', 'dayNumber': widget.day.number, 'stopId': stop.id, 'clearPlace': true} : {'action': 'removeStop', 'dayNumber': widget.day.number, 'stopId': stop.id},
      said: _meal ? '${stop.mealLabel} is open. Eat wherever looks good' : '${shortName(stop.name)} is back in your ideas',
    );
    if (!mounted) return;
    ok ? Navigator.pop(context) : setState(() => _saving = null);
  }

  @override
  Widget build(BuildContext context) {
    final stop = widget.stop, open = stop.isMealSlot;
    final at = clock(minutesOf(stop.arrival) ?? 0);
    return FutureBuilder(
      future: _choices,
      builder: (context, now) => TSheet(
        title: open ? 'Where’s ${stop.mealLabel.toLowerCase()}?' : 'Instead of ${shortName(stop.name)}',
        subtitle: _meal ? 'Close to where you are around $at' : 'Same part of the day, close by',
        children: [
          if (now.connectionState != ConnectionState.done)
            SheetWait(_meal ? 'Looking for tables nearby' : 'Looking for something that fits')
          else if (now.hasError)
            SheetWait('', error: now.error, retry: () => setState(() => _choices = _ask()))
          else ...[
            for (final c in now.data!)
              ChoiceCard(
                lead: RowPhoto(tripId: widget.trip.id, photoName: c.photo, group: c.group),
                title: shortName(c.name),
                subtitle: c.line,
                tag: c.tag,
                busy: _saving == c.id,
                onTap: _saving != null ? null : () => _use(c),
              ),
            if (now.data!.isEmpty) Text(_meal ? 'Nothing found close by. Leave it open and see what’s there.' : 'Nothing else nearby fits this part of the day.', style: context.sub.copyWith(fontSize: 14)),
          ],
          if (!open)
            ChoiceCard(
              lead: const IconDisc(TIcons.clock, size: 40),
              title: 'Leave it free',
              subtitle: _meal ? 'Keep the time, pick a place on the day' : 'Keep the gap and decide on the day',
              busy: _saving == 'free',
              onTap: _saving != null ? null : _free,
            ),
          if (open)
            ChoiceCard(
              lead: const IconDisc(TIcons.clock, size: 40),
              title: 'Eat earlier or later',
              subtitle: 'Set another time',
              onTap: _saving != null
                  ? null
                  : () {
                      Navigator.pop(context);
                      showTimeSheet(widget.page, trip: widget.trip, day: widget.day, stop: stop);
                    },
            ),
        ],
      ),
    );
  }
}
