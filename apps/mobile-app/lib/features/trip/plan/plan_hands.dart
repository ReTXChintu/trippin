import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../data/app_state.dart';
import '../../../data/models.dart';
import '../../../data/plan_service.dart';
import '../../../shared/widgets.dart';

/// Changes to a plan as the page makes them: send it, say what happened, offer Undo. Made with the
/// page's own context, so a sheet can close while its change is on the way.
class PlanHands {
  PlanHands(this.page, this.tripId) : _box = ProviderScope.containerOf(page, listen: false);
  final BuildContext page;
  final String tripId;
  final ProviderContainer _box;

  PlanService get service => _box.read(planServiceProvider);

  Future<TripBundle?> _now() async {
    try {
      return await _box.read(bundleProvider(tripId).future);
    } catch (_) {
      return null;
    }
  }

  /// Sends [body]. Says [tell]'s words about the new plan, else [said], else the server's own;
  /// nothing when [quiet]. False when it didn't work (and the reason has been shown).
  Future<bool> act(Json body, {String? said, String? Function(TripBundle)? tell, bool quiet = false}) async {
    try {
      final answer = await service.act(tripId, body);
      if (!page.mounted) return true;
      if (!quiet) {
        final trip = tell == null ? null : await _now();
        if (!page.mounted) return true;
        showToast(page, (trip == null ? null : tell!(trip)) ?? said ?? answer ?? 'Done', undo: undo);
      }
      return true;
    } catch (e) {
      if (page.mounted) showToast(page, '$e');
      return false;
    }
  }

  Future<void> undo() async {
    try {
      await service.undo(tripId);
      if (page.mounted) showToast(page, 'Back as it was');
    } catch (e) {
      if (page.mounted) showToast(page, '$e');
    }
  }
}

/// Where a stop or place is now: "Sat, 4:05 pm".
String? whenOf(TripBundle trip, {String? stopId, String? placeId}) {
  for (final d in trip.days) {
    for (final s in d.stops) {
      if (s.id == stopId || (placeId != null && s.placeId == placeId)) {
        return '${shortDate(d.date).split(' ').first}, ${clock(minutesOf(s.arrival) ?? 0)}';
      }
    }
  }
  return null;
}
