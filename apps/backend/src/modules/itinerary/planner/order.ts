import type { ItineraryDay, ItineraryStop, MealType } from "@/modules/itinerary/types";
import {
  contextForDay,
  walkDay,
  type DayContext,
  type EngineEnv,
  type WalkResult,
} from "@/modules/itinerary/planner/schedule";

export interface DayFrame {
  ctx: DayContext;
  /** Everything whose place in the list doesn't matter: travel, booked slots, meals. */
  rest: ItineraryStop[];
  /** Building a new day (meals are added) or re-ordering one that already has its meals. */
  autoMeals: boolean;
  preservedMeals?: Map<MealType, ItineraryStop>;
}

export function walkVisits(frame: DayFrame, visits: ItineraryStop[]): WalkResult {
  return walkDay([...frame.rest, ...visits], frame.ctx, {
    strict: false,
    autoMeals: frame.autoMeals,
    preservedMeals: frame.preservedMeals,
    floatMeals: true,
  });
}

function* permutations<T>(items: T[]): Generator<T[]> {
  if (items.length < 2) {
    yield items;
    return;
  }
  for (let i = 0; i < items.length; i++) {
    for (const tail of permutations([...items.slice(0, i), ...items.slice(i + 1)])) yield [items[i], ...tail];
  }
}

export interface Ordered {
  visits: ItineraryStop[];
  walk: WalkResult;
}

/** Adds one visit where it hurts least, keeping the others in order. */
export function insertBest(frame: DayFrame, visits: ItineraryStop[], extra: ItineraryStop): Ordered & { index: number } {
  let best: (Ordered & { index: number }) | null = null;
  for (let i = 0; i <= visits.length; i++) {
    const next = [...visits.slice(0, i), extra, ...visits.slice(i)];
    const walk = walkVisits(frame, next);
    if (!best || walk.cost < best.walk.cost - 0.01) best = { visits: next, walk, index: i };
  }
  return best!;
}

const TRY_EVERY_ORDER_UP_TO = 5;

/** The order that wastes the least of the day. Every candidate is walked for real, so opening hours,
 * mealtimes and the sunset count as much as the distance. */
export function bestOrder(frame: DayFrame, visits: ItineraryStop[]): Ordered {
  let best: Ordered = { visits, walk: walkVisits(frame, visits) };
  if (visits.length < 2) return best;
  const consider = (candidate: ItineraryStop[]): boolean => {
    const walk = walkVisits(frame, candidate);
    if (walk.cost >= best.walk.cost - 0.01) return false;
    best = { visits: candidate, walk };
    return true;
  };

  if (visits.length <= TRY_EVERY_ORDER_UP_TO) {
    for (const candidate of permutations(visits)) consider(candidate);
    return best;
  }

  let built: ItineraryStop[] = [];
  for (const stop of visits) built = insertBest(frame, built, stop).visits;
  consider(built);

  for (let pass = 0, improved = true; improved && pass < 8; pass++) {
    improved = false;
    for (let i = 0; i < visits.length; i++) {
      for (let j = 0; j < visits.length; j++) {
        if (i === j) continue;
        const now = best.visits;
        const without = [...now.slice(0, i), ...now.slice(i + 1)];
        improved = consider([...without.slice(0, j), now[i], ...without.slice(j)]) || improved;
        if (j > i + 1) {
          const again = best.visits;
          improved = consider([...again.slice(0, i), ...again.slice(i, j + 1).reverse(), ...again.slice(j + 1)]) || improved;
        }
      }
    }
  }
  return best;
}

/** Can this stop change places with the others when the day is re-ordered? */
export function isMovable(stop: ItineraryStop): boolean {
  return (
    stop.stopType !== "meal" &&
    stop.stopType !== "transfer" &&
    stop.stopType !== "return" &&
    !stop.fixedStartTime &&
    !stop.status
  );
}

export function frameForDay(day: ItineraryDay, env: EngineEnv): DayFrame {
  return { ctx: contextForDay(env, day), rest: day.stops.filter((s) => !isMovable(s)), autoMeals: false };
}

/** Re-orders a stored day. Days already under way are left alone: what's done is done. */
export function orderDay(day: ItineraryDay, env: EngineEnv): { day: ItineraryDay; before: number; after: number } {
  const frame = frameForDay(day, env);
  const visits = day.stops.filter(isMovable);
  const before = walkVisits(frame, visits).cost;
  if (day.stops.some((s) => s.status)) return { day, before, after: before };
  const best = bestOrder(frame, visits);
  return { day: { ...day, stops: best.walk.stops }, before, after: best.walk.cost };
}
