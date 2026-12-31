import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/config.dart';
import '../core/theme.dart';
import 'cards.dart';
import 'icons.dart';
import 'toast.dart';

// Everything shared, from one import.
export '../data/plan.dart' show minutesOf;
export 'avatars.dart';
export 'bottom_bar.dart';
export 'buttons.dart';
export 'cards.dart';
export 'chips.dart';
export 'day_strip.dart';
export 'icons.dart';
export 'milestone.dart';
export 'motion.dart';
export 'secret_field.dart';
export 'segmented_tabs.dart';
export 'sheet.dart';
export 'sky_bar.dart';
export 'toast.dart';
export 'trip_scene.dart';

/// The design system's semantic tones: soft fill + strong text/icon.
enum DsTone { neutral, accent, good, warn, crit }

extension DsToneColors on DsTone {
  /// (soft background, strong foreground) for this tone.
  (Color, Color) colors(DsColors c) => switch (this) {
        DsTone.neutral => (c.sunk, c.tx),
        DsTone.accent => (c.acSoft, c.ac),
        DsTone.good => (c.goodSoft, c.good),
        DsTone.warn => (c.warnSoft, c.warn),
        DsTone.crit => (c.critSoft, c.crit),
      };
}

/// Badge with a Material icon. New screens use [Tag], which has the redesign's icons and tones.
class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.icon, this.tone = DsTone.neutral, this.bg, this.fg});
  final String text;
  final IconData? icon;
  final DsTone tone;

  /// Custom colours (a day's own colour); otherwise the tone's.
  final Color? bg, fg;

  @override
  Widget build(BuildContext context) {
    final (toneBg, toneFg) = tone.colors(context.ds);
    final color = fg ?? toneFg;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(color: bg ?? toneBg, borderRadius: BorderRadius.circular(99)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 14, color: color), const SizedBox(width: 4)],
        Flexible(
          child: Text(
            text,
            style: TextStyle(fontSize: 11.5, height: 1.35, fontWeight: FontWeight.w700, color: color, fontFeatures: Ds.tabular),
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ]),
    );
  }
}

/// A Material icon in a soft circle. New screens use [IconDisc].
class DsIconTile extends StatelessWidget {
  const DsIconTile(this.icon, {super.key, this.tone = DsTone.accent, this.size = 40, this.bg, this.fg});
  final IconData icon;
  final DsTone tone;
  final double size;
  final Color? bg, fg;

  @override
  Widget build(BuildContext context) {
    final (toneBg, toneFg) = tone.colors(context.ds);
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: bg ?? toneBg, shape: BoxShape.circle),
      child: Icon(icon, size: size >= 40 ? 20 : 18, color: fg ?? toneFg),
    );
  }
}

/// A day's number on a small milestone in the day's own colour.
class DayNumberTile extends StatelessWidget {
  const DayNumberTile(this.number, {super.key, this.size = 40});
  final int number;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        padding: EdgeInsets.only(top: size * .06),
        decoration: BoxDecoration(
          color: context.ds.day(number),
          borderRadius: BorderRadius.vertical(top: Radius.circular(size / 2), bottom: Radius.circular(size * .2)),
        ),
        child: Text('$number', textScaler: TextScaler.noScaling, style: context.head(size * .46, color: context.ds.onDay)),
      );
}

/// A section heading with space above it, for plain lists. [SectionHeader] is the same without the space.
class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing});
  final String text;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(0, 24, 0, 10),
        child: Row(children: [
          Expanded(child: Semantics(header: true, child: Text(text, style: Theme.of(context).textTheme.titleMedium))),
          ?trailing,
        ]),
      );
}

/// A callout. `accent` is the info variant (accent tint, ink text);
/// warn / danger / success use their soft fill and strong text; neutral is the sunk notice.
class Notice extends StatelessWidget {
  const Notice({super.key, required this.text, this.icon = Icons.info_outline, this.tone = 'accent', this.action});
  final String text;
  final IconData icon;
  final String tone;
  final Widget? action;
  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final (bg, iconColor, textColor) = switch (tone) {
      'warn' => (c.warnSoft, c.warn, c.warn),
      'danger' => (c.critSoft, c.crit, c.crit),
      'success' => (c.goodSoft, c.good, c.good),
      'neutral' => (c.sunk, c.tx2, c.tx),
      _ => (c.acSoft, c.ac, c.tx),
    };
    return Container(
      padding: EdgeInsets.fromLTRB(14, 12, action == null ? 14 : 6, 12),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(Ds.rLg)),
      child: Row(children: [
        Icon(icon, color: iconColor, size: 20),
        const SizedBox(width: 12),
        Expanded(child: Text(text, style: TextStyle(color: textColor, fontSize: 13.5, height: 1.4, fontWeight: FontWeight.w600))),
        ?action,
      ]),
    );
  }
}

/// Nothing here yet: an icon, a title, one sentence and one thing to do. [art] replaces the icon
/// (the logo's stone, say).
class EmptyState extends StatelessWidget {
  const EmptyState({super.key, this.icon, this.mark, this.art, required this.title, required this.text, this.action});
  final IconData? icon;
  final TIconData? mark;
  final Widget? art;
  final String title, text;
  final Widget? action;
  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 32),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          if (art != null)
            art!
          else if (mark != null)
            IconDisc(mark!, size: 56)
          else if (icon != null)
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(color: c.soft, shape: BoxShape.circle),
              child: Icon(icon, color: c.link, size: 24),
            ),
          const SizedBox(height: 14),
          Text(title, style: context.head(20), textAlign: TextAlign.center),
          const SizedBox(height: 6),
          Text(text, style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.sub), textAlign: TextAlign.center),
          if (action != null) ...[const SizedBox(height: 16), action!],
        ]),
      ),
    );
  }
}

/// Icon + label + value row used on detail sheets.
class InfoRow extends StatelessWidget {
  const InfoRow({super.key, required this.icon, required this.label, required this.value, this.valueColor});
  final IconData icon;
  final String label, value;
  final Color? valueColor;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 18, color: context.ds.tx3),
          const SizedBox(width: 10),
          SizedBox(width: 72, child: Text(label, style: TextStyle(color: context.ds.tx3, fontSize: 13, height: 20 / 13))),
          Expanded(child: Text(value, style: TextStyle(fontSize: 14, height: 20 / 14, color: valueColor, fontWeight: FontWeight.w500))),
        ]),
      );
}

/// A quiet button with red words, for Material buttons on older screens ([TButton.danger] otherwise).
ButtonStyle dsDangerOutline(BuildContext context) => OutlinedButton.styleFrom(foregroundColor: context.ds.bad);

/// The final "Remove" / "Sign out" in a confirm dialog.
ButtonStyle dsDangerFilled(BuildContext context) => FilledButton.styleFrom(
      backgroundColor: context.ds.bad,
      foregroundColor: context.ds.onBad,
    );

/// A map control floating over tiles.
class MapControl extends StatelessWidget {
  const MapControl({super.key, required this.icon, required this.tooltip, required this.onPressed, this.size = 48});
  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return Material(
      color: c.sf,
      elevation: 2,
      shadowColor: Colors.black.withValues(alpha: 0.4),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Ds.rLg), side: BorderSide(color: c.ln)),
      clipBehavior: Clip.antiAlias,
      child: IconButton(
        tooltip: tooltip,
        onPressed: onPressed,
        icon: Icon(icon, size: 22),
        color: c.tx,
        disabledColor: c.ln2,
        constraints: BoxConstraints.tightFor(width: size, height: size),
        style: IconButton.styleFrom(shape: const RoundedRectangleBorder()),
      ),
    );
  }
}

/// Ordinary map tiles in the look's colours: teal sea and cream land in Pop, paler in Clean, dark in
/// Night. Forests and main roads step back so the trip's own lines stand out.
class LookTiles extends StatelessWidget {
  const LookTiles({super.key, required this.child});
  final Widget child;

  // Fitted to openstreetmap.org's colours: sea, land, forest, main roads and writing.
  static const _pop = ColorFilter.matrix([
    .964, .333, -.439, 0, 39.7, //
    .201, .487, -.071, 0, 101.7,
    -.215, .293, .535, 0, 87.4,
    0, 0, 0, 1, 0,
  ]);
  static const _clean = ColorFilter.matrix([
    .675, .223, -.118, 0, 67.9, //
    .217, .431, -.012, 0, 102.8,
    -.096, .329, .394, 0, 99.3,
    0, 0, 0, 1, 0,
  ]);
  // Turns light and dark around, takes most of the colour out and tints it blue-green.
  static const _night = ColorFilter.matrix([
    -.17, -.50, -.06, 0, 205, //
    -.16, -.55, -.07, 0, 226,
    -.15, -.53, -.09, 0, 230,
    0, 0, 0, 1, 0,
  ]);

  @override
  Widget build(BuildContext context) => ColorFiltered(
        colorFilter: context.isDark ? _night : (context.ds.bg == DsColors.clean.bg ? _clean : _pop),
        child: child,
      );
}

/// Opens Google Maps (or any maps app) with directions to a point. Works offline when the area
/// is downloaded in Google Maps too.
Future<void> openDirections(BuildContext context, LatLng to, {String? label}) async {
  final uri = Uri.parse('https://www.google.com/maps/dir/?api=1&destination=${to.latitude},${to.longitude}');
  if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
    final geo = Uri.parse('geo:${to.latitude},${to.longitude}?q=${to.latitude},${to.longitude}(${Uri.encodeComponent(label ?? 'Destination')})');
    if (!await launchUrl(geo) && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('No maps app found')));
    }
  }
}

Future<void> callNumber(BuildContext context, String number) async {
  final ok = await launchUrl(Uri.parse('tel:${number.replaceAll(RegExp(r'[^0-9+]'), '')}'));
  if (!ok && context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Call $number from your phone app')));
  }
}

/// A short note at the bottom ([showToast] without the undo).
void toast(BuildContext context, String message) => showToast(context, message);

/// "Fri 16 Oct" (the suite's day format, §4.3).
String shortDate(String ymd) {
  final d = DateTime.tryParse(ymd);
  if (d == null) return ymd;
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return '${days[d.weekday - 1]} ${d.day} ${months[d.month - 1]}';
}

String dateRange(String start, String end) {
  final s = DateTime.tryParse(start), e = DateTime.tryParse(end);
  if (s == null || e == null) return '$start – $end';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (s.month == e.month && s.year == e.year) return '${s.day}–${e.day} ${months[s.month - 1]} ${s.year}';
  return '${s.day} ${months[s.month - 1]} – ${e.day} ${months[e.month - 1]} ${e.year}';
}

/// The time now. Tests put a trip's own day here.
DateTime Function() clockNow = DateTime.now;

String todayYmd() {
  final n = clockNow();
  return '${n.year.toString().padLeft(4, '0')}-${n.month.toString().padLeft(2, '0')}-${n.day.toString().padLeft(2, '0')}';
}

String ago(DateTime t) {
  final d = DateTime.now().difference(t);
  if (d.inMinutes < 1) return 'just now';
  if (d.inMinutes < 60) return '${d.inMinutes} min ago';
  if (d.inHours < 24) return '${d.inHours} h ago';
  return '${d.inDays} d ago';
}

/// Opens a page of the Trippin website in the browser. [path] starts with "/".
Future<bool> openWebsite([String path = '']) async {
  final base = AppConfig.webUrl.replaceFirst(RegExp(r'/+$'), '');
  try {
    return await launchUrl(Uri.parse('$base$path'), mode: LaunchMode.externalApplication);
  } catch (_) {
    return false;
  }
}
