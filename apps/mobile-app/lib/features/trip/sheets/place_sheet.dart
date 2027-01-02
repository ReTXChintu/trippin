import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../shared/widgets.dart';
import '../../../data/assistant.dart' show AskAbout;
import '../../ask/ask_sheet.dart';
import '../kit/place_kit.dart';
import '../plan/plan_hands.dart';
import '../plan/timeline.dart';
import 'opening.dart';
import 'place_parts.dart';
import 'sheet_kit.dart';
import 'stop_sheet.dart';
import 'talk.dart';

/// One place: what it is, who wants to go, and the best day for it. A place that's already on the
/// plan opens its stop instead.
Future<void> showPlaceSheet(BuildContext context, {required String tripId, required String placeId}) async {
  final box = ProviderScope.containerOf(context, listen: false);
  final trip = box.read(bundleProvider(tripId)).valueOrNull;
  if (trip == null) return;
  if (trip.onPlan[placeId] case final on?) return openStop(context, trip: trip, day: on.day, stop: on.stop);
  final edits = trip.roleOf(box.read(sessionProvider).user?['id'] as String?) != 'viewer';
  return showTSheet(context, builder: (_) => _PlaceSheet(page: context, tripId: tripId, placeId: placeId, edits: edits));
}

/// What Google says about a place, fetched when its sheet opens (the server keeps its own copy).
final _detailProvider = FutureProvider.autoDispose.family<Json, (String, String)>((ref, at) async {
  final data = await ref.read(apiProvider).post('/places/search', body: {'tripId': at.$1, 'placeId': at.$2});
  return (data['place'] as Map?)?.cast<String, dynamic>() ?? const {};
});

class _PlaceSheet extends ConsumerStatefulWidget {
  const _PlaceSheet({required this.page, required this.tripId, required this.placeId, required this.edits});
  final BuildContext page;
  final String tripId, placeId;
  final bool edits;

  @override
  ConsumerState<_PlaceSheet> createState() => _PlaceSheetState();
}

class _PlaceSheetState extends ConsumerState<_PlaceSheet> {
  late final _hands = PlanHands(widget.page, widget.tripId);
  late Future<IdeaFit?>? _fit = _ask();
  int? _saving;

  Future<IdeaFit?>? _ask() => widget.edits && (ref.read(bundleProvider(widget.tripId)).valueOrNull?.days.isNotEmpty ?? false) ? _hands.service.daysFor(widget.tripId, placeId: widget.placeId) : null;

  Future<void> _add(String name, DayFit f) async {
    setState(() => _saving = f.dayNumber);
    final ok = await _hands.act({'action': 'movePlaceToDay', 'placeId': widget.placeId, 'toDayNumber': f.dayNumber, 'targetIndex': f.index}, tell: (t) => '${shortName(name)} is on ${whenOf(t, placeId: widget.placeId) ?? 'the plan'}');
    if (!mounted) return;
    ok ? Navigator.pop(context) : setState(() => _saving = null);
  }

  @override
  Widget build(BuildContext context) {
    final trip = ref.watch(bundleProvider(widget.tripId)).valueOrNull;
    if (trip == null) return const TSheet(title: 'One moment', children: []);
    final known = trip.places[widget.placeId];
    final rich = ref.watch(_detailProvider((widget.tripId, widget.placeId)));
    final more = rich.valueOrNull;
    final place = known ?? (more == null || more['googlePlaceId'] == null ? null : Place.fromJson(more));
    final waiting = trip.waiting.where((w) => w.placeId == widget.placeId).firstOrNull;
    final name = place?.name ?? waiting?.name ?? 'This place';
    final look = placeLook(kind: known?.kind, category: place?.category, name: name);
    final photo = known?.photoName ?? (more?['photoNames'] as List?)?.whereType<String>().firstOrNull;
    final summary = place?.description ?? more?['reviewSummary'] as String?;
    final hours = hoursOn(null, place, trip.startDate);
    return TSheet(
      title: name,
      gap: 12,
      hero: PlaceHero(tripId: trip.id, title: shortName(name), subtitle: look.label, photoName: photo, group: look.group),
      children: [
        PlaceTags(label: look.label, place: place),
        if (summary != null)
          Text(summary, style: TextStyle(fontFamily: Ds.sans, fontSize: 14, height: 1.45, color: context.ds.ink))
        else if (rich.isLoading)
          Text('Finding out more…', style: context.sub),
        if (waiting?.reason != null) SheetNote(waiting!.reason!),
        if (hours != null || place?.address != null || (known?.minutes ?? 0) > 0)
          TCard(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              if ((known?.minutes ?? 0) > 0) _line(TIcons.clock, 'Plan about ${spell(known!.minutes!)}'),
              if (hours != null) _line(TIcons.sun, hours == 'Closed' ? 'Closed on the first day of your trip' : 'Open $hours'),
              if (place?.address != null) _line(TIcons.pin, place!.address!),
            ]),
          ),
        if (place?.point != null) TButton.tonal('Google Maps', icon: TIcons.nav, small: true, wide: true, onTap: () => openDirections(context, place!.point!, label: name)),
        AskAboutButton(from: AskFrom(context, name: 'The trip, one place', tripId: trip.id, tab: 'places', placeId: widget.placeId, about: AskAbout(shortName(name), placeId: widget.placeId))),
        PlaceTalk(trip: trip, placeId: widget.placeId, name: shortName(name)),
        if (_fit != null) ...[
          SectionHeader('Best day for it', size: 18),
          FutureBuilder(
            future: _fit,
            builder: (context, now) {
              if (now.connectionState != ConnectionState.done) return const SheetWait('Trying it on every day');
              if (now.hasError) return SheetWait('', error: now.error, retry: () => setState(() => _fit = _ask()));
              final fits = now.data?.fits ?? const <DayFit>[];
              if (fits.isEmpty) return Text('No day can take it.', style: context.sub.copyWith(fontSize: 14));
              return FitList(trip: trip, fits: fits.take(4).toList(), saving: _saving, onPick: (f) => _add(name, f));
            },
          ),
        ],
      ],
    );
  }

  Widget _line(TIconData icon, String text) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.only(top: 1), child: TIcon(icon, size: 18, color: context.ds.link)),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: context.sub.copyWith(fontSize: 13.5, color: context.ds.ink))),
        ]),
      );
}
