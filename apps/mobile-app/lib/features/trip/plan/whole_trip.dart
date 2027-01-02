import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../drag/place_drag.dart';
import '../kit/place_photo.dart';
import '../sheets/place_sheet.dart';
import '../sheets/stop_sheet.dart';
import '../today_card.dart';
import 'day_plan.dart';
import 'plan_hands.dart';
import 'timeline.dart';
import 'trip_map.dart';

/// The whole trip under its map: where you sleep, what's worth fixing, each day at a glance, and
/// what isn't in the plan yet.
class WholeTrip extends ConsumerWidget {
  const WholeTrip({super.key, required this.trip, required this.canEdit, required this.onDay, required this.onPlaces, required this.onBooked, required this.onSave});
  final TripBundle trip;
  final bool canEdit;
  final ValueChanged<int> onDay;
  final VoidCallback onPlaces, onBooked, onSave;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ideas = canEdit ? ref.watch(ideasProvider(trip.id)).valueOrNull ?? const <IdeaFit>[] : const <IdeaFit>[];
    const side = EdgeInsets.symmetric(horizontal: 16);
    Widget box(Widget child, {double top = 14}) => SliverPadding(padding: side.copyWith(top: top), sliver: SliverToBoxAdapter(child: child));
    return SliverMainAxisGroup(slivers: [
      SliverToBoxAdapter(child: _Cities(trip: trip, onTap: onBooked)),
      if (trip.dayOn(todayYmd()) != null) box(TodayCard(tripId: trip.id)),
      box(_Checks(trip: trip, canEdit: canEdit, onDay: onDay, onBooked: onBooked)),
      box(_Offline(tripId: trip.id, onSave: onSave), top: 0),
      box(SectionHeader('Day by day', subtitle: canEdit ? 'Hold a photo to move it to another day' : null), top: 20),
      SliverPadding(
        padding: side.copyWith(top: 10),
        sliver: SliverList.separated(
          itemCount: trip.days.length,
          separatorBuilder: (_, _) => const SizedBox(height: 12),
          itemBuilder: (_, i) => Entrance(index: math.min(i, 3), child: DayCard(trip: trip, day: trip.days[i], canEdit: canEdit, onTap: () => onDay(trip.days[i].number))),
        ),
      ),
      if (canEdit && _unfinished(trip))
        box(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TButton('Plan the rest', icon: TIcons.route, kind: TButtonKind.accent, wide: true, onTap: () => PlanHands(context, trip.id).act({'action': 'generate'}, said: 'The other days are planned too')),
          const SizedBox(height: 6),
          Text('What you put on a day yourself stays there', textAlign: TextAlign.center, style: context.sub),
        ])),
      if (ideas.isNotEmpty) ...[
        box(Row(children: [const Expanded(child: SectionHeader('Not in the plan yet')), TLink('All places', onTap: onPlaces)]), top: 18),
        SliverToBoxAdapter(child: _Shelf(trip: trip, ideas: ideas.take(12).toList())),
      ],
      const SliverToBoxAdapter(child: SizedBox(height: 88)),
    ]);
  }
}

/// Some days are still empty while picked places wait for one.
bool _unfinished(TripBundle trip) =>
    trip.days.where((d) => d.takesStops && d.visits.isEmpty).length >= 2 && trip.picked.values.expand((s) => s).any((id) => !trip.onPlan.containsKey(id));

/// Each city with its nights and bed, and the drive in between.
class _Cities extends StatelessWidget {
  const _Cities({required this.trip, required this.onTap});
  final TripBundle trip;
  final VoidCallback onTap;

  /// How long it takes to get to [leg] from the one before.
  int? _drive(Leg leg) {
    for (final d in trip.days) {
      if (d.legId != leg.id) continue;
      for (final s in d.stops) {
        if (s.kind != StopKind.transfer) continue;
        final m = (minutesOf(s.departure) ?? 0) - (minutesOf(s.arrival) ?? 0);
        return m > 0 ? m : (s.travelMinutes > 0 ? s.travelMinutes : null);
      }
      return null;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final legs = trip.legs;
    Widget city(int i, {double? width}) {
      final leg = legs[i];
      final nights = LegSummary.of(leg).nights;
      final bed = leg.stays.firstOrNull;
      return SizedBox(
        width: width,
        child: Pressable(
          onTap: onTap,
          radius: 16,
          child: Container(
            constraints: const BoxConstraints(minHeight: 58),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: c.card,
              border: Border.all(color: c.line),
              borderRadius: BorderRadius.horizontal(left: Radius.circular(i == 0 ? 16 : 6), right: Radius.circular(i == legs.length - 1 ? 16 : 6)),
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              Text(leg.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.head(16)),
              Text(nights == 0 ? 'Just the day' : '$nights ${nights == 1 ? 'night' : 'nights'}', style: context.sub),
              if (nights > 0)
                Text(bed == null ? 'No bed yet' : shortName(bed.name), maxLines: 2, overflow: TextOverflow.ellipsis, style: context.sub.copyWith(color: bed == null ? c.warn : null)),
            ]),
          ),
        ),
      );
    }

    Widget drive(int i) {
      final m = _drive(legs[i]);
      return SizedBox(
        width: 70,
        child: Column(mainAxisAlignment: MainAxisAlignment.center, mainAxisSize: MainAxisSize.min, children: [
          TIcon(TIcons.cab, size: 20, color: c.sub),
          if (m != null) Text(m < 60 ? '$m min' : formatDrive(m), textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.2), style: context.sub.copyWith(fontSize: 11.5, fontWeight: FontWeight.w700)),
        ]),
      );
    }

    if (legs.length <= 2) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final (i, l) in legs.indexed) ...[
            if (i > 0) drive(i),
            Expanded(flex: legs.length == 1 ? 1 : (LegSummary.of(l).nights + 3), child: city(i)),
          ],
        ]),
        ),
      );
    }
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Row(children: [
        for (var i = 0; i < legs.length; i++) ...[if (i > 0) drive(i), city(i, width: 148)],
      ]),
    );
  }
}

/// "2 h 30".
String formatDrive(int m) => m % 60 == 0 ? '${m ~/ 60} h' : '${m ~/ 60} h ${m % 60}';

/// What the planner would look at, each with a fix it has already tried.
class _Checks extends StatefulWidget {
  const _Checks({required this.trip, required this.canEdit, required this.onDay, required this.onBooked});
  final TripBundle trip;
  final bool canEdit;
  final ValueChanged<int> onDay;
  final VoidCallback onBooked;

  @override
  State<_Checks> createState() => _ChecksState();
}

class _ChecksState extends State<_Checks> {
  var _all = false;
  String? _fixing;

  Future<void> _fix(PlanCheck check) async {
    final fix = check.fix!;
    if (fix.opens != null) return widget.onBooked();
    setState(() => _fixing = check.id);
    await PlanHands(context, widget.trip.id).act(fix.request);
    if (mounted) setState(() => _fixing = null);
  }

  void _open(PlanCheck check) {
    final trip = widget.trip;
    final day = check.dayNumber == null ? null : trip.dayNumber(check.dayNumber!);
    if (day == null) return;
    final stop = day.stops.where((s) => s.id == check.stopId).firstOrNull;
    stop == null ? widget.onDay(day.number) : openStop(context, trip: trip, day: day, stop: stop);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final checks = widget.trip.review.checks;
    // A trip saved by an older version has no opinion yet: say nothing rather than "it works".
    if (checks.isEmpty && widget.trip.review.days.isEmpty) return const SizedBox.shrink();
    final shown = _all || checks.length <= 4 ? checks : checks.take(3).toList();
    final n = checks.length;
    return TCard(
      padding: EdgeInsets.fromLTRB(14, 14, 14, n == 0 ? 14 : 6),
      child: AnimatedSize(
        duration: motion(context, Ds.dur),
        curve: Ds.ease,
        alignment: Alignment.topCenter,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            IconDisc(n == 0 ? TIcons.check : TIcons.warn, size: 40, bg: n == 0 ? c.goodSoft : c.warnSoft, fg: n == 0 ? c.good : c.warn),
            const SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Semantics(header: true, child: Text(n == 0 ? 'This plan works' : '$n ${n == 1 ? 'thing' : 'things'} to look at', style: context.head(18))),
                Text(n == 0 ? 'Every place is open when you arrive' : 'Everything else fits, with time to spare', style: context.sub),
              ]),
            ),
          ]),
          for (final check in shown) ...[
            const SizedBox(height: 10),
            const Divider(),
            const SizedBox(height: 10),
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(
                child: Pressable(
                  onTap: check.dayNumber == null ? null : () => _open(check),
                  radius: 10,
                  scale: .99,
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: check.dayNumber == null ? TIcon(TIcons.note, size: 22, color: c.sub) : DayDisc(check.dayNumber!, size: 24),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(check.title, style: context.strong.copyWith(height: 1.3)),
                        if (check.detail.isNotEmpty) Text(check.detail, style: context.sub),
                      ]),
                    ),
                  ]),
                ),
              ),
              if (check.fix != null && widget.canEdit) ...[
                const SizedBox(width: 10),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 128),
                  child: TButton.tonal(check.fix!.label, small: true, busy: _fixing == check.id, onTap: _fixing == null ? () => _fix(check) : null),
                ),
              ],
            ]),
          ],
          if (shown.length < n) Center(child: TLink('Show all $n', onTap: () => setState(() => _all = true))) else if (n > 0) const SizedBox(height: 8),
        ]),
      ),
    );
  }
}

/// A nudge to keep the trip on the phone, or how far along that is. Nothing once it's there.
class _Offline extends ConsumerWidget {
  const _Offline({required this.tripId, required this.onSave});
  final String tripId;
  final VoidCallback onSave;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedTripsProvider).any((t) => t.summary.id == tripId);
    final busy = ref.watch(saveProgressProvider)[tripId];
    if (saved && busy == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: TCard(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        child: busy != null
            ? Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text(busy.label, style: context.strong),
                  const SizedBox(height: 8),
                  ClipRRect(borderRadius: BorderRadius.circular(9), child: LinearProgressIndicator(value: busy.value, minHeight: 8)),
                ]),
              )
            : TRow(icon: TIcons.wifioff, title: 'Keep it on this phone', subtitle: 'Plan, maps and directions with no signal', trailing: TButton.tonal('Save', small: true, onTap: onSave)),
      ),
    );
  }
}

/// A day at a glance: its date as a milestone, what it's about, how full it is, and its photos.
class DayCard extends StatelessWidget {
  const DayCard({super.key, required this.trip, required this.day, required this.onTap, this.canEdit = false});
  final TripBundle trip;
  final Day day;

  /// Its photos can be held and dropped on another day.
  final bool canEdit;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final line = timelineOf(day, review: trip.review.days[day.number], sunset: trip.weather[day.date]?.sunset);
    final review = trip.review.days[day.number];
    final when = DateTime.tryParse(day.date);
    final photos = <(String, Stop)>[];
    for (final s in day.stops) {
      final name = trip.places[s.placeId]?.photoName;
      if (name != null && photos.length < 5 && !photos.any((p) => p.$1 == name)) photos.add((name, s));
    }
    final visits = day.visits;
    final done = visits.where((s) => s.done).length;
    final today = day.date == todayYmd();
    final title = dayTitle(trip, day);
    final totals = dayTotals(line, home: false);
    return TCard(
      padding: EdgeInsets.zero,
      onTap: onTap,
      borderColor: today ? c.day(day.number) : null,
      label: 'Day ${day.number}, ${shortDate(day.date)}. $title. $totals${review == null || line.blocks.isEmpty ? '' : '. ${review.verdict.label}'}',
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 10),
          child: Row(children: [
            Container(
              width: 50,
              constraints: const BoxConstraints(minHeight: 56),
              padding: const EdgeInsets.only(top: 6, bottom: 4),
              decoration: BoxDecoration(color: c.day(day.number), borderRadius: const BorderRadius.vertical(top: Radius.circular(25), bottom: Radius.circular(10))),
              child: MediaQuery.withClampedTextScaling(
                maxScaleFactor: 1.2,
                child: Column(mainAxisAlignment: MainAxisAlignment.center, mainAxisSize: MainAxisSize.min, children: [
                  Text('${when?.day ?? day.number}', style: context.head(21, color: c.onDay).copyWith(height: 1.05)),
                  Text(shortDate(day.date).split(' ').first, style: TextStyle(fontFamily: Ds.sans, fontSize: 11.5, height: 1.2, fontWeight: FontWeight.w700, color: c.onDay)),
                ]),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, maxLines: MediaQuery.textScalerOf(context).scale(1) > 1.2 ? 4 : 2, overflow: TextOverflow.ellipsis, style: context.head(16.5)),
                Text([if (today) 'Today', totals, if (done > 0) '$done done'].join(', '), style: context.sub),
              ]),
            ),
            if (review != null && line.blocks.isNotEmpty) ...[const SizedBox(width: 8), VerdictTag(review.verdict)],
          ]),
        ),
        if (line.blocks.isNotEmpty) Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: SkyBar(blocks: line.sky, sunset: line.sunset, color: c.day(day.number))),
        if (photos.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
            child: Row(children: [
              for (final (i, (name, stop)) in photos.indexed) ...[
                if (i > 0) const SizedBox(width: 6),
                Expanded(
                  child: PlaceDrag(
                    trip: trip,
                    place: HeldPlace.of(trip.places[stop.placeId]!, legId: day.legId),
                    enabled: canEdit,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(10),
                      child: SizedBox(height: 50, child: PlacePhoto(tripId: trip.id, photoName: name, group: lookOfPlace(trip.places[stop.placeId]!).group, iconSize: 18)),
                    ),
                  ),
                ),
              ],
            ]),
          ),
        const SizedBox(height: 12),
      ]),
    );
  }
}

/// Ideas with the day each fits best.
class _Shelf extends StatelessWidget {
  const _Shelf({required this.trip, required this.ideas});
  final TripBundle trip;
  final List<IdeaFit> ideas;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 2),
        child: IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final (i, idea) in ideas.indexed) ...[if (i > 0) const SizedBox(width: 10), SizedBox(width: 200, child: PlaceDrag(trip: trip, place: HeldPlace(id: idea.placeId, name: idea.name, photoName: trip.places[idea.placeId]?.photoName, group: placeLook(kind: trip.places[idea.placeId]?.kind, category: idea.category, name: idea.name).group), enabled: true, child: _IdeaCard(trip: trip, idea: idea)))],
          ]),
        ),
      );
}

class _IdeaCard extends StatefulWidget {
  const _IdeaCard({required this.trip, required this.idea});
  final TripBundle trip;
  final IdeaFit idea;

  @override
  State<_IdeaCard> createState() => _IdeaCardState();
}

class _IdeaCardState extends State<_IdeaCard> {
  var _busy = false;

  Future<void> _add(DayFit fit) async {
    final idea = widget.idea;
    setState(() => _busy = true);
    await PlanHands(context, widget.trip.id).act(
      {'action': 'movePlaceToDay', 'placeId': idea.placeId, 'toDayNumber': fit.dayNumber, 'targetIndex': fit.index},
      tell: (t) => '${shortName(idea.name)} is on ${whenOf(t, placeId: idea.placeId) ?? 'the plan'}',
    );
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final idea = widget.idea, best = idea.best, trip = widget.trip;
    final place = trip.places[idea.placeId];
    final look = placeLook(kind: place?.kind, category: idea.category, name: idea.name);
    void open() => showPlaceSheet(context, tripId: trip.id, placeId: idea.placeId);
    return TCard(
      padding: EdgeInsets.zero,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Expanded(
          child: Pressable(
            onTap: open,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              SizedBox(height: 104, child: PlacePhoto(tripId: trip.id, photoName: place?.photoName, group: look.group, iconSize: 28)),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(shortName(idea.name), maxLines: 2, overflow: TextOverflow.ellipsis, style: context.head(15.5)),
                  Text(best?.line ?? idea.reason ?? 'Every day nearby is full', maxLines: 3, overflow: TextOverflow.ellipsis, style: context.sub),
                ]),
              ),
            ]),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(10, 0, 10, 10),
          child: best == null
              ? TButton.tonal('No day has room', small: true, wide: true, onTap: open)
              : TButton('Add to ${shortDate(best.date).split(' ').first}', small: true, wide: true, busy: _busy, onTap: _busy ? null : () => _add(best)),
        ),
      ]),
    );
  }
}
