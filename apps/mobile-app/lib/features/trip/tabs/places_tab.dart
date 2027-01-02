import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart' show IdeaFit;
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../drag/place_drag.dart';
import '../kit/place_photo.dart';
import '../plan/planning.dart';
import '../sheets/place_sheet.dart';
import 'swipe_screen.dart';
import 'tab_kit.dart';
import 'trip_ideas.dart';

/// Every place known for the trip, by town: what's on which day, what people want, and more to add.
class PlacesTab extends ConsumerStatefulWidget {
  const PlacesTab({super.key, required this.trip, required this.canEdit, this.onOpenDay, this.onPlanned});
  final TripBundle trip;
  final bool canEdit;

  /// The coloured day button beside a town. Opens the day's page when not given.
  final ValueChanged<Day>? onOpenDay;

  /// The days were just planned from the picked places.
  final VoidCallback? onPlanned;

  @override
  ConsumerState<PlacesTab> createState() => _PlacesTabState();
}

/// A place found on the map that isn't in the trip yet.
typedef _Found = ({String id, String name, String address, LatLng? point, String? photo, String? kind});

class _PlacesTabState extends ConsumerState<PlacesTab> {
  final _query = TextEditingController();
  PlaceGroup? _group;

  /// Only what is on a day, or only what isn't.
  bool? _onDay;
  final _open = <String>{};

  /// Hearts and additions on their way to the server.
  final _hearts = <String, bool>{};
  final _working = <String>{};
  final _line = ChangeLine();

  Timer? _soon;
  int _asked = 0;
  bool _searching = false;
  List<_Found> _found = const [];
  String? _searchError;

  TripBundle get trip => widget.trip;
  String? get _me => ref.read(sessionProvider).user?['id'] as String?;

  @override
  void didUpdateWidget(PlacesTab old) {
    super.didUpdateWidget(old);
    if (!_line.busy && !identical(old.trip, trip)) _hearts.clear();
  }

  @override
  void dispose() {
    _soon?.cancel();
    _query.dispose();
    super.dispose();
  }

  // ---- hearts ----

  List<String> _votes(String placeId) {
    final ids = trip.votes[placeId] ?? const [];
    final mine = _hearts[placeId], me = _me;
    if (mine == null || me == null) return ids;
    return [for (final id in ids) if (id != me) id, if (mine) me];
  }

  Future<void> _heart(Place p) async {
    final want = !_votes(p.id).contains(_me);
    setState(() => _hearts[p.id] = want);
    final plan = ref.read(planServiceProvider), id = trip.id;
    final ok = await _line.send(context, () => plan.tripCall('POST', id, '/votes', body: {'placeId': p.id, 'voted': want}));
    if (mounted && !ok) setState(() => _hearts.remove(p.id));
  }

  // ---- the plan ----

  Future<void> _work(String placeId, Future<void> Function() work) async {
    if (_working.contains(placeId)) return;
    setState(() => _working.add(placeId));
    await work();
    if (mounted) setState(() => _working.remove(placeId));
  }

  Future<void> _add(Place p, String legId) => _work(p.id, () async {
        if (trip.days.isNotEmpty) {
          await putOnBestDay(context, ref, tripId: trip.id, place: p);
          return;
        }
        // No plan yet: picking it is what puts it there.
        final home = lastingContext(context), plan = ref.read(planServiceProvider);
        final ok = await tryChange(context, () => plan.tripCall('POST', trip.id, '/places', body: {'legId': legId, 'placeId': p.id}));
        if (ok && home.mounted) showToast(home, '${p.name} is picked');
      });

  Future<void> _drop(Place p, String legId) => _work(p.id, () async {
        final home = lastingContext(context), plan = ref.read(planServiceProvider), id = trip.id;
        final ok = await tryChange(context, () => plan.tripCall('DELETE', id, '/places', query: {'legId': legId, 'placeId': p.id}));
        if (ok && home.mounted) {
          showToast(home, '${p.name} is off your list',
              undo: () => tryChange(home, () => plan.tripCall('POST', id, '/places', body: {'legId': legId, 'placeId': p.id})));
        }
      });

  void _openDay(Day day) => widget.onOpenDay != null ? widget.onOpenDay!(day) : context.push('/trip/${trip.id}/day/${day.number}');

  // ---- searching the map ----

  void _typed(String text) {
    _soon?.cancel();
    _asked++;
    final q = text.trim();
    setState(() {
      _found = const [];
      _searchError = null;
      _searching = widget.canEdit && q.length >= 3;
    });
    if (_searching) _soon = Timer(const Duration(milliseconds: 500), () => _search(q));
  }

  Future<void> _search(String q) async {
    final turn = ++_asked;
    // Every town and day trip is searched, up to the five the server takes besides the first.
    final towns = <String>{
      for (final l in trip.legs) ...[l.baseCity.isEmpty ? l.name : l.baseCity, for (final d in l.dayTrips) d.name],
    }.where((t) => t.isNotEmpty).toList();
    try {
      final data = await ref.read(apiProvider).get('/places/search', query: {
        'query': q,
        'city': towns.firstOrNull ?? trip.city,
        if (trip.country.isNotEmpty) 'country': trip.country,
        if (towns.length > 1) 'areas': towns.skip(1).take(5).join(','),
      });
      if (!mounted || turn != _asked) return;
      setState(() {
        _searching = false;
        _found = [
          for (final r in (data['results'] as List? ?? const []).whereType<Map>())
            if (r['googlePlaceId'] is String && !trip.places.containsKey(r['googlePlaceId']))
              (
                id: r['googlePlaceId'] as String,
                name: '${r['name'] ?? ''}',
                address: '${r['address'] ?? ''}',
                point: switch (r['coordinates']) { {'lat': final num a, 'lng': final num b} => LatLng(a.toDouble(), b.toDouble()), _ => null },
                photo: r['photoName'] as String?,
                kind: r['primaryType'] as String?,
              ),
        ];
      });
    } catch (e) {
      if (!mounted || turn != _asked) return;
      setState(() {
        _searching = false;
        _searchError = sayError(e);
      });
    }
  }

  /// Which town a found place belongs to: the nearest one, or the one its address names. Null when
  /// it can't be told, and then we ask.
  PlaceArea? _areaFor(_Found f, List<PlaceArea> areas) {
    if (areas.length == 1) return areas.first;
    if (f.point != null) {
      (PlaceArea, double)? best;
      for (final a in areas) {
        for (final p in a.places) {
          if (p.point == null) continue;
          final km = kmBetween(f.point!, p.point!);
          if (best == null || km < best.$2) best = (a, km);
        }
      }
      if (best != null && best.$2 < 60) return best.$1;
    }
    final text = f.address.toLowerCase();
    final named = areas.where((a) => a.title.isNotEmpty && text.contains(a.title.toLowerCase())).toList();
    return named.length == 1 ? named.first : null;
  }

  Future<void> _addFound(_Found f, List<PlaceArea> areas) => _work(f.id, () async {
        final area = _areaFor(f, areas) ??
            await showTSheet<PlaceArea>(
              context,
              builder: (context) => TSheet(title: 'Which stop is it near?', subtitle: f.name, children: [
                TCardList(children: [for (final a in areas) TRow(title: a.title, subtitle: daysWords(a.days), icon: TIcons.pin, onTap: () => Navigator.pop(context, a))]),
              ]),
            );
        if (area == null || !mounted) return;
        final home = lastingContext(context), plan = ref.read(planServiceProvider);
        final ok = await tryChange(
          context,
          () => plan.tripCall('POST', trip.id, '/places/from-search', body: {'legId': area.legId, 'placeId': f.id, if (area.areaId != 'base') 'areaId': area.areaId}),
        );
        if (!ok) return;
        if (mounted) setState(() => _found = _found.where((x) => x.id != f.id).toList());
        if (home.mounted) showToast(home, '${f.name} is in your ideas');
      });

  Future<void> _discover(PlaceArea a) => _work('leg-${a.legId}', () async {
        final plan = ref.read(planServiceProvider);
        await tryChange(context, () => plan.tripCall('POST', trip.id, '/places/discover', body: {if (a.legId.isNotEmpty) 'legId': a.legId}));
      });

  // ---- the page ----

  bool _matches(Place p, PlaceArea a, String q) {
    if (_group != null && lookOfPlace(p).group != _group) return false;
    if (_onDay != null && trip.onPlan.containsKey(p.id) != _onDay) return false;
    if (q.isEmpty) return true;
    final look = lookOfPlace(p);
    final text = '${p.name} ${p.address ?? ''} ${p.category ?? ''} ${look.label} ${look.group.label} ${a.title}'.toLowerCase();
    return q.split(RegExp(r'\s+')).every(text.contains);
  }

  /// On the plan first, in the order you'll see them; then what people want, then the best known.
  List<Place> _sorted(List<Place> places) {
    final picked = trip.picked.values.expand((s) => s).toSet();
    final planned = places.where((p) => trip.onPlan.containsKey(p.id)).toList()
      ..sort((a, b) {
        final x = trip.onPlan[a.id]!, y = trip.onPlan[b.id]!;
        return x.day.number != y.day.number ? x.day.number - y.day.number : x.stop.arrival.compareTo(y.stop.arrival);
      });
    double score(Place p) => _votes(p.id).length * 100 + (picked.contains(p.id) ? 50 : 0) + (isFood(p) ? 0 : 40) + fameOf(p);
    final rest = places.where((p) => !trip.onPlan.containsKey(p.id)).toList()..sort((a, b) => score(b).compareTo(score(a)));
    return [...planned, ...rest];
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final me = ref.watch(sessionProvider).user?['id'] as String?;
    final q = _query.text.trim().toLowerCase();
    final filtering = q.isNotEmpty || _group != null || _onDay != null;
    final areas = areasOf(trip);
    final groups = {for (final p in trip.places.values) lookOfPlace(p).group};
    final hasPlan = trip.days.isNotEmpty;
    final fits = {
      if (widget.canEdit && hasPlan)
        for (final i in ref.watch(ideasProvider(trip.id)).valueOrNull ?? const <IdeaFit>[]) i.placeId: i,
    };
    final why = {for (final w in trip.waiting) w.placeId: w.reason};

    // Picked, and not on a day.
    final idle = <(Place, String)>[
      for (final e in trip.picked.entries)
        for (final id in e.value)
          if (trip.places[id] != null && !trip.onPlan.containsKey(id)) (trip.places[id]!, e.key),
    ];

    final resting = {for (final (p, _) in idle) p.id};

    final sections = <Widget>[];
    for (final a in areas) {
      // What's waiting for a day has its own list on top.
      final match = _sorted(a.places.where((p) => _matches(p, a, q) && (filtering || !resting.contains(p.id))).toList());
      if (match.isEmpty && (filtering || a.places.isNotEmpty)) continue;
      final open = filtering || _open.contains('${a.legId}/${a.areaId}');
      var shown = match;
      if (!open && match.length > 6) {
        // Closed, a town shows some of its plan and some ideas.
        final planned = match.where((p) => trip.onPlan.containsKey(p.id)).toList();
        final rest = match.where((p) => !trip.onPlan.containsKey(p.id)).toList();
        final some = planned.take(math.max(4, 6 - rest.length)).toList();
        shown = [...some, ...rest.take(6 - some.length)];
      }
      sections.add(_section(a, match, shown, me, filtering ? 0 : a.places.where((p) => resting.contains(p.id)).length));
    }

    final voters = {for (final v in trip.votes.values) ...v}..remove(me);
    final names = [for (final p in trip.people) if (voters.contains(p.id)) shortName(p, me)];
    final deck = swipeDeck(trip, me);

    return TabScroll(name: 'places-${trip.id}', top: 6, children: [
      Semantics(
        label: 'Search places',
        child: TextField(
          controller: _query,
          onChanged: _typed,
          textInputAction: TextInputAction.search,
          decoration: InputDecoration(
            hintText: 'Search for a place',
            prefixIcon: Padding(padding: const EdgeInsets.only(left: 14, right: 10), child: TIcon(TIcons.search, size: 22, color: c.sub)),
            prefixIconConstraints: const BoxConstraints(),
            suffixIcon: _query.text.isEmpty
                ? null
                : TIconButton(TIcons.close, label: 'Clear the search', iconSize: 18, fg: c.sub, onTap: () {
                    _query.clear();
                    _typed('');
                  }),
          ),
        ),
      ),
      if (groups.length > 1 || hasPlan)
        SideScroll(children: [
          TChip('All', selected: _group == null && _onDay == null, onTap: () => setState(() => _group = _onDay = null)),
          if (hasPlan) ...[
            TChip('Not on a day', selected: _onDay == false, onTap: () => setState(() => _onDay = _onDay == false ? null : false)),
            TChip('On a day', selected: _onDay == true, onTap: () => setState(() => _onDay = _onDay == true ? null : true)),
          ],
          for (final g in PlaceGroup.values)
            if (groups.contains(g)) TChip(g.label, icon: g.icon, selected: _group == g, onTap: () => setState(() => _group = _group == g ? null : g)),
        ]),
      if (!filtering && !hasPlan && widget.canEdit && trip.places.isNotEmpty) PlanMyDays(trip: trip, onPlanned: widget.onPlanned),
      if (!filtering && deck.length > 1)
        Entrance(
          child: _SwipeCard(
            trip: trip,
            photos: deck.where((p) => p.photoName != null).take(2).toList(),
            crew: trip.people.length > 1,
            line: names.isNotEmpty
                ? '${andList(names.length > 4 ? [...names.take(3), '${names.length - 3} more'] : names)} ${names.length == 1 ? 'has' : 'have'} picked. Your turn.'
                : '${deck.length} places to say yes or no to.',
            onTap: () => Navigator.of(context, rootNavigator: true).push(MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => SwipeScreen(tripId: trip.id))),
          ),
        ),
      if (!filtering && idle.isNotEmpty)
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SectionHeader(hasPlan ? 'Picked, no day yet' : 'Picked for the trip', size: 19, subtitle: widget.canEdit ? 'Hold one to drop it on a day' : (hasPlan ? 'They wait here until a day has room' : 'The plan is made from these')),
          const SizedBox(height: 10),
          TCard(
            padding: const EdgeInsets.fromLTRB(12, 4, 6, 4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              for (final (i, (p, leg)) in idle.indexed) ...[
                if (i > 0) const Divider(endIndent: 8),
                PlaceDrag(
                  trip: trip,
                  place: HeldPlace.of(p, legId: leg),
                  enabled: widget.canEdit,
                  child: _IdleRow(
                    trip: trip,
                    place: p,
                    line: fitLine(fits[p.id]) ?? why[p.id] ?? placeLine(trip, p),
                    busy: _working.contains(p.id),
                    onTap: () => showPlaceSheet(context, tripId: trip.id, placeId: p.id),
                    onAdd: widget.canEdit && hasPlan ? () => _add(p, leg) : null,
                    onDrop: widget.canEdit ? () => _drop(p, leg) : null,
                  ),
                ),
              ],
            ]),
          ),
        ]),
      ...sections,
      if (_searching)
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.4)),
          const SizedBox(width: 10),
          Flexible(child: Text('Looking on the map', style: context.sub)),
        ])
      else if (_found.isNotEmpty)
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const SectionHeader('Found on the map', size: 19, subtitle: 'Not in your trip yet'),
          const SizedBox(height: 10),
          TCardList(children: [
            for (final f in _found)
              TRow(
                title: f.name,
                subtitle: f.address.isEmpty ? null : f.address,
                leading: _Thumb(tripId: trip.id, photo: f.photo, group: placeLook(category: f.kind?.replaceAll('_', ' '), name: f.name).group),
                minHeight: 76,
                trailing: TButton('Add', small: true, label: 'Add ${f.name}', busy: _working.contains(f.id), onTap: () => _addFound(f, areas)),
              ),
          ]),
        ])
      else if (_searchError != null)
        QuietNote(_searchError!, icon: TIcons.search, onRetry: () => _typed(_query.text)),
      if (sections.isEmpty && filtering && !_searching && _found.isEmpty)
        TCard(
          padding: const EdgeInsets.all(28),
          child: Column(children: [
            Text('Nothing by that name yet', textAlign: TextAlign.center, style: context.strong),
            Text('Try the area or the kind of place, like “fort”.', textAlign: TextAlign.center, style: context.sub),
          ]),
        ),
    ]);
  }

  Widget _section(PlaceArea a, List<Place> all, List<Place> shown, String? me, int waiting) {
    final c = context.ds;
    final pill = daysWords(a.days);
    final color = a.days.isEmpty ? null : c.day(a.days.first.number);
    final planned = a.places.where((p) => trip.onPlan.containsKey(p.id)).length;
    final more = a.places.length - planned - waiting;
    final key = '${a.legId}/${a.areaId}';
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(
        padding: const EdgeInsets.only(top: 4, bottom: 10),
        child: SectionHeader(
          a.title,
          size: 19,
          subtitle: a.places.isEmpty
              ? (a.areaId == 'base' ? 'No places yet' : 'A day out, no places yet')
              : [if (planned > 0) '$planned on the plan', if (more > 0) '$more ${planned > 0 ? 'more ' : ''}to pick from'].join(', '),
          trailing: pill == null
              ? null
              : Pressable(
                  onTap: () => _openDay(a.days.first),
                  radius: 99,
                  child: Container(
                    constraints: const BoxConstraints(minHeight: Ds.touch, maxWidth: 170),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(99)),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Flexible(child: Text(pill, textAlign: TextAlign.center, style: TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.3, fontWeight: FontWeight.w700, color: c.onDay, fontFeatures: Ds.tabular))),
                    ]),
                  ),
                ),
        ),
      ),
      if (a.places.isEmpty)
        TCard(
          padding: const EdgeInsets.all(20),
          child: Column(children: [
            Text('Nothing picked out here yet', textAlign: TextAlign.center, style: context.strong),
            Text(widget.canEdit ? 'Trippin can find the best of ${a.title}, or search for a place you know.' : 'Places show up here once someone adds them.', textAlign: TextAlign.center, style: context.sub),
            if (widget.canEdit && a.areaId == 'base') ...[
              const SizedBox(height: 12),
              TButton('Find places', small: true, icon: TIcons.spark, busy: _working.contains('leg-${a.legId}'), onTap: () => _discover(a)),
            ],
          ]),
        )
      else
        LayoutBuilder(builder: (context, box) {
          final across = math.max(2, box.maxWidth ~/ 200);
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (var i = 0; i < shown.length; i += across) ...[
              if (i > 0) const SizedBox(height: 12),
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                for (var j = i; j < i + across; j++) ...[
                  if (j > i) const SizedBox(width: 12),
                  Expanded(child: j < shown.length ? _card(shown[j], a.legId, me) : const SizedBox.shrink()),
                ],
              ]),
            ],
          ]);
        }),
      if (shown.length < all.length)
        Padding(
          padding: const EdgeInsets.only(top: 12),
          child: TButton.tonal('See all ${all.length}', small: true, wide: true, label: 'See all ${all.length} in ${a.title}', onTap: () => setState(() => _open.add(key))),
        ),
    ]);
  }

  Widget _card(Place p, String legId, String? me) {
    final on = trip.onPlan[p.id];
    final picked = trip.picked[legId]?.contains(p.id) ?? false;
    final wants = _votes(p.id);
    final add = widget.canEdit && on == null && (trip.days.isNotEmpty || !picked) && (legId.isNotEmpty || trip.days.isNotEmpty);
    return PlaceDrag(
      trip: trip,
      place: HeldPlace.of(p, legId: legId),
      enabled: widget.canEdit,
      child: _PlaceCard(
        trip: trip,
        place: p,
        votes: wants.length,
        mine: wants.contains(me),
        busy: _working.contains(p.id),
        onTap: () => showPlaceSheet(context, tripId: trip.id, placeId: p.id),
        onHeart: () => _heart(p),
        onAdd: add ? () => _add(p, legId) : null,
        picked: picked,
      ),
    );
  }
}

/// The way into swiping, in the look's main colour, with two photos fanned out.
class _SwipeCard extends StatelessWidget {
  const _SwipeCard({required this.trip, required this.photos, required this.crew, required this.line, required this.onTap});
  final TripBundle trip;
  final List<Place> photos;
  final bool crew;
  final String line;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    Widget photo(int i, double left, double top, double turn) => Positioned(
          left: left,
          top: top,
          child: Transform.rotate(
            angle: turn * math.pi / 180,
            child: Container(
              width: 44,
              height: 54,
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10), border: Border.all(color: Colors.white, width: 2)),
              clipBehavior: Clip.antiAlias,
              child: i < photos.length
                  ? PlacePhoto(tripId: trip.id, photoName: photos[i].photoName, group: lookOfPlace(photos[i]).group)
                  : const ColoredBox(color: Color(0xFFFFD43B), child: Center(child: TIcon(TIcons.heart, size: 20, color: Color(0xFF08302C)))),
            ),
          ),
        );
    return Pressable(
      onTap: onTap,
      radius: c.rad,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        decoration: BoxDecoration(color: c.hero, borderRadius: BorderRadius.circular(c.rad)),
        child: Row(children: [
          SizedBox(width: 62, height: 60, child: Stack(clipBehavior: Clip.none, children: [photo(0, 0, 4, -10), photo(1, 18, 2, 8)])),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(crew ? 'Swipe with the crew' : 'Swipe through ideas', style: context.head(17, color: c.onHero)),
              const SizedBox(height: 2),
              Text(line, style: TextStyle(fontFamily: Ds.sans, fontSize: 12.5, height: 1.4, color: c.onHero)),
            ]),
          ),
          const SizedBox(width: 10),
          TIcon(TIcons.next, size: 22, color: c.onHero),
        ]),
      ),
    );
  }
}

/// A place in the two-column grid: photo, name, what it is. The heart is yours, the plus finds it a
/// day, and once it has one the tag says when.
class _PlaceCard extends StatelessWidget {
  const _PlaceCard({required this.trip, required this.place, required this.votes, required this.mine, required this.busy, required this.onTap, required this.onHeart, required this.onAdd, required this.picked});
  final TripBundle trip;
  final Place place;
  final int votes;
  final bool mine, busy, picked;
  final VoidCallback onTap, onHeart;
  final VoidCallback? onAdd;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final on = trip.onPlan[place.id];
    final gem = gemWord(trip, place.id);
    final line = placeLine(trip, place);
    final when = on == null ? null : whenWords(on.day, on.stop);
    const high = 118.0;
    return Stack(children: [
      Pressable(
        onTap: onTap,
        label: [place.name, line, if (when != null) 'on the plan $when', ?gem].join(', '),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: SizedBox(height: high, width: double.infinity, child: PlacePhoto(tripId: trip.id, photoName: place.photoName, group: lookOfPlace(place).group, iconSize: 30)),
          ),
          const SizedBox(height: 7),
          Text(place.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.strong.copyWith(height: 1.25)),
          Text(line, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.sub),
        ]),
      ),
      if (gem != null) Positioned(left: 8, top: 8, child: IgnorePointer(child: ExcludeSemantics(child: Tag(gem, tone: TagTone.gem)))),
      Positioned(right: 2, top: 0, child: _Heart(name: place.name, votes: votes, mine: mine, onTap: onHeart)),
      if (when != null)
        Positioned(
          left: 8,
          right: 8,
          top: 0,
          height: high - 8,
          child: IgnorePointer(
            child: ExcludeSemantics(
              child: Align(
                alignment: Alignment.bottomLeft,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                  decoration: BoxDecoration(color: c.day(on!.day.number), borderRadius: BorderRadius.circular(99)),
                  child: Text('Added to ${dayMark(on.day)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontFamily: Ds.sans, fontSize: 11.5, height: 1.35, fontWeight: FontWeight.w700, color: c.onDay, fontFeatures: Ds.tabular)),
                ),
              ),
            ),
          ),
        )
      else if (onAdd != null)
        Positioned(
          right: 6,
          top: high - Ds.touch - 6,
          child: DecoratedBox(
            decoration: BoxDecoration(shape: BoxShape.circle, color: c.card, boxShadow: c.shade),
            child: busy
                ? const SizedBox(width: Ds.touch, height: Ds.touch, child: Center(child: SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.4))))
                : TIconButton(TIcons.plus, label: trip.days.isEmpty ? 'Pick ${place.name}' : 'Put ${place.name} on its best day', fg: c.link, onTap: onAdd),
          ),
        )
      else if (picked)
        const Positioned(right: 8, top: high - 30, child: IgnorePointer(child: Tag('Picked', tone: TagTone.good, icon: TIcons.check))),
    ]);
  }
}

/// A small heart with how many want to go, in a 44 px target.
class _Heart extends StatelessWidget {
  const _Heart({required this.name, required this.votes, required this.mine, required this.onTap});
  final String name;
  final int votes;
  final bool mine;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final fg = mine ? c.onFill : c.ink;
    return Pressable(
      onTap: onTap,
      label: '${mine ? 'You want to go to' : 'Say you want to go to'} $name${votes > 0 ? ', $votes so far' : ''}',
      selected: mine,
      radius: 22,
      scale: .9,
      child: Container(
        constraints: const BoxConstraints(minWidth: Ds.touch, minHeight: Ds.touch),
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 6),
        child: AnimatedContainer(
          duration: motion(context, Ds.dur),
          height: 30,
          constraints: const BoxConstraints(minWidth: 30),
          padding: EdgeInsets.symmetric(horizontal: votes > 0 ? 8 : 6),
          decoration: BoxDecoration(color: mine ? c.fill : c.card, borderRadius: BorderRadius.circular(99)),
          child: Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
            TIcon(TIcons.heart, size: 16, color: fg),
            if (votes > 0) ...[
              const SizedBox(width: 4),
              Text('$votes', textScaler: TextScaler.noScaling, style: TextStyle(fontFamily: Ds.sans, fontSize: 12, height: 1.2, fontWeight: FontWeight.w700, color: fg, fontFeatures: Ds.tabular)),
            ],
          ]),
        ),
      ),
    );
  }
}

class _Thumb extends StatelessWidget {
  const _Thumb({required this.tripId, required this.photo, required this.group});
  final String tripId;
  final String? photo;
  final PlaceGroup group;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(Ds.rLg),
        child: SizedBox(width: 56, height: 56, child: PlacePhoto(tripId: tripId, photoName: photo, group: group)),
      );
}

/// Something picked that has no day: why, and the two things to do about it.
class _IdleRow extends StatelessWidget {
  const _IdleRow({required this.trip, required this.place, required this.line, required this.busy, required this.onTap, required this.onAdd, required this.onDrop});
  final TripBundle trip;
  final Place place;
  final String line;
  final bool busy;
  final VoidCallback onTap;
  final VoidCallback? onAdd, onDrop;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Row(children: [
      Expanded(
        child: TRow(
          title: place.name,
          subtitle: line,
          leading: _Thumb(tripId: trip.id, photo: place.photoName, group: lookOfPlace(place).group),
          minHeight: 76,
          arrow: false,
          onTap: onTap,
        ),
      ),
      if (busy)
        const SizedBox(width: Ds.touch, height: Ds.touch, child: Center(child: SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.4))))
      else ...[
        if (onDrop != null) TIconButton(TIcons.close, label: 'Take ${place.name} off the list', iconSize: 18, fg: c.sub, onTap: onDrop),
        if (onAdd != null) TIconButton(TIcons.plus, label: 'Put ${place.name} on its best day', bg: c.soft, fg: c.link, onTap: onAdd),
      ],
    ]);
  }
}
