import { getOwnerApiKeysForTripDto } from "@/lib/services/trip-api-keys.service";
import { MEAL_SUGGESTION_RADIUS_METERS, RESTAURANT_TYPES } from "@/constants/google-places";
import { PlacesService } from "@/modules/places/services/places.service";
import { mapSearchResultToPlace } from "@/modules/places/utils/google-places.mapper";
import { PlaceCacheRepository } from "@/repositories/place-cache.repository";
import { estimateTravelLookup, isEatery, type EngineEnv } from "@/modules/itinerary/services/itinerary-engine.service";
import { isEmptyMeal, neighbours } from "@/modules/itinerary/planner/meals";
import { contextForDay, withLastStretch } from "@/modules/itinerary/planner/schedule";
import type { ItineraryDay } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { getAggregatedFoodPoolIds, getAggregatedSelectedPlaceIds } from "@/modules/trips/utils/trip-leg.utils";
import { haversineKm, type Coordinates } from "@/utils/geo";

export interface ScheduleEnv extends EngineEnv {
  googleMapsKey?: string;
}

export function placeIdsInDays(days: ItineraryDay[]): string[] {
  return days.flatMap((d) => d.stops.map((s) => s.placeId)).filter((id) => id && !id.startsWith("transfer-"));
}

/** Everything the planner needs to know about a trip: its places, the restaurants already found for
 * it, how long hops take, and the owner's Maps key for real routes. */
export async function buildEnv(trip: Trip, placeIds: string[], extraPlaces: Place[] = []): Promise<ScheduleEnv> {
  const selected = getAggregatedSelectedPlaceIds(trip);
  const pool = getAggregatedFoodPoolIds(trip);
  const cached = await PlacesService.getCachedPlaces([...new Set([...placeIds, ...selected, ...pool].filter(Boolean))]);
  const placesById = new Map<string, Place>();
  for (const place of [...cached, ...extraPlaces]) {
    if (place.googlePlaceId) placesById.set(place.googlePlaceId, place);
  }

  const wishes = selected.filter((id) => {
    const place = placesById.get(id);
    return place && isEatery(place);
  });
  const foodPlaces = [...new Set([...wishes, ...pool])].map((id) => placesById.get(id)).filter((p): p is Place => Boolean(p));

  let googleMapsKey: string | undefined;
  try {
    googleMapsKey = (await getOwnerApiKeysForTripDto(trip)).googleMaps?.trim() || undefined;
  } catch {
    googleMapsKey = undefined;
  }

  const road = estimateTravelLookup(trip.transportationMode);
  return {
    trip,
    placesById,
    road,
    travel: withLastStretch(road, placesById.values()),
    foodPlaces,
    mealWishes: new Set(wishes),
    googleMapsKey,
  };
}

/** Each search is one paid Google call on the trip owner's key. */
const MAX_FOOD_SEARCHES = 8;
const SAME_AREA_KM = 1.2;

/** Meals that still have nowhere to go: looks for restaurants around where you'll be at that time.
 * Returns true when it found some. */
export async function findFoodForEmptyMeals(days: ItineraryDay[], env: ScheduleEnv): Promise<boolean> {
  if (!env.googleMapsKey) return false;
  const spots: { at: Coordinates; city: string }[] = [];
  for (const day of days) {
    const start = contextForDay(env, day).startPoint;
    day.stops.forEach((stop, i) => {
      if (!isEmptyMeal(stop)) return;
      const { from, to } = neighbours(day, i, start);
      const at = from ?? to;
      if (at && !spots.some((s) => haversineKm(s.at, at) < SAME_AREA_KM)) {
        spots.push({ at, city: day.legName ?? env.trip.destinationCity });
      }
    });
  }
  if (spots.length === 0) return false;

  const known = new Set((env.foodPlaces ?? []).map((p) => p.googlePlaceId));
  const found = await Promise.all(
    spots.slice(0, MAX_FOOD_SEARCHES).map(async ({ at, city }) => {
      try {
        const results = await PlacesService.searchNearby({
          location: at,
          radiusMeters: MEAL_SUGGESTION_RADIUS_METERS * 2,
          includedTypes: RESTAURANT_TYPES,
          googleMapsApiKey: env.googleMapsKey!,
        });
        return results.map((r) => mapSearchResultToPlace(r, { city, country: env.trip.destinationCountry }));
      } catch {
        return []; // the meal just stays without a place
      }
    }),
  );
  const fresh = found.flat().filter((p) => p.googlePlaceId && !known.has(p.googlePlaceId));
  if (fresh.length === 0) return false;
  await PlaceCacheRepository.upsertMany(fresh);
  for (const place of fresh) if (!env.placesById.has(place.googlePlaceId!)) env.placesById.set(place.googlePlaceId!, place);
  env.foodPlaces = [...(env.foodPlaces ?? []), ...fresh];
  return true;
}
