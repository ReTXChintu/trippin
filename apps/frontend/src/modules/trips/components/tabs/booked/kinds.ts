import type { IconName } from "@/components/ui/icons";
import type { TripLeg, TripStay } from "@/modules/trips/types/trip-leg.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import type { BookingType, ExpenseCategory, TripBooking } from "@/modules/trips/types/trip-extras.types";
import { addDays } from "@/modules/trips/utils/stay.utils";
import { daysBetween, minutesOf, spell } from "@/utils/words";

/** What can be booked, in the server's words and ours. The phone says them the same way. */
export const BOOKING_KINDS: Record<BookingType, { label: string; icon: IconName }> = {
  flight: { label: "Flight", icon: "plane" },
  train: { label: "Train", icon: "route" },
  bus: { label: "Bus", icon: "cab" },
  car: { label: "Car", icon: "cab" },
  ferry: { label: "Boat", icon: "boat" },
  restaurant: { label: "Table", icon: "eat" },
  tour: { label: "Tour", icon: "nav" },
  ticket: { label: "Ticket", icon: "ticket" },
  other: { label: "Something else", icon: "note" },
};

export const SPEND_KINDS: Record<ExpenseCategory, { label: string; icon: IconName; color: string }> = {
  stay: { label: "Beds", icon: "bed", color: "c1" },
  transport: { label: "Getting around", icon: "cab", color: "c2" },
  food: { label: "Food", icon: "eat", color: "c3" },
  activities: { label: "Sights and tickets", icon: "ticket", color: "c4" },
  shopping: { label: "Shopping", icon: "market", color: "c5" },
  other: { label: "Everything else", icon: "note", color: "cOther" },
};

/** A journey between two towns of the trip. */
export interface Hop {
  id: string;
  date: string;
  from: string;
  to: string;
}

export function hopsOf(trip: Trip, legs: TripLeg[]): Hop[] {
  const town = (id: string) => {
    const leg = legs.find((l) => l.id === id);
    return leg ? leg.name || leg.baseCity : "";
  };
  return (trip.transfers ?? [])
    .map((t) => ({ id: t.id, date: t.date.slice(0, 10), from: town(t.fromLegId), to: town(t.toLegId) }))
    .filter((h) => h.id && h.to)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** "2 h 40 min" from start to end, when both are known. */
export function takes(b: TripBooking): string | undefined {
  const from = minutesOf(b.startTime);
  const to = minutesOf(b.endTime);
  if (from === null || to === null) return undefined;
  const m = daysBetween(b.startDate, b.endDate || b.startDate) * 1440 + to - from;
  return m > 0 ? spell(m) : undefined;
}

/** Every night in a town: from the day you come to the day before you move on. */
export function nightsOf(leg: TripLeg): string[] {
  const out: string[] = [];
  for (let d = leg.startDate; d < (leg.leaveDate ?? leg.endDate); d = addDays(d, 1)) out.push(d);
  return out;
}

/** What is open at the side of the Booked tab. */
export type BookedSheet =
  | { t: "choose" }
  | { t: "booking"; draft: Partial<TripBooking>; hop?: string }
  | { t: "seeBooking"; id: string }
  | { t: "stay"; legId: string; draft: Partial<TripStay> }
  | { t: "seeStay"; legId: string; id: string }
  | { t: "find"; legId: string };

/** Links people paste often have no https in front. */
export const linkOf = (url: string): string => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
