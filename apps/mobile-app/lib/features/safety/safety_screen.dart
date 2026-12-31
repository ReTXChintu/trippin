import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/geo.dart';
import '../../core/theme.dart';
import '../../data/app_state.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../navigate/location.dart';

/// Emergency numbers, where you're staying, and the nearest hospitals, police and pharmacies,
/// all saved with the trip, so it works with no signal.
class SafetyScreen extends ConsumerWidget {
  const SafetyScreen({super.key, required this.tripId});
  final String tripId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final trip = ref.watch(bundleProvider(tripId)).valueOrNull;
    final fix = ref.watch(locationProvider).valueOrNull;
    if (trip == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    final c = context.ds;

    List<SafetyPlace> nearest(String kind) {
      final list = trip.safety.where((s) => s.kind == kind).toList();
      if (fix != null) list.sort((a, b) => distanceM(fix.point, a.point).compareTo(distanceM(fix.point, b.point)));
      // Same place listed near two stays: keep one.
      final seen = <String>{};
      return list.where((s) => seen.add(s.name)).take(5).toList();
    }

    void take(double lat, double lng, String name) => context.push('/trip/$tripId/navigate?lat=$lat&lng=$lng&name=${Uri.encodeComponent(name)}');

    Widget part(String title, List<Widget> rows, {String? subtitle}) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SectionHeader(title, size: 19, subtitle: subtitle),
          const SizedBox(height: 8),
          TCardList(children: rows),
        ]);

    Widget places(String title, String kind, Color bg, Color fg) => part(title, [
          for (final s in nearest(kind))
            TRow(
              title: s.name,
              subtitle: fix != null ? '${formatDistance(distanceM(fix.point, s.point))} from you' : 'Near ${s.near}',
              trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                if (s.phone != null) TIconButton(TIcons.phone, label: 'Call ${s.name}', bg: bg, fg: fg, onTap: () => callNumber(context, s.phone!)),
                const SizedBox(width: 6),
                TIconButton(TIcons.nav, label: 'Take me to ${s.name}', bg: c.soft, fg: c.link, onTap: () => take(s.point.latitude, s.point.longitude, s.name)),
              ]),
            ),
        ]);

    final stays = [for (final l in trip.legs) ...l.stays];
    final left = <Widget>[
      TCard(
        color: c.badSoft,
        borderColor: Colors.transparent,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('In an emergency', style: context.head(20).copyWith(color: c.bad)),
          const SizedBox(height: 10),
          for (final (i, e) in trip.emergency.indexed) ...[
            if (i > 0) const SizedBox(height: 8),
            Semantics(
              button: true,
              label: 'Call ${e.label}, ${e.number}',
              excludeSemantics: true,
              child: Pressable(
                onTap: () => callNumber(context, e.number),
                radius: 16,
                child: Container(
                  constraints: const BoxConstraints(minHeight: 56),
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                  decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(16)),
                  child: Row(children: [
                    TIcon(TIcons.phone, size: 22, color: c.bad),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Wrap(alignment: WrapAlignment.spaceBetween, crossAxisAlignment: WrapCrossAlignment.center, spacing: 8, children: [
                        Text(e.label, style: context.strong),
                        Text(e.number, style: context.head(22).copyWith(color: c.bad, fontFeatures: Ds.tabular)),
                      ]),
                    ),
                  ]),
                ),
              ),
            ),
          ],
        ]),
      ),
      if (stays.isNotEmpty)
        part('Where you’re staying', [
          for (final s in stays)
            TRow(
              title: s.name,
              subtitle: s.address,
              icon: TIcons.bed,
              trailing: s.point == null ? null : TIconButton(TIcons.nav, label: 'Take me back to ${s.name}', bg: c.soft, fg: c.link, onTap: () => take(s.point!.latitude, s.point!.longitude, s.name)),
            ),
        ]),
    ];
    final right = <Widget>[
      if (trip.safety.isEmpty) const Notice(text: 'No hospitals or police were found when this trip was saved. Open the trip again while you’re online to look once more.', tone: 'warn'),
      if (nearest('hospital').isNotEmpty) places('Hospitals', 'hospital', c.badSoft, c.bad),
      if (nearest('police').isNotEmpty) places('Police', 'police', c.soft, c.link),
      if (nearest('pharmacy').isNotEmpty) places('Pharmacies', 'pharmacy', c.goodSoft, c.good),
    ];
    Widget column(List<Widget> children) =>
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final (i, w) in children.indexed) Padding(padding: const EdgeInsets.only(bottom: 18), child: Entrance(index: i, child: w))]);

    return Scaffold(
      appBar: AppBar(title: const Text('Get help')),
      body: ListView(padding: EdgeInsets.fromLTRB(16, 4, 16, 12 + MediaQuery.paddingOf(context).bottom), children: [
        Text('Saved with the trip, so this page works with no signal. Calls still need a mobile network.', style: context.sub),
        const SizedBox(height: 14),
        if (MediaQuery.sizeOf(context).width >= 720)
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: column(left)), const SizedBox(width: 20), Expanded(child: column(right))])
        else
          column([...left, ...right]),
      ]),
    );
  }
}
