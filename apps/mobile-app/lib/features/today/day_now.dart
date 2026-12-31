import 'dart:math' as math;

import '../trip/plan/timeline.dart';

/// What the clock says about where you should be.
enum NowPhase {
  /// Still time before you set off.
  wait,

  /// On the way, by the plan.
  going,

  /// You've said you're there.
  here,

  /// The planned time came and went.
  late,

  /// Nothing left but bed, or nothing at all.
  over,
}

/// Today at a glance: what's next (or where you are), how long there is, and what follows.
class DayNow {
  const DayNow({required this.phase, this.block, this.minutes = 0, this.share = 0, this.lead = '', this.after = const [], this.missed = const []});

  final NowPhase phase;

  /// The stop it's all about.
  final StopBlock? block;

  /// The number in the ring, and how full the ring is.
  final int minutes;
  final double share;

  /// The line above the stop's name: "Leave by 2:00 pm".
  final String lead;
  final List<StopBlock> after;

  /// Earlier stops nobody ticked off.
  final List<StopBlock> missed;

  /// The stop to set off for next: this one, or the one after when you're already here.
  StopBlock? get heading => phase == NowPhase.here ? after.firstOrNull : block;
}

/// When you'd set off for [b].
int leaveFor(StopBlock b) => b.hop?.leaveAt ?? b.arrive - (b.hop?.minutes ?? 0);

/// [now] is minutes from midnight. [here] is the stop you said you're at.
DayNow dayNow(DayTimeline line, int now, {String? here, required String Function(int) say}) {
  bool open(StopBlock b) => !b.stop.done && !b.stop.skipped;
  final blocks = line.blocks;
  var i = here == null ? -1 : blocks.indexWhere((b) => b.stop.id == here && open(b));
  final there = i >= 0;
  if (!there) {
    // What's behind the last stop you ticked is behind you.
    final last = blocks.lastIndexWhere((b) => b.stop.done);
    i = blocks.indexWhere((b) => open(b) && b.leave > now, last + 1);
  }
  final missed = [
    for (final b in i < 0 ? blocks : blocks.take(i))
      if (open(b) && !b.travels && !(b.stop.isMealSlot)) b,
  ];
  if (i < 0) return DayNow(phase: NowPhase.over, missed: missed);

  final b = blocks[i];
  final after = [for (final x in blocks.skip(i + 1)) if (open(x)) x];
  DayNow at(NowPhase phase, int minutes, int of, String lead) =>
      DayNow(phase: phase, block: b, minutes: math.max(0, minutes), share: of <= 0 ? 0 : (minutes / of).clamp(0, 1).toDouble(), lead: lead, after: after, missed: missed);

  if (there) {
    final left = b.leave - now;
    return at(NowPhase.here, left, b.leave - b.arrive, left > 0 ? 'Enjoy it until ${say(b.leave)}' : 'Time to move on');
  }
  if (b.travels) {
    return now < b.arrive ? at(NowPhase.wait, b.arrive - now, 60, 'Leaves at ${say(b.arrive)}') : at(NowPhase.going, b.leave - now, b.leave - b.arrive, 'You get there at ${say(b.leave)}');
  }
  final leave = leaveFor(b);
  if (now < leave) return at(NowPhase.wait, leave - now, 60, 'Leave by ${say(leave)}');
  if (now < b.arrive) return at(NowPhase.going, b.arrive - now, b.arrive - leave, 'Be there by ${say(b.arrive)}');
  // A few minutes is nothing.
  if (now - b.arrive < 10) return at(NowPhase.going, 0, 1, 'Be there about now');
  return at(NowPhase.late, now - b.arrive, b.leave - b.arrive, 'The plan had you here at ${say(b.arrive)}');
}
