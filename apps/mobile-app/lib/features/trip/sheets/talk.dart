import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';

/// Something someone said about a place, a stop or the whole trip.
class TripComment {
  const TripComment({required this.id, required this.about, required this.userId, required this.name, required this.text});
  factory TripComment.fromJson(Json j) =>
      TripComment(id: '${j['id']}', about: '${j['targetId'] ?? ''}', userId: '${j['userId'] ?? ''}', name: '${j['userName'] ?? 'Someone'}', text: '${j['text'] ?? ''}');
  final String id, about, userId, name, text;
}

final placeCommentsProvider = FutureProvider.autoDispose.family<List<TripComment>, String>((ref, tripId) async {
  final data = await ref.read(apiProvider).get('/trips/$tripId/comments');
  return (data['comments'] as List? ?? const []).whereType<Map>().map((e) => TripComment.fromJson(e.cast<String, dynamic>())).toList();
});

/// Who wants to go here, a heart to join them, and what people say about it. Everyone on the trip
/// can do both, even those who can't change the plan.
class PlaceTalk extends ConsumerStatefulWidget {
  const PlaceTalk({super.key, required this.trip, required this.placeId, required this.name, this.stopId});
  final TripBundle trip;
  final String placeId, name;

  /// Comments made on the stop (on the website) belong here too.
  final String? stopId;

  @override
  ConsumerState<PlaceTalk> createState() => _PlaceTalkState();
}

class _PlaceTalkState extends ConsumerState<PlaceTalk> {
  final _text = TextEditingController();
  bool? _mine;
  var _sending = false;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _heart(bool on) async {
    setState(() => _mine = on);
    try {
      await ref.read(planServiceProvider).tripCall('POST', widget.trip.id, '/votes', body: {'placeId': widget.placeId, 'voted': on});
    } catch (e) {
      if (mounted) showToast(context, '$e');
    }
    if (mounted) setState(() => _mine = null);
  }

  Future<void> _send() async {
    final text = _text.text.trim();
    if (text.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      await ref.read(apiProvider).post('/trips/${widget.trip.id}/comments', body: {'targetType': 'place', 'targetId': widget.placeId, 'targetLabel': widget.name, 'text': text});
      _text.clear();
      ref.invalidate(placeCommentsProvider(widget.trip.id));
    } catch (e) {
      if (mounted) showToast(context, '$e');
    }
    if (mounted) setState(() => _sending = false);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final trip = widget.trip;
    final me = '${ref.watch(sessionProvider).user?['id'] ?? ''}';
    final voters = {...?trip.votes[widget.placeId]};
    if (_mine != null) _mine! ? voters.add(me) : voters.remove(me);
    final mine = voters.contains(me);
    final who = [for (final p in trip.people) if (voters.contains(p.id)) p];
    final all = trip.people.length;
    final said = [
      for (final m in ref.watch(placeCommentsProvider(trip.id)).valueOrNull ?? const <TripComment>[])
        if (m.about == widget.placeId || (widget.stopId != null && m.about == widget.stopId)) m,
    ];
    String? face(String id) => trip.people.where((p) => p.id == id).firstOrNull?.avatar;
    return TCard(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          if (who.isNotEmpty) ...[AvatarStack(people: [for (final p in who) (name: p.name, url: p.avatar)]), const SizedBox(width: 10)],
          Expanded(child: Text(voters.isEmpty ? 'Who wants to go?' : (all > 1 ? '${voters.length} of $all want this' : 'You want this'), style: context.sub)),
          const SizedBox(width: 8),
          TChip(mine ? 'You too' : 'Me too', icon: TIcons.heart, selected: mine, label: mine ? 'You want to go. Take your heart back' : 'I want to go', onTap: _mine != null ? null : () => _heart(!mine)),
        ]),
        for (final m in said) ...[
          const SizedBox(height: 10),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Avatar(name: m.name, url: face(m.userId)),
            const SizedBox(width: 8),
            Flexible(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(color: c.soft, borderRadius: const BorderRadius.only(topLeft: Radius.circular(5), topRight: Radius.circular(14), bottomLeft: Radius.circular(14), bottomRight: Radius.circular(14))),
                child: Text.rich(TextSpan(children: [
                  TextSpan(text: '${m.userId == me ? 'You' : m.name.split(' ').first}  ', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                  TextSpan(text: m.text),
                ], style: TextStyle(fontFamily: Ds.sans, fontSize: 14, height: 1.4, color: c.ink))),
              ),
            ),
          ]),
        ],
        const SizedBox(height: 10),
        Row(children: [
          Expanded(
            child: Semantics(
              label: 'Comment on ${widget.name}',
              child: TextField(controller: _text, onSubmitted: (_) => _send(), textInputAction: TextInputAction.send, textCapitalization: TextCapitalization.sentences, decoration: const InputDecoration(hintText: 'Say something about it')),
            ),
          ),
          const SizedBox(width: 8),
          TButton.tonal('Send', small: true, busy: _sending, onTap: _sending ? null : _send),
        ]),
      ]),
    );
  }
}
