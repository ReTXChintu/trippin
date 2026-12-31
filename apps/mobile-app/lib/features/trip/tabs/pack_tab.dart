import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import 'tab_kit.dart';

/// Something worth packing that isn't on the list yet, and why.
typedef PackIdea = ({String text, String category, String? reason});

/// What the server would add to the list: from the plan, the bookings and the weather. Online only.
final packIdeasProvider = FutureProvider.autoDispose.family<List<PackIdea>, String>((ref, tripId) async {
  final data = await ref.read(apiProvider).get('/trips/$tripId/checklist/suggestions');
  return [
    for (final s in (data['suggestions'] as List? ?? const []).whereType<Map>())
      if ('${s['text'] ?? ''}'.trim().isNotEmpty) (text: '${s['text']}', category: '${s['category'] ?? 'packing'}', reason: s['reason'] as String?),
  ];
});

const _groups = {'packing': 'In the bag', 'documents': 'Papers', 'todo': 'Before you go'};

/// The packing list: tick, add, hand out, take off. A tick shows at once and is sent behind it;
/// when it can't be sent, it goes back and says so.
class PackTab extends ConsumerStatefulWidget {
  const PackTab({super.key, required this.trip, required this.canEdit});
  final TripBundle trip;
  final bool canEdit;

  @override
  ConsumerState<PackTab> createState() => _PackTabState();
}

class _PackTabState extends ConsumerState<PackTab> {
  /// Ticks and removals on their way to the server: shown as if they were done.
  final _ticks = <String, bool>{};
  final _gone = <String>{};
  bool _allIdeas = false;
  final _adding = <String>{};

  final _line = ChangeLine();

  TripBundle get trip => widget.trip;
  List<ChecklistItem> get _items => trip.checklist.where((c) => !_gone.contains(c.id)).toList();
  bool _done(ChecklistItem i) => _ticks[i.id] ?? i.done;

  Future<bool> _send(String method, String path, {Object? body}) {
    final plan = ref.read(planServiceProvider), id = trip.id;
    return _line.send(context, () => plan.tripCall(method, id, path, body: body));
  }

  /// The trip came back with the changes in it: once nothing is on its way, it says what's ticked.
  @override
  void didUpdateWidget(PackTab old) {
    super.didUpdateWidget(old);
    if (_line.busy || identical(old.trip, trip)) return;
    _ticks.clear();
    _gone.clear();
  }

  Future<void> _tick(ChecklistItem item) async {
    final want = !_done(item);
    setState(() => _ticks[item.id] = want);
    final ok = await _send('PATCH', '/checklist/${item.id}', body: {'done': want});
    if (mounted && !ok && _ticks[item.id] == want) setState(() => _ticks.remove(item.id));
  }

  /// The item as the server takes it back, for Undo.
  Json _again(ChecklistItem item) {
    final raw = (trip.tripJson['checklist'] as List? ?? const []).whereType<Map>().where((c) => c['id'] == item.id).firstOrNull;
    return {
      'text': item.text,
      'category': item.category,
      'done': _done(item),
      if (raw?['dueDate'] is String) 'dueDate': raw!['dueDate'],
      if (item.assigneeId != null) 'assigneeId': item.assigneeId,
    };
  }

  Future<void> _delete(ChecklistItem item) async {
    final back = _again(item);
    final home = lastingContext(context), plan = ref.read(planServiceProvider), id = trip.id;
    setState(() => _gone.add(item.id));
    final sent = _send('DELETE', '/checklist/${item.id}');
    showToast(home, '${item.text} is off the list', undo: () => _line.send(home, () => plan.tripCall('POST', id, '/checklist', body: {'items': [back]})));
    final ok = await sent;
    if (mounted && !ok) setState(() => _gone.remove(item.id));
  }

  Future<void> _addIdeas(List<PackIdea> ideas) async {
    setState(() => _adding.addAll(ideas.map((i) => i.text)));
    await _send('POST', '/checklist', body: {
      'items': [for (final i in ideas) {'text': i.text, 'category': i.category}],
    });
    if (mounted) setState(() => _adding.removeAll(ideas.map((i) => i.text)));
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    final packed = items.where(_done).length;
    final known = {for (final i in trip.checklist) i.text.trim().toLowerCase()};
    final asked = widget.canEdit ? ref.watch(packIdeasProvider(trip.id)) : const AsyncData(<PackIdea>[]);
    final ideas = (asked.valueOrNull ?? const []).where((i) => !known.contains(i.text.trim().toLowerCase())).toList();
    // Those with a reason come first: they're about this trip.
    ideas.sort((a, b) => (a.reason == null ? 1 : 0) - (b.reason == null ? 1 : 0));
    final shown = _allIdeas ? ideas : ideas.take(5).toList();

    return TabScroll(name: 'pack-${trip.id}', children: [
      Entrance(child: _BagCard(trip: trip, packed: packed, all: items.length, canEdit: widget.canEdit)),
      for (final (n, g) in _groups.entries.indexed)
        if (items.any((i) => _group(i) == g.key))
          Entrance(
            index: n + 1,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              SectionHeader(g.value, size: 18),
              const SizedBox(height: 6),
              TCard(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  for (final (i, item) in items.where((i) => _group(i) == g.key).indexed) ...[
                    if (i > 0) const Divider(indent: 14, endIndent: 14),
                    _row(item),
                  ],
                ]),
              ),
            ]),
          ),
      if (widget.canEdit) TButton.tonal('Add something', icon: TIcons.plus, wide: true, onTap: () => showPackItem(context, trip: trip)),
      if (ideas.isNotEmpty)
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SectionHeader(
            'Because of your plan',
            size: 18,
            subtitle: 'From your days, your bookings and the weather',
            trailing: ideas.length > 1 ? TLink('Add all', onTap: _adding.isEmpty ? () => _addIdeas(ideas) : null) : null,
          ),
          const SizedBox(height: 6),
          TCardList(children: [
            for (final i in shown)
              TRow(
                title: i.text,
                subtitle: i.reason ?? _groups[i.category],
                minHeight: 60,
                trailing: _adding.contains(i.text)
                    ? const SizedBox(width: Ds.touch, height: Ds.touch, child: Center(child: SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.4))))
                    : TIconButton(TIcons.plus, label: 'Add ${i.text}', bg: context.ds.soft, fg: context.ds.link, onTap: () => _addIdeas([i])),
              ),
          ]),
          if (ideas.length > shown.length)
            Align(alignment: Alignment.centerLeft, child: TLink('See all ${ideas.length}', onTap: () => setState(() => _allIdeas = true))),
        ])
      else if (asked.hasError && items.isEmpty)
        QuietNote('Ideas for this trip need a connection.', onRetry: () => ref.invalidate(packIdeasProvider(trip.id))),
    ]);
  }

  static String _group(ChecklistItem i) => _groups.containsKey(i.category) ? i.category : 'todo';

  Widget _row(ChecklistItem item) {
    final me = ref.watch(sessionProvider).user?['id'];
    final who = trip.people.where((p) => p.id == item.assigneeId).firstOrNull;
    final row = _ItemRow(
      item: item,
      done: _done(item),
      line: who != null ? (who.id == me ? 'You have this' : '${shortName(who, null)} has this') : (trip.people.length > 1 ? 'Shared by everyone' : null),
      who: who,
      onTick: widget.canEdit ? () => _tick(item) : null,
      onMore: widget.canEdit ? () => showPackItem(context, trip: trip, item: item, onDelete: () => _delete(item)) : null,
    );
    if (!widget.canEdit) return row;
    final c = context.ds;
    return Dismissible(
      key: ValueKey(item.id),
      direction: DismissDirection.endToStart,
      background: Container(
        color: c.badSoft,
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.symmetric(horizontal: 20),
        child: TIcon(TIcons.trash, size: 22, color: c.bad),
      ),
      onDismissed: (_) => _delete(item),
      child: row,
    );
  }
}

/// The suitcase, filling up as things go in.
class _BagCard extends StatelessWidget {
  const _BagCard({required this.trip, required this.packed, required this.all, required this.canEdit});
  final TripBundle trip;
  final int packed, all;
  final bool canEdit;

  (String, String) get _words {
    if (all == 0) return ('An empty bag', canEdit ? 'Add your own, or start with what this trip needs.' : 'Nobody has added anything yet.');
    final days = daysBetween(todayYmd(), trip.startDate);
    final left = all - packed;
    if (left == 0) {
      return (
        'All packed',
        switch (days) { 1 => 'Get some sleep. You leave tomorrow.', 0 => 'You leave today. Have a good one.', < 0 => 'Nothing left to do.', _ => 'Ready, with $days days to spare.' },
      );
    }
    final title = '$packed of $all in the bag';
    return switch (days) {
      0 => (title, 'You leave today. $left to go.'),
      1 => (title, 'You leave tomorrow. $left to go.'),
      > 1 when packed < 3 => (title, days > 7 ? '$days days left. No rush.' : '$days days left.'),
      _ => (title, 'Nicely done. $left to go.'),
    };
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final (title, line) = _words;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: c.hero, borderRadius: BorderRadius.circular(c.rad)),
      child: Row(children: [
        TweenAnimationBuilder<double>(
          tween: Tween(end: all == 0 ? 0 : math.max(.04, packed / all)),
          duration: motion(context, const Duration(milliseconds: 600)),
          curve: const Cubic(.3, 1.3, .5, 1),
          builder: (_, full, _) => CustomPaint(size: const Size(92, 100), painter: _Suitcase(full, c.onHero)),
        ),
        const SizedBox(width: 16),
        Expanded(
          child: Semantics(
            liveRegion: true,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: context.head(26, color: c.onHero)),
              const SizedBox(height: 2),
              Text(line, style: TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.4, color: c.onHero, fontFeatures: Ds.tabular)),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _Suitcase extends CustomPainter {
  const _Suitcase(this.full, this.line);
  final double full;
  final Color line;

  @override
  void paint(Canvas canvas, Size size) {
    final frame = Paint()
      ..color = line
      ..style = PaintingStyle.stroke
      ..strokeWidth = 5;
    canvas.drawPath(
      Path()
        ..moveTo(32, 18)
        ..lineTo(32, 9)
        ..arcToPoint(const Offset(37, 4), radius: const Radius.circular(5))
        ..lineTo(55, 4)
        ..arcToPoint(const Offset(60, 9), radius: const Radius.circular(5))
        ..lineTo(60, 18),
      frame,
    );
    canvas.drawRRect(RRect.fromLTRBR(6, 18, 86, 88, const Radius.circular(14)), Paint()..color = Colors.white);
    canvas.save();
    canvas.clipRRect(RRect.fromLTRBR(9, 21, 83, 85, const Radius.circular(11)));
    canvas.drawRect(Rect.fromLTRB(9, 85 - 64 * full.clamp(0.0, 1.0), 83, 85), Paint()..color = const Color(0xFFFFD43B));
    canvas.restore();
    final strap = Paint()
      ..color = const Color(0x4008302C)
      ..strokeWidth = 4;
    canvas.drawLine(const Offset(28, 18), const Offset(28, 88), strap);
    canvas.drawLine(const Offset(64, 18), const Offset(64, 88), strap);
    final wheel = Paint()..color = line;
    canvas.drawCircle(const Offset(22, 93), 5, wheel);
    canvas.drawCircle(const Offset(70, 93), 5, wheel);
  }

  @override
  bool shouldRepaint(_Suitcase old) => old.full != full || old.line != line;
}

class _ItemRow extends StatelessWidget {
  const _ItemRow({required this.item, required this.done, this.line, this.who, this.onTick, this.onMore});
  final ChecklistItem item;
  final bool done;
  final String? line;
  final TripPerson? who;
  final VoidCallback? onTick, onMore;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final face = who == null ? null : Avatar(name: who!.name, url: who!.avatar);
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 60),
      child: Row(children: [
        Expanded(
          child: Semantics(
            container: true,
            checked: done,
            label: [item.text, ?line].join(', '),
            onTap: onTick,
            excludeSemantics: true,
            child: InkWell(
              onTap: onTick,
              splashFactory: NoSplash.splashFactory,
              overlayColor: const WidgetStatePropertyAll(Colors.transparent),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 8, 10, 8),
                child: Row(children: [
                  _Box(done, off: onTick == null),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(
                        item.text,
                        style: context.strong.copyWith(fontSize: 14.5, decoration: done ? TextDecoration.lineThrough : null, decorationColor: c.ink),
                      ),
                      if (line != null) Text(line!, style: context.sub),
                    ]),
                  ),
                ]),
              ),
            ),
          ),
        ),
        if (onMore != null)
          Padding(
            padding: const EdgeInsets.only(right: 6),
            child: Pressable(
              onTap: onMore,
              label: 'Change ${item.text}',
              radius: 22,
              scale: .92,
              child: SizedBox(width: Ds.touch, height: Ds.touch, child: Center(child: face ?? TIcon(TIcons.more, size: 20, color: c.sub))),
            ),
          )
        else if (face != null)
          Padding(padding: const EdgeInsets.only(right: 14), child: face),
      ]),
    );
  }
}

/// The 28 px tick box. The tick pops in.
class _Box extends StatelessWidget {
  const _Box(this.on, {this.off = false});
  final bool on, off;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return AnimatedContainer(
      duration: motion(context, const Duration(milliseconds: 150)),
      width: 28,
      height: 28,
      decoration: BoxDecoration(
        color: on ? c.fill : c.fill.withValues(alpha: 0),
        borderRadius: BorderRadius.circular(Ds.rSm),
        border: Border.all(color: on ? c.fill : (off ? c.line2 : c.sub), width: 2),
      ),
      child: AnimatedScale(
        scale: on ? 1 : 0,
        duration: motion(context, Ds.dur),
        curve: const Cubic(.3, 1.6, .5, 1),
        child: Center(child: TIcon(TIcons.check, size: 18, color: c.onFill)),
      ),
    );
  }
}

/// Adds something to the bag, or changes what's there ([item]).
Future<void> showPackItem(BuildContext context, {required TripBundle trip, ChecklistItem? item, VoidCallback? onDelete}) =>
    showTSheet(context, builder: (_) => _ItemSheet(trip: trip, item: item, onDelete: onDelete));

class _ItemSheet extends ConsumerStatefulWidget {
  const _ItemSheet({required this.trip, this.item, this.onDelete});
  final TripBundle trip;
  final ChecklistItem? item;
  final VoidCallback? onDelete;

  @override
  ConsumerState<_ItemSheet> createState() => _ItemSheetState();
}

class _ItemSheetState extends ConsumerState<_ItemSheet> {
  late final _text = TextEditingController(text: widget.item?.text);
  late String _who = widget.item?.assigneeId ?? '';
  late String _kind = _groups.containsKey(widget.item?.category) ? widget.item!.category : (widget.item == null ? 'packing' : 'todo');
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final text = filled(_text.text);
    if (text == null) return setState(() => _error = 'Say what it is first.');
    setState(() {
      _busy = true;
      _error = null;
    });
    final home = lastingContext(context), nav = Navigator.of(context);
    final plan = ref.read(planServiceProvider);
    try {
      if (widget.item == null) {
        await plan.tripCall('POST', widget.trip.id, '/checklist', body: {
          'items': [
            {'text': text, 'category': _kind, if (_who.isNotEmpty) 'assigneeId': _who},
          ],
        });
      } else {
        // An empty assignee clears it.
        await plan.tripCall('PATCH', widget.trip.id, '/checklist/${widget.item!.id}', body: {'text': text, 'category': _kind, 'assigneeId': _who});
      }
      if (!mounted) return;
      nav.pop();
      if (widget.item == null && home.mounted) showToast(home, '$text is on the list');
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
    final me = ref.watch(sessionProvider).user?['id'] as String?;
    final edit = widget.item != null;
    return TSheet(
      title: edit ? 'Change it' : 'Add to the bag',
      gap: 14,
      footer: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        TButton(edit ? 'Save' : 'Add', wide: true, busy: _busy, onTap: _save),
        if (widget.onDelete != null) ...[
          const SizedBox(height: 10),
          TButton.danger('Take it off the list', wide: true, onTap: _busy
              ? null
              : () {
                  Navigator.pop(context);
                  widget.onDelete!();
                }),
        ],
      ]),
      children: [
        TextBox('What is it?', controller: _text, placeholder: 'Snorkel, beach towel…', autofocus: !edit, max: 200, onSubmitted: (_) => _busy ? null : _save()),
        ChipField<String>('Where does it go?', choices: _groups, selected: (k) => k == _kind, onTap: (k) => setState(() => _kind = k)),
        if (widget.trip.people.length > 1)
          ChipField<String>(
            'Who carries it?',
            choices: {
              '': 'Everyone',
              for (final p in [...widget.trip.people]..sort((a, b) => (b.id == me ? 1 : 0) - (a.id == me ? 1 : 0))) p.id: p.id == me ? 'Me' : shortName(p, me),
            },
            selected: (k) => k == _who,
            onTap: (k) => setState(() => _who = k),
          ),
        if (_error != null) SheetError(_error!),
      ],
    );
  }
}
