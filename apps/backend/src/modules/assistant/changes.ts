import { createHash } from "node:crypto";
import { z } from "zod";
import type { AssistantDayNumbers, AssistantEffect } from "@/models/AssistantChat";
import { changeDay, DAY_CHANGES } from "@/modules/itinerary/planner/change-day";
import { canTakeStops } from "@/modules/itinerary/planner/fits";
import { atRestaurant } from "@/modules/itinerary/planner/meals";
import { orderDay } from "@/modules/itinerary/planner/order";
import { placeOnDay } from "@/modules/itinerary/planner/place-on-day";
import { reviewDay } from "@/modules/itinerary/planner/review";
import { addMeals, mealLabel, retimeDay, type EngineEnv } from "@/modules/itinerary/planner/schedule";
import { addCustomStop, moveStopBetweenDays, reorderDayStops } from "@/modules/itinerary/services/itinerary-engine.service";
import type { Itinerary, ItineraryDay, ItineraryStop, MealType, OptionalItineraryPlace } from "@/modules/itinerary/types";
import { clock12, weekdayName } from "@/modules/places/utils/opening-hours.utils";
import type { Trip } from "@/modules/trips/types/trip.types";
import { getAggregatedSelectedPlaceIds, getEffectiveLegs } from "@/modules/trips/utils/trip-leg.utils";
import { minutesToTime, parseTimeToMinutes } from "@/utils/geo";

const day = z.coerce.number().int().min(1);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "a time like 09:30");
const id = z.string().min(1);

/** One change to the plan, with real ids. Each is done by the same code as the change made by hand. */
export const planChange = z.discriminatedUnion("do", [
  /** A place, or a stop that isn't one, onto a day. Where it was before, it no longer is. */
  z.object({ do: z.literal("put"), placeId: id.optional(), stopId: id.optional(), day, position: z.coerce.number().int().min(1).optional(), time: time.optional(), sunset: z.boolean().optional() }),
  z.object({ do: z.literal("remove"), stopId: id }),
  z.object({ do: z.literal("minutes"), stopId: id, minutes: z.coerce.number().int().min(10).max(720) }),
  /** A start time the day works around; null lets it float again. */
  z.object({ do: z.literal("time"), stopId: id, time: time.nullable() }),
  z.object({ do: z.literal("pin"), stopId: id, on: z.boolean().default(true) }),
  z.object({ do: z.literal("order"), day, stopIds: z.array(id).min(2).max(40) }),
  z.object({ do: z.literal("start"), day, time }),
  z.object({ do: z.literal("tidy"), day, how: z.enum(DAY_CHANGES) }),
  /** Where to have a meal. */
  z.object({ do: z.literal("eat"), stopId: id, placeId: id }),
  /** Something that isn't a place: a rest, a class, calling home. */
  z.object({ do: z.literal("add"), day, name: z.string().trim().min(1).max(80), minutes: z.coerce.number().int().min(10).max(720).default(60), time: time.optional() }),
  /** Breakfast, lunch and dinner, as far as the day has room for them and doesn't have them. */
  z.object({ do: z.literal("meals"), day, which: z.array(z.enum(["breakfast", "lunch", "dinner"])).min(1).optional(), time: time.optional() }),
]);
export type PlanChange = z.infer<typeof planChange>;
export const planChanges = z.array(planChange).min(1).max(40);

export interface ChangedPlan {
  /** Only the days that are different. */
  days: ItineraryDay[];
  optionalPlaces: OptionalItineraryPlace[];
  /** Places that are on a day now. */
  put: { placeId: string; dayNumber: number }[];
  /** Days that got meals, which still need somewhere to eat. */
  meals: Set<number>;
  lines: string[];
  /** What couldn't be done, and why. */
  refused: string[];
}

const onDay = (d: ItineraryDay) => `Day ${d.dayNumber}, ${weekdayName(d.date).slice(0, 3)} ${Number(d.date.slice(8, 10))}`;
const isSight = (s: ItineraryStop) => Boolean(s.placeId) && !derived(s) && s.stopType !== "meal" && s.stopType !== "food";
const derived = (s: ItineraryStop) => s.stopType === "transfer" || s.stopType === "return";
const spell = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);

const MEALS: MealType[] = ["breakfast", "lunch", "dinner"];

const TIDIED: Record<(typeof DAY_CHANGES)[number], string> = {
  order: "in the best order",
  later: "starts later",
  drive: "with less driving",
  easy: "made easier",
  beach: "with more beach",
  cheap: "made cheaper",
};

/** Works out a list of changes without saving anything. What can't be done is left out and said. A
 * day that had nothing on it gets its meals too, unless `meals` is false. */
export function changePlan(plan: Pick<Itinerary, "days" | "optionalPlaces">, env: EngineEnv, changes: PlanChange[], meals = true): ChangedPlan {
  const days = new Map(plan.days.map((d) => [d.dayNumber, d]));
  const changed = new Set<number>();
  const picked = new Set(getAggregatedSelectedPlaceIds(env.trip));
  let optionalPlaces = plan.optionalPlaces;
  const put: ChangedPlan["put"] = [];
  const lines: string[] = [];
  const refused: string[] = [];
  const wantMeals = new Map<number, { only?: MealType[]; at?: string }[]>();
  const wantMeal = (n: number, meal: { only?: MealType[]; at?: string }) => wantMeals.set(n, [...(wantMeals.get(n) ?? []), meal]);
  /** Days whose stops were given in an order that was meant. */
  const ordered = new Set<number>();
  const gotMeals = new Set<number>();

  const save = (...next: ItineraryDay[]) => {
    for (const d of next) {
      days.set(d.dayNumber, d);
      changed.add(d.dayNumber);
    }
  };
  const find = (stopId: string) => {
    for (const d of days.values()) {
      const stop = d.stops.find((s) => s.id === stopId);
      if (stop) return { day: d, stop };
    }
    return null;
  };
  const edit = (d: ItineraryDay, stopId: string, to: Partial<ItineraryStop>) =>
    retimeDay({ ...d, stops: d.stops.map((s) => (s.id === stopId ? { ...s, ...to } : s)) }, env).day;

  for (const c of changes) {
    const at = "stopId" in c && c.stopId ? find(c.stopId) : null;
    if ("stopId" in c && c.stopId && !at) {
      refused.push("One of the stops isn't on the plan any more.");
      continue;
    }
    if (at && derived(at.stop)) {
      refused.push(`${at.stop.placeName} comes from your bookings and stays, so it can't be changed here.`);
      continue;
    }
    if (at?.stop.status) {
      refused.push(`${at.stop.placeName} is already ${at.stop.status === "done" ? "done" : "skipped"}.`);
      continue;
    }
    const target = "day" in c ? days.get(c.day) : undefined;
    if ("day" in c && !target) {
      refused.push(`There is no Day ${c.day}.`);
      continue;
    }
    if (target && !canTakeStops(target)) {
      refused.push(`${onDay(target)} is ${target.dayType === "transfer" ? "a travel day" : "a free day"}, so nothing can go on it.`);
      continue;
    }

    switch (c.do) {
      case "put": {
        const placeId = c.placeId ?? (at?.stop.placeId || undefined);
        const was = at ?? [...days.values()].flatMap((d) => d.stops.filter((s) => s.placeId === placeId && !derived(s)).map((stop) => ({ day: d, stop })))[0] ?? null;
        const index = c.position === undefined ? undefined : c.position - 1;
        if (index !== undefined) ordered.add(c.day);
        if (was?.stop.locked && was.day.dayNumber !== c.day) {
          refused.push(`${was.stop.placeName} is pinned to ${onDay(was.day)}. Unpin it to move it.`);
          break;
        }
        const place = placeId ? env.placesById.get(placeId) : undefined;
        if (place?.googlePlaceId) {
          const done = placeOnDay([...days.values()], place, c.day, env, index);
          if (!done) {
            refused.push(`${place.name} is already on ${onDay(target!)}.`);
            break;
          }
          save(...done.changed);
          const stop = c.time || c.sunset ? days.get(c.day)!.stops.find((s) => s.placeId === placeId) : undefined;
          if (stop) save(edit(days.get(c.day)!, stop.id, c.time ? { fixedStartTime: c.time } : { forSunset: true }));
          put.push({ placeId: place.googlePlaceId, dayNumber: c.day });
          optionalPlaces = optionalPlaces.filter((p) => p.placeId !== placeId);
          lines.push(done.from ? `${place.name} to ${onDay(target!)}, from ${onDay(done.from)}` : was ? `${place.name} to another time on ${onDay(target!)}` : `Add ${place.name} to ${onDay(target!)}${c.time ? ` at ${clock12(parseTimeToMinutes(c.time))}` : c.sunset ? ", for the sunset" : ""}`);
        } else if (at && at.day.dayNumber !== c.day) {
          const moved = moveStopBetweenDays(at.day, target!, at.stop.id, env, index);
          save(moved.fromDay, moved.toDay);
          lines.push(`${at.stop.placeName} to ${onDay(target!)}, from ${onDay(at.day)}`);
        } else {
          refused.push(at ? `${at.stop.placeName} is already on ${onDay(target!)}.` : "That place isn't known to this trip.");
        }
        break;
      }
      case "remove": {
        const { day: d, stop } = at!;
        save(retimeDay({ ...d, stops: d.stops.filter((s) => s.id !== stop.id) }, env).day);
        if (stop.placeId && picked.has(stop.placeId) && stop.stopType !== "meal") {
          optionalPlaces = [
            ...optionalPlaces.filter((p) => p.placeId !== stop.placeId),
            { placeId: stop.placeId, placeName: stop.placeName, category: stop.category, coordinates: stop.coordinates, legId: stop.legId ?? d.legId, reason: `You took it off Day ${d.dayNumber}.` },
          ];
        }
        lines.push(`Take ${stop.placeName} off ${onDay(d)}`);
        break;
      }
      case "minutes": {
        const { day: d, stop } = at!;
        if (stop.visitDurationMinutes === c.minutes) break;
        save(edit(d, stop.id, { visitDurationMinutes: c.minutes }));
        lines.push(`${spell(c.minutes)} at ${stop.placeName}, not ${spell(stop.visitDurationMinutes)}`);
        break;
      }
      case "time": {
        const { day: d, stop } = at!;
        save(edit(d, stop.id, { fixedStartTime: c.time ?? undefined }));
        lines.push(c.time ? `${stop.placeName} at ${clock12(parseTimeToMinutes(c.time))}` : `No fixed time for ${stop.placeName}`);
        break;
      }
      case "pin": {
        const { day: d, stop } = at!;
        save(edit(d, stop.id, { locked: c.on || undefined }));
        lines.push(c.on ? `Pin ${stop.placeName} to ${onDay(d)}` : `Unpin ${stop.placeName}`);
        break;
      }
      case "order": {
        ordered.add(c.day);
        // Only stops of that day, and the ones it forgot keep their turn at the end.
        const own = c.stopIds.filter((x) => target!.stops.some((s) => s.id === x && !derived(s)));
        const lead = target!.stops.filter((s) => s.stopType === "transfer").map((s) => s.id);
        const rest = target!.stops.filter((s) => !derived(s) && !own.includes(s.id)).map((s) => s.id);
        const tail = target!.stops.filter((s) => s.stopType === "return").map((s) => s.id);
        const next = reorderDayStops(target!, [...lead, ...own, ...rest, ...tail], env);
        if (next.stops.map((s) => s.id).join() === target!.stops.map((s) => s.id).join()) {
          refused.push(`${onDay(target!)} is already in that order.`);
          break;
        }
        save(next);
        lines.push(`${onDay(target!)} in a new order: ${next.stops.filter((s) => !derived(s)).map((s) => s.placeName).join(", ")}`);
        break;
      }
      case "start":
        save(retimeDay({ ...target!, startTime: c.time }, env).day);
        lines.push(`Start ${onDay(target!)} at ${clock12(parseTimeToMinutes(c.time))}`);
        break;
      case "tidy": {
        const done = changeDay(target!, c.how, env);
        if (done.reason) {
          refused.push(`${onDay(target!)}: ${done.reason}`);
          break;
        }
        save(done.day);
        lines.push(`${onDay(target!)} ${TIDIED[c.how]}`);
        break;
      }
      case "eat": {
        const { day: d, stop } = at!;
        const place = env.placesById.get(c.placeId);
        if (stop.stopType !== "meal" || !place) {
          refused.push(place ? `${stop.placeName} isn't a meal.` : "That restaurant isn't known to this trip.");
          break;
        }
        save(retimeDay({ ...d, stops: d.stops.map((s) => (s.id === stop.id ? { ...atRestaurant(s, place), autoPicked: undefined } : s)) }, env).day);
        put.push({ placeId: c.placeId, dayNumber: d.dayNumber });
        lines.push(`${stop.mealType ? stop.mealType[0].toUpperCase() + stop.mealType.slice(1) : "Meal"} at ${place.name} on ${onDay(d)}`);
        break;
      }
      case "add":
        save(addCustomStop(target!, { name: c.name, durationMinutes: c.minutes, fixedStartTime: c.time }, env).day);
        lines.push(`Add ${c.name} (${spell(c.minutes)}) to ${onDay(target!)}`);
        break;
      case "meals":
        wantMeal(c.day, { only: c.which, at: c.which?.length === 1 ? c.time : undefined });
        break;
    }
  }

  // Last, so they go around everything else that is on the day by now.
  const wasEmpty = plan.days.filter((d) => changed.has(d.dayNumber) && !d.stops.some((s) => !derived(s))).map((d) => d.dayNumber);
  for (const n of wasEmpty) {
    const stops = days.get(n)!.stops;
    // Whatever was asked for comes first; the rest follows unless the day is about food already.
    if (meals && stops.some(isSight) && !stops.some((s) => s.stopType === "food")) wantMeal(n, {});
  }
  for (const [n, wanted] of [...wantMeals].sort(([a], [b]) => a - b)) {
    const added: MealType[] = [];
    for (const { only, at } of wanted) {
      const fed = addMeals(days.get(n)!, env, { only, at });
      if (!fed.added.length) continue;
      save(fed.day);
      added.push(...fed.added);
    }
    if (!added.length) {
      refused.push(`${onDay(days.get(n)!)} has no room for more meals, or has them already.`);
      continue;
    }
    gotMeals.add(n);
    const names = MEALS.filter((m) => added.includes(m)).map((m, i) => {
      const at = days.get(n)!.stops.find((s) => s.mealType === m)?.fixedStartTime;
      return `${i ? mealLabel(m).toLowerCase() : mealLabel(m)}${at ? ` at ${clock12(parseTimeToMinutes(at))}` : ""}`;
    });
    lines.push(`${[names.slice(0, -1).join(", "), names.at(-1)].filter(Boolean).join(" and ")} on ${onDay(days.get(n)!)}`);
  }
  // A day filled from nothing, in no order anyone asked for, gets the best one.
  for (const n of wasEmpty) if (!ordered.has(n)) save(orderDay(days.get(n)!, env).day);

  return { days: [...changed].sort((a, b) => a - b).map((n) => days.get(n)!), optionalPlaces, put, meals: gotMeals, lines, refused };
}

/** What an offer was worked out from: the days it changes, and what decides their times. When this is
 * still the same, the days it showed are still right. */
export function basisOf(trip: Trip, days: ItineraryDay[], dayNumbers: number[]): string {
  const from = {
    days: days
      .filter((d) => dayNumbers.includes(d.dayNumber))
      .map((d) => [d.date, d.dayType, d.startTime, d.stops.map((s) => [s.placeId, s.placeName, s.stopType, s.arrivalTime, s.departureTime, s.fixedStartTime, s.locked, s.status, s.notes, s.cost])]),
    trip: [trip.dailyStartTime, trip.dailyEndTime, trip.transportationMode, trip.travelStyle, trip.useFlexibleSchedule],
    stays: getEffectiveLegs(trip).map((l) => [l.startDate, l.endDate, l.arrivalTime, l.departureTime, l.hotelCoordinates, l.stays.map((s) => [s.checkInDate, s.checkOutDate, s.coordinates])]),
    booked: trip.bookings.map((b) => [b.type, b.startDate, b.startTime, b.endDate, b.endTime]),
  };
  return createHash("sha256").update(JSON.stringify(from)).digest("hex").slice(0, 24);
}

const numbers = (d: ItineraryDay, env: EngineEnv): { n: AssistantDayNumbers; issues: string[] } => {
  const r = reviewDay(d, env);
  const name = (stopId?: string) => d.stops.find((s) => s.id === stopId)?.placeName;
  return {
    n: { verdict: r.verdict, stops: r.visits, driveMinutes: r.driveMinutes, ends: d.stops.length ? minutesToTime(r.endMin % 1440) : "" },
    // A place without a road isn't a fault of the day, but nobody should find out at the jetty.
    issues: r.issues.filter((i) => i.level !== "note" || i.about === "access").map((i) => (name(i.stopId) ? `${name(i.stopId)}: ${i.text}` : i.text)),
  };
};

/** What the changes do to each day. The numbers are the planner's own, never the model's. */
export function effectsOf(before: ItineraryDay[], settled: ItineraryDay[], env: EngineEnv): AssistantEffect[] {
  return settled.map((next) => {
    const was = numbers(before.find((d) => d.dayNumber === next.dayNumber)!, env);
    const now = numbers(next, env);
    return {
      dayNumber: next.dayNumber,
      date: next.date,
      before: was.n,
      after: now.n,
      brings: now.issues.filter((i) => !was.issues.includes(i)),
      solves: was.issues.filter((i) => !now.issues.includes(i) && !i.includes("No road goes here.")),
      plan: next.stops.map((s) => ({ time: s.arrivalTime, name: s.stopType === "return" ? "Back at the stay" : s.stopType === "meal" ? (s.placeId ? `${mealLabel(s.mealType)}, ${s.placeName}` : `${mealLabel(s.mealType)}, nowhere picked yet`) : s.placeName })),
    };
  });
}
