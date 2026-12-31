import { randomUUID } from "crypto";
import type { ItineraryStop, ItineraryStopType, MealType } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { FULL_FROM, paceScore, TOO_MUCH_FROM } from "@/modules/itinerary/planner/pace";
import { bestOrder, insertBest, walkVisits, type DayFrame } from "@/modules/itinerary/planner/order";
import { visitMinutes } from "@/modules/itinerary/planner/place-profile";
import type { DayContext } from "@/modules/itinerary/planner/schedule";
import { haversineKm } from "@/utils/geo";

export function placeToStop(
  place: Place,
  trip: Trip,
  legId: string | undefined,
  stopType: ItineraryStopType = "sight",
): ItineraryStop {
  return {
    id: randomUUID(),
    placeId: place.googlePlaceId!,
    placeName: place.name,
    sequence: 0,
    arrivalTime: trip.dailyStartTime,
    departureTime: trip.dailyStartTime,
    visitDurationMinutes: visitMinutes(place, stopType, trip.travelStyle),
    travelDurationMinutes: 0,
    coordinates: place.coordinates ? { lat: place.coordinates.lat, lng: place.coordinates.lng } : undefined,
    category: place.category,
    stopType,
    legId,
  };
}

export interface DaySlot {
  date: string;
  ctx: DayContext;
  /** Travel into the city and booked slots. */
  rest: ItineraryStop[];
  /** Stops that must stay on this day. */
  pinned: ItineraryStop[];
  preservedMeals: Map<MealType, ItineraryStop>;
  capacity: number;
}

export interface Candidate {
  stop: ItineraryStop;
  /** What leaving it out costs, in the same minutes the days are judged in. */
  worth: number;
  /** Indexes of the days it may go on. */
  days: number[];
}

interface DayState {
  frame: DayFrame;
  visits: ItineraryStop[];
  cost: number;
}

/** A day of nothing but meals, while the others are busy, is a plan that isn't finished. */
const EMPTY_DAY = 150;

/** A day's cost with the pace on top: two calm days beat one packed and one empty. */
function dayCost(frame: DayFrame, visits: ItineraryStop[], walkCost: number, stops: ItineraryStop[], endMin: number): number {
  if (visits.length === 0) return walkCost + EMPTY_DAY;
  const driving = stops.reduce((sum, s) => sum + (s.stopType === "transfer" ? 0 : s.travelDurationMinutes), 0);
  const busyHours = (driving + visits.reduce((sum, s) => sum + s.visitDurationMinutes, 0)) / 60;
  const score = paceScore({
    visits: stops.filter((s) => s.stopType !== "transfer" && s.stopType !== "return").length,
    driveMinutes: driving,
    endMin,
  });
  return walkCost + busyHours ** 2 * 1.5 + Math.max(0, score - FULL_FROM) * 25 + Math.max(0, score - TOO_MUCH_FROM) * 150;
}

function evaluate(frame: DayFrame, visits: ItineraryStop[]): number {
  const walk = walkVisits(frame, visits);
  return dayCost(frame, visits, walk.cost, walk.stops, walk.endMin);
}

function withStop(day: DayState, stop: ItineraryStop): DayState {
  const { visits, walk } = insertBest(day.frame, day.visits, stop);
  return { frame: day.frame, visits, cost: dayCost(day.frame, visits, walk.cost, walk.stops, walk.endMin) };
}

function withoutStop(day: DayState, stopId: string): DayState {
  const visits = day.visits.filter((s) => s.id !== stopId);
  return { frame: day.frame, visits, cost: evaluate(day.frame, visits) };
}

/** Two sights next door to each other on different days means going to the same corner twice. */
const APART = 45;
const NEXT_DOOR_KM = 1.5;

/** How many times a good split is broken up and put together again, looking for a better one, and
 * after how many tries without a better one it's good enough. */
const ROUNDS = 80;
const GIVE_UP_AFTER = 30;

/** Shares places out over the days of one city: near things together, nothing on a day it's shut,
 * and no day so full that another could have helped.
 *
 * Placing one after another and then moving single places gets stuck: two corners of the map can
 * only change days together. So a corner is taken off the plan and put back, again and again, and
 * whatever comes out best is kept. Nothing here is random: the same trip always gives the same plan. */
export function allocate(slots: DaySlot[], candidates: Candidate[], base: { lat: number; lng: number }): ItineraryStop[][] {
  const pinnedIds = new Set(slots.flatMap((s) => s.pinned.map((p) => p.id)));
  let days: DayState[] = slots.map((slot) => {
    const frame: DayFrame = {
      ctx: slot.ctx,
      rest: slot.rest,
      autoMeals: true,
      preservedMeals: slot.preservedMeals,
    };
    const { visits, walk } = bestOrder(frame, slot.pinned);
    return { frame, visits, cost: dayCost(frame, visits, walk.cost, walk.stops, walk.endMin) };
  });

  // The same day with the same places comes up over and over; walking it once is enough.
  const known = new Map<string, DayState>();
  const remember = (index: number, change: string, day: DayState, make: () => DayState): DayState => {
    const key = `${index}|${day.visits.map((s) => s.id).join()}|${change}`;
    let state = known.get(key);
    if (!state) known.set(key, (state = make()));
    return state;
  };
  const adding = (index: number, day: DayState, stop: ItineraryStop) => remember(index, `+${stop.id}`, day, () => withStop(day, stop));
  const taking = (index: number, day: DayState, id: string) => remember(index, `-${id}`, day, () => withoutStop(day, id));

  const pairs = new Map<string, number>();
  const pairCost = (a: ItineraryStop, b: ItineraryStop): number => {
    if (!a.coordinates || !b.coordinates) return 0;
    const key = a.id < b.id ? a.id + b.id : b.id + a.id;
    let cost = pairs.get(key);
    if (cost === undefined) pairs.set(key, (cost = Math.max(0, 1 - haversineKm(a.coordinates, b.coordinates) / NEXT_DOOR_KM) * APART));
    return cost;
  };
  const apart = (stop: ItineraryStop, index: number, ignore?: string): number => {
    let sum = 0;
    days.forEach((day, i) => {
      if (i === index) return;
      for (const other of day.visits) if (other.id !== stop.id && other.id !== ignore) sum += pairCost(stop, other);
    });
    return sum;
  };

  /** Where `candidate` hurts least, and how much worse the next best day is. */
  const options = (candidate: Candidate) => {
    let best: { index: number; state: DayState; delta: number } | null = null;
    let second = candidate.worth;
    for (const index of candidate.days) {
      if (days[index].visits.length >= slots[index].capacity) continue;
      const state = adding(index, days[index], candidate.stop);
      const delta = state.cost - days[index].cost + apart(candidate.stop, index);
      if (!best || delta < best.delta) {
        if (best) second = Math.min(second, best.delta);
        best = { index, state, delta };
      } else second = Math.min(second, delta);
    }
    return best && best.delta <= candidate.worth ? { ...best, regret: second - best.delta } : null;
  };
  const place = (candidate: Candidate): boolean => {
    const best = options(candidate);
    if (best) days[best.index] = best.state;
    return Boolean(best);
  };

  // The awkward ones first: few possible days, then far from the stay.
  const far = (c: Candidate) => (c.stop.coordinates ? haversineKm(base, c.stop.coordinates) : 0);
  const order = [...candidates].sort((a, b) => a.days.length - b.days.length || far(b) - far(a));
  let waiting = order.filter((c) => !place(c));

  const byId = new Map(candidates.map((c) => [c.stop.id, c]));
  const dayOf = (id: string) => days.findIndex((d) => d.visits.some((s) => s.id === id));

  const moveOne = (): boolean => {
    let improved = false;
    for (const candidate of order) {
      const from = dayOf(candidate.stop.id);
      if (from < 0) continue;
      const lighter = taking(from, days[from], candidate.stop.id);
      const saved = days[from].cost - lighter.cost;
      for (const to of candidate.days) {
        if (to === from || days[to].visits.length >= slots[to].capacity) continue;
        const heavier = adding(to, days[to], candidate.stop);
        if (heavier.cost - days[to].cost + apart(candidate.stop, to) < saved + apart(candidate.stop, from) - 1) {
          days[from] = lighter;
          days[to] = heavier;
          improved = true;
          break;
        }
      }
    }
    return improved;
  };

  const swapTwo = (): boolean => {
    let improved = false;
    for (let a = 0; a < order.length; a++) {
      for (let b = a + 1; b < order.length; b++) {
        const [one, two] = [order[a], order[b]];
        const [i, j] = [dayOf(one.stop.id), dayOf(two.stop.id)];
        if (i < 0 || j < 0 || i === j || !one.days.includes(j) || !two.days.includes(i)) continue;
        const nextI = adding(i, taking(i, days[i], one.stop.id), two.stop);
        const nextJ = adding(j, taking(j, days[j], two.stop.id), one.stop);
        const now = days[i].cost + days[j].cost + apart(one.stop, i, two.stop.id) + apart(two.stop, j, one.stop.id);
        const swapped = nextI.cost + nextJ.cost + apart(one.stop, j, two.stop.id) + apart(two.stop, i, one.stop.id);
        if (swapped < now - 1) {
          days[i] = nextI;
          days[j] = nextJ;
          improved = true;
        }
      }
    }
    return improved;
  };

  /** Finds room for what's waiting, and sends back what costs its day more than it's worth. */
  const reconsider = (): boolean => {
    const still = waiting.filter((c) => !place(c));
    const improved = still.length < waiting.length;
    waiting = still;
    for (const day of days.keys()) {
      for (const stop of [...days[day].visits]) {
        const candidate = byId.get(stop.id);
        if (!candidate || pinnedIds.has(stop.id)) continue;
        const lighter = taking(day, days[day], stop.id);
        if (days[day].cost - lighter.cost + apart(stop, day) > candidate.worth) {
          days[day] = lighter;
          waiting.push(candidate);
        }
      }
    }
    return improved;
  };

  const settle = (swaps: boolean) => {
    for (let pass = 0, improved = true; improved && pass < 5; pass++) {
      improved = moveOne();
      if (swaps && candidates.length <= 24) improved = swapTwo() || improved;
      improved = reconsider() || improved;
    }
  };

  const total = (): number => {
    let sum = waiting.reduce((s, c) => s + c.worth, 0);
    days.forEach((day, i) => {
      sum += day.cost;
      for (const later of days.slice(i + 1)) for (const a of day.visits) for (const b of later.visits) sum += pairCost(a, b);
    });
    return sum;
  };

  settle(true);

  const movable = order.filter((c) => c.stop.coordinates && c.days.length > 0);
  if (days.length > 1 && movable.length > 2) {
    let best = { days: [...days], waiting: [...waiting], total: total() };
    for (let round = 0, better = 0; round < ROUNDS && round - better < GIVE_UP_AFTER; round++) {
      days = [...best.days];
      waiting = [...best.waiting];
      // A corner of the map: one place and those around it. Every third time, two whole days.
      const centre = movable[round % movable.length].stop;
      const out = new Set<string>();
      if (round % 3 === 2) {
        const here = Math.max(0, dayOf(centre.id));
        const there = (here + 1 + (Math.floor(round / 3) % (days.length - 1))) % days.length;
        for (const s of [...days[here].visits, ...days[there].visits]) if (byId.has(s.id)) out.add(s.id);
      } else {
        const near = [...movable].sort((a, b) => haversineKm(centre.coordinates!, a.stop.coordinates!) - haversineKm(centre.coordinates!, b.stop.coordinates!));
        for (const c of near.slice(0, 3 + (round % 5))) out.add(c.stop.id);
      }
      for (const [i, day] of days.entries()) for (const s of day.visits) if (out.has(s.id)) days[i] = taking(i, days[i], s.id);

      // Whoever has the most to lose by waiting goes first.
      const back = candidates.filter((c) => out.has(c.stop.id) || waiting.includes(c));
      waiting = [];
      while (back.length > 0) {
        const choices = back.map((c) => ({ c, at: options(c) }));
        const next = choices.reduce((a, b) => ((b.at?.regret ?? -1) > (a.at?.regret ?? -1) ? b : a));
        back.splice(back.indexOf(next.c), 1);
        if (next.at) days[next.at.index] = next.at.state;
        else waiting.push(next.c);
      }
      settle(false);
      const now = total();
      if (now < best.total - 1) {
        best = { days: [...days], waiting: [...waiting], total: now };
        better = round;
      }
    }
    ({ days, waiting } = best);
    settle(true);
  }

  return days.map((d) => bestOrder(d.frame, d.visits).visits);
}
