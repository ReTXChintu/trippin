import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app_state.dart';

/// A service the account can bring its own key for. The names are the server's.
enum OwnKey {
  gemini('Google Gemini', 'gemini', 'Gemini'),
  openai('OpenAI', 'openai', 'Openai'),
  googleMaps('Google Maps', 'googleMaps', 'GoogleMaps');

  const OwnKey(this.label, this._field, this._flag);
  final String label, _field, _flag;
}

/// Which of the account's own keys are saved, with their last four letters. Never the keys.
typedef OwnKeys = Map<OwnKey, String?>;

/// Read from the profile when Me is open. Needs a connection.
final ownKeysProvider = AsyncNotifierProvider.autoDispose<OwnKeysNotifier, OwnKeys>(OwnKeysNotifier.new);

class OwnKeysNotifier extends AutoDisposeAsyncNotifier<OwnKeys> {
  @override
  Future<OwnKeys> build() async => _read(await ref.read(apiProvider).get('/profile'));

  OwnKeys _read(Map<String, dynamic> data) {
    final p = (data['profile'] as Map?)?.cast<String, dynamic>() ?? const {};
    return {
      for (final k in OwnKey.values)
        if (p['has${k._flag}Key'] == true) k: p['${k._field}ApiKeyLast4'] as String?,
    };
  }

  /// Sends the key to Trippin's server, which keeps it encrypted.
  Future<void> save(OwnKey k, String key) => _put({'${k._field}ApiKey': key.trim()});

  Future<void> remove(OwnKey k) => _put({'clear${k._flag}': true});

  Future<void> _put(Map<String, Object> body) async => state = AsyncData(_read(await ref.read(apiProvider).put('/profile/api-keys', body: body)));
}
