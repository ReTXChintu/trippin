import type { DayTimeline, StopBlock } from "@/modules/itinerary/utils/timeline";
import { clock } from "@/utils/words";

/** What the clock says about where you should be: still time, on the way, there, late, or done. */
export type NowPhase = "wait" | "going" | "here" | "late" | "over";

/** Today at a glance: what's next (or where you are), how long there is, and what follows. The same
 * reading as the phone's. */
export interface DayNow {
  phase: NowPhase;
  /** The stop it's all about. */
  block?: StopBlock;
  /** The number in the ring, and how full the ring is. */
  minutes: number;
  share: number;
  /** The line above the stop's name: "Leave by 2:00 pm". */
  lead: string;
  after: StopBlock[];
  /** Earlier stops nobody ticked off. */
  missed: StopBlock[];
  /** The stop to set off for next: this one, or the one after when you're already here. */
  heading?: StopBlock;
}

export const leaveFor = (b: StopBlock): number => b.hop?.leaveAt ?? b.arrive - (b.hop?.minutes ?? 0);

/** `now` is minutes from midnight; `here` is the stop you said you're at. */
export function dayNow(line: DayTimeline, now: number, here?: string): DayNow {
  const open = (b: StopBlock) => !b.stop.status;
  const { blocks } = line;
  let i = here ? blocks.findIndex((b) => b.stop.id === here && open(b)) : -1;
  const there = i >= 0;
  if (!there) {
    // What's behind the last stop you ticked is behind you.
    const last = blocks.map((b) => b.stop.status).lastIndexOf("done");
    i = blocks.findIndex((b, k) => k > last && open(b) && b.leave > now);
  }
  const missed = (i < 0 ? blocks : blocks.slice(0, i)).filter((b) => open(b) && !b.travels && b.stop.placeId);
  if (i < 0) return { phase: "over", minutes: 0, share: 0, lead: "", after: [], missed };

  const b = blocks[i];
  const after = blocks.slice(i + 1).filter(open);
  const at = (phase: NowPhase, minutes: number, of: number, lead: string): DayNow => ({
    phase,
    block: b,
    minutes: Math.max(0, minutes),
    share: of <= 0 ? 0 : Math.min(1, Math.max(0, minutes / of)),
    lead,
    after,
    missed,
    heading: phase === "here" ? after[0] : b,
  });

  if (there) {
    const left = b.leave - now;
    return at("here", left, b.leave - b.arrive, left > 0 ? `Enjoy it until ${clock(b.leave)}` : "Time to move on");
  }
  if (b.travels) return now < b.arrive ? at("wait", b.arrive - now, 60, `Leaves at ${clock(b.arrive)}`) : at("going", b.leave - now, b.leave - b.arrive, `You get there at ${clock(b.leave)}`);
  const leave = leaveFor(b);
  if (now < leave) return at("wait", leave - now, 60, `Leave by ${clock(leave)}`);
  if (now < b.arrive) return at("going", b.arrive - now, b.arrive - leave, `Be there by ${clock(b.arrive)}`);
  // A few minutes is nothing.
  if (now - b.arrive < 10) return at("going", 0, 1, "Be there about now");
  return at("late", now - b.arrive, b.leave - b.arrive, `The plan had you here at ${clock(b.arrive)}`);
}
