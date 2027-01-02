import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart' as plan;
import '../../../shared/widgets.dart';
import '../../ask/private.dart';
import '../kit/place_kit.dart';
import 'add_booking.dart';
import 'add_stay.dart';
import 'tab_kit.dart';

export 'add_booking.dart' show showAddBooking;
export 'add_stay.dart' show showAddStay, showFindStay;

/// Beds and tickets: which nights are covered, every stay and booking in order, and what's missing.
class BookedTab extends ConsumerWidget {
  const BookedTab({super.key, required this.trip, required this.canEdit});
  final TripBundle trip;
  final bool canEdit;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final towns = trip.legs.length > 1;
    // Everything in the order it happens. Most places let you in from 2 pm.
    final cards = <({String at, Widget card})>[];
    for (final leg in trip.legs) {
      final raw = rawStays(trip, leg.id);
      for (final s in leg.stays) {
        cards.add((
          at: '${s.checkInDate ?? leg.startDate} ${s.checkInTime ?? '14:00'}',
          card: _StayCard(
            leg: leg,
            stay: s,
            onTap: () => showStay(context, trip: trip, leg: leg, stay: s, raw: raw.where((r) => r['id'] == s.id).firstOrNull ?? const {}, canEdit: canEdit),
          ),
        ));
      }
      final open = openNights(leg);
      if (open.isNotEmpty) {
        cards.add((
          at: '${open.first} 14:01',
          card: _NoBedCard(trip: trip, leg: leg, nights: open, towns: towns, canEdit: canEdit && leg.id.isNotEmpty),
        ));
      }
    }
    final hops = hopsOf(trip);
    final linked = {for (final b in trip.bookings) b.raw['transferId']};
    for (final h in hops) {
      if (linked.contains(h.id) || !canEdit) continue;
      cards.add((
        at: '${h.date} 00:02',
        card: _Card(
          icon: TIcons.move,
          title: '${h.from} to ${h.to}',
          line: '${dayWords(h.date, long: true)}. Add the ticket and that day starts when you’re there.',
          tag: const Tag('No ticket'),
          onTap: () => showAddBooking(context, tripId: trip.id, hopId: h.id),
        ),
      ));
    }
    for (final b in trip.bookings) {
      cards.add((
        at: '${b.startDate ?? trip.startDate} ${b.startTime ?? '00:03'}',
        card: _BookingCard(booking: b, onTap: () => showBooking(context, trip: trip, booking: b, canEdit: canEdit)),
      ));
    }
    cards.sort((a, b) => a.at.compareTo(b.at));
    final nights = [
      for (final leg in trip.legs)
        for (final n in nightsOf(leg)) (leg: leg, date: n, stay: bedOn(leg, n)),
    ];
    final nothing = trip.bookings.isEmpty && trip.legs.every((l) => l.stays.isEmpty);

    return TabScroll(name: 'booked-${trip.id}', children: [
      if (nights.isNotEmpty)
        Entrance(
          child: _NightsCard(
            trip: trip,
            nights: nights,
            onTap: (n) => n.stay != null
                ? showStay(context, trip: trip, leg: n.leg, stay: n.stay!, raw: rawStays(trip, n.leg.id).where((r) => r['id'] == n.stay!.id).firstOrNull ?? const {}, canEdit: canEdit)
                : canEdit && n.leg.id.isNotEmpty
                    ? openStayForm(context, tripId: trip.id, legId: n.leg.id, start: {'checkInDate': n.date, 'checkOutDate': addDays(n.date, 1)})
                    : null,
          ),
        ),
      if (nothing && !canEdit)
        const EmptyState(mark: TIcons.ticket, title: 'Nothing booked yet', text: 'Stays and tickets show up here once someone adds them.')
      else
        for (final (i, x) in cards.indexed) Entrance(index: i + 1, child: x.card),
      if (canEdit) ...[
        TButton('Add a booking', icon: TIcons.plus, wide: true, onTap: () => showAddBooking(context, tripId: trip.id)),
        Text(
          trip.bookings.isEmpty ? 'No tickets or tables yet. Add them and the days move around them.' : 'Times fill in the plan.',
          textAlign: TextAlign.center,
          style: context.sub,
        ),
      ],
    ]);
  }
}

typedef _Night = ({Leg leg, String date, Stay? stay});

/// Every night of the trip as a block in its town's colour, a week to a row.
class _NightsCard extends StatelessWidget {
  const _NightsCard({required this.trip, required this.nights, required this.onTap});
  final TripBundle trip;
  final List<_Night> nights;
  final void Function(_Night) onTap;

  @override
  Widget build(BuildContext context) {
    final covered = nights.where((n) => n.stay != null).length;
    final left = nights.length - covered;
    final across = nights.length <= 7 ? nights.length : 7;
    return TCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(
            child: Semantics(
              header: true,
              child: Text(
                left == 0 ? 'Every night has a bed' : (covered == 0 ? 'No beds yet' : '${countStart(left)} ${left == 1 ? 'night needs' : 'nights need'} a bed'),
                style: context.head(18),
              ),
            ),
          ),
          const SizedBox(width: 10),
          Tag('$covered of ${nights.length}', tone: left == 0 ? TagTone.good : TagTone.warn),
        ]),
        const SizedBox(height: 12),
        for (var i = 0; i < nights.length; i += across) ...[
          if (i > 0) const SizedBox(height: 8),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (var j = i; j < i + across; j++) ...[
              if (j > i) const SizedBox(width: 4),
              Expanded(child: j < nights.length ? _block(context, j) : const SizedBox.shrink()),
            ],
          ]),
        ],
      ]),
    );
  }

  Widget _block(BuildContext context, int i) {
    final c = context.ds;
    final n = nights[i];
    final color = legColor(context, trip, n.leg);
    // Round where a stay begins and ends, almost square inside it.
    final start = i == 0 || !_same(nights[i - 1], n), end = i == nights.length - 1 || !_same(nights[i + 1], n);
    final shape = BorderRadius.horizontal(left: Radius.circular(start ? 14 : 4), right: Radius.circular(end ? 14 : 4));
    final fg = n.stay == null ? c.warn : c.onDay;
    return Pressable(
      onTap: () => onTap(n),
      radius: 14,
      label: '${dayWords(n.date, long: true)}, ${n.stay?.name ?? 'no bed yet'}',
      child: Column(children: [
        Container(
          height: Ds.touch,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: n.stay == null ? c.warnSoft : color, borderRadius: shape),
          child: TIcon(n.stay == null ? TIcons.bed : TIcons.moon, size: 18, color: fg),
        ),
        const SizedBox(height: 2),
        FittedBox(fit: BoxFit.scaleDown, child: Text(dayWords(n.date), style: context.sub.copyWith(fontWeight: FontWeight.w700))),
      ]),
    );
  }

  static bool _same(_Night a, _Night b) => a.leg.id == b.leg.id && a.stay == b.stay;
}

/// The card a stay or booking is drawn on: a tile, a title, a tag, and three facts under a dashed
/// line.
class _Card extends StatelessWidget {
  const _Card({required this.icon, required this.title, this.line, this.tag, this.facts = const [], this.onTap, this.below});
  final TIconData icon;
  final String title;
  final String? line;
  final Widget? tag, below;
  final List<({String label, String value})> facts;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return TCard(
      padding: EdgeInsets.zero,
      onTap: onTap,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(
          padding: const EdgeInsets.all(14),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(
              width: 56,
              height: 56,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: c.soft, borderRadius: BorderRadius.circular(14)),
              child: TIcon(icon, size: 24, color: c.link),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: context.head(16.5)),
                if (line != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text(line!, style: context.sub)),
              ]),
            ),
            if (tag != null) ...[const SizedBox(width: 10), tag!],
          ]),
        ),
        if (facts.isNotEmpty) ...[const DashedLine(), Padding(padding: const EdgeInsets.fromLTRB(14, 10, 14, 12), child: FactRow(facts))],
        if (below != null) ...[const DashedLine(), Padding(padding: const EdgeInsets.fromLTRB(14, 10, 14, 12), child: below!)],
      ]),
    );
  }
}

class _StayCard extends StatelessWidget {
  const _StayCard({required this.leg, required this.stay, required this.onTap});
  final Leg leg;
  final Stay stay;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final from = stay.checkInDate, to = stay.checkOutDate;
    return _Card(
      icon: TIcons.bed,
      title: stay.name,
      line: stay.address ?? leg.name,
      tag: stay.confirmation != null ? const Tag('Booked', tone: TagTone.good) : const Tag('Added'),
      facts: [
        if (from != null) (label: 'Check in', value: [dayWords(from), ?timeWords(stay.checkInTime)].join(', ')),
        if (to != null) (label: 'Check out', value: dayWords(to)),
        if (from != null && to != null) (label: 'Nights', value: '${daysBetween(from, to)}'),
      ],
      onTap: onTap,
    );
  }
}

/// Nights with nowhere to sleep, and the two ways to fix that.
class _NoBedCard extends StatelessWidget {
  const _NoBedCard({required this.trip, required this.leg, required this.nights, required this.towns, required this.canEdit});
  final TripBundle trip;
  final Leg leg;
  final List<String> nights;
  final bool towns, canEdit;

  @override
  Widget build(BuildContext context) => _Card(
        icon: TIcons.bed,
        title: 'A bed in ${leg.name}',
        line: nights.length > 3 ? '${count(nights.length, 'night')} from ${dayWords(nights.first)}' : nightWords(nights),
        tag: const Tag('Missing', tone: TagTone.warn),
        below: canEdit
            ? Row(children: [
                Expanded(child: TButton.tonal('Find one', small: true, wide: true, icon: TIcons.search, label: 'Find a stay in ${leg.name}', onTap: () => showFindStay(context, tripId: trip.id, legId: leg.id))),
                const SizedBox(width: 8),
                Expanded(child: TButton.tonal('Add yours', small: true, wide: true, icon: TIcons.plus, label: 'Add your stay in ${leg.name}', onTap: () => showAddStay(context, tripId: trip.id, legId: leg.id))),
              ])
            : null,
      );
}

/// "2 h 40 min" from start to end, when both are known.
String? _takes(Booking b) {
  final a = plan.minutesOf(b.startTime), z = plan.minutesOf(b.raw['endTime'] as String?);
  if (a == null || z == null || b.startDate == null) return null;
  final end = filled('${b.raw['endDate'] ?? ''}') ?? b.startDate!;
  final m = daysBetween(b.startDate!, end) * 1440 + z - a;
  return m > 0 ? spell(m) : null;
}

class _BookingCard extends StatelessWidget {
  const _BookingCard({required this.booking, required this.onTap});
  final Booking booking;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final b = booking;
    final kind = bookingKinds[b.type] ?? bookingKinds['other']!;
    final way = b.fromPlace != null && b.toPlace != null ? '${b.fromPlace} to ${b.toPlace}' : null;
    final gets = timeWords(b.raw['endTime'] as String?);
    final travel = travelKinds.contains(b.type);
    return _Card(
      icon: kind.icon,
      title: b.title,
      line: [if (way != null && way != b.title) way, ?b.provider, if (way == null && b.provider == null) kind.label].join(', '),
      tag: const Tag('Booked', tone: TagTone.good),
      facts: [
        if (b.startDate != null) (label: travel ? 'Leaves' : 'Day', value: [dayWords(b.startDate!), if (travel) ?timeWords(b.startTime)].join(', ')),
        if (!travel && b.startTime != null) (label: 'Time', value: timeWords(b.startTime) ?? ''),
        if (travel && gets != null) (label: 'Gets in', value: gets),
        if (_takes(b) case final t? when travel) (label: 'Takes', value: t) else if (b.confirmation != null) (label: 'Number', value: b.confirmation!),
      ],
      onTap: onTap,
    );
  }
}

// ---- the details ----

/// A booking number you tap to copy.
class _Copy extends StatelessWidget {
  const _Copy(this.label, this.value);
  final String label, value;

  @override
  Widget build(BuildContext context) => AskPrivate(
          child: TRow(
        title: value,
        subtitle: label,
        icon: TIcons.ticket,
        trailing: Text('Copy', style: context.strong.copyWith(fontSize: 13.5, color: context.ds.link)),
        onTap: () async {
          final home = lastingContext(context);
          Navigator.pop(context);
          await Clipboard.setData(ClipboardData(text: value));
          if (home.mounted) showToast(home, 'Copied $value');
        },
      ));
}

Widget _link(BuildContext context, String url) => TRow(
      title: 'Open the booking',
      subtitle: Uri.tryParse(url)?.host,
      icon: TIcons.link,
      onTap: () => launchUrl(Uri.parse(url.contains('://') ? url : 'https://$url'), mode: LaunchMode.externalApplication),
    );

/// Where you sleep: how to get there, what to show at the desk.
Future<void> showStay(BuildContext context, {required TripBundle trip, required Leg leg, required Stay stay, required Json raw, required bool canEdit}) {
  final router = GoRouter.maybeOf(context);
  final currency = '${raw['currency'] ?? trip.tripJson['currency'] ?? 'INR'}';
  final price = raw['pricePerNight'];
  final at = stay.point;
  return showTSheet<void>(
    context,
    builder: (sheet) => TSheet(
      title: stay.name,
      subtitle: [
        if (stay.checkInDate != null && stay.checkOutDate != null)
          '${dayWords(stay.checkInDate!)} to ${dayWords(stay.checkOutDate!)}, ${count(daysBetween(stay.checkInDate!, stay.checkOutDate!), 'night')}'
        else
          leg.name,
      ].join(),
      footer: canEdit && leg.id.isNotEmpty
          ? TButton.tonal('Change it', wide: true, icon: TIcons.note, onTap: () {
              final home = lastingContext(sheet);
              Navigator.pop(sheet);
              openStayForm(home, tripId: trip.id, legId: leg.id, stayId: stay.id.isEmpty ? null : stay.id, start: stay.id.isEmpty ? {'name': stay.name, 'address': ?stay.address, if (at != null) 'coordinates': {'lat': at.latitude, 'lng': at.longitude}} : null);
            })
          : null,
      children: [
        if (stay.address != null) SelectableText(stay.address!, style: Theme.of(sheet).textTheme.bodyMedium),
        Row(children: [
          if (at != null) ...[
            Expanded(
              child: TButton('Take me back', icon: TIcons.nav, stacked: true, wide: true, onTap: () {
                Navigator.pop(sheet);
                router?.push('/trip/${trip.id}/navigate?lat=${at.latitude}&lng=${at.longitude}&name=${Uri.encodeComponent(stay.name)}');
              }),
            ),
            const SizedBox(width: 8),
          ],
          Expanded(
            child: TButton.tonal('Show to a driver', icon: TIcons.cab, stacked: true, wide: true, onTap: () {
              Navigator.pop(sheet);
              router?.push('/driver', extra: (name: stay.name, address: stay.address ?? ''));
            }),
          ),
          if (at != null) ...[
            const SizedBox(width: 8),
            Expanded(child: TButton.tonal('Open in Maps', icon: TIcons.route, stacked: true, wide: true, onTap: () => openDirections(sheet, at, label: stay.name))),
          ],
        ]),
        if (stay.checkInTime != null || raw['checkOutTime'] != null || price is num)
          TCard(
            child: FactRow([
              if (timeWords(stay.checkInTime) case final t?) (label: 'Check in from', value: t),
              if (timeWords(raw['checkOutTime'] as String?) case final t?) (label: 'Check out until', value: t),
              if (price is num) (label: 'Price a night', value: money(price, currency)),
            ]),
          ),
        if (stay.confirmation != null || filled('${raw['bookingUrl'] ?? ''}') != null)
          TCardList(children: [
            if (stay.confirmation != null) _Copy('Booking number', stay.confirmation!),
            if (filled('${raw['bookingUrl'] ?? ''}') case final url?) _link(sheet, url),
          ]),
        if (stay.notes != null) TCard(color: sheet.ds.soft, child: SelectableText(stay.notes!, style: Theme.of(sheet).textTheme.bodyMedium)),
      ],
    ),
  );
}

/// A ticket or a table, with everything written down about it.
Future<void> showBooking(BuildContext context, {required TripBundle trip, required Booking booking, required bool canEdit}) {
  final b = booking;
  final kind = bookingKinds[b.type] ?? bookingKinds['other']!;
  final travel = travelKinds.contains(b.type);
  final endDay = filled('${b.raw['endDate'] ?? ''}') ?? b.startDate;
  final hop = hopsOf(trip).where((h) => h.id == b.raw['transferId']).firstOrNull;
  final cost = costOf(b.raw, '${trip.tripJson['currency'] ?? 'INR'}');
  return showTSheet<void>(
    context,
    builder: (sheet) => TSheet(
      title: b.title,
      subtitle: [kind.label, ?b.provider].join(', '),
      footer: canEdit
          ? TButton.tonal('Change it', wide: true, icon: TIcons.note, onTap: () {
              final home = lastingContext(sheet);
              Navigator.pop(sheet);
              showAddBooking(home, tripId: trip.id, edit: b);
            })
          : null,
      children: [
        TCard(
          child: FactRow([
            if (b.startDate != null)
              (label: b.fromPlace != null ? 'From ${b.fromPlace}' : (travel ? 'Leaves' : 'When'), value: [dayWords(b.startDate!), ?timeWords(b.startTime)].join(', ')),
            if (b.toPlace != null || b.raw['endTime'] != null)
              (label: b.toPlace != null ? 'To ${b.toPlace}' : (travel ? 'Gets in' : 'Ends'), value: [if (endDay != null) dayWords(endDay), ?timeWords(b.raw['endTime'] as String?)].join(', ')),
            if (_takes(b) case final t? when travel) (label: 'Takes', value: t),
          ]),
        ),
        if (hop != null) Text('This sets the times on ${dayWords(hop.date, long: true)}.', style: sheet.sub),
        if (b.confirmation != null || cost != null || filled('${b.raw['url'] ?? ''}') != null)
          TCardList(children: [
            if (b.confirmation != null) _Copy('Booking number', b.confirmation!),
            if (cost != null) TRow(title: cost, subtitle: 'Cost', icon: TIcons.rupee),
            if (filled('${b.raw['url'] ?? ''}') case final url?) _link(sheet, url),
          ]),
        if (b.notes != null) TCard(color: sheet.ds.soft, child: SelectableText(b.notes!, style: Theme.of(sheet).textTheme.bodyMedium)),
      ],
    ),
  );
}
