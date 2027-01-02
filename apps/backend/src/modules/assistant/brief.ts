import { connectDB } from "@/lib/mongodb";
import { ItineraryRepository } from "@/repositories/itinerary.repository";
import { TripRepository } from "@/repositories/trip.repository";
import { noRoad, placeKind, visitMinutes } from "@/modules/itinerary/planner/place-profile";
import type { PlanReview } from "@/modules/itinerary/planner/review";
import { localDate } from "@/modules/itinerary/planner/sun";
import { buildReview } from "@/modules/itinerary/services/itinerary-review.service";
import { openPlan } from "@/modules/itinerary/services/itinerary.service";
import type { ScheduleEnv } from "@/modules/itinerary/services/schedule-env.service";
import type { Itinerary, ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import { PlacesService } from "@/modules/places/services/places.service";
import type { Place } from "@/modules/places/types/place.types";
import { clock12, weekdayName } from "@/modules/places/utils/opening-hours.utils";
import { tripPeople, type OfflinePerson } from "@/modules/trips/services/trip-offline.service";
import { getTripWeatherForTrip, type DayWeather } from "@/modules/trips/services/trip-weather.service";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { getEffectiveLegs } from "@/modules/trips/utils/trip-leg.utils";
import { getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import { parseTimeToMinutes } from "@/utils/geo";

/** Short names for places and stops, so the model never has to copy a long id. They only mean
 * something within one answer. */
export class Refs {
  private places = new Map<string, string>();
  private stops = new Map<string, string>();
  private back = new Map<string, string>();

  place(id: string): string {
    return this.name(this.places, id, () => `p${this.places.size + 1}`);
  }
  stop(id: string, day: number, nth: number): string {
    return this.name(this.stops, id, () => `d${day}s${nth}`);
  }
  stopNamed(id: string): string | undefined {
    return this.stops.get(id);
  }
  /** The id behind a short name; undefined for one that was made up. */
  id(ref: unknown, kind: "p" | "d"): string | undefined {
    const r = String(ref ?? "").trim().toLowerCase();
    return r.startsWith(kind) ? this.back.get(r) : undefined;
  }
  private name(all: Map<string, string>, id: string, make: () => string): string {
    const known = all.get(id);
    if (known) return known;
    const ref = make();
    all.set(id, ref);
    this.back.set(ref, id);
    return ref;
  }
}

export interface OpenTrip {
  userId: string;
  role: "owner" | "editor" | "viewer";
  trip: Trip;
  plan: Itinerary;
  planned: boolean;
  env: ScheduleEnv;
  review: PlanReview | null;
  weather: DayWeather[];
  people: OfflinePerson[];
  legs: TripLeg[];
  /** Everything the trip knows: planned, picked and found around. */
  places: Map<string, Place>;
  refs: Refs;
}

export async function openTrip(userId: string, tripId: string): Promise<OpenTrip | null> {
  await connectDB();
  const role = await TripRepository.getRole(tripId, userId);
  const opened = role && (await openPlan(userId, tripId));
  if (!role || !opened) return null;
  const { trip, plan, env } = opened;
  const legs = getEffectiveLegs(trip);
  const saved = await ItineraryRepository.findByTripId(tripId);
  const planned = Boolean(saved?.days.length);
  const pool = [...new Set(legs.flatMap((l) => [...l.selectedPlaceIds, ...l.discoveryPoolIds, ...l.foodPoolIds, ...l.marketPoolIds]))];
  const [found, review, weather, people] = await Promise.all([
    PlacesService.getCachedPlaces(pool),
    planned ? buildReview(trip, plan).catch(() => null) : null,
    getTripWeatherForTrip(trip).catch(() => []),
    tripPeople(trip).catch(() => []),
  ]);
  const places = new Map(env.placesById);
  for (const p of found) if (p.googlePlaceId) places.set(p.googlePlaceId, p);
  const refs = new Refs();
  for (const d of plan.days) d.stops.forEach((s, i) => refs.stop(s.id, d.dayNumber, i + 1));
  return { userId, role, trip, plan, planned, env, review, weather, people, legs, places, refs };
}

// --- Words ---------------------------------------------------------------------------------------

export const spell = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);
export const at = (time: string) => clock12(parseTimeToMinutes(time));
export const dayName = (date: string) => `${weekdayName(date).slice(0, 3)} ${Number(date.slice(8, 10))} ${new Date(`${date}T00:00:00Z`).toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}`;
/** What people typed, on one line and not too long. */
export const said = (text: string | undefined, max = 200) => (text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const dayOf = (t: OpenTrip, placeId: string) => t.plan.days.find((d) => d.stops.some((s) => s.placeId === placeId));
export const isPicked = (t: OpenTrip, placeId: string) => t.legs.some((l) => l.selectedPlaceIds.includes(placeId));

/** "p4 Agonda Beach (beach, 4.6 from 1800 reviews, about 2 h), on Day 1". */
export function placeLine(t: OpenTrip, place: Place): string {
  const id = place.googlePlaceId!;
  const day = dayOf(t, id);
  const facts = [
    placeKind(place),
    place.rating ? `${place.rating}${place.userRatingCount ? ` from ${place.userRatingCount} reviews` : ""}` : "",
    `about ${spell(visitMinutes(place, undefined, t.trip.travelStyle))}`,
    place.entryFee ? `entry ${said(place.entryFee, 40)}` : "",
    noRoad(place) ? `NO ROAD: ${said(place.access?.how, 160) || (place.access?.by === "boat" ? "by boat" : "on foot")}${place.access?.minutes ? `, about ${spell(place.access.minutes)} each way, which is counted in every travel time` : ""}` : "",
  ].filter(Boolean);
  return `${t.refs.place(id)} ${said(place.name, 80)} (${facts.join(", ")})${day ? `, on Day ${day.dayNumber}` : isPicked(t, id) ? ", picked, no day yet" : ""}`;
}

function stopLine(t: OpenTrip, d: ItineraryDay, s: ItineraryStop, i: number): string {
  const ref = t.refs.stop(s.id, d.dayNumber, i + 1);
  const way = s.travelDurationMinutes ? `${spell(s.travelDurationMinutes)}${s.travelDistanceKm ? `, ${Math.round(s.travelDistanceKm)} km` : ""} to get there${s.travelSource === "estimate" ? " (estimate)" : ""}` : "";
  const what = s.stopType === "meal" ? `${s.mealType}${s.placeId ? "" : ", nowhere picked"}` : s.stopType === "transfer" ? "moving on" : s.stopType === "return" ? "back to the stay" : "";
  const marks = [
    what,
    way,
    s.locked && "pinned",
    s.fixedStartTime && `fixed at ${at(s.fixedStartTime)}`,
    s.openingHoursToday && `open ${s.openingHoursToday}`,
    s.forSunset && "timed for sunset",
    s.status && s.status,
    s.cost && `costs ${s.cost} ${t.trip.currency}`,
    s.notes && `note: "${said(s.notes)}"`,
  ].filter(Boolean);
  return `  ${ref} ${at(s.arrivalTime)} to ${at(s.departureTime)} ${said(s.placeName, 80)}${s.placeId && t.places.has(s.placeId) ? ` [${t.refs.place(s.placeId)}]` : ""}${marks.length ? `: ${marks.join("; ")}` : ""}`;
}

export function dayText(t: OpenTrip, d: ItineraryDay): string {
  const r = t.review?.days.find((x) => x.dayNumber === d.dayNumber);
  const w = t.weather.find((x) => x.date === d.date);
  const head = [
    `Day ${d.dayNumber}, ${dayName(d.date)}${d.legName ? `, ${d.legName}` : ""}`,
    d.dayType === "transfer" ? "travel day" : d.dayType === "free" ? "free day" : "",
    r && d.stops.length ? `${r.verdict}. ${r.visits} stops, ${spell(r.driveMinutes)} travelling, ${r.km} km, ends ${clock12(r.endMin)}` : d.stops.length ? "" : "nothing on it yet",
    r?.sunset ? `sunset ${at(r.sunset)}` : "",
    w ? `${w.summary.toLowerCase()}, ${Math.round(w.tempMinC)} to ${Math.round(w.tempMaxC)}°C${w.rainChance !== undefined ? `, ${w.rainChance}% chance of rain` : ""}${w.kind === "typical" ? " (last year's weather)" : ""}` : "",
  ].filter(Boolean);
  const name = (id?: string) => d.stops.find((s) => s.id === id)?.placeName;
  const lines = [head.join(". "), ...d.stops.map((s, i) => stopLine(t, d, s, i))];
  for (const i of r?.issues ?? []) lines.push(`  Problem${i.level === "note" ? " (small)" : ""}: ${name(i.stopId) ? `${name(i.stopId)}: ` : ""}${i.text}`);
  for (const g of r?.gaps ?? []) lines.push(`  Free: ${spell(g.minutes)} before ${g.beforeStopId === "home" ? "going back" : name(g.beforeStopId)}${g.idea ? `. ${g.idea.name} [${t.refs.place(g.idea.placeId)}] fits there` : ""}`);
  return lines.join("\n");
}

/** The trip as the model reads it: short, and only what Trippin worked out itself. Booking numbers,
 * links and e-mail addresses stay out of it. */
export function tripText(t: OpenTrip): string {
  const { trip, legs } = t;
  const today = localDate(legs[0]?.hotelCoordinates, trip.destinationCountry);
  const lines = [
    `Trip: ${said(trip.title)}. ${dayName(trip.startDate.slice(0, 10))} to ${dayName(trip.endDate.slice(0, 10))} ${trip.endDate.slice(0, 4)}. Today is ${dayName(today)} ${today.slice(0, 4)}.`,
    `Getting around: ${trip.transportationMode}. Pace: ${trip.travelStyle}. Days run ${at(trip.dailyStartTime)} to ${at(trip.dailyEndTime)}${trip.budgetLevel ? `. Spending: ${trip.budgetLevel}` : ""}${trip.budgetAmount ? `. Budget ${trip.budgetAmount} ${trip.currency}` : ""}.`,
  ];
  if (trip.interests.length) lines.push(`They like: ${said(trip.interests.join(", "), 300)}.`);
  if (trip.notes) lines.push(`Their notes about the trip: "${said(trip.notes, 600)}"`);
  if (t.people.length) lines.push(`Who's going: ${t.people.map((p) => `${said(p.name, 40).split(" ")[0]}${p.id === t.userId ? " (asking now)" : ""}${p.role === "viewer" ? " (only looking)" : ""}`).join(", ")}.`);
  for (const l of legs) {
    const stays = l.stays.map((s) => `${said(s.name, 80)}, ${dayName(s.checkInDate)} to ${dayName(s.checkOutDate)}${s.pricePerNight ? `, ${s.pricePerNight} ${s.currency ?? trip.currency} a night` : ""}`);
    const bare = getUncoveredNights(l);
    lines.push(
      `Town: ${l.name} (${l.baseCity}), ${dayName(l.startDate)} to ${dayName(l.endDate)}. ${stays.length ? `Staying at ${stays.join("; ")}` : l.hotelName ? `Staying at ${said(l.hotelName, 80)}` : "No stay yet"}.${bare.length ? ` No bed for the night of ${bare.map(dayName).join(", ")}.` : ""} ${l.selectedPlaceIds.length} places picked, ${new Set([...l.discoveryPoolIds, ...l.foodPoolIds, ...l.marketPoolIds]).size} known there.`,
    );
  }
  for (const b of trip.bookings) lines.push(`Booked: ${said(b.title, 100)} (${b.type}), ${dayName(b.startDate)}${b.startTime ? ` ${at(b.startTime)}` : ""}${b.endTime ? ` to ${at(b.endTime)}` : ""}${b.fromPlace || b.toPlace ? `, ${said(b.fromPlace, 60)} to ${said(b.toPlace, 60)}` : ""}${b.cost ? `, ${b.cost} ${b.currency ?? trip.currency}` : ""}.`);
  lines.push("", t.planned ? "The plan as it is saved right now:" : "No day has anything on it yet. The days are:", ...t.plan.days.map((d) => dayText(t, d)));
  const waiting = [...new Set([...t.plan.optionalPlaces.map((p) => p.placeId), ...legs.flatMap((l) => l.selectedPlaceIds)])].filter((id) => !dayOf(t, id));
  if (waiting.length) {
    lines.push("", "Picked, but on no day:");
    for (const id of waiting.slice(0, 40)) {
      const p = t.places.get(id);
      const why = t.plan.optionalPlaces.find((o) => o.placeId === id)?.reason;
      if (p) lines.push(`  ${placeLine(t, p)}${why ? `. ${why}` : ""}`);
    }
  }
  const checks = t.review?.checks ?? [];
  if (checks.length) lines.push("", "What Trippin says to look at:", ...checks.map((c) => `  ${c.title}: ${c.detail}`));
  return lines.join("\n");
}

/** For pages outside a trip: which trips there are. */
export function tripsText(trips: Trip[]): string {
  if (!trips.length) return "They have no trips yet.";
  return ["Their trips:", ...trips.map((t, i) => `  t${i + 1} ${said(t.title)}: ${t.startDate.slice(0, 10)} to ${t.endDate.slice(0, 10)}, ${getEffectiveLegs(t).map((l) => l.name).join(", ")}${t.status === "archived" ? " (put away)" : ""}`)].join("\n");
}
