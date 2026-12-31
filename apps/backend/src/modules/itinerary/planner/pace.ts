import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import { parseTimeToMinutes } from "@/utils/geo";

export type Verdict = "Easy" | "Comfortable" | "Full" | "Too much" | "Needs a fix";

export interface DayTotals {
  /** Stops you spend time at, meals included. */
  visits: number;
  driveMinutes: number;
  km: number;
  /** Minutes since midnight; past 1440 when the day runs into the next one. */
  startMin: number;
  endMin: number;
}

export interface TimedStop {
  stop: ItineraryStop;
  start: number;
  end: number;
}

/** A stored day keeps "HH:mm", so a stop at 01:00 after one at 23:30 belongs to the next date.
 * This puts the day back on one running clock. */
export function onOneClock(stops: ItineraryStop[]): TimedStop[] {
  let previous = 0;
  return stops.map((stop) => {
    let start = parseTimeToMinutes(stop.arrivalTime);
    while (start < previous - 60) start += 24 * 60;
    const end = start + stop.visitDurationMinutes;
    previous = Math.max(previous, end);
    return { stop, start, end };
  });
}

export function dayTotals(day: Pick<ItineraryDay, "stops">): DayTotals {
  const timed = onOneClock(day.stops);
  const visits = day.stops.filter((s) => s.stopType !== "transfer" && s.stopType !== "return").length;
  const drives = day.stops.filter((s) => s.stopType !== "transfer");
  const transfer = day.stops.filter((s) => s.stopType === "transfer").reduce((sum, s) => sum + s.visitDurationMinutes, 0);
  return {
    visits,
    driveMinutes: drives.reduce((sum, s) => sum + s.travelDurationMinutes, 0) + transfer,
    km: Math.round(day.stops.reduce((sum, s) => sum + (s.travelDistanceKm ?? 0), 0)),
    startMin: timed[0] ? timed[0].start - (timed[0].stop.stopType === "transfer" ? 0 : timed[0].stop.travelDurationMinutes) : 0,
    endMin: timed.reduce((max, s) => Math.max(max, s.end), 0),
  };
}

/** One number for how much a day asks of you: stops, time in the car, and a late finish. */
export function paceScore(t: Pick<DayTotals, "visits" | "driveMinutes" | "endMin">): number {
  return t.visits + t.driveMinutes / 50 + Math.max(0, (t.endMin - 23 * 60) / 20);
}

export const FULL_FROM = 9.6;
export const TOO_MUCH_FROM = 13;

export function verdictFor(score: number, broken: boolean): Verdict {
  if (broken) return "Needs a fix";
  if (score >= TOO_MUCH_FROM) return "Too much";
  if (score >= FULL_FROM) return "Full";
  return score >= 6 ? "Comfortable" : "Easy";
}
