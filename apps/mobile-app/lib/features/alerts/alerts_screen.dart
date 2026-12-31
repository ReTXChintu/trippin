import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme.dart';
import '../../data/alerts.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';

/// The Alerts tab: who joined, who commented, which trip moved.
class AlertsScreen extends ConsumerWidget {
  const AlertsScreen({super.key});

  Future<void> _readAll(BuildContext context, WidgetRef ref) async {
    try {
      await ref.read(alertsProvider.notifier).markAllRead();
    } catch (e) {
      if (context.mounted) showToast(context, '$e');
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(alertsProvider);
    final alerts = async.valueOrNull;
    final items = alerts?.items ?? const <TripAlert>[];
    final sections = <Widget>[
      ConstrainedBox(
        constraints: const BoxConstraints(minHeight: Ds.touch),
        child: SectionHeader('What’s new', size: 27, trailing: (alerts?.unread ?? 0) > 0 ? TLink('Mark all read', onTap: () => _readAll(context, ref)) : null),
      ),
      if (alerts?.fromCache == true)
        Notice(
          text: items.isEmpty ? 'Couldn’t check for news. Pull down to try again.' : 'Couldn’t check for news. This is what you saw last.',
          icon: Icons.cloud_off_outlined,
          tone: 'warn',
        ),
      if (alerts == null)
        const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
      else if (items.isEmpty && !alerts.fromCache)
        const Padding(
          padding: EdgeInsets.only(top: 40),
          child: EmptyState(mark: TIcons.bell, title: 'All quiet', text: 'When someone joins, comments or moves a trip, you’ll see it here.'),
        ),
      for (final a in items) _AlertCard(a),
    ];
    return RefreshIndicator(
      onRefresh: () => ref.read(alertsProvider.notifier).refresh(),
      edgeOffset: MediaQuery.paddingOf(context).top,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(16, MediaQuery.paddingOf(context).top + 18, 16, 26),
        itemCount: sections.length,
        separatorBuilder: (_, _) => const SizedBox(height: 14),
        itemBuilder: (_, i) => Entrance(index: i, child: sections[i]),
      ),
    );
  }
}

class _AlertCard extends ConsumerWidget {
  const _AlertCard(this.alert);
  final TripAlert alert;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.ds;
    final (icon, bg, fg) = switch (alert.type) {
      'trip_comment' => (TIcons.chat, c.soft, c.link),
      'trip_member_added' || 'trip_member_joined' => (TIcons.crew, c.goodSoft, c.good),
      'trip_member_left' => (TIcons.crew, c.soft, c.sub),
      'trip_changed' => (TIcons.cal, c.warnSoft, c.warn),
      _ => (TIcons.bell, c.soft, c.link),
    };
    return TCard(
      onTap: () {
        if (!alert.read) ref.read(alertsProvider.notifier).markRead(alert.id).catchError((_) {});
        if (alert.tripId != null) context.push('/trip/${Uri.encodeComponent(alert.tripId!)}');
      },
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Container(
          width: 46,
          height: 46,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14)),
          child: TIcon(icon, color: fg),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(alert.title, style: context.strong.copyWith(height: 1.3)),
            if (alert.message.isNotEmpty) Text(alert.message, style: context.sub),
            const SizedBox(height: 2),
            Text(ago(alert.at), style: context.sub.copyWith(fontSize: 11.5)),
          ]),
        ),
        if (!alert.read) ...[
          const SizedBox(width: 10),
          Semantics(label: 'New', child: Container(margin: const EdgeInsets.only(top: 6), width: 10, height: 10, decoration: BoxDecoration(shape: BoxShape.circle, color: c.sun))),
        ],
      ]),
    );
  }
}
