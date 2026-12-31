import 'package:flutter/material.dart';

import '../core/theme.dart';

/// Someone's picture, or their first letter when there isn't one (or it can't load offline).
class Avatar extends StatelessWidget {
  const Avatar({super.key, required this.name, this.url, this.size = 30, this.ring});
  final String name;
  final String? url;
  final double size;

  /// The thin edge around it; the card colour when not given.
  final Color? ring;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    // Everyone keeps the same colour everywhere: it comes from their name.
    final color = c.day(name.codeUnits.fold(0, (a, b) => a + b) % 6 + 1);
    final trimmed = name.trim();
    final letter = Center(
      child: Text(
        trimmed.isEmpty ? '?' : trimmed.characters.first.toUpperCase(),
        textScaler: TextScaler.noScaling,
        style: TextStyle(fontFamily: Ds.sans, fontSize: size * .42, height: 1, fontWeight: FontWeight.w800, color: c.onDay),
      ),
    );
    final web = url != null && (url!.startsWith('https://') || url!.startsWith('http://'));
    return Semantics(
      label: trimmed.isEmpty ? null : trimmed,
      excludeSemantics: true,
      child: Container(
        width: size,
        height: size,
        padding: const EdgeInsets.all(2),
        decoration: BoxDecoration(shape: BoxShape.circle, color: ring ?? c.card),
        child: ClipOval(
          child: ColoredBox(
            color: color,
            child: web
                ? Image.network(url!, fit: BoxFit.cover, cacheWidth: (size * MediaQuery.devicePixelRatioOf(context)).round(), errorBuilder: (_, _, _) => letter, frameBuilder: (_, child, frame, sync) => sync || frame != null ? child : letter)
                : letter,
          ),
        ),
      ),
    );
  }
}

/// A few overlapping avatars, then "+3" (`.stack`).
class AvatarStack extends StatelessWidget {
  const AvatarStack({super.key, required this.people, this.size = 30, this.max = 4, this.ring});
  final List<({String name, String? url})> people;
  final double size;
  final int max;
  final Color? ring;

  @override
  Widget build(BuildContext context) {
    if (people.isEmpty) return const SizedBox.shrink();
    final c = context.ds;
    final more = people.length - max;
    final step = size - 9;
    final count = more > 0 ? max + 1 : people.length;
    return Semantics(
      label: people.map((p) => p.name).join(', '),
      excludeSemantics: true,
      child: SizedBox(
        width: size + step * (count - 1),
        height: size,
        child: Stack(children: [
          for (final (i, p) in people.take(max).indexed) Positioned(left: i * step, child: Avatar(name: p.name, url: p.url, size: size, ring: ring)),
          if (more > 0)
            Positioned(
              left: max * step,
              child: Container(
                width: size,
                height: size,
                alignment: Alignment.center,
                decoration: BoxDecoration(shape: BoxShape.circle, color: c.soft, border: Border.all(color: ring ?? c.card, width: 2)),
                child: Text('+$more', textScaler: TextScaler.noScaling, style: TextStyle(fontFamily: Ds.sans, fontSize: size * .36, height: 1, fontWeight: FontWeight.w800, color: c.ink)),
              ),
            ),
        ]),
      ),
    );
  }
}
