import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../plan/plan_hands.dart';
import '../plan/timeline.dart';
import 'sheet_kit.dart';

/// "Add to Saturday": ideas that fit this day best, a search for anything else, and a way to add
/// something of your own. [slot] puts it between [after] and [before]; without it, Trippin finds
/// the best place in the day.
Future<void> showAddSheet(BuildContext page, {required TripBundle trip, required Day day, int? slot, Stop? before, Stop? after}) =>
    showTSheet(page, builder: (_) => _AddSheet(hands: PlanHands(page, trip.id), trip: trip, day: day, slot: slot, before: before, after: after));

class _AddSheet extends ConsumerStatefulWidget {
  const _AddSheet({required this.hands, required this.trip, required this.day, this.slot, this.before, this.after});
  final PlanHands hands;
  final TripBundle trip;
  final Day day;
  final int? slot;
  final Stop? before, after;

  @override
  ConsumerState<_AddSheet> createState() => _AddSheetState();
}

class _AddSheetState extends ConsumerState<_AddSheet> {
  final _query = TextEditingController();
  Future<List<Place>>? _found;
  String? _saving;

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  void _search() {
    final q = _query.text.trim();
    if (q.length < 3) return showToast(context, 'Type at least three letters');
    FocusScope.of(context).unfocus();
    setState(() => _found = _ask(q));
  }

  Future<List<Place>> _ask(String q) async {
    final leg = widget.trip.legFor(widget.day);
    final near = widget.day.stops.map((s) => s.point).nonNulls.firstOrNull ?? leg.stays.map((s) => s.point).nonNulls.firstOrNull;
    final data = await ref.read(apiProvider).get('/places/search', query: {
      'query': q,
      'city': widget.trip.dayTripName(widget.day) ?? leg.baseCity,
      'country': widget.trip.country,
      if (near != null) ...{'lat': near.latitude, 'lng': near.longitude, 'radiusKm': 40},
    });
    return (data['results'] as List? ?? const []).whereType<Map>().map((e) => Place.fromJson(e.cast<String, dynamic>())).where((p) => p.name.isNotEmpty).take(8).toList();
  }

  Future<void> _done(Future<bool> work, String id) async {
    setState(() => _saving = id);
    final ok = await work;
    if (!mounted) return;
    ok ? Navigator.pop(context) : setState(() => _saving = null);
  }

  /// Something from the trip's own ideas.
  Future<void> _put(String placeId, String name, int? index) => _done(
      widget.hands.act({'action': 'movePlaceToDay', 'placeId': placeId, 'toDayNumber': widget.day.number, 'targetIndex': ?widget.slot ?? index}, tell: (t) => '${shortName(name)} is on ${whenOf(t, placeId: placeId) ?? 'the plan'}'),
      placeId);

  /// Something found by searching, or typed in: the server looks after the rest.
  Future<void> _new({String? placeId, required String name}) =>
      _done(widget.hands.act({'action': 'addStop', 'dayNumber': widget.day.number, 'placeId': ?placeId, 'name': name}, said: '${shortName(name)} is on ${shortDate(widget.day.date).split(' ').first}'), placeId ?? 'own');

  @override
  Widget build(BuildContext context) {
    final trip = widget.trip, day = widget.day;
    final ideas = ref.watch(ideasProvider(trip.id));
    final fits = [
      for (final i in ideas.valueOrNull ?? const <IdeaFit>[])
        if (i.fits.where((f) => f.dayNumber == day.number).firstOrNull case final f?) (idea: i, fit: f),
    ]..sort((a, b) => a.fit.verdict.index != b.fit.verdict.index ? a.fit.verdict.index - b.fit.verdict.index : a.fit.addMinutes - b.fit.addMinutes);
    final shown = fits.where((x) => x.fit.verdict != FitVerdict.no).take(8).toList();
    final weekday = dayWords(day.date, long: true).split(' ').first;
    return TSheet(
      title: 'Add to $weekday',
      subtitle: widget.before != null
          ? (widget.after == null ? 'Before ${shortName(widget.before!.title)}' : 'Between ${shortName(widget.after!.name)} and ${shortName(widget.before!.name)}')
          : 'Trippin finds the best slot',
      children: [
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Expanded(child: SheetField(label: 'Find a place', controller: _query, hint: 'A café, a beach, a shop', action: TextInputAction.search, onSubmitted: (_) => _search())),
          const SizedBox(width: 8),
          TIconButton(TIcons.search, label: 'Search', bg: context.ds.soft, size: 48, onTap: _search),
        ]),
        if (_found != null)
          FutureBuilder(
            future: _found,
            builder: (context, now) {
              if (now.connectionState != ConnectionState.done) return const SheetWait('Looking around');
              if (now.hasError) return SheetWait('', error: now.error, retry: _search);
              final name = _query.text.trim();
              return Column(children: [
                for (final p in now.data!) ...[
                  ChoiceCard(
                    lead: RowPhoto(tripId: trip.id, photoName: p.photoName, group: lookOfPlace(p).group),
                    title: p.name,
                    subtitle: [lookOfPlace(p).label, if (p.rating != null) '${p.rating!.toStringAsFixed(1)} on Google' else ?p.address].join(', '),
                    tag: trip.onPlan[p.id] == null ? null : const Tag('In the plan'),
                    busy: _saving == p.id,
                    onTap: _saving != null ? null : () => _new(placeId: p.id, name: p.name),
                  ),
                  const SizedBox(height: 10),
                ],
                ChoiceCard(
                  lead: const IconDisc(TIcons.note, size: 40),
                  title: 'Just write “$name”',
                  subtitle: 'A note in the day, with no place on the map',
                  busy: _saving == 'own',
                  onTap: _saving != null || name.isEmpty ? null : () => _new(name: name),
                ),
              ]);
            },
          )
        else ...[
          if (ideas.isLoading && !ideas.hasValue)
            const SheetWait('Finding what fits this day')
          else if (ideas.hasError && !ideas.hasValue)
            SheetWait('', error: ideas.error, retry: () => ref.invalidate(ideasProvider(trip.id)))
          else if (shown.isEmpty)
            Text('None of your other ideas fit this day. Search for something new.', style: context.sub.copyWith(fontSize: 14))
          else ...[
            Text('From your ideas', style: context.head(17)),
            for (final x in shown)
              ChoiceCard(
                lead: RowPhoto(tripId: trip.id, photoName: trip.places[x.idea.placeId]?.photoName, group: placeLook(kind: trip.places[x.idea.placeId]?.kind, category: x.idea.category, name: x.idea.name).group),
                title: shortName(x.idea.name),
                subtitle: widget.slot == null ? x.fit.line : (x.idea.minutes > 0 ? '${spell(x.idea.minutes)} there' : null),
                // The verdict is for its best slot, so it says nothing about one you chose.
                tag: widget.slot == null ? fitTag(x.fit.verdict) : null,
                busy: _saving == x.idea.placeId,
                onTap: _saving != null ? null : () => _put(x.idea.placeId, x.idea.name, x.fit.index),
              ),
          ],
        ],
      ],
    );
  }
}
