import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../data/app_state.dart';
import '../../data/models.dart';
import '../../data/plan_service.dart';
import '../../shared/widgets.dart';
import 'kit/place_kit.dart';
import 'plan/plan_hands.dart';
import 'plan/timeline.dart';
import 'tabs/trip_settings_screen.dart';

/// Share it, take it with you, or change it.
Future<void> showMoreSheet(BuildContext page, {required String tripId, required bool canEdit, required VoidCallback onSave, required VoidCallback onCrew, required VoidCallback onAsk}) =>
    showTSheet(page, builder: (_) => _MoreSheet(page: page, tripId: tripId, canEdit: canEdit, onSave: onSave, onCrew: onCrew, onAsk: onAsk));

class _MoreSheet extends ConsumerStatefulWidget {
  const _MoreSheet({required this.page, required this.tripId, required this.canEdit, required this.onSave, required this.onCrew, required this.onAsk});
  final BuildContext page;
  final String tripId;
  final bool canEdit;
  final VoidCallback onSave, onCrew, onAsk;

  @override
  ConsumerState<_MoreSheet> createState() => _MoreSheetState();
}

class _MoreSheetState extends ConsumerState<_MoreSheet> {
  var _linking = false;

  void _then(VoidCallback next) {
    Navigator.pop(context);
    next();
  }

  Future<void> _link() async {
    setState(() => _linking = true);
    try {
      final data = await ref.read(planServiceProvider).tripCall('POST', widget.tripId, '/share');
      await Clipboard.setData(ClipboardData(text: '${data['shareUrl']}'));
      if (!mounted) return;
      _then(() => showToast(widget.page, 'Link copied. Anyone with it can see the plan'));
    } catch (e) {
      if (!mounted) return;
      setState(() => _linking = false);
      showToast(context, '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final trip = ref.watch(bundleProvider(widget.tripId)).valueOrNull;
    if (trip == null) return const TSheet(title: 'One moment', children: []);
    final saved = ref.watch(savedTripsProvider).where((t) => t.summary.id == trip.id).firstOrNull;
    final page = widget.page;
    return TSheet(
      title: trip.title,
      subtitle: widget.canEdit ? 'Share it, take it with you, or change it' : 'Share it or take it with you',
      gap: 0,
      children: [
        if (widget.canEdit)
          TRow(
            icon: TIcons.link,
            title: 'Copy a view-only link',
            subtitle: 'Anyone with it can see the plan',
            onTap: _linking ? null : _link,
            trailing: _linking ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.5)) : null,
          ),
        TRow(icon: TIcons.crew, title: 'The crew', subtitle: 'Invite people, see who’s coming', onTap: () => _then(widget.onCrew)),
        if (trip.days.isNotEmpty)
          TRow(
            icon: TIcons.chat,
            title: 'Copy for WhatsApp',
            subtitle: 'The plan as a neat message',
            onTap: () async {
              await Clipboard.setData(ClipboardData(text: planAsMessage(trip)));
              if (mounted) _then(() => showToast(page, 'Copied. Paste it in the group'));
            },
          ),
        TRow(
          icon: TIcons.save,
          title: saved == null ? 'Keep it on this phone' : 'Update the copy on this phone',
          subtitle: saved == null ? 'Plan, maps and directions with no signal' : 'Saved ${ago(saved.savedAt)}${saved.mapsSaved ? ', with maps' : ''}',
          onTap: () => _then(widget.onSave),
        ),
        if (saved != null)
          TRow(
            icon: TIcons.wifioff,
            title: 'Remove it from this phone',
            subtitle: 'It stays in your account',
            onTap: () => _then(() async {
              await ProviderScope.containerOf(page, listen: false).read(tripServiceProvider).remove(trip.id);
              if (page.mounted) showToast(page, 'Removed from this phone');
            }),
          ),
        TRow(icon: TIcons.phone, title: 'Help nearby', subtitle: 'Hospitals, police and emergency numbers', onTap: () => _then(() => page.push('/trip/${trip.id}/safety'))),
        if (widget.canEdit && trip.days.isNotEmpty) TRow(icon: TIcons.chat, title: 'Ask Trippin to change it', subtitle: '“Make Tuesday lighter”', onTap: () => _then(widget.onAsk)),
        if (widget.canEdit && trip.days.isNotEmpty)
          TRow(
            icon: TIcons.spark,
            title: 'Plan the whole trip again',
            subtitle: 'Keeps what you pinned. You can undo it',
            onTap: () => _then(() => PlanHands(page, trip.id).act({'action': 'generate'}, said: 'Here’s a fresh plan')),
          ),
        TRow(icon: TIcons.gear, title: 'Trip settings', subtitle: widget.canEdit ? 'Dates, places, pace and more' : 'Dates and places', onTap: () => _then(() => Navigator.of(page).push(MaterialPageRoute<void>(builder: (_) => TripSettingsScreen(tripId: trip.id))))),
      ],
    );
  }
}

/// The plan as people paste it in a group: each day with its times, nothing that needs an app.
String planAsMessage(TripBundle trip) {
  final out = StringBuffer('*${trip.title}*\n${spanWords(trip.startDate, trip.endDate)}\n');
  for (final d in trip.days) {
    out.write('\n*${dayWords(d.date, long: true)}: ${dayTitle(trip, d)}*\n');
    for (final s in d.stops) {
      if (s.skipped) continue;
      final name = s.kind == StopKind.meal && !s.isMealSlot ? '${s.mealLabel} at ${shortName(s.name)}' : s.title;
      out.write('${clock(minutesOf(s.arrival) ?? 0)}  $name\n');
    }
  }
  return out.toString().trimRight();
}
