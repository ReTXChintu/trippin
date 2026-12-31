import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../kit/place_photo.dart';
import 'tab_kit.dart';
import 'trip_ideas.dart';

/// A town's stays as the server keeps them, oldest first.
List<Json> rawStays(TripBundle trip, String legId) {
  final leg = (trip.tripJson['legs'] as List? ?? const []).whereType<Map>().where((l) => '${l['id'] ?? ''}' == legId).firstOrNull;
  return [for (final s in (leg?['stays'] as List? ?? const []).whereType<Map>()) (withoutNulls(s) as Map).cast<String, dynamic>()];
}

/// The nights in a town. The day you leave isn't one.
List<String> nightsOf(Leg leg) {
  final out = <String>[];
  if (DateTime.tryParse(leg.startDate) == null) return out;
  for (var d = leg.startDate; d.compareTo(leg.leaves) < 0 && out.length < 90; d = addDays(d, 1)) {
    out.add(d);
  }
  return out;
}

/// The stay that covers a night, if any does.
Stay? bedOn(Leg leg, String night) => leg.stays.where((s) => s.covers(night)).firstOrNull;

List<String> openNights(Leg leg) => [for (final n in nightsOf(leg)) if (bedOn(leg, n) == null) n];

/// The first run of nights with no bed, as check-in and check-out; the whole time there when every
/// night has one.
({String from, String to}) firstGap(Leg leg) {
  final open = openNights(leg);
  if (open.isEmpty) return (from: leg.startDate, to: leg.leaves.compareTo(leg.startDate) > 0 ? leg.leaves : addDays(leg.startDate, 1));
  var end = open.first;
  for (final n in open.skip(1)) {
    if (n != addDays(end, 1)) break;
    end = n;
  }
  return (from: open.first, to: addDays(end, 1));
}

/// Shows [builder] once the trip is there.
class WithTrip extends ConsumerWidget {
  const WithTrip({super.key, required this.tripId, required this.title, required this.builder});
  final String tripId, title;
  final Widget Function(TripBundle trip) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final trip = ref.watch(bundleProvider(tripId));
    if (trip.valueOrNull != null) return builder(trip.value!);
    return TSheet(title: title, children: [
      if (trip.hasError)
        QuietNote(sayError(trip.error!), onRetry: () => ref.invalidate(bundleProvider(tripId)))
      else
        const Padding(padding: EdgeInsets.all(28), child: Center(child: CircularProgressIndicator())),
    ]);
  }
}

/// The form for a place to stay in one town.
Future<void> showAddStay(BuildContext context, {required String tripId, required String legId}) => openStayForm(context, tripId: tripId, legId: legId);

/// [showAddStay], also for changing a stay ([stayId]) or starting from a found place or chosen
/// nights ([start], in the server's words). True when it was saved.
Future<bool> openStayForm(BuildContext context, {required String tripId, required String legId, String? stayId, Json? start}) async =>
    await showTSheet<bool>(
      context,
      builder: (_) => WithTrip(tripId: tripId, title: stayId == null ? 'Add a stay' : 'Your stay', builder: (trip) => _StaySheet(trip: trip, legId: legId, stayId: stayId, start: start)),
    ) ??
    false;

/// Sends a town's whole list of stays: the server keeps exactly what it gets.
Future<void> putStays(PlanService plan, String tripId, String legId, List<Json> stays) =>
    plan.tripCall('PUT', tripId, '/legs/$legId/stays', body: {'stays': [...stays]..sort((a, b) => '${a['checkInDate']}'.compareTo('${b['checkInDate']}'))});

/// Takes a stay off, with an Undo.
Future<bool> removeStay(BuildContext context, PlanService plan, {required TripBundle trip, required String legId, required Json stay}) async {
  final home = lastingContext(context);
  final before = rawStays(trip, legId);
  final ok = await tryChange(context, () => putStays(plan, trip.id, legId, [for (final s in before) if (s['id'] != stay['id']) s]));
  if (ok && home.mounted) showToast(home, '${stay['name']} is off the trip', undo: () => tryChange(home, () => putStays(plan, trip.id, legId, before)));
  return ok;
}

class _StaySheet extends ConsumerStatefulWidget {
  const _StaySheet({required this.trip, required this.legId, this.stayId, this.start});
  final TripBundle trip;
  final String legId;
  final String? stayId;
  final Json? start;

  @override
  ConsumerState<_StaySheet> createState() => _StaySheetState();
}

class _StaySheetState extends ConsumerState<_StaySheet> {
  late String _legId = widget.legId;
  late final Json _stay;
  late final TextEditingController _name, _address, _number, _price, _notes, _link;
  String? _in, _out, _inAt, _outAt;
  bool _busy = false;
  String? _error;

  Timer? _soon;
  int _asked = 0;
  List<Map> _found = const [];

  Leg get _leg => widget.trip.legs.firstWhere((l) => l.id == _legId, orElse: () => widget.trip.legs.first);
  bool get _edit => widget.stayId != null;

  @override
  void initState() {
    super.initState();
    final old = rawStays(widget.trip, _legId).where((s) => s['id'] == widget.stayId).firstOrNull;
    _stay = {...?old, ...?widget.start};
    final gap = firstGap(_leg);
    _in = _stay['checkInDate'] as String? ?? gap.from;
    _out = _stay['checkOutDate'] as String? ?? gap.to;
    _inAt = filled('${_stay['checkInTime'] ?? ''}');
    _outAt = filled('${_stay['checkOutTime'] ?? ''}');
    TextEditingController box(String key) => TextEditingController(text: '${_stay[key] ?? ''}');
    _name = box('name');
    _address = box('address');
    _number = box('confirmationNumber');
    _notes = box('notes');
    _link = box('bookingUrl');
    _price = TextEditingController(text: plainNumber(_stay['pricePerNight'] as num?));
  }

  @override
  void dispose() {
    _soon?.cancel();
    for (final t in [_name, _address, _number, _price, _notes, _link]) {
      t.dispose();
    }
    super.dispose();
  }

  void _typed(String text) {
    _soon?.cancel();
    final turn = ++_asked;
    setState(() => _found = const []);
    final q = text.trim();
    if (q.length < 3) return;
    _soon = Timer(const Duration(milliseconds: 500), () async {
      try {
        final data = await ref.read(apiProvider).get('/places/search', query: {
          'query': q,
          'type': 'hotels',
          'city': _leg.baseCity.isEmpty ? _leg.name : _leg.baseCity,
          if (widget.trip.country.isNotEmpty) 'country': widget.trip.country,
        });
        if (mounted && turn == _asked) setState(() => _found = (data['results'] as List? ?? const []).whereType<Map>().take(5).toList());
      } catch (_) {
        // The name can be typed without it.
      }
    });
  }

  void _pick(Map r) {
    _asked++;
    setState(() {
      _found = const [];
      _name.text = '${r['name'] ?? ''}';
      _address.text = '${r['address'] ?? ''}';
      for (final k in const ['googlePlaceId', 'coordinates', 'rating']) {
        r[k] == null ? _stay.remove(k) : _stay[k] = withoutNulls(r[k]);
      }
    });
    FocusScope.of(context).unfocus();
  }

  Future<void> _save() async {
    final name = filled(_name.text);
    if (name == null) return setState(() => _error = 'What’s the place called?');
    if (_out!.compareTo(_in!) <= 0) return setState(() => _error = 'Check out is after check in.');
    setState(() {
      _busy = true;
      _error = null;
    });
    final price = readNumber(_price.text);
    final stay = <String, dynamic>{
      ..._stay,
      'id': widget.stayId ?? newId(),
      'name': name,
      'address': filled(_address.text),
      'checkInDate': _in,
      'checkOutDate': _out,
      'checkInTime': _inAt,
      'checkOutTime': _outAt,
      'confirmationNumber': filled(_number.text),
      'pricePerNight': price,
      'currency': price == null ? null : (_stay['currency'] ?? widget.trip.tripJson['currency']),
      'bookingUrl': filled(_link.text),
      'notes': filled(_notes.text),
    };
    final home = lastingContext(context), nav = Navigator.of(context), plan = ref.read(planServiceProvider);
    try {
      await putStays(plan, widget.trip.id, _legId, [
        for (final s in rawStays(widget.trip, _legId))
          if (s['id'] != stay['id']) s,
        (withoutNulls(stay) as Map).cast<String, dynamic>(),
      ]);
      if (!mounted) return;
      nav.pop(true);
      if (home.mounted) showToast(home, _edit ? 'Saved' : '$name is in. Days start and end there.');
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = sayError(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final nights = daysBetween(_in!, _out!);
    final legs = widget.trip.legs.where((l) => l.id.isNotEmpty).toList();
    final onMap = _stay['coordinates'] is Map;
    return TSheet(
      title: _edit ? 'Your stay' : 'Add a stay',
      subtitle: 'Days start and end at this door',
      gap: 14,
      footer: TButton('Save', wide: true, busy: _busy, onTap: _save),
      children: [
        if (!_edit && widget.start?['name'] == null && legs.length > 1)
          ChipField<String>(
            'Where?',
            choices: {for (final l in legs) l.id: l.name},
            selected: (id) => id == _legId,
            onTap: (id) => setState(() {
              _legId = id;
              final gap = firstGap(_leg);
              _in = gap.from;
              _out = gap.to;
              _found = const [];
            }),
          ),
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TextBox('Name', controller: _name, placeholder: 'Hotel, homestay or a friend’s place', capitals: TextCapitalization.words, autofocus: !_edit && _name.text.isEmpty, onChanged: _typed),
          if (_found.isNotEmpty) ...[
            const SizedBox(height: 8),
            TCardList(children: [
              for (final r in _found) TRow(title: '${r['name'] ?? ''}', subtitle: filled('${r['address'] ?? ''}'), icon: TIcons.bed, arrow: false, onTap: () => _pick(r)),
            ]),
          ] else if (_name.text.trim().isNotEmpty) ...[
            const SizedBox(height: 6),
            onMap
                ? const Align(alignment: Alignment.centerLeft, child: Tag('On the map', tone: TagTone.good, icon: TIcons.check))
                : Text('Pick it from the list as you type, so your days can start and end at its door.', style: context.sub),
          ],
        ]),
        TwoFields(
          DateBox('Check in', value: _in, from: _leg.startDate, to: _leg.endDate, onChanged: (d) => setState(() {
                _in = d;
                if (_out!.compareTo(d) <= 0) _out = addDays(d, 1);
              })),
          DateBox('Check out', value: _out, from: addDays(_in!, 1), to: addDays(_leg.endDate, 1), onChanged: (d) => setState(() => _out = d)),
        ),
        TwoFields(
          TimeBox('Check in from', value: _inAt, around: 840, onChanged: (t) => setState(() => _inAt = t), onClear: () => setState(() => _inAt = null)),
          TimeBox('Check out by', value: _outAt, around: 660, onChanged: (t) => setState(() => _outAt = t), onClear: () => setState(() => _outAt = null)),
        ),
        TextBox('Address', controller: _address, placeholder: 'To show a driver', lines: 2),
        TwoFields(
          TextBox('Booking number', controller: _number, placeholder: 'Optional', capitals: TextCapitalization.characters),
          TextBox('Price a night', controller: _price, placeholder: 'Optional', keyboard: const TextInputType.numberWithOptions(decimal: true)),
        ),
        if (readNumber(_price.text) case final p? when p > 0 && nights > 1)
          Text('${count(nights, 'night')}, ${money(p * nights, '${_stay['currency'] ?? widget.trip.tripJson['currency'] ?? 'INR'}')} in all', style: context.sub),
        TextBox('Booking link', controller: _link, placeholder: 'Optional', keyboard: TextInputType.url),
        TextBox('Notes', controller: _notes, placeholder: 'Gate code, late check in…', lines: 2),
        TCard(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
          onTap: () async {
            final nav = Navigator.of(context);
            if (await showFindStay(context, tripId: widget.trip.id, legId: _legId, from: _in, to: _out, replaces: widget.stayId) && nav.mounted) nav.pop(true);
          },
          child: const TRow(title: 'Look at other places nearby', subtitle: 'Closest to your days first', icon: TIcons.search, trailing: TIcon(TIcons.next, size: 18)),
        ),
        if (_error != null) SheetError(_error!),
        if (_edit)
          TButton.danger('Remove this stay', wide: true, onTap: _busy
              ? null
              : () async {
                  final nav = Navigator.of(context);
                  setState(() => _busy = true);
                  final ok = await removeStay(context, ref.read(planServiceProvider), trip: widget.trip, legId: _legId, stay: _stay);
                  if (ok && nav.mounted) nav.pop(true);
                  if (mounted) setState(() => _busy = false);
                }),
      ],
    );
  }
}

// ---- finding one ----

/// Places to stay near what's planned in a town. Choosing one opens the form with it filled in.
/// True when one was saved.
Future<bool> showFindStay(BuildContext context, {required String tripId, required String legId, String? from, String? to, String? replaces}) async =>
    await showTSheet<bool>(
      context,
      builder: (_) => WithTrip(tripId: tripId, title: 'Find a stay', builder: (trip) => _FindSheet(trip: trip, legId: legId, from: from, to: to, replaces: replaces)),
    ) ??
    false;

class _FindSheet extends ConsumerStatefulWidget {
  const _FindSheet({required this.trip, required this.legId, this.from, this.to, this.replaces});
  final TripBundle trip;
  final String legId;
  final String? from, to, replaces;

  @override
  ConsumerState<_FindSheet> createState() => _FindSheetState();
}

class _FindSheetState extends ConsumerState<_FindSheet> {
  late final Leg _leg = widget.trip.legs.firstWhere((l) => l.id == widget.legId, orElse: () => widget.trip.legs.first);
  late final String _from = widget.from ?? firstGap(_leg).from, _to = widget.to ?? firstGap(_leg).to;
  final _query = TextEditingController();
  late Future<List<Map>> _found = _look();

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  Future<List<Map>> _look() async {
    final data = await ref.read(apiProvider).post('/trips/${widget.trip.id}/legs/${widget.legId}/hotels/search', body: {
      'query': ?filled(_query.text),
      'checkInDate': _from,
      'checkOutDate': _to,
    });
    return (data['hotels'] as List? ?? const []).whereType<Map>().toList();
  }

  void _again() => setState(() => _found = _look());

  Future<void> _choose(Map h) async {
    final nav = Navigator.of(context);
    final saved = await openStayForm(context, tripId: widget.trip.id, legId: widget.legId, stayId: widget.replaces, start: {
      for (final k in const ['name', 'address', 'googlePlaceId', 'coordinates', 'rating', 'bookingUrl'])
        if (h[k] != null) k: withoutNulls(h[k]),
      'checkInDate': _from,
      'checkOutDate': _to,
    });
    if (saved && nav.mounted) nav.pop(true);
  }

  String _line(Map h) {
    final min = (h['avgMinutesToPlaces'] as num?)?.round(), rating = (h['rating'] as num?)?.toDouble();
    return [if (min != null) 'About $min min to your places', if (rating != null) 'rated ${rating.toStringAsFixed(1)}'].join(', ');
  }

  @override
  Widget build(BuildContext context) => TSheet(
        title: 'Stay near ${_leg.name}',
        subtitle: 'Closest to your days first. ${dayWords(_from)} to ${dayWords(_to)}',
        children: [
          TextField(
            controller: _query,
            textInputAction: TextInputAction.search,
            onSubmitted: (_) => _again(),
            decoration: InputDecoration(
              hintText: 'Beach huts, homestay, pool…',
              prefixIcon: Padding(padding: const EdgeInsets.only(left: 14, right: 10), child: TIcon(TIcons.search, size: 22, color: context.ds.sub)),
              prefixIconConstraints: const BoxConstraints(),
            ),
          ),
          FutureBuilder<List<Map>>(
            future: _found,
            builder: (context, s) {
              if (s.connectionState != ConnectionState.done) {
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: 36),
                  child: Column(children: [const CircularProgressIndicator(), const SizedBox(height: 14), Text('Looking near your days', style: context.sub)]),
                );
              }
              if (s.hasError) return QuietNote(sayError(s.error!), icon: TIcons.warn, onRetry: _again);
              final hotels = s.data!;
              if (hotels.isEmpty) return const EmptyState(mark: TIcons.bed, title: 'Nothing found', text: 'Try other words, like “homestay” or “hostel”.');
              return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                for (final (i, h) in hotels.indexed) ...[
                  if (i > 0) const SizedBox(height: 10),
                  TCard(
                    padding: const EdgeInsets.fromLTRB(14, 4, 14, 4),
                    child: Row(children: [
                      Expanded(
                        child: TRow(
                          title: '${h['name'] ?? ''}',
                          subtitle: filled(_line(h)) ?? filled('${h['address'] ?? ''}'),
                          minHeight: 80,
                          arrow: false,
                          onTap: () => _choose(h),
                          leading: ClipRRect(
                            borderRadius: BorderRadius.circular(Ds.rLg),
                            child: SizedBox(
                              width: 58,
                              height: 58,
                              child: PlacePhoto(tripId: widget.trip.id, photoName: Uri.tryParse('${h['photoUrl'] ?? ''}')?.queryParameters['name'], icon: TIcons.bed),
                            ),
                          ),
                        ),
                      ),
                      if (h['bookingUrl'] is String)
                        TLink('Prices', onTap: () => launchUrl(Uri.parse(h['bookingUrl'] as String), mode: LaunchMode.externalApplication)),
                    ]),
                  ),
                ],
              ]);
            },
          ),
        ],
      );
}

/// "Palolem": the town a stay's days are in, for showing beside it.
String legNameOf(TripBundle trip, String legId) => trip.legs.where((l) => l.id == legId).firstOrNull?.name ?? trip.city;

/// The colour a town has everywhere on this tab: its first day's.
Color legColor(BuildContext context, TripBundle trip, Leg leg) =>
    context.ds.day(trip.days.where((d) => d.legId == leg.id).firstOrNull?.number ?? trip.legs.indexOf(leg) + 1);

/// "Sun 24, Mon 25 and Tue 26", or "5 nights" when that's too many to name.
String nightWords(List<String> nights) => nights.length > 3 ? count(nights.length, 'night') : andList([for (final n in nights) '${weekday(n)} ${DateTime.parse(n).day}']);
