import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Trippin's design tokens (docs/redesign-2026-12/prototype/src/style.css, Dec 2026 redesign).
///
/// Three looks share one set of tokens: Pop (the default), Night and Clean. Widgets read them with
/// `context.ds`, so every look is one code path. Each field says which CSS variable it is.
///
/// The names in the second block (`sf`, `sunk`, `tx2`, `ac`…) are the suite's older names. They
/// point at the same tokens, so screens written before the redesign take the new look too.
@immutable
class DsColors extends ThemeExtension<DsColors> {
  const DsColors({
    required this.bg,
    required this.card,
    required this.soft,
    required this.line,
    required this.line2,
    required this.ink,
    required this.sub,
    required this.fill,
    required this.onFill,
    required this.link,
    required this.tag,
    required this.onTag,
    required this.sun,
    required this.sunInk,
    required this.sunSoft,
    required this.good,
    required this.goodSoft,
    required this.warn,
    required this.warnSoft,
    required this.warnFill,
    required this.bad,
    required this.badSoft,
    required this.sea,
    required this.land,
    required this.road,
    required this.highway,
    required this.mapInk,
    required this.days,
    required this.onDay,
    required this.hero,
    required this.onHero,
    required this.undo,
    required this.scrim,
    required this.shade,
    required this.display,
    required this.rad,
  });

  /// Page background (`--bg`), cards (`--card`), the quiet fill (`--soft`), hairlines (`--line`).
  final Color bg, card, soft, line;

  /// A stronger line for things that need an edge of their own: empty checkboxes, dashes.
  final Color line2;

  /// Text (`--ink`) and quieter text (`--sub`).
  final Color ink, sub;

  /// The brand fill (`--p`) for main buttons and switches, and what's written on it (`--pt`).
  final Color fill, onFill;

  /// The brand colour as text and icons (`--pk`): links, the open tab, icon circles.
  final Color link;

  /// The highlight (`--a`, `--at`): the yellow tag.
  final Color tag, onTag;

  /// Sunset (`--sun`), as text (`--sunk`) and as a soft fill (`--suns`).
  final Color sun, sunInk, sunSoft;

  final Color good, goodSoft, warn, warnSoft, bad, badSoft;

  /// Amber for stars, dots and bars (not in the CSS; [warn] is the readable text colour).
  final Color warnFill;

  /// The drawn map: `--sea`, `--land`, `--road`, `--nh`, `--mapink`.
  final Color sea, land, road, highway, mapInk;

  /// One colour per day of a trip (`--d1` to `--d6`, then two more for long trips). Use [day].
  final List<Color> days;

  /// Numbers and text on a day's colour (`--dt`).
  final Color onDay;

  /// The ticket card on Home (`--hero`, `--ht`).
  final Color hero, onHero;

  /// "Undo" on the toast (`--un`), which is ink-coloured.
  final Color undo;

  /// What goes over the page behind a sheet or dialog.
  final Color scrim;

  /// The lift under the ticket, toasts and dragged cards (`--shade`).
  final List<BoxShadow> shade;

  /// The heading face (`--fd`). Body text is [Ds.sans] in every look.
  final String display;

  /// Card corner radius (`--rad`).
  final double rad;

  bool get isDark => bg.computeLuminance() < 0.2;

  /// Day [n]'s colour, counting from 1. Repeats after the last one.
  Color day(int n) => days[(n - 1) % days.length];

  /// Text on a filled [bad] button.
  Color get onBad => isDark ? badSoft : Colors.white;

  // ---- the suite's older names ----
  Color get canvas => bg;
  Color get sf => card;
  Color get sf2 => bg;
  Color get sunk => soft;
  Color get ln => line;
  Color get ln2 => line2;
  Color get tx => ink;
  Color get tx2 => sub;
  Color get tx3 => sub;
  Color get ac => link;
  Color get acTx => isDark ? onFill : Colors.white;
  Color get acSoft => soft;
  Color get acLine => fill;
  Color get crit => bad;
  Color get critFill => bad;
  Color get critSoft => badSoft;
  Color get moneyOut => ink;
  Color get moneyIn => good;
  Color get moneyNeutral => sub;

  static const _daysOnLight = [
    Color(0xFF0B7285), Color(0xFFC2410C), Color(0xFF4338CA), Color(0xFFA21CAF),
    Color(0xFF4D7C0F), Color(0xFFBE123C), Color(0xFF0369A1), Color(0xFF92400E), //
  ];

  /// Pop, the default: lagoon green, milestone yellow and sunset on mint.
  static const pop = DsColors(
    bg: Color(0xFFF1FAF6),
    card: Color(0xFFFFFFFF),
    soft: Color(0xFFDFF3EC),
    line: Color(0xFFC6E4DA),
    line2: Color(0xFF8FB5AB),
    ink: Color(0xFF08302C),
    sub: Color(0xFF41615C),
    fill: Color(0xFF12B5A0),
    onFill: Color(0xFF04211E),
    link: Color(0xFF00705F),
    tag: Color(0xFFFFD43B),
    onTag: Color(0xFF2A2100),
    sun: Color(0xFFFF6B4A),
    sunInk: Color(0xFFB5361A),
    sunSoft: Color(0xFFFFE9DC),
    good: Color(0xFF0B7A4B),
    goodSoft: Color(0xFFD8F3E3),
    warn: Color(0xFF8A5200),
    warnSoft: Color(0xFFFFEDBF),
    warnFill: Color(0xFFE39A2E),
    bad: Color(0xFFB3261E),
    badSoft: Color(0xFFFDE2DF),
    sea: Color(0xFFA9E1E6),
    land: Color(0xFFFFF8E6),
    road: Color(0xFFFFFFFF),
    highway: Color(0xFFFFD45C),
    mapInk: Color(0xFF1C5560),
    days: _daysOnLight,
    onDay: Color(0xFFFFFFFF),
    hero: Color(0xFF12B5A0),
    onHero: Color(0xFF04211E),
    undo: Color(0xFFFFD43B),
    scrim: Color(0x80041816), // rgba(4,24,22,.5)
    shade: [BoxShadow(color: Color(0x2408302C), offset: Offset(0, 10), blurRadius: 26)],
    display: 'Baloo 2',
    rad: 22,
  );

  /// Night: easy on the eyes on a night bus.
  static const night = DsColors(
    bg: Color(0xFF0C1519),
    card: Color(0xFF142127),
    soft: Color(0xFF1E2E35),
    line: Color(0xFF2B3F48),
    line2: Color(0xFF55707A),
    ink: Color(0xFFEAF5F3),
    sub: Color(0xFF9DB4B4),
    fill: Color(0xFF5FE0CC),
    onFill: Color(0xFF06231F),
    link: Color(0xFF5FE0CC),
    tag: Color(0xFFFFD06B),
    onTag: Color(0xFF2A2100),
    sun: Color(0xFFFFA07A),
    sunInk: Color(0xFFFFB08A),
    sunSoft: Color(0xFF3A251E),
    good: Color(0xFF6BE0A4),
    goodSoft: Color(0xFF15352A),
    warn: Color(0xFFFFCF6B),
    warnSoft: Color(0xFF372C12),
    warnFill: Color(0xFFFFCF6B),
    bad: Color(0xFFFF9489),
    badSoft: Color(0xFF3D1D1B),
    sea: Color(0xFF0A2733),
    land: Color(0xFF263D42),
    road: Color(0xFF3C565D),
    highway: Color(0xFF8A7433),
    mapInk: Color(0xFF9CC6CF),
    days: [
      Color(0xFF5CCFE6), Color(0xFFFFA36B), Color(0xFFABA6FF), Color(0xFFF08CF5),
      Color(0xFFA8D65C), Color(0xFFFF8FA3), Color(0xFF7DB9FF), Color(0xFFE5B27A), //
    ],
    onDay: Color(0xFF0C1519),
    hero: Color(0xFF17333A),
    onHero: Color(0xFFEAF5F3),
    undo: Color(0xFF00594D),
    scrim: Color(0x99000000),
    shade: [BoxShadow(color: Color(0x73000000), offset: Offset(0, 10), blurRadius: 26)],
    display: 'Sora',
    rad: 18,
  );

  /// Clean: quiet and white.
  static const clean = DsColors(
    bg: Color(0xFFFFFFFF),
    card: Color(0xFFFFFFFF),
    soft: Color(0xFFF1F5F4),
    line: Color(0xFFDFE7E5),
    line2: Color(0xFF9BABA7),
    ink: Color(0xFF0F1C1A),
    sub: Color(0xFF55625F),
    fill: Color(0xFF00796B),
    onFill: Color(0xFFFFFFFF),
    link: Color(0xFF00796B),
    tag: Color(0xFFD3F1EA),
    onTag: Color(0xFF00493F),
    sun: Color(0xFFE8590C),
    sunInk: Color(0xFFB5440A),
    sunSoft: Color(0xFFFFF0E6),
    good: Color(0xFF0B7A4B),
    goodSoft: Color(0xFFE1F5EA),
    warn: Color(0xFF8A5200),
    warnSoft: Color(0xFFFFF3D6),
    warnFill: Color(0xFFE39A2E),
    bad: Color(0xFFB3261E),
    badSoft: Color(0xFFFCE8E6),
    sea: Color(0xFFD8EDF3),
    land: Color(0xFFF8F7F2),
    road: Color(0xFFFFFFFF),
    highway: Color(0xFFFFE08A),
    mapInk: Color(0xFF3B6470),
    days: _daysOnLight,
    onDay: Color(0xFFFFFFFF),
    hero: Color(0xFF00796B),
    onHero: Color(0xFFFFFFFF),
    undo: Color(0xFF8FE8D6),
    scrim: Color(0x80041816),
    shade: [BoxShadow(color: Color(0x1F0F1C1A), offset: Offset(0, 8), blurRadius: 24)],
    display: 'Plus Jakarta Sans',
    rad: 16,
  );

  /// The looks are fixed sets; there's nothing to change one at a time.
  @override
  DsColors copyWith() => this;

  @override
  DsColors lerp(ThemeExtension<DsColors>? other, double t) {
    if (other is! DsColors) return this;
    Color l(Color a, Color b) => Color.lerp(a, b, t)!;
    return DsColors(
      bg: l(bg, other.bg),
      card: l(card, other.card),
      soft: l(soft, other.soft),
      line: l(line, other.line),
      line2: l(line2, other.line2),
      ink: l(ink, other.ink),
      sub: l(sub, other.sub),
      fill: l(fill, other.fill),
      onFill: l(onFill, other.onFill),
      link: l(link, other.link),
      tag: l(tag, other.tag),
      onTag: l(onTag, other.onTag),
      sun: l(sun, other.sun),
      sunInk: l(sunInk, other.sunInk),
      sunSoft: l(sunSoft, other.sunSoft),
      good: l(good, other.good),
      goodSoft: l(goodSoft, other.goodSoft),
      warn: l(warn, other.warn),
      warnSoft: l(warnSoft, other.warnSoft),
      warnFill: l(warnFill, other.warnFill),
      bad: l(bad, other.bad),
      badSoft: l(badSoft, other.badSoft),
      sea: l(sea, other.sea),
      land: l(land, other.land),
      road: l(road, other.road),
      highway: l(highway, other.highway),
      mapInk: l(mapInk, other.mapInk),
      days: [for (var i = 0; i < days.length; i++) l(days[i], other.days[i])],
      onDay: l(onDay, other.onDay),
      hero: l(hero, other.hero),
      onHero: l(onHero, other.onHero),
      undo: l(undo, other.undo),
      scrim: l(scrim, other.scrim),
      shade: BoxShadow.lerpList(shade, other.shade, t)!,
      display: t < 0.5 ? display : other.display,
      rad: rad + (other.rad - rad) * t,
    );
  }
}

/// The three looks, in the order Me offers them.
enum TrippinLook {
  pop('Pop', DsColors.pop),
  night('Night', DsColors.night),
  clean('Clean', DsColors.clean);

  const TrippinLook(this.label, this.colors);
  final String label;
  final DsColors colors;

  ThemeData get theme => dsTheme(colors);

  static TrippinLook byName(String? name) => values.where((l) => l.name == name).firstOrNull ?? pop;
}

/// Spacing, radii, durations.
abstract final class Ds {
  static const s2 = 2.0, s4 = 4.0, s6 = 6.0, s8 = 8.0, s10 = 10.0, s12 = 12.0, s14 = 14.0, s16 = 16.0, s20 = 20.0, s24 = 24.0, s32 = 32.0;

  /// Small tiles 9, small buttons 13, inputs and notes 14, buttons 15, stop cards 18, dialogs 26,
  /// sheets 28. Cards use the look's own `context.ds.rad`.
  static const rXs = 5.0, rSm = 9.0, rMd = 13.0, rLg = 14.0, rButton = 15.0, rXl = 18.0, r2xl = 18.0, r3xl = 26.0, rSheet = 28.0;
  static const pagePadPhone = 16.0, pagePadTablet = 24.0, pagePadDesktop = 32.0;

  /// The smallest thing a finger should have to hit.
  static const touch = 44.0;
  static const durFast = Duration(milliseconds: 120), dur = Duration(milliseconds: 200), durSlow = Duration(milliseconds: 340);
  static const ease = Cubic(.2, .9, .3, 1);
  static const tabular = [FontFeature.tabularFigures(), FontFeature.liningFigures()];
  static const sans = 'Plus Jakarta Sans';
}

/// Colours that don't change with the look.
abstract final class TrippinColors {
  /// The saved road route on the navigate screen (the copy calls it "the blue line"). Night darkens
  /// the map's tiles, so its line is lighter.
  static const route = Color(0xFF2C4FCB), routeNight = Color(0xFF8FA6FF);

  /// The milestone: its yellow cap, white body and dark writing. Over photos it's always these.
  static const cap = Color(0xFFFFD43B), stone = Color(0xFFFFFFFF), stoneInk = Color(0xFF08302C), stoneLetter = Color(0xFF00705F);

  /// The app icon's background, and the tint of notifications.
  static const lagoon = Color(0xFF12B5A0);
}

/// Sibling apps keep their own accent (§10), so their marks on Trippin's screens look like them.
abstract final class SuiteAccents {
  static (Color soft, Color strong) of(String app, {required bool dark}) => switch (app) {
        'spendlog' => dark ? (const Color(0xFF1D2544), const Color(0xFF93A8FF)) : (const Color(0xFFE6EBFB), const Color(0xFF2C4FCB)),
        'inframe' => dark ? (const Color(0xFF251D3D), const Color(0xFFBBA4FF)) : (const Color(0xFFEEE8FB), const Color(0xFF6A3FC4)),
        _ => dark ? (const Color(0xFF1E2E35), const Color(0xFF5FE0CC)) : (const Color(0xFFDFF3EC), const Color(0xFF00705F)),
      };
}

extension DsContext on BuildContext {
  /// The current look's tokens: `context.ds.ink`, `context.ds.day(2)`…
  DsColors get ds => Theme.of(this).extension<DsColors>() ?? DsColors.pop;

  bool get isDark => ds.isDark;

  /// A heading in the look's own face (`.h`): `context.head(20)`.
  TextStyle head(double size, {Color? color}) => dsHeading(ds, size, color: color);

  /// Quiet text under a title (`.sub`).
  TextStyle get sub => TextStyle(fontFamily: Ds.sans, fontSize: 12.5, height: 1.4, color: ds.sub, fontFeatures: Ds.tabular);

  /// A row's title: 14, bold.
  TextStyle get strong => TextStyle(fontFamily: Ds.sans, fontSize: 14, height: 1.4, fontWeight: FontWeight.w700, color: ds.ink, fontFeatures: Ds.tabular);
}

TextStyle dsHeading(DsColors c, double size, {Color? color}) => TextStyle(
      fontFamily: c.display,
      fontFamilyFallback: const [Ds.sans],
      fontSize: size,
      height: 1.1,
      leadingDistribution: TextLeadingDistribution.even,
      fontWeight: FontWeight.w800,
      letterSpacing: -0.01 * size,
      color: color ?? c.ink,
      fontFeatures: Ds.tabular,
    );

TextTheme dsTextTheme(DsColors c) {
  TextStyle h(double size) => dsHeading(c, size);
  TextStyle s(double size, double lh, FontWeight w, {Color? color}) => TextStyle(fontFamily: Ds.sans, fontSize: size, height: lh, fontWeight: w, color: color ?? c.ink);
  return TextTheme(
    displayLarge: h(40),
    displayMedium: h(36),
    displaySmall: h(32),
    headlineLarge: h(30),
    headlineMedium: h(27),
    headlineSmall: h(22), // sheet and page titles
    titleLarge: h(19),
    titleMedium: h(18), // section headings
    titleSmall: s(14.5, 1.35, FontWeight.w700), // card and row titles
    bodyLarge: s(14.5, 1.45, FontWeight.w400),
    bodyMedium: s(14, 1.4, FontWeight.w400),
    bodySmall: s(12.5, 1.4, FontWeight.w400, color: c.sub),
    labelLarge: s(14.5, 1.3, FontWeight.w700), // buttons
    labelMedium: s(12.5, 1.3, FontWeight.w700, color: c.sub), // field labels
    labelSmall: s(11.5, 1.3, FontWeight.w700, color: c.sub),
  );
}

ThemeData dsTheme(DsColors c) {
  final b = c.isDark ? Brightness.dark : Brightness.light;
  final scheme = ColorScheme(
    brightness: b,
    primary: c.fill, onPrimary: c.onFill, primaryContainer: c.soft, onPrimaryContainer: c.link,
    secondary: c.ink, onSecondary: c.bg, secondaryContainer: c.soft, onSecondaryContainer: c.ink,
    tertiary: c.good, onTertiary: c.card, tertiaryContainer: c.goodSoft, onTertiaryContainer: c.good,
    error: c.bad, onError: c.onBad, errorContainer: c.badSoft, onErrorContainer: c.bad,
    surface: c.card, onSurface: c.ink, onSurfaceVariant: c.sub,
    surfaceContainerLowest: c.card, surfaceContainerLow: c.card, surfaceContainer: c.card,
    surfaceContainerHigh: c.card, surfaceContainerHighest: c.soft,
    outline: c.line2, outlineVariant: c.line,
    inverseSurface: c.ink, onInverseSurface: c.bg, inversePrimary: c.undo,
    shadow: const Color(0xFF08302C), scrim: c.scrim, surfaceTint: Colors.transparent,
  );
  final text = dsTextTheme(c);
  final rButton = RoundedRectangleBorder(borderRadius: BorderRadius.circular(Ds.rButton));
  OutlineInputBorder ob(Color col, double w) => OutlineInputBorder(borderRadius: BorderRadius.circular(Ds.rLg), borderSide: BorderSide(color: col, width: w));

  return ThemeData(
    useMaterial3: true,
    brightness: b,
    colorScheme: scheme,
    scaffoldBackgroundColor: c.bg,
    canvasColor: c.card,
    fontFamily: Ds.sans,
    textTheme: text,
    extensions: [c],
    focusColor: c.fill.withValues(alpha: 0.18),
    dividerTheme: DividerThemeData(color: c.line, thickness: 1, space: 1),
    textSelectionTheme: TextSelectionThemeData(cursorColor: c.link, selectionColor: c.fill.withValues(alpha: 0.35), selectionHandleColor: c.link),
    appBarTheme: AppBarTheme(
      backgroundColor: c.bg, foregroundColor: c.ink, elevation: 0, scrolledUnderElevation: 0, surfaceTintColor: Colors.transparent,
      centerTitle: false, titleTextStyle: text.titleLarge,
      iconTheme: IconThemeData(color: c.ink, size: 24), actionsIconTheme: IconThemeData(color: c.ink, size: 24),
      systemOverlayStyle: overlayStyle(c),
    ),
    cardTheme: CardThemeData(
      color: c.card, elevation: 0, margin: EdgeInsets.zero, surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(c.rad), side: BorderSide(color: c.line)),
    ),
    // Colours come from the scheme (primary / onPrimary), so FilledButton.tonal keeps its own
    // quiet `secondaryContainer` fill instead of turning into a second main button.
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(
      minimumSize: const Size(64, 48), padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
      disabledBackgroundColor: c.soft, disabledForegroundColor: c.sub,
      shape: rButton, textStyle: text.labelLarge, elevation: 0,
    )),
    // The second button of a pair (`.btn2`): a soft fill, no outline.
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(
      backgroundColor: c.soft, foregroundColor: c.ink, disabledForegroundColor: c.sub, side: BorderSide.none, minimumSize: const Size(64, 48),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), shape: rButton, textStyle: text.labelLarge,
    )),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(
      foregroundColor: c.link, disabledForegroundColor: c.sub, minimumSize: const Size(48, 48), padding: const EdgeInsets.symmetric(horizontal: 12),
      shape: rButton, textStyle: text.labelLarge,
    )),
    iconButtonTheme: IconButtonThemeData(style: IconButton.styleFrom(foregroundColor: c.ink, disabledForegroundColor: c.line2, minimumSize: const Size(44, 44))),
    iconTheme: IconThemeData(color: c.ink, size: 22),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: c.card, isDense: false,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      hintStyle: text.bodyMedium!.copyWith(color: c.sub),
      labelStyle: text.labelMedium, floatingLabelBehavior: FloatingLabelBehavior.never,
      helperStyle: text.bodySmall,
      errorStyle: text.bodySmall!.copyWith(color: c.bad),
      border: ob(c.line, 1), enabledBorder: ob(c.line, 1), focusedBorder: ob(c.fill, 2),
      errorBorder: ob(c.bad, 1.5), focusedErrorBorder: ob(c.bad, 2), disabledBorder: ob(c.line, 1),
      suffixIconColor: c.ink, prefixIconColor: c.sub,
    ),
    chipTheme: ChipThemeData(
      backgroundColor: c.soft, selectedColor: c.ink, disabledColor: c.soft,
      labelStyle: text.bodySmall!.copyWith(fontSize: 13, fontWeight: FontWeight.w600, color: c.ink),
      secondaryLabelStyle: text.bodySmall!.copyWith(fontSize: 13, fontWeight: FontWeight.w600, color: c.bg),
      side: BorderSide.none, shape: const StadiumBorder(), showCheckmark: false,
      padding: const EdgeInsets.symmetric(horizontal: 6), labelPadding: const EdgeInsets.symmetric(horizontal: 8),
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(style: SegmentedButton.styleFrom(
      backgroundColor: c.soft, selectedBackgroundColor: c.card, foregroundColor: c.sub, selectedForegroundColor: c.ink,
      side: BorderSide.none, shape: rButton,
    )),
    switchTheme: SwitchThemeData(
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? c.fill : c.line),
      thumbColor: WidgetStatePropertyAll(c.card),
      trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
    ),
    checkboxTheme: CheckboxThemeData(
      fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? c.fill : c.card),
      checkColor: WidgetStatePropertyAll(c.onFill), side: BorderSide(color: c.line2, width: 1.5),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(7)),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: c.card, elevation: 0, shadowColor: Colors.transparent, barrierColor: c.scrim,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Ds.r3xl)), titleTextStyle: text.headlineSmall,
      contentTextStyle: text.bodyLarge!.copyWith(color: c.sub),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: c.bg, modalBackgroundColor: c.bg, modalBarrierColor: c.scrim, elevation: 0, modalElevation: 0,
      showDragHandle: true, dragHandleColor: c.line, dragHandleSize: const Size(40, 5),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(Ds.rSheet))),
    ),
    popupMenuTheme: PopupMenuThemeData(
      color: c.card, elevation: 8, shadowColor: Colors.black.withValues(alpha: 0.3), surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Ds.rXl), side: BorderSide(color: c.line)), textStyle: text.bodyMedium,
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: c.ink, contentTextStyle: text.bodyMedium!.copyWith(fontSize: 13.5, fontWeight: FontWeight.w600, color: c.bg),
      actionTextColor: c.undo, behavior: SnackBarBehavior.floating, elevation: 6, insetPadding: const EdgeInsets.fromLTRB(12, 0, 12, 14),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    listTileTheme: ListTileThemeData(
      minVerticalPadding: 10, minTileHeight: 60, iconColor: c.link,
      titleTextStyle: text.titleSmall!.copyWith(fontSize: 14), subtitleTextStyle: text.bodySmall,
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: c.fill, linearTrackColor: c.soft, circularTrackColor: c.soft, linearMinHeight: 8, borderRadius: BorderRadius.circular(9),
    ),
    tooltipTheme: TooltipThemeData(
      decoration: BoxDecoration(color: c.ink, borderRadius: BorderRadius.circular(Ds.rSm)),
      textStyle: text.bodySmall!.copyWith(color: c.bg),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: c.fill, foregroundColor: c.onFill, elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Ds.r2xl)),
    ),
  );
}

/// Status bar and navigation bar icons that read on the look's background.
SystemUiOverlayStyle overlayStyle(DsColors c) => (c.isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
      statusBarColor: Colors.transparent,
      systemNavigationBarColor: c.card,
      systemNavigationBarIconBrightness: c.isDark ? Brightness.light : Brightness.dark,
    );

/// Pop for light and Night for dark: for the places that only know a brightness.
ThemeData buildTheme(Brightness brightness) => (brightness == Brightness.dark ? TrippinLook.night : TrippinLook.pop).theme;
