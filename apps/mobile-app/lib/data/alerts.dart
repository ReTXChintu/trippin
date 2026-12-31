import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api_client.dart';
import 'app_state.dart';
import 'models.dart';

/// What's new on the account's trips: people joining, comments, moved dates.
class Alerts {
  const Alerts(this.items, {this.fromCache = false, this.error});
  final List<TripAlert> items;

  /// The server couldn't be reached: this is the last list seen.
  final bool fromCache;
  final String? error;

  int get unread => items.where((a) => !a.read).length;
}

final alertsProvider = AsyncNotifierProvider<AlertsNotifier, Alerts>(AlertsNotifier.new);

class AlertsNotifier extends AsyncNotifier<Alerts> {
  @override
  Future<Alerts> build() async {
    final signedIn = ref.watch(sessionProvider.select((s) => s.signedIn));
    if (!signedIn) return const Alerts([]);
    final store = ref.read(storeProvider);
    try {
      final data = await ref.read(apiProvider).get('/notifications');
      final items = (data['notifications'] as List? ?? []).whereType<Map>().map((e) => TripAlert.fromJson(e.cast<String, dynamic>())).toList();
      unawaited(store.setCachedAlerts(items).catchError((_) {}));
      return Alerts(items);
    } on ApiException catch (e) {
      if (e.unauthorized) ref.read(sessionProvider.notifier).markSignedOut();
      return Alerts(await store.cachedAlerts(), fromCache: true, error: e.message);
    }
  }

  /// Fetches again without blanking what's shown.
  Future<void> refresh() async {
    ref.invalidateSelf();
    await future.catchError((_) => const Alerts([]));
  }

  Future<void> markAllRead() => _mark((a) => true, () => ref.read(apiProvider).post('/notifications'));

  Future<void> markRead(String id) => _mark((a) => a.id == id, () => ref.read(apiProvider).post('/notifications/$id/read'));

  /// Shown as read at once; put back if the server says no.
  Future<void> _mark(bool Function(TripAlert) which, Future<void> Function() send) async {
    final before = state.valueOrNull;
    if (before == null || !before.items.any((a) => !a.read && which(a))) return;
    final items = [for (final a in before.items) which(a) ? a.asRead() : a];
    state = AsyncData(Alerts(items, fromCache: before.fromCache, error: before.error));
    try {
      await send();
      unawaited(ref.read(storeProvider).setCachedAlerts(items).catchError((_) {}));
    } catch (_) {
      state = AsyncData(before);
      rethrow;
    }
  }
}
