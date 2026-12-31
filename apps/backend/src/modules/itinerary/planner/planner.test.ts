import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import {
  collectPreservedStops,
  estimateTravelLookup,
  fillUnscheduledPlaces,
  forceInsertPlaceIntoDay,
  generateItineraryDays,
  moveStopBetweenDays,
  optimizeDayOrder,
  reorderDayStops,
  retimeDay,
  type EngineEnv,
  type LegZones,
} from "@/modules/itinerary/services/itinerary-engine.service";
import { placeToStop } from "@/modules/itinerary/planner/allocate";
import { changeDay } from "@/modules/itinerary/planner/change-day";
import { fitsForStop } from "@/modules/itinerary/planner/fits";
import { planLate, runLate } from "@/modules/itinerary/planner/late";
import { onOneClock } from "@/modules/itinerary/planner/pace";
import { placeKind, visitMinutes } from "@/modules/itinerary/planner/place-profile";
import { reviewDay, reviewPlan } from "@/modules/itinerary/planner/review";
import { localDate, sunTimes } from "@/modules/itinerary/planner/sun";
import { getEffectiveLegs } from "@/modules/trips/utils/trip-leg.utils";
import { getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import { estimateTravelMinutes, minutesToTime, parseTimeToMinutes } from "@/utils/geo";

/** `assert.ok` without a message re-reads the compiled file to quote the check, which takes minutes. */
function ok(value: unknown, message = "check failed"): asserts value {
  assert.ok(value, message);
}

interface Fixture {
  trip: Trip;
  days: ItineraryDay[];
  places: Place[];
}
const indore = () => JSON.parse(readFileSync(new URL("./fixtures/indore.json", import.meta.url), "utf8")) as Fixture;

function indoreEnv(data = indore()): EngineEnv & { places: Place[]; days: ItineraryDay[] } {
  const leg = data.trip.legs[0];
  const zones = (leg.dayTrips ?? []).map((d) => ({ id: d.id, name: d.name, center: d.coordinates, date: d.date }));
  const explicit = new Map(
    Object.entries(leg.placeAreas ?? {}).map(([place, area]) => [place, area === "base" ? -1 : zones.findIndex((z) => z.id === area)]),
  );
  return {
    trip: data.trip,
    places: data.places,
    days: data.days,
    placesById: new Map(data.places.map((p) => [p.googlePlaceId!, p])),
    travel: estimateTravelLookup(data.trip.transportationMode),
    legZones: new Map<string, LegZones>([[leg.id, { base: leg.hotelCoordinates, zones, explicit }]]),
  };
}

const ALL_WEEK = (hours: string) =>
  ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d) => `${d}: ${hours}`);

const STAY = { lat: 15.0, lng: 74.02 };
let nextId = 0;
function place(name: string, lat: number, lng: number, extra: Partial<Place> = {}): Place {
  return {
    googlePlaceId: `p${++nextId}`,
    name,
    city: "Goa",
    country: "India",
    category: "Culture",
    source: "google",
    rating: 4.4,
    userRatingCount: 2000,
    coordinates: { lat, lng },
    ...extra,
  };
}

function goa(places: Place[], opts: { days?: number; trip?: Partial<Trip>; food?: Place[] } = {}): EngineEnv {
  const last = 22 + (opts.days ?? 1);
  const trip = {
    ...indore().trip,
    title: "Goa",
    destinationCity: "Goa",
    startDate: "2027-01-23",
    endDate: `2027-01-${last}`,
    useFlexibleSchedule: false,
    interests: [],
    legs: [
      {
        ...indore().trip.legs[0],
        id: "goa",
        name: "South Goa",
        baseCity: "Goa",
        startDate: "2027-01-23",
        endDate: `2027-01-${last}`,
        dayTrips: [],
        dayTripAreas: [],
        placeAreas: {},
        hotelCoordinates: STAY,
        selectedPlaceIds: places.map((p) => p.googlePlaceId!),
        stays: [
          { id: "s", name: "Beach house", coordinates: STAY, checkInDate: "2027-01-22", checkOutDate: "2027-02-10" },
        ],
      },
    ],
    ...opts.trip,
  } as Trip;
  const known = [...places, ...(opts.food ?? [])];
  return {
    trip,
    placesById: new Map(known.map((p) => [p.googlePlaceId!, p])),
    travel: estimateTravelLookup("Cab"),
    foodPlaces: opts.food,
  };
}

const byName = (day: ItineraryDay, name: string) => day.stops.find((s) => s.placeName.includes(name))!;
const at = (time: string) => parseTimeToMinutes(time);

function assertSane(day: ItineraryDay) {
  let previous = 0;
  for (const { stop, start, end } of onOneClock(day.stops)) {
    ok(start >= previous, `${stop.placeName} starts before the last stop ends`);
    ok(end <= 24 * 60, `${stop.placeName} on day ${day.dayNumber} runs past midnight`);
    if (stop.stopType !== "transfer") assert.equal(start % 5, 0, `${stop.placeName} at ${stop.arrivalTime} isn't a round time`);
    previous = end;
  }
}

describe("places", () => {
  it("knows what a place is from its name when Google only says attraction", () => {
    const kind = (name: string, extra: Partial<Place> = {}) => placeKind(place(name, 0, 0, extra));
    assert.equal(kind("Sarafa Night Food Market"), "nightmarket");
    assert.equal(kind("Lal Bagh Palace"), "palace");
    assert.equal(kind("Patalpani Water Falls"), "waterfall");
    assert.equal(kind("Ram Ghat"), "waterside");
    assert.equal(kind("Shri Omkareshwar Jyotirlinga Temple"), "temple");
    assert.equal(kind("Cabo de Rama Fort"), "fort");
    assert.equal(kind("Agonda Beach"), "beach");
    assert.equal(kind("Beach Shack", { subCategory: "seafood_restaurant" }), "restaurant");
  });

  it("gives each kind its own time instead of a flat 90 minutes", () => {
    const minutes = (name: string, style: Trip["travelStyle"] = "Balanced", extra: Partial<Place> = {}) =>
      visitMinutes(place(name, 0, 0, { averageVisitDurationMinutes: 90, ...extra }), "sight", style);
    assert.equal(minutes("Krishna Pura Chhatri"), 30);
    assert.equal(minutes("Agonda Beach"), 120);
    ok(minutes("Shri Mandir", "Relaxed") > minutes("Shri Mandir", "Fast Paced"));
    assert.equal(minutes("Agonda Beach", "Balanced", { averageVisitDurationMinutes: 45 }), 45);
  });
});

describe("sun", () => {
  it("is right to a few minutes", () => {
    const goaSun = sunTimes("2027-01-23", { lat: 15.04, lng: 73.98 }, "India")!;
    ok(Math.abs(goaSun.sunset - at("18:26")) <= 3, minutesToTime(goaSun.sunset));
    const london = sunTimes("2026-07-01", { lat: 51.5, lng: -0.12 }, "United Kingdom")!;
    ok(Math.abs(london.sunset - at("21:21")) <= 3, "summer time counts");
    assert.equal(sunTimes("2026-06-21", { lat: 78, lng: 15 }), null);
  });

  it("knows it's already tomorrow at the destination", () => {
    assert.equal(localDate(undefined, "India", new Date("2027-01-22T20:00:00Z")), "2027-01-23");
  });
});

describe("travel estimates", () => {
  it("never gets quicker by going further", () => {
    let last = 0;
    for (let km = 1; km < 120; km++) {
      const minutes = estimateTravelMinutes({ lat: 0, lng: 0 }, { lat: km / 111 / 1.3, lng: 0 }, "Cab");
      ok(minutes >= last, `${km} km`);
      last = minutes;
    }
  });
});

describe("a generated plan", () => {
  for (const useFlexibleSchedule of [true, false]) {
    it(`is a set of days somebody could really have (best times ${useFlexibleSchedule ? "on" : "off"})`, () => {
      const env = indoreEnv();
      env.trip.useFlexibleSchedule = useFlexibleSchedule;
      const generated = generateItineraryDays(env, env.places);
      const { days, optionalPlaces } = fillUnscheduledPlaces(generated.days, env.places, env);

      days.forEach(assertSane);
      assert.deepEqual(optionalPlaces, []);
      const { days: reviews, checks } = reviewPlan(days, [], env, { today: "2026-10-01" });
      for (const review of reviews) ok(!["Too much", "Needs a fix"].includes(review.verdict), `day ${review.dayNumber}: ${review.verdict}`);
      assert.deepEqual(checks.filter((c) => c.level !== "note"), []);

      const night = days.find((d) => d.stops.some((s) => s.placeName.includes("Sarafa")))!;
      const breakfast = night.stops.find((s) => s.mealType === "breakfast")!;
      ok(at(breakfast.arrivalTime) <= at("10:00"), "a night market doesn't move breakfast to the evening");
      const names = night.stops.map((s) => s.placeName);
      ok(names.indexOf("Dinner") < names.indexOf("Sarafa Night Food Market"));

      // Next-door sights share a day.
      const oldCity = ["Rajwada Palace", "Kanch Mandir", "Krishna Pura Chhatri, Indore"];
      assert.equal(new Set(oldCity.map((n) => days.find((d) => byName(d, n))?.dayNumber)).size, 1);
      // The ghats are for the evening.
      ok(days.some((d) => d.stops.some((s) => s.forSunset)));
    });
  }

  it("keeps day trips on their own days", () => {
    const env = indoreEnv();
    const { days } = generateItineraryDays(env, env.places);
    assert.equal(days.find((d) => byName(d, "Mahakaleshwar"))!.date, "2026-10-16");
    assert.equal(days.find((d) => byName(d, "Omkareshwar Jyotirlinga"))!.date, "2026-10-17");
  });

  it("never sends you somewhere on the day it's shut", () => {
    const shut = place("Goa Museum", 15.02, 74.03, {
      weekdayDescriptions: ALL_WEEK("10:00 AM – 5:00 PM").map((l) => (l.startsWith("Saturday") || l.startsWith("Sunday") ? `${l.split(":")[0]}: Closed` : l)),
    });
    const env = goa([shut, place("St Anne Church", 15.03, 74.02), place("Old Mansion", 15.01, 74.04)], { days: 4 });
    const { days } = generateItineraryDays(env, [...env.placesById.values()]);
    ok(["2027-01-25", "2027-01-26"].includes(days.find((d) => byName(d, "Goa Museum"))!.date));
  });

  it("puts the beach at sunset and everything else around it", () => {
    const fort = place("Cabo de Rama Fort", 15.088, 73.92, { weekdayDescriptions: ALL_WEEK("9:30 AM – 5:30 PM") });
    const beach = place("Agonda Beach", 15.044, 73.985);
    const env = goa([beach, fort, place("St Anne Church", 15.02, 74.03)]);
    const { days } = generateItineraryDays(env, [...env.placesById.values()]);
    const sunset = sunTimes("2027-01-23", STAY, "India")!.sunset;
    const stop = byName(days[0], "Agonda");
    assert.equal(stop.forSunset, true);
    ok(at(stop.arrivalTime) < sunset && at(stop.departureTime) >= sunset);
    ok(at(byName(days[0], "Cabo").departureTime) <= at("17:30"));
  });

  it("gives meals a real place, open at that time, and not the same one twice", () => {
    const eat = (name: string, lat: number, lng: number, hours: string, type = "indian_restaurant") =>
      place(name, lat, lng, { subCategory: type, weekdayDescriptions: ALL_WEEK(hours) });
    const food = [
      eat("Zest", 15.001, 74.021, "8:00 AM – 10:00 PM", "cafe"),
      eat("Zest Two", 15.002, 74.022, "8:00 AM – 10:00 PM", "cafe"),
      eat("Dropadi", 15.01, 74.02, "12:00 – 11:00 PM"),
      eat("Kopi", 15.02, 74.01, "12:00 – 11:00 PM"),
      eat("Late Kitchen", 15.012, 74.02, "6:00 – 11:00 PM"),
      eat("Curry House", 15.005, 74.03, "12:00 – 11:00 PM"),
    ];
    const sights = [place("St Anne Church", 15.02, 74.03), place("Agonda Beach", 15.044, 73.985), place("Old Mansion", 15.01, 74.04)];
    const env = goa(sights, { days: 2, food });
    const { days } = generateItineraryDays(env, sights);
    const meals = days.flatMap((d) => d.stops.filter((s) => s.stopType === "meal"));
    assert.equal(meals.length, 6);
    for (const meal of meals) ok(meal.placeId && meal.coordinates && !meal.warnings, meal.placeName);
    assert.equal(new Set(meals.map((m) => m.placeId)).size, 6);
    ok(meals.filter((m) => m.mealType === "lunch").every((m) => m.placeName !== "Late Kitchen"));
    days.forEach(assertSane);
  });

  it("uses a restaurant you picked for a meal, not as a sight", () => {
    const wish = place("Martin's Corner", 15.02, 74.02, { subCategory: "seafood_restaurant", weekdayDescriptions: ALL_WEEK("11:00 AM – 11:00 PM") });
    const sight = place("St Anne Church", 15.02, 74.03);
    const env = goa([wish, sight], { food: [wish] });
    env.mealWishes = new Set([wish.googlePlaceId!]);
    const { days } = generateItineraryDays(env, [wish, sight]);
    const stop = byName(days[0], "Martin");
    assert.equal(stop.stopType, "meal");
    assert.equal(days[0].stops.filter((s) => s.placeId === wish.googlePlaceId).length, 1);
  });

  it("keeps what was pinned, booked or added on its day", () => {
    const env = indoreEnv();
    const first = generateItineraryDays(env, env.places).days;
    const day = first.find((d) => byName(d, "Lal Bagh"))!;
    const other = first.find((d) => d.date === "2026-10-18")!;
    const pinned: ItineraryStop = { ...byName(day, "Lal Bagh"), locked: true };
    const tour: ItineraryStop = { ...pinned, id: "tour", placeId: "", placeName: "Cooking class", coordinates: undefined, locked: undefined, userAdded: true, fixedStartTime: "16:07" };
    const kept = collectPreservedStops([{ ...other, stops: [pinned, tour] }]);
    const again = generateItineraryDays(env, env.places, kept).days.find((d) => d.date === "2026-10-18")!;
    ok(byName(again, "Lal Bagh").locked);
    assert.equal(byName(again, "Cooking class").arrivalTime, "16:07");
  });

  it("starts earlier for a far-away temple only when planning by best times", () => {
    const far = place("Hill Temple", 15.9, 74.02, { subCategory: "hindu_temple" });
    const start = (useFlexibleSchedule: boolean) => {
      const env = goa([far], { trip: { useFlexibleSchedule } });
      return at(generateItineraryDays(env, [far]).days[0].stops[0].arrivalTime);
    };
    assert.equal(start(false), at("09:00"));
    ok(start(true) < at("09:00") && start(true) >= at("07:00"));
  });
});

describe("a trip with two sides and a flight home", () => {
  const NORTH = 0.6;
  const spots = (dy: number, tag: string) => [
    place(`${tag} Beach`, 15.02 + dy, 74.0),
    place(`${tag} Fort`, 15.05 + dy, 73.98),
    place(`${tag} Church`, 15.03 + dy, 74.03),
    place(`${tag} Bar`, 15.01 + dy, 74.01, { subCategory: "bar" }),
  ];
  const flight = { id: "f", type: "flight" as const, title: "Flight home", startDate: "2027-01-24", startTime: "18:00" };

  it("keeps each day on one side", () => {
    const all = [...spots(0, "South"), ...spots(NORTH, "North")];
    // Mixed up on purpose: the order they were picked in means nothing.
    const mixed = [0, 4, 5, 1, 2, 6, 7, 3].map((i) => all[i]);
    for (const day of generateItineraryDays(goa(mixed, { days: 2 }), mixed).days) {
      const sides = new Set(day.stops.filter((s) => s.placeId).map((s) => s.placeName.split(" ")[0]));
      assert.equal(sides.size, 1, `${day.date} goes to ${[...sides].join(" and ")}`);
      assertSane(day);
    }
  });

  it("gives the same plan every time", () => {
    const all = [...spots(0, "South"), ...spots(NORTH, "North")];
    const names = () => generateItineraryDays(goa(all, { days: 2 }), all).days.map((d) => d.stops.map((s) => `${s.arrivalTime} ${s.placeName}`));
    assert.deepEqual(names(), names());
  });

  it("has dinner before the bar", () => {
    const all = spots(0, "South");
    const day = generateItineraryDays(goa(all), all).days[0];
    ok(at(byName(day, "Dinner").arrivalTime) < at(byName(day, "Bar").arrivalTime));
  });

  it("is done in time for the flight, and says when to leave", () => {
    const all = [...spots(0, "South"), ...spots(NORTH, "North")];
    const env = goa(all, { days: 2, trip: { bookings: [flight] } });
    const days = generateItineraryDays(env, all).days;
    for (const { end } of onOneClock(days[1].stops)) ok(end <= at("15:00"), minutesToTime(end));
    const review = reviewDay(days[1], env);
    assert.deepEqual(review.home, { title: "Flight home", type: "flight", at: "18:00", leaveBy: "15:00" });
    assert.equal(reviewDay(days[0], env).home, undefined);
  });

  it("warns when a later flight change makes the day too long", () => {
    const all = spots(0, "South");
    const days = generateItineraryDays(goa(all), all).days;
    const env = goa(all, { trip: { startDate: "2027-01-22", bookings: [{ ...flight, startDate: "2027-01-23" }] } });
    const review = reviewDay(days[0], env);
    assert.equal(review.verdict, "Needs a fix");
    ok(review.issues.some((i) => i.level === "bad" && i.text.startsWith("Leave by 3:00 pm for Flight home")), JSON.stringify(review.issues));
  });

  it("starts the first day after you've landed", () => {
    const all = spots(0, "South");
    const landing = { ...flight, id: "a", title: "Flight in", startDate: "2027-01-23", startTime: "09:30", endTime: "11:45" };
    const env = goa(all, { days: 2, trip: { bookings: [landing] } });
    const days = generateItineraryDays(env, all).days;
    ok(at(days[0].stops[0].arrivalTime) >= at("13:00"), days[0].stops[0].arrivalTime);
    assert.equal(reviewDay(days[0], env).arrival?.ready, "13:00");
  });

  it("offers the hours before the ride home", () => {
    const morning = place("South Church", 15.01, 74.02);
    const env = goa([morning], { trip: { startDate: "2027-01-22", bookings: [{ ...flight, startDate: "2027-01-23", startTime: "20:00" }] } });
    const day = generateItineraryDays(env, [morning]).days.at(-1)!;
    const review = reviewDay(day, env, [place("South Beach", 15.02, 74.01)]);
    const gap = review.gaps.find((g) => g.beforeStopId === "home");
    ok(gap && gap.minutes >= 60, JSON.stringify(review.gaps));
  });

  it("knows the night before you move has no bed", () => {
    const { trip } = goa([]);
    const [south] = trip.legs;
    const two = {
      ...trip,
      startDate: "2027-01-23",
      endDate: "2027-01-28",
      legs: [
        { ...south, order: 0, startDate: "2027-01-23", endDate: "2027-01-24", stays: [{ ...south.stays[0], checkInDate: "2027-01-23", checkOutDate: "2027-01-24" }] },
        { ...south, id: "north", order: 1, startDate: "2027-01-25", endDate: "2027-01-28", stays: [{ ...south.stays[0], id: "n", checkInDate: "2027-01-25", checkOutDate: "2027-01-28" }] },
      ],
    } as Trip;
    assert.deepEqual(getEffectiveLegs(two).map((l) => l.leaveDate), ["2027-01-25", "2027-01-28"]);
    assert.deepEqual(getEffectiveLegs(two).flatMap(getUncoveredNights), ["2027-01-24"]);
  });

  it("doesn't fill a free afternoon with a night club", () => {
    const beach = place("South Beach", 15.02, 74.0);
    const env = goa([beach]);
    const day = generateItineraryDays(env, [beach]).days[0];
    const club = place("Leopard Club", 15.02, 74.01, { subCategory: "night_club" });
    ok(reviewDay(day, env, [club]).gaps.every((g) => !g.idea));
  });
});

describe("editing a day", () => {
  const setup = () => {
    const env = indoreEnv();
    const days = generateItineraryDays(env, env.places).days;
    return { env, days, city: days.find((d) => byName(d, "Rajwada"))! };
  };

  it("moves a stop to the best spot on another day and re-times both", () => {
    const { env, days, city } = setup();
    const to = days.find((d) => byName(d, "Khajrana"))!;
    const moved = moveStopBetweenDays(city, to, byName(city, "Kanch").id, env);
    ok(!byName(moved.fromDay, "Kanch"));
    ok(byName(moved.toDay, "Kanch"));
    assertSane(moved.fromDay);
    assertSane(moved.toDay);
    assert.equal(byName(moved.toDay, "Kanch").warnings, undefined);
  });

  it("keeps the order you drag things into, and says what goes wrong", () => {
    const { env, city } = setup();
    const ids = city.stops.map((s) => s.id);
    const sarafa = byName(city, "Sarafa").id;
    const dragged = reorderDayStops(city, [sarafa, ...ids.filter((id) => id !== sarafa)], env);
    const sights = dragged.stops.filter((s) => s.stopType === "sight").map((s) => s.placeName);
    assert.equal(sights[0], "Sarafa Night Food Market");
    const { days, checks } = reviewPlan([dragged], [], env, { today: "2026-10-01" });
    assert.equal(days[0].verdict, "Needs a fix");
    ok(checks[0].fix);

    const fixed = optimizeDayOrder(dragged, env);
    ok(fixed.changed);
    assert.equal(reviewPlan([fixed.day], [], env, { today: "2026-10-01" }).days[0].verdict, "Full");
  });

  it("keeps a length you chose", () => {
    const { env, city } = setup();
    const stops = city.stops.map((s) => (s.placeName.includes("Kanch") ? { ...s, visitDurationMinutes: 80 } : s));
    assert.equal(byName(retimeDay({ ...city, stops }, env).day, "Kanch").visitDurationMinutes, 80);
  });

  it("re-plans the rest of the day when you're running late", () => {
    const { env, city } = setup();
    const stops = city.stops.map((s, i) => (i === 0 ? { ...s, status: "done" as const } : s));
    const { day } = retimeDay({ ...city, stops }, env, { fromMinutes: at("12:20") });
    assert.equal(day.stops[0].arrivalTime, city.stops[0].arrivalTime);
    ok(at(day.stops[1].arrivalTime) >= at("12:20"));
  });

  it("adds a place where it fits when no spot is given", () => {
    const { env, days } = setup();
    const lake = place("Pipliyapala Lake", 22.67, 75.85);
    env.placesById.set(lake.googlePlaceId!, lake);
    const day = days.find((d) => byName(d, "Khajrana"))!;
    const next = forceInsertPlaceIntoDay(day, lake, env, { userAdded: true });
    assert.equal(byName(next, "Pipliyapala").forSunset, true);
    assertSane(next);
  });
});

describe("running late", () => {
  const env = indoreEnv();
  const day = generateItineraryDays(env, env.places).days.find((d) => byName(d, "Rajwada"))!;
  const visits = day.stops.filter((s) => s.stopType !== "return" && s.stopType !== "transfer");
  const next = visits[2];
  const leave = at(next.arrivalTime) - next.travelDurationMinutes;

  it("leaves alone what's behind you, ticked off or not", () => {
    const { day: after, lines } = planLate(day, env, { fromMinutes: leave + 30, fromStopId: next.id });
    for (const s of visits.slice(0, 2)) assert.equal(after.stops.find((x) => x.id === s.id)!.arrivalTime, s.arrivalTime);
    ok(at(after.stops.find((s) => s.id === next.id)!.arrivalTime) >= leave + 30);
    ok(!lines.some((l) => l.stopId === visits[0].id || l.stopId === visits[1].id));
    assert.equal(lines[0].before, next.arrivalTime);
    assert.deepEqual(after.stops.map((s) => s.sequence), after.stops.map((_, i) => i + 1));
  });

  it("keeps every stop, and a skipped one keeps its place in the list", () => {
    const skipped = visits[3];
    const after = runLate(day, env, { fromMinutes: leave + 30, fromStopId: next.id, skipStopId: skipped.id });
    assert.deepEqual(after.stops.map((s) => s.id).sort(), day.stops.map((s) => s.id).sort());
    assert.equal(after.stops.find((s) => s.id === skipped.id)!.status, "skipped");
    ok(after.stops.findIndex((s) => s.id === skipped.id) > after.stops.findIndex((s) => s.id === next.id));
  });

  it("offers a stop to give up only when that puts things right", () => {
    for (const late of [5, 60, 120, 180]) {
      const input = { fromMinutes: leave + late, fromStopId: next.id };
      const plan = planLate(day, env, input);
      if (!plan.skip) continue;
      const again = planLate(day, env, { ...input, skipStopId: plan.skip.stopId });
      const bad = (p: typeof plan) => p.lines.filter((l) => l.trouble).length;
      ok(bad(again) < bad(plan), `${late} min late: skipping ${plan.skip.name} fixes nothing`);
    }
  });
});

describe("change this day", () => {
  const env = indoreEnv();
  const days = generateItineraryDays(env, env.places).days;
  const city = days.find((d) => byName(d, "Rajwada"))!;

  it("sleeps in without breaking the day", () => {
    const result = changeDay(city, "later", env);
    assert.equal(result.day.startTime, "10:30");
    ok(at(result.day.stops[0].arrivalTime) >= at("10:30"));
    ok(result.day.stops.every((s) => !s.warnings));
    assertSane(result.day);
  });

  it("takes one stop off, never a pinned one or a meal", () => {
    const locked = { ...city, stops: city.stops.map((s) => (s.stopType === "sight" && !s.placeName.includes("Kanch") ? { ...s, locked: true } : s)) };
    const result = changeDay(locked, "easy", env);
    assert.deepEqual(result.removed.map((s) => s.placeName), ["Kanch Mandir"]);
    assert.equal(result.day.stops.filter((s) => s.stopType === "meal").length, 3);
  });

  it("says so when there's nothing to do", () => {
    ok(changeDay(city, "order", env).reason);
    ok(changeDay(city, "beach", env).reason);
  });

  it("swaps a dear dinner for a cheaper one close by", () => {
    const eat = (name: string, priceLevel: string, rating: number) =>
      place(name, 15.012, 74.03, { subCategory: "indian_restaurant", priceLevel, rating, weekdayDescriptions: ALL_WEEK("12:00 – 11:00 PM") });
    const sight = place("St Anne Church", 15.02, 74.03);
    const goaEnv = goa([sight], { food: [eat("Fancy", "Expensive", 4.9), eat("Fancier", "Expensive", 4.9)] });
    const day = generateItineraryDays(goaEnv, [sight]).days[0];
    goaEnv.foodPlaces!.push(eat("Thali Spot", "Inexpensive", 4.2), eat("Dosa Spot", "Inexpensive", 4.1));
    const result = changeDay(day, "cheap", goaEnv);
    assert.equal(result.notes.length, 2);
    ok(byName(result.day, "Thali Spot") && byName(result.day, "Dosa Spot"));
  });
});

describe("the plan check", () => {
  it("catches the plan that used to be made for day 4 in Indore, and fixes it", () => {
    const env = indoreEnv();
    const { days, checks } = reviewPlan(env.days, [], env, { today: "2026-10-01" });
    assert.equal(days[3].verdict, "Needs a fix");
    const check = checks.find((c) => c.id.startsWith("midnight"))!;
    assert.equal(check.dayNumber, 4);
    ok(check.fix?.action === "changeDay");
    const fixed = changeDay(env.days[3], "order", env).day;
    assertSane(fixed);
    ok(checks.some((c) => c.id === "old-plan"));
  });

  it("leaves days that are over alone", () => {
    const env = indoreEnv();
    assert.deepEqual(reviewPlan(env.days, [], env, { today: "2026-12-31" }).checks, []);
  });

  it("offers something for free time", () => {
    const env = indoreEnv();
    const days = generateItineraryDays(env, env.places).days;
    const museum = place("Central Museum", 22.72, 75.88, { userRatingCount: 900 });
    const { days: reviews } = reviewPlan(days, [], env, { ideas: [museum], today: "2026-10-01" });
    ok(reviews.some((r) => r.gaps.some((g) => g.idea?.name === "Central Museum")));
  });

  it("notices a night without a bed and no ticket home", () => {
    const env = goa([place("St Anne Church", 15.02, 74.03)], { days: 3 });
    env.trip.legs[0].stays[0].checkOutDate = "2027-01-24";
    const { days } = generateItineraryDays(env, [...env.placesById.values()]);
    const ids = reviewPlan(days, [], env, { today: "2027-01-01" }).checks.map((c) => c.id);
    ok(ids.includes("nights-2027-01-24"));
    ok(ids.includes("ticket-home"));
  });
});

describe("where an idea fits", () => {
  it("ranks the days and says why not", () => {
    const env = indoreEnv();
    const days = generateItineraryDays(env, env.places).days;
    const museum = place("Central Museum", 22.72, 75.88, {
      weekdayDescriptions: ALL_WEEK("10:00 AM – 5:00 PM").map((l) => (l.startsWith("Monday") ? "Monday: Closed" : l)),
    });
    env.placesById.set(museum.googlePlaceId!, museum);
    const fits = fitsForStop(placeToStop(museum, env.trip, days[0].legId), days, env);
    assert.equal(fits.length, days.length);
    assert.notEqual(fits[0].verdict, "no");
    const monday = fits.find((f) => f.date === "2026-10-19")!;
    assert.equal(monday.verdict, "no");
    assert.equal(monday.why, "Closed on Mondays");
    ok(fits.filter((f) => ["2026-10-16", "2026-10-17"].includes(f.date)).every((f) => f.verdict !== "yes"), "not on a day trip");
  });
});
