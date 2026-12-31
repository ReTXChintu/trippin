import 'package:flutter/material.dart';

import 'buttons.dart';
import 'icons.dart';

/// A field for a key or password. It hides what's typed, with an eye button to show it.
class SecretField extends StatefulWidget {
  const SecretField({super.key, required this.label, required this.controller, this.hint = 'Paste a key', this.what = 'password', this.onSubmitted});
  final String label, hint;

  /// What the eye button calls it: "Show password" / "Hide password".
  final String what;
  final TextEditingController controller;
  final ValueChanged<String>? onSubmitted;

  @override
  State<SecretField> createState() => _SecretFieldState();
}

class _SecretFieldState extends State<SecretField> {
  bool _shown = false;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        ExcludeSemantics(child: Text(widget.label, style: Theme.of(context).textTheme.labelMedium)),
        const SizedBox(height: 6),
        Semantics(
          label: widget.label,
          child: TextField(
            controller: widget.controller,
            obscureText: !_shown,
            autocorrect: false,
            enableSuggestions: false,
            onSubmitted: widget.onSubmitted,
            decoration: InputDecoration(
              hintText: widget.hint,
              suffixIcon: Padding(
                padding: const EdgeInsets.only(right: 2),
                child: TIconButton(_shown ? TIcons.eyeoff : TIcons.eye, label: '${_shown ? 'Hide' : 'Show'} ${widget.what}', onTap: () => setState(() => _shown = !_shown)),
              ),
            ),
          ),
        ),
      ]);
}
