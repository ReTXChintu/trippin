import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../../core/api_client.dart';
import '../../../core/theme.dart';
import '../../../data/models.dart';
import '../../../data/plan.dart' as plan;
import '../../../shared/widgets.dart';
import '../../ask/private.dart';
import '../kit/place_kit.dart';

/// What the trip's tabs share: the page itself, form fields for their sheets, dates, and how a
/// failed change is said.

/// A tab's one scroll view: 16 at the sides, 14 between the parts.
class TabScroll extends StatelessWidget {
  const TabScroll({super.key, required this.children, this.top = 8, this.gap = 14, this.name});
  final List<Widget> children;
  final double top, gap;

  /// Keeps the scroll position when you come back to the tab.
  final String? name;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        key: name == null ? null : PageStorageKey(name!),
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: EdgeInsets.only(top: top, bottom: 88),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final (i, w) in children.indexed) ...[
            if (i > 0) SizedBox(height: gap),
            w is SideScroll ? w : Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: w),
          ],
        ]),
      );
}

/// Chips in one line that scroll sideways, edge to edge.
class SideScroll extends StatelessWidget {
  const SideScroll({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Row(children: [for (final (i, w) in children.indexed) ...[if (i > 0) const SizedBox(width: 8), w]]),
      );
}

/// What to tell the person when something didn't work.
String sayError(Object e) => e is ApiException ? e.message : 'That didn’t work. Try again.';

/// A context that outlives sheets and tabs, for notes with an Undo.
BuildContext lastingContext(BuildContext context) => Navigator.of(context, rootNavigator: true).context;

/// Runs a change; says what went wrong at the bottom of the screen. True when it worked.
Future<bool> tryChange(BuildContext context, Future<void> Function() work) async {
  final home = lastingContext(context);
  try {
    await work();
    return true;
  } catch (e) {
    if (home.mounted) showToast(home, sayError(e));
    return false;
  }
}

/// Asks before something that can't be taken back.
Future<bool> confirmSheet(BuildContext context, {required String title, required String text, required String yes, String no = 'Keep it'}) async =>
    await showTSheet<bool>(
      context,
      builder: (context) => TSheet(
        title: title,
        footer: Row(children: [
          Expanded(child: TButton.tonal(no, wide: true, onTap: () => Navigator.pop(context, false))),
          const SizedBox(width: 10),
          Expanded(child: _BadButton(yes, onTap: () => Navigator.pop(context, true))),
        ]),
        children: [Text(text, style: Theme.of(context).textTheme.bodyMedium)],
      ),
    ) ??
    false;

/// The last "Delete" in a confirm: red all over.
class _BadButton extends StatelessWidget {
  const _BadButton(this.text, {required this.onTap});
  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        radius: Ds.rButton,
        child: Container(
          constraints: const BoxConstraints(minHeight: 48),
          alignment: Alignment.center,
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(color: context.ds.bad, borderRadius: BorderRadius.circular(Ds.rButton)),
          child: Text(text, textAlign: TextAlign.center, style: TextStyle(fontFamily: Ds.sans, fontSize: 14.5, height: 1.25, fontWeight: FontWeight.w700, color: context.ds.onBad)),
        ),
      );
}

/// Something went wrong inside a sheet, where the note at the bottom of the screen can't be seen.
class SheetError extends StatelessWidget {
  const SheetError(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(color: context.ds.badSoft, borderRadius: BorderRadius.circular(Ds.rLg)),
          child: Text(text, style: TextStyle(fontFamily: Ds.sans, fontSize: 13, height: 1.4, fontWeight: FontWeight.w600, color: context.ds.bad)),
        ),
      );
}

// ---- form fields ----

/// Bold words over a field (`label` in the prototype's forms).
class FieldLabel extends StatelessWidget {
  const FieldLabel(this.text, {super.key, required this.child, this.hint});
  final String text;
  final Widget child;

  /// A quiet line under the field.
  final String? hint;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        ExcludeSemantics(child: Text(text, style: context.strong.copyWith(fontSize: 13))),
        const SizedBox(height: 6),
        child,
        if (hint != null) Padding(padding: const EdgeInsets.only(top: 5), child: Text(hint!, style: context.sub)),
      ]);
}

class TextBox extends StatelessWidget {
  const TextBox(this.label, {super.key, required this.controller, this.placeholder, this.hint, this.keyboard, this.lines = 1, this.capitals = TextCapitalization.sentences, this.max, this.onChanged, this.autofocus = false, this.onSubmitted, this.trailing});
  final String label;
  final TextEditingController controller;
  final String? placeholder, hint;
  final TextInputType? keyboard;
  final int lines;
  final TextCapitalization capitals;
  final int? max;
  final ValueChanged<String>? onChanged, onSubmitted;
  final bool autofocus;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => FieldLabel(
        label,
        hint: hint,
        child: Semantics(
          label: label,
          child: TextField(
            controller: controller,
            autofocus: autofocus,
            keyboardType: keyboard ?? (lines > 1 ? TextInputType.multiline : null),
            textCapitalization: keyboard == null ? capitals : TextCapitalization.none,
            minLines: lines,
            maxLines: lines > 1 ? lines + 3 : 1,
            maxLength: max,
            onChanged: onChanged,
            onSubmitted: onSubmitted,
            decoration: InputDecoration(hintText: placeholder, counterText: '', suffixIcon: trailing),
          ),
        ),
      );
}

/// A box you tap to choose what's in it, drawn like the text fields.
class PickBox extends StatelessWidget {
  const PickBox(this.label, {super.key, required this.value, required this.onTap, this.empty = 'Choose', this.onClear});
  final String label;
  final String? value;
  final String empty;
  final VoidCallback? onTap, onClear;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return FieldLabel(
      label,
      child: Container(
        decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(Ds.rLg), border: Border.all(color: c.line)),
        child: Row(children: [
          Expanded(
            child: Pressable(
              onTap: onTap,
              label: '$label, ${value ?? empty}',
              radius: Ds.rLg,
              child: Container(
                constraints: const BoxConstraints(minHeight: 48),
                alignment: Alignment.centerLeft,
                padding: EdgeInsets.fromLTRB(18, 8, value != null && onClear != null ? 0 : 14, 8),
                child: Text(value ?? empty, style: TextStyle(fontFamily: Ds.sans, fontSize: 14, height: 1.35, color: value == null ? c.sub : c.ink, fontFeatures: Ds.tabular)),
              ),
            ),
          ),
          if (value != null && onClear != null) TIconButton(TIcons.close, label: 'Clear ${label.toLowerCase()}', iconSize: 16, fg: c.sub, onTap: onClear),
        ]),
      ),
    );
  }
}

/// A day, as YYYY-MM-DD.
class DateBox extends StatelessWidget {
  const DateBox(this.label, {super.key, required this.value, required this.onChanged, this.from, this.to, this.around, this.onClear});
  final String label;
  final String? value;
  final ValueChanged<String> onChanged;

  /// The first and last day that can be chosen.
  final String? from, to;

  /// Where the calendar opens when nothing is chosen.
  final String? around;
  final VoidCallback? onClear;

  @override
  Widget build(BuildContext context) => PickBox(
        label,
        value: value == null ? null : shortDate(value!),
        empty: 'Pick a day',
        onClear: onClear,
        onTap: () async {
          final first = DateTime.tryParse(from ?? '') ?? DateTime(2000), last = DateTime.tryParse(to ?? '') ?? DateTime(2100);
          var at = DateTime.tryParse(value ?? around ?? '') ?? DateTime.now();
          if (at.isBefore(first)) at = first;
          if (at.isAfter(last)) at = last;
          final picked = await showDatePicker(context: context, initialDate: at, firstDate: first, lastDate: last);
          if (picked != null) onChanged(ymdOf(picked));
        },
      );
}

/// A time, as HH:mm.
class TimeBox extends StatelessWidget {
  const TimeBox(this.label, {super.key, required this.value, required this.onChanged, this.around = 540, this.onClear});
  final String label;
  final String? value;
  final ValueChanged<String> onChanged;

  /// Minutes from midnight where the clock opens.
  final int around;
  final VoidCallback? onClear;

  @override
  Widget build(BuildContext context) => PickBox(
        label,
        value: timeWords(value),
        empty: 'Any time',
        onClear: onClear,
        onTap: () async {
          final m = plan.minutesOf(value) ?? around;
          final picked = await showTimePicker(context: context, initialTime: TimeOfDay(hour: m ~/ 60, minute: m % 60));
          if (picked != null) onChanged(plan.hhmm(picked.hour * 60 + picked.minute));
        },
      );
}

/// Two fields side by side; one under the other when the letters are large.
class TwoFields extends StatelessWidget {
  const TwoFields(this.a, this.b, {super.key});
  final Widget a, b;

  @override
  Widget build(BuildContext context) => MediaQuery.textScalerOf(context).scale(10) > 12
      ? Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [a, const SizedBox(height: 14), b])
      : Row(crossAxisAlignment: CrossAxisAlignment.end, children: [Expanded(child: a), const SizedBox(width: 10), Expanded(child: b)]);
}

/// Words over a set of choices.
class ChipField<T> extends StatelessWidget {
  const ChipField(this.label, {super.key, required this.choices, required this.selected, required this.onTap, this.icons = const {}, this.hint});
  final String label;
  final Map<T, String> choices;
  final bool Function(T) selected;
  final ValueChanged<T> onTap;
  final Map<T, TIconData> icons;
  final String? hint;

  @override
  Widget build(BuildContext context) => Semantics(
        container: true,
        explicitChildNodes: true,
        label: label,
        child: FieldLabel(
          label,
          hint: hint,
          child: Wrap(spacing: 8, runSpacing: 8, children: [
            for (final e in choices.entries) TChip(e.value, icon: icons[e.key], selected: selected(e.key), onTap: () => onTap(e.key)),
          ]),
        ),
      );
}

/// A number with less and more (nights in a town).
class StepRow extends StatelessWidget {
  const StepRow({super.key, required this.title, this.subtitle, required this.value, required this.less, required this.more, required this.onLess, required this.onMore, this.trailing});
  final String title, value, less, more;
  final String? subtitle;
  final VoidCallback? onLess, onMore;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    return TCard(
      padding: const EdgeInsets.fromLTRB(14, 8, 10, 8),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: context.strong),
            if (subtitle != null) Text(subtitle!, style: context.sub),
          ]),
        ),
        const SizedBox(width: 6),
        TIconButton(TIcons.minus, label: less, bg: c.soft, onTap: onLess),
        ConstrainedBox(
          constraints: const BoxConstraints(minWidth: 36),
          child: Semantics(liveRegion: true, child: Text(value, textAlign: TextAlign.center, style: context.strong.copyWith(fontSize: 15))),
        ),
        TIconButton(TIcons.plus, label: more, bg: c.soft, onTap: onMore),
        ?trailing,
      ]),
    );
  }
}

/// Up to three facts in a row under a dashed line (`cols` on the booking cards).
class FactRow extends StatelessWidget {
  const FactRow(this.facts, {super.key});
  final List<({String label, String value})> facts;

  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final (i, f) in facts.indexed) ...[
          if (i > 0) const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(f.label, style: context.sub.copyWith(fontSize: 11.5)),
              if (f.label == 'Number') AskPrivate(child: Text(f.value, style: context.strong.copyWith(fontSize: 13.5))) else Text(f.value, style: context.strong.copyWith(fontSize: 13.5)),
            ]),
          ),
        ],
      ]);
}

/// A dashed hairline.
class DashedLine extends StatelessWidget {
  const DashedLine({super.key});

  @override
  Widget build(BuildContext context) => CustomPaint(size: const Size(double.infinity, 2), painter: _Dashes(context.ds.line));
}

class _Dashes extends CustomPainter {
  const _Dashes(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = color
      ..strokeWidth = 2;
    for (var x = 0.0; x < size.width; x += 10) {
      canvas.drawLine(Offset(x, 1), Offset(math.min(x + 6, size.width), 1), p);
    }
  }

  @override
  bool shouldRepaint(_Dashes old) => old.color != color;
}

/// A quiet card for something that couldn't be read just now.
class QuietNote extends StatelessWidget {
  const QuietNote(this.text, {super.key, this.icon = TIcons.wifioff, this.onRetry});
  final String text;
  final TIconData icon;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => TCard(
        padding: const EdgeInsets.fromLTRB(14, 6, 14, 6),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: Ds.touch),
          child: Row(children: [
            TIcon(icon, size: 18, color: context.ds.sub),
            const SizedBox(width: 10),
            Expanded(child: Text(text, style: context.sub)),
            if (onRetry != null) TLink('Try again', onTap: onRetry),
          ]),
        ),
      );
}

// ---- words and dates ----

/// "6:25 pm" for "18:25"; null when it isn't a time.
String? timeWords(String? hhmm) {
  final m = plan.minutesOf(hhmm);
  return m == null ? null : clock(m);
}

String ymdOf(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

String addDays(String ymd, int days) {
  final d = DateTime.parse(ymd);
  return ymdOf(DateTime(d.year, d.month, d.day + days));
}

int daysBetween(String from, String to) {
  final a = DateTime.tryParse(from), b = DateTime.tryParse(to);
  if (a == null || b == null) return 0;
  return DateTime.utc(b.year, b.month, b.day).difference(DateTime.utc(a.year, a.month, a.day)).inDays;
}

/// "Mon", "Mon and Tue", "Mon, Tue and Wed".
String andList(List<String> words) => words.length < 2 ? words.join() : '${words.sublist(0, words.length - 1).join(', ')} and ${words.last}';

/// "3 nights", "1 night".
String count(int n, String one, [String? many]) => '$n ${n == 1 ? one : many ?? '${one}s'}';

/// "One", "Two"… to start a sentence.
String countStart(int n) {
  final w = countWord(n);
  return w.isEmpty ? '$n' : w[0].toUpperCase() + w.substring(1);
}

/// The first name, or "You".
String shortName(TripPerson p, String? me) => p.id == me ? 'You' : p.name.trim().split(RegExp(r'\s+')).first;

/// An id for something new (a town, a stay), like the web app makes.
String newId() {
  final r = math.Random.secure();
  final b = List<int>.generate(16, (_) => r.nextInt(256));
  b[6] = b[6] & 0x0f | 0x40;
  b[8] = b[8] & 0x3f | 0x80;
  final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
  return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
}

/// Everything in [v] without its nulls: the server takes a missing value, but not null.
dynamic withoutNulls(dynamic v) => switch (v) {
      Map() => {
          for (final e in v.entries)
            if (e.value != null) '${e.key}': withoutNulls(e.value),
        },
      List() => [
          for (final x in v)
            if (x != null) withoutNulls(x),
        ],
      _ => v,
    };

/// The number as it's typed: "1200", "12.5".
String plainNumber(num? n) => n == null ? '' : (n == n.roundToDouble() ? '${n.round()}' : '$n');

/// "1,200" or "₹1200" as a number; null when it isn't one.
double? readNumber(String text) => double.tryParse(text.replaceAll(RegExp(r'[^0-9.]'), ''));

/// Null for nothing but spaces.
String? filled(String text) => text.trim().isEmpty ? null : text.trim();

/// Changes sent one after another, so an older answer never lands on a newer one. Meant for taps
/// that show at once: when a change can't be sent it says so, and [send] answers false.
class ChangeLine {
  Future<void> _last = Future.value();
  int _waiting = 0;
  bool get busy => _waiting > 0;

  Future<bool> send(BuildContext context, Future<void> Function() work) {
    final home = lastingContext(context);
    final done = Completer<bool>();
    _waiting++;
    _last = _last.then((_) async {
      var ok = true;
      try {
        await work();
      } catch (e) {
        ok = false;
        if (home.mounted) showToast(home, sayError(e));
      }
      _waiting--;
      done.complete(ok);
    });
    return done.future;
  }
}
