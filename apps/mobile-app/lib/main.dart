import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/look.dart';
import 'core/push_service.dart';
import 'data/app_state.dart';
import 'router.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await dotenv.load(fileName: '.env');
  // The look first, so the app never opens in the wrong colours.
  final look = await LookStore().read();
  final container = ProviderContainer(overrides: [savedLookProvider.overrideWithValue(look)]);
  // Map tiles and reminders get ready in the background; nothing waits on the network.
  container.read(tilesProvider).init().catchError((_) {});
  final reminders = container.read(remindersProvider);
  // A tap on one opens its page, once there is an app to open it in.
  reminders.onOpen = (link) => WidgetsBinding.instance.addPostFrameCallback((_) => container.read(routerProvider).go(link));
  reminders.init().catchError((_) {});
  // Push notifications: set up once Firebase is, and this phone registered whenever someone signs in.
  final push = container.read(pushProvider);
  unawaited(push.start());
  container.listen<bool>(sessionProvider.select((s) => s.signedIn && !s.loading), (was, now) {
    if (now && was != true) unawaited(push.register());
  });
  runApp(UncontrolledProviderScope(container: container, child: const TrippinApp()));
}

class TrippinApp extends ConsumerWidget {
  const TrippinApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final loading = ref.watch(sessionProvider.select((s) => s.loading));
    final theme = ref.watch(lookProvider).theme;
    final still = WidgetsBinding.instance.platformDispatcher.accessibilityFeatures.disableAnimations;
    final change = still ? AnimationStyle.noAnimation : null;
    if (loading) {
      return MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: theme,
        home: const Scaffold(body: Center(child: CircularProgressIndicator())),
      );
    }
    return MaterialApp.router(
      title: 'Trippin',
      scaffoldMessengerKey: pushMessengerKey,
      debugShowCheckedModeBanner: false,
      theme: theme,
      themeAnimationStyle: change,
      routerConfig: ref.watch(routerProvider),
    );
  }
}
