import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import { placeToStop } from "@/modules/itinerary/planner/allocate";
import { bestSlot } from "@/modules/itinerary/planner/fits";
import { atRestaurant, isUntouchedMeal, neighbours, pickRestaurant, suits } from "@/modules/itinerary/planner/meals";
import { contextForDay, mealLabel, retimeDay, type EngineEnv } from "@/modules/itinerary/planner/schedule";

const isMiddle = (s: ItineraryStop) => s.stopType !== "transfer" && s.stopType !== "return";

/** A meal slot with nowhere picked. */
export const emptyMeal = (meal: ItineraryStop): ItineraryStop => ({
  ...meal,
  placeId: "",
  placeName: mealLabel(meal.mealType),
  coordinates: undefined,
  category: undefined,
  autoPicked: undefined,
  fixedStartTime: undefined,
  locked: undefined,
});

/** The stops with one put at `index` (travel and return not counted), or where it disturbs the day least. */
function withStop(day: ItineraryDay, stop: ItineraryStop, env: EngineEnv, index?: number): ItineraryStop[] {
  const middle = day.stops.filter((s) => isMiddle(s) && s.id !== stop.id);
  const at = Math.min(Math.max(index ?? bestSlot(day, stop, env).index, 0), middle.length);
  return [
    ...day.stops.filter((s) => s.stopType === "transfer"),
    ...middle.slice(0, at),
    stop,
    ...middle.slice(at),
    ...day.stops.filter((s) => s.stopType === "return"),
  ];
}

/** The day's meal a restaurant could be, when nobody has chosen that meal yet. */
function mealFor(place: Place, day: ItineraryDay, env: EngineEnv): ItineraryStop | undefined {
  const only: EngineEnv = { ...env, foodPlaces: [place], mealWishes: new Set([place.googlePlaceId!]) };
  const start = contextForDay(env, day).startPoint;
  return day.stops
    .flatMap((meal, i) => {
      if (!isUntouchedMeal(meal) || !suits(place, meal.mealType ?? "lunch")) return [];
      const pick = pickRestaurant({ env: only, date: day.date, meal, ...neighbours(day, i, start), used: new Set(), today: new Set() });
      return pick ? [{ meal, score: pick.score + (meal.placeId ? 0 : 20) }] : [];
    })
    .sort((a, b) => b.score - a.score)[0]?.meal;
}

/** Puts a place on a day because someone said so. Wherever it was before, it's only there now: its
 * old day closes up (or has that meal to pick again). Without an index it goes where it disturbs the
 * day least, and a restaurant becomes the day's meal when that is still open. Null when there is
 * nothing to change. */
export function placeOnDay(
  days: ItineraryDay[],
  place: Place,
  toDayNumber: number,
  env: EngineEnv,
  index?: number,
): { changed: ItineraryDay[]; from?: ItineraryDay } | null {
  const id = place.googlePlaceId!;
  const to = days.find((d) => d.dayNumber === toDayNumber)!;
  const isIt = (s: ItineraryStop) => s.placeId === id && isMiddle(s);
  const here = to.stops.find(isIt);
  const others = days.filter((d) => d !== to && d.stops.some(isIt));
  if (here && index === undefined && others.length === 0) return null;

  const cleared = others.map((d) =>
    retimeDay({ ...d, stops: d.stops.flatMap((s) => (!isIt(s) ? [s] : s.stopType === "meal" ? [emptyMeal(s)] : [])) }, env).day,
  );
  const old = others.flatMap((d) => d.stops.filter(isIt)).sort((a, b) => Number(a.stopType === "meal") - Number(b.stopType === "meal"))[0];
  const finish = (stops: ItineraryStop[]) => ({ changed: [...cleared, retimeDay({ ...to, stops }, env).day], from: others[0] });

  if (here) return finish(index === undefined ? to.stops : withStop(to, { ...here, autoPicked: undefined }, env, index));

  // A meal stays that meal: it takes the place of the one the planner had there.
  if (old?.stopType === "meal") {
    const same = to.stops.find((s) => s.stopType === "meal" && s.mealType === old.mealType);
    if (!same) return finish(withStop(to, { ...old, legId: to.legId ?? old.legId, autoPicked: undefined }, env, index));
    if (isUntouchedMeal(same)) {
      const taken = { ...atRestaurant(same, place), autoPicked: undefined, fixedStartTime: old.fixedStartTime, notes: old.notes, cost: old.cost };
      return finish(to.stops.map((s) => (s.id === same.id ? taken : s)));
    }
  }
  if (!old && index === undefined) {
    const meal = mealFor(place, to, env);
    if (meal) return finish(to.stops.map((s) => (s.id === meal.id ? { ...atRestaurant(s, place), autoPicked: undefined } : s)));
  }
  const fresh = placeToStop(place, env.trip, to.legId);
  const stop: ItineraryStop = old && old.stopType !== "meal" ? { ...old, legId: to.legId ?? old.legId } : { ...fresh, fixedStartTime: old?.fixedStartTime, notes: old?.notes, cost: old?.cost };
  return finish(withStop(to, { ...stop, userAdded: true, autoPicked: undefined, status: undefined }, env, index));
}
