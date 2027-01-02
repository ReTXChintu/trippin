import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/theme.dart';
import 'data/alerts.dart';
import 'features/ask/ask_sheet.dart';
import 'features/home/home_screen.dart';
import 'shared/widgets.dart';

/// The app's frame: the four tabs, and "New trip" between them. Each tab keeps its place while
/// you look at another. Trips open over it, without the bar.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.shell});
  final StatefulNavigationShell shell;

  /// Where "New trip" sits in the bar; it isn't one of the shell's branches.
  static const _newTrip = 2;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread = ref.watch(alertsProvider).valueOrNull?.unread ?? 0;
    final branch = shell.currentIndex;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: overlayStyle(context.ds),
      // Back from another tab goes to Trips first, then out of the app.
      child: PopScope(
        canPop: branch == 0,
        onPopInvokedWithResult: (popped, _) {
          if (!popped) shell.goBranch(0);
        },
        child: Scaffold(
          body: shell,
          resizeToAvoidBottomInset: ModalRoute.of(context)?.isCurrent ?? true,
          floatingActionButton: MediaQuery.viewInsetsOf(context).bottom > 0 ? null : AskButton(from: () => AskFrom(context, name: const ['All trips', 'Passport, the stamps of places been to', 'Alerts', 'Me, the settings'][branch], closed: branch == 3)),
          bottomNavigationBar: BottomBar(
            index: branch < _newTrip ? branch : branch + 1,
            tabs: [
              const BottomTab('Trips', TIcons.home),
              const BottomTab('Passport', TIcons.passport),
              const BottomTab('New trip', TIcons.plus, action: true),
              BottomTab('Alerts', TIcons.bell, badge: unread),
              const BottomTab('Me', TIcons.me),
            ],
            onTap: (i) {
              if (i == _newTrip) {
                showNewTripSheet(context);
                return;
              }
              final to = i < _newTrip ? i : i - 1;
              // Tapping the open tab again goes back to its start.
              shell.goBranch(to, initialLocation: to == branch);
            },
          ),
        ),
      ),
    );
  }
}
