import type { TripLeg, TripLegTransfer, TripStay } from "@/modules/trips/types/trip-leg.types";
import { createEmptyLeg, newTripLegId } from "./trip-leg.utils";
import { addDays } from "./stay.utils";
import { daysBetween } from "@/utils/words";

/** The part of a trip that has dates in it. Every change gives back a new one. */
export interface TripShape {
  startDate: string;
  endDate: string;
  legs: TripLeg[];
  transfers: TripLegTransfer[];
}

/** The day you move on from a town: the day of a move belongs to the next one. */
export function leavesTown(legs: TripLeg[], at: number): string {
  const end = legs[at].endDate;
  const next = legs[at + 1];
  return next && next.startDate > end ? addDays(end, 1) : end;
}

export const nightsIn = (legs: TripLeg[], at: number): number => daysBetween(legs[at].startDate, leavesTown(legs, at));

/** Moves a town and everything dated in it: its stays and its day trips. */
const shiftLeg = (leg: TripLeg, days: number): TripLeg => ({
  ...leg,
  startDate: addDays(leg.startDate, days),
  endDate: addDays(leg.endDate, days),
  stays: (leg.stays ?? []).map((s) => ({ ...s, checkInDate: addDays(s.checkInDate, days), checkOutDate: addDays(s.checkOutDate, days) })),
  dayTrips: leg.dayTrips?.map((d) => (d.date ? { ...d, date: addDays(d.date, days) } : d)),
});

/** The trip runs from its first town to its last. */
function spanned(legs: TripLeg[], transfers: TripLegTransfer[], was: TripShape): TripShape {
  if (legs.length === 0) return { ...was, legs, transfers };
  const inOrder = legs.map((l, order) => ({ ...l, order }));
  return { legs: inOrder, transfers, startDate: inOrder[0].startDate, endDate: inOrder[inOrder.length - 1].endDate };
}

const hop = (from: TripLeg, to: TripLeg): TripLegTransfer => ({
  id: newTripLegId(),
  date: to.startDate,
  fromLegId: from.id,
  toLegId: to.id,
  label: `Travel from ${from.baseCity} to ${to.baseCity}`,
});

/** The whole trip starts on another day; everything in it moves along. */
export function moveTrip(trip: TripShape, start: string): TripShape {
  const days = daysBetween(trip.startDate, start);
  if (days === 0) return trip;
  return {
    startDate: start,
    endDate: addDays(trip.endDate, days),
    legs: trip.legs.map((l) => shiftLeg(l, days)),
    transfers: trip.transfers.map((t) => ({ ...t, date: addDays(t.date, days) })),
  };
}

/** The towns after one, and the travel to them, move by some days. */
function shiftAfter(trip: TripShape, at: number, days: number): Pick<TripShape, "legs" | "transfers"> {
  const later = new Set(trip.legs.slice(at + 1).map((l) => l.id));
  return {
    legs: trip.legs.map((l, i) => (i > at ? shiftLeg(l, days) : l)),
    transfers: trip.transfers.map((t) => (later.has(t.toLegId) ? { ...t, date: addDays(t.date, days) } : t)),
  };
}

/** More or fewer nights in a town; the towns after it move. Also the stays that no longer fit,
 * which come off. */
export function setNights(trip: TripShape, at: number, nights: number): { trip: TripShape; lost: string[] } {
  const change = nights - nightsIn(trip.legs, at);
  if (change === 0 || nights < 0) return { trip, lost: [] };
  const oldEnd = leavesTown(trip.legs, at);
  const end = addDays(oldEnd, change);
  const lost: string[] = [];
  const stays: TripStay[] = [];
  for (const s of trip.legs[at].stays ?? []) {
    if (s.checkInDate >= end) lost.push(s.name);
    // The stay you leave from goes with the day you leave.
    else stays.push(s.checkOutDate > end || (change > 0 && s.checkOutDate === oldEnd) ? { ...s, checkOutDate: end } : s);
  }
  const { legs, transfers } = shiftAfter(trip, at, change);
  legs[at] = {
    ...legs[at],
    endDate: addDays(legs[at].endDate, change),
    stays,
    dayTrips: legs[at].dayTrips?.map((d) => (d.date && d.date > end ? { ...d, date: undefined } : d)),
  };
  return { trip: spanned(legs, transfers, trip), lost };
}

/** Another town at the end of the trip. */
export function addTown(trip: TripShape, town: { name: string; state?: string; country: string }, nights = 2): TripShape {
  const legs = [...trip.legs];
  const last = legs[legs.length - 1];
  const start = last ? last.endDate : trip.startDate;
  // The day you move is the new town's.
  if (last && start > last.startDate) legs[legs.length - 1] = { ...last, endDate: addDays(last.endDate, -1) };
  const leg: TripLeg = { ...createEmptyLeg(legs.length, town.country), name: town.name, baseCity: town.name, state: town.state, startDate: start, endDate: addDays(start, nights) };
  return spanned([...legs, leg], last ? [...trip.transfers, hop(last, leg)] : trip.transfers, trip);
}

/** Takes a town out; the ones after it move up. */
export function removeTown(trip: TripShape, at: number): TripShape {
  if (trip.legs.length < 2) return trip;
  const gone = trip.legs[at];
  const next = trip.legs[at + 1];
  const moved = next ? shiftAfter(trip, at, daysBetween(next.startDate, gone.startDate)) : { legs: [...trip.legs], transfers: trip.transfers };
  // The last town gone: the one before gets its leaving day back.
  if (!next) moved.legs[at - 1] = { ...moved.legs[at - 1], endDate: leavesTown(trip.legs, at - 1) };
  const legs = moved.legs.filter((l) => l.id !== gone.id);
  const transfers = moved.transfers.filter((t) => t.fromLegId !== gone.id && t.toLegId !== gone.id);
  if (next && at > 0) transfers.push(hop(legs[at - 1], legs[at]));
  return spanned(legs, transfers, trip);
}

/** One town changed by hand: its name, times, dates or day trips. */
export function changeTown(trip: TripShape, at: number, fields: Partial<TripLeg>): TripShape {
  return spanned(
    trip.legs.map((l, i) => (i === at ? { ...l, ...fields } : l)),
    trip.transfers,
    trip,
  );
}

/** Another order for the towns. Each keeps its nights; the dates follow. */
export function reorderTown(trip: TripShape, from: number, to: number): TripShape {
  if (to < 0 || to >= trip.legs.length || from === to) return trip;
  const list = trip.legs.map((leg, i) => ({ leg, nights: nightsIn(trip.legs, i) }));
  list.splice(to, 0, ...list.splice(from, 1));
  let day = trip.startDate;
  const legs = list.map(({ leg, nights }, i) => {
    const end = addDays(day, i === list.length - 1 ? nights : Math.max(1, nights) - 1);
    const moved = { ...shiftLeg(leg, daysBetween(leg.startDate, day)), endDate: end };
    day = addDays(end, 1);
    return moved;
  });
  return spanned(legs, legs.slice(1).map((l, i) => hop(legs[i], l)), trip);
}
