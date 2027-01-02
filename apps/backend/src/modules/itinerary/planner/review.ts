import { journeyHome, journeyThere } from "@/modules/itinerary/utils/leg-day-bounds.utils";
import type { ItineraryDay, ItineraryStop, OptionalItineraryPlace } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import { placeToStop } from "@/modules/itinerary/planner/allocate";
import { changeDay, changesFor, type DayChange } from "@/modules/itinerary/planner/change-day";
import { bestSlot, canTakeStops, fitsForStop } from "@/modules/itinerary/planner/fits";
import { isMovable } from "@/modules/itinerary/planner/order";
import { dayTotals, onOneClock, paceScore, verdictFor, type DayTotals, type Verdict } from "@/modules/itinerary/planner/pace";
import { noRoad, placeProfile } from "@/modules/itinerary/planner/place-profile";
import { contextForDay, isDroppable, openWindows, type EngineEnv } from "@/modules/itinerary/planner/schedule";
import { getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import { getEffectiveLegs } from "@/modules/trips/utils/trip-leg.utils";
import { TRANSPORT_BOOKING_TYPES } from "@/modules/trips/types/trip-extras.types";
import { clock12, weekdayName } from "@/modules/places/utils/opening-hours.utils";
import { minutesToTime, parseTimeToMinutes } from "@/utils/geo";

export type IssueLevel = "bad" | "warn" | "note";

export interface DayIssue {
  stopId?: string;
  level: IssueLevel;
  text: string;
  /** access: no car goes there. */
  about?: "access";
}

export interface FreeGap {
  /** The stop after the free time, or "home" for what's left before the ride home. */
  beforeStopId: string;
  minutes: number;
  /** Something from the ideas that fits in it. */
  idea?: { placeId: string; name: string; extraMinutes: number };
}

export interface DayReview extends DayTotals {
  dayNumber: number;
  /** HH:mm */
  sunrise?: string;
  sunset?: string;
  /** The ride that brings you there on the first day; the day starts at `ready`. */
  arrival?: { title: string; type: string; at: string; ready: string };
  /** The ticket home on the last day; everything ends by `leaveBy`. */
  home?: { title: string; type: string; at: string; leaveBy: string };
  verdict: Verdict;
  issues: DayIssue[];
  gaps: FreeGap[];
  /** The ready-made changes worth offering. */
  changes: DayChange[];
}

/** One-tap fix: `action` and its values are sent back to the itinerary endpoint as they are. */
export type PlanFix = { label: string } & (
  | { action: "changeDay"; dayNumber: number; change: DayChange }
  | { action: "removeStop"; dayNumber: number; stopId: string }
  | { action: "moveStop"; stopId: string; fromDayNumber: number; toDayNumber: number }
  | { action: "movePlaceToDay"; placeId: string; toDayNumber: number }
  | { action: "generate" }
  | { action: "open"; screen: "stays" | "bookings" }
);

export interface PlanCheck {
  /** Stays the same while the problem does, so a dismissed one stays dismissed. */
  id: string;
  level: IssueLevel;
  dayNumber?: number;
  stopId?: string;
  title: string;
  detail: string;
  fix?: PlanFix;
}

export interface PlanReview {
  days: DayReview[];
  checks: PlanCheck[];
}

const LONG_DRIVE = 90;
const NOTABLE_GAP = 40;
/** Leaving somewhere by boat or on foot later than this before sunset is cutting it fine. */
const BACK_BEFORE_DARK = 45;

const spell = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
};

const isVisit = (s: ItineraryStop) => s.stopType !== "transfer" && s.stopType !== "return";
const isSight = (s: ItineraryStop) => isVisit(s) && s.stopType !== "meal";

/** What's wrong with a stored day, worked out from its times — so plans made long ago are checked
 * just like new ones. */
function issuesFor(day: ItineraryDay, env: EngineEnv, sunset: number | undefined): DayIssue[] {
  const issues: DayIssue[] = [];
  const timed = onOneClock(day.stops);
  const home = journeyHome(env.trip, day.date);
  const there = journeyThere(env.trip, day.date);
  let previousEnd = 0;

  for (const { stop, start, end } of timed) {
    const at = clock12(start);
    const place = stop.placeId ? env.placesById.get(stop.placeId) : undefined;
    const add = (level: IssueLevel, text: string) => issues.push({ stopId: stop.id, level, text });

    if (isVisit(stop) && !stop.status && home && end > home.free) {
      add("bad", `Leave by ${clock12(home.free)} for ${home.title}, at ${clock12(home.at)}.`);
    } else if (isVisit(stop) && !stop.status && there && start < there.free - 5) {
      add("bad", `${there.title} gets in at ${clock12(there.at)}, so you can't be here at ${at}.`);
    } else if (isVisit(stop) && start >= 24 * 60) {
      add("bad", `Runs past midnight, to ${at} the next morning.`);
    } else if (stop.stopType === "return" && end > 24 * 60) {
      add("warn", `You'd get back at ${clock12(end)}, after midnight.`);
    }

    if (isVisit(stop) && place && !stop.status) {
      const windows = openWindows(place, day.date);
      if (windows && windows.length === 0) {
        add("bad", `Closed on ${weekdayName(day.date)}s.`);
      } else if (windows && !windows.some((w) => start >= w.start - 5 && end <= w.end + 5)) {
        const now = windows.find((w) => start >= w.start - 5 && start < w.end);
        const next = windows.find((w) => w.start > start);
        if (now && now.end - start >= 20) add("warn", `Shuts at ${clock12(now.end)}, so you get ${spell(Math.round(now.end - start))} instead of ${spell(stop.visitDurationMinutes)}.`);
        else if (now) add("bad", `Shuts at ${clock12(now.end)}. You'd get there at ${at}.`);
        else if (next) add("bad", `Opens at ${clock12(next.start)}. You'd get there at ${at}.`);
        else add("bad", `Shut by ${clock12(windows[windows.length - 1].end)}. You'd get there at ${at}.`);
      }
    }

    if (isSight(stop) && place && noRoad(place) && !stop.status) {
      const way = place.access?.by === "boat" ? "by boat" : "on foot";
      const how = `${place.access?.how ? ` ${place.access.how}.` : ""}${place.access?.minutes ? ` About ${spell(place.access.minutes)} ${way} each way is counted in.` : ""}`;
      const dark = sunset !== undefined && end > sunset - BACK_BEFORE_DARK;
      issues.push({
        stopId: stop.id,
        about: "access",
        level: dark ? "warn" : "note",
        text: dark ? `No road goes here, and you'd only leave at ${clock12(end)} with sunset at ${clock12(sunset)}.${how}` : `No road goes here.${how}`,
      });
    }

    if (stop.fixedStartTime && !stop.status) {
      const fixed = parseTimeToMinutes(stop.fixedStartTime);
      const earliest = previousEnd + stop.travelDurationMinutes;
      if (earliest > fixed + 5) add("bad", `Booked for ${clock12(fixed)}, but you'd get there at ${clock12(earliest)}.`);
    }

    if (stop.stopType === "meal" && start < 24 * 60 && !stop.status) {
      if (stop.mealType === "breakfast" && start > 11 * 60) add(start > 13 * 60 ? "bad" : "warn", `Too late for breakfast, at ${at}.`);
      if (stop.mealType === "lunch" && start > 15 * 60) add(start > 17 * 60 ? "bad" : "warn", `A late lunch, at ${at}.`);
      if (stop.mealType === "dinner" && start > 21 * 60 + 45) add("warn", `A late dinner, at ${at}.`);
    }

    if (stop.forSunset && sunset !== undefined && start > sunset - 5) add("bad", `You'd miss the sunset at ${clock12(sunset)}.`);
    previousEnd = end;
  }
  return issues;
}

function gapsFor(day: ItineraryDay, env: EngineEnv, ideas: Place[]): FreeGap[] {
  const gaps: FreeGap[] = [];
  const taken = new Set<string>();
  const timed = onOneClock(day.stops.filter((s) => s.stopType !== "transfer"));
  const home = journeyHome(env.trip, day.date);
  for (let i = 1; i <= timed.length; i++) {
    const before = timed[i - 1];
    const after = timed[i] ?? (home && { stop: null, start: home.free });
    if (!after || after.stop?.stopType === "return") continue;
    const drive = after.stop?.travelDurationMinutes ?? 0;
    const free = after.start - before.end - drive;
    if (free < NOTABLE_GAP) continue;
    const gap: FreeGap = { beforeStopId: after.stop?.id ?? "home", minutes: free };
    // A meal with no restaurant yet happens wherever you were.
    const from = timed.slice(0, i).reverse().find((t) => t.stop.coordinates)?.stop.coordinates ?? contextForDay(env, day).startPoint;
    const to = after.stop?.coordinates;

    let best: { place: Place; extra: number } | null = null;
    for (const place of ideas) {
      if (!from || !place.coordinates || !place.googlePlaceId || taken.has(place.googlePlaceId)) continue;
      const there = env.travel(from, place.coordinates).minutes;
      const extra = there + (to ? env.travel(place.coordinates, to).minutes : there) - drive;
      const visit = placeToStop(place, env.trip, day.legId).visitDurationMinutes;
      if (extra > 30 || extra + visit > free + 10) continue;
      const start = before.end + there;
      const windows = openWindows(place, day.date);
      if (windows && !windows.some((w) => start >= w.start && start + visit <= w.end)) continue;
      if (start < (placeProfile(place).earliest ?? 0)) continue;
      const score = extra - ((place.rating ?? 4) - 4) * 20;
      if (!best || score < best.extra - ((best.place.rating ?? 4) - 4) * 20) best = { place, extra };
    }
    if (best) {
      taken.add(best.place.googlePlaceId!);
      gap.idea = { placeId: best.place.googlePlaceId!, name: best.place.name, extraMinutes: Math.max(0, best.extra) };
    }
    gaps.push(gap);
  }
  return gaps;
}

export function reviewDay(day: ItineraryDay, env: EngineEnv, ideas: Place[] = []): DayReview {
  const sun = contextForDay(env, day).sun;
  const totals = dayTotals(day);
  const issues = canTakeStops(day) ? issuesFor(day, env, sun?.sunset) : [];
  const there = journeyThere(env.trip, day.date);
  const home = journeyHome(env.trip, day.date);
  return {
    ...totals,
    dayNumber: day.dayNumber,
    sunrise: sun ? minutesToTime(sun.sunrise) : undefined,
    sunset: sun ? minutesToTime(sun.sunset) : undefined,
    arrival: there && { title: there.title, type: there.type, at: minutesToTime(there.at), ready: minutesToTime(there.free) },
    home: home && { title: home.title, type: home.type, at: minutesToTime(home.at), leaveBy: minutesToTime(Math.max(0, home.free)) },
    verdict: verdictFor(paceScore(totals), issues.some((i) => i.level === "bad")),
    issues,
    gaps: canTakeStops(day) ? gapsFor(day, env, ideas) : [],
    changes: changesFor(day, env),
  };
}

const dayName = (day: ItineraryDay) => weekdayName(day.date);
const isBroken = (r: DayReview) => r.verdict === "Needs a fix";
const problems = (r: DayReview) => r.issues.filter((i) => i.level !== "note").length;

/** The fix for one stop's problem, only if it really fixes it. */
function fixForStop(day: ItineraryDay, stop: ItineraryStop, was: DayReview, days: ItineraryDay[], env: EngineEnv): { fix: PlanFix; says: string } | null {
  const solved = (next: ItineraryDay) => {
    const now = reviewDay(next, env);
    return problems(now) < problems(was) && !now.issues.some((i) => i.stopId === stop.id && i.level === "bad") ? now : null;
  };

  const ordered = changeDay(day, "order", env);
  if (!ordered.reason && solved(ordered.day)) {
    const then = ordered.day.stops.find((s) => s.id === stop.id);
    return {
      fix: { label: "Fix the order", action: "changeDay", dayNumber: day.dayNumber, change: "order" },
      says: then ? `In a better order it's at ${clock12(parseTimeToMinutes(then.arrivalTime))}.` : "A better order fixes it.",
    };
  }

  if (isMovable(stop) && !stop.locked) {
    const sameCity = days.filter((d) => d.dayNumber !== day.dayNumber && d.legId === day.legId && canTakeStops(d) && !d.stops.some((s) => s.status));
    const other = fitsForStop(stop, sameCity, env).find((f) => f.verdict === "yes" && f.pace !== "Too much" && f.pace !== "Needs a fix");
    if (other) {
      const name = weekdayName(other.date);
      return {
        fix: { label: `Move to ${name}`, action: "moveStop", stopId: stop.id, fromDayNumber: day.dayNumber, toDayNumber: other.dayNumber },
        says: `It fits on ${name}: ${other.why.charAt(0).toLowerCase()}${other.why.slice(1)}.`,
      };
    }
    if (isDroppable(stop) || stop.userAdded) {
      return { fix: { label: "Take it out", action: "removeStop", dayNumber: day.dayNumber, stopId: stop.id }, says: "It doesn't fit on another day." };
    }
  }
  return null;
}

/** Things worth fixing in the whole trip, each with a fix that was tried, not guessed. */
function checksFor(days: ItineraryDay[], reviews: DayReview[], optional: OptionalItineraryPlace[], env: EngineEnv, today: string): PlanCheck[] {
  const checks: PlanCheck[] = [];
  const { trip } = env;

  // Plans from before January 2027 have an empty "Snacks" slot on every day, 90 minutes for every
  // sight and meals with no place. Editing keeps all that; planning again doesn't.
  const old = days.filter((d) => d.date >= today && d.stops.some((s) => s.mealType === "tiffin" && !s.placeId && !s.userAdded));
  if (old.length > 1 && !days.some((d) => d.stops.some((s) => s.status))) {
    checks.push({
      id: "old-plan",
      level: "warn",
      title: "This plan can be a lot better",
      detail: "It was made before the planner knew about sunsets, mealtimes and how long places take. What you pinned, booked or added stays.",
      fix: { label: "Plan it again", action: "generate" },
    });
  }

  days.forEach((day, i) => {
    const review = reviews[i];
    if (day.date < today || !canTakeStops(day)) return;
    const name = dayName(day);
    const started = day.stops.some((s) => s.status);

    const midnight = review.issues.filter((issue) => issue.text.startsWith("Runs past midnight"));
    if (midnight.length > 0) {
      // The whole day is out of shape: one fix for all of it, not a list of thirty.
      const ordered = started ? null : changeDay(day, "order", env);
      const better = ordered && !ordered.reason ? reviewDay(ordered.day, env) : null;
      checks.push({
        id: `midnight-${day.date}`,
        level: "bad",
        dayNumber: day.dayNumber,
        title: `${name} runs past midnight`,
        detail: better && !isBroken(better) ? `Planned again, it ends at ${clock12(better.endMin)}.` : "There's more on this day than fits.",
        fix:
          better && problems(better) < problems(review)
            ? { label: "Plan it again", action: "changeDay", dayNumber: day.dayNumber, change: "order" }
            : { label: "Lighten it", action: "changeDay", dayNumber: day.dayNumber, change: "easy" },
      });
      return;
    }

    for (const stop of day.stops) {
      const issue = review.issues.find((x) => x.stopId === stop.id && x.level !== "note");
      if (!issue || (stop.stopType === "return" && review.verdict === "Too much")) continue;
      const solution = started ? null : fixForStop(day, stop, review, days, env);
      checks.push({
        id: `stop-${day.date}-${stop.id}`,
        level: issue.level,
        dayNumber: day.dayNumber,
        stopId: stop.id,
        title: stop.stopType === "return" ? `${name} ends late` : `${stop.placeName}, ${name}`,
        detail: [issue.text, solution?.says].filter(Boolean).join(" "),
        fix: solution?.fix,
      });
    }

    if (review.verdict === "Too much" && !started) {
      const lighter = changeDay(day, "easy", env);
      const gone = lighter.removed[0];
      if (gone) {
        checks.push({
          id: `much-${day.date}`,
          level: "warn",
          dayNumber: day.dayNumber,
          title: `${name} has ${review.visits} stops and ends at ${clock12(review.endMin)}`,
          detail: `Take out ${gone.placeName} and you're done by ${clock12(dayTotals(lighter.day).endMin)}.`,
          fix: { label: "Lighten it", action: "removeStop", dayNumber: day.dayNumber, stopId: gone.id },
        });
      }
    }

    const far = day.stops.find((s) => isSight(s) && s.travelDurationMinutes >= LONG_DRIVE && !s.status);
    if (far) {
      const leave = parseTimeToMinutes(far.arrivalTime) - far.travelDurationMinutes;
      checks.push({
        id: `drive-${day.date}`,
        level: "note",
        dayNumber: day.dayNumber,
        stopId: far.id,
        title: `${spell(far.travelDurationMinutes)} on the road, ${name}`,
        detail: `To ${far.placeName}. Leave by ${clock12(leave)}${trip.transportationMode === "Cab" ? ", and book the car the day before" : ""}.`,
      });
    }

    for (const issue of review.issues) {
      const stop = issue.about === "access" && issue.level === "note" ? day.stops.find((s) => s.id === issue.stopId) : undefined;
      if (!stop || checks.some((c) => c.stopId === stop.id && c.level !== "note")) continue;
      checks.push({
        id: `access-${day.date}-${stop.id}`,
        level: "note",
        dayNumber: day.dayNumber,
        stopId: stop.id,
        title: `No road to ${stop.placeName}, ${name}`,
        detail: `${issue.text.replace("No road goes here.", "").trim()}`.trim(),
      });
    }

    const context = contextForDay(env, day);
    if (!day.stops.some(isSight) && !context.bounds.skipSightseeing) {
      const idea = optional
        .filter((p) => !p.legId || p.legId === day.legId)
        .map((p) => env.placesById.get(p.placeId))
        .find((p) => p?.coordinates && p.googlePlaceId && bestSlot(day, placeToStop(p, trip, day.legId), env).verdict === "yes");
      checks.push({
        id: `empty-${day.date}`,
        level: "note",
        dayNumber: day.dayNumber,
        title: `Nothing planned for ${name}`,
        detail: idea ? `${idea.name} fits here.` : "Keep it free, or pick something from Places.",
        fix: idea ? { label: "Add it", action: "movePlaceToDay", placeId: idea.googlePlaceId!, toDayNumber: day.dayNumber } : undefined,
      });
    }
  });

  if (trip.endDate.slice(0, 10) >= today) {
    const nights = getEffectiveLegs(trip).flatMap(getUncoveredNights).filter((d) => d >= today);
    if (nights.length > 0) {
      const names = nights.slice(0, 3).map(weekdayName).join(", ");
      checks.push({
        id: `nights-${nights.join()}`,
        level: "warn",
        title: nights.length === 1 ? `No bed for ${names} night` : `No bed for ${nights.length} nights`,
        detail: nights.length === 1 ? "Add the stay and the day starts and ends there." : `${names}${nights.length > 3 ? " and more" : ""}. Add the stay and the days start and end there.`,
        fix: { label: "Add a stay", action: "open", screen: "stays" },
      });
    }

    const last = getEffectiveLegs(trip).at(-1);
    const end = trip.endDate.slice(0, 10);
    const goingHome = trip.bookings.some((b) => TRANSPORT_BOOKING_TYPES.includes(b.type) && !b.transferId && b.startDate === end);
    if (last && !last.departureTime && !goingHome) {
      checks.push({
        id: "ticket-home",
        level: "note",
        title: "No ticket home yet",
        detail: `Add it, or the time you leave, and ${weekdayName(end)} plans itself around it.`,
        fix: { label: "Add ticket", action: "open", screen: "bookings" },
      });
    }
  }

  const rank: Record<IssueLevel, number> = { bad: 0, warn: 1, note: 2 };
  return checks.sort((a, b) => rank[a.level] - rank[b.level] || (a.dayNumber ?? 99) - (b.dayNumber ?? 99));
}

/** The whole trip, checked: every day's verdict and numbers, and what to fix. `today` is a date in
 * the destination (YYYY-MM-DD); days before it are over and left alone. */
export function reviewPlan(
  days: ItineraryDay[],
  optional: OptionalItineraryPlace[],
  env: EngineEnv,
  opts: { ideas?: Place[]; today: string },
): PlanReview {
  const onPlan = new Set(days.flatMap((d) => d.stops.map((s) => s.placeId)).filter(Boolean));
  const ideas = (opts.ideas ?? []).filter((p) => p.googlePlaceId && !onPlan.has(p.googlePlaceId));
  const reviews = days.map((day) => reviewDay(day, env, ideas));
  return { days: reviews, checks: checksFor(days, reviews, optional, env, opts.today) };
}
