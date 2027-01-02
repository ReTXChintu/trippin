import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config.dart';
import '../../core/look.dart';
import '../../core/theme.dart';
import '../../data/account.dart';
import '../../data/app_state.dart';
import '../../data/models.dart';
import '../../data/offline_store.dart';
import '../../data/updates.dart';
import '../../data/voices.dart';
import '../../shared/widgets.dart';

final _tileSizeProvider = FutureProvider.autoDispose<double>((ref) => ref.read(tilesProvider).sizeMb().catchError((_) => 0.0));

/// The Me tab: who's signed in, the look, notifications, keys, linked apps and what's on the phone.
class MeScreen extends ConsumerWidget {
  const MeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(sessionProvider);
    final sections = <Widget>[
      Row(children: [
        Avatar(name: session.name, url: session.avatar, size: 68),
        const SizedBox(width: 14),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Semantics(header: true, child: Text(session.name.isEmpty ? 'Me' : session.name, style: context.head(25))),
            if (session.email.isNotEmpty) Text(session.email, style: context.sub),
          ]),
        ),
      ]),
      if (session.needsSignIn)
        Notice(
          text: 'Sign in again to sync. Saved trips still work.',
          icon: Icons.lock_clock_outlined,
          tone: 'warn',
          action: TextButton(onPressed: () => context.push('/login'), child: const Text('Sign in')),
        ),
      const LookPicker(),
      const _Notifications(),
      const _Keys(),
      const _LinkedApps(),
      const _OnThisPhone(),
      const _About(),
      TButton.danger('Sign out', wide: true, onTap: () => _signOut(context, ref)),
    ];
    return ListView.separated(
      padding: EdgeInsets.fromLTRB(16, MediaQuery.paddingOf(context).top + 18, 16, 88),
      itemCount: sections.length,
      separatorBuilder: (_, _) => const SizedBox(height: 14),
      itemBuilder: (_, i) => Entrance(index: i, child: sections[i]),
    );
  }

  Future<void> _signOut(BuildContext context, WidgetRef ref) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Sign out?'),
        content: const Text('Saved trips and offline maps are removed from this phone.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          FilledButton(style: dsDangerFilled(c), onPressed: () => Navigator.pop(c, true), child: const Text('Sign out')),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final session = ref.read(sessionProvider.notifier);
    // From Trips, so the next sign-in starts there and not back on this page.
    context.go('/');
    await session.signOut();
  }
}

/// A card with a heading, for the parts of Me that need one.
class _Part extends StatelessWidget {
  const _Part({required this.title, this.subtitle, required this.child, this.gap = 10});
  final String title;
  final String? subtitle;
  final Widget child;
  final double gap;

  @override
  Widget build(BuildContext context) => TCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SectionHeader(title, size: 17, subtitle: subtitle),
          SizedBox(height: gap),
          child,
        ]),
      );
}

/// Pop, Night or Clean. Tapping one changes the whole app at once and is kept on the phone.
class LookPicker extends ConsumerWidget {
  const LookPicker({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final chosen = ref.watch(lookProvider);
    return _Part(
      title: 'Look',
      child: IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final look in TrippinLook.values) ...[
            if (look.index > 0) const SizedBox(width: 10),
            Expanded(child: _LookTile(look: look, chosen: look == chosen, onTap: () => ref.read(lookProvider.notifier).set(look))),
          ],
        ]),
      ),
    );
  }
}

class _LookTile extends StatelessWidget {
  const _LookTile({required this.look, required this.chosen, required this.onTap});
  final TrippinLook look;
  final bool chosen;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = look.colors;
    return Pressable(
      onTap: onTap,
      selected: chosen,
      label: '${look.label} look',
      radius: 16,
      child: Container(
        constraints: const BoxConstraints(minHeight: 84),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: c.bg,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(width: 3, color: chosen ? context.ds.fill : context.ds.line),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Row(children: [
            for (final (i, dot) in [c.fill, c.tag, c.sun].indexed)
              Flexible(
                child: Container(
                  margin: EdgeInsets.only(left: i == 0 ? 0 : 4),
                  constraints: const BoxConstraints(maxWidth: 18, maxHeight: 18),
                  child: AspectRatio(aspectRatio: 1, child: DecoratedBox(decoration: BoxDecoration(shape: BoxShape.circle, color: dot))),
                ),
              ),
          ]),
          const SizedBox(height: 8),
          Text(look.label, style: context.strong.copyWith(color: c.ink)),
        ]),
      ),
    );
  }
}

class _Notifications extends ConsumerWidget {
  const _Notifications();

  Future<void> _update(WidgetRef ref, AppSettings next) async {
    if (next.any) await ref.read(remindersProvider).requestPermission();
    await ref.read(tripServiceProvider).setSettings(next);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(settingsProvider).valueOrNull ?? AppSettings();
    final sample = leavePing(s.voice, place: 'Chapora Fort', leave: '4:10 pm', away: '25 min', arrive: '4:35 pm', seed: 'a');
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      _Part(
        title: 'How Trippin talks to you',
        subtitle: s.voice.about,
        gap: 10,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final v in TrippinVoice.values) TChip(v.label, label: '${v.label} voice', selected: v == s.voice, onTap: () => _update(ref, s.copyWith(voice: v))),
          ]),
          const SizedBox(height: 12),
          _Sample(sample),
        ]),
      ),
      const SizedBox(height: 14),
      TCardList(children: [
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TSwitchRow(
            title: 'Time to leave',
            subtitle: '${s.leadMinutes} minutes before you need to set off',
            value: s.reminders,
            onChanged: (v) => _update(ref, s.copyWith(reminders: v)),
          ),
          if (s.reminders)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Wrap(spacing: 6, runSpacing: 6, children: [
                for (final m in const [5, 10, 15, 20, 30])
                  TChip('$m', label: '$m minutes before', selected: m == s.leadMinutes, onTap: () => _update(ref, s.copyWith(leadMinutes: m))),
              ]),
            ),
        ]),
        TSwitchRow(
          title: 'Morning plan',
          subtitle: 'The day in one look, 45 minutes before you set off',
          value: s.morningBrief,
          onChanged: (v) => _update(ref, s.copyWith(morningBrief: v)),
        ),
        TSwitchRow(title: 'Sunset nudge', subtitle: 'An hour before, with where to watch it from', value: s.sunset, onChanged: (v) => _update(ref, s.copyWith(sunset: v))),
        TSwitchRow(title: 'News from the crew', subtitle: 'Who joined, comments, and new dates', value: s.crew, onChanged: (v) => _update(ref, s.copyWith(crew: v))),
        TSwitchRow(title: 'Countdown', subtitle: '30, 7, 3 and 1 days before you go', value: s.extras, onChanged: (v) => _update(ref, s.copyWith(extras: v))),
      ]),
      const SizedBox(height: 8),
      Text('Trips you’ve saved on this phone remind you with no signal. Between 10 pm and 8 am you only hear when it’s time to leave.', style: context.sub),
    ]);
  }
}

/// A notification as it would look, in the voice just picked.
class _Sample extends StatelessWidget {
  const _Sample(this.ping);
  final Ping ping;

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Example: ${ping.title}. ${ping.body}',
        excludeSemantics: true,
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: context.ds.soft, borderRadius: BorderRadius.circular(16)),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const MilestoneMark(height: 30),
            const SizedBox(width: 12),
            Expanded(
              child: AnimatedSwitcher(
                duration: motion(context, Ds.dur),
                layoutBuilder: (now, before) => Stack(children: [...before, ?now]),
                child: Column(key: ValueKey(ping.title), crossAxisAlignment: CrossAxisAlignment.start, children: [Text(ping.title, style: context.strong), Text(ping.body, style: context.sub)]),
              ),
            ),
          ]),
        ),
      );
}

class _Keys extends ConsumerWidget {
  const _Keys();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final keys = ref.watch(ownKeysProvider);
    final saved = keys.valueOrNull;
    return _Part(
      title: 'Your own keys',
      subtitle: 'Optional. Use your own AI or Google Maps account.',
      gap: 4,
      child: saved == null
          ? (keys.isLoading
              ? const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator()))
              : TRow(title: 'Couldn’t load your keys', subtitle: 'You need a connection for this', trailing: TLink('Try again', onTap: () => ref.invalidate(ownKeysProvider))))
          : Column(children: [
              for (final k in OwnKey.values) ...[
                if (k.index > 0) const Divider(),
                TRow(
                  icon: k == OwnKey.googleMaps ? TIcons.pin : TIcons.spark,
                  title: k.label,
                  subtitle: saved.containsKey(k) ? (saved[k] == null ? 'Added' : 'Ends in ${saved[k]}') : 'Not added',
                  onTap: () => showTSheet(context, builder: (_) => _KeySheet(k, has: saved.containsKey(k))),
                ),
              ],
            ]),
    );
  }
}

class _KeySheet extends ConsumerStatefulWidget {
  const _KeySheet(this.which, {required this.has});
  final OwnKey which;
  final bool has;

  @override
  ConsumerState<_KeySheet> createState() => _KeySheetState();
}

class _KeySheetState extends ConsumerState<_KeySheet> {
  final _text = TextEditingController();
  bool _saving = false, _removing = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() send, String done) async {
    setState(() => _error = null);
    try {
      await send();
      if (!mounted) return;
      showToast(context, done);
      Navigator.of(context).pop();
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = '$e';
          _saving = _removing = false;
        });
      }
    }
  }

  void _save() {
    if (_text.text.trim().isEmpty) {
      setState(() => _error = 'Paste a key first.');
      return;
    }
    _saving = true;
    _run(() => ref.read(ownKeysProvider.notifier).save(widget.which, _text.text), 'Key saved');
  }

  void _remove() {
    _removing = true;
    _run(() => ref.read(ownKeysProvider.notifier).remove(widget.which), 'Key removed');
  }

  @override
  Widget build(BuildContext context) => TSheet(
        title: '${widget.which.label} key',
        subtitle: widget.has ? 'A new key replaces the one you have' : 'Trippin uses it for your trips only',
        footer: Row(children: [
          if (widget.has) ...[
            Expanded(child: TButton.danger('Remove', wide: true, busy: _removing, onTap: _saving ? null : _remove)),
            const SizedBox(width: 10),
          ],
          Expanded(child: TButton('Save key', wide: true, busy: _saving, onTap: _removing ? null : _save)),
        ]),
        children: [
          SecretField(label: '${widget.which.label} key', controller: _text, onSubmitted: (_) => _saving || _removing ? null : _save()),
          if (_error != null) Notice(text: _error!, icon: Icons.error_outline, tone: 'danger'),
        ],
      );
}

class _LinkedApps extends ConsumerWidget {
  const _LinkedApps();

  static const _apps = [
    (id: 'spendlog', name: 'SpendLog', icon: TIcons.rupee, does: 'Splits what the trip costs'),
    (id: 'inframe', name: 'InFrame', icon: TIcons.camera, does: 'One album for the trip’s photos'),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final trips = ref.watch(tripListProvider).valueOrNull?.trips ?? const <TripSummary>[];
    return TCardList(children: [
      for (final app in _apps)
        () {
          final linked = trips.where((t) => t.links.containsKey(app.id)).toList();
          return TRow(
            icon: app.icon,
            title: app.name,
            subtitle: app.does,
            trailing: Row(mainAxisSize: MainAxisSize.min, children: [
              Tag(linked.isEmpty ? 'Off' : '${linked.length} ${linked.length == 1 ? 'trip' : 'trips'}', tone: linked.isEmpty ? TagTone.quiet : TagTone.good),
              const SizedBox(width: 6),
              TIcon(TIcons.next, size: 18, color: context.ds.ink),
            ]),
            onTap: () => showTSheet(context, builder: (_) => _LinksSheet(app: app, trips: trips)),
          );
        }(),
    ]);
  }
}

/// Which trips an app is linked to. Linking is done trip by trip, on the trip's own page.
class _LinksSheet extends StatelessWidget {
  const _LinksSheet({required this.app, required this.trips});
  final ({String id, String name, TIconData icon, String does}) app;
  final List<TripSummary> trips;

  @override
  Widget build(BuildContext context) {
    final sorted = [...trips]..sort((a, b) => b.startDate.compareTo(a.startDate));
    return TSheet(
      title: app.name,
      subtitle: trips.isEmpty ? app.does : 'Open a trip to switch it on or off',
      gap: 0,
      children: [
        if (sorted.isEmpty) const EmptyState(mark: TIcons.link, title: 'No trips to link yet', text: 'Once you have a trip, you can link it from its page.'),
        for (final (i, t) in sorted.indexed) ...[
          if (i > 0) const Divider(),
          TRow(
            title: t.title,
            subtitle: dateRange(t.startDate, t.endDate),
            trailing: switch (t.links[app.id]) {
              null => const Tag('Off'),
              'linked' => const Tag('On', tone: TagTone.good),
              'error' => const Tag('Needs a look', tone: TagTone.bad),
              _ => const Tag('Setting up', tone: TagTone.warn),
            },
            onTap: () {
              Navigator.of(context).pop();
              GoRouter.of(context).push('/trip/${t.id}');
            },
          ),
        ],
      ],
    );
  }
}

String _mb(double mb) => '${mb.toStringAsFixed(1)} MB';

class _OnThisPhone extends ConsumerWidget {
  const _OnThisPhone();

  Future<void> _deleteMaps(BuildContext context, WidgetRef ref) async {
    await ref.read(tilesProvider).clear();
    for (final t in ref.read(savedTripsProvider)) {
      await ref.read(storeProvider).markMapsSaved(t.summary.id, false);
    }
    await ref.read(savedTripsProvider.notifier).reload();
    ref.invalidate(_tileSizeProvider);
    if (context.mounted) showToast(context, 'Offline maps deleted');
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedTripsProvider);
    final tiles = ref.watch(_tileSizeProvider).valueOrNull;
    final dataKb = saved.fold<int>(0, (a, t) => a + t.sizeKb);
    return TCardList(children: [
      TRow(
        icon: TIcons.save,
        title: saved.isEmpty ? 'No saved trips' : '${saved.length} saved ${saved.length == 1 ? 'trip' : 'trips'}',
        subtitle: saved.isEmpty ? 'Save a trip and it opens with no signal' : _mb(dataKb / 1024),
        onTap: saved.isEmpty ? null : () => showTSheet(context, builder: (_) => const _SavedSheet()),
      ),
      TRow(
        icon: TIcons.route,
        title: 'Offline maps',
        subtitle: tiles == null ? 'Checking…' : _mb(tiles),
        trailing: (tiles ?? 0) > 0 ? TLink('Delete', onTap: () => _confirmDelete(context, ref)) : null,
      ),
    ]);
  }

  Future<void> _confirmDelete(BuildContext context, WidgetRef ref) => showTSheet(
        context,
        builder: (sheet) => TSheet(
          title: 'Delete offline maps?',
          footer: Row(children: [
            Expanded(child: TButton.tonal('Keep them', wide: true, onTap: () => Navigator.of(sheet).pop())),
            const SizedBox(width: 10),
            Expanded(
              child: TButton.danger('Delete maps', wide: true, onTap: () {
                Navigator.of(sheet).pop();
                _deleteMaps(context, ref);
              }),
            ),
          ]),
          children: [Text('Your plans stay saved. Maps download again when you update a trip.', style: Theme.of(sheet).textTheme.bodyMedium)],
        ),
      );
}

class _SavedSheet extends ConsumerWidget {
  const _SavedSheet();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedTripsProvider);
    return TSheet(title: 'Saved on this phone', subtitle: 'These open with no signal', gap: 0, children: [
      for (final (i, s) in saved.indexed) ...[
        if (i > 0) const Divider(),
        TRow(
          title: s.summary.title,
          subtitle: 'Saved ${ago(s.savedAt)}, ${s.mapsSaved ? 'with maps' : 'no maps yet'}',
          onTap: () {
            Navigator.of(context).pop();
            GoRouter.of(context).push('/trip/${s.summary.id}');
          },
        ),
      ],
    ]);
  }
}

class _About extends ConsumerWidget {
  const _About();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final version = ref.watch(appVersionProvider).valueOrNull;
    final update = ref.watch(updateProvider);
    final newer = update.valueOrNull;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TCardList(children: [
        TRow(icon: TIcons.link, title: 'Trippin on the web', subtitle: Uri.tryParse(AppConfig.webUrl)?.host, onTap: openWebsite),
        TRow(
          icon: TIcons.gear,
          title: 'Trippin ${version ?? ''}'.trim(),
          subtitle: update.isLoading ? 'Checking for updates…' : (newer != null ? 'Version ${newer.version} is ready' : 'You have the latest'),
          trailing: newer != null
              ? TButton('Update', small: true, onTap: () => launchUrl(Uri.parse(newer.url), mode: LaunchMode.externalApplication))
              : TLink('Check', onTap: update.isLoading ? null : () => ref.invalidate(updateProvider)),
        ),
      ]),
      const SizedBox(height: 8),
      Text('Map data © OpenStreetMap contributors', style: context.sub),
    ]);
  }
}
