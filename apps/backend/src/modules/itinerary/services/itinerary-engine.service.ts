import { randomUUID } from "crypto";
import type { Place } from "@/modules/places/types/place.types";
import type { ItineraryDay, ItineraryStop, OptionalItineraryPlace } from "@/modules/itinerary/types";
import type { Trip } from "@/modules/trips/types/trip.types";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";
import {
  assignPlaceToLeg,
  buildPlaceLegHints,
  buildTripDayPlans,
  getEffectiveLegs,
  getLegStartPoint,
} from "@/modules/trips/utils/trip-leg.utils";
import { getDayStartStay } from "@/modules/trips/utils/stay.utils";
import type { Coordinates } from "@/utils/geo";
import { allocate, placeToStop, type Candidate, type DaySlot } from "@/modules/itinerary/planner/allocate";
import { bestSlot, canTakeStops } from "@/modules/itinerary/planner/fits";
import { fillMeals } from "@/modules/itinerary/planner/meals";
import { bestOrder, orderDay, type DayFrame } from "@/modules/itinerary/planner/order";
import { dayTotals } from "@/modules/itinerary/planner/pace";
import { placeKind } from "@/modules/itinerary/planner/place-profile";
import {
  buildTransferStop,
  centroid,
  contextForDay,
  getDayBounds,
  isDroppable,
  legForDate,
  makeDayContext,
  planLegZones,
  retimeDay,
  stripComputed,
  walkDay,
  type EngineEnv,
} from "@/modules/itinerary/planner/schedule";
import { isClosedOnDate, weekdayName } from "@/modules/places/utils/opening-hours.utils";

export {
  coordKey,
  estimateTravelLookup,
  getDayBounds,
  hopKey,
  MEAL_RULES,
  mealLabel,
  planLegZones,
  retimeDay,
  travelLookupWithRoutes,
  walkDay,
  zoneIndexFor,
  type DayTripZone,
  type EngineEnv,
  type LegZones,
  type TravelHop,
  type TravelLookup,
} from "@/modules/itinerary/planner/schedule";
// ---------------------------------------------------------------------------------------------
// Placing stops
// ---------------------------------------------------------------------------------------------

function splitDay(stops: ItineraryStop[]) {
  return {
    leading: stops.filter((s) => s.stopType === "transfer"),
    middle: stops.filter((s) => s.stopType !== "transfer" && s.stopType !== "return"),
    trailing: stops.filter((s) => s.stopType === "return"),
  };
}

/** The day's list with `stop` in it: at `index`, or wherever it disturbs the day least. */
function insertIntoDay(day: ItineraryDay, stop: ItineraryStop, env: EngineEnv, index?: number): ItineraryStop[] {
  const { leading, middle, trailing } = splitDay(day.stops);
  const at = Math.min(Math.max(index ?? bestSlot(day, stop, env).index, 0), middle.length);
  return [...leading, ...middle.slice(0, at), stop, ...middle.slice(at), ...trailing];
}

// ---------------------------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------------------------

/** Stops that survive a regenerate: locked or hand-added stops, and meals with a chosen place or
 * a booked time. Keyed by date. */
export function collectPreservedStops(days: ItineraryDay[]): Map<string, ItineraryStop[]> {
  const byDate = new Map<string, ItineraryStop[]>();
  for (const day of days) {
    const kept = day.stops.filter(
      (s) =>
        s.stopType !== "transfer" &&
        s.stopType !== "return" &&
        (s.locked || s.userAdded || (s.stopType === "meal" && ((s.placeId && !s.autoPicked) || s.fixedStartTime))),
    );
    if (kept.length > 0) byDate.set(day.date, kept.map(stripComputed));
  }
  return byDate;
}

function isPreservedVisit(stop: ItineraryStop): boolean {
  return stop.stopType !== "meal";
}

function preservedMealMap(preserved: ItineraryStop[]) {
  return new Map(preserved.filter((s) => s.stopType === "meal" && s.mealType).map((s) => [s.mealType!, s] as const));
}

/** Builds one sightseeing day from the stops chosen for it: finds the best order, then times it. */
function buildSightseeingDay(
  env: EngineEnv,
  leg: TripLeg,
  date: string,
  dayNumber: number,
  visits: ItineraryStop[],
  preserved: ItineraryStop[],
  transferStop: ItineraryStop | undefined,
  dressCode: string | undefined,
): { day: ItineraryDay; dropped: ItineraryStop[] } {
  const ctx = makeDayContext(env, date, leg, centroid(visits.flatMap((s) => (s.coordinates ? [s.coordinates] : []))));

  const preservedVisits = preserved.filter(isPreservedVisit);
  const byPlace = new Map(preservedVisits.filter((s) => s.placeId).map((s) => [s.placeId, s]));
  const used = new Set<string>();
  const all: ItineraryStop[] = [];
  for (const stop of [...visits.map((s) => byPlace.get(s.placeId) ?? s), ...preservedVisits]) {
    if (used.has(stop.id)) continue;
    used.add(stop.id);
    all.push(stop);
  }

  const booked = all.filter((s) => s.fixedStartTime);
  const preservedMeals = preservedMealMap(preserved);
  const frame: DayFrame = {
    ctx,
    rest: [...(transferStop ? [transferStop] : []), ...booked],
    autoMeals: true,
    preservedMeals,
  };
  const ordered = bestOrder(frame, all.filter((s) => !s.fixedStartTime)).visits;
  const result = walkDay([...frame.rest, ...ordered], ctx, { strict: true, autoMeals: true, preservedMeals, floatMeals: true });

  return {
    day: {
      dayNumber,
      date,
      dayType: "sightseeing",
      legId: leg.id,
      legName: leg.name || leg.baseCity,
      transferLabel: transferStop?.placeName,
      stops: result.stops,
      dressCode,
    },
    dropped: result.dropped,
  };
}

function hasElderlyCompanion(notes?: string): boolean {
  if (!notes) return false;
  return /parent|elder|senior|wheelchair|mobility/i.test(notes);
}

/** Sights a day may hold, meals not counted. */
function maxSightsPerDay(trip: Trip): number {
  const base = trip.travelStyle === "Relaxed" ? 3 : trip.travelStyle === "Fast Paced" ? 7 : 5;
  return hasElderlyCompanion(trip.notes) ? Math.min(base, 3) : base;
}

/** What leaving a place out costs, in minutes: every place was picked by the traveller, so a day has
 * to get a lot worse before one is dropped. */
function worthOf(place: Place, trip: Trip): number {
  const name = place.name.toLowerCase();
  if (place.isMustVisit || trip.mustVisitPlaces.some((m) => m && name.includes(m.toLowerCase()))) return 900;
  return 260 + ((place.rating ?? 4) - 4) * 60 + Math.log10((place.userRatingCount ?? 10) + 1) * 12;
}

function isExcluded(place: Place, trip: Trip): boolean {
  const name = place.name.toLowerCase();
  return trip.excludedPlaces.some((e) => e && name.includes(e.toLowerCase()));
}

/** Somewhere to eat rather than something to see: used for a meal, not given a slot of its own. */
export function isEatery(place: Place): boolean {
  const kind = placeKind(place);
  return kind === "restaurant" || kind === "cafe";
}

interface GeneratedDays {
  days: ItineraryDay[];
  /** Places the generator picked but couldn't fit on their day. */
  dropped: ItineraryStop[];
}

/** Assigns each date to transfer / free / sightseeing and builds the non-sightseeing days;
 * `buildLegDay` fills in sightseeing days. Shared by the rule-based and AI paths. */
function buildDays(
  env: EngineEnv,
  buildLegDay: (leg: TripLeg, date: string, dayNumber: number, transferStop: ItineraryStop | undefined) => {
    day: ItineraryDay;
    dropped: ItineraryStop[];
  },
): GeneratedDays {
  const { trip } = env;
  const legs = getEffectiveLegs(trip);
  const dayPlans = buildTripDayPlans(trip);
  const dropped: ItineraryStop[] = [];

  const days = dayPlans.map(({ date, plan }, index): ItineraryDay => {
    const dayNumber = index + 1;

    if (plan.type === "transfer") {
      const fromLeg = legs.find((l) => l.id === plan.transfer.fromLegId);
      const toLeg = legs.find((l) => l.id === plan.transfer.toLegId);
      return {
        dayNumber,
        date,
        dayType: "transfer",
        transferLabel: plan.transfer.label,
        stops: fromLeg && toLeg ? [buildTransferStop(trip, plan.transfer, fromLeg, toLeg)] : [],
      };
    }

    if (plan.type === "free") {
      return { dayNumber, date, dayType: "free", stops: [] };
    }

    const leg = plan.leg;
    const fromLeg = plan.transferOnDay ? legs.find((l) => l.id === plan.transferOnDay!.fromLegId) : undefined;
    const transferStop = plan.transferOnDay && fromLeg ? buildTransferStop(trip, plan.transferOnDay, fromLeg, leg) : undefined;

    const built = buildLegDay(leg, date, dayNumber, transferStop);
    dropped.push(...built.dropped);
    return built.day;
  });

  return { days, dropped };
}

/** The trip's days with nothing on them yet, only the way from one city to the next: what someone
 * starts from when they put a place on a day before the days are planned. */
export function emptyDays(env: EngineEnv): ItineraryDay[] {
  return buildDays(env, (leg, date, dayNumber, transferStop) => {
    const day: ItineraryDay = {
      dayNumber,
      date,
      dayType: "sightseeing",
      legId: leg.id,
      legName: leg.name || leg.baseCity,
      transferLabel: transferStop?.placeName,
      stops: transferStop ? [transferStop] : [],
    };
    return { day: retimeDay(day, env).day, dropped: [] };
  }).days;
}

/** Rule-based itinerary: share the places out over the days (near things together, nothing on a day
 * it's shut), find each day's best order, time it, and give meals a real place. `preservedByDate`
 * stops (locked, hand added, chosen restaurants) stay on their dates. */
export function generateItineraryDays(
  env: EngineEnv,
  places: Place[],
  preservedByDate: Map<string, ItineraryStop[]> = new Map(),
): GeneratedDays {
  const { trip } = env;
  const legs = getEffectiveLegs(trip);
  const dayPlans = buildTripDayPlans(trip);
  const placeLegHints = buildPlaceLegHints(trip);
  const maxPerDay = maxSightsPerDay(trip);

  const preservedPlaceIds = new Set([...preservedByDate.values()].flat().map((s) => s.placeId).filter(Boolean));

  const placesByLeg = new Map<string, Place[]>(legs.map((l) => [l.id, []]));
  for (const place of places) {
    if (!place.googlePlaceId || !place.coordinates) continue;
    const leg = assignPlaceToLeg(place, legs, placeLegHints);
    if (leg) placesByLeg.get(leg.id)?.push(place);
  }

  const visitsByDate = new Map<string, ItineraryStop[]>();

  for (const leg of legs) {
    const legPlaces = placesByLeg.get(leg.id) ?? [];
    const legDays = dayPlans.filter(
      ({ date, plan }) => plan.type === "sightseeing" && plan.leg.id === leg.id && !getDayBounds(trip, leg, date).skipSightseeing,
    );
    const dates = legDays.map(({ date }) => date);
    if (dates.length === 0) continue;

    const startPoint =
      getDayStartStay(leg, dates[0])?.coordinates ??
      getLegStartPoint(leg, legPlaces) ??
      centroid(legPlaces.flatMap((p) => (p.coordinates ? [p.coordinates] : [])));
    if (!startPoint) continue;

    // Day trips: each town's places fill its day; base-city places share the other days.
    const zonePlan = planLegZones(env.legZones?.get(leg.id), dates, legPlaces);
    const baseDays = dates.map((_, i) => i).filter((i) => !zonePlan.reserved.has(dates[i]));
    const daysFor = (place: Place): number[] => {
      const zone = zonePlan.zoneOf(place);
      const zoneDate = zone >= 0 ? zonePlan.dateOfZone.get(zone) : undefined;
      const allowed = zoneDate ? [dates.indexOf(zoneDate)] : zone >= 0 && zonePlan.dateOfZone.size > 0 ? [] : baseDays.length ? baseDays : dates.map((_, i) => i);
      return allowed.filter((i) => !isClosedOnDate(place, dates[i]));
    };

    const slots: DaySlot[] = legDays.map(({ date, plan }): DaySlot => {
      const preserved = preservedByDate.get(date) ?? [];
      const pinned = preserved.filter((s) => isPreservedVisit(s) && !s.fixedStartTime);
      const booked = preserved.filter((s) => isPreservedVisit(s) && s.fixedStartTime);
      const from = plan.type === "sightseeing" && plan.transferOnDay ? legs.find((l) => l.id === plan.transferOnDay!.fromLegId) : undefined;
      const transfer = plan.type === "sightseeing" && plan.transferOnDay && from ? [buildTransferStop(trip, plan.transferOnDay, from, leg)] : [];
      // Judge each day by the sky over its own area.
      const zone = [...zonePlan.dateOfZone].find(([, d]) => d === date)?.[0];
      const area = zone !== undefined ? env.legZones?.get(leg.id)?.zones[zone]?.center : undefined;
      return {
        date,
        ctx: makeDayContext(env, date, leg, area ?? startPoint),
        rest: [...transfer, ...booked],
        pinned,
        preservedMeals: preservedMealMap(preserved),
        capacity: Math.max(maxPerDay - booked.length, pinned.length),
      };
    });

    const candidates: Candidate[] = legPlaces
      .filter((p) => !preservedPlaceIds.has(p.googlePlaceId!) && !isEatery(p) && !isExcluded(p, trip))
      .map((p) => ({ stop: placeToStop(p, trip, leg.id), worth: worthOf(p, trip), days: daysFor(p) }));

    allocate(slots, candidates, startPoint).forEach((visits, i) => visitsByDate.set(dates[i], visits));
  }

  const built = buildDays(env, (leg, date, dayNumber, transferStop) =>
    buildSightseeingDay(env, leg, date, dayNumber, visitsByDate.get(date) ?? [], preservedByDate.get(date) ?? [], transferStop, undefined),
  );
  return { ...built, days: fillTripMeals(built.days, env) };
}

/** Gives every untouched meal of the trip a real place, without sending you to the same one twice. */
export function fillTripMeals(days: ItineraryDay[], env: EngineEnv, opts: { onlyBroken?: boolean } = {}): ItineraryDay[] {
  const used = new Set(days.flatMap((d) => d.stops.filter((s) => s.stopType === "meal" && s.placeId).map((s) => s.placeId)));
  return days.map((day) => fillMeals(day, env, used, opts));
}

export interface AiPlaceAssignment {
  /** date -> ordered googlePlaceIds the AI assigned to that date */
  byDate: Map<string, string[]>;
  /** date -> AI-suggested dress-code line for that date */
  dressCodeByDate: Map<string, string>;
}

/** Same as generateItineraryDays, but the AI decides which place goes on which date. The order and
 * the times still come from the scheduler, never from the AI. */
export function buildDaysFromPlaceAssignment(env: EngineEnv, places: Place[], assignment: AiPlaceAssignment): GeneratedDays {
  const placesById = new Map(places.filter((p) => p.googlePlaceId).map((p) => [p.googlePlaceId!, p]));

  const built = buildDays(env, (leg, date, dayNumber, transferStop) => {
    const bounds = getDayBounds(env.trip, leg, date);
    const visits = bounds.skipSightseeing
      ? []
      : (assignment.byDate.get(date) ?? [])
          .map((id) => placesById.get(id))
          .filter((p): p is Place => Boolean(p?.coordinates) && !isEatery(p!))
          .map((p) => placeToStop(p, env.trip, leg.id));
    return buildSightseeingDay(env, leg, date, dayNumber, visits, [], transferStop, assignment.dressCodeByDate.get(date));
  });
  return { ...built, days: fillTripMeals(built.days, env) };
}

// ---------------------------------------------------------------------------------------------
// Filling leftovers & user edits
// ---------------------------------------------------------------------------------------------

function keptDroppableCount(stops: ItineraryStop[]): number {
  return stops.filter(isDroppable).length;
}

/** For leftovers: a day-trip place may only go on its town's day; a base place stays off them. */
function zoneDateFilter(env: EngineEnv, leg: TripLeg, place: Place, allPlaces: Place[], days: ItineraryDay[]): (date: string) => boolean {
  const lz = env.legZones?.get(leg.id);
  if (!lz || lz.zones.length === 0) return () => true;
  const dates = days
    .filter((d) => d.dayType === "sightseeing" && d.legId === leg.id && !getDayBounds(env.trip, leg, d.date).skipSightseeing)
    .map((d) => d.date);
  const legs = getEffectiveLegs(env.trip);
  const hints = buildPlaceLegHints(env.trip);
  const legPlaces = allPlaces.filter((p) => assignPlaceToLeg(p, legs, hints)?.id === leg.id);
  const plan = planLegZones(lz, dates, legPlaces);
  if (plan.dateOfZone.size === 0) return () => true;
  const zone = plan.zoneOf(place);
  if (zone >= 0) {
    const date = plan.dateOfZone.get(zone);
    return (d) => d === date;
  }
  return plan.reserved.size < dates.length ? (d) => !plan.reserved.has(d) : () => true;
}

/** Tries to fit every selected place that isn't scheduled anywhere onto a day of its leg that has
 * room (strictly — without pushing anything else out). The rest become "optional" with a reason. */
export function fillUnscheduledPlaces(
  days: ItineraryDay[],
  places: Place[],
  env: EngineEnv,
): { days: ItineraryDay[]; optionalPlaces: OptionalItineraryPlace[] } {
  const { trip } = env;
  const legs = getEffectiveLegs(trip);
  const placeLegHints = buildPlaceLegHints(trip);
  const scheduledIds = new Set(days.flatMap((d) => d.stops.map((s) => s.placeId)).filter(Boolean));

  const updatedDays = [...days];
  const optionalPlaces: OptionalItineraryPlace[] = [];

  for (const place of places) {
    if (!place.googlePlaceId || !place.coordinates || scheduledIds.has(place.googlePlaceId)) continue;
    if (isExcluded(place, trip)) continue;

    const leg = assignPlaceToLeg(place, legs, placeLegHints);
    const allowedDate = leg ? zoneDateFilter(env, leg, place, places, updatedDays) : () => true;
    const candidates = updatedDays
      .map((d, idx) => ({ d, idx }))
      .filter(({ d }) => d.dayType === "sightseeing" && (!leg || d.legId === leg.id) && allowedDate(d.date));

    let placed = false;
    if (!isEatery(place)) {
      const draft = placeToStop(place, trip, leg?.id);
      const options = candidates
        .filter(({ d }) => {
          const dayLeg = legForDate(trip, d.date, d.legId);
          const sights = d.stops.filter((s) => s.stopType !== "meal" && s.stopType !== "transfer" && s.stopType !== "return").length;
          return dayLeg && !getDayBounds(trip, dayLeg, d.date).skipSightseeing && !isClosedOnDate(place, d.date) && sights < maxSightsPerDay(trip);
        })
        .map(({ d, idx }) => ({ d, idx, fit: bestSlot(d, draft, env) }))
        .sort((a, b) => a.fit.cost - b.fit.cost);

      for (const { d, idx, fit } of options) {
        if (fit.verdict === "no" || fit.cost > worthOf(place, trip) || fit.pace === "Too much") continue;
        const before = keptDroppableCount(d.stops);
        const result = walkDay(insertIntoDay(d, draft, env, fit.index), contextForDay(env, d), { strict: true, autoMeals: false });
        if (result.stops.some((s) => s.id === draft.id) && keptDroppableCount(result.stops) === before + 1) {
          updatedDays[idx] = { ...d, stops: result.stops };
          placed = true;
          break;
        }
      }
    }

    if (!placed) {
      const openDays = candidates.filter(({ d }) => !isClosedOnDate(place, d.date));
      let reason: string;
      if (candidates.length === 0) reason = "This city has no sightseeing days left.";
      else if (openDays.length === 0) {
        const closedOn = [...new Set(candidates.map(({ d }) => weekdayName(d.date)))].join(", ");
        reason = `Closed on every day you're there (${closedOn}).`;
      } else if (isEatery(place)) {
        reason = "It wasn't on the way at a mealtime.";
      } else {
        reason = "No day had room for it without rushing.";
      }

      optionalPlaces.push({
        placeId: place.googlePlaceId,
        placeName: place.name,
        category: place.category,
        coordinates: place.coordinates,
        legId: leg?.id,
        reason,
      });
    }
  }

  return { days: updatedDays, optionalPlaces };
}

/** Puts a place on a chosen day even if it overruns — the user asked for exactly this, so it's
 * kept and flagged rather than silently refused. */
export function forceInsertPlaceIntoDay(
  day: ItineraryDay,
  place: Place,
  env: EngineEnv,
  opts: { userAdded?: boolean; index?: number } = {},
): ItineraryDay {
  const leg = legForDate(env.trip, day.date, day.legId);
  const stop = { ...placeToStop(place, env.trip, leg?.id), userAdded: opts.userAdded || undefined };
  return retimeDay({ ...day, stops: insertIntoDay(day, stop, env, opts.index) }, env).day;
}

export interface CustomStopInput {
  place?: Place;
  name?: string;
  fixedStartTime?: string;
  durationMinutes?: number;
  notes?: string;
}

export function addCustomStop(day: ItineraryDay, input: CustomStopInput, env: EngineEnv): { day: ItineraryDay; stopId: string } {
  const leg = legForDate(env.trip, day.date, day.legId);
  const base: ItineraryStop = input.place
    ? placeToStop(input.place, env.trip, leg?.id)
    : {
        id: randomUUID(),
        placeId: "",
        placeName: input.name!,
        sequence: 0,
        arrivalTime: env.trip.dailyStartTime,
        departureTime: env.trip.dailyStartTime,
        visitDurationMinutes: 60,
        travelDurationMinutes: 0,
        stopType: "activity",
        legId: leg?.id,
      };

  const stop: ItineraryStop = {
    ...base,
    placeName: input.name?.trim() || base.placeName,
    visitDurationMinutes: input.durationMinutes ?? base.visitDurationMinutes,
    fixedStartTime: input.fixedStartTime,
    notes: input.notes,
    userAdded: true,
  };

  return { day: retimeDay({ ...day, stops: insertIntoDay(day, stop, env) }, env).day, stopId: stop.id };
}

export function reorderDayStops(day: ItineraryDay, stopIds: string[], env: EngineEnv): ItineraryDay {
  const byId = new Map(day.stops.map((s) => [s.id, s]));
  const reordered = stopIds.map((id) => byId.get(id)).filter((s): s is ItineraryStop => Boolean(s));
  // Anything the client didn't mention (stale list) keeps its place at the end rather than vanishing.
  const missing = day.stops.filter((s) => !stopIds.includes(s.id));
  const next = [...reordered, ...missing];

  // A meal that was dragged past something is the traveller's now: it stays where they put it.
  const passed = (list: ItineraryStop[], meal: ItineraryStop) =>
    list.slice(0, list.indexOf(meal)).filter((s) => s.stopType !== "meal").map((s) => s.id).sort().join();
  const otherOrder = (list: ItineraryStop[]) => list.filter((s) => s.stopType !== "meal").map((s) => s.id).join();
  const onlyMealsMoved = otherOrder(day.stops) === otherOrder(next);
  const stops = next.map((s) =>
    s.stopType === "meal" && s.autoPicked && onlyMealsMoved && passed(day.stops, s) !== passed(next, s)
      ? { ...s, autoPicked: undefined }
      : s,
  );
  return retimeDay({ ...day, stops }, env).day;
}

/** Puts a day in its best order. Booked slots, meals someone chose and stops already done keep their
 * times; everything else is tried in every order and walked for real. */
export function optimizeDayOrder(
  day: ItineraryDay,
  env: EngineEnv,
): { day: ItineraryDay; savedMinutes: number; savedKm: number; changed: boolean } {
  const same = { day, savedMinutes: 0, savedKm: 0, changed: false };
  if (!canTakeStops(day)) return same;
  const current = retimeDay(day, env).day;
  const result = orderDay(current, env);
  if (result.after >= result.before - 3) return same;
  const [was, is] = [dayTotals(current), dayTotals(result.day)];
  return { day: result.day, savedMinutes: was.driveMinutes - is.driveMinutes, savedKm: was.km - is.km, changed: true };
}

/** Resolves the routing start point (the stay you woke up in, trip hotel, or first stop). */
export function resolveDayStartPoint(day: ItineraryDay, trip: Trip): Coordinates | null {
  const leg = legForDate(trip, day.date, day.legId);
  const stay = leg ? getDayStartStay(leg, day.date) : null;
  if (stay) return stay.coordinates;
  if (trip.hotelCoordinates) return trip.hotelCoordinates;
  return day.stops.find((s) => s.coordinates && s.stopType !== "transfer")?.coordinates ?? null;
}

/** Moves a stop to another day (any leg — the user may deliberately want that). */
export function moveStopBetweenDays(
  fromDay: ItineraryDay,
  toDay: ItineraryDay,
  stopId: string,
  env: EngineEnv,
  targetIndex?: number,
): { fromDay: ItineraryDay; toDay: ItineraryDay } {
  const stop = fromDay.stops.find((s) => s.id === stopId);
  if (!stop) throw new Error("Stop not found in source day");

  const toLeg = legForDate(env.trip, toDay.date, toDay.legId);
  const moved: ItineraryStop = { ...stop, legId: toLeg?.id ?? stop.legId };

  const nextFrom = retimeDay({ ...fromDay, stops: fromDay.stops.filter((s) => s.id !== stopId) }, env).day;
  const nextTo = retimeDay({ ...toDay, stops: insertIntoDay(toDay, moved, env, targetIndex) }, env).day;

  return { fromDay: nextFrom, toDay: nextTo };
}
