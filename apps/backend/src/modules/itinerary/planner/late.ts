import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import { canGo, keepScore } from "@/modules/itinerary/planner/change-day";
import { reviewDay, type DayReview } from "@/modules/itinerary/planner/review";
import { retimeDay, type EngineEnv } from "@/modules/itinerary/planner/schedule";
import { parseTimeToMinutes } from "@/utils/geo";

export interface LateInput {
  /** When you set off from where you are, in minutes after midnight. */
  fromMinutes: number;
  /** The next stop. What comes before it is behind you and keeps its times. */
  fromStopId?: string;
  /** A stop to leave out. It stays on the day, marked skipped. */
  skipStopId?: string;
}

export interface LateLine {
  stopId: string;
  name: string;
  before: string;
  after: string;
  /** What's wrong with getting there at the new time, when it wasn't wrong before. */
  trouble?: string;
}

export interface LatePlan {
  day: ItineraryDay;
  /** What's still to come, with the old and the new times. */
  lines: LateLine[];
  /** A stop that, left out, saves the sunset or puts the rest right. */
  skip?: { stopId: string; name: string; saves: "sunset" | "rest" };
}

/** Getting to the sunset spot this long before the sun goes still counts. */
const SUNSET_SPARE = 10;

/** The day with what's left moved to a later start. */
export function runLate(day: ItineraryDay, env: EngineEnv, { fromMinutes, fromStopId, skipStopId }: LateInput): ItineraryDay {
  const stops = skipStopId ? day.stops.map((s) => (s.id === skipStopId ? { ...s, status: "skipped" as const } : s)) : day.stops;
  return retimeDay({ ...day, stops }, env, { fromMinutes, fromStopId }).day;
}

const missesSunset = (day: ItineraryDay, review: DayReview) =>
  review.sunset !== undefined &&
  day.stops.some((s) => s.forSunset && !s.status && parseTimeToMinutes(s.arrivalTime) > parseTimeToMinutes(review.sunset!) - SUNSET_SPARE);

/** The issues a day has that it didn't have before, by stop. */
function newTrouble(before: DayReview, after: DayReview): Map<string, string> {
  const known = new Set(before.issues.map((i) => i.stopId));
  const out = new Map<string, string>();
  for (const i of after.issues) {
    if (i.level !== "note" && i.stopId && !known.has(i.stopId) && !out.has(i.stopId)) out.set(i.stopId, i.text);
  }
  return out;
}

/** The rest of the day when you set off later than planned, and the stop worth giving up if that
 * breaks something. Saves nothing. */
export function planLate(day: ItineraryDay, env: EngineEnv, input: LateInput): LatePlan {
  const next = runLate(day, env, input);
  const before = reviewDay(day, env);
  const after = reviewDay(next, env);
  const trouble = newTrouble(before, after);
  const lost = missesSunset(next, after) && !missesSunset(day, before);

  const old = new Map(day.stops.map((s) => [s.id, s]));
  const from = input.fromStopId ? day.stops.findIndex((s) => s.id === input.fromStopId) : -1;
  const behind = new Set(day.stops.slice(0, Math.max(0, from)).map((s) => s.id));
  const ahead = (s: ItineraryStop) => !s.status && !behind.has(s.id) && s.stopType !== "transfer";
  const lines = next.stops.filter(ahead).map((s) => ({
    stopId: s.id,
    name: s.placeName,
    before: old.get(s.id)?.arrivalTime ?? s.arrivalTime,
    after: s.arrivalTime,
    trouble: trouble.get(s.id) ?? (lost && s.forSunset ? "You'd miss the sunset" : undefined),
  }));

  let skip: LatePlan["skip"];
  if (!input.skipStopId && (lost || trouble.size > 0)) {
    let best = -Infinity;
    for (const stop of next.stops.filter((s) => ahead(s) && canGo(s))) {
      const without = runLate(day, env, { ...input, skipStopId: stop.id });
      const review = reviewDay(without, env);
      const stillLost = missesSunset(without, review) && lost;
      const left = [...newTrouble(before, review).keys()].filter((id) => id !== stop.id).length;
      // Only worth saying when it puts something right.
      if (lost ? stillLost : left > 0) continue;
      const score = -left * 60 - keepScore(stop, env);
      if (score > best) {
        best = score;
        skip = { stopId: stop.id, name: stop.placeName, saves: lost ? "sunset" : "rest" };
      }
    }
  }
  return { day: next, lines, skip };
}
