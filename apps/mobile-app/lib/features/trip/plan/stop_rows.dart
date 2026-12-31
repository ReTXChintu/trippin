import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart';
import '../../../shared/widgets.dart';
import '../kit/place_kit.dart';
import '../kit/place_photo.dart';
import 'timeline.dart';

/// The line down a day changes with the light.
Color partColor(DayPart part) => switch (part) {
      DayPart.morning => const Color(0xFFFFC861),
      DayPart.afternoon => const Color(0xFF5CC3E3),
      DayPart.golden => const Color(0xFFFF8A55),
      DayPart.night => const Color(0xFF6467B8),
    };

/// The times' column. It grows with the text, up to a point.
double timeColumn(BuildContext context) => 48 * MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.25);

/// A row of the day: a time (or nothing), the line with a mark on it, and what's beside it.
class SpineRow extends StatelessWidget {
  const SpineRow({super.key, required this.part, required this.child, this.minutes, this.mark, this.last = false, this.faded = false});
  final DayPart part;
  final Widget child;

  /// The time to show, minutes from midnight.
  final int? minutes;
  final Widget? mark;

  /// The line ends here.
  final bool last;
  final bool faded;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final wide = timeColumn(context);
    return Stack(children: [
      Positioned(
        left: wide + 8 + 12,
        top: 0,
        bottom: last ? null : 0,
        height: last ? 26 : null,
        width: 4,
        child: ColoredBox(color: partColor(part)),
      ),
      AnimatedOpacity(
        opacity: faded ? .3 : 1,
        duration: motion(context, Ds.dur),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(
            width: wide,
            child: minutes == null
                ? null
                : Padding(
                    padding: const EdgeInsets.only(top: 15),
                    child: MediaQuery.withClampedTextScaling(
                      maxScaleFactor: 1.25,
                      child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                        Text(clockDigits(minutes!), maxLines: 1, style: TextStyle(fontFamily: Ds.sans, fontWeight: FontWeight.w800, fontSize: 14, height: 1.1, color: c.ink, fontFeatures: Ds.tabular)),
                        const SizedBox(height: 2),
                        Text(minutes! % 1440 < 720 ? 'am' : 'pm', style: context.sub.copyWith(fontSize: 11.5, height: 1.1, fontWeight: FontWeight.w600)),
                      ]),
                    ),
                  ),
          ),
          const SizedBox(width: 8),
          SizedBox(width: 28, child: mark == null ? null : Padding(padding: const EdgeInsets.only(top: 11), child: Center(child: mark))),
          const SizedBox(width: 8),
          Expanded(child: child),
        ]),
      ),
    ]);
  }
}

/// "9:00", always with minutes, for the column of times.
String clockDigits(int minutes) {
  final m = minutes % 1440, h = m ~/ 60 % 12;
  return '${h == 0 ? 12 : h}:${(m % 60).toString().padLeft(2, '0')}';
}

/// "Morning", "Golden hour, sun sets at 6:25 pm".
class PartHeading extends StatelessWidget {
  const PartHeading(this.part, {super.key, this.sunset});
  final DayPart part;

  /// Only golden hour says when.
  final int? sunset;

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(timeColumn(context) + 8 + 5, 14, 0, 6),
        child: Row(children: [
          TIcon(switch (part) { DayPart.golden => TIcons.sunset, DayPart.night => TIcons.moon, _ => TIcons.sun }, size: 18, color: context.ds.ink),
          const SizedBox(width: 13),
          Flexible(
            child: Semantics(
              header: true,
              child: Text.rich(TextSpan(children: [
                TextSpan(text: part.label, style: context.head(15)),
                if (part == DayPart.golden && sunset != null) TextSpan(text: '   Sun sets at ${clock(sunset!)}', style: context.sub.copyWith(fontWeight: FontWeight.w600)),
              ])),
            ),
          ),
        ]),
      );
}

/// The way to the next stop, with a + to put something in between.
class HopRow extends StatelessWidget {
  const HopRow({super.key, required this.block, required this.transport, this.onAdd, this.faded = false});
  final StopBlock block;
  final String transport;
  final VoidCallback? onAdd;
  final bool faded;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final hop = block.hop!;
    final walks = hop.walks || transport == 'Walking';
    final how = walks ? 'walk' : (hop.km == null ? 'by ${transport == 'Self Drive' ? 'car' : 'cab'}' : km(hop.km!));
    return SpineRow(
      part: block.part,
      faded: faded,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: Ds.touch),
        child: Row(children: [
          TIcon(walks ? TIcons.walk : TIcons.cab, size: 18, color: c.sub),
          const SizedBox(width: 6),
          Expanded(
            child: Text.rich(
              TextSpan(children: [
                TextSpan(text: '${hop.estimated ? 'about ' : ''}${spell(hop.minutes)}', style: TextStyle(color: c.ink, fontWeight: FontWeight.w700)),
                TextSpan(text: ', $how${hop.leaveAt == null ? '' : ', leave ${clockDigits(hop.leaveAt!)}'}'),
              ]),
              style: context.sub.copyWith(fontSize: 12.5, fontFeatures: Ds.tabular),
            ),
          ),
          if (onAdd != null) TIconButton(TIcons.plus, label: 'Add a stop before ${block.stop.title}', onTap: onAdd, fg: c.link, iconSize: 18),
        ]),
      ),
    );
  }
}

/// "8.4 km", "37 km".
String km(double v) => v < 10 ? '${v.toStringAsFixed(1)} km' : '${v.round()} km';

/// Free time, with something nearby that fits in it.
class GapRow extends StatelessWidget {
  const GapRow({super.key, required this.gap, required this.part, this.onFill, this.faded = false});
  final FreeGap gap;
  final DayPart part;
  final VoidCallback? onFill;
  final bool faded;

  @override
  Widget build(BuildContext context) {
    final idea = gap.ideaName == null ? null : shortName(gap.ideaName!);
    return SpineRow(
      part: part,
      faded: faded,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: CustomPaint(
          painter: _Dashes(context.ds.line2),
          child: Padding(
            padding: EdgeInsets.fromLTRB(12, 10, 12, onFill != null && idea != null ? 2 : 10),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${spell(gap.minutes)} free', style: context.strong.copyWith(fontSize: 13)),
              Text(idea == null ? 'Time to do nothing. You earned it.' : '$idea fits here${gap.extraMinutes >= 5 ? ', ${spell(gap.extraMinutes)} more on the road' : ', hardly out of your way'}.', style: context.sub.copyWith(fontSize: 12.5)),
              if (onFill != null && idea != null) TLink('Add it', icon: TIcons.plus, onTap: onFill!),
            ]),
          ),
        ),
      ),
    );
  }
}

/// The ride there on the first day, or home on the last.
class RideRow extends StatelessWidget {
  const RideRow({super.key, required this.ride, required this.home, required this.sunset, this.faded = false, this.onTap});
  final Journey ride;
  final int sunset;
  final bool home, faded;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final station = switch (ride.type) { 'flight' => 'the airport', 'train' => 'the station', 'ferry' => 'the jetty', _ => 'your ride' };
    return SpineRow(
      part: partOf(ride.at, sunset),
      minutes: ride.at,
      last: home,
      faded: faded,
      mark: Container(
        width: 28,
        height: 28,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: c.ink, boxShadow: [BoxShadow(color: c.bg, spreadRadius: 3)]),
        child: TIcon(switch (ride.type) { 'flight' => TIcons.plane, 'ferry' => TIcons.boat, _ => TIcons.cab }, size: 15, color: c.bg),
      ),
      child: Pressable(
        onTap: onTap,
        radius: 12,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(4, 12, 0, 8),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(ride.title, style: context.strong.copyWith(fontSize: 14.5)),
            Text(home ? 'Leave for $station by ${clock(ride.free)}' : 'Out and ready by about ${clock(ride.free)}', style: context.sub),
          ]),
        ),
      ),
    );
  }
}

class _Dashes extends CustomPainter {
  const _Dashes(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final edge = Path()..addRRect(RRect.fromRectAndRadius((Offset.zero & size).deflate(1), const Radius.circular(16)));
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;
    for (final m in edge.computeMetrics()) {
      for (var d = 0.0; d < m.length; d += 9) {
        canvas.drawPath(m.extractPath(d, math.min(d + 5, m.length)), paint);
      }
    }
  }

  @override
  bool shouldRepaint(_Dashes old) => old.color != color;
}

/// The stop's number on the line; a tick once you've been, a dot for the way between cities.
class StopMark extends StatelessWidget {
  const StopMark({super.key, required this.block, required this.color});
  final StopBlock block;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final s = block.stop;
    final small = block.number == null;
    final off = s.done || s.skipped;
    return Container(
      width: small ? 16 : 28,
      height: small ? 16 : 28,
      margin: small ? const EdgeInsets.only(top: 6) : null,
      alignment: Alignment.center,
      decoration: BoxDecoration(shape: BoxShape.circle, color: off ? c.line : color, boxShadow: [BoxShadow(color: c.bg, spreadRadius: 3)]),
      child: small
          ? null
          : s.done
              ? TIcon(TIcons.check, size: 16, color: c.ink)
              : Text('${block.number}', textScaler: TextScaler.noScaling, style: TextStyle(fontFamily: Ds.sans, fontWeight: FontWeight.w800, fontSize: 13, height: 1, color: off ? c.ink : c.onDay)),
    );
  }
}

/// What to say in small letters under a stop: a problem first, then what makes it special.
({String text, Color color})? hintFor(BuildContext context, StopBlock b, int sunset) {
  final c = context.ds, s = b.stop;
  if (s.done) return (text: 'You’ve been here', color: c.good);
  if (s.skipped) return (text: 'Skipped', color: c.sub);
  if (b.issue case final i?) return (text: i.text, color: switch (i.level) { IssueLevel.bad => c.bad, IssueLevel.warn => c.warn, IssueLevel.note => c.sub });
  if (s.fixedStart case final at?) return (text: 'Booked for ${clock(minutesOf(at) ?? 0)}', color: c.good);
  if (s.forSunset) return (text: 'Best seat for the ${clock(sunset, short: true)} sunset', color: c.sunInk);
  return null;
}

/// "Fort, 1 h 15 min" for a visit, "Lunch, 45 min" for a meal.
String stopLine(StopBlock b, Place? place, String currency) {
  final s = b.stop;
  if (s.isMealSlot) return 'Not picked yet. Tap for places close by';
  final kind = switch (s.kind) {
    StopKind.meal => s.mealLabel,
    StopKind.transfer => null,
    _ => placeLook(kind: place?.kind, category: s.category, name: s.name).label,
  };
  return [?kind, spell(b.leave - b.arrive), if (s.cost != null && s.cost! > 0) money(s.cost!, currency)].join(', ');
}

/// One stop: photo, name, how long, what to know, and a grip to move it.
class StopCard extends StatelessWidget {
  const StopCard({super.key, required this.trip, required this.block, required this.color, required this.sunset, required this.onTap, this.active = false, this.lifted = false, this.grip});
  final TripBundle trip;
  final StopBlock block;
  final Color color;
  final int sunset;
  final VoidCallback? onTap;

  /// The one being read about, and the one under your finger.
  final bool active, lifted;
  final Widget? grip;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final s = block.stop;
    final place = trip.places[s.placeId];
    final look = placeLook(kind: place?.kind, category: s.category, name: s.name);
    final hint = hintFor(context, block, sunset);
    final golden = s.forSunset && !s.done && !s.skipped;
    final title = s.kind == StopKind.meal && !s.isMealSlot ? s.name : s.title;
    final faded = s.done || s.skipped;
    // Names need the room more than the picture does on a small phone or with big letters.
    final tight = MediaQuery.sizeOf(context).width / MediaQuery.textScalerOf(context).scale(1) < 350;
    return AnimatedContainer(
      duration: motion(context, Ds.dur),
      decoration: BoxDecoration(
        color: c.card,
        gradient: golden ? LinearGradient(begin: const Alignment(-1, -.3), end: const Alignment(1, .3), colors: [c.sunSoft, c.card], stops: const [0, .78]) : null,
        border: Border.all(color: lifted || active ? color : (golden ? c.sun : c.line)),
        borderRadius: BorderRadius.circular(18),
        boxShadow: lifted ? c.shade : null,
      ),
      child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
        Expanded(
          child: Pressable(
            onTap: onTap,
            radius: 18,
            scale: .985,
            child: Padding(
              padding: const EdgeInsets.all(10),
              child: Row(children: [
                Opacity(
                  opacity: faded ? .55 : 1,
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: SizedBox.square(
                      dimension: tight ? 44 : 66,
                      child: PlacePhoto(tripId: trip.id, photoName: place?.photoName, group: look.group, icon: stopIcon(s, place)),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.head(15.5, color: faded ? c.sub : null).copyWith(decoration: s.skipped ? TextDecoration.lineThrough : null)),
                    const SizedBox(height: 2),
                    Text(stopLine(block, place, '${trip.tripJson['currency'] ?? 'INR'}'), style: context.sub),
                    if (hint != null)
                      Padding(padding: const EdgeInsets.only(top: 2), child: Text(hint.text, style: TextStyle(fontFamily: Ds.sans, fontSize: 12, height: 1.35, fontWeight: FontWeight.w700, color: hint.color, fontFeatures: Ds.tabular))),
                  ]),
                ),
              ]),
            ),
          ),
        ),
        ?grip,
      ]),
    );
  }
}
