import type { Trip } from "@/modules/trips/types/trip.types";
import type { BookingType } from "@/modules/trips/types/trip-extras.types";
import type { TripLeg, TripLegTransfer } from "@/modules/trips/types/trip-leg.types";
import { parseClockTime } from "@/modules/itinerary/utils/place-schedule.utils";
import { parseTimeToMinutes } from "@/utils/geo";

export interface LegDayBounds {
  dayStartMin: number;
  dayEndMin: number;
  skipSightseeing: boolean;
}

/** Minimum available minutes to allocate places on a leg day. */
export const MIN_SIGHTSEEING_WINDOW_MINUTES = 90;

/** A ride there or home, as far as it shapes the day. All in minutes since midnight. */
export interface Journey {
  title: string;
  type: BookingType;
  /** When it leaves, or gets in. */
  at: number;
  /** Going home: set off by now. Arriving: ready to start. */
  free: number;
}

/** From the door to the gate, and from the gate to being ready to go out. */
const GETTING_THERE: Partial<Record<BookingType, { before: number; after: number }>> = {
  flight: { before: 180, after: 75 },
  train: { before: 60, after: 30 },
  bus: { before: 45, after: 30 },
  ferry: { before: 60, after: 30 },
};

const ridesOn = (trip: Trip, date: string, on: "startDate" | "endDate") =>
  (trip.bookings ?? []).filter((b) => GETTING_THERE[b.type] && !b.transferId && (on === "startDate" ? b.startDate : b.endDate || b.startDate) === date);

/** The ticket home on the trip's last day: the first one that leaves. */
export function journeyHome(trip: Trip, date: string): Journey | undefined {
  if (date !== trip.endDate.slice(0, 10)) return undefined;
  const oneDay = trip.startDate.slice(0, 10) === date;
  return ridesOn(trip, date, "startDate")
    .flatMap((b) => {
      const at = b.startTime ? parseClockTime(b.startTime) : undefined;
      // On a day trip the morning's ride is the way there.
      if (at === undefined || (oneDay && at < 14 * 60)) return [];
      return [{ title: b.title, type: b.type, at, free: Math.floor((at - GETTING_THERE[b.type]!.before) / 5) * 5 }];
    })
    .sort((a, b) => a.at - b.at)[0];
}

/** The ride that brings you there on the first day: the last one to get in. */
export function journeyThere(trip: Trip, date: string): Journey | undefined {
  if (date !== trip.startDate.slice(0, 10)) return undefined;
  const oneDay = trip.endDate.slice(0, 10) === date;
  return ridesOn(trip, date, "endDate")
    .flatMap((b) => {
      const at = b.endTime ? parseClockTime(b.endTime) : undefined;
      if (at === undefined || (oneDay && at >= 14 * 60)) return [];
      return [{ title: b.title, type: b.type, at, free: Math.ceil((at + GETTING_THERE[b.type]!.after) / 5) * 5 }];
    })
    .sort((a, b) => b.at - a.at)[0];
}

export function isLegLastDay(leg: TripLeg, date: string): boolean {
  return date === leg.endDate;
}

export function isLegFirstSightseeingDay(
  leg: TripLeg,
  date: string,
  transferOnDay?: TripLegTransfer,
): boolean {
  if (transferOnDay && transferOnDay.toLegId === leg.id) return true;
  return date === leg.startDate;
}

export function getLegDayBounds(
  leg: TripLeg,
  date: string,
  trip: Trip,
  transferOnDay?: TripLegTransfer,
  transferEndMin?: number,
): LegDayBounds {
  const dailyStart = parseTimeToMinutes(trip.dailyStartTime);
  const dailyEnd = parseTimeToMinutes(trip.dailyEndTime);

  let dayStartMin = dailyStart;
  let dayEndMin = dailyEnd;

  const isFirstDay = isLegFirstSightseeingDay(leg, date, transferOnDay);
  const isLastDay = isLegLastDay(leg, date);

  if (isFirstDay) {
    const arrivalMin = leg.arrivalTime
      ? (parseClockTime(leg.arrivalTime) ?? dailyStart)
      : dailyStart;

    if (transferOnDay && transferEndMin != null) {
      dayStartMin = Math.max(arrivalMin, transferEndMin + 30, dailyStart);
    } else {
      dayStartMin = Math.max(arrivalMin, dailyStart);
    }
  }

  const there = journeyThere(trip, date);
  if (there) dayStartMin = Math.max(dayStartMin, there.free);

  const home = journeyHome(trip, date);
  if (home || (isLastDay && leg.departureTime)) {
    const leaves = isLastDay && leg.departureTime ? (parseClockTime(leg.departureTime) ?? dailyEnd) : dailyEnd;
    const depMin = Math.min(leaves, home?.free ?? leaves);
    dayEndMin = Math.min(dailyEnd, depMin);

    const available = dayEndMin - dayStartMin;
    const skipSightseeing =
      depMin <= dailyStart || available < MIN_SIGHTSEEING_WINDOW_MINUTES;

    return { dayStartMin, dayEndMin, skipSightseeing };
  }

  const available = dayEndMin - dayStartMin;
  return {
    dayStartMin,
    dayEndMin,
    skipSightseeing: available < MIN_SIGHTSEEING_WINDOW_MINUTES,
  };
}
