import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../data/models.dart';
import '../../../data/plan.dart' as plan;
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import 'add_stay.dart';
import 'tab_kit.dart';

/// What can be booked, in the server's words and ours.
const bookingKinds = <String, ({String label, TIconData icon})>{
  'flight': (label: 'Flight', icon: TIcons.plane),
  'train': (label: 'Train', icon: TIcons.route),
  'bus': (label: 'Bus', icon: TIcons.cab),
  'car': (label: 'Car', icon: TIcons.cab),
  'ferry': (label: 'Boat', icon: TIcons.boat),
  'restaurant': (label: 'Table', icon: TIcons.eat),
  'tour': (label: 'Tour', icon: TIcons.nav),
  'ticket': (label: 'Ticket', icon: TIcons.ticket),
  'other': (label: 'Something else', icon: TIcons.note),
};
const travelKinds = {'flight', 'train', 'bus', 'car', 'ferry'};
const _outKinds = {'restaurant', 'tour', 'ticket'};

/// A journey between two towns of the trip.
typedef Hop = ({String id, String date, String from, String to});

/// The trip's journeys from town to town, in order.
List<Hop> hopsOf(TripBundle trip) {
  String town(dynamic id) => trip.legs.where((l) => l.id == id).firstOrNull?.name ?? '';
  return [
    for (final t in (trip.tripJson['transfers'] as List? ?? const []).whereType<Map>())
      if ('${t['id'] ?? ''}'.isNotEmpty && town(t['toLegId']).isNotEmpty)
        (id: '${t['id']}', date: '${t['date'] ?? ''}'.split('T').first, from: town(t['fromLegId']), to: town(t['toLegId'])),
  ]..sort((a, b) => a.date.compareTo(b.date));
}

/// Adds a booking, or changes one ([edit]). [hopId] starts with a journey between two towns.
Future<void> showAddBooking(BuildContext context, {required String tripId, Booking? edit, String? hopId}) => showTSheet<void>(
      context,
      builder: (_) => WithTrip(tripId: tripId, title: edit == null ? 'Add a booking' : 'Your booking', builder: (trip) => _BookingSheet(trip: trip, edit: edit, hopId: hopId)),
    );

/// Takes a booking off, with an Undo.
Future<bool> removeBooking(BuildContext context, PlanService service, {required String tripId, required Booking booking}) async {
  final home = lastingContext(context);
  final ok = await tryChange(context, () => service.tripCall('DELETE', tripId, '/bookings/${booking.id}'));
  if (ok && home.mounted) {
    showToast(home, '${booking.title} is off the trip', undo: () => tryChange(home, () => service.tripCall('POST', tripId, '/bookings', body: bookingBody(booking.raw))));
  }
  return ok;
}

/// A booking the way the server takes it.
Json bookingBody(Json raw) => {
      for (final e in raw.entries)
        if (e.key != 'id' && e.key != '_id' && e.value != null && e.value != '') e.key: withoutNulls(e.value),
    };

class _BookingSheet extends ConsumerStatefulWidget {
  const _BookingSheet({required this.trip, this.edit, this.hopId});
  final TripBundle trip;
  final Booking? edit;
  final String? hopId;

  @override
  ConsumerState<_BookingSheet> createState() => _BookingSheetState();
}

class _BookingSheetState extends ConsumerState<_BookingSheet> {
  late final Json _raw = widget.edit?.raw ?? const {};
  late final List<Hop> _hops = hopsOf(widget.trip);

  /// Null while choosing what to add.
  String? _kind;
  String? _hop, _day, _time, _endDay, _endTime;
  late final TextEditingController _title, _with, _from, _to, _number, _cost, _link, _notes;
  bool _busy = false;
  String? _error;

  bool get _edit => widget.edit != null;
  bool get _travel => travelKinds.contains(_kind);

  @override
  void initState() {
    super.initState();
    TextEditingController box(String key) => TextEditingController(text: '${_raw[key] ?? ''}');
    _title = box('title');
    _with = box('provider');
    _from = box('fromPlace');
    _to = box('toPlace');
    _number = box('confirmationNumber');
    _link = box('url');
    _notes = box('notes');
    _cost = TextEditingController(text: plainNumber(_raw['cost'] as num?));
    _kind = widget.edit?.type;
    if (_kind != null && !bookingKinds.containsKey(_kind)) _kind = 'other';
    _day = widget.edit?.startDate;
    _time = widget.edit?.startTime;
    _endDay = filled('${_raw['endDate'] ?? ''}');
    _endTime = filled('${_raw['endTime'] ?? ''}');
    _hop = filled('${_raw['transferId'] ?? ''}');
    final start = _hops.where((h) => h.id == widget.hopId).firstOrNull;
    if (start != null) {
      _kind = 'train';
      _takeHop(start);
    }
  }

  void _takeHop(Hop h) {
    _hop = h.id;
    _day = h.date;
    if (_from.text.trim().isEmpty) _from.text = h.from;
    if (_to.text.trim().isEmpty) _to.text = h.to;
  }

  @override
  void dispose() {
    for (final t in [_title, _with, _from, _to, _number, _cost, _link, _notes]) {
      t.dispose();
    }
    super.dispose();
  }

  String get _name {
    final typed = filled(_title.text);
    if (typed != null) return typed;
    final from = filled(_from.text), to = filled(_to.text);
    if (_travel && from != null && to != null) return '$from to $to';
    if (_travel && to != null) return '${bookingKinds[_kind]!.label} to $to';
    return '';
  }

  Future<void> _save() async {
    final name = _name;
    String? wrong;
    if (name.isEmpty) {
      wrong = _travel ? 'Say where it goes, or give it a name.' : 'Give it a name first.';
    } else if (_day == null) {
      wrong = 'Which day is it?';
    } else if (_endDay != null && _endDay!.compareTo(_day!) < 0) {
      wrong = 'It can’t end before it starts.';
    } else if (_endTime != null && _time != null && (_endDay ?? _day) == _day && plan.minutesOf(_endTime)! < plan.minutesOf(_time)!) {
      wrong = 'It gets in before it leaves. Is that the next day?';
    }
    if (wrong != null) return setState(() => _error = wrong);
    setState(() {
      _busy = true;
      _error = null;
    });
    final cost = readNumber(_cost.text);
    final body = bookingBody({
      ..._raw,
      'type': _kind,
      'title': name.length > 120 ? name.substring(0, 120) : name,
      'provider': filled(_with.text),
      'confirmationNumber': filled(_number.text),
      'startDate': _day,
      'startTime': _time,
      'endDate': _endDay,
      'endTime': _endTime,
      'fromPlace': _travel ? filled(_from.text) : null,
      'toPlace': _travel ? filled(_to.text) : null,
      'transferId': _travel ? _hop : null,
      'cost': cost,
      'currency': cost == null ? null : (_raw['currency'] ?? widget.trip.tripJson['currency']),
      'url': filled(_link.text),
      'notes': filled(_notes.text),
    });
    final home = lastingContext(context), nav = Navigator.of(context), service = ref.read(planServiceProvider);
    try {
      _edit
          ? await service.tripCall('PUT', widget.trip.id, '/bookings/${widget.edit!.id}', body: body)
          : await service.tripCall('POST', widget.trip.id, '/bookings', body: body);
      if (!mounted) return;
      nav.pop();
      if (home.mounted) showToast(home, body['transferId'] != null && _time != null ? 'Saved. That day now follows these times' : (_edit ? 'Saved' : '$name is booked in'));
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = sayError(e);
        });
      }
    }
  }

  Future<void> _addStay() async {
    final towns = widget.trip.legs.where((l) => l.id.isNotEmpty);
    final leg = towns.where((l) => openNights(l).isNotEmpty).firstOrNull ?? towns.firstOrNull;
    if (leg == null) return;
    final nav = Navigator.of(context);
    if (await openStayForm(context, tripId: widget.trip.id, legId: leg.id) && nav.mounted) nav.pop();
  }

  @override
  Widget build(BuildContext context) => _kind == null ? _choose() : _form();

  Widget _choose() {
    Widget way(TIconData icon, String title, String line, VoidCallback onTap) =>
        TCard(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4), onTap: onTap, child: TRow(title: title, subtitle: line, icon: icon, trailing: const TIcon(TIcons.next, size: 18)));
    return TSheet(title: 'Add a booking', subtitle: 'Times go straight into the plan', children: [
      way(TIcons.plane, 'Flight or train', 'Bus, car and boat too', () => setState(() => _kind = 'flight')),
      if (widget.trip.legs.any((l) => l.id.isNotEmpty)) way(TIcons.bed, 'A place to stay', 'Days start and end at its door', _addStay),
      way(TIcons.eat, 'A table or a ticket', 'Restaurant, tour, show', () => setState(() => _kind = 'restaurant')),
      way(TIcons.note, 'Something else', 'Type it in', () => setState(() => _kind = 'other')),
    ]);
  }

  Widget _form() {
    final trip = widget.trip;
    final kinds = _travel ? travelKinds : (_outKinds.contains(_kind) ? _outKinds : (_edit ? {'other', ..._outKinds} : {'other'}));
    // Travel can start before the trip and end after it.
    final from = trip.startDate.isEmpty ? null : addDays(trip.startDate, -60), to = trip.endDate.isEmpty ? null : addDays(trip.endDate, 60);
    final day = DateBox(_travel ? 'Leaves on' : 'Day', value: _day, from: from, to: to, around: trip.startDate, onChanged: (d) => setState(() {
          _day = d;
          if (_endDay != null && _endDay!.compareTo(d) < 0) _endDay = d;
          // A journey on the day you change towns is most likely that one.
          if (_travel && _hop == null) _hop = _hops.where((h) => h.date == d).firstOrNull?.id;
        }));
    final time = TimeBox(_travel ? 'At' : 'Time', value: _time, around: _kind == 'restaurant' ? 1200 : 540, onChanged: (t) => setState(() => _time = t), onClear: () => setState(() => _time = null));
    return TSheet(
      title: _edit ? 'Your booking' : (_travel ? 'How are you getting there?' : 'Add a booking'),
      subtitle: 'Times go straight into the plan',
      gap: 14,
      footer: TButton('Save', wide: true, busy: _busy, onTap: _save),
      children: [
        if (kinds.length > 1)
          ChipField<String>(
            'What is it?',
            choices: {for (final k in kinds) k: bookingKinds[k]!.label},
            icons: {for (final k in kinds) k: bookingKinds[k]!.icon},
            selected: (k) => k == _kind,
            onTap: (k) => setState(() => _kind = k),
          ),
        if (_travel && _hops.isNotEmpty)
          ChipField<String>(
            'Which journey?',
            hint: _hop == null ? null : 'That day’s plan starts once you’re there.',
            choices: {for (final h in _hops) h.id: '${h.from} to ${h.to}', '': 'Getting there or home'},
            selected: (id) => id == (_hop ?? ''),
            onTap: (id) => setState(() => id.isEmpty ? _hop = null : _takeHop(_hops.firstWhere((h) => h.id == id))),
          ),
        if (!_travel) TextBox('Name', controller: _title, placeholder: _kind == 'restaurant' ? 'Martin’s Corner' : (_kind == 'other' ? 'Scooter, spa, a friend’s dinner…' : 'Sunset cruise'), max: 120, capitals: TextCapitalization.words),
        if (_travel) ...[
          TwoFields(
            TextBox('From', controller: _from, placeholder: 'Bengaluru', max: 120, capitals: TextCapitalization.words),
            TextBox('To', controller: _to, placeholder: trip.city, max: 120, capitals: TextCapitalization.words),
          ),
          TextBox(_kind == 'flight' ? 'Flight number' : (_kind == 'train' ? 'Train number' : 'Name'), controller: _title, placeholder: _kind == 'flight' ? '6E 5324' : 'Optional', max: 120, capitals: TextCapitalization.characters),
        ],
        TwoFields(day, time),
        if (_travel || _endTime != null || _endDay != null || _kind == 'other' || _kind == 'tour')
          TwoFields(
            DateBox(_travel ? 'Arrives on' : 'Ends on', value: _endDay ?? _day, from: _day ?? from, to: to, around: _day, onChanged: (d) => setState(() => _endDay = d)),
            TimeBox('At', value: _endTime, around: 720, onChanged: (t) => setState(() => _endTime = t), onClear: () => setState(() => _endTime = null)),
          ),
        TwoFields(
          TextBox('Booking number', controller: _number, placeholder: 'Optional', max: 60, capitals: TextCapitalization.characters),
          TextBox('Cost', controller: _cost, placeholder: 'Optional', keyboard: const TextInputType.numberWithOptions(decimal: true)),
        ),
        TextBox('Booked with', controller: _with, placeholder: 'Optional', max: 80, capitals: TextCapitalization.words),
        TextBox('Link', controller: _link, placeholder: 'Optional', keyboard: TextInputType.url, max: 500),
        TextBox('Notes', controller: _notes, placeholder: 'Seats, terminal, who has the tickets…', lines: 2, max: 2000),
        if (_error != null) SheetError(_error!),
        if (_edit)
          TButton.danger('Remove this booking', wide: true, onTap: _busy
              ? null
              : () async {
                  final nav = Navigator.of(context);
                  setState(() => _busy = true);
                  final ok = await removeBooking(context, ref.read(planServiceProvider), tripId: trip.id, booking: widget.edit!);
                  if (ok && nav.mounted) nav.pop();
                  if (mounted) setState(() => _busy = false);
                }),
      ],
    );
  }
}

/// "₹1,200" for a booking's cost, in its own currency.
String? costOf(Json raw, String currency) => raw['cost'] is num && (raw['cost'] as num) > 0 ? money(raw['cost'] as num, '${raw['currency'] ?? currency}') : null;
