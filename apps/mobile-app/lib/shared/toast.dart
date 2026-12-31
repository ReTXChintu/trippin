import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'motion.dart';

/// A short note at the bottom of the screen. With [undo] it stays longer and offers "Undo"
/// (or [action] words of your own). A new one replaces the last.
void showToast(BuildContext context, String message, {VoidCallback? undo, String action = 'Undo'}) {
  final c = context.ds;
  ScaffoldMessenger.of(context)
    ..removeCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        persist: false,
        // Long enough to read; with something to tap, longer still.
        duration: undo != null ? const Duration(seconds: 6) : const Duration(milliseconds: 3200),
        padding: EdgeInsets.fromLTRB(16, 4, undo == null ? 16 : 6, 4),
        content: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: Ds.touch),
          child: Row(children: [Expanded(child: Text(message))]),
        ),
        action: undo == null ? null : SnackBarAction(label: action, textColor: c.undo, onPressed: undo),
      ),
      snackBarAnimationStyle: reduceMotion(context) ? AnimationStyle.noAnimation : null,
    );
}
