import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme.dart';
import '../../data/app_state.dart';
import '../../shared/widgets.dart';
import '../today/day_now.dart';
import '../today/today_screen.dart' show hereProvider;
import 'plan/timeline.dart';

/// "Today", on Home and the trip page while the trip is on: what's next, and the way into the day.
class TodayCard extends ConsumerWidget {
  const TodayCard({super.key, required this.tripId, this.below = 0});
  final String tripId;

  /// Space under the card, only when there is one.
  final double below;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final trip = ref.watch(bundleProvider(tripId)).valueOrNull;
    final day = trip?.dayOn(todayYmd());
    if (trip == null || day == null || day.stops.isEmpty) return const SizedBox.shrink();
    final c = context.ds;
    final line = timelineOf(day, review: trip.review.days[day.number], sunset: trip.weather[day.date]?.sunset);
    final at = clockNow();
    final now = dayNow(line, at.hour * 60 + at.minute, here: ref.watch(hereProvider)[tripId], say: clock);
    final b = now.block;
    return Padding(
      padding: EdgeInsets.only(bottom: below),
      child: TCard(
        onTap: () => context.push('/trip/$tripId/today'),
        child: Row(children: [
          Container(
            width: 50,
            height: 50,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: c.day(day.number), borderRadius: BorderRadius.circular(16)),
            child: TIcon(b == null ? TIcons.moon : (now.phase == NowPhase.here ? TIcons.pin : TIcons.nav), size: 24, color: c.onDay),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(b == null ? 'Today' : now.lead, style: TextStyle(fontFamily: Ds.sans, fontSize: 12.5, height: 1.35, fontWeight: FontWeight.w700, color: c.sunInk, fontFeatures: Ds.tabular)),
              Text(b == null ? 'That’s the day' : shortName(placeName(b.stop)), maxLines: 2, overflow: TextOverflow.ellipsis, style: context.head(17)),
              Text(now.after.isEmpty ? 'Day ${day.number} of ${trip.days.length}' : 'Then ${shortName(placeName(now.after.first.stop))}, ${clock(now.after.first.arrive)}', style: context.sub),
            ]),
          ),
          const SizedBox(width: 8),
          TIcon(TIcons.next, size: 20, color: c.ink),
        ]),
      ),
    );
  }
}
