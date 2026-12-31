import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import { atRestaurant, fillMeals, isUntouchedMeal, neighbours, pickRestaurant, priceRank } from "@/modules/itinerary/planner/meals";
import { isMovable, orderDay } from "@/modules/itinerary/planner/order";
import { dayTotals, paceScore, TOO_MUCH_FROM, type DayTotals } from "@/modules/itinerary/planner/pace";
import { placeProfile } from "@/modules/itinerary/planner/place-profile";
import { contextForDay, retimeDay, type EngineEnv } from "@/modules/itinerary/planner/schedule";
import { clock12 } from "@/modules/places/utils/opening-hours.utils";
import { minutesToTime, parseTimeToMinutes } from "@/utils/geo";

export const DAY_CHANGES = ["order", "later", "drive", "easy", "beach", "cheap"] as const;
export type DayChange = (typeof DAY_CHANGES)[number];

export interface DayChangeNote {
  kind: "removed" | "moved" | "start" | "longer" | "swapped";
  text: string;
  stopId?: string;
}

export interface DayChangeResult {
  day: ItineraryDay;
  /** Stops that go back to the ideas. */
  removed: ItineraryStop[];
  notes: DayChangeNote[];
  /** Why nothing changed. */
  reason?: string;
}

const trouble = (day: ItineraryDay) => day.stops.reduce((n, s) => n + (s.warnings?.length ?? 0), 0);

/** Stops the planner may take off a day. Never one that's pinned, booked, done or there for the
 * sunset, and never a meal. */
export function canGo(stop: ItineraryStop): boolean {
  return isMovable(stop) && !stop.locked && !stop.forSunset;
}

/** How much a stop is worth keeping, so the least of them goes first. */
export function keepScore(stop: ItineraryStop, env: EngineEnv): number {
  const place = env.placesById.get(stop.placeId);
  const name = stop.placeName.toLowerCase();
  if (place?.isMustVisit || env.trip.mustVisitPlaces.some((m) => m && name.includes(m.toLowerCase()))) return 1000;
  if (!place) return 60; // something they typed in themselves
  return ((place.rating ?? 4) - 4) * 40 + Math.log10((place.userRatingCount ?? 10) + 1) * 14 + (stop.userAdded ? 20 : 0);
}

function without(day: ItineraryDay, id: string, env: EngineEnv): ItineraryDay {
  return retimeDay({ ...day, stops: day.stops.filter((s) => s.id !== id) }, env).day;
}

/** Takes the best stop to lose, judged by `gain` (minutes saved, say) against what it's worth. */
function dropOne(day: ItineraryDay, env: EngineEnv, gain: (next: ItineraryDay) => number, atLeast = -Infinity) {
  let best: { day: ItineraryDay; stop: ItineraryStop; score: number } | null = null;
  for (const stop of day.stops.filter(canGo)) {
    const next = without(day, stop.id, env);
    const won = gain(next);
    if (won < atLeast) continue;
    const score = won - keepScore(stop, env) - (trouble(next) - trouble(day)) * 60;
    if (!best || score > best.score) best = { day: next, stop, score };
  }
  return best;
}

const removedNote = (stop: ItineraryStop): DayChangeNote => ({ kind: "removed", text: `${stop.placeName} goes back to ideas`, stopId: stop.id });

function pace(day: ItineraryDay): number {
  return paceScore(dayTotals(day));
}

/** What moved, in words: only stops whose turn changed, not every shifted minute. */
function movedNotes(before: ItineraryDay, after: ItineraryDay): DayChangeNote[] {
  const ids = (d: ItineraryDay) => d.stops.filter(isMovable).map((s) => s.id);
  const [was, is] = [ids(before), ids(after)];
  return after.stops
    .filter((s) => isMovable(s) && was.indexOf(s.id) !== is.indexOf(s.id))
    .map((s) => ({ kind: "moved" as const, text: `${s.placeName} moves to ${clock12(parseTimeToMinutes(s.arrivalTime))}`, stopId: s.id }));
}

function nothing(day: ItineraryDay, reason: string): DayChangeResult {
  return { day, removed: [], notes: [], reason };
}

function sleepIn(day: ItineraryDay, env: EngineEnv): DayChangeResult {
  const start = contextForDay(env, day).bounds.dayStartMin;
  const later = Math.min(start + 90, 10 * 60 + 30);
  if (later - start < 30) return nothing(day, "This day already starts late.");

  const notes: DayChangeNote[] = [{ kind: "start", text: `Start at ${clock12(later)} instead of ${clock12(start)}` }];
  const removed: ItineraryStop[] = [];
  let next: ItineraryDay = { ...day, startTime: minutesToTime(later) };
  next = orderDay(retimeDay(next, env).day, env).day;
  // A shorter day holds less: let go of a stop rather than rush the rest.
  const limit = Math.max(pace(day), TOO_MUCH_FROM - 2);
  while (trouble(next) > trouble(day) || pace(next) > limit) {
    const drop = dropOne(next, env, (d) => (trouble(next) - trouble(d)) * 120 + (pace(next) - pace(d)) * 20);
    if (!drop) break;
    removed.push(drop.stop);
    notes.push(removedNote(drop.stop));
    next = orderDay(drop.day, env).day;
  }
  return { day: next, removed, notes };
}

function lessDriving(day: ItineraryDay, env: EngineEnv): DayChangeResult {
  const drive = (d: ItineraryDay) => dayTotals(d).driveMinutes;
  const ordered = orderDay(day, env).day;
  if (drive(day) - drive(ordered) >= 15 && trouble(ordered) <= trouble(day)) {
    return { day: ordered, removed: [], notes: movedNotes(day, ordered) };
  }
  const drop = dropOne(day, env, (d) => (drive(day) - drive(d)) * 2, 20);
  if (!drop) return nothing(day, "The stops are close together already.");
  const next = orderDay(drop.day, env).day;
  return { day: next, removed: [drop.stop], notes: [removedNote(drop.stop), ...movedNotes(drop.day, next)] };
}

function fewerStops(day: ItineraryDay, env: EngineEnv): DayChangeResult {
  if (day.stops.filter(isMovable).length < 2) return nothing(day, "There's only one thing to see on this day.");
  const drop = dropOne(day, env, (d) => (pace(day) - pace(d)) * 15 + (trouble(day) - trouble(d)) * 100);
  if (!drop) return nothing(day, "Everything left on this day is pinned or booked.");
  return { day: drop.day, removed: [drop.stop], notes: [removedNote(drop.stop)] };
}

export function isBeach(stop: ItineraryStop, env: EngineEnv): boolean {
  const place = env.placesById.get(stop.placeId);
  if (!place || !isMovable(stop)) return false;
  return ["beach", "waterside", "island"].includes(placeProfile(place, stop.stopType).kind);
}

function moreBeach(day: ItineraryDay, env: EngineEnv): DayChangeResult {
  const beaches = day.stops.filter((s) => isBeach(s, env));
  if (beaches.length === 0) return nothing(day, "There's no beach on this day.");
  for (const extra of [45, 30]) {
    for (const beach of [...beaches].sort((a, b) => Number(b.forSunset ?? false) - Number(a.forSunset ?? false))) {
      const longer = {
        ...day,
        stops: day.stops.map((s) => (s.id === beach.id ? { ...s, visitDurationMinutes: s.visitDurationMinutes + extra } : s)),
      };
      const next = retimeDay(longer, env).day;
      if (trouble(next) <= trouble(day)) {
        return { day: next, removed: [], notes: [{ kind: "longer", text: `${extra} min more at ${beach.placeName}`, stopId: beach.id }] };
      }
      const drop = dropOne(next, env, (d) => (trouble(next) - trouble(d)) * 200);
      if (drop && drop.stop.id !== beach.id && trouble(drop.day) <= trouble(day)) {
        return {
          day: drop.day,
          removed: [drop.stop],
          notes: [{ kind: "longer", text: `${extra} min more at ${beach.placeName}`, stopId: beach.id }, removedNote(drop.stop)],
        };
      }
    }
  }
  return nothing(day, "There's no room for more beach without missing something booked.");
}

function spendLess(day: ItineraryDay, env: EngineEnv): DayChangeResult {
  const ctx = contextForDay(env, day);
  const used = new Set(day.stops.map((s) => s.placeId).filter(Boolean));
  const notes: DayChangeNote[] = [];
  let next = day;
  for (const meal of day.stops.filter(isUntouchedMeal)) {
    const price = priceRank(env.placesById.get(meal.placeId));
    if (price === undefined || price < 2) continue;
    const index = next.stops.findIndex((s) => s.id === meal.id);
    const { from, to } = neighbours(next, index, ctx.startPoint);
    const pick = pickRestaurant({ env, date: day.date, meal: next.stops[index], from, to, used, today: used, cheaperThan: price });
    if (!pick) continue;
    used.add(pick.place.googlePlaceId!);
    env.placesById.set(pick.place.googlePlaceId!, pick.place);
    next = { ...next, stops: next.stops.map((s) => (s.id === meal.id ? atRestaurant(s, pick.place) : s)) };
    notes.push({ kind: "swapped", text: `${pick.place.name} instead of ${meal.placeName}`, stopId: meal.id });
  }
  if (notes.length === 0) return nothing(day, "No cheaper place to eat is close by.");
  return { day: retimeDay(next, env).day, removed: [], notes };
}

/** Works out one of the ready-made changes to a day. Nothing is saved here: the same call gives the
 * preview and, once accepted, the change itself. */
export function changeDay(day: ItineraryDay, change: DayChange, env: EngineEnv): DayChangeResult {
  if (day.stops.some((s) => s.status)) return nothing(day, "This day has already started. Use “Running late” instead.");
  const current = retimeDay(day, env).day;
  const result = ((): DayChangeResult => {
    switch (change) {
      case "order": {
        const { day: next, before, after } = orderDay(current, env);
        const notes = movedNotes(current, next);
        return after < before - 3 && notes.length > 0 ? { day: next, removed: [], notes } : nothing(current, "This is already the best order.");
      }
      case "later":
        return sleepIn(current, env);
      case "drive":
        return lessDriving(current, env);
      case "easy":
        return fewerStops(current, env);
      case "beach":
        return moreBeach(current, env);
      case "cheap":
        return spendLess(current, env);
    }
  })();
  if (result.reason) return result;
  const used = new Set(result.day.stops.map((s) => s.placeId).filter(Boolean));
  return { ...result, day: fillMeals(result.day, env, used, { onlyBroken: true }) };
}

/** The changes worth offering for a day. */
export function changesFor(day: ItineraryDay, env: EngineEnv): DayChange[] {
  if (day.dayType === "transfer" || day.dayType === "free" || !day.stops.some(isMovable)) return [];
  const dear = day.stops.some((s) => isUntouchedMeal(s) && (priceRank(env.placesById.get(s.placeId)) ?? 0) >= 2);
  return DAY_CHANGES.filter((c) => (c === "beach" ? day.stops.some((s) => isBeach(s, env)) : c === "cheap" ? dear : true));
}

export type { DayTotals };
