import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import { dayTotals, paceScore, TOO_MUCH_FROM, verdictFor, type Verdict } from "@/modules/itinerary/planner/pace";
import { noRoad } from "@/modules/itinerary/planner/place-profile";
import { contextForDay, walkDay, type EngineEnv } from "@/modules/itinerary/planner/schedule";
import { clock12, isClosedOnDate, weekdayName } from "@/modules/places/utils/opening-hours.utils";
import { parseTimeToMinutes } from "@/utils/geo";

const isMiddle = (s: ItineraryStop) => s.stopType !== "transfer" && s.stopType !== "return";

export function canTakeStops(day: ItineraryDay): boolean {
  return day.dayType !== "transfer" && day.dayType !== "free";
}

export interface SlotFit {
  dayNumber: number;
  date: string;
  /** Where in the day's list (travel and return not counted) it goes. */
  index: number;
  addMinutes: number;
  /** How much later the day ends. */
  laterMinutes: number;
  arrivalTime: string;
  /** What it comes after; empty = first thing. */
  after: string;
  verdict: "yes" | "tight" | "no";
  pace: Verdict;
  why: string;
  stops: ItineraryStop[];
  cost: number;
}

const troubled = (stops: ItineraryStop[]) => stops.reduce((n, s) => n + (s.warnings?.length ?? 0), 0);

/** Tries a stop in every gap of a day and keeps the one that disturbs it least. */
export function bestSlot(day: ItineraryDay, stop: ItineraryStop, env: EngineEnv): SlotFit {
  const ctx = contextForDay(env, day);
  const lead = day.stops.filter((s) => s.stopType === "transfer");
  const tail = day.stops.filter((s) => s.stopType === "return");
  const middle = day.stops.filter((s) => isMiddle(s) && s.id !== stop.id);
  const walk = (list: ItineraryStop[]) => walkDay([...lead, ...list, ...tail], ctx, { strict: false, autoMeals: false });

  const base = walk(middle);
  const firstFree = middle.reduce((n, s, i) => (s.status ? i + 1 : n), 0);
  let best: { index: number; walked: ReturnType<typeof walk> } | null = null;
  for (let i = firstFree; i <= middle.length; i++) {
    const walked = walk([...middle.slice(0, i), stop, ...middle.slice(i)]);
    if (!best || walked.cost < best.walked.cost - 0.01) best = { index: i, walked };
  }

  const { index, walked } = best!;
  const placed = walked.stops.find((s) => s.id === stop.id)!;
  const before = dayTotals({ stops: base.stops });
  const after = dayTotals({ stops: walked.stops });
  const addMinutes = Math.max(0, after.driveMinutes - before.driveMinutes);
  const laterMinutes = Math.max(0, walked.endMin - base.endMin);
  const newTrouble = troubled(walked.stops) > troubled(base.stops);
  const score = paceScore({ ...after, endMin: walked.endMin });

  const at = walked.stops.filter(isMiddle).findIndex((s) => s.id === stop.id);
  const previous = walked.stops.filter(isMiddle)[at - 1];
  const when = clock12(parseTimeToMinutes(placed.arrivalTime));
  const place = env.placesById.get(stop.placeId);

  // The boat or the path to a place is part of seeing it, not a detour. And a day with nothing on it
  // has no stops to squeeze in between: going there and back is simply what the day is for.
  const stretch = place && noRoad(place) ? 2 * (place.access?.minutes ?? 0) : 0;
  const detour = Math.max(0, addMinutes - stretch);
  const empty = !base.stops.some((s) => isMiddle(s) && s.stopType !== "meal");
  const [tooFar, far] = empty ? [150, 90] : [75, 28];

  let verdict: SlotFit["verdict"] = "yes";
  let why = `${previous ? `After ${previous.placeName}` : "First thing"}, at ${when}`;
  if (place && isClosedOnDate(place, day.date)) {
    verdict = "no";
    why = `Closed on ${weekdayName(day.date)}s`;
  } else if (newTrouble) {
    verdict = "no";
    const known = new Set(base.stops.flatMap((s) => (s.warnings ?? []).map((w) => s.id + w)));
    const [culprit, warning] =
      walked.stops.flatMap((s) => (s.warnings ?? []).filter((w) => !known.has(s.id + w)).map((w) => [s, w] as const))[0] ?? [];
    if (culprit && warning) why = culprit.id === stop.id ? warning : `${culprit.placeName}: ${warning}`;
  } else if (detour > tooFar) {
    verdict = "no";
    why = `${detour} min more on the road`;
  } else if (detour > far || (!empty && laterMinutes > 60 + stretch) || score >= TOO_MUCH_FROM) {
    verdict = "tight";
  }

  return {
    dayNumber: day.dayNumber,
    date: day.date,
    index,
    addMinutes,
    laterMinutes,
    arrivalTime: placed.arrivalTime,
    after: previous?.placeName ?? "",
    verdict,
    pace: verdictFor(score, newTrouble),
    why,
    stops: walked.stops,
    cost: walked.cost - base.cost + (verdict === "no" ? 1000 : 0) + Math.max(0, score - TOO_MUCH_FROM) * 60,
  };
}

/** Where on the trip a stop fits, best day first. */
export function fitsForStop(stop: ItineraryStop, days: ItineraryDay[], env: EngineEnv): SlotFit[] {
  return days
    .filter(canTakeStops)
    .map((day) => bestSlot(day, stop, env))
    .sort((a, b) => a.cost - b.cost);
}
