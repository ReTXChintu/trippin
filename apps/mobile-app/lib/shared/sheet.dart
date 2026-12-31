import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'buttons.dart';
import 'icons.dart';
import 'motion.dart';

/// Opens a bottom sheet over everything, the tabs too. Build a [TSheet] in [builder].
Future<T?> showTSheet<T>(BuildContext context, {required WidgetBuilder builder}) => showModalBottomSheet<T>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: false,
      constraints: const BoxConstraints(maxWidth: double.infinity),
      sheetAnimationStyle: reduceMotion(context) ? AnimationStyle.noAnimation : const AnimationStyle(duration: Ds.durSlow, reverseDuration: Ds.dur),
      builder: builder,
    );

/// A sheet's frame (`.sheet`): grab handle, title with a close button, content that scrolls when
/// it has to, and an optional [footer] that stays put. It grows with its content to 88% of the
/// screen and moves up for the keyboard.
class TSheet extends StatelessWidget {
  const TSheet({super.key, required this.title, this.subtitle, required this.children, this.footer, this.hero, this.gap = 10});
  final String title;
  final String? subtitle;
  final List<Widget> children;
  final Widget? footer;

  /// A picture across the top instead of the handle and title; it draws the title itself. The
  /// close button sits on it.
  final Widget? hero;

  /// Space between [children].
  final double gap;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final media = MediaQuery.of(context);
    final close = TIconButton(TIcons.close, label: 'Close', onTap: () => Navigator.of(context).maybePop(), bg: hero == null ? null : c.card);
    return Semantics(
      scopesRoute: true,
      namesRoute: true,
      explicitChildNodes: true,
      label: title,
      child: Padding(
        padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: media.size.height * 0.88),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (hero != null)
              ClipRRect(
                borderRadius: const BorderRadius.vertical(top: Radius.circular(Ds.rSheet)),
                child: Stack(children: [hero!, Positioned(right: 12, top: 12, child: close)]),
              )
            else ...[
              Center(
                child: Container(margin: const EdgeInsets.only(top: 8), width: 40, height: 5, decoration: BoxDecoration(color: c.line, borderRadius: BorderRadius.circular(9))),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 6, 8, 0),
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Semantics(header: true, child: Text(title, style: context.head(22))),
                      if (subtitle != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text(subtitle!, style: context.sub)),
                    ]),
                  ),
                  close,
                ]),
              ),
            ],
            Flexible(
              child: SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(16, 12, 16, footer == null ? 26 : 12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  for (final (i, w) in children.indexed) ...[if (i > 0) SizedBox(height: gap), w],
                ]),
              ),
            ),
            if (footer != null) Padding(padding: const EdgeInsets.fromLTRB(16, 4, 16, 18), child: footer),
          ]),
        ),
      ),
    );
  }
}
