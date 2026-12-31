import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import 'tab_kit.dart';
import 'trip_form.dart';

const _pace = {'Relaxed': 'Easy', 'Balanced': 'Balanced', 'Fast Paced': 'Packed'};
const _ways = {'Cab': 'Cabs', 'Self Drive': 'Own car', 'Bike': 'Scooter', 'Walking': 'Walking', 'Public Transport': 'Bus and metro'};
const _wayIcons = {'Cab': TIcons.cab, 'Self Drive': TIcons.key, 'Bike': TIcons.move, 'Walking': TIcons.walk, 'Public Transport': TIcons.route};
const _spending = {'budget': 'Careful', 'moderate': 'Comfortable', 'luxury': 'Treat ourselves'};
const _loves = ['History', 'Culture', 'Temples', 'Food', 'Nature', 'Adventure', 'Photography', 'Shopping', 'Nightlife', 'Architecture', 'Spiritual', 'Museums', 'Wildlife', 'Forts', 'Lakes', 'Cafes'];

/// The trip's name, dates, towns and taste; the copy on this phone; leaving or deleting it.
class TripSettingsScreen extends ConsumerWidget {
  const TripSettingsScreen({super.key, required this.tripId});
  final String tripId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(bundleProvider(tripId));
    final trip = async.valueOrNull;
    if (trip != null) return _Settings(key: ValueKey(trip.id), trip: trip);
    return Scaffold(
      appBar: AppBar(leading: const _Back(), title: const Text('Trip settings')),
      body: async.hasError
          ? EmptyState(
              mark: TIcons.wifioff,
              title: 'Can’t open this trip',
              text: sayError(async.error!),
              action: TButton.tonal('Try again', onTap: () => ref.invalidate(bundleProvider(tripId))),
            )
          : const Center(child: CircularProgressIndicator()),
    );
  }
}

class _Back extends StatelessWidget {
  const _Back();

  @override
  Widget build(BuildContext context) => Center(child: TIconButton(TIcons.back, label: 'Back', onTap: () => Navigator.of(context).maybePop()));
}

class _Settings extends ConsumerStatefulWidget {
  const _Settings({super.key, required this.trip});
  final TripBundle trip;

  @override
  ConsumerState<_Settings> createState() => _SettingsState();
}

class _SettingsState extends ConsumerState<_Settings> {
  late Json _form;
  late String _before;
  late final TextEditingController _title, _must, _skip, _notes, _budget;
  final _lost = <String>{};
  bool _busy = false;

  /// What the days are worked out from: when this changes, the plan may not fit any more.
  static const _planned = ['startDate', 'endDate', 'dailyStartTime', 'dailyEndTime', 'transportationMode', 'travelStyle'];
  late String _daysBefore;

  @override
  void initState() {
    super.initState();
    _form = tripForm(widget.trip.tripJson);
    String lines(String key) => (_form[key] as List).join('\n');
    _title = TextEditingController(text: '${_form['title'] ?? ''}');
    _must = TextEditingController(text: lines('mustVisitPlaces'));
    _skip = TextEditingController(text: lines('excludedPlaces'));
    _notes = TextEditingController(text: '${_form['notes'] ?? ''}');
    final budget = _form['budgetAmount'] as num?;
    _budget = TextEditingController(text: budget == null || budget == 0 ? '' : plainNumber(budget));
    _before = jsonEncode(_body());
    _daysBefore = _daysKey();
  }

  @override
  void dispose() {
    for (final t in [_title, _must, _skip, _notes, _budget]) {
      t.dispose();
    }
    super.dispose();
  }

  String _daysKey() => jsonEncode([
        for (final k in _planned) _form[k],
        for (final l in legsOf(_form)) [l['id'], l['startDate'], l['endDate'], for (final d in dayOutsOf(l)) d['name']],
      ]);

  Json _body() {
    List<String> lines(TextEditingController t) => [for (final l in t.text.split('\n')) ?filled(l)];
    final budget = readNumber(_budget.text);
    return {
      ..._form,
      'title': _title.text.trim(),
      'mustVisitPlaces': lines(_must),
      'excludedPlaces': lines(_skip),
      'notes': _notes.text.trim(),
      // Leaving it out keeps the old one, so nothing is sent as 0.
      if (budget != null || _form['budgetAmount'] != null) 'budgetAmount': budget ?? 0,
    };
  }

  bool get _changed => jsonEncode(_body()) != _before;

  void _set(String key, Object value) => setState(() => _form[key] = value);

  Future<void> _save() async {
    if (_title.text.trim().length < 2) {
      showToast(context, 'Give the trip a name first');
      return;
    }
    setState(() => _busy = true);
    final home = lastingContext(context), nav = Navigator.of(context), plan = ref.read(planServiceProvider);
    final id = widget.trip.id;
    final again = widget.trip.days.isNotEmpty && _daysKey() != _daysBefore;
    final body = _body();
    final ok = await tryChange(context, () => plan.tripCall('PATCH', id, '', body: body));
    if (!mounted) return;
    if (!ok) return setState(() => _busy = false);
    _before = jsonEncode(body);
    ref.invalidate(tripListProvider);
    if (again) {
      final yes = await confirmPlanAgain(context);
      if (mounted) nav.pop();
      if (yes) {
        if (home.mounted) showToast(home, 'Saved. Planning your days again');
        String? said;
        final done = home.mounted && await tryChange(home, () async => said = await plan.act(id, {'action': 'generate'}));
        if (done && home.mounted) showToast(home, said ?? 'Your new plan is ready', undo: () => tryChange(home, () => plan.undo(id)));
        return;
      }
    } else {
      nav.pop();
    }
    if (home.mounted) showToast(home, 'Saved');
  }

  Future<void> _addPlace() async {
    final legs = legsOf(_form);
    final picked = await showTSheet<_NewPlace>(context, builder: (_) => _TownSheet(towns: [for (final l in legs) '${l['name']}'], country: widget.trip.country));
    if (picked == null || !mounted) return;
    setState(() {
      if (picked.from == null) {
        addTown(_form, name: picked.name, state: picked.state, country: picked.country);
      } else {
        addDayOut(legs[picked.from!], name: picked.name, lat: picked.lat, lng: picked.lng);
      }
    });
  }

  Future<void> _goodbye({required bool owner}) async {
    final trip = widget.trip;
    final yes = await confirmSheet(
      context,
      title: owner ? 'Delete ${trip.title}?' : 'Leave ${trip.title}?',
      text: owner
          ? 'The plan, bookings, packing list and comments go for everyone, and can’t be brought back. Money in SpendLog and photos in InFrame stay.'
          : 'It goes from your trips. Someone on it can invite you back.',
      yes: owner ? 'Delete' : 'Leave',
      no: owner ? 'Keep it' : 'Stay',
    );
    if (!yes || !mounted) return;
    setState(() => _busy = true);
    final home = lastingContext(context), router = GoRouter.maybeOf(context), api = ref.read(apiProvider), service = ref.read(tripServiceProvider);
    final saved = ref.read(savedTripsProvider).any((t) => t.summary.id == trip.id);
    final held = ref.read(heldBundlesProvider.notifier);
    final ok = await tryChange(context, () => owner ? api.delete('/trips/${trip.id}') : api.post('/trips/${trip.id}/leave'));
    if (!ok) {
      if (mounted) setState(() => _busy = false);
      return;
    }
    if (saved) await service.remove(trip.id).catchError((_) {});
    if (mounted) ref.invalidate(tripListProvider);
    router?.go('/');
    held.update((m) => {...m}..remove(trip.id));
    if (home.mounted) showToast(home, owner ? '${trip.title} is deleted' : 'You left ${trip.title}');
  }

  @override
  Widget build(BuildContext context) {
    final trip = widget.trip;
    final role = trip.roleOf(ref.watch(sessionProvider).user?['id'] as String?);
    final canEdit = role != 'viewer';
    final dirty = canEdit && _changed;

    return PopScope(
      canPop: !dirty || _busy,
      onPopInvokedWithResult: (popped, _) async {
        if (popped) return;
        final nav = Navigator.of(context);
        if (await confirmSheet(context, title: 'Leave without saving?', text: 'What you changed here will be lost.', yes: 'Leave', no: 'Stay') && mounted) {
          setState(() => _busy = true); // lets the page go
          WidgetsBinding.instance.addPostFrameCallback((_) => nav.pop());
        }
      },
      child: Scaffold(
        appBar: AppBar(leading: const _Back(), titleSpacing: 0, title: const Text('Trip settings')),
        body: SafeArea(
          top: false,
          child: Column(children: [
            Expanded(
              child: TabScroll(gap: 16, children: [
                if (canEdit) ..._fields(context) else TCard(child: TRow(title: trip.title, subtitle: '${spanWords(trip.startDate, trip.endDate)}. Only people who can edit change these.', icon: TIcons.cal)),
                _OnThisPhone(trip: trip),
                TCardList(children: [
                  TRow(title: 'Help nearby', subtitle: 'Hospitals, police and emergency numbers', icon: TIcons.phone, onTap: () => GoRouter.maybeOf(context)?.push('/trip/${trip.id}/safety')),
                ]),
                TButton.danger(role == 'owner' ? 'Delete this trip' : 'Leave this trip', wide: true, icon: role == 'owner' ? TIcons.trash : null, onTap: _busy ? null : () => _goodbye(owner: role == 'owner')),
              ]),
            ),
            if (canEdit)
              Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
                decoration: BoxDecoration(color: context.ds.bg, border: Border(top: BorderSide(color: context.ds.line))),
                child: TButton('Save', wide: true, busy: _busy, onTap: dirty ? _save : null),
              ),
          ]),
        ),
      ),
    );
  }

  List<Widget> _fields(BuildContext context) {
    final legs = legsOf(_form);
    final start = _form['startDate'] as String, end = _form['endDate'] as String;
    final moved = start != widget.trip.startDate && widget.trip.bookings.isNotEmpty;
    return [
      TextBox('Name', controller: _title, capitals: TextCapitalization.words, onChanged: (_) => setState(() {})),
      if (legs.isEmpty)
        TwoFields(
          DateBox('From', value: start, onChanged: (d) => setState(() {
                _form['startDate'] = d;
                if (d.compareTo(_form['endDate'] as String) > 0) _form['endDate'] = d;
              })),
          DateBox('To', value: end, from: start, onChanged: (d) => _set('endDate', d)),
        )
      else ...[
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          DateBox('Starts on', value: start, onChanged: (d) => setState(() => moveTrip(_form, d))),
          const SizedBox(height: 6),
          Text('${spanWords(start, end)}, ${count(daysBetween(start, end), 'night')}', style: context.sub),
        ]),
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final (i, l) in legs.indexed) ...[
            if (i > 0) const SizedBox(height: 8),
            StepRow(
              title: '${l['name']}',
              subtitle: '${count(nightsIn(legs, i), 'night')}, ${spanWords(l['startDate'] as String, addDays(l['startDate'] as String, nightsIn(legs, i)))}',
              value: '${nightsIn(legs, i)}',
              less: 'One night less in ${l['name']}',
              more: 'One night more in ${l['name']}',
              onLess: nightsIn(legs, i) <= 1 ? null : () => setState(() => _lost.addAll(setNights(_form, i, nightsIn(legs, i) - 1))),
              onMore: nightsIn(legs, i) >= 60 ? null : () => setState(() => _lost.addAll(setNights(_form, i, nightsIn(legs, i) + 1))),
              trailing: legs.length > 1 ? TIconButton(TIcons.close, label: 'Take ${l['name']} out of the trip', iconSize: 18, fg: context.ds.sub, onTap: () => setState(() => removeTown(_form, i))) : null,
            ),
            for (final d in dayOutsOf(l))
              Padding(
                padding: const EdgeInsets.only(left: 14),
                child: Row(children: [
                  TIcon(TIcons.route, size: 18, color: context.ds.sub),
                  const SizedBox(width: 8),
                  Expanded(child: Text('Day out to ${d['name']}${d['date'] is String ? ', ${dayWords(d['date'] as String)}' : ''}', style: context.sub)),
                  TIconButton(TIcons.close, label: 'Take out the day trip to ${d['name']}', iconSize: 16, fg: context.ds.sub, onTap: () => setState(() => removeDayOut(l, '${d['id']}'))),
                ]),
              ),
          ],
          const SizedBox(height: 8),
          TButton.tonal('Add a town or a day trip', wide: true, icon: TIcons.plus, onTap: _addPlace),
          if (_lost.isNotEmpty || moved) ...[
            const SizedBox(height: 8),
            Text(
              [
                if (_lost.isNotEmpty) '${andList(_lost.toList())} ${_lost.length == 1 ? 'is' : 'are'} outside these dates and will come off.',
                if (moved) 'Bookings keep their own dates, so check them after.',
              ].join(' '),
              style: context.sub.copyWith(color: context.ds.warn, fontWeight: FontWeight.w600),
            ),
          ],
        ]),
      ],
      ChipField<String>('Pace', choices: _pace, selected: (k) => k == _form['travelStyle'], onTap: (k) => _set('travelStyle', k)),
      TwoFields(
        TimeBox('Days start at', value: _form['dailyStartTime'] as String?, onChanged: (t) => _set('dailyStartTime', t)),
        TimeBox('Home by', value: _form['dailyEndTime'] as String?, around: 1260, onChanged: (t) => _set('dailyEndTime', t)),
      ),
      ChipField<String>('Getting around', choices: _ways, icons: _wayIcons, selected: (k) => k == _form['transportationMode'], onTap: (k) => _set('transportationMode', k)),
      ChipField<String>('Spending', choices: _spending, selected: (k) => k == _form['budgetLevel'], onTap: (k) => _set('budgetLevel', k)),
      TextBox('Budget for the trip, in ${_form['currency'] ?? 'INR'}', controller: _budget, placeholder: 'Optional', keyboard: TextInputType.number, onChanged: (_) => setState(() {})),
      ChipField<String>(
        'You all love',
        choices: {for (final l in _loves) l: l},
        selected: (k) => (_form['interests'] as List).contains(k),
        onTap: (k) => _set('interests', (_form['interests'] as List).contains(k) ? [for (final x in _form['interests'] as List) if (x != k) x] : [..._form['interests'] as List, k]),
      ),
      TextBox('Must do', controller: _must, placeholder: 'One on each line', lines: 2, onChanged: (_) => setState(() {})),
      TextBox('Skip', controller: _skip, placeholder: 'One on each line', lines: 2, onChanged: (_) => setState(() {})),
      TextBox('Notes', controller: _notes, placeholder: 'Anything the plan should know', lines: 2, onChanged: (_) => setState(() {})),
    ];
  }
}

/// Offers to work the days out again after the dates, hours or towns changed.
Future<bool> confirmPlanAgain(BuildContext context) async =>
    await showTSheet<bool>(
      context,
      builder: (context) => TSheet(
        title: 'Plan the days again?',
        footer: Row(children: [
          Expanded(child: TButton.tonal('Keep mine', wide: true, onTap: () => Navigator.pop(context, false))),
          const SizedBox(width: 10),
          Expanded(child: TButton('Plan again', wide: true, onTap: () => Navigator.pop(context, true))),
        ]),
        children: [Text('Your changes are saved, but the day by day plan was made for the old ones. Pinned stops and what you added yourself stay.', style: Theme.of(context).textTheme.bodyMedium)],
      ),
    ) ??
    false;

/// The copy that opens with no signal: save it, bring it up to date, or take it off.
class _OnThisPhone extends ConsumerWidget {
  const _OnThisPhone({required this.trip});
  final TripBundle trip;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedTripsProvider).where((t) => t.summary.id == trip.id).firstOrNull;
    final busy = ref.watch(saveProgressProvider)[trip.id];
    final service = ref.read(tripServiceProvider);

    Future<void> save() async {
      final home = lastingContext(context);
      if (await tryChange(context, () => service.save(trip.id)) && home.mounted) showToast(home, 'Saved. It opens with no signal now');
    }

    Future<void> remove() async {
      final home = lastingContext(context);
      if (!await confirmSheet(context, title: 'Remove it from this phone?', text: 'The trip stays in your account. You won’t be able to open it offline until you save it again.', yes: 'Remove')) return;
      await service.remove(trip.id);
      if (home.mounted) showToast(home, 'Removed from this phone');
    }

    return TCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        TRow(
          title: 'On this phone',
          subtitle: busy != null
              ? busy.label
              : saved == null
                  ? 'Save it to open the plan, maps and directions with no signal.'
                  : 'Saved ${ago(saved.savedAt)}${saved.mapsSaved ? ', with maps' : ', without maps'}',
          icon: TIcons.save,
          minHeight: 48,
          trailing: busy == null && saved != null ? const TIcon(TIcons.check, size: 20) : null,
        ),
        const SizedBox(height: 8),
        if (busy != null)
          ClipRRect(borderRadius: BorderRadius.circular(9), child: LinearProgressIndicator(value: busy.value, minHeight: 6))
        else if (saved == null)
          TButton.tonal('Save for offline', small: true, wide: true, onTap: save)
        else
          Row(children: [
            Expanded(child: TButton.tonal('Update now', small: true, wide: true, onTap: save)),
            const SizedBox(width: 8),
            Expanded(child: TButton.tonal('Remove', small: true, wide: true, onTap: remove)),
          ]),
      ]),
    );
  }
}

/// A town to sleep in ([from] is null), or a day out from the town at [from].
typedef _NewPlace = ({String name, String? state, String? country, num? lat, num? lng, int? from});

class _TownSheet extends ConsumerStatefulWidget {
  const _TownSheet({required this.towns, required this.country});
  final List<String> towns;
  final String country;

  @override
  ConsumerState<_TownSheet> createState() => _TownSheetState();
}

class _TownSheetState extends ConsumerState<_TownSheet> {
  final _query = TextEditingController();
  Timer? _soon;
  int _asked = 0;
  bool _busy = false;
  String? _error;
  List<Map>? _found;
  Map? _picked;

  @override
  void dispose() {
    _soon?.cancel();
    _query.dispose();
    super.dispose();
  }

  void _typed(String text) {
    _soon?.cancel();
    final turn = ++_asked, q = text.trim();
    setState(() {
      _error = null;
      _busy = q.length >= 2;
      if (!_busy) _found = null;
    });
    if (!_busy) return;
    _soon = Timer(const Duration(milliseconds: 400), () async {
      try {
        final data = await ref.read(apiProvider).get('/places/cities', query: {'q': q});
        if (!mounted || turn != _asked) return;
        // Towns in the same country first.
        final all = (data['cities'] as List? ?? const []).whereType<Map>().toList();
        bool near(Map c) => c['country'] == widget.country;
        setState(() {
          _busy = false;
          _found = [...all.where(near), ...all.where((c) => !near(c))].take(12).toList();
        });
      } catch (e) {
        if (mounted && turn == _asked) {
          setState(() {
            _busy = false;
            _error = sayError(e);
          });
        }
      }
    });
  }

  void _done(int? from) {
    final c = _picked!;
    Navigator.pop<_NewPlace>(context, (name: '${c['name']}', state: filled('${c['state'] ?? ''}'), country: filled('${c['country'] ?? ''}'), lat: c['lat'] as num?, lng: c['lng'] as num?, from: from));
  }

  @override
  Widget build(BuildContext context) {
    if (_picked case final c?) {
      return TSheet(title: '${c['name']}', subtitle: 'Sleep there, or just go for the day?', children: [
        TCardList(children: [
          TRow(title: 'Sleep there', subtitle: 'Two nights after ${widget.towns.last}. Change it after.', icon: TIcons.bed, onTap: () => _done(null)),
          for (final (i, t) in widget.towns.indexed) TRow(title: 'A day out from $t', subtitle: 'You come back to sleep', icon: TIcons.route, onTap: () => _done(i)),
        ]),
        Align(alignment: Alignment.centerLeft, child: TLink('Choose another', onTap: () => setState(() => _picked = null))),
      ]);
    }
    return TSheet(title: 'Add a town or a day trip', children: [
      TextField(
        controller: _query,
        autofocus: true,
        onChanged: _typed,
        textCapitalization: TextCapitalization.words,
        decoration: InputDecoration(
          hintText: 'Where to?',
          prefixIcon: Padding(padding: const EdgeInsets.only(left: 14, right: 10), child: TIcon(TIcons.search, size: 22, color: context.ds.sub)),
          prefixIconConstraints: const BoxConstraints(),
        ),
      ),
      if (_busy && (_found == null || _found!.isEmpty))
        const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator()))
      else if (_error != null)
        SheetError(_error!)
      else if (_found?.isEmpty ?? false)
        Text('No town by that name. Try the spelling on the map.', style: context.sub)
      else if (_found != null)
        TCardList(children: [
          for (final c in _found!)
            TRow(
              title: '${c['name']}',
              subtitle: [?filled('${c['state'] ?? ''}'), ?filled('${c['country'] ?? ''}')].join(', '),
              icon: TIcons.pin,
              onTap: () => setState(() => _picked = c),
            ),
        ]),
    ]);
  }
}
