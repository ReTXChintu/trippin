import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import 'home_trips.dart';

/// The next trip as a ticket: its picture with the countdown stone, then where you sleep along a
/// torn-off strip.
class TicketCard extends StatelessWidget {
  const TicketCard({super.key, required this.trip, required this.today, required this.onTap, this.offline = false});
  final TripSummary trip;
  final String today;
  final VoidCallback onTap;

  /// Saved on this phone.
  final bool offline;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final count = countdown(trip, today);
    const white = Colors.white;
    return DecoratedBox(
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(Ds.r3xl), boxShadow: c.shade),
      child: Pressable(
        onTap: onTap,
        radius: Ds.r3xl,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(Ds.r3xl),
          child: ColoredBox(
            color: c.hero,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Stack(children: [
                Positioned.fill(child: TripScene(seed: trip.id)),
                const Positioned.fill(
                  child: DecoratedBox(
                    decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x0D041816), Color(0xB8041816)], stops: [.3, 1])),
                  ),
                ),
                ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 190),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Expanded(child: Align(alignment: Alignment.topLeft, child: offline ? const Tag('Works offline', tone: TagTone.good, icon: TIcons.save) : null)),
                        const SizedBox(width: 10),
                        Bob(child: MilestoneCount(place: count.place, number: count.number, unit: count.unit, label: count.label)),
                      ]),
                      const SizedBox(height: 8),
                      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(trip.title, maxLines: 3, overflow: TextOverflow.ellipsis, style: context.head(27, color: white)),
                        const SizedBox(height: 2),
                        Text(dateSpan(trip.startDate, trip.endDate), style: const TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.4, fontWeight: FontWeight.w600, color: white)),
                      ]),
                    ]),
                  ),
                ),
              ]),
              _Tear(color: c.bg),
              _Route(trip: trip),
            ]),
          ),
        ),
      ),
    );
  }
}

/// The dashed fold with a bite out of each side.
class _Tear extends StatelessWidget {
  const _Tear({required this.color});
  final Color color;

  @override
  Widget build(BuildContext context) => SizedBox(height: 2, child: CustomPaint(painter: _TearPainter(color)));
}

class _TearPainter extends CustomPainter {
  const _TearPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final bite = Paint()..color = color;
    canvas
      ..drawCircle(const Offset(0, 0), 10, bite)
      ..drawCircle(Offset(size.width, 0), 10, bite);
    _dashes(canvas, 18, size.width - 18, 1, const Color(0x8CFFFFFF), 6, 4, StrokeCap.butt);
  }

  @override
  bool shouldRepaint(_TearPainter old) => old.color != color;
}

void _dashes(Canvas canvas, double from, double to, double y, Color color, double dash, double gap, StrokeCap cap) {
  final p = Paint()
    ..color = color
    ..strokeWidth = 2
    ..strokeCap = cap;
  for (var x = from; x < to; x += dash + gap) {
    canvas.drawLine(Offset(x, y), Offset((x + dash).clamp(from, to), y), p);
  }
}

/// Under the fold: the first stay and the last one with the way between. A one-city trip shows who's
/// going instead of a second stay.
class _Route extends StatelessWidget {
  const _Route({required this.trip});
  final TripSummary trip;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final legs = trip.legs;
    Widget end(String top, String big, {bool right = false}) => Column(crossAxisAlignment: right ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
          Text(top, textAlign: right ? TextAlign.right : null, style: TextStyle(fontFamily: Ds.sans, fontSize: 12, height: 1.4, fontWeight: FontWeight.w600, color: c.onHero)),
          Text(big, maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: right ? TextAlign.right : null, style: context.head(17, color: c.onHero)),
        ]);
    Widget leg(LegSummary l, {bool right = false}) =>
        end(l.nights == 0 ? 'Day visit' : '${l.name} ${l.nights} ${l.nights == 1 ? 'night' : 'nights'}', l.stay ?? (l.nights == 0 ? l.name : 'No stay yet'), right: right);

    final people = [for (final p in trip.people) (name: p.name, url: p.avatar)];
    final Widget row;
    if (legs.length > 1) {
      row = Row(children: [
        Flexible(flex: 3, child: leg(legs.first)),
        const SizedBox(width: 12),
        Expanded(flex: 2, child: _Way(mode: trip.transport, more: legs.length - 2)),
        const SizedBox(width: 12),
        Flexible(flex: 3, child: leg(legs.last, right: true)),
      ]);
    } else {
      final days = daysUntil(trip.endDate, trip.startDate) + 1;
      row = Row(children: [
        Expanded(child: legs.isNotEmpty ? leg(legs.first) : end(trip.city, '$days ${days == 1 ? 'day' : 'days'}')),
        const SizedBox(width: 12),
        if (people.length > 1)
          AvatarStack(people: people, ring: c.hero, size: 34)
        else if (legs.isNotEmpty)
          end('In all', '$days ${days == 1 ? 'day' : 'days'}', right: true),
      ]);
    }
    return Padding(padding: const EdgeInsets.fromLTRB(16, 14, 16, 16), child: row);
  }
}

/// A dotted line with how you travel in the middle, and how many cities it passes.
class _Way extends StatelessWidget {
  const _Way({required this.mode, required this.more});
  final String mode;
  final int more;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Column(mainAxisSize: MainAxisSize.min, children: [
      SizedBox(
        height: 24,
        child: CustomPaint(
          painter: _WayPainter(c.onHero),
          child: Center(
            child: Container(color: c.hero, padding: const EdgeInsets.symmetric(horizontal: 4), child: TIcon(mode == 'Walking' ? TIcons.walk : TIcons.cab, color: c.onHero)),
          ),
        ),
      ),
      if (more > 0) Text('+$more more', style: TextStyle(fontFamily: Ds.sans, fontSize: 11.5, height: 1.3, fontWeight: FontWeight.w600, color: c.onHero)),
    ]);
  }
}

class _WayPainter extends CustomPainter {
  const _WayPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) => _dashes(canvas, 1, size.width - 1, size.height / 2, color, 3, 6, StrokeCap.round);

  @override
  bool shouldRepaint(_WayPainter old) => old.color != color;
}
