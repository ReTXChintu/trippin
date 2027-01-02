import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_client.dart';
import '../../core/theme.dart';
import '../../data/app_state.dart';
import '../../data/assistant.dart';
import '../../data/models.dart';
import '../../data/plan_service.dart';
import '../../shared/widgets.dart';
import '../trip/drag/place_drag.dart';
import '../trip/kit/place_kit.dart';
import '../trip/kit/place_photo.dart';
import '../trip/sheets/place_sheet.dart';
import 'offer_card.dart';
import 'questions.dart';
import 'screen_reader.dart';

/// Where the chat was opened from: what it can read, and what its first questions are about.
class AskFrom {
  const AskFrom(this.page, {required this.name, this.tripId, this.tab, this.day, this.placeId, this.stopId, this.about, this.closed = false});

  /// The page (or sheet) under the chat.
  final BuildContext page;

  /// The page in words, for the assistant: "The trip, places".
  final String name;
  final String? tripId, tab, placeId, stopId;
  final int? day;
  final AskAbout? about;

  /// A page with accounts and keys on it: only its name is told.
  final bool closed;

  Json read() => readScreen(page, name: name, day: day, placeId: placeId, stopId: stopId, closed: closed);
}

/// Opens the chat over the page. It leaves a strip of the page in sight.
Future<void> showAsk(AskFrom from) => showModalBottomSheet<void>(
      context: from.page,
      useRootNavigator: true,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: false,
      constraints: const BoxConstraints(maxWidth: double.infinity),
      sheetAnimationStyle: reduceMotion(from.page) ? AnimationStyle.noAnimation : const AnimationStyle(duration: Ds.durSlow, reverseDuration: Ds.dur),
      builder: (_) => AskSheet(from: from),
    );

/// The round button that floats over the app's pages.
class AskButton extends StatelessWidget {
  const AskButton({super.key, required this.from});
  final AskFrom Function() from;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Pressable(
      onTap: () => showAsk(from()),
      label: 'Ask Trippin',
      radius: 28,
      scale: .93,
      child: Container(
        width: 56,
        height: 56,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: c.ink, boxShadow: c.shade),
        child: TIcon(TIcons.spark, size: 26, color: c.isDark ? c.bg : TrippinColors.cap),
      ),
    );
  }
}

/// "Ask about this", on a place, a stop or a day.
class AskAboutButton extends StatelessWidget {
  const AskAboutButton({super.key, required this.from, this.text = 'Ask about this'});
  final AskFrom from;
  final String text;

  @override
  Widget build(BuildContext context) => TButton.tonal(text, icon: TIcons.chat, small: true, wide: true, onTap: () => showAsk(from));
}

class AskSheet extends ConsumerStatefulWidget {
  const AskSheet({super.key, required this.from});
  final AskFrom from;

  @override
  ConsumerState<AskSheet> createState() => _AskSheetState();
}

class _AskSheetState extends ConsumerState<AskSheet> {
  /// Half-typed questions are kept when the chat closes.
  static final _drafts = <String, String>{};

  late final _id = widget.from.tripId ?? '';
  late final _text = TextEditingController(text: _drafts[_id]);
  final _scroll = ScrollController();
  final _last = GlobalKey();
  late AskAbout? _about = widget.from.about;
  (String, String)? _deciding;
  ({String text, VoidCallback? undo})? _note;

  TalkNotifier get _talk => ref.read(talkProvider(_id).notifier);

  @override
  void initState() {
    super.initState();
    _text.addListener(() {
      _drafts[_id] = _text.text;
      setState(() {});
    });
    _show(jump: true);
  }

  @override
  void dispose() {
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  /// The newest question at the top, so a long answer is read from its start.
  void _show({bool jump = false}) => WidgetsBinding.instance.addPostFrameCallback((_) {
        final at = _last.currentContext;
        if (!mounted || at == null) return;
        Scrollable.ensureVisible(at, duration: jump ? Duration.zero : motion(context, Ds.durSlow), curve: Ds.ease);
      });

  void _send(String text) {
    final words = text.trim();
    if (words.isEmpty || ref.read(talkProvider(_id)).valueOrNull?.waiting != null) return;
    final q = AskQuestion(words, _about);
    final screen = widget.from.read();
    HapticFeedback.selectionClick();
    _text.clear();
    setState(() {
      _about = null;
      _note = null;
    });
    _talk.ask(q, screen);
  }

  Future<void> _decide(ChatMessage m, String action) async {
    setState(() {
      _deciding = (m.id, action);
      _note = null;
    });
    try {
      await _talk.answer(m.id, action);
      if (action == 'do') HapticFeedback.mediumImpact();
    } catch (e) {
      if (mounted) _say(e is ApiException ? e.message : 'That didn’t work. Try again.');
    }
    if (mounted) setState(() => _deciding = null);
  }

  void _say(String text, {VoidCallback? undo}) {
    if (mounted) setState(() => _note = (text: text, undo: undo));
  }

  Future<void> _clear() async {
    try {
      await _talk.clear();
    } catch (e) {
      _say('$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final media = MediaQuery.of(context);
    final now = ref.watch(talkProvider(_id));
    final talk = now.valueOrNull ?? const Talk();
    final trip = _id.isEmpty ? null : ref.watch(bundleProvider(_id)).valueOrNull;
    final me = ref.watch(sessionProvider).user?['id'] as String?;
    final edits = trip != null && trip.roleOf(me) != 'viewer';
    ref.listen(talkProvider(_id), (was, next) {
      if (was?.valueOrNull?.messages.length != next.valueOrNull?.messages.length || was?.valueOrNull?.waiting != next.valueOrNull?.waiting) _show(jump: was?.valueOrNull == null);
    });

    final asked = {for (final m in talk.messages.skip(math.max(0, talk.messages.length - 6))) m.text};
    final ready = questionsFor(trip, edits: edits, about: _about, day: widget.from.day, tab: widget.from.tab).where((q) => !asked.contains(q)).toList();
    final open = talk.waiting ?? talk.failed;
    final empty = talk.messages.isEmpty && open == null && !now.isLoading && !now.hasError;
    final next = _about == null && (talk.messages.lastOrNull?.next.isNotEmpty ?? false) ? talk.messages.last.next : ready;
    final lastMine = open == null ? talk.messages.lastIndexWhere((m) => m.mine) : -1;

    return Semantics(
      scopesRoute: true,
      namesRoute: true,
      explicitChildNodes: true,
      label: 'Ask Trippin',
      child: Padding(
        padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
        child: SizedBox(
          height: (media.size.height - media.padding.top - media.viewInsets.bottom) * (media.viewInsets.bottom > 0 ? 1 : .92),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 8, 10),
              decoration: BoxDecoration(color: c.soft, borderRadius: const BorderRadius.vertical(top: Radius.circular(Ds.rSheet))),
              child: Row(children: [
                IconDisc(TIcons.spark, size: 38, bg: c.ink, fg: c.isDark ? c.bg : TrippinColors.cap),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Semantics(header: true, child: Text('Ask Trippin', style: context.head(18))),
                    Text(_id.isEmpty ? 'Knows your trips and how Trippin works' : 'Knows this trip and sees your screen', maxLines: 1, overflow: TextOverflow.ellipsis, style: context.sub),
                  ]),
                ),
                if (talk.messages.isNotEmpty) TIconButton(TIcons.trash, label: 'Clear this chat', iconSize: 20, fg: c.sub, onTap: talk.waiting == null ? _clear : null),
                TIconButton(TIcons.close, label: 'Close', onTap: () => Navigator.of(context).maybePop()),
              ]),
            ),
            Expanded(
              child: empty
                  ? _Empty(about: _about, inTrip: _id.isNotEmpty, ready: ready, onAsk: _send)
                  : SingleChildScrollView(
                      controller: _scroll,
                      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        if (now.isLoading && talk.messages.isEmpty) const _Dots('Opening the chat'),
                        if (now.hasError) _Problem(now.error is ApiException ? '${now.error}' : 'The chat didn’t open.', onRetry: () => ref.invalidate(talkProvider(_id))),
                        for (final (i, m) in talk.messages.indexed) ...[
                          if (i > 0) SizedBox(height: m.mine ? 6 : 16),
                          if (m.mine) _Mine(key: i == lastMine ? _last : null, text: m.text, about: m.about) else _answer(m, talk, trip, edits),
                        ],
                        if (open != null) ...[const SizedBox(height: 6), _Mine(key: _last, text: open.text, about: open.about?.name)],
                        if (talk.waiting != null) ...[const SizedBox(height: 16), _Dots(_id.isEmpty ? 'Thinking' : 'Looking at your trip')],
                        if (talk.failed case final q?) ...[const SizedBox(height: 12), _Problem(talk.why!, onRetry: () => _talk.ask(q, widget.from.read()))],
                      ]),
                    ),
            ),
            if (_note case final n?)
              Container(
                margin: const EdgeInsets.fromLTRB(12, 0, 12, 8),
                padding: const EdgeInsets.fromLTRB(14, 4, 6, 4),
                constraints: const BoxConstraints(minHeight: 48),
                decoration: BoxDecoration(color: c.ink, borderRadius: BorderRadius.circular(16)),
                child: Semantics(
                  liveRegion: true,
                  child: Row(children: [
                    Expanded(child: Text(n.text, style: context.strong.copyWith(fontSize: 13.5, color: c.bg))),
                    if (n.undo != null)
                      TextButton(
                        onPressed: () {
                          setState(() => _note = null);
                          n.undo!();
                        },
                        child: Text('Undo', style: context.strong.copyWith(color: c.undo)),
                      )
                    else
                      TIconButton(TIcons.close, label: 'Close this message', iconSize: 16, fg: c.bg, onTap: () => setState(() => _note = null)),
                  ]),
                ),
              ),
            if (!empty && talk.waiting == null && next.isNotEmpty && (_text.text.isEmpty || media.viewInsets.bottom == 0))
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
                child: Row(children: [for (final (i, q) in next.indexed) ...[if (i > 0) const SizedBox(width: 8), TChip(q, onTap: () => _send(q))]]),
              ),
            _box(talk.waiting != null),
          ]),
        ),
      ),
    );
  }

  Widget _box(bool waiting) {
    final c = context.ds;
    final can = _text.text.trim().isNotEmpty && !waiting;
    return Padding(
      padding: EdgeInsets.fromLTRB(12, 0, 12, 12 + MediaQuery.paddingOf(context).bottom),
      child: Container(
        decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(22), border: Border.all(color: c.line2, width: 1.5)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          if (_about case final a?)
            Padding(
              padding: const EdgeInsets.only(left: 14),
              child: Row(children: [
                TIcon(a.placeId == null ? TIcons.cal : TIcons.pin, size: 16, color: c.link),
                const SizedBox(width: 6),
                Flexible(child: Text(a.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.strong.copyWith(fontSize: 13, color: c.link))),
                TIconButton(TIcons.close, label: 'Not about ${a.name}', iconSize: 14, fg: c.sub, onTap: () => setState(() => _about = null)),
              ]),
            ),
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Expanded(
              child: TextField(
                controller: _text,
                minLines: 1,
                maxLines: 5,
                maxLength: 2000,
                textCapitalization: TextCapitalization.sentences,
                decoration: InputDecoration(
                  hintText: _id.isEmpty ? 'Ask anything about your trips' : 'Ask anything about your trip',
                  counterText: '',
                  filled: false,
                  border: InputBorder.none,
                  enabledBorder: InputBorder.none,
                  focusedBorder: InputBorder.none,
                  contentPadding: const EdgeInsets.fromLTRB(16, 14, 8, 14),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(4),
              child: Pressable(
                onTap: can ? () => _send(_text.text) : null,
                label: 'Send',
                radius: 22,
                child: Container(
                  width: Ds.touch,
                  height: Ds.touch,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: can ? c.fill : c.soft),
                  child: RotatedBox(quarterTurns: 3, child: TIcon(TIcons.next, size: 22, color: can ? c.onFill : c.sub)),
                ),
              ),
            ),
          ]),
        ]),
      ),
    );
  }

  Widget _answer(ChatMessage m, Talk talk, TripBundle? trip, bool edits) {
    final busy = _id.isNotEmpty && ref.watch(planBusyProvider).contains(_id);
    final places = [for (final id in m.placeIds) ?(trip?.places[id] ?? talk.places[id])];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      AskWords(m.text),
      if (trip != null && places.isNotEmpty) ...[
        const SizedBox(height: 12),
        for (var i = 0; i < places.length; i += 2) ...[
          if (i > 0) const SizedBox(height: 12),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: _PlaceCard(trip: trip, place: places[i], edits: edits, tall: places.length == 1, onSaid: _say)),
            if (places.length > 1) ...[const SizedBox(width: 12), Expanded(child: i + 1 < places.length ? _PlaceCard(trip: trip, place: places[i + 1], edits: edits, onSaid: _say) : const SizedBox.shrink())],
          ]),
        ],
        if (edits) Padding(padding: const EdgeInsets.only(top: 6), child: Text('Hold ${places.length == 1 ? 'it' : 'one'} to drop it on a day', style: context.sub)),
      ],
      if (m.offer case final o? when _id.isNotEmpty) ...[
        const SizedBox(height: 12),
        OfferCard(
          offer: o,
          edits: edits,
          busy: _deciding?.$1 == m.id ? _deciding!.$2 : null,
          locked: _deciding != null || busy,
          canUndo: o.bag || trip?.undoLabel == o.label,
          onAnswer: (action) => _decide(m, action),
        ),
      ],
    ]);
  }
}

/// A place an answer is about. Tap to read about it, hold to drop it on a day.
class _PlaceCard extends StatelessWidget {
  const _PlaceCard({required this.trip, required this.place, required this.edits, required this.onSaid, this.tall = false});
  final TripBundle trip;
  final Place place;
  final bool edits, tall;
  final void Function(String text, {VoidCallback? undo}) onSaid;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final on = trip.onPlan[place.id];
    final look = lookOfPlace(place);
    final legId = trip.picked.entries.where((e) => e.value.contains(place.id)).firstOrNull?.key;
    final line = [look.label, if (place.rating != null) 'rated ${place.rating!.toStringAsFixed(1)}'].join(', ');
    return PlaceDrag(
      trip: trip,
      place: HeldPlace.of(place, legId: legId),
      enabled: edits,
      onSaid: onSaid,
      child: Pressable(
        onTap: () => showPlaceSheet(context, tripId: trip.id, placeId: place.id),
        label: [place.name, line, if (on != null) 'on ${dayMark(on.day)}'].join(', '),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: SizedBox(
              height: tall ? 150 : 104,
              child: Stack(fit: StackFit.expand, children: [
                PlacePhoto(tripId: trip.id, photoName: place.photoName, group: look.group, iconSize: 28),
                if (on != null)
                  Positioned(
                    left: 7,
                    bottom: 7,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                      decoration: BoxDecoration(color: c.day(on.day.number), borderRadius: BorderRadius.circular(99)),
                      child: Text(dayMark(on.day), textScaler: TextScaler.noScaling, style: context.strong.copyWith(fontSize: 11.5, color: c.onDay)),
                    ),
                  ),
              ]),
            ),
          ),
          const SizedBox(height: 6),
          Text(place.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.strong.copyWith(height: 1.25)),
          Text(line, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.sub),
        ]),
      ),
    );
  }
}

class _Empty extends StatelessWidget {
  const _Empty({required this.about, required this.inTrip, required this.ready, required this.onAsk});
  final AskAbout? about;
  final bool inTrip;
  final List<String> ready;
  final ValueChanged<String> onAsk;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, box) => SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: math.max(0, box.maxHeight - 28)),
            child: Column(mainAxisAlignment: MainAxisAlignment.end, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(about == null ? 'What would you like to know?' : 'What about ${about!.name}?', style: context.head(25)),
              const SizedBox(height: 6),
              Text(
                inTrip ? 'Ask me to compare two places, check a day, or fix it. I show you every change before it happens.' : 'Ask about any of your trips, or how to do something here.',
                style: context.sub.copyWith(fontSize: 14),
              ),
              const SizedBox(height: 16),
              for (final q in ready)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: TCard(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                    onTap: () => onAsk(q),
                    child: Row(children: [Expanded(child: Text(q, style: context.strong.copyWith(fontSize: 14.5))), const SizedBox(width: 8), TIcon(TIcons.next, size: 18, color: context.ds.sub)]),
                  ),
                ),
            ]),
          ),
        ),
      );
}

class _Mine extends StatelessWidget {
  const _Mine({super.key, required this.text, this.about});
  final String text;
  final String? about;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    // The room above is its own, so it isn't scrolled flat against the header.
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: FractionallySizedBox(
        widthFactor: .88,
        alignment: Alignment.centerRight,
        child: Align(
          alignment: Alignment.centerRight,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
            decoration: BoxDecoration(color: c.ink, borderRadius: const BorderRadius.only(topLeft: Radius.circular(18), topRight: Radius.circular(18), bottomLeft: Radius.circular(18), bottomRight: Radius.circular(5))),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              if (about != null) Text('About $about', style: context.strong.copyWith(fontSize: 12, color: c.bg.withValues(alpha: .8))),
              Text(text, style: TextStyle(fontFamily: Ds.sans, fontSize: 15, height: 1.4, color: c.bg)),
            ]),
          ),
        ),
      ),
    );
  }
}

/// An answer's words: bold and short lists, and nothing else. No links or pictures from outside.
class AskWords extends StatelessWidget {
  const AskWords(this.text, {super.key});
  final String text;

  static final _bold = RegExp(r'\*\*(.+?)\*\*');
  static final _item = RegExp(r'^(?:[-*•]|\d+[.)])\s+(.*)$');

  List<TextSpan> _spans(String line, TextStyle strong) {
    final out = <TextSpan>[];
    var at = 0;
    for (final m in _bold.allMatches(line)) {
      if (m.start > at) out.add(TextSpan(text: line.substring(at, m.start)));
      out.add(TextSpan(text: m[1], style: strong));
      at = m.end;
    }
    if (at < line.length) out.add(TextSpan(text: line.substring(at)));
    return out;
  }

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(fontFamily: Ds.sans, fontSize: 15, height: 1.5, color: context.ds.ink);
    const strong = TextStyle(fontWeight: FontWeight.w700);
    final lines = [for (final l in text.split('\n')) l.trim()];
    final rows = <Widget>[];
    var space = false;
    for (final line in lines) {
      if (line.isEmpty) {
        space = rows.isNotEmpty;
        continue;
      }
      final item = _item.firstMatch(line)?[1];
      final words = Text.rich(TextSpan(children: _spans(item ?? line, strong)), style: style);
      rows.add(Padding(
        padding: EdgeInsets.only(top: space ? 9 : (rows.isEmpty ? 0 : 3)),
        child: item == null
            ? words
            : Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Padding(padding: const EdgeInsets.only(left: 4, top: 9, right: 10), child: Container(width: 5, height: 5, decoration: BoxDecoration(shape: BoxShape.circle, color: context.ds.link))),
                Expanded(child: words),
              ]),
      ));
      space = false;
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: rows);
  }
}

class _Problem extends StatelessWidget {
  const _Problem(this.text, {required this.onRetry});
  final String text;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.fromLTRB(14, 8, 8, 8),
        decoration: BoxDecoration(color: c.warnSoft, borderRadius: BorderRadius.circular(16)),
        child: Row(children: [
          TIcon(TIcons.warn, size: 18, color: c.warn),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: context.strong.copyWith(fontSize: 13.5, color: c.warn))),
          const SizedBox(width: 8),
          TButton.tonal('Try again', small: true, onTap: onRetry),
        ]),
      ),
    );
  }
}

/// Three dots that light up in turn, and what is going on.
class _Dots extends StatefulWidget {
  const _Dots(this.text);
  final String text;

  @override
  State<_Dots> createState() => _DotsState();
}

class _DotsState extends State<_Dots> with SingleTickerProviderStateMixin {
  late final _spin = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    reduceMotion(context) ? _spin.stop() : _spin.repeat();
  }

  @override
  void dispose() {
    _spin.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        child: Row(children: [
          AnimatedBuilder(
            animation: _spin,
            builder: (context, _) => Row(children: [
              for (var i = 0; i < 3; i++)
                Padding(
                  padding: const EdgeInsets.only(right: 4),
                  child: Opacity(
                    opacity: .25 + .75 * math.max(0, math.sin((_spin.value - i * .16) * 2 * math.pi)),
                    child: Container(width: 7, height: 7, decoration: BoxDecoration(shape: BoxShape.circle, color: context.ds.link)),
                  ),
                ),
            ]),
          ),
          const SizedBox(width: 8),
          Expanded(child: Text(widget.text, style: context.sub.copyWith(fontSize: 13.5, fontWeight: FontWeight.w600))),
        ]),
      );
}
