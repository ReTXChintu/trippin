import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/theme.dart';
import '../../data/alerts.dart';
import '../../data/app_state.dart';
import '../../data/models.dart';
import '../../data/updates.dart';
import '../../shared/widgets.dart';
import '../trip/today_card.dart';
import 'home_trips.dart';
import 'ticket_card.dart';

/// The last list seen, to show while the live one is on its way.
final _lastSeenProvider = FutureProvider.autoDispose<List<TripSummary>>((ref) => ref.read(storeProvider).cachedTripList().catchError((_) => <TripSummary>[]));

/// Home, the Trips tab: the next trip as a ticket, what's worth doing about it, and the others.
class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});
  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) => ref.read(tripServiceProvider).sync());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    ref.read(tripServiceProvider).sync();
    ref.read(alertsProvider.notifier).refresh();
  }

  Future<void> _refresh() async {
    ref.invalidate(updateProvider);
    ref.read(alertsProvider.notifier).refresh();
    await ref.read(tripServiceProvider).sync();
    ref.invalidate(tripListProvider);
    await ref.read(tripListProvider.future).catchError((_) => TripList(const []));
  }

  Future<void> _save(TripSummary t) async {
    try {
      await ref.read(tripServiceProvider).save(t.id);
      if (mounted) showToast(context, '${t.title} now works with no signal');
    } catch (e) {
      if (mounted) showToast(context, '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    // Signed in again: what the server refused before can be fetched now.
    ref.listen(sessionProvider.select((s) => s.needsSignIn), (was, now) {
      if (was != true || now) return;
      ref.read(tripServiceProvider).sync();
      ref.read(alertsProvider.notifier).refresh();
      ref.invalidate(tripListProvider);
    });
    final session = ref.watch(sessionProvider);
    final saved = ref.watch(savedTripsProvider);
    final list = ref.watch(tripListProvider);
    final lastSeen = ref.watch(_lastSeenProvider).valueOrNull ?? const <TripSummary>[];
    final progress = ref.watch(saveProgressProvider);
    final update = ref.watch(updateProvider).valueOrNull;
    final showUpdate = update != null && ref.watch(dismissedUpdateProvider) != update.buildNumber;

    final today = todayYmd();
    final trips = HomeTrips.sort(list.valueOrNull?.trips ?? lastSeen, saved, today);
    final savedIds = {for (final s in saved) s.summary.id};
    final next = trips.next;
    // Each trip that's on now gets its "Today" card, should two overlap.
    final running = [?next, ...trips.coming].where((t) => t.startDate.compareTo(today) <= 0);

    final sections = <Widget>[
      Row(children: [
        const Expanded(child: Align(alignment: Alignment.centerLeft, child: TrippinWordmark())),
        Pressable(
          onTap: () => context.go('/me'),
          label: 'Your profile',
          radius: 22,
          child: SizedBox(width: Ds.touch, height: Ds.touch, child: Center(child: Avatar(name: session.name, url: session.avatar, size: 40))),
        ),
      ]),
      if (showUpdate) _UpdateCard(update: update, onLater: () => ref.read(dismissedUpdateProvider.notifier).state = update.buildNumber),
      if (session.needsSignIn)
        Notice(
          text: 'Sign in again to sync. Saved trips still work.',
          icon: Icons.lock_clock_outlined,
          tone: 'warn',
          action: TextButton(onPressed: () => context.push('/login'), child: const Text('Sign in')),
        )
      else if (list.valueOrNull?.fromCache == true)
        const Notice(text: 'You’re offline. This is what’s saved on the phone.', icon: Icons.cloud_off_outlined, tone: 'warn'),
      if (next != null) ...[
        TicketCard(trip: next, today: today, offline: savedIds.contains(next.id), onTap: () => context.push('/trip/${next.id}')),
        for (final t in running) TodayCard(tripId: t.id),
        _Nudges(trip: next, saved: savedIds.contains(next.id), today: today, busy: progress[next.id], onSave: () => _save(next)),
      ] else if (list.isLoading && trips.isEmpty)
        const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
      else
        TCard(
          child: EmptyState(
            art: const MilestoneMark(height: 64),
            title: trips.isEmpty ? 'Where to first?' : 'Nothing coming up',
            text: list.valueOrNull?.fromCache == true && trips.isEmpty ? 'Go online once to see your trips here.' : 'Plan a trip on the Trippin website and it shows up here.',
            action: TButton('Plan a trip', icon: TIcons.plus, onTap: () => showNewTripSheet(context)),
          ),
        ),
      if (trips.coming.isNotEmpty) ...[
        const SectionHeader('Your other trips'),
        _Grid([for (final t in trips.coming) _TripTile(trip: t, subtitle: dateSpan(t.startDate, t.endDate), saved: savedIds.contains(t.id), busy: progress[t.id], onSave: () => _save(t))]),
      ],
      if (trips.past.isNotEmpty) ...[
        const SectionHeader('Past trips'),
        _Grid([for (final t in trips.past) _TripTile(trip: t, subtitle: doneIn(t.endDate, today), saved: savedIds.contains(t.id), busy: progress[t.id], onSave: () => _save(t), over: true)]),
      ],
    ];

    return RefreshIndicator(
      onRefresh: _refresh,
      edgeOffset: MediaQuery.paddingOf(context).top,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(16, MediaQuery.paddingOf(context).top + 14, 16, 88),
        itemCount: sections.length,
        separatorBuilder: (_, _) => const SizedBox(height: 14),
        itemBuilder: (_, i) => Entrance(index: i, child: sections[i]),
      ),
    );
  }
}

/// "Plan a trip": the form is on the website, so this says so and opens it there.
Future<void> showNewTripSheet(BuildContext context) => showTSheet(
      context,
      builder: (context) => TSheet(
        title: 'Plan a trip',
        subtitle: 'New trips start on the Trippin website for now',
        footer: TButton(
          'Open the website',
          icon: TIcons.link,
          wide: true,
          onTap: () async {
            Navigator.of(context).pop();
            // By way of the sign-in page: Android would hand a /trips/ address straight back to this app.
            await openWebsite('/login?callbackUrl=${Uri.encodeComponent('/trips/new')}');
          },
        ),
        children: const [
          TRow(icon: TIcons.cal, title: 'Say where and when', subtitle: 'Trippin makes the day-by-day plan'),
          TRow(icon: TIcons.save, title: 'Then come back here', subtitle: 'Pull down on Trips and it’s on your phone'),
        ],
      ),
    );

class _UpdateCard extends StatelessWidget {
  const _UpdateCard({required this.update, required this.onLater});
  final AppUpdate update;
  final VoidCallback onLater;

  @override
  Widget build(BuildContext context) => TCard(
        padding: const EdgeInsets.fromLTRB(14, 8, 14, 14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TRow(icon: TIcons.spark, title: 'Trippin ${update.version} is ready', subtitle: update.notes ?? 'A newer version of the app'),
          Row(children: [
            Expanded(child: TButton.tonal('Later', small: true, wide: true, onTap: onLater)),
            const SizedBox(width: 10),
            Expanded(child: TButton('Update', small: true, wide: true, onTap: () => launchUrl(Uri.parse(update.url), mode: LaunchMode.externalApplication))),
          ]),
        ]),
      );
}

class _Nudges extends ConsumerWidget {
  const _Nudges({required this.trip, required this.saved, required this.today, required this.onSave, this.busy});
  final TripSummary trip;
  final bool saved;
  final String today;
  final VoidCallback onSave;
  final ({String label, double? value})? busy;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Only the copy on the phone: reading the live plan for every visit to Home would be slow.
    final bundle = saved ? ref.watch(bundleProvider(trip.id)).valueOrNull : null;
    final nudges = nudgesFor(trip, bundle: bundle, saved: saved, today: today);
    if (nudges.isEmpty && busy == null) return const SizedBox.shrink();
    return TCardList(children: [
      for (final n in nudges)
        if (!(n.saves && busy != null))
          TRow(
            icon: n.icon,
            title: n.title,
            subtitle: n.subtitle,
            onTap: n.saves ? onSave : () => context.push(n.day == null ? '/trip/${trip.id}' : '/trip/${trip.id}/day/${n.day}'),
          ),
      if (busy != null)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(busy!.label, style: context.strong),
            const SizedBox(height: 8),
            LinearProgressIndicator(value: busy!.value),
          ]),
        ),
    ]);
  }
}

/// Two to a row; one when big text or a narrow phone needs the room.
class _Grid extends StatelessWidget {
  const _Grid(this.children);
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final scale = MediaQuery.textScalerOf(context).scale(1);
        final across = (box.maxWidth / (136 * scale)).floor().clamp(1, box.maxWidth >= 700 ? 4 : 2);
        const gap = 12.0;
        return Column(children: [
          for (var i = 0; i < children.length; i += across) ...[
            if (i > 0) const SizedBox(height: gap),
            IntrinsicHeight(
              child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                for (var j = i; j < i + across; j++) ...[
                  if (j > i) const SizedBox(width: gap),
                  Expanded(child: j < children.length ? children[j] : const SizedBox.shrink()),
                ],
              ]),
            ),
          ],
        ]);
      });
}

class _TripTile extends StatelessWidget {
  const _TripTile({required this.trip, required this.subtitle, required this.saved, required this.onSave, this.busy, this.over = false});
  final TripSummary trip;
  final String subtitle;
  final bool saved, over;
  final VoidCallback onSave;
  final ({String label, double? value})? busy;

  @override
  Widget build(BuildContext context) => TCard(
        padding: EdgeInsets.zero,
        onTap: () => context.push('/trip/${trip.id}'),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SizedBox(
            height: 96,
            child: Stack(fit: StackFit.expand, children: [
              TripScene(seed: trip.id, faded: over),
              if (saved)
                const Positioned(left: 8, top: 8, child: Tag('Offline', tone: TagTone.good, icon: TIcons.save))
              else if (busy == null)
                Positioned(right: 6, top: 6, child: TIconButton(TIcons.save, label: 'Save ${trip.title} for offline', bg: context.ds.card, onTap: onSave, iconSize: 20)),
              if (busy != null) Align(alignment: Alignment.bottomCenter, child: Semantics(label: busy!.label, child: LinearProgressIndicator(value: busy!.value, borderRadius: BorderRadius.zero))),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(trip.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.head(16)),
              const SizedBox(height: 2),
              Text(subtitle, style: context.sub),
            ]),
          ),
        ]),
      );
}
