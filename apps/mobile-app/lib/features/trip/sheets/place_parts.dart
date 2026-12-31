import 'package:flutter/material.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../kit/place_photo.dart';
import 'opening.dart';

/// The photo across the top of a place's sheet, with its name on it.
class PlaceHero extends StatelessWidget {
  const PlaceHero({super.key, required this.tripId, required this.title, required this.subtitle, this.photoName, this.group = PlaceGroup.other, this.icon});
  final String tripId, title, subtitle;
  final String? photoName;
  final PlaceGroup group;
  final TIconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final photo = photoName != null;
    // Dark at the foot so the name reads on any photo; without one, the name sits on the soft tile.
    return Container(
      width: double.infinity,
      constraints: BoxConstraints(minHeight: photo ? 176 : 132),
      color: photo ? null : c.soft,
      child: Stack(children: [
        if (photo) ...[
          Positioned.fill(child: PlacePhoto(tripId: tripId, photoName: photoName, group: group, icon: icon, iconSize: 40)),
          const Positioned.fill(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, stops: [.3, 1], colors: [Color(0x1F041816), Color(0xCC041816)])))),
        ] else
          Positioned(left: 16, top: 16, child: IconDisc(icon ?? group.icon, size: 44, bg: c.card)),
        Padding(
          padding: EdgeInsets.fromLTRB(16, photo ? 96 : 68, 16, 12),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Semantics(header: true, child: Text(title, maxLines: 3, overflow: TextOverflow.ellipsis, style: context.head(25, color: photo ? Colors.white : c.ink))),
            if (subtitle.isNotEmpty) Text(subtitle, style: TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.4, fontWeight: FontWeight.w600, color: photo ? Colors.white : c.sub)),
          ]),
        ),
      ]),
    );
  }
}

/// "Fort", "4.6 on Google", "Free", "Hidden gem".
class PlaceTags extends StatelessWidget {
  const PlaceTags({super.key, required this.label, this.place, this.stop});
  final String label;
  final Place? place;
  final Stop? stop;

  @override
  Widget build(BuildContext context) {
    final fee = entryFeeFor(stop, place);
    final meal = stop?.kind == StopKind.meal;
    return Wrap(spacing: 6, runSpacing: 6, children: [
      Tag(label),
      if (place?.rating != null) Tag('${place!.rating!.toStringAsFixed(1)} on Google', icon: TIcons.star),
      if (!meal && fee != null && fee.length <= 18) Tag(fee),
      if (meal && place?.priceLevel != null) Tag(place!.priceLevel!),
      ...switch (stop?.intel?.hype) { 'hidden-gem' => const [Tag('Hidden gem', tone: TagTone.gem)], 'worth-it' => const [Tag('Worth it', tone: TagTone.gem)], 'overhyped' => const [Tag('Crowded and pricey', tone: TagTone.warn)], _ => const <Widget>[] },
    ]);
  }
}

/// A coloured line for something to know or watch out for.
class SheetNote extends StatelessWidget {
  const SheetNote(this.text, {super.key, this.bad = false});
  final String text;
  final bool bad;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(color: bad ? c.badSoft : c.warnSoft, borderRadius: BorderRadius.circular(14)),
      child: Row(children: [
        TIcon(TIcons.warn, size: 18, color: bad ? c.bad : c.warn),
        const SizedBox(width: 10),
        Expanded(child: Text(text, style: TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.4, fontWeight: FontWeight.w600, color: bad ? c.bad : c.warn))),
      ]),
    );
  }
}

/// Why it's worth it, when to go, and what to know before you do.
class WhyBox extends StatelessWidget {
  const WhyBox({super.key, required this.title, this.intel, this.place, this.stop});
  final String title;
  final VisitIntel? intel;
  final Place? place;
  final Stop? stop;

  @override
  Widget build(BuildContext context) {
    final fee = entryFeeFor(stop, place);
    final text = TextStyle(fontFamily: Ds.sans, fontSize: 13.5, height: 1.45, color: context.ds.ink);
    Widget part(String head, String body) => Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text.rich(TextSpan(style: text, children: [TextSpan(text: '$head ', style: const TextStyle(fontWeight: FontWeight.w700)), TextSpan(text: body)])),
        );
    final rest = [
      if (intel?.bestTime != null) part('Best time.', intel!.bestTime!),
      if (intel?.avoidTime != null) part('Not so good.', intel!.avoidTime!),
      if (stop?.kind != StopKind.meal && fee != null && fee.length > 18) part('Going in.', fee),
      if (intel != null && intel!.tips.isNotEmpty) part('Good to know.', intel!.tips.join(' ')),
      if (place?.address != null) part('Where.', place!.address!),
    ];
    if (intel?.why == null && rest.isEmpty) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      decoration: BoxDecoration(color: context.ds.soft, borderRadius: BorderRadius.circular(16)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(intel?.why != null ? title : 'About this place', style: context.strong.copyWith(fontSize: 13)),
        if (intel?.why != null) Text(intel!.why!, style: text),
        ...rest,
      ]),
    );
  }
}

/// When the place is open as a green band, you as a block on it, and a line at sunset.
class OpenBar extends StatelessWidget {
  const OpenBar({super.key, required this.from, required this.to, required this.hours, required this.color, this.sunset});
  final int from, to;
  final String? hours;
  final Color color;
  final int? sunset;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final open = openWindows(hours);
    final words = open == null
        ? 'Hours not listed'
        : open.isEmpty
            ? 'Closed this day'
            : open.any((w) => w.to - w.from >= 1440)
                ? 'Open all day'
                : 'Open ${open.map((w) => '${clock(w.from)} to ${clock(w.to)}').join(', ')}';
    double at(num m) => ((m - 420) / 1020).clamp(0.0, 1.0);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Wrap(alignment: WrapAlignment.spaceBetween, spacing: 12, children: [
        Text('You’re here ${clock(from)} to ${clock(to)}', style: context.strong.copyWith(fontSize: 13)),
        Text(words, style: context.sub.copyWith(color: open != null && open.isEmpty ? c.bad : null, fontWeight: open != null && open.isEmpty ? FontWeight.w700 : null)),
      ]),
      const SizedBox(height: 6),
      ExcludeSemantics(
        child: LayoutBuilder(builder: (context, box) {
          final w = box.maxWidth;
          return Container(
            height: 26,
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(color: c.soft, borderRadius: BorderRadius.circular(Ds.rSm)),
            child: Stack(children: [
              for (final o in open ?? const <Window>[]) Positioned(left: at(o.from) * w, width: (at(o.to) - at(o.from)) * w, top: 0, bottom: 0, child: ColoredBox(color: Color.lerp(c.goodSoft, c.good, .22)!)),
              AnimatedPositioned(
                duration: motion(context, const Duration(milliseconds: 400)),
                curve: Ds.ease,
                left: at(from) * w,
                width: ((at(to) - at(from)) * w).clamp(6.0, w),
                top: 5,
                bottom: 5,
                child: DecoratedBox(decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(6))),
              ),
              if (sunset != null) Positioned(left: at(sunset!) * w, width: 2, top: 0, bottom: 0, child: ColoredBox(color: c.sun)),
            ]),
          );
        }),
      ),
    ]);
  }
}
