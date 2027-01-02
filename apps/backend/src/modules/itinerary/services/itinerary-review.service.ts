import { ItineraryRepository } from "@/repositories/itinerary.repository";
import { TripRepository } from "@/repositories/trip.repository";
import type { ActionResult } from "@/lib/response";
import { PlacesService } from "@/modules/places/services/places.service";
import { learnAccess } from "@/modules/places/services/place-access.service";
import type { Itinerary, ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { placeToStop } from "@/modules/itinerary/planner/allocate";
import { changeDay, type DayChangeNote } from "@/modules/itinerary/planner/change-day";
import { planLate, type LatePlan } from "@/modules/itinerary/planner/late";
import { canTakeStops, fitsForStop, type SlotFit } from "@/modules/itinerary/planner/fits";
import { reviewDay, reviewPlan, type DayReview, type PlanReview } from "@/modules/itinerary/planner/review";
import { localDate } from "@/modules/itinerary/planner/sun";
import { haversineKm, parseTimeToMinutes } from "@/utils/geo";
import { emptyDays, isEatery } from "@/modules/itinerary/services/itinerary-engine.service";
import { buildEnv, placeIdsInDays } from "@/modules/itinerary/services/schedule-env.service";
import { fitsSchema, latePreviewSchema, previewDayChangeSchema } from "@/modules/itinerary/validators/itinerary.validator";
import {
  assignPlaceToLeg,
  buildPlaceLegHints,
  getAggregatedSelectedPlaceIds,
  getEffectiveLegs,
} from "@/modules/trips/utils/trip-leg.utils";

/** Enough to suggest from without checking hundreds of places on every save. */
const MAX_IDEAS = 40;

function unplannedIds(trip: Trip, itinerary: Pick<Itinerary, "days" | "optionalPlaces">): string[] {
  const onPlan = new Set(placeIdsInDays(itinerary.days));
  return [...new Set([...itinerary.optionalPlaces.map((p) => p.placeId), ...getAggregatedSelectedPlaceIds(trip)])].filter(
    (id) => id && !onPlan.has(id),
  );
}

/** Every day's verdict and numbers, and what's worth fixing. Worked out fresh each time, never
 * stored, so it's always about the plan as it is now. */
export async function buildReview(trip: Trip, itinerary: Itinerary): Promise<PlanReview> {
  const env = await buildEnv(trip, [...placeIdsInDays(itinerary.days), ...itinerary.optionalPlaces.map((p) => p.placeId)]);
  const pool = getEffectiveLegs(trip).flatMap((l) => l.discoveryPoolIds.slice(0, MAX_IDEAS));
  const discovered = await PlacesService.getCachedPlaces([...new Set(pool)]);
  const waiting = unplannedIds(trip, itinerary)
    .map((id) => env.placesById.get(id))
    .filter((p): p is Place => Boolean(p));
  const ideas = [...waiting, ...discovered].filter((p) => !isEatery(p));
  const at = getEffectiveLegs(trip)[0]?.hotelCoordinates ?? discovered.find((p) => p.coordinates)?.coordinates;
  return reviewPlan(itinerary.days, itinerary.optionalPlaces, env, { ideas, today: localDate(at, trip.destinationCountry) });
}

/** Places nobody asked about yet: what comes of it shows the next time the plan is read. */
function learnInBackground(trip: Trip, itinerary: Itinerary): void {
  const ids = [...new Set([...placeIdsInDays(itinerary.days), ...getAggregatedSelectedPlaceIds(trip)])];
  void PlacesService.getCachedPlaces(ids)
    .then(learnAccess)
    .catch(() => {});
}

/** Adds the review to any result that carries a plan. A plan without its review is still a plan, so
 * a failure here never hides the plan itself. */
export async function withReview<T extends object>(
  userId: string,
  tripId: string,
  result: ActionResult<T>,
): Promise<ActionResult<T & { review?: PlanReview }>> {
  if (!result.success || !result.data) return result;
  const itinerary = (result.data as { itinerary?: Itinerary | null }).itinerary;
  if (!itinerary || itinerary.days.length === 0) return result;
  try {
    const trip = await TripRepository.findByIdForUser(tripId, userId);
    if (!trip) return result;
    learnInBackground(trip, itinerary);
    return { ...result, data: { ...result.data, review: await buildReview(trip, itinerary) } };
  } catch (err) {
    console.error("Couldn't review the plan", err);
    return result;
  }
}

export type DayFit = Omit<SlotFit, "stops" | "cost">;

export interface IdeaFit {
  placeId: string;
  stopId?: string;
  name: string;
  category?: string;
  coordinates?: { lat: number; lng: number };
  rating?: number;
  userRatingCount?: number;
  openingHours?: string[];
  /** How long to plan for it. */
  minutes: number;
  /** Why it isn't on the plan, when the planner left it out. */
  reason?: string;
  /** Every day it could go on, best first. */
  fits: DayFit[];
}

const slim = ({ stops: _stops, cost: _cost, ...fit }: SlotFit): DayFit => fit;

/** What could take a stop's place that day: things nearby from the traveller's ideas and what was
 * found around the city, each tried on the day without the stop. */
const MAX_SWAPS = 12;
const SWAP_KM = 25;

/** Where things fit: for one stop already on the plan (`stopId`), for one place (`placeId`), or for
 * everything the traveller picked that isn't on a day yet. */
export async function getFits(userId: string, input: unknown): Promise<ActionResult<{ ideas: IdeaFit[] }>> {
  const parsed = fitsSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { tripId, stopId, placeId, insteadOf } = parsed.data;

  const trip = await TripRepository.findByIdForUser(tripId, userId);
  if (!trip) return { success: false, error: "Trip not found" };
  const saved = await ItineraryRepository.findByTripId(tripId);
  // Before the days are planned, a place can still be tried on them.
  const started = Boolean(saved?.days.length);
  if (!started && !placeId) return { success: false, error: "Itinerary not found" };

  const known = { days: saved?.days ?? [], optionalPlaces: saved?.optionalPlaces ?? [] };
  const ids = stopId ? [] : placeId ? [placeId] : unplannedIds(trip, known).slice(0, MAX_IDEAS);
  const env = await buildEnv(trip, [...placeIdsInDays(known.days), ...ids]);
  const itinerary = started ? known : { ...known, days: emptyDays(env) };
  const open = itinerary.days.filter((d) => canTakeStops(d) && !d.stops.some((s) => s.status));

  const describe = (stop: ItineraryStop, days: ItineraryDay[]): IdeaFit => {
    const place = env.placesById.get(stop.placeId);
    return {
      placeId: stop.placeId,
      name: stop.placeName,
      category: stop.category,
      coordinates: stop.coordinates,
      rating: place?.rating,
      userRatingCount: place?.userRatingCount,
      openingHours: place?.weekdayDescriptions,
      minutes: stop.visitDurationMinutes,
      reason: itinerary.optionalPlaces.find((p) => p.placeId === stop.placeId)?.reason,
      fits: fitsForStop(stop, days, env).map(slim),
    };
  };

  if (insteadOf) {
    const day = itinerary.days.find((d) => d.stops.some((s) => s.id === insteadOf));
    const stop = day?.stops.find((s) => s.id === insteadOf);
    if (!day || !stop) return { success: false, error: "Stop not found" };
    const leg = getEffectiveLegs(trip).find((l) => !day.legId || l.id === day.legId);
    const nearIds = [...unplannedIds(trip, itinerary), ...(leg ? [...leg.discoveryPoolIds, ...leg.marketPoolIds] : [])];
    const onPlan = new Set(placeIdsInDays(itinerary.days));
    const here = stop.coordinates;
    const near = (await PlacesService.getCachedPlaces([...new Set(nearIds)].filter((id) => !onPlan.has(id))))
      .filter((p) => p.coordinates && !isEatery(p))
      .map((p) => ({ p, km: here ? haversineKm(here, p.coordinates!) : 0 }))
      .filter((x) => x.km <= SWAP_KM)
      .sort((a, b) => a.km - b.km)
      .slice(0, MAX_SWAPS)
      .map((x) => x.p);
    for (const p of near) env.placesById.set(p.googlePlaceId!, p);
    const without = { ...day, stops: day.stops.filter((s) => s.id !== insteadOf) };
    const order = { yes: 0, tight: 1, no: 2 };
    const ideas = near
      .map((p) => describe(placeToStop(p, trip, day.legId), [without]))
      .filter((i) => i.fits.length > 0)
      .sort((a, b) => order[a.fits[0].verdict] - order[b.fits[0].verdict]);
    return { success: true, data: { ideas } };
  }

  if (stopId) {
    const from = itinerary.days.find((d) => d.stops.some((s) => s.id === stopId));
    const stop = from?.stops.find((s) => s.id === stopId);
    if (!from || !stop) return { success: false, error: "Stop not found" };
    return {
      success: true,
      data: { ideas: [{ ...describe(stop, open.filter((d) => d.dayNumber !== from.dayNumber)), stopId }] },
    };
  }

  const legs = getEffectiveLegs(trip);
  const hints = buildPlaceLegHints(trip);
  const ideas = ids
    .map((id) => env.placesById.get(id))
    .filter((p): p is Place => Boolean(p?.googlePlaceId))
    .map((place) => {
      const leg = assignPlaceToLeg(place, legs, hints);
      const days = open.filter((d) => !leg || !d.legId || d.legId === leg.id);
      return describe(placeToStop(place, trip, leg?.id), days);
    });
  return { success: true, data: { ideas } };
}

/** The rest of a day when setting off at `time` instead, without saving it. */
export async function previewLate(userId: string, input: unknown): Promise<ActionResult<Omit<LatePlan, "day"> & { endsAt?: string }>> {
  const parsed = latePreviewSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { tripId, dayNumber, time, fromStopId, skipStopId } = parsed.data;

  const trip = await TripRepository.findByIdForUser(tripId, userId);
  if (!trip) return { success: false, error: "Trip not found" };
  const itinerary = await ItineraryRepository.findByTripId(tripId);
  const day = itinerary?.days.find((d) => d.dayNumber === dayNumber);
  if (!day) return { success: false, error: "Day not found" };

  const env = await buildEnv(trip, placeIdsInDays([day]));
  const { lines, skip } = planLate(day, env, { fromMinutes: parseTimeToMinutes(time), fromStopId, skipStopId });
  return { success: true, data: { lines, skip, endsAt: lines.at(-1)?.after } };
}

/** What a ready-made change would do to a day, without saving it. */
export async function previewDayChange(
  userId: string,
  input: unknown,
): Promise<ActionResult<{ possible: boolean; reason?: string; notes: DayChangeNote[]; day: ItineraryDay; before: DayReview; after: DayReview }>> {
  const parsed = previewDayChangeSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { tripId, dayNumber, change } = parsed.data;

  const trip = await TripRepository.findByIdForUser(tripId, userId);
  if (!trip) return { success: false, error: "Trip not found" };
  const itinerary = await ItineraryRepository.findByTripId(tripId);
  const day = itinerary?.days.find((d) => d.dayNumber === dayNumber);
  if (!day) return { success: false, error: "Day not found" };

  const env = await buildEnv(trip, placeIdsInDays([day]));
  const result = changeDay(day, change, env);
  return {
    success: true,
    data: {
      possible: !result.reason,
      reason: result.reason,
      notes: result.notes,
      day: result.day,
      before: reviewDay(day, env),
      after: reviewDay(result.day, env),
    },
  };
}
