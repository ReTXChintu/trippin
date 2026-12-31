import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../kit/place_photo.dart';
import 'tab_kit.dart';
import 'trip_ideas.dart';

/// The sights still open for you to say yes or no to: nothing you've already said yes to, nothing
/// that's on the plan. What the others want comes first.
List<Place> swipeDeck(TripBundle trip, String? me) {
  final deck = [
    for (final p in trip.places.values)
      if (p.name.isNotEmpty && !isFood(p) && !trip.onPlan.containsKey(p.id) && !(trip.votes[p.id] ?? const []).contains(me)) p,
  ];
  int others(Place p) => (trip.votes[p.id] ?? const []).length;
  deck.sort((a, b) => others(a) != others(b) ? others(b) - others(a) : fameOf(b).compareTo(fameOf(a)));
  return deck.take(20).toList();
}

/// "Would you go?": one place at a time. Swipe right or tap the heart for yes, left or the cross to
/// skip. A yes is a vote everyone on the trip sees.
class SwipeScreen extends ConsumerStatefulWidget {
  const SwipeScreen({super.key, required this.tripId});
  final String tripId;

  @override
  ConsumerState<SwipeScreen> createState() => _SwipeScreenState();
}

class _SwipeScreenState extends ConsumerState<SwipeScreen> with SingleTickerProviderStateMixin {
  late final _fly = AnimationController(vsync: this, duration: const Duration(milliseconds: 230))..addListener(() => setState(() {}));

  /// Dealt once, so answers coming back don't shuffle the cards under your finger.
  List<Place>? _deck;
  int _at = 0;
  double _x = 0, _from = 0, _to = 0;
  bool _leaving = false;
  final _yes = <String>{};
  final _adding = <String>{};
  final _line = ChangeLine();

  @override
  void dispose() {
    _fly.dispose();
    super.dispose();
  }

  double get _shift => _fly.isAnimating ? _from + (_to - _from) * Curves.easeOut.transform(_fly.value) : _x;

  Future<void> _answer(bool yes) async {
    if (_leaving || _deck == null || _at >= _deck!.length) return;
    _leaving = true;
    final place = _deck![_at];
    if (!reduceMotion(context)) {
      _from = _x;
      _to = (yes ? 1 : -1) * MediaQuery.sizeOf(context).width * 1.25;
      await _fly.forward(from: 0);
    }
    if (!mounted) return;
    setState(() {
      _x = 0;
      _at++;
      _leaving = false;
      if (yes) _yes.add(place.id);
    });
    if (yes) {
      final plan = ref.read(planServiceProvider);
      final ok = await _line.send(context, () => plan.tripCall('POST', widget.tripId, '/votes', body: {'placeId': place.id, 'voted': true}));
      if (mounted && !ok) setState(() => _yes.remove(place.id));
    }
  }

  Future<void> _letGo() async {
    if (_leaving) return;
    if (_x.abs() > 95) return _answer(_x > 0);
    if (reduceMotion(context)) return setState(() => _x = 0);
    _from = _x;
    _to = 0;
    _x = 0;
    await _fly.forward(from: 0);
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(bundleProvider(widget.tripId));
    final trip = async.valueOrNull;
    final me = ref.watch(sessionProvider).user?['id'] as String?;
    if (trip != null) _deck ??= swipeDeck(trip, me);
    final deck = _deck ?? const <Place>[];
    final done = trip != null && _at >= deck.length;

    return Scaffold(
      body: SafeArea(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 4, 0),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Semantics(header: true, child: Text('Would you go?', style: context.head(22))),
                  if (!done && deck.isNotEmpty) Semantics(liveRegion: true, child: Text('${_at + 1} of ${deck.length}', style: context.sub)),
                ]),
              ),
              TIconButton(TIcons.close, label: 'Close', onTap: () => Navigator.of(context).maybePop()),
            ]),
          ),
          if (trip == null)
            Expanded(
              child: async.hasError
                  ? EmptyState(
                      mark: TIcons.wifioff,
                      title: 'Can’t open this trip',
                      text: sayError(async.error!),
                      action: TButton.tonal('Try again', onTap: () => ref.invalidate(bundleProvider(widget.tripId))),
                    )
                  : const Center(child: CircularProgressIndicator()),
            )
          else if (done)
            Expanded(child: _results(trip, me, deck))
          else ...[
            Expanded(child: _cards(trip, me, deck)),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 18, 16, 26),
              child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                _Round(TIcons.close, label: 'Skip it', onTap: () => _answer(false)),
                const SizedBox(width: 22),
                _Round(TIcons.heart, label: 'Yes please', main: true, onTap: () => _answer(true)),
              ]),
            ),
          ],
        ]),
      ),
    );
  }

  Widget _cards(TripBundle trip, String? me, List<Place> deck) {
    final c = context.ds;
    final x = _shift;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
      child: Stack(clipBehavior: Clip.none, children: [
        Positioned(
          left: 14,
          right: 14,
          top: 10,
          bottom: -8,
          child: DecoratedBox(decoration: BoxDecoration(color: c.soft, borderRadius: BorderRadius.circular(Ds.rSheet))),
        ),
        if (_at + 1 < deck.length && x != 0)
          Positioned.fill(bottom: 10, child: ExcludeSemantics(child: _FaceCard(key: ValueKey(deck[_at + 1].id), trip: trip, place: deck[_at + 1], me: me))),
        Positioned.fill(
          bottom: 10,
          child: GestureDetector(
            onHorizontalDragUpdate: (d) => _leaving ? null : setState(() => _x += d.delta.dx),
            onHorizontalDragEnd: (_) => _letGo(),
            onHorizontalDragCancel: _letGo,
            child: Transform.translate(
              offset: Offset(x, 0),
              child: Transform.rotate(
                angle: x / 22 * math.pi / 180,
                child: _FaceCard(key: ValueKey(deck[_at].id), trip: trip, place: deck[_at], me: me, yes: (x / 90).clamp(0.0, 1.0), no: (-x / 90).clamp(0.0, 1.0)),
              ),
            ),
          ),
        ),
      ]),
    );
  }

  Widget _results(TripBundle trip, String? me, List<Place> deck) {
    final canEdit = trip.roleOf(me) != 'viewer';
    final crew = trip.people.length > 1;
    int votes(String id) => {...trip.votes[id] ?? const <String>[], if (_yes.contains(id)) me ?? ''}.length;
    final wanted = [for (final p in trip.places.values) if (votes(p.id) > 0 && !isFood(p) && (!trip.onPlan.containsKey(p.id) || _yes.contains(p.id))) p]
      ..sort((a, b) => votes(a.id) != votes(b.id) ? votes(b.id) - votes(a.id) : fameOf(b).compareTo(fameOf(a)));
    final shown = wanted.take(8).toList();
    final fits = canEdit && trip.days.isNotEmpty ? ref.watch(ideasProvider(trip.id)).valueOrNull ?? const [] : const [];

    return TabScroll(children: [
      Entrance(
        child: TCard(
          padding: const EdgeInsets.all(22),
          child: Column(children: [
            Text(shown.isEmpty ? 'Nothing picked yet' : (crew ? 'The crew has picked' : 'You have picked'), textAlign: TextAlign.center, style: context.head(24)),
            const SizedBox(height: 2),
            Text(
              shown.isEmpty
                  ? 'Say yes to a few and they show up here.'
                  : trip.days.isEmpty
                      ? 'The plan can start from these.'
                      : canEdit
                          ? 'Trippin found the best day for each.'
                          : 'Someone who can edit can put these on a day.',
              textAlign: TextAlign.center,
              style: context.sub,
            ),
          ]),
        ),
      ),
      for (final (i, p) in shown.indexed)
        Entrance(
          index: i + 1,
          child: TCard(
            child: Row(children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: SizedBox(width: 62, height: 62, child: PlacePhoto(tripId: trip.id, photoName: p.photoName, group: lookOfPlace(p).group)),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(p.name, style: context.strong),
                  Text(
                    [
                      if (crew) '${votes(p.id)} of ${trip.people.length} say yes',
                      if (trip.onPlan[p.id] case final on?)
                        'on ${whenWords(on.day, on.stop)}'
                      else
                        ?fitLine(fits.where((f) => f.placeId == p.id).firstOrNull),
                    ].join('. ').capital,
                    style: context.sub,
                  ),
                ]),
              ),
              if (canEdit && trip.days.isNotEmpty && !trip.onPlan.containsKey(p.id)) ...[
                const SizedBox(width: 10),
                TButton(
                  'Add',
                  small: true,
                  label: 'Put ${p.name} on its best day',
                  busy: _adding.contains(p.id),
                  onTap: () async {
                    setState(() => _adding.add(p.id));
                    await putOnBestDay(context, ref, tripId: trip.id, place: p);
                    if (mounted) setState(() => _adding.remove(p.id));
                  },
                ),
              ],
            ]),
          ),
        ),
      TButton.tonal('Back to places', wide: true, onTap: () => Navigator.of(context).maybePop()),
    ]);
  }
}

extension on String {
  String get capital => isEmpty ? this : this[0].toUpperCase() + substring(1);
}

/// One place, full of its photo, with the stamps that show as it leans.
class _FaceCard extends StatelessWidget {
  const _FaceCard({super.key, required this.trip, required this.place, required this.me, this.yes = 0, this.no = 0});
  final TripBundle trip;
  final Place place;
  final String? me;
  final double yes, no;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final fans = wantedBy(trip, trip.votes[place.id] ?? const [], me).where((p) => p.id != me).toList();
    final line = place.description != null && place.description!.length <= 90 ? place.description! : placeLine(trip, place);
    Widget stamp(String text, Color bg, Color fg, double turn, double opacity) => ExcludeSemantics(
          child: Opacity(
            opacity: opacity,
            child: Transform.rotate(
              angle: turn * math.pi / 180,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14)),
                child: Text(text, style: context.head(24, color: fg)),
              ),
            ),
          ),
        );
    return DecoratedBox(
      decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(Ds.rSheet), boxShadow: c.shade),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(Ds.rSheet),
        child: Stack(fit: StackFit.expand, children: [
          PlacePhoto(tripId: trip.id, photoName: place.photoName, group: lookOfPlace(place).group, iconSize: 72),
          const DecoratedBox(
            decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, stops: [.45, 1], colors: [Color(0x00041816), Color(0xDB041816)])),
          ),
          Positioned(left: 20, top: 22, child: stamp('Yes please', const Color(0xFFD8F3E3), const Color(0xFF0B5A3A), -10, yes)),
          Positioned(right: 20, top: 22, child: stamp('Skip it', Colors.white, const Color(0xFF08302C), 10, no)),
          Positioned(
            left: 20,
            right: 20,
            bottom: 18,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(place.name, maxLines: 3, overflow: TextOverflow.ellipsis, style: context.head(30, color: Colors.white)),
              const SizedBox(height: 4),
              Text(line, maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(fontFamily: Ds.sans, fontSize: 14, height: 1.45, color: Colors.white)),
              if (fans.isNotEmpty) ...[
                const SizedBox(height: 10),
                Row(children: [
                  AvatarStack(people: faces(fans), ring: Colors.white),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      fans.length == 1 ? '${shortName(fans.first, me)} says yes' : '${fans.length} of the crew say yes',
                      style: const TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.4, fontWeight: FontWeight.w700, color: Colors.white),
                    ),
                  ),
                ]),
              ],
            ]),
          ),
        ]),
      ),
    );
  }
}

/// The two big answers under the card.
class _Round extends StatelessWidget {
  const _Round(this.icon, {required this.label, required this.onTap, this.main = false});
  final TIconData icon;
  final String label;
  final VoidCallback onTap;
  final bool main;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Pressable(
      onTap: onTap,
      label: label,
      radius: 33,
      scale: .92,
      child: Container(
        width: 66,
        height: 66,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: main ? c.fill : c.card, border: main ? null : Border.all(color: c.line, width: 2)),
        child: TIcon(icon, size: 26, color: main ? c.onFill : c.ink),
      ),
    );
  }
}
