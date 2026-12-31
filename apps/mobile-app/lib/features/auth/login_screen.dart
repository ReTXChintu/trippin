import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/identity.dart';
import '../../core/theme.dart';
import '../../data/app_state.dart';
import '../../shared/widgets.dart';

/// One button: sign in with the shared account (Trippin, SpendLog and InFrame) in the browser.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  bool _busy = false;
  String? _error;

  Future<void> _signIn() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(sessionProvider.notifier).signIn();
      if (mounted && Navigator.of(context).canPop()) Navigator.of(context).pop();
    } on SignInCancelled {
      // Backed out of the sign-in page: nothing to explain.
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final again = session.needsSignIn;
    final c = context.ds;
    final tt = Theme.of(context).textTheme;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      // The status bar sits on the picture; coming back to sign in, on the page.
      value: overlayStyle(again ? c : DsColors.night),
      child: Scaffold(
        appBar: again ? AppBar(title: const Text('Sign in again')) : null,
        body: LayoutBuilder(
          builder: (context, box) => SingleChildScrollView(
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: box.maxHeight),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                if (!again)
                  SizedBox(
                    height: (box.maxHeight * .46).clamp(200, 460),
                    child: ClipRRect(
                      borderRadius: const BorderRadius.vertical(bottom: Radius.circular(Ds.r3xl)),
                      child: Stack(fit: StackFit.expand, children: [
                        const TripScene(seed: 'trippin'),
                        Align(alignment: const Alignment(0, .35), child: Bob(child: MilestoneMark(height: (box.maxHeight * .16).clamp(84, 140), onPhoto: true))),
                      ]),
                    ),
                  ),
                Padding(
                  padding: EdgeInsets.fromLTRB(16, 24, 16, 26 + MediaQuery.paddingOf(context).bottom),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    if (!again) Text('Trippin', style: context.head(20, color: c.link)),
                    Semantics(header: true, child: Text(again ? 'Your sign-in ran out' : 'Your trips, even with no signal', style: context.head(27))),
                    const SizedBox(height: 6),
                    Text(
                      again
                          ? 'Your saved trips still work. Sign in to sync changes and save new trips.'
                          : 'Your plans, maps and directions come with you, wherever the network doesn’t.',
                      style: tt.bodyLarge?.copyWith(color: c.sub),
                    ),
                    if (again && session.email.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text('Signed in as ${session.email}', style: context.sub),
                    ],
                    if (_error != null) ...[
                      const SizedBox(height: 16),
                      Notice(text: _error!, icon: Icons.error_outline, tone: 'danger'),
                    ],
                    const SizedBox(height: 20),
                    FilledButton(
                      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                      onPressed: _busy ? null : _signIn,
                      child: Row(mainAxisSize: MainAxisSize.min, children: [
                        if (_busy) ...[
                          SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4, color: c.sub, backgroundColor: Colors.transparent)),
                          const SizedBox(width: 10),
                        ],
                        const Text('Sign in'),
                      ]),
                    ),
                    const SizedBox(height: 14),
                    Text('One account for Trippin, SpendLog and InFrame. New here? Signing in makes your account.', style: context.sub),
                  ]),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
