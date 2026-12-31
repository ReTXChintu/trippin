import { ItineraryRepository } from "@/repositories/itinerary.repository";
import { TripRepository } from "@/repositories/trip.repository";
import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import type { Trip } from "@/modules/trips/types/trip.types";

export interface Stamp {
  stopId: string;
  placeId: string;
  name: string;
  category?: string;
  date: string;
  dayNumber: number;
  /** You were there. Otherwise it's still to come. */
  stamped: boolean;
}

export interface PassportPage {
  tripId: string;
  title: string;
  city: string;
  startDate: string;
  endDate: string;
  stamps: Stamp[];
}

export interface Passport {
  places: number;
  /** Between stops you've been to that are a short walk apart. */
  walkedKm: number;
  /** Meals at a restaurant that was on the plan. */
  mealsOut: number;
  pages: PassportPage[];
}

/** Under this, the plan sends you on foot (the same line the apps draw). */
const WALK_KM = 0.9;

const isMealSlot = (s: ItineraryStop) => s.stopType === "meal" && !s.coordinates;
const isStampable = (s: ItineraryStop) => !["transfer", "return", "meal"].includes(s.stopType ?? "");

/** What the ticked-off stops add up to. A trip has a page once something on it is stamped, or while
 * it's the one you're on or going on next. */
export function buildPassport(trips: Trip[], days: Map<string, ItineraryDay[]>, today: string): Passport {
  const out: Passport = { places: 0, walkedKm: 0, mealsOut: 0, pages: [] };
  const day = (iso: string) => iso.slice(0, 10);
  const sorted = [...trips].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const next = [...sorted].reverse().find((t) => day(t.endDate) >= today && t.status !== "archived");

  for (const trip of sorted) {
    const stamps: Stamp[] = [];
    for (const d of days.get(trip.id) ?? []) {
      let been = false; // at the stop before, or at the stay
      for (const [i, s] of d.stops.entries()) {
        const here = s.status === "done";
        if (here && (been || i === 0) && s.travelDistanceKm !== undefined && s.travelDistanceKm < WALK_KM) out.walkedKm += s.travelDistanceKm;
        if (s.status !== "skipped") been = here;
        if (here && s.stopType === "meal" && !isMealSlot(s)) out.mealsOut += 1;
        if (isStampable(s) && s.status !== "skipped") {
          stamps.push({ stopId: s.id, placeId: s.placeId, name: s.placeName, category: s.category, date: day(d.date), dayNumber: d.dayNumber, stamped: here });
        }
      }
    }
    const got = stamps.filter((s) => s.stamped);
    out.places += got.length;
    if (stamps.length === 0 || (got.length === 0 && trip !== next)) continue;
    // Once a trip is over, what you didn't get to is nobody's business.
    const over = day(trip.endDate) < today;
    out.pages.push({ tripId: trip.id, title: trip.title, city: trip.destinationCity, startDate: day(trip.startDate), endDate: day(trip.endDate), stamps: over ? got : stamps });
  }
  // The trip you're on (or going on) comes first.
  out.pages.sort((a, b) => Number(b.tripId === next?.id) - Number(a.tripId === next?.id));
  out.walkedKm = Math.round(out.walkedKm * 10) / 10;
  return out;
}

export async function getPassport(userId: string, today = new Date().toISOString().slice(0, 10)): Promise<Passport> {
  const trips = await TripRepository.findByUser(userId);
  const days = await ItineraryRepository.findDaysByTripIds(trips.map((t) => t.id));
  return buildPassport(trips, days, today);
}
