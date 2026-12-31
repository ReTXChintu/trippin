import 'package:flutter/material.dart';

import '../core/theme.dart';
import 'motion.dart';

/// One day on the [DayStrip]: the date over the weekday, in day [number]'s colour.
class DayTab {
  const DayTab({required this.number, required this.top, required this.bottom, this.label});

  /// From a "yyyy-mm-dd" date: "24" over "Sun".
  factory DayTab.date(int number, String ymd) {
    final d = DateTime.tryParse(ymd);
    if (d == null) return DayTab(number: number, top: '$number', bottom: 'Day');
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return DayTab(number: number, top: '${d.day}', bottom: days[d.weekday - 1], label: 'Day $number, ${days[d.weekday - 1]} ${d.day} ${months[d.month - 1]}');
  }

  /// Counting from 1; it picks the colour and is what `onChanged` gives back.
  final int number;
  final String top, bottom;

  /// What the screen reader says; "Day 2, 24 Sun" when not given.
  final String? label;
}

/// The row of days (`.dt`): "All" and then each day in its own colour, the open one filled.
/// [selected] is a day's number, or null for "All". Days share the width while they fit, and
/// scroll when they don't; the open day is always brought into view.
class DayStrip extends StatefulWidget {
  const DayStrip({super.key, required this.days, required this.selected, required this.onChanged, this.showAll = true, this.padding = const EdgeInsets.symmetric(horizontal: 12)});
  final List<DayTab> days;
  final int? selected;
  final ValueChanged<int?> onChanged;
  final bool showAll;
  final EdgeInsets padding;

  @override
  State<DayStrip> createState() => _DayStripState();
}

class _DayStripState extends State<DayStrip> {
  static const _gap = 4.0;
  final _scroll = ScrollController();
  double _step = 0, _view = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _show(jump: true));
  }

  @override
  void didUpdateWidget(DayStrip old) {
    super.didUpdateWidget(old);
    if (old.selected != widget.selected) WidgetsBinding.instance.addPostFrameCallback((_) => _show());
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _show({bool jump = false}) {
    if (!mounted || !_scroll.hasClients) return;
    final i = widget.selected == null ? 0 : widget.days.indexWhere((d) => d.number == widget.selected) + (widget.showAll ? 1 : 0);
    if (i < 0) return;
    final to = (widget.padding.left + i * _step + _step / 2 - _view / 2).clamp(0.0, _scroll.position.maxScrollExtent);
    if (jump || reduceMotion(context)) {
      _scroll.jumpTo(to);
    } else {
      _scroll.animateTo(to, duration: const Duration(milliseconds: 300), curve: Ds.ease);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tabs = [if (widget.showAll) const DayTab(number: 0, top: 'All', bottom: 'Trip', label: 'Whole trip'), ...widget.days];
    final least = 46 * MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.6);
    return LayoutBuilder(builder: (context, box) {
      final room = box.maxWidth - widget.padding.horizontal;
      final share = (room - _gap * (tabs.length - 1)) / tabs.length;
      final width = share < least ? least + 4 : share;
      _step = width + _gap;
      _view = box.maxWidth;
      return SingleChildScrollView(
        controller: _scroll,
        scrollDirection: Axis.horizontal,
        padding: widget.padding,
        child: Row(children: [
          for (final (i, d) in tabs.indexed) ...[
            if (i > 0) const SizedBox(width: _gap),
            SizedBox(width: width, child: _DayCell(d, selected: (widget.selected ?? 0) == d.number, onTap: () => widget.onChanged(d.number == 0 ? null : d.number))),
          ],
        ]),
      );
    });
  }
}

class _DayCell extends StatelessWidget {
  const _DayCell(this.day, {required this.selected, required this.onTap});
  final DayTab day;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.ds;
    final color = day.number == 0 ? c.link : c.day(day.number);
    final on = day.number == 0 ? c.acTx : c.onDay;
    return Pressable(
      onTap: onTap,
      selected: selected,
      label: day.label ?? 'Day ${day.number}, ${day.top} ${day.bottom}',
      radius: Ds.rButton,
      child: AnimatedContainer(
        duration: motion(context, const Duration(milliseconds: 250)),
        constraints: const BoxConstraints(minHeight: 52),
        padding: const EdgeInsets.symmetric(vertical: 6),
        decoration: BoxDecoration(color: selected ? color : color.withValues(alpha: 0), borderRadius: BorderRadius.circular(Ds.rButton)),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, mainAxisSize: MainAxisSize.min, children: [
          Text(day.top, maxLines: 1, style: context.head(18, color: selected ? on : color)),
          const SizedBox(height: 1),
          Text(day.bottom,
              maxLines: 1, style: TextStyle(fontFamily: Ds.sans, fontSize: 11.5, height: 1.35, fontWeight: FontWeight.w700, color: selected ? on : c.sub)),
        ]),
      ),
    );
  }
}
