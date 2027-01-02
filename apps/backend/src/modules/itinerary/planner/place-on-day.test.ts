import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { ItineraryDay } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { placeOnDay } from "@/modules/itinerary/planner/place-on-day";
import { onOneClock } from "@/modules/itinerary/planner/pace";
import { collectPreservedStops, emptyDays, estimateTravelLookup, generateItineraryDays, type EngineEnv } from "@/modules/itinerary/services/itinerary-engine.service";

/** `assert.ok` without a message re-reads the compiled file to quote the check, which takes minutes. */
function ok(value: unknown, message = "check failed"): asserts value {
  assert.ok(value, message);
}

const indore = JSON.parse(readFileSync(new URL("./fixtures/indore.json", import.meta.url), "utf8")) as { trip: Trip };
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const PALOLEM = { lat: 15.0, lng: 74.02 };
const SIOLIM = { lat: 15.62, lng: 73.77 };
let n = 0;
const place = (name: string, at: { lat: number; lng: number }, extra: Partial<Place> = {}): Place => ({
  googlePlaceId: `p${++n}`,
  name,
  city: "Goa",
  country: "India",
  category: "Beach",
  source: "google",
  rating: 4.4,
  userRatingCount: 2000,
  coordinates: at,
  ...extra,
});
const eatery = (name: string, at: { lat: number; lng: number }) =>
  place(name, at, { category: "Restaurant", subCategory: "restaurant", weekdayDescriptions: WEEK.map((d) => `${d}: 11:00 AM – 11:00 PM`) });

/** Two nights in the south, three in the north, with the move on the 25th. */
function goa(places: Place[], food: Place[] = []): EngineEnv {
  const leg = (id: string, name: string, startDate: string, endDate: string, at: typeof PALOLEM, order: number, ids: string[]) => ({
    ...indore.trip.legs[0],
    id,
    name,
    baseCity: name,
    startDate,
    endDate,
    order,
    dayTrips: [],
    dayTripAreas: [],
    placeAreas: {},
    hotelCoordinates: at,
    selectedPlaceIds: ids,
    discoveryPoolIds: ids,
    stays: [{ id: `s-${id}`, name: `${name} house`, coordinates: at, checkInDate: startDate, checkOutDate: id === "south" ? "2027-01-25" : "2027-01-28" }],
  });
  const south = places.filter((p) => p.coordinates!.lat < 15.3).map((p) => p.googlePlaceId!);
  const north = places.filter((p) => p.coordinates!.lat >= 15.3).map((p) => p.googlePlaceId!);
  const trip = {
    ...indore.trip,
    startDate: "2027-01-23",
    endDate: "2027-01-28",
    useFlexibleSchedule: false,
    interests: [],
    legs: [leg("south", "Palolem", "2027-01-23", "2027-01-24", PALOLEM, 0, south), leg("north", "Siolim", "2027-01-25", "2027-01-28", SIOLIM, 1, north)],
    transfers: [{ id: "t", date: "2027-01-25", fromLegId: "south", toLegId: "north", label: "Cab north", estimatedTravelMinutes: 150 }],
  } as unknown as Trip;
  return { trip, placesById: new Map([...places, ...food].map((p) => [p.googlePlaceId!, p])), travel: estimateTravelLookup("Cab"), foodPlaces: food };
}

const near = (at: { lat: number; lng: number }, i: number) => ({ lat: at.lat + i * 0.012, lng: at.lng + i * 0.004 });
const daysWith = (days: ItineraryDay[], p: Place) => days.filter((d) => d.stops.some((s) => s.placeId === p.googlePlaceId)).map((d) => d.dayNumber);
const merge = (days: ItineraryDay[], changed: ItineraryDay[]) => days.map((d) => changed.find((c) => c.dayNumber === d.dayNumber) ?? d);
function inOrder(day: ItineraryDay) {
  let previous = 0;
  for (const { stop, start, end } of onOneClock(day.stops)) {
    ok(start >= previous, `${stop.placeName} starts before the last stop ends`);
    previous = end;
  }
}

function setup() {
  const sights = [...[1, 2, 3].map((i) => place(`South ${i}`, near(PALOLEM, i))), ...[1, 2, 3, 4].map((i) => place(`North ${i}`, near(SIOLIM, i)))];
  const spare = place("Spare", near(SIOLIM, 2.5));
  const food = [...[1, 2, 3].map((i) => eatery(`South table ${i}`, near(PALOLEM, i + 0.3))), ...[1, 2, 3, 4].map((i) => eatery(`North table ${i}`, near(SIOLIM, i + 0.3)))];
  const env = goa([...sights, spare], food);
  return { env, sights, spare, food, days: generateItineraryDays(env, sights).days };
}

describe("putting a place on a day", () => {
  it("adds one that wasn't on any day, and keeps it there when planned again", () => {
    const { env, sights, spare, days } = setup();
    const put = placeOnDay(days, spare, 4, env)!;
    assert.equal(put.from, undefined);
    assert.deepEqual(put.changed.map((d) => d.dayNumber), [4]);
    inOrder(put.changed[0]);
    const after = merge(days, put.changed);
    assert.deepEqual(daysWith(after, spare), [4]);
    const again = generateItineraryDays(env, [...sights, spare], collectPreservedStops(after)).days;
    assert.deepEqual(daysWith(again, spare), [4]);
  });

  it("moves one that was already on a day: it is only on the new one", () => {
    const { env, sights, days } = setup();
    for (const p of sights) {
      const [was] = daysWith(days, p);
      ok(was, `${p.name} was planned`);
      const to = was === 5 ? 4 : 5;
      const put = placeOnDay(days, p, to, env)!;
      assert.equal(put.from?.dayNumber, was);
      const after = merge(days, put.changed);
      assert.deepEqual(daysWith(after, p), [to]);
      after.forEach(inOrder);
      // Nothing else went missing.
      const visits = (ds: ItineraryDay[]) => ds.flatMap((d) => d.stops.filter((s) => s.stopType !== "meal").map((s) => s.placeName)).sort();
      assert.deepEqual(visits(after), visits(days));
    }
  });

  it("moves it within its own day when told where, and changes nothing when not", () => {
    const { env, days } = setup();
    const day = days.find((d) => d.stops.filter((s) => s.stopType === "sight").length >= 2)!;
    const last = [...day.stops].reverse().find((s) => s.stopType === "sight")!;
    const p = env.placesById.get(last.placeId)!;
    assert.equal(placeOnDay(days, p, day.dayNumber, env), null);
    const put = placeOnDay(days, p, day.dayNumber, env, 0)!;
    // A meal nobody has chosen keeps to its own hour, so it can still come before.
    const first = put.changed[0].stops.find((s) => s.stopType === "sight")!;
    assert.equal(first.placeId, p.googlePlaceId);
    assert.deepEqual(daysWith(merge(days, put.changed), p), [day.dayNumber]);
  });

  it("makes a restaurant the day's meal instead of a second one", () => {
    const { env, food, days } = setup();
    const used = new Set(days.flatMap((d) => d.stops.map((s) => s.placeId)));
    const extra = eatery("New table", near(SIOLIM, 1.5));
    env.placesById.set(extra.googlePlaceId!, extra);
    ok(food.some((f) => used.has(f.googlePlaceId!)), "the plan has restaurants");
    const meals = (d: ItineraryDay) => d.stops.filter((s) => s.stopType === "meal").length;
    const before = days.find((d) => d.dayNumber === 5)!;
    const put = placeOnDay(days, extra, 5, env)!;
    const after = put.changed[0];
    assert.equal(meals(after), meals(before));
    const stop = after.stops.find((s) => s.placeId === extra.googlePlaceId)!;
    assert.equal(stop.stopType, "meal");
    assert.equal(stop.autoPicked, undefined);
  });

  it("moves a meal's restaurant to the same meal of another day and leaves that meal open", () => {
    const { env, days } = setup();
    const from = days.find((d) => d.dayNumber === 5)!;
    const meal = from.stops.find((s) => s.stopType === "meal" && s.placeId && s.mealType === "dinner") ?? from.stops.find((s) => s.stopType === "meal" && s.placeId)!;
    const p = env.placesById.get(meal.placeId)!;
    const put = placeOnDay(days, p, 4, env)!;
    const after = merge(days, put.changed);
    assert.deepEqual(daysWith(after, p), [4]);
    const moved = after[3].stops.filter((s) => s.stopType === "meal" && s.mealType === meal.mealType);
    assert.equal(moved.length, 1);
    assert.equal(moved[0].placeId, p.googlePlaceId);
    const left = after[4].stops.find((s) => s.stopType === "meal" && s.mealType === meal.mealType)!;
    assert.equal(left.placeId, "");
  });

  it("clears every other day when a place was on two", () => {
    const { env, spare, days } = setup();
    const once = merge(days, placeOnDay(days, spare, 4, env)!.changed);
    const stop = once[3].stops.find((s) => s.placeId === spare.googlePlaceId)!;
    const twice = once.map((d) => (d.dayNumber === 5 ? { ...d, stops: [{ ...stop, id: "copy" }, ...d.stops] } : d));
    assert.deepEqual(daysWith(merge(twice, placeOnDay(twice, spare, 6, env)!.changed), spare), [6]);
  });

  it("works before the days are planned, and the plan is then built around it", () => {
    const { env, sights, spare } = setup();
    const blank = emptyDays(env);
    assert.equal(blank.length, 6);
    assert.deepEqual(blank.map((d) => d.legId), ["south", "south", "north", "north", "north", "north"]);
    assert.deepEqual(blank.map((d) => d.stops.length), [0, 0, 1, 0, 0, 0]);
    const after = merge(blank, placeOnDay(blank, spare, 6, env)!.changed);
    assert.deepEqual(daysWith(after, spare), [6]);
    const planned = generateItineraryDays(env, [...sights, spare], collectPreservedStops(after)).days;
    assert.deepEqual(daysWith(planned, spare), [6]);
    for (const p of sights) assert.equal(daysWith(planned, p).length, 1, p.name);
  });
});
