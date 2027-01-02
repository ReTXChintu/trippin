import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app_state.dart';
import 'models.dart';
import 'plan_service.dart';

String? _text(dynamic v) {
  final s = v?.toString().trim();
  return s == null || s.isEmpty ? null : s;
}

List<String> _texts(dynamic v) => [for (final x in (v as List? ?? const [])) ?_text(x)];
List<Json> _maps(dynamic v) => (v as List?)?.whereType<Map>().map((e) => e.cast<String, dynamic>()).toList() ?? const [];

/// What a question is about, when it is asked from a place or a day.
class AskAbout {
  const AskAbout(this.name, {this.placeId, this.day});
  final String name;
  final String? placeId;
  final int? day;
  Json toJson() => {'name': name, 'placeId': ?placeId, 'day': ?day};
}

/// A day's numbers before or after a change.
class OfferDay {
  OfferDay.fromJson(Json j)
      : verdict = _text(j['verdict']) ?? '',
        stops = (j['stops'] as num?)?.toInt() ?? 0,
        driveMinutes = (j['driveMinutes'] as num?)?.round() ?? 0,
        ends = _text(j['ends']) ?? '';
  final String verdict;
  final int stops, driveMinutes;

  /// HH:mm; empty when nothing is on the day.
  final String ends;
}

class OfferEffect {
  OfferEffect.fromJson(Json j)
      : dayNumber = (j['dayNumber'] as num?)?.toInt() ?? 0,
        date = (_text(j['date']) ?? '').split('T').first,
        before = OfferDay.fromJson((j['before'] as Map? ?? const {}).cast<String, dynamic>()),
        after = OfferDay.fromJson((j['after'] as Map? ?? const {}).cast<String, dynamic>()),
        brings = _texts(j['brings']),
        solves = _texts(j['solves']),
        plan = [for (final s in _maps(j['plan'])) (time: _text(s['time']) ?? '', name: _text(s['name']) ?? '')];
  final int dayNumber;
  final String date;
  final OfferDay before, after;
  final List<String> brings, solves;

  /// The day as it will be, in order. Empty in offers from older servers.
  final List<({String time, String name})> plan;
}

/// Something the assistant offers to do. Nothing happens until it is told to.
class Offer {
  Offer.fromJson(Json j)
      : bag = j['kind'] == 'bag',
        title = _text(j['title']) ?? '',
        state = _text(j['state']) ?? 'open',
        label = _text(j['label']),
        lines = _texts(j['lines']),
        effects = _maps(j['effects']).map(OfferEffect.fromJson).toList();
  final bool bag;
  final String title, state;
  final String? label;
  final List<String> lines;
  final List<OfferEffect> effects;
}

class ChatMessage {
  ChatMessage.fromJson(Json j)
      : id = '${j['id'] ?? ''}',
        mine = j['role'] == 'user',
        text = _text(j['text']) ?? '',
        about = _text(j['about']),
        placeIds = _texts(j['placeIds']),
        next = _texts(j['next']),
        offer = j['offer'] is Map ? Offer.fromJson((j['offer'] as Map).cast<String, dynamic>()) : null;
  ChatMessage._(this.id, this.mine, this.text, this.about, this.placeIds, this.next, this.offer);
  final String id, text;
  final bool mine;
  final String? about;
  final List<String> placeIds, next;
  final Offer? offer;

  ChatMessage withOffer(Offer o) => ChatMessage._(id, mine, text, about, placeIds, next, o);
}

class AskQuestion {
  const AskQuestion(this.text, this.about);
  final String text;
  final AskAbout? about;
}

/// One conversation: what was said, the places it is about, and the question still on its way.
class Talk {
  const Talk({this.messages = const [], this.places = const {}, this.waiting, this.failed, this.why});
  final List<ChatMessage> messages;
  final Map<String, Place> places;
  final AskQuestion? waiting, failed;

  /// Why [failed] did.
  final String? why;

  Talk plus(Json data) => Talk(
        messages: [...messages, ..._maps(data['messages']).map(ChatMessage.fromJson)],
        places: {...places, for (final p in _maps(data['places'])) if (p['googlePlaceId'] is String) p['googlePlaceId'] as String: Place.fromJson(p)},
      );
  Talk asking(AskQuestion q) => Talk(messages: messages, places: places, waiting: q);
  Talk broke(AskQuestion q, String why) => Talk(messages: messages, places: places, failed: q, why: why);
}

/// The private chat about one trip ('' for outside any trip). It stays while the app is open, so an
/// answer that comes after the chat was closed is there when it opens again.
final talkProvider = AsyncNotifierProvider.family<TalkNotifier, Talk, String>(TalkNotifier.new);

class TalkNotifier extends FamilyAsyncNotifier<Talk, String> {
  Map<String, dynamic>? get _trip => arg.isEmpty ? null : {'tripId': arg};

  @override
  Future<Talk> build(String arg) async {
    ref.watch(sessionProvider.select((s) => s.user?['id']));
    return const Talk().plus(await ref.read(apiProvider).get('/assistant', query: _trip));
  }

  Future<void> ask(AskQuestion q, Json screen) async {
    final was = state.valueOrNull ?? const Talk();
    if (was.waiting != null) return;
    state = AsyncData(was.asking(q));
    try {
      final data = await ref.read(apiProvider).post('/assistant', body: {...?_trip, 'text': q.text, 'about': ?q.about?.toJson(), 'screen': screen});
      state = AsyncData((state.valueOrNull ?? was).plus(data));
    } catch (e) {
      state = AsyncData((state.valueOrNull ?? was).broke(q, '$e'));
    }
  }

  Future<void> clear() async {
    await ref.read(apiProvider).request('DELETE', '/assistant', query: _trip);
    state = const AsyncData(Talk());
  }

  /// "do", "undo" or "dismiss". Throws when it didn't work, after reading the chat again.
  Future<void> answer(String messageId, String action) async {
    try {
      final offer = Offer.fromJson(await ref.read(planServiceProvider).answerOffer(arg, messageId, action));
      final now = state.valueOrNull;
      if (now == null) return;
      state = AsyncData(Talk(messages: [for (final m in now.messages) m.id == messageId ? m.withOffer(offer) : m], places: now.places, waiting: now.waiting, failed: now.failed, why: now.why));
    } catch (_) {
      ref.invalidateSelf();
      rethrow;
    }
  }
}
