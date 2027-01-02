import { randomUUID } from "crypto";
import type { Place } from "@/modules/places/types/place.types";
import type {
  ItineraryDay,
  ItineraryStop,
  ItineraryStopType,
  MealType,
  TravelSource,
} from "@/modules/itinerary/types";
import type { Trip } from "@/modules/trips/types/trip.types";
import type { TripLeg, TripLegTransfer } from "@/modules/trips/types/trip-leg.types";
import {
  buildTripDayPlans,
  getEffectiveLegs,
  getLegStartPoint,
} from "@/modules/trips/utils/trip-leg.utils";
import { getDayEndStay, getDayStartStay, type StayPoint } from "@/modules/trips/utils/stay.utils";
import {
  type Coordinates,
  estimateRoadKm,
  estimateTravelMinutes,
  haversineKm,
  minutesToTime,
  parseTimeToMinutes,
} from "@/utils/geo";
import { minutesFromBest, noRoad, placeProfile, type PlaceProfile } from "@/modules/itinerary/planner/place-profile";
import { sunTimes, type SunTimes } from "@/modules/itinerary/planner/sun";
import { getLegDayBounds, type LegDayBounds } from "@/modules/itinerary/utils/leg-day-bounds.utils";
import {
  clock12,
  fitVisitToHours,
  formatWindows,
  getOpenWindowsOnDate,
  type TimeWindow,
} from "@/modules/places/utils/opening-hours.utils";

// ---------------------------------------------------------------------------------------------
// Travel time
// ---------------------------------------------------------------------------------------------

export interface TravelHop {
  minutes: number;
  km: number;
  source: TravelSource;
}

/** Answers "how long from A to B" — backed by real Google routes where known, estimates otherwise. */
export type TravelLookup = (from: Coordinates, to: Coordinates) => TravelHop;

const NO_TRAVEL: TravelHop = { minutes: 0, km: 0, source: "estimate" };

export function coordKey(c: Coordinates): string {
  return `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
}

export function hopKey(from: Coordinates, to: Coordinates): string {
  return `${coordKey(from)}>${coordKey(to)}`;
}

function sameSpot(a: Coordinates, b: Coordinates): boolean {
  return haversineKm(a, b) < 0.05;
}

/** Finding a day's best order asks for the same few hops thousands of times. */
function remember(lookup: TravelLookup): TravelLookup {
  const known = new WeakMap<Coordinates, WeakMap<Coordinates, TravelHop>>();
  return (from, to) => {
    let row = known.get(from);
    if (!row) known.set(from, (row = new WeakMap()));
    let hop = row.get(to);
    if (!hop) row.set(to, (hop = lookup(from, to)));
    return hop;
  };
}

export function estimateTravelLookup(mode: Trip["transportationMode"]): TravelLookup {
  return remember((from, to) => {
    if (sameSpot(from, to)) return NO_TRAVEL;
    return {
      minutes: estimateTravelMinutes(from, to, mode),
      km: Math.round(estimateRoadKm(from, to) * 10) / 10,
      source: "estimate",
    };
  });
}

/** Prefers measured hops (keyed by hopKey) and falls back to `fallback` for unknown pairs. */
export function travelLookupWithRoutes(
  fallback: TravelLookup,
  measured: Map<string, { minutes: number; km: number }>,
): TravelLookup {
  return remember((from, to) => {
    if (sameSpot(from, to)) return NO_TRAVEL;
    const hit = measured.get(hopKey(from, to));
    return hit ? { minutes: hit.minutes, km: hit.km, source: "route" } : fallback(from, to);
  });
}

/** A boat or a path at the end of the road takes time too, there and back. */
export function withLastStretch(travel: TravelLookup, places: Iterable<Place>): TravelLookup {
  const extra = new Map<string, number>();
  for (const p of places) if (p.coordinates && noRoad(p) && p.access?.minutes) extra.set(coordKey(p.coordinates), p.access.minutes);
  if (extra.size === 0) return travel;
  return remember((from, to) => {
    const hop = travel(from, to);
    const more = sameSpot(from, to) ? 0 : (extra.get(coordKey(from)) ?? 0) + (extra.get(coordKey(to)) ?? 0);
    return more ? { ...hop, minutes: hop.minutes + more } : hop;
  });
}

// ---------------------------------------------------------------------------------------------
// Meals
// ---------------------------------------------------------------------------------------------

interface MealRule {
  label: string;
  durationMin: number;
  /** Never start this meal before this time. */
  earliestMin: number;
  /** Take the meal once the clock reaches this, before the next activity. */
  dueMin: number;
  /** Starting after this is flagged as late. */
  latestStartMin: number;
}

export const MEAL_RULES: Record<MealType, MealRule> = {
  breakfast: { label: "Breakfast", durationMin: 30, earliestMin: 7 * 60, dueMin: 7 * 60, latestStartMin: 10 * 60 + 30 },
  lunch: { label: "Lunch", durationMin: 60, earliestMin: 12 * 60, dueMin: 12 * 60 + 30, latestStartMin: 14 * 60 + 30 },
  tiffin: { label: "Snacks", durationMin: 30, earliestMin: 16 * 60 + 30, dueMin: 16 * 60 + 30, latestStartMin: 18 * 60 },
  dinner: { label: "Dinner", durationMin: 60, earliestMin: 19 * 60, dueMin: 19 * 60 + 30, latestStartMin: 21 * 60 + 30 },
};

export function mealLabel(mealType: MealType | undefined): string {
  return mealType ? MEAL_RULES[mealType].label : "Meal";
}

function mealFitsDay(mealType: MealType, bounds: LegDayBounds): boolean {
  switch (mealType) {
    case "breakfast":
      return bounds.dayStartMin <= 10 * 60;
    case "lunch":
      return bounds.dayStartMin <= 14 * 60 && bounds.dayEndMin >= 12 * 60 + 30;
    case "tiffin":
      return bounds.dayStartMin <= 16 * 60 && bounds.dayEndMin >= 17 * 60 + 30;
    case "dinner":
      // Only when the day actually runs into the evening — not on a day you leave at 18:00.
      return bounds.dayEndMin >= 20 * 60;
  }
}

function makeMealStop(mealType: MealType, legId: string | undefined): ItineraryStop {
  const rule = MEAL_RULES[mealType];
  return {
    id: randomUUID(),
    placeId: "",
    placeName: rule.label,
    sequence: 0,
    arrivalTime: minutesToTime(rule.earliestMin),
    departureTime: minutesToTime(rule.earliestMin + rule.durationMin),
    visitDurationMinutes: rule.durationMin,
    travelDurationMinutes: 0,
    stopType: "meal",
    mealType,
    legId,
  };
}

// ---------------------------------------------------------------------------------------------
// Day context
// ---------------------------------------------------------------------------------------------

/** Everything the scheduler needs that isn't in the day itself. */
export interface EngineEnv {
  trip: Trip;
  placesById: Map<string, Place>;
  travel: TravelLookup;
  /** The same without the boat or the path at the end of a road. */
  road?: TravelLookup;
  /** Day-trip areas per city (legId) with their centres and fixed dates; see `withDayTripZones`. */
  legZones?: Map<string, LegZones>;
  /** Restaurants already known for this trip, for giving meals a real place. */
  foodPlaces?: Place[];
  /** Restaurants and cafés the traveller picked themselves. */
  mealWishes?: Set<string>;
}

// ---------------------------------------------------------------------------------------------
// Day trips: places near a day-trip town get that town's day; the rest stay on base-city days.
// ---------------------------------------------------------------------------------------------

export interface DayTripZone {
  /** The day trip's id (matches the city's placeAreas values). */
  id?: string;
  name: string;
  /** Unknown when the town couldn't be located — then only explicitly picked places join it. */
  center?: Coordinates;
  /** Fixed day (YYYY-MM-DD); omitted = the planner picks one. */
  date?: string;
}

export interface LegZones {
  /** Where the city's days start (the stay); places are compared against it. */
  base?: Coordinates;
  zones: DayTripZone[];
  /** Places the traveller picked for a specific area: place id → zone index, or -1 for the city. */
  explicit?: Map<string, number>;
}

type Zoneable = { googlePlaceId?: string; coordinates?: Coordinates };

/** Which day trip a place belongs to (-1 = the base city): it must be closer to that town than to
 * the base, and within about 60% of the base→town distance of it (at least 25 km). */
export function zoneIndexFor(place: Zoneable, lz: LegZones | undefined): number {
  if (!lz || lz.zones.length === 0) return -1;
  // What the traveller chose wins over distance.
  const chosen = place.googlePlaceId ? lz.explicit?.get(place.googlePlaceId) : undefined;
  if (chosen !== undefined) return chosen;
  if (!place.coordinates) return -1;
  let best = -1;
  let bestKm = Infinity;
  lz.zones.forEach((z, i) => {
    if (!z.center) return;
    const km = haversineKm(place.coordinates!, z.center);
    if (km < bestKm) {
      bestKm = km;
      best = i;
    }
  });
  if (best < 0) return -1;
  const toBase = lz.base ? haversineKm(place.coordinates, lz.base) : Infinity;
  const span = lz.base ? haversineKm(lz.base, lz.zones[best].center!) : 60;
  return bestKm < toBase && bestKm <= Math.max(25, span * 0.6) ? best : -1;
}

export interface LegZonePlan {
  zoneOf: (place: Zoneable) => number;
  /** zone index → the date it's on. */
  dateOfZone: Map<number, string>;
  /** Dates given to day trips (base-city places stay off them). */
  reserved: Set<string>;
}

/** Gives every day trip that has places a date: its fixed one if it's in the city's dates, else the
 * free date nearest the middle of the stay (arrival and departure days are picked last). */
export function planLegZones(lz: LegZones | undefined, dates: string[], legPlaces: Zoneable[]): LegZonePlan {
  const zoneOf = (p: Zoneable) => zoneIndexFor(p, lz);
  const dateOfZone = new Map<number, string>();
  if (!lz || lz.zones.length === 0 || dates.length === 0) return { zoneOf, dateOfZone, reserved: new Set() };

  const used = new Set(legPlaces.map(zoneOf).filter((i) => i >= 0));
  lz.zones.forEach((z, i) => {
    if (z.date && dates.includes(z.date)) dateOfZone.set(i, z.date);
  });
  const middle = (dates.length - 1) / 2;
  const byPreference = dates
    .map((d, i) => ({ d, i }))
    .sort((a, b) => {
      const edge = (i: number) => (i === 0 || i === dates.length - 1 ? 1 : 0);
      return edge(a.i) - edge(b.i) || Math.abs(a.i - middle) - Math.abs(b.i - middle) || a.i - b.i;
    })
    .map((x) => x.d);
  for (const i of used) {
    if (dateOfZone.has(i)) continue;
    const taken = new Set(dateOfZone.values());
    const free = byPreference.find((d) => !taken.has(d));
    // Keep at least one day for the base city when there's more than one day.
    const enoughLeft = dates.length - taken.size > 1 || dates.length === 1;
    if (free && enoughLeft) dateOfZone.set(i, free);
  }
  return { zoneOf, dateOfZone, reserved: new Set(dateOfZone.values()) };
}

export interface DayContext {
  env: EngineEnv;
  date: string;
  legId?: string;
  bounds: LegDayBounds;
  startPoint: Coordinates | null;
  endStay: StayPoint | null;
  sun: SunTimes | null;
  /** The start was chosen by hand (or it's "from now"), so it doesn't move for a better first stop. */
  startIsFixed?: boolean;
}

/** Waiting longer than this for a place to open isn't worth it — the generator tries another day. */
const MAX_AUTO_WAIT_MINUTES = 90;

export function centroid(points: Coordinates[]): Coordinates | null {
  if (points.length === 0) return null;
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}

function findLeg(trip: Trip, legId: string | undefined): TripLeg | undefined {
  return legId ? getEffectiveLegs(trip).find((l) => l.id === legId) : undefined;
}

/** The leg whose sightseeing covers `date` (a day's own legId wins when set). */
export function legForDate(trip: Trip, date: string, legId?: string): TripLeg | undefined {
  const byId = findLeg(trip, legId);
  if (byId) return byId;
  const plan = buildTripDayPlans(trip).find((d) => d.date === date)?.plan;
  return plan?.type === "sightseeing" ? plan.leg : undefined;
}

export function buildTransferStop(
  trip: Trip,
  transfer: Pick<TripLegTransfer, "id" | "label" | "estimatedTravelMinutes" | "date">,
  fromLeg: TripLeg,
  toLeg: TripLeg,
): ItineraryStop {
  const fromPoint = getDayStartStay(fromLeg, transfer.date)?.coordinates ?? getLegStartPoint(fromLeg, []);
  const toPoint = getDayEndStay(toLeg, transfer.date)?.coordinates ?? getLegStartPoint(toLeg, []);
  let travelMin = transfer.estimatedTravelMinutes ?? 180;

  if (fromPoint && toPoint) {
    travelMin = Math.max(
      transfer.estimatedTravelMinutes ?? 0,
      estimateTravelMinutes(fromPoint, toPoint, trip.transportationMode),
    );
  }

  let arrivalMin = parseTimeToMinutes(trip.dailyStartTime) + 30;
  let departureMin = arrivalMin + travelMin;
  let placeName = transfer.label;
  let notes = `Inter-city travel from ${fromLeg.baseCity} to ${toLeg.baseCity}`;

  // A booked flight/train/bus for this transfer: its real times drive the day.
  const booking = (trip.bookings ?? []).find((b) => b.transferId === transfer.id && b.startTime);
  if (booking?.startTime) {
    arrivalMin = parseTimeToMinutes(booking.startTime);
    const sameDayArrival = booking.endTime && (!booking.endDate || booking.endDate === booking.startDate);
    departureMin = sameDayArrival
      ? parseTimeToMinutes(booking.endTime!)
      : booking.endDate && booking.endDate > booking.startDate
        ? 24 * 60 - 1
        : arrivalMin + travelMin;
    if (departureMin <= arrivalMin) departureMin = arrivalMin + travelMin;
    placeName = booking.title;
    notes = [
      `${fromLeg.baseCity} → ${toLeg.baseCity}`,
      booking.provider,
      booking.confirmationNumber ? `Conf. ${booking.confirmationNumber}` : undefined,
    ]
      .filter(Boolean)
      .join(" · ");
    travelMin = departureMin - arrivalMin;
  }

  return {
    id: randomUUID(),
    placeId: `transfer-${fromLeg.id}-${toLeg.id}`,
    placeName,
    sequence: 1,
    arrivalTime: minutesToTime(arrivalMin),
    departureTime: minutesToTime(departureMin),
    visitDurationMinutes: travelMin,
    travelDurationMinutes: 30,
    coordinates: toPoint ?? fromPoint ?? undefined,
    category: "Transfer",
    stopType: "transfer",
    notes,
  };
}

/** Rebuilds a day's inter-city transfer stop from the current trip (legs, stays, linked booking),
 * keeping its id. Days without a transfer are returned unchanged. */
function refreshTransferStop(day: ItineraryDay, trip: Trip): ItineraryDay {
  const plan = buildTripDayPlans(trip).find((d) => d.date === day.date)?.plan;
  const transfer = plan?.type === "transfer" ? plan.transfer : plan?.type === "sightseeing" ? plan.transferOnDay : undefined;
  if (!transfer) return day;

  const legs = getEffectiveLegs(trip);
  const fromLeg = legs.find((l) => l.id === transfer.fromLegId);
  const toLeg = legs.find((l) => l.id === transfer.toLegId);
  if (!fromLeg || !toLeg) return day;

  const existing = day.stops.find((s) => s.stopType === "transfer");
  const fresh = { ...buildTransferStop(trip, transfer, fromLeg, toLeg), id: existing?.id ?? randomUUID() };
  const rest = day.stops.filter((s) => s.stopType !== "transfer");
  return { ...day, transferLabel: fresh.placeName, stops: [fresh, ...rest] };
}

/** Day bounds (start/end minutes) for a leg's date, including the shortened start when the day
 * begins with an inter-city transfer into this leg. */
export function getDayBounds(trip: Trip, leg: TripLeg, date: string): LegDayBounds {
  const plan = buildTripDayPlans(trip).find((d) => d.date === date)?.plan;
  const transferOnDay = plan?.type === "sightseeing" && plan.leg.id === leg.id ? plan.transferOnDay : undefined;

  let transferEndMin: number | undefined;
  if (transferOnDay) {
    const fromLeg = findLeg(trip, transferOnDay.fromLegId);
    if (fromLeg) {
      transferEndMin = parseTimeToMinutes(buildTransferStop(trip, transferOnDay, fromLeg, leg).departureTime);
    }
  }

  return getLegDayBounds(leg, date, trip, transferOnDay, transferEndMin);
}

export function makeDayContext(env: EngineEnv, date: string, leg: TripLeg | undefined, fallbackStart: Coordinates | null): DayContext {
  const { trip } = env;
  const bounds: LegDayBounds = leg
    ? getDayBounds(trip, leg, date)
    : {
        dayStartMin: parseTimeToMinutes(trip.dailyStartTime),
        dayEndMin: parseTimeToMinutes(trip.dailyEndTime),
        skipSightseeing: false,
      };

  const startPoint =
    (leg ? getDayStartStay(leg, date)?.coordinates : undefined) ?? trip.hotelCoordinates ?? fallbackStart;
  const sunAt = fallbackStart ?? startPoint;

  return {
    env,
    date,
    legId: leg?.id,
    bounds,
    startPoint: startPoint ?? null,
    endStay: leg ? getDayEndStay(leg, date) : null,
    sun: sunAt ? sunTimes(date, sunAt, leg?.country || trip.destinationCountry) : null,
  };
}

/** The same day starting at another time — never before you've arrived. */
function withStart(ctx: DayContext, start: number): DayContext {
  const arrives = ctx.bounds.dayStartMin > parseTimeToMinutes(ctx.env.trip.dailyStartTime);
  const dayStartMin = arrives ? Math.max(start, ctx.bounds.dayStartMin) : start;
  return { ...ctx, startIsFixed: true, bounds: { ...ctx.bounds, dayStartMin } };
}

export function contextForDay(env: EngineEnv, day: ItineraryDay): DayContext {
  const leg = legForDate(env.trip, day.date, day.legId);
  const firstCoords = day.stops.find((s) => s.coordinates && s.stopType !== "transfer")?.coordinates ?? null;
  const ctx = makeDayContext(env, day.date, leg, firstCoords);
  return day.startTime ? withStart(ctx, parseTimeToMinutes(day.startTime)) : ctx;
}

// ---------------------------------------------------------------------------------------------
// The scheduler: walks one day's stops in order and assigns real times
// ---------------------------------------------------------------------------------------------

interface WalkOptions {
  /** Drop auto-generated sights that don't fit (closed, closes early, past day end). When false,
   * nothing is removed — problems are reported as warnings on the stop instead. */
  strict: boolean;
  /** Insert meal blocks when they fall due (generation). When false, meals already in the
   * sequence are scheduled where they sit (user edits). */
  autoMeals: boolean;
  /** autoMeals only: meals to reuse instead of fresh placeholders (e.g. a chosen restaurant). */
  preservedMeals?: Map<MealType, ItineraryStop>;
  /** Put every meal without a booked time at its mealtime, whatever its place in the list. */
  floatMeals?: boolean;
}

export interface WalkResult {
  stops: ItineraryStop[];
  dropped: ItineraryStop[];
  /** Back at the stay (or done with the last stop), in minutes since midnight; can pass 1440. */
  endMin: number;
  /** How bad this order is, in "minutes of annoyance": driving, waiting, closed doors, late meals,
   * a missed sunset. Only comparable between orders of the same day. */
  cost: number;
}

/** What a day's order is judged on. All in minutes, so a closed door is "worth" a very long drive. */
const COST = {
  travel: 1.4,
  wait: 0.45,
  /** On top of waiting, per minute past the first two hours: nobody wants half a day of nothing.
   * Waiting for the sunset doesn't count. */
  idle: 0.6,
  /** Lanes, forts and gardens in the dark. */
  afterDark: 70,
  closed: 500,
  late: 2,
  missedSunset: 90,
  pastDayEnd: 3,
  pastMidnight: 8,
  clash: 300,
};

/** What there is to see goes with the light. */
const BY_DAYLIGHT = new Set<PlaceProfile["kind"]>(["fort", "viewpoint", "beach", "waterside", "waterfall", "park", "wildlife", "island", "cave", "palace", "church", "sight"]);

function isDroppable(stop: ItineraryStop): boolean {
  if (stop.locked || stop.userAdded || stop.fixedStartTime) return false;
  return stop.stopType === undefined || stop.stopType === "sight" || stop.stopType === "food" || stop.stopType === "market";
}

export { isDroppable };

function isAnchor(stop: ItineraryStop): boolean {
  return Boolean(stop.fixedStartTime);
}

/** A meal nobody has touched (no restaurant yet, or one the planner picked) — its position in the
 * list means nothing, so it always floats to its mealtime when the day is re-timed. */
function isFloatingMeal(stop: ItineraryStop): boolean {
  return stop.stopType === "meal" && (!stop.placeId || Boolean(stop.autoPicked)) && !stop.fixedStartTime;
}

/** Snacks are never added by the planner: a day with four meals has no room to do nothing. They can
 * still be added by hand. */
const AUTO_MEALS: MealType[] = ["breakfast", "lunch", "dinner"];

/** Finishing a stop later than this means the meal should have come first. */
const EAT_BEFORE: Record<"lunch" | "tiffin" | "dinner", number> = { lunch: 14 * 60, tiffin: 18 * 60, dinner: 21 * 60 };

/** A market or bar after dinner may run this late on days that aren't cut short. */
const NIGHT_END = 23 * 60 + 30;
const MIDNIGHT = 24 * 60;
/** Being back this long after the day's end is fine: it's the drive home. */
const HOME_GRACE = 75;
/** Stay until a little after the sun is down, and be there a little before. */
const AFTER_SUNSET = 15;
/** Free time before the sunset beats a sunset you drove away from. */
const MAX_SUNSET_HOLD = 300;

function stripComputed(stop: ItineraryStop): ItineraryStop {
  return { ...stop, warnings: undefined, openingHoursToday: undefined };
}

export { stripComputed };

const roundUp5 = (minutes: number) => Math.ceil(minutes / 5) * 5;

const profileCache = new WeakMap<Place, Map<string, PlaceProfile>>();
function profileOf(place: Place, stopType: ItineraryStopType | undefined): PlaceProfile {
  const byType = profileCache.get(place) ?? new Map<string, PlaceProfile>();
  profileCache.set(place, byType);
  const key = stopType ?? "";
  const hit = byType.get(key) ?? placeProfile(place, stopType);
  byType.set(key, hit);
  return hit;
}

/** Trying hundreds of orders asks for the same hours again and again. */
const windowsCache = new WeakMap<Place, Map<string, TimeWindow[] | null>>();
export function openWindows(place: Place, date: string): TimeWindow[] | null {
  const byDate = windowsCache.get(place) ?? new Map<string, TimeWindow[] | null>();
  windowsCache.set(place, byDate);
  const known = byDate.get(date);
  if (known !== undefined) return known;
  const windows = getOpenWindowsOnDate(place, date);
  byDate.set(date, windows);
  return windows;
}

/** Walks one day's stops in order and gives each a time: open when you arrive, meals at mealtimes,
 * at the beach for the sunset, night markets at night, back in bed the same day. */
export function walkDay(sequence: ItineraryStop[], ctx: DayContext, opts: WalkOptions): WalkResult {
  const { env, bounds, date } = ctx;
  const { placesById, travel } = env;

  const leading = sequence.filter((s) => s.stopType === "transfer");
  const existingReturn = sequence.find((s) => s.stopType === "return");
  const generating = opts.autoMeals;
  const allMiddle = sequence.filter((s) => s.stopType !== "transfer" && s.stopType !== "return").map(stripComputed);

  // Meals the walk places by time rather than by list position: every meal type the day has room
  // for when generating; otherwise just the untouched meals already on the day.
  const floats = (s: ItineraryStop) =>
    opts.floatMeals ? s.stopType === "meal" && !s.fixedStartTime : isFloatingMeal(s);
  const floating = generating ? [] : allMiddle.filter(floats);
  const autoMealTypes = new Set<MealType>(
    generating ? AUTO_MEALS.filter((m) => mealFitsDay(m, bounds)) : floating.map((m) => m.mealType ?? "lunch"),
  );
  const mealSource = new Map<MealType, ItineraryStop>([
    ...(opts.preservedMeals ?? new Map()),
    ...floating.map((m) => [m.mealType ?? "lunch", m] as const),
  ]);
  if (generating) for (const type of opts.preservedMeals?.keys() ?? []) autoMealTypes.add(type);
  // Two untouched meals of one kind (possible after hand edits) keep the later one in the list.
  const middle = allMiddle.filter((s) => (generating ? s.stopType !== "meal" : !floats(s) || mealSource.get(s.mealType ?? "lunch") !== s));

  const anchors = middle.filter(isAnchor).sort(
    (a, b) => parseTimeToMinutes(a.fixedStartTime!) - parseTimeToMinutes(b.fixedStartTime!),
  );
  const flexible = middle.filter((s) => !isAnchor(s));

  const out: ItineraryStop[] = [];
  const dropped: ItineraryStop[] = [];
  const mealsDone = new Set<MealType>();

  const profileFor = (stop: ItineraryStop): PlaceProfile | undefined => {
    const place = stop.placeId ? placesById.get(stop.placeId) : undefined;
    return place ? profileOf(place, stop.stopType) : undefined;
  };

  const sunset = ctx.sun?.sunset;
  const canRunLate = bounds.dayEndMin >= 21 * 60;
  const latestEnd = (profile: PlaceProfile | undefined) =>
    profile?.night && canRunLate ? Math.max(bounds.dayEndMin, NIGHT_END) : bounds.dayEndMin;

  let cost = 0;
  let t = startOfDay(flexible, ctx, autoMealTypes.has("breakfast"), profileFor);
  let loc: Coordinates | null = ctx.startPoint;

  const hopTo = (coords: Coordinates | undefined): TravelHop => (coords && loc ? travel(loc, coords) : NO_TRAVEL);

  const emit = (stop: ItineraryStop, start: number, duration: number, hop: TravelHop, warnings: string[], hours?: string) => {
    out.push({
      ...stop,
      arrivalTime: minutesToTime(start),
      departureTime: minutesToTime(start + duration),
      visitDurationMinutes: duration,
      travelDurationMinutes: hop.minutes,
      travelDistanceKm: hop.km > 0 ? hop.km : undefined,
      travelSource: stop.coordinates && hop.minutes > 0 ? hop.source : undefined,
      warnings: warnings.length > 0 ? warnings : undefined,
      openingHoursToday: hours,
    });
    const waits = Math.max(0, start - t - hop.minutes - 5);
    cost += hop.minutes * COST.travel + waits * COST.wait + (stop.forSunset ? 0 : Math.max(0, waits - 120) * COST.idle);
    t = start + duration;
    if (stop.coordinates) loc = stop.coordinates;
  };

  const placeMeal = (stop: ItineraryStop) => {
    const mealType = stop.mealType ?? "lunch";
    const rule = MEAL_RULES[mealType];
    const duration = stop.visitDurationMinutes > 0 ? stop.visitDurationMinutes : rule.durationMin;
    const hop = hopTo(stop.coordinates);
    const arrive = roundUp5(t + hop.minutes);
    const warnings: string[] = [];

    let start = Math.max(arrive, rule.earliestMin);
    const place = stop.placeId ? placesById.get(stop.placeId) : undefined;
    const windows = place ? openWindows(place, date) : null;

    if (stop.fixedStartTime) {
      const fixed = parseTimeToMinutes(stop.fixedStartTime);
      if (arrive > fixed + 5) {
        warnings.push(`You'd arrive ${arrive - fixed} min after your ${clock12(fixed)} booking`);
        cost += COST.clash;
      }
      start = fixed;
      const fit = fitVisitToHours(windows, start, duration, date);
      if (fit.unavailable && fit.warning) warnings.push(fit.warning);
    } else {
      const fit = fitVisitToHours(windows, start, duration, date);
      start = roundUp5(fit.start);
      if (fit.warning) warnings.push(fit.warning);
      if (fit.unavailable) cost += COST.closed / 2;
      cost += Math.max(0, start - EAT_BEFORE_START[mealType]) * COST.late;
    }

    if (start > rule.latestStartMin) warnings.push(`Late ${rule.label.toLowerCase()}, at ${clock12(start)}`);

    emit(stop, start, duration, hop, warnings, formatWindows(windows));
    mealsDone.add(mealType);
  };

  /** Hold here for the sunset? Only when this is the last good spot for it on the way. */
  const sunsetStart = (stop: ItineraryStop, profile: PlaceProfile, arrive: number, rest: ItineraryStop[]): number | null => {
    if (sunset === undefined || !profile.sunset || arrive > sunset - 5) return null;
    const start = Math.max(arrive, Math.floor((sunset + AFTER_SUNSET - stop.visitDurationMinutes) / 5) * 5);
    // Once it is there for the sunset it stays that way, however quiet the day before it is.
    if (start - arrive > MAX_SUNSET_HOLD && !stop.forSunset) return null;
    let clock = arrive + stop.visitDurationMinutes;
    let from = stop.coordinates;
    for (const later of rest) {
      if (later.stopType === "meal") continue;
      clock += from && later.coordinates ? travel(from, later.coordinates).minutes : 0;
      if (clock > sunset - 15) break;
      if (profileFor(later)?.sunset) return null;
      clock += later.visitDurationMinutes;
      from = later.coordinates ?? from;
    }
    return start;
  };

  let couldSeeSunset = false;
  let sawSunset = false;

  const placeVisit = (stop: ItineraryStop, nextAnchor: ItineraryStop | undefined, rest: ItineraryStop[]): void => {
    const place = stop.placeId ? placesById.get(stop.placeId) : undefined;
    const profile = profileFor(stop);
    const duration = stop.visitDurationMinutes;
    const hop = hopTo(stop.coordinates);
    const arrive = roundUp5(t + hop.minutes);
    const warnings: string[] = [];
    const windows = place ? openWindows(place, date) : null;

    let start = arrive;
    let unavailable = false;

    if (stop.fixedStartTime) {
      const fixed = parseTimeToMinutes(stop.fixedStartTime);
      if (arrive > fixed + 5) {
        warnings.push(`You'd arrive ${arrive - fixed} min after the booked ${clock12(fixed)}`);
        cost += COST.clash;
      }
      start = fixed;
      const fit = fitVisitToHours(windows, start, duration, date);
      if (fit.unavailable && fit.warning) warnings.push(fit.warning);
    } else {
      const wanted = profile ? (sunsetStart(stop, profile, arrive, rest) ?? Math.max(arrive, nightStart(profile, bounds))) : arrive;
      let fit = fitVisitToHours(windows, wanted, duration, date);
      // Shuts before the sun is down: go when you get there instead.
      if (fit.unavailable && wanted > arrive) fit = fitVisitToHours(windows, arrive, duration, date);
      start = roundUp5(fit.start);
      unavailable = fit.unavailable;
      // Waiting for a night market to open is just the evening going by.
      if (fit.warning && (fit.unavailable || !profile?.night)) warnings.push(fit.warning);
    }

    const end = start + duration;
    const getsSunset = sunset !== undefined && Boolean(profile?.sunset) && start <= sunset - 5 && end >= sunset;
    const homeAt = end + (ctx.endStay && stop.coordinates ? travel(stop.coordinates, ctx.endStay.coordinates).minutes : 0);
    const limit = latestEnd(profile);
    const overruns = end > limit || homeAt > Math.max(limit, bounds.dayEndMin) + HOME_GRACE || homeAt > MIDNIGHT;
    const clashesWithAnchor = Boolean(
      nextAnchor &&
        end + (stop.coordinates && nextAnchor.coordinates ? travel(stop.coordinates, nextAnchor.coordinates).minutes : 0) >
          parseTimeToMinutes(nextAnchor.fixedStartTime!),
    );
    const waitsTooLong = start - arrive > MAX_AUTO_WAIT_MINUTES && !profile?.night && !getsSunset;

    if (opts.strict && isDroppable(stop) && (unavailable || overruns || clashesWithAnchor || waitsTooLong)) {
      dropped.push(stop);
      return;
    }

    if (unavailable) cost += COST.closed;
    if (clashesWithAnchor) cost += COST.clash;
    if (profile && !stop.fixedStartTime) cost += profile.weight * minutesFromBest(profile, start);
    if (profile?.sunset && profile.weight >= 0.2) couldSeeSunset = true;
    if (getsSunset) sawSunset = true;
    if (profile && !stop.fixedStartTime && sunset !== undefined && start > sunset + 20 && BY_DAYLIGHT.has(profile.kind)) cost += COST.afterDark;
    if (stop.forSunset && sunset !== undefined && start > sunset - 5) {
      warnings.push(`You'd miss the sunset at ${clock12(sunset)}`);
      cost += COST.missedSunset;
    }

    if (end > limit && !stop.fixedStartTime) warnings.push(`Runs past the end of your day, ${clock12(bounds.dayEndMin)}`);
    const forSunset = getsSunset || (stop.forSunset && sunset !== undefined && start > sunset - 5) || undefined;
    emit({ ...stop, forSunset }, start, duration, hop, warnings, formatWindows(windows));
    cost += Math.max(0, t - limit) * COST.pastDayEnd;
  };

  const placeAnchor = (stop: ItineraryStop) => {
    if (stop.stopType === "meal") placeMeal(stop);
    else placeVisit(stop, undefined, []);
  };

  const placeAutoMeal = (mealType: MealType) => {
    autoMealTypes.delete(mealType);
    placeMeal(mealSource.get(mealType) ?? makeMealStop(mealType, ctx.legId));
  };

  /** When `stop` would start and end if it were done next. */
  const projected = (stop: ItineraryStop): { start: number; end: number } => {
    const arrive = roundUp5(t + hopTo(stop.coordinates).minutes);
    if (stop.fixedStartTime) {
      const fixed = Math.max(arrive, parseTimeToMinutes(stop.fixedStartTime));
      return { start: fixed, end: fixed + stop.visitDurationMinutes };
    }
    const profile = profileFor(stop);
    const place = stop.placeId ? placesById.get(stop.placeId) : undefined;
    const wanted =
      stop.stopType === "meal"
        ? Math.max(arrive, MEAL_RULES[stop.mealType ?? "lunch"].earliestMin)
        : profile
          ? Math.max(arrive, nightStart(profile, bounds))
          : arrive;
    const start = place ? fitVisitToHours(openWindows(place, date), wanted, stop.visitDurationMinutes, date).start : wanted;
    return { start, end: start + stop.visitDurationMinutes };
  };

  /** Late in a thin morning: have lunch, and see this one as the sun goes down. */
  const keepsForSunset = (stop: ItineraryStop, profile: PlaceProfile | undefined, rest: ItineraryStop[]): boolean => {
    if (!profile?.sunset || t < 10 * 60) return false;
    const fed = Math.max(t, MEAL_RULES.lunch.earliestMin) + MEAL_RULES.lunch.durationMin;
    const start = sunsetStart(stop, profile, roundUp5(fed + hopTo(stop.coordinates).minutes), rest);
    const place = stop.placeId ? placesById.get(stop.placeId) : undefined;
    return start !== null && !fitVisitToHours(place ? openWindows(place, date) : null, start, stop.visitDurationMinutes, date).unavailable;
  };

  const insertDueMeals = (next: ItineraryStop, rest: ItineraryStop[]) => {
    for (const mealType of ["lunch", "tiffin", "dinner"] as const) {
      if (!autoMealTypes.has(mealType) || mealsDone.has(mealType)) continue;
      const rule = MEAL_RULES[mealType];
      const profile = profileFor(next);
      const arrive = roundUp5(t + hopTo(next.coordinates).minutes);
      const held = profile ? sunsetStart(next, profile, arrive, rest) : null;
      const plan = projected(next);
      const end = held !== null ? held + next.visitDurationMinutes : plan.end;
      // Going first costs waiting for the kitchen to open; going after costs a late meal.
      const waitNow = Math.max(0, rule.earliestMin - t);
      const lateAfter = Math.max(0, end - EAT_BEFORE[mealType]);
      // Dinner, then the bar: not a drink on an empty stomach and a late drive to food.
      const beforeDrinks = mealType === "dinner" && Boolean(profile?.night) && plan.start >= rule.earliestMin - 30;
      const catchesSunset = held !== null && sunset !== undefined && t + rule.durationMin > sunset - 20;
      if (!catchesSunset && (t >= rule.dueMin || beforeDrinks || (mealType === "lunch" && held === null && keepsForSunset(next, profile, rest)) || (lateAfter > 0 && waitNow * COST.wait < lateAfter * COST.late))) {
        placeAutoMeal(mealType);
      }
    }
  };

  if (autoMealTypes.has("breakfast")) placeAutoMeal("breakfast");

  for (const [i, stop] of flexible.entries()) {
    // Booked slots come first whenever doing this stop next would collide with them.
    // One that waits for the sunset lets everything booked before that go first.
    while (anchors.length > 0) {
      const profile = profileFor(stop);
      const held = profile ? sunsetStart(stop, profile, roundUp5(t + hopTo(stop.coordinates).minutes), flexible.slice(i + 1)) : null;
      if (parseTimeToMinutes(anchors[0].fixedStartTime!) >= (held !== null ? held + stop.visitDurationMinutes : projected(stop).end)) break;
      const next = anchors.shift()!;
      if (next.stopType !== "meal") insertDueMeals(next, flexible.slice(i));
      placeAnchor(next);
    }

    if (stop.stopType === "meal") {
      placeMeal(stop);
      continue;
    }

    const rest = flexible.slice(i + 1);
    insertDueMeals(stop, rest);
    placeVisit(stop, anchors[0], rest);
  }

  while (anchors.length > 0) {
    // Lunch before an evening booking, not after it.
    const next = anchors.shift()!;
    if (next.stopType !== "meal") insertDueMeals(next, []);
    else {
      // Lunch before a dinner that is fixed for the evening, too.
      const until = parseTimeToMinutes(next.fixedStartTime!);
      for (const m of ["lunch", "tiffin"] as const) {
        if (autoMealTypes.has(m) && m !== next.mealType && Math.max(t, MEAL_RULES[m].earliestMin) + MEAL_RULES[m].durationMin <= until) placeAutoMeal(m);
      }
    }
    placeAnchor(next);
  }

  // Meals still pending at the end of the day. A new plan only adds them where they make sense;
  // meals that already exist on the day are never dropped by a re-time.
  if (autoMealTypes.has("lunch") && (!generating || t <= MEAL_RULES.lunch.latestStartMin)) placeAutoMeal("lunch");
  if (autoMealTypes.has("tiffin")) placeAutoMeal("tiffin");
  if (autoMealTypes.has("dinner")) placeAutoMeal("dinner");

  if (couldSeeSunset && !sawSunset && sunset !== undefined && bounds.dayStartMin < sunset - 60 && bounds.dayEndMin > sunset) {
    cost += COST.missedSunset;
  }

  const visitedSomewhere = out.some((s) => s.coordinates);
  const returns: ItineraryStop[] = [];
  let endMin = t;
  if (ctx.endStay && visitedSomewhere) {
    const hop = hopTo(ctx.endStay.coordinates);
    endMin = roundUp5(t + hop.minutes);
    cost += hop.minutes * COST.travel;
    returns.push({
      id: existingReturn?.id ?? randomUUID(),
      placeId: "",
      placeName: `Return to ${ctx.endStay.name}`,
      sequence: 0,
      arrivalTime: minutesToTime(endMin),
      departureTime: minutesToTime(endMin),
      visitDurationMinutes: 0,
      travelDurationMinutes: hop.minutes,
      travelDistanceKm: hop.km > 0 ? hop.km : undefined,
      travelSource: hop.minutes > 0 ? hop.source : undefined,
      coordinates: { ...ctx.endStay.coordinates },
      category: "Transfer",
      stopType: "return",
      legId: ctx.legId,
      warnings: endMin > MIDNIGHT ? [`You'd get back at ${clock12(endMin)}, after midnight`] : undefined,
    });
  }
  cost += Math.max(0, endMin - MIDNIGHT) * COST.pastMidnight;

  const stops = [...leading, ...out, ...returns].map((stop, i) => ({ ...stop, sequence: i + 1 }));
  return { stops, dropped, endMin, cost };
}

/** Eating later than this starts to hurt. */
const EAT_BEFORE_START: Record<MealType, number> = { breakfast: 10 * 60, lunch: 13 * 60 + 30, tiffin: 18 * 60, dinner: 21 * 60 };

/** Night places wait for the night, unless the day ends before it. */
function nightStart(profile: PlaceProfile, bounds: LegDayBounds): number {
  return profile.earliest !== undefined && profile.earliest < bounds.dayEndMin ? profile.earliest : 0;
}

/** With "plan by best times" on, the day may start earlier than usual so the first stop is reached
 * while it's still at its best (a long drive to a temple). It never starts later. */
function startOfDay(
  flexible: ItineraryStop[],
  ctx: DayContext,
  hasBreakfast: boolean,
  profileFor: (stop: ItineraryStop) => PlaceProfile | undefined,
): number {
  const { bounds, env } = ctx;
  if (!env.trip.useFlexibleSchedule || ctx.startIsFixed) return bounds.dayStartMin;
  const first = flexible.find((s) => s.stopType !== "meal" && s.coordinates);
  const profile = first ? profileFor(first) : undefined;
  if (!first || !profile || profile.best.length === 0) return bounds.dayStartMin;
  const drive = ctx.startPoint ? env.travel(ctx.startPoint, first.coordinates!).minutes : 0;
  const [from, to] = profile.best[0];
  if (from >= 12 * 60) return bounds.dayStartMin;
  const wanted = to - drive - (hasBreakfast ? MEAL_RULES.breakfast.durationMin : 0);
  return Math.min(bounds.dayStartMin, Math.max(EARLIEST_START, Math.floor(wanted / 15) * 15));
}

const EARLIEST_START = 7 * 60;

/** Re-times a stored day in its current order. Non-strict by default: user edits never lose stops. */
/** Gives a day the meals it has room for and doesn't have yet, each at its own time. One that would
 * only come out late is left out. `only` names the meals to add; with one of them `at` fixes when. */
export function addMeals(day: ItineraryDay, env: EngineEnv, { only, at }: { only?: MealType[]; at?: string } = {}): { day: ItineraryDay; added: MealType[] } {
  const ctx = contextForDay(env, day);
  const has = new Set(day.stops.map((s) => s.mealType));
  let fresh = (only ?? AUTO_MEALS).filter((m) => !has.has(m) && (at || mealFitsDay(m, ctx.bounds))).map((m) => ({ ...makeMealStop(m, day.legId), fixedStartTime: only?.length === 1 ? at : undefined }));
  while (fresh.length > 0) {
    const lead = day.stops.filter((s) => s.stopType === "transfer");
    const next = retimeDay({ ...day, stops: [...lead, ...fresh, ...day.stops.filter((s) => s.stopType !== "transfer")] }, env).day;
    const late = new Set(next.stops.filter((s) => s.stopType === "meal" && !s.fixedStartTime && parseTimeToMinutes(s.arrivalTime) > MEAL_RULES[s.mealType ?? "lunch"].latestStartMin).map((s) => s.id));
    const kept = fresh.filter((m) => !late.has(m.id));
    if (kept.length === fresh.length) return { day: next, added: fresh.map((m) => m.mealType!) };
    fresh = kept;
  }
  return { day, added: [] };
}

export function retimeDay(
  day: ItineraryDay,
  env: EngineEnv,
  opts: { strict?: boolean; floatMeals?: boolean; /** "Running late": re-plan what's left starting now (minutes). */ fromMinutes?: number; /** With `fromMinutes`: the next stop. What comes before it is behind you, marked done or not. */ fromStopId?: string } = {},
): WalkResult & { day: ItineraryDay } {
  const current = refreshTransferStop(day, env.trip);
  if (current.dayType === "transfer" || current.dayType === "free") {
    return { day: current, stops: current.stops, dropped: [], endMin: 0, cost: 0 };
  }
  const ctx = contextForDay(env, current);

  // Stops already done or skipped keep their times; the rest re-plan from where the last one left
  // off (or from `fromMinutes` when the traveller says they're running late).
  // Frozen: anything marked, anything earlier in the day than the last marked stop (it's behind you),
  // and — when re-planning from now — meal slots whose window has already passed.
  const nextIndex = opts.fromStopId ? current.stops.findIndex((s) => s.id === opts.fromStopId) : -1;
  const lastMarkedIndex = nextIndex >= 0 ? nextIndex : current.stops.reduce((max, s, i) => (s.status ? i : max), -1);
  const frozen = current.stops.filter(
    (s, i) =>
      s.stopType !== "transfer" &&
      s.stopType !== "return" &&
      (Boolean(s.status) ||
        i < lastMarkedIndex ||
        (opts.fromMinutes !== undefined && isFloatingMeal(s) && MEAL_RULES[s.mealType ?? "lunch"].latestStartMin < opts.fromMinutes)),
  );
  if (frozen.length === 0 && opts.fromMinutes === undefined) {
    const result = walkDay(current.stops, ctx, { strict: opts.strict ?? false, autoMeals: false, floatMeals: opts.floatMeals });
    return { ...result, day: { ...current, stops: result.stops } };
  }

  // Resume from the end of the last finished stop (skipped ones free their time), at its location.
  const lastDone = [...frozen].reverse().find((s) =>
    nextIndex >= 0 ? s.status !== "skipped" && s.coordinates && current.stops.indexOf(s) < nextIndex : s.status === "done",
  );
  const start = opts.fromMinutes ?? (lastDone ? parseTimeToMinutes(lastDone.departureTime) : ctx.bounds.dayStartMin);
  const resumeCtx: DayContext = {
    ...ctx,
    startIsFixed: true,
    bounds: { ...ctx.bounds, dayStartMin: start },
    startPoint: lastDone?.coordinates ?? ctx.startPoint,
  };

  const remaining = current.stops.filter((s) => !frozen.includes(s) && s.stopType !== "transfer");
  const walked = walkDay(remaining, resumeCtx, { strict: opts.strict ?? false, autoMeals: false });
  const leading = current.stops.filter((s) => s.stopType === "transfer");
  // A stop skipped further on stays where it was among the rest.
  const later = nextIndex >= 0 ? frozen.filter((s) => current.stops.indexOf(s) > nextIndex) : [];
  const rest = [...walked.stops];
  for (const s of later) {
    const follows = current.stops.slice(current.stops.indexOf(s) + 1).map((x) => x.id);
    const at = rest.findIndex((x) => follows.includes(x.id));
    rest.splice(at < 0 ? rest.length : at, 0, s);
  }
  const stops = [...leading, ...frozen.filter((s) => !later.includes(s)), ...rest].map((s, i) => ({ ...s, sequence: i + 1 }));
  return { ...walked, stops, day: { ...current, stops } };
}
