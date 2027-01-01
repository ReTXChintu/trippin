import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

const _bundled = {
  'Plus Jakarta Sans': ['PlusJakartaSans-Regular', 'PlusJakartaSans-Medium', 'PlusJakartaSans-SemiBold', 'PlusJakartaSans-Bold', 'PlusJakartaSans-ExtraBold'],
  'Baloo 2': ['Baloo2-Bold', 'Baloo2-ExtraBold'],
  'Sora': ['Sora-Bold', 'Sora-ExtraBold'],
};

/// Real fonts (the app's own from assets/fonts; Roboto and Material icons from the Flutter SDK
/// cache) so the pictures look like the app.
/// Returns false when Flutter's can't be found (e.g. a CI runner without the font cache): icons then
/// draw as boxes and the pictures mean nothing, so the picture tests mark themselves skipped.
Future<bool> loadFonts() async {
  final exe = Platform.resolvedExecutable; // <flutter>/bin/cache/artifacts/engine/<platform>/flutter_tester
  final candidates = <String>[
    if (Platform.environment['FLUTTER_ROOT'] != null) '${Platform.environment['FLUTTER_ROOT']}/bin/cache/artifacts/material_fonts',
    '${File(exe).parent.parent.parent.path}/material_fonts',
    'D:/flutter/bin/cache/artifacts/material_fonts',
  ];
  // TRIPPIN_SCREENS_NO_FONTS=1 reproduces a runner without the SDK's font cache.
  final sdk = Platform.environment['TRIPPIN_SCREENS_NO_FONTS'] == '1'
      ? null
      : candidates.where((d) => File('$d/materialicons-regular.otf').existsSync()).firstOrNull;
  Future<void> family(String name, Iterable<String> paths) async {
    final loader = FontLoader(name);
    for (final p in paths) {
      final file = File(p);
      if (file.existsSync()) loader.addFont(Future.value(ByteData.sublistView(file.readAsBytesSync())));
    }
    await loader.load();
  }

  // The app's own fonts come with the repo, so text always measures as it does on a phone.
  for (final e in _bundled.entries) {
    await family(e.key, e.value.map((f) => 'assets/fonts/$f.ttf'));
  }
  if (sdk == null) {
    debugPrint('Flutter material fonts not found: picture tests skipped');
    return false;
  }
  try {
    await family('Roboto', ['regular', 'medium', 'bold', 'black', 'italic'].map((w) => '$sdk/roboto-$w.ttf'));
    await family('MaterialIcons', ['$sdk/materialicons-regular.otf']);
    return true;
  } catch (e) {
    debugPrint('Could not load fonts ($e): picture tests skipped');
    return false;
  }
}
