import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api_client.dart';
import 'app_state.dart';
import 'models.dart';
import 'plan.dart';

final planServiceProvider = Provider((ref) {
  final s = PlanService(ref);
  ref.onDispose(s._dispose);
  return s;
});

/// Trips with a change on its way to the server: the screen shows it's working and waits.
final planBusyProvider = StateProvider<Set<String>>((_) => const {});

/// Changes to a trip. Each goes to the server, and its answer (the new plan with its review, or the
/// new trip) is put into the copy on the phone at once. Changes need a connection; reading doesn't.
class PlanService {
  PlanService(this.ref);
  final Ref ref;

  ApiClient get _api => ref.read(apiProvider);

  /// Counts changes per trip, so a slow download never overwrites a newer change.
  final _turn = <String, int>{};
  final _catchUp = <String, Timer>{};

  void _dispose() {
    for (final t in _catchUp.values) {
      t.cancel();
    }
  }

  void _busy(String id, bool on) {
    final now = {...ref.read(planBusyProvider)};
    on ? now.add(id) : now.remove(id);
    ref.read(planBusyProvider.notifier).state = now;
  }

  Future<T> _change<T>(String id, Future<T> Function() work) async {
    _catchUp.remove(id)?.cancel();
    _turn[id] = (_turn[id] ?? 0) + 1;
    _busy(id, true);
    try {
      return await work();
    } on ApiException catch (e) {
      if (e.unauthorized) ref.read(sessionProvider.notifier).markSignedOut();
      if (e.offline) throw ApiException('You’re offline. Changes need a connection.', offline: true);
      rethrow;
    } finally {
      _busy(id, false);
    }
  }

  /// One change to the plan (`action` and its values, as POST /trips/:id/itinerary takes them).
  /// Returns what the server says about it, when it says something.
  Future<String?> act(String id, Json body) => _change(id, () async {
        final answer = await _api.postFull('/trips/$id/itinerary', body: body);
        await _apply(id, answer.data);
        _soon(id);
        return answer.message;
      });

  /// The trip as the phone has it right now.
  Future<TripBundle> current(String id) => ref.read(bundleProvider(id).future);

  /// "Do it", "Undo" or "No thanks" on something the assistant offers. Gives the offer back.
  Future<Json> answerOffer(String id, String messageId, String action) => _change(id, () async {
        final data = await _api.post('/assistant/offer', body: {'tripId': id, 'messageId': messageId, 'action': action});
        await _apply(id, data);
        if (data['trip'] is Map) await _patch(id, (b) => {...b, 'trip': data['trip']});
        if (action != 'dismiss') _soon(id);
        return (data['offer'] as Map).cast<String, dynamic>();
      });

  Future<String?> undo(String id) => act(id, {'action': 'undo'});

  /// Any other change to the trip (bookings, packing, places, settings…). Endpoints that answer with
  /// the new trip update the phone's copy; the rest are read again.
  Future<Json> tripCall(String method, String id, String path, {Object? body, Map<String, dynamic>? query}) => _change(id, () async {
        final data = await _api.request(method, '/trips/$id$path', body: body, query: query);
        if (data['trip'] is Map) {
          await _patch(id, (b) => {...b, 'trip': data['trip']});
          _soon(id);
        } else {
          await refresh(id, force: true);
        }
        return data;
      });

  /// The phone's copy with the plan (and review) from an answer. A changed day's road line is
  /// dropped: it's drawn stop to stop until the new one arrives.
  Future<void> _apply(String id, Json data) async {
    final plan = data['itinerary'];
    if (plan is! Map) return;
    await _patch(id, (b) {
      final before = {for (final d in _days(b['itinerary'])) d['dayNumber']: _way(d)};
      final after = {for (final d in _days(plan)) d['dayNumber']: _way(d)};
      return {
        ...b,
        'itinerary': plan,
        'review': data['review'] ?? b['review'],
        'routes': [
          for (final r in (b['routes'] as List? ?? const []).whereType<Map>())
            if (before[r['dayNumber']] == after[r['dayNumber']]) r,
        ],
      };
    });
  }

  static Iterable<Map> _days(dynamic plan) => plan is Map ? (plan['days'] as List? ?? const []).whereType<Map>() : const [];
  static String _way(Map day) => (day['stops'] as List? ?? const []).whereType<Map>().map((s) => '${s['placeId']}@${s['coordinates']}').join('|');

  Future<void> _patch(String id, Json Function(Json) change) async {
    final store = ref.read(storeProvider);
    final saved = await store.readBundle(id);
    if (saved != null) {
      await _keep(id, change(saved), saved: true);
      return;
    }
    final held = ref.read(heldBundlesProvider)[id] ?? (await ref.read(bundleProvider(id).future)).raw;
    await _keep(id, change(held), saved: false);
  }

  Future<void> _keep(String id, Json bundle, {required bool saved}) async {
    if (saved) {
      await ref.read(storeProvider).saveBundle(bundle);
      await ref.read(savedTripsProvider.notifier).reload();
      unawaited(ref.read(tripServiceProvider).rescheduleReminders().catchError((_) {}));
    } else {
      ref.read(heldBundlesProvider.notifier).update((m) => {...m, id: bundle});
    }
  }

  /// Fetches the road lines and the rest a moment after the last change.
  void _soon(String id) {
    _catchUp.remove(id)?.cancel();
    _catchUp[id] = Timer(const Duration(milliseconds: 1500), () => refresh(id, force: true).catchError((_) {}));
  }

  /// Gets the trip again when the server has a newer one ([force] skips asking). Throws when it can't.
  Future<void> refresh(String id, {bool force = false}) async {
    final turn = _turn[id] ?? 0;
    final store = ref.read(storeProvider);
    final saved = await store.savedTrip(id);
    if ((await store.pending()).any((p) => p.tripId == id)) return; // "Done" taps go first
    if (!force) {
      final has = saved?.version ?? ref.read(heldBundlesProvider)[id]?['version'] ?? ref.read(bundleProvider(id)).valueOrNull?.version;
      final now = (await _api.get('/trips/$id/offline-bundle/version'))['version'];
      if (now != null && now == has) return;
    }
    final fresh = await _api.get('/trips/$id/offline-bundle');
    if ((_turn[id] ?? 0) != turn) return; // changed again while this was on its way
    await _keep(id, fresh, saved: saved != null);
  }

  // ---- questions that change nothing ----

  /// Everything that isn't on the plan, with the days each fits.
  Future<List<IdeaFit>> ideas(String id) => _fits(id, const {});

  /// The other days a stop could move to, best first.
  Future<IdeaFit?> daysFor(String id, {String? stopId, String? placeId}) async => (await _fits(id, {'stopId': ?stopId, 'placeId': ?placeId})).firstOrNull;

  /// What could take a stop's place that day.
  Future<List<IdeaFit>> insteadOf(String id, String stopId) => _fits(id, {'insteadOf': stopId});

  Future<List<IdeaFit>> _fits(String id, Map<String, dynamic> query) async {
    final data = await _api.get('/trips/$id/itinerary/fits', query: query);
    return (data['ideas'] as List? ?? const []).whereType<Map>().map((e) => IdeaFit.fromJson(e.cast<String, dynamic>())).toList();
  }

  Future<ChangePreview> preview(String id, int dayNumber, DayChange change) async =>
      ChangePreview.fromJson(await _api.get('/trips/$id/itinerary/change-preview', query: {'dayNumber': dayNumber, 'change': change.name}));

  /// The rest of the day if you set off for [fromStopId] at [time] (HH:mm).
  Future<LatePreview> latePreview(String id, int dayNumber, {required String time, required String fromStopId}) async =>
      LatePreview.fromJson(await _api.get('/trips/$id/itinerary/late-preview', query: {'dayNumber': dayNumber, 'time': time, 'fromStopId': fromStopId}));

  Future<List<MealIdea>> mealIdeas(String id, int dayNumber, String stopId) async {
    final data = await _api.get('/trips/$id/itinerary/meal-suggestions', query: {'dayNumber': dayNumber, 'stopId': stopId});
    return (data['suggestions'] as List? ?? const []).whereType<Map>().map((e) => MealIdea.fromJson(e.cast<String, dynamic>())).toList();
  }
}

/// Ideas with the days they fit, asked again whenever the plan changes. Online only.
final ideasProvider = FutureProvider.autoDispose.family<List<IdeaFit>, String>((ref, id) async {
  final at = ref.watch(bundleProvider(id).select((b) => (b.valueOrNull?.raw['itinerary'] as Map?)?['updatedAt']));
  if (at == null) return const [];
  return ref.read(planServiceProvider).ideas(id);
});
