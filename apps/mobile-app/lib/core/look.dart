import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';

import 'theme.dart';

/// The chosen look, in a small file of its own. It sits outside the trips folder, so signing out
/// (which empties that folder) keeps the look.
class LookStore {
  Future<File> _file() async => File('${(await getApplicationDocumentsDirectory()).path}/trippin_look.json');

  Future<TrippinLook> read() async {
    try {
      final j = jsonDecode(await (await _file()).readAsString());
      return TrippinLook.byName(j is Map ? j['look'] as String? : null);
    } catch (_) {
      return TrippinLook.pop;
    }
  }

  Future<void> write(TrippinLook look) async {
    try {
      await (await _file()).writeAsString(jsonEncode({'look': look.name}), flush: true);
    } catch (_) {
      // Storage trouble: the look still changes for this visit.
    }
  }
}

final lookStoreProvider = Provider((_) => LookStore());

/// The look read before the first frame (main.dart), so the app never flashes the wrong one.
final savedLookProvider = Provider((_) => TrippinLook.pop);

/// The look in use: `ref.watch(lookProvider)`; change it with `ref.read(lookProvider.notifier).set(…)`.
final lookProvider = NotifierProvider<LookController, TrippinLook>(LookController.new);

class LookController extends Notifier<TrippinLook> {
  @override
  TrippinLook build() => ref.read(savedLookProvider);

  Future<void> set(TrippinLook look) {
    state = look;
    return ref.read(lookStoreProvider).write(look);
  }
}
