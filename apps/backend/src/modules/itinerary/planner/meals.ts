import type { ItineraryDay, ItineraryStop, MealType } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import { placeKind } from "@/modules/itinerary/planner/place-profile";
import { contextForDay, isDroppable, openWindows, walkDay, type EngineEnv } from "@/modules/itinerary/planner/schedule";
import { fitVisitToHours } from "@/modules/places/utils/opening-hours.utils";
import { type Coordinates, parseTimeToMinutes } from "@/utils/geo";

/** Extra minutes on the road a meal may cost. */
const MAX_DETOUR: Record<MealType, number> = { breakfast: 12, lunch: 20, tiffin: 12, dinner: 20 };
/** One the traveller picked themselves is worth going a little further for. */
const WISH_DETOUR = 35;

const MAX_TO_BREAKFAST = 20;

const NOT_FOR_A_MEAL = /^(lodging|hotel|gas_station|grocery_store|supermarket|convenience_store|liquor_store|night_club)$/;
const BREAKFAST_TYPES = /^(cafe|bakery|coffee_shop|breakfast_restaurant|brunch_restaurant|juice_shop|south_indian_restaurant|indian_restaurant|vegetarian_restaurant)$/;
const SWEET_TYPES = /^(dessert_shop|ice_cream_shop|confectionery|bakery|coffee_shop|tea_house|juice_shop)$/;

export function suits(place: Place, meal: MealType): boolean {
  const type = place.subCategory ?? "";
  if (NOT_FOR_A_MEAL.test(type)) return false;
  const kind = placeKind(place);
  if (meal === "breakfast") return kind === "cafe" || BREAKFAST_TYPES.test(type);
  if (meal === "tiffin") return kind === "cafe" || SWEET_TYPES.test(type);
  if (SWEET_TYPES.test(type)) return false;
  if (kind === "bar") return meal === "dinner" && type !== "bar";
  return kind === "restaurant" || type === "meal_takeaway";
}

const PRICE_RANK: Record<string, number> = { Free: 0, Inexpensive: 1, Moderate: 2, Expensive: 3, "Very Expensive": 4 };
export function priceRank(place: Pick<Place, "priceLevel"> | undefined): number | undefined {
  return place?.priceLevel ? PRICE_RANK[place.priceLevel] : undefined;
}

export interface MealPick {
  place: Place;
  detour: number;
  score: number;
}

/** The best place to eat between where you are and where you're going next, open at that time. */
export function pickRestaurant(args: {
  env: EngineEnv;
  date: string;
  meal: ItineraryStop;
  from: Coordinates | null;
  to: Coordinates | null;
  /** Already on the plan elsewhere: a second visit is a last resort. */
  used: Set<string>;
  /** On this very day: never twice. */
  today: Set<string>;
  /** Only places cheaper than this. */
  cheaperThan?: number;
}): MealPick | null {
  const { env, date, meal, from, to, used, today, cheaperThan } = args;
  const mealType = meal.mealType ?? "lunch";
  const at = parseTimeToMinutes(meal.arrivalTime);
  const straight = from && to ? env.travel(from, to).minutes : 0;
  let best: MealPick | null = null;

  for (const place of env.foodPlaces ?? []) {
    if (!place.coordinates || !place.googlePlaceId || today.has(place.googlePlaceId)) continue;
    const wish = (env.mealWishes?.has(place.googlePlaceId) ?? false) && !used.has(place.googlePlaceId);
    if (!wish && (!suits(place, mealType) || (place.rating !== undefined && place.rating < 3.7))) continue;
    if (wish && mealType === "breakfast" && !suits(place, mealType)) continue;
    const price = priceRank(place);
    if (cheaperThan !== undefined && (price === undefined || price >= cheaperThan)) continue;

    const there = from ? env.travel(from, place.coordinates).minutes : 0;
    // Nobody wants to drive for an hour before the first coffee.
    if (mealType === "breakfast" && !wish && there > MAX_TO_BREAKFAST) continue;
    const onward = to ? env.travel(place.coordinates, to).minutes : 0;
    const detour = Math.max(0, there + onward - straight);
    if (detour > (wish ? WISH_DETOUR : MAX_DETOUR[mealType])) continue;

    const windows = openWindows(place, date);
    if (windows) {
      const fit = fitVisitToHours(windows, at, Math.min(meal.visitDurationMinutes, 45), date);
      if (fit.unavailable || fit.start - at > 20) continue;
    } else if (mealType === "breakfast" && !wish) {
      continue; // unknown hours are a poor bet at 9 am
    }

    const rating = place.rating ?? 3.9;
    const known = Math.log10((place.userRatingCount ?? 10) + 1);
    const tooFancy =
      price === undefined || !env.trip.budgetLevel || env.trip.budgetLevel === "luxury"
        ? 0
        : Math.max(0, price - (env.trip.budgetLevel === "budget" ? 1 : 2)) * 12;
    const score = (rating - 4) * 14 + known * 3 + (wish ? 60 : 0) - detour - tooFancy - (used.has(place.googlePlaceId) ? 40 : 0);
    if (!best || score > best.score) best = { place, detour, score };
  }
  return best;
}

export function isUntouchedMeal(stop: ItineraryStop): boolean {
  return stop.stopType === "meal" && !stop.fixedStartTime && !stop.status && !stop.locked && (!stop.placeId || Boolean(stop.autoPicked));
}

/** A meal with nowhere picked, also one that has to be at a certain time. */
export const isEmptyMeal = (stop: ItineraryStop): boolean => stop.stopType === "meal" && !stop.placeId && !stop.status && !stop.locked;

export function atRestaurant(stop: ItineraryStop, place: Place): ItineraryStop {
  return {
    ...stop,
    placeId: place.googlePlaceId!,
    placeName: place.name,
    coordinates: place.coordinates ? { lat: place.coordinates.lat, lng: place.coordinates.lng } : undefined,
    category: place.category,
    autoPicked: true,
  };
}

export function neighbours(day: ItineraryDay, index: number, start: Coordinates | null) {
  const from = [...day.stops.slice(0, index)].reverse().find((s) => s.coordinates && s.stopType !== "transfer")?.coordinates ?? start;
  const to = day.stops.slice(index + 1).find((s) => s.coordinates)?.coordinates ?? null;
  return { from, to };
}

/** Gives a day's untouched meals a real place to eat. With `onlyBroken`, restaurants that still work
 * stay as they are: moving one sight shouldn't change where you have dinner. */
export function fillMeals(
  day: ItineraryDay,
  env: EngineEnv,
  used: Set<string>,
  opts: { onlyBroken?: boolean; /** Only meals with nowhere picked. */ onlyEmpty?: boolean } = {},
): ItineraryDay {
  if (!env.foodPlaces?.length || day.dayType === "transfer" || day.dayType === "free") return day;
  const ctx = contextForDay(env, day);
  let current = day;

  for (const id of day.stops.filter(opts.onlyEmpty ? isEmptyMeal : isUntouchedMeal).map((s) => s.id)) {
    const index = current.stops.findIndex((s) => s.id === id);
    const meal = current.stops[index];
    if (!meal) continue;
    if (opts.onlyBroken && !meal.placeId) continue;
    const { from, to } = neighbours(current, index, ctx.startPoint);

    if (opts.onlyBroken && meal.coordinates) {
      const straight = from && to ? env.travel(from, to).minutes : 0;
      const detour = (from ? env.travel(from, meal.coordinates).minutes : 0) + (to ? env.travel(meal.coordinates, to).minutes : 0) - straight;
      const place = env.placesById.get(meal.placeId);
      const windows = place ? openWindows(place, day.date) : null;
      const shut = fitVisitToHours(windows, parseTimeToMinutes(meal.arrivalTime), 30, day.date).unavailable;
      if (!shut && detour <= MAX_DETOUR[meal.mealType ?? "lunch"] + 10) continue;
    }

    if (meal.placeId) used.delete(meal.placeId);
    const today = new Set(current.stops.filter((s) => s.id !== id && s.placeId).map((s) => s.placeId));
    const pick = pickRestaurant({ env, date: day.date, meal, from, to, used, today });
    if (!pick) {
      if (meal.placeId) used.add(meal.placeId);
      continue;
    }
    used.add(pick.place.googlePlaceId!);
    env.placesById.set(pick.place.googlePlaceId!, pick.place);
    const stops = current.stops.map((s) => (s.id === id ? atRestaurant(s, pick.place) : s));
    const walked = walkDay(stops, ctx, { strict: false, autoMeals: false });
    // A restaurant isn't worth missing a sight for.
    const broken = (list: ItineraryStop[]) => list.filter((s) => isDroppable(s) && s.warnings?.length).length;
    if (broken(walked.stops) > broken(current.stops)) continue;
    current = { ...current, stops: walked.stops };
  }
  return current;
}
