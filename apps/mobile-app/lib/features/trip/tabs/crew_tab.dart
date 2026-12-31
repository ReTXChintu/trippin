import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme.dart';
import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';
import '../connected_apps.dart';
import '../kit/place_kit.dart';
import '../kit/place_photo.dart';
import '../sheets/place_sheet.dart';
import 'tab_kit.dart';
import 'trip_ideas.dart';

/// Something said about the trip, a stop or a place.
class TripComment {
  TripComment.fromJson(Map j)
      : id = '${j['id'] ?? ''}',
        type = '${j['targetType'] ?? 'trip'}',
        targetId = '${j['targetId'] ?? ''}',
        about = filled('${j['targetLabel'] ?? ''}'),
        userId = '${j['userId'] ?? ''}',
        userName = '${j['userName'] ?? ''}',
        text = '${j['text'] ?? ''}',
        at = DateTime.tryParse('${j['createdAt'] ?? ''}')?.toLocal();
  final String id, type, targetId, userId, userName, text;
  final String? about;
  final DateTime? at;
}

/// Everything said on a trip, oldest first. Online only.
final tripCommentsProvider = FutureProvider.autoDispose.family<List<TripComment>, String>((ref, id) async {
  final data = await ref.read(apiProvider).get('/trips/$id/comments');
  return (data['comments'] as List? ?? const []).whereType<Map>().map(TripComment.fromJson).toList();
});

typedef Crew = ({Map<String, String> emails, List<({String email, String role})> pending});

/// What the saved trip doesn't know about its people: their emails, and who hasn't joined yet.
final tripCrewProvider = FutureProvider.autoDispose.family<Crew, String>((ref, id) async {
  final data = await ref.read(apiProvider).get('/trips/$id/members');
  return (
    emails: {for (final m in (data['members'] as List? ?? const []).whereType<Map>()) '${m['id']}': '${m['email'] ?? ''}'},
    pending: [for (final p in (data['pending'] as List? ?? const []).whereType<Map>()) (email: '${p['email'] ?? ''}', role: '${p['role'] ?? 'editor'}')],
  );
});

String roleWords(String role) => switch (role) { 'owner' => 'Owner', 'viewer' => 'Can vote', _ => 'Can edit' };

/// Who's coming, what they want, the shared money and photos, and what everyone is saying.
class CrewTab extends ConsumerStatefulWidget {
  const CrewTab({super.key, required this.trip, required this.canEdit});
  final TripBundle trip;
  final bool canEdit;

  @override
  ConsumerState<CrewTab> createState() => _CrewTabState();
}

class _CrewTabState extends ConsumerState<CrewTab> {
  final _say = TextEditingController();
  bool _sending = false, _all = false;

  TripBundle get trip => widget.trip;

  @override
  void dispose() {
    _say.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = filled(_say.text);
    if (text == null || _sending) return;
    setState(() => _sending = true);
    final api = ref.read(apiProvider);
    final ok = await tryChange(context, () => api.post('/trips/${trip.id}/comments', body: {'targetType': 'trip', 'targetId': '', 'text': text}));
    if (!mounted) return;
    if (ok) {
      _say.clear();
      ref.invalidate(tripCommentsProvider(trip.id));
      await ref.read(tripCommentsProvider(trip.id).future).then((_) {}, onError: (_) {});
    }
    if (mounted) setState(() => _sending = false);
  }

  Future<void> _unsay(TripComment c) async {
    if (!await confirmSheet(context, title: 'Delete this?', text: '“${c.text}”', yes: 'Delete') || !mounted) return;
    final api = ref.read(apiProvider);
    final ok = await tryChange(context, () => api.delete('/trips/${trip.id}/comments/${c.id}'));
    if (ok && mounted) ref.invalidate(tripCommentsProvider(trip.id));
  }

  /// The place a comment is about, when it's still in the trip.
  String? _placeOf(TripComment c) => switch (c.type) {
        'place' => trip.places.containsKey(c.targetId) ? c.targetId : null,
        'stop' => trip.days.expand((d) => d.stops).where((s) => s.id == c.targetId && s.placeId.isNotEmpty).firstOrNull?.placeId,
        _ => null,
      };

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(sessionProvider).user?['id'] as String?;
    final owner = trip.roleOf(me) == 'owner';
    final session = ref.watch(sessionProvider);
    // A trip saved by an older version doesn't list its people; you're there at least.
    final people = trip.people.isNotEmpty ? trip.people : [TripPerson(id: me ?? '', name: session.name.isEmpty ? 'You' : session.name, avatar: session.avatar, role: trip.roleOf(me))];
    final crew = ref.watch(tripCrewProvider(trip.id)).valueOrNull;
    final wanted = [for (final p in trip.places.values) if ((trip.votes[p.id] ?? const []).isNotEmpty) p]
      ..sort((a, b) {
        final x = trip.votes[a.id]!.length, y = trip.votes[b.id]!.length;
        return x != y ? y - x : fameOf(b).compareTo(fameOf(a));
      });
    final talk = ref.watch(tripCommentsProvider(trip.id));
    final said = talk.valueOrNull ?? const <TripComment>[];
    final shown = _all || said.length <= 8 ? said : said.sublist(said.length - 8);

    return TabScroll(name: 'crew-${trip.id}', children: [
      Entrance(
        child: TCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            _People(
              people: people,
              me: me,
              onTap: owner ? (p) => p.role == 'owner' ? null : () => _person(p, crew?.emails[p.id]) : (_) => null,
            ),
            if (people.length == 1) ...[
              const SizedBox(height: 10),
              Text(widget.canEdit ? 'Just you so far. Better with company?' : 'Just one person so far.', textAlign: TextAlign.center, style: context.sub),
            ],
            if (widget.canEdit) ...[
              const SizedBox(height: 12),
              TButton.tonal('Invite someone', small: true, wide: true, icon: TIcons.link, onTap: () => showInvite(context, trip: trip)),
            ],
            if (crew != null && crew.pending.isNotEmpty) ...[
              const SizedBox(height: 10),
              for (final p in crew.pending) ...[
                const Divider(),
                TRow(
                  title: p.email,
                  subtitle: 'Invited, joins when they first sign in',
                  icon: TIcons.clock,
                  trailing: widget.canEdit ? TLink('Cancel', onTap: () => _withdraw(p.email)) : const Tag('Invited'),
                ),
              ],
            ],
          ]),
        ),
      ),
      if (wanted.isNotEmpty)
        Entrance(
          index: 1,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const SectionHeader('Most wanted', size: 19),
            const SizedBox(height: 10),
            TCardList(children: [for (final p in wanted.take(5)) _wanted(p, me, people.length)]),
          ]),
        ),
      Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        // Brings its own heading, with room above it.
        Transform.translate(offset: const Offset(0, -12), child: ConnectedAppsSection(tripId: trip.id)),
        const SectionHeader('What everyone is saying', size: 19),
      ]),
      if (said.length > shown.length) Align(alignment: Alignment.centerLeft, child: TLink('See ${said.length - shown.length} earlier', onTap: () => setState(() => _all = true))),
      for (final c in shown)
        _Bubble(
          comment: c,
          person: people.where((p) => p.id == c.userId).firstOrNull,
          mine: c.userId == me,
          onOpen: _placeOf(c) == null ? null : () => showPlaceSheet(context, tripId: trip.id, placeId: _placeOf(c)!),
          onDelete: c.userId == me || owner ? () => _unsay(c) : null,
        ),
      if (talk.isLoading && said.isEmpty)
        const Center(child: Padding(padding: EdgeInsets.all(12), child: CircularProgressIndicator()))
      else if (talk.hasError && said.isEmpty)
        QuietNote(sayError(talk.error!), onRetry: () => ref.invalidate(tripCommentsProvider(trip.id)))
      else if (said.isEmpty)
        Text(people.length > 1 ? 'Nobody has said anything yet. Go first?' : 'Leave a note here, and whoever joins will see it.', style: context.sub),
      Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(
          child: Semantics(
            label: 'Say something to the crew',
            child: TextField(
              controller: _say,
              minLines: 1,
              maxLines: 4,
              maxLength: 2000,
              textCapitalization: TextCapitalization.sentences,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(hintText: 'Say something', counterText: ''),
            ),
          ),
        ),
        const SizedBox(width: 10),
        Padding(padding: const EdgeInsets.only(bottom: 2), child: TButton('Send', small: true, busy: _sending, onTap: _say.text.trim().isEmpty ? null : _send)),
      ]),
    ]);
  }

  Widget _wanted(Place p, String? me, int of) {
    final fans = wantedBy(trip, trip.votes[p.id]!, me);
    final on = trip.onPlan[p.id];
    final n = trip.votes[p.id]!.length;
    return TRow(
      title: p.name,
      subtitle: [of > 1 ? (n >= of ? 'Everyone wants to go' : '$n of $of want to go') : 'You want to go', if (on != null) whenWords(on.day, on.stop)].join(', '),
      leading: ClipRRect(
        borderRadius: BorderRadius.circular(Ds.rMd),
        child: SizedBox(width: 48, height: 48, child: PlacePhoto(tripId: trip.id, photoName: p.photoName, group: lookOfPlace(p).group)),
      ),
      minHeight: 68,
      trailing: AvatarStack(people: faces(fans), size: 26, max: 3),
      onTap: () => showPlaceSheet(context, tripId: trip.id, placeId: p.id),
    );
  }

  Future<void> _withdraw(String email) async {
    final home = lastingContext(context), plan = ref.read(planServiceProvider);
    final ok = await tryChange(context, () => plan.tripCall('DELETE', trip.id, '/members', query: {'email': email}));
    if (!ok) return;
    if (mounted) ref.invalidate(tripCrewProvider(trip.id));
    if (home.mounted) showToast(home, 'Invite cancelled');
  }

  void _person(TripPerson p, String? email) => showTSheet<void>(context, builder: (_) => _PersonSheet(tripId: trip.id, person: p, email: email));
}

/// Everyone on the trip: faces, names, what they can do. A row that wraps when there are many.
class _People extends StatelessWidget {
  const _People({required this.people, required this.me, required this.onTap});
  final List<TripPerson> people;
  final String? me;
  final VoidCallback? Function(TripPerson) onTap;

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final least = MediaQuery.textScalerOf(context).scale(56) + 4;
        final across = (box.maxWidth ~/ least).clamp(3, 6);
        final wide = box.maxWidth / (people.length < across ? people.length.clamp(1, across) : across);
        return Wrap(runSpacing: 12, alignment: WrapAlignment.center, children: [
          for (final p in people)
            SizedBox(
              width: wide,
              child: _person(context, p),
            ),
        ]);
      });

  Widget _person(BuildContext context, TripPerson p) {
    final tap = onTap(p);
    final body = Column(children: [
      Avatar(name: p.name, url: p.avatar, size: 50),
      const SizedBox(height: 4),
      Text(shortName(p, me), maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: context.strong.copyWith(fontSize: 12)),
      Text(roleWords(p.role), textAlign: TextAlign.center, style: context.sub.copyWith(fontSize: 11.5)),
    ]);
    if (tap == null) return Semantics(container: true, label: '${shortName(p, me)}, ${roleWords(p.role)}', excludeSemantics: true, child: body);
    return Pressable(onTap: tap, label: '${shortName(p, me)}, ${roleWords(p.role)}. Change', child: body);
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.comment, required this.person, required this.mine, required this.onOpen, required this.onDelete});
  final TripComment comment;
  final TripPerson? person;
  final bool mine;
  final VoidCallback? onOpen, onDelete;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final name = person?.name ?? comment.userName;
    final about = [if (comment.about != null) 'on ${comment.about}', if (comment.at != null) ago(comment.at!)].join(', ');
    const shape = BorderRadius.only(topLeft: Radius.circular(6), topRight: Radius.circular(18), bottomLeft: Radius.circular(18), bottomRight: Radius.circular(18));
    final words = Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text.rich(TextSpan(children: [
        TextSpan(text: mine ? 'You' : name.split(' ').first, style: context.strong.copyWith(fontSize: 13)),
        TextSpan(text: '  $about', style: context.sub),
      ])),
      const SizedBox(height: 1),
      Text(comment.text, style: Theme.of(context).textTheme.bodyMedium),
    ]);
    final inside = Padding(padding: EdgeInsets.fromLTRB(12, 10, onDelete == null ? 12 : 0, 10), child: words);
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Avatar(name: name, url: person?.avatar, size: 38),
      const SizedBox(width: 10),
      Expanded(
        child: Container(
          decoration: BoxDecoration(color: c.card, borderRadius: shape, border: Border.all(color: c.line)),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: onOpen == null ? inside : Pressable(onTap: onOpen, child: inside),
            ),
            if (onDelete != null) TIconButton(TIcons.trash, label: 'Delete “${comment.text}”', iconSize: 16, fg: c.sub, onTap: onDelete),
          ]),
        ),
      ),
    ]);
  }
}

const _roles = {'editor': 'Edit the plan', 'viewer': 'View and vote'};

/// What one person can do on the trip. Only the owner gets here.
class _PersonSheet extends ConsumerStatefulWidget {
  const _PersonSheet({required this.tripId, required this.person, this.email});
  final String tripId;
  final TripPerson person;
  final String? email;

  @override
  ConsumerState<_PersonSheet> createState() => _PersonSheetState();
}

class _PersonSheetState extends ConsumerState<_PersonSheet> {
  late String _role = widget.person.role;
  bool _busy = false;
  String? _error;

  Future<void> _run(Future<void> Function(PlanService) work, String said) async {
    final home = lastingContext(context), nav = Navigator.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await work(ref.read(planServiceProvider));
      if (!mounted) return;
      nav.pop();
      if (home.mounted) showToast(home, said);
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
    final p = widget.person, first = shortName(p, null);
    return TSheet(
      title: p.name,
      subtitle: filled(widget.email ?? ''),
      gap: 14,
      footer: TButton('Save', wide: true, busy: _busy, onTap: _role == p.role ? null : () => _run((s) => s.tripCall('PATCH', widget.tripId, '/members/${p.id}/role', body: {'role': _role}), '$first can ${_role == 'viewer' ? 'view and vote' : 'edit the plan'} now')),
      children: [
        ChipField<String>('What can $first do on this trip?', choices: _roles, selected: (r) => r == _role, onTap: (r) => setState(() => _role = r)),
        if (_error != null) SheetError(_error!),
        TButton.danger('Remove from the trip', wide: true, onTap: _busy
            ? null
            : () async {
                final yes = await confirmSheet(context, title: 'Remove $first?', text: '$first won’t see this trip any more. You can invite them again later.', yes: 'Remove', no: 'Keep them');
                if (yes && mounted) await _run((s) => s.tripCall('DELETE', widget.tripId, '/members', query: {'memberUserId': p.id}), '$first is off the trip');
              }),
      ],
    );
  }
}

/// A link to paste in the group, or an email.
Future<void> showInvite(BuildContext context, {required TripBundle trip}) => showTSheet<void>(context, builder: (_) => _InviteSheet(trip: trip));

class _InviteSheet extends ConsumerStatefulWidget {
  const _InviteSheet({required this.trip});
  final TripBundle trip;

  @override
  ConsumerState<_InviteSheet> createState() => _InviteSheetState();
}

class _InviteSheetState extends ConsumerState<_InviteSheet> {
  final _email = TextEditingController();
  String _role = 'editor';
  ({String role, String url})? _link;
  String? _busy, _error, _said;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _run(String what, Future<void> Function() work) async {
    setState(() {
      _busy = what;
      _error = _said = null;
    });
    try {
      await work();
    } catch (e) {
      if (mounted) _error = sayError(e);
    }
    if (mounted) setState(() => _busy = null);
  }

  Future<void> _copy({bool fresh = false}) => _run(fresh ? 'fresh' : 'link', () async {
        final data = await ref.read(apiProvider).post('/trips/${widget.trip.id}/invites', body: {'role': _role, if (fresh) 'reset': true});
        final url = '${data['url'] ?? ''}';
        await Clipboard.setData(ClipboardData(text: url));
        if (!mounted) return;
        _link = (role: _role, url: url);
        _said = fresh ? 'New link copied. The old one no longer works.' : 'Link copied. Paste it in the group.';
      });

  Future<void> _send() async {
    final to = filled(_email.text);
    if (to == null || !to.contains('@')) return setState(() => _error = 'That doesn’t look like an email address.');
    await _run('email', () async {
      final data = await ref.read(planServiceProvider).tripCall('POST', widget.trip.id, '/members', body: {'email': to});
      if (!mounted) return;
      _email.clear();
      _said = data['invited'] == true ? 'Invite sent. They join when they first sign in.' : 'They’re on the trip.';
      ref.invalidate(tripCrewProvider(widget.trip.id));
    });
  }

  @override
  Widget build(BuildContext context) {
    final link = _link?.role == _role ? _link : null;
    return TSheet(
      title: 'Invite to the trip',
      subtitle: widget.trip.title,
      gap: 14,
      children: [
        ChipField<String>('They can', choices: _roles, selected: (r) => r == _role, onTap: (r) => setState(() {
              _role = r;
              _said = _error = null;
            })),
        TButton('Copy the link', icon: TIcons.link, wide: true, busy: _busy == 'link', onTap: _busy != null ? null : _copy),
        if (_said != null)
          Semantics(
            liveRegion: true,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(color: context.ds.goodSoft, borderRadius: BorderRadius.circular(Ds.rLg)),
              child: Row(children: [
                TIcon(TIcons.check, size: 18, color: context.ds.good),
                const SizedBox(width: 10),
                Expanded(child: Text(_said!, style: context.strong.copyWith(fontSize: 13, color: context.ds.good))),
              ]),
            ),
          ),
        if (link != null)
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SelectableText(link.url, style: context.sub),
            TLink('Make a new link', onTap: _busy != null ? null : () => _copy(fresh: true)),
          ])
        else
          Text('Anyone with it can join for 14 days.', style: context.sub),
        if (_role == 'editor')
          TextBox(
            'Or by email',
            controller: _email,
            placeholder: 'kabir@example.com',
            keyboard: TextInputType.emailAddress,
            onSubmitted: (_) => _send(),
          ),
        if (_role == 'editor') TButton.tonal('Send invite', wide: true, busy: _busy == 'email', onTap: _busy != null ? null : _send),
        if (_error != null) SheetError(_error!),
      ],
    );
  }
}
