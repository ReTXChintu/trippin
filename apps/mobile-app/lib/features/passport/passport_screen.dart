import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme.dart';
import '../../data/passport.dart';
import '../../shared/widgets.dart';
import '../home/home_trips.dart';
import '../trip/kit/place_kit.dart';
import '../trip/plan/timeline.dart' show shortName;
import 'stamp_mark.dart';
import 'stamp_moment.dart';

/// The Passport tab: a stamp for every place you've been to, a page for each trip.
class PassportScreen extends ConsumerWidget {
  const PassportScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final now = ref.watch(passportProvider);
    final p = now.valueOrNull;
    final sections = <Widget>[
      Semantics(header: true, child: Text('Your passport', style: context.head(27))),
      if (p == null)
        now.hasError
            ? TCard(child: EmptyState(mark: TIcons.wifioff, title: 'Can’t open your passport', text: '${now.error}', action: TButton('Try again', onTap: () => ref.invalidate(passportProvider))))
            : const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
      else ...[
        if (p.fromCache) const Notice(text: 'You’re offline. This is how it was last time.', icon: Icons.cloud_off_outlined, tone: 'warn'),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          for (final (value, label) in [('${p.places}', p.places == 1 ? 'place stamped' : 'places stamped'), ('${_km(p.walkedKm)} km', 'on foot'), ('${p.mealsOut}', p.mealsOut == 1 ? 'meal out' : 'meals out')])
            Expanded(
              child: MergeSemantics(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(value, style: context.head(27, color: context.ds.link).copyWith(fontFeatures: Ds.tabular)),
                  Text(label, style: context.sub),
                ]),
              ),
            ),
        ]),
        if (p.pages.isEmpty)
          const TCard(
            child: EmptyState(
              mark: TIcons.passport,
              title: 'No stamps yet',
              text: 'On a trip, open Today and stamp each place as you leave it. They all end up here.',
            ),
          ),
        for (final page in p.pages) _Page(page),
      ],
    ];
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(passportProvider);
        await ref.read(passportProvider.future).then((_) {}, onError: (_) {});
      },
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

  static String _km(double km) => km >= 10 || km == km.roundToDouble() ? '${km.round()}' : km.toStringAsFixed(1);
}

class _Page extends StatelessWidget {
  const _Page(this.page);
  final PassportPage page;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final today = todayYmd();
    final over = page.endDate.compareTo(today) < 0;
    final got = page.stamps.where((s) => s.stamped).length;
    return TCard(
      padding: const EdgeInsets.fromLTRB(12, 14, 12, 16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(page.title, style: context.head(18)),
                Text(over ? dateSpan(page.startDate, page.endDate) : (got == 0 ? 'Fills in as you go' : '$got of ${page.stamps.length} so far'), style: context.sub),
              ]),
            ),
            TLink(over ? 'Look back' : 'See the plan', onTap: () => context.push('/trip/${page.tripId}')),
          ]),
        ),
        const SizedBox(height: 10),
        LayoutBuilder(builder: (context, box) {
          final across = (box.maxWidth / 112).floor().clamp(3, 10);
          final cell = box.maxWidth / across;
          return Wrap(runSpacing: 12, children: [
            for (final s in page.stamps)
              SizedBox(
                width: cell,
                child: Center(
                  child: StampMark(
                    name: shortName(s.name),
                    date: stampDate(s.date),
                    icon: placeLook(category: s.category, name: s.name).group.icon,
                    color: c.day(s.dayNumber),
                    seed: s.placeId.isEmpty ? s.name : s.placeId,
                    stamped: s.stamped,
                    size: (cell - 8).clamp(76, 104),
                  ),
                ),
              ),
          ]);
        }),
      ]),
    );
  }
}
