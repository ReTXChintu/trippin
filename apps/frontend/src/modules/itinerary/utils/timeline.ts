import type { IconName } from "@/components/ui/icons";
import type { DayIssue, DayReview, FreeGap, IssueLevel, ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import type { KnownPlace, PlaceLook } from "@/modules/places/utils/place-look";
import { placeLook } from "@/modules/places/utils/place-look";
import { formatMoney } from "@/modules/trips/utils/money";
import { clock, minutesOf, plural, shortName, spell } from "@/utils/words";

/** A part of the day. The light changes, and so does the line down the timeline. */
export type DayPart = "morning" | "afternoon" | "golden" | "night";

export const DAY_PARTS: Record<DayPart, { label: string; icon: IconName; color: string }> = {
  morning: { label: "Morning", icon: "sun", color: "var(--sky-morning)" },
  afternoon: { label: "Afternoon", icon: "sun", color: "var(--sky-afternoon)" },
  golden: { label: "Golden hour", icon: "sunset", color: "var(--sky-golden)" },
  night: { label: "Night", icon: "moon", color: "var(--sky-night)" },
};
const PART_ORDER: DayPart[] = ["morning", "afternoon", "golden", "night"];

/** When the sun sets if nobody knows better: close to it all over India. */
const USUAL_SUNSET = 18 * 60 + 20;

const LEVELS: IssueLevel[] = ["bad", "warn", "note"];

// ---------------------------------------------------------------------------------------------
// Stops

export const isMeal = (s: ItineraryStop): boolean => s.stopType === "meal";
export const isTransfer = (s: ItineraryStop): boolean => s.stopType === "transfer";
export const isReturn = (s: ItineraryStop): boolean => s.stopType === "return";
/** A meal nobody has picked a place for. */
export const isMealSlot = (s: ItineraryStop): boolean => isMeal(s) && !s.placeId;
/** Can be dragged, moved, swapped or taken out. The way between cities and back can't. */
export const isEditable = (s: ItineraryStop): boolean => !isTransfer(s) && !isReturn(s);

/** "Breakfast", "Lunch"… for meal stops. */
export const mealLabel = (s: ItineraryStop): string =>
  s.mealType === "breakfast" ? "Breakfast" : s.mealType === "tiffin" ? "Snacks" : s.mealType === "dinner" ? "Dinner" : "Lunch";

export function stopTitle(s: ItineraryStop): string {
  if (isMealSlot(s)) return mealLabel(s);
  if (isReturn(s)) return s.placeName.replace(/^Return to\s+/i, "Back to ");
  return s.placeName;
}

export const lookOfStop = (s: ItineraryStop, place?: KnownPlace): PlaceLook => placeLook({ kind: place?.kind, category: s.category ?? place?.category, name: s.placeName });

/** The way for transfers, a bed for going back, else what the place is. */
export const stopIcon = (s: ItineraryStop, place?: KnownPlace): IconName => (isMeal(s) ? "eat" : isReturn(s) ? "bed" : isTransfer(s) ? "cab" : lookOfStop(s, place).icon);

/** A day spent getting from one city to the next, or one with nothing to do, takes no stops. */
export const takesStops = (d: ItineraryDay): boolean => d.dayType !== "transfer" && d.dayType !== "free";

// ---------------------------------------------------------------------------------------------
// The day, ready to draw

/** Getting from one stop to the next. */
export interface Hop {
  minutes: number;
  km?: number;
  /** When to set off, from the second stop on. */
  leaveAt?: number;
  /** Worked out from the distance, not from a real route. */
  estimated: boolean;
  walks: boolean;
}

/** One stop with everything drawn above it: a new part of the day, free time, and the way here. */
export interface StopBlock {
  stop: ItineraryStop;
  /** Minutes from midnight; past 1440 after midnight. */
  arrive: number;
  leave: number;
  part: DayPart;
  /** The first stop of its part: a heading goes above. */
  opensPart: boolean;
  /** Its number on the map. Travel between cities has none. */
  number?: number;
  hop?: Hop;
  gap?: FreeGap;
  issue?: DayIssue;
  travels: boolean;
}

export interface DayTimeline {
  blocks: StopBlock[];
  /** The way back to bed, when the day ends there. */
  back?: { stop: ItineraryStop; arrive: number; hop?: Hop };
  sunset: number;
  /** How long travelling takes in all, minutes. */
  travel: number;
  end: number;
  stops: number;
}

export function partOf(minutes: number, sunset: number, forSunset = false): DayPart {
  if (forSunset) return "golden";
  if (minutes < 720) return "morning";
  if (minutes < sunset - 100) return "afternoon";
  if (minutes < sunset + 20) return "golden";
  return "night";
}

/** The worst thing to say about one stop, if there is one. */
export function issueFor(review: DayReview | undefined, stopId: string): DayIssue | undefined {
  return review?.issues.filter((i) => i.stopId === stopId).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))[0];
}

/** Times only go forwards: one that seems to go far back is after midnight. */
const onwards = (minutes: number, from: number): number => (minutes + 720 < from ? minutes + 1440 : minutes);

/** Lays a day out. `order` draws the stops in another order while a drag is being saved, with times
 * that follow on from each other until the real ones arrive. */
export function timelineOf(day: ItineraryDay, { review, sunset, order }: { review?: DayReview; sunset?: string; order?: string[] } = {}): DayTimeline {
  const dusk = minutesOf(review?.sunset) ?? minutesOf(sunset) ?? USUAL_SUNSET;
  let stops = day.stops;
  if (order) {
    const place = new Map(order.map((id, i) => [id, i]));
    stops = [...stops].sort((a, b) => (place.get(a.id) ?? 999) - (place.get(b.id) ?? 999));
  }
  const gaps = new Map(review?.gaps.map((g) => [g.beforeStopId, g]));

  const blocks: StopBlock[] = [];
  let back: DayTimeline["back"];
  let now = 0;
  let number = 0;
  let part: DayPart | undefined;

  stops.forEach((s, i) => {
    let arrive = onwards(minutesOf(s.arrivalTime) ?? now, now);
    let leave = onwards(minutesOf(s.departureTime) ?? arrive, arrive);
    if (order) {
      const stay = (minutesOf(s.departureTime) ?? 0) - (minutesOf(s.arrivalTime) ?? 0);
      arrive = i === 0 ? (minutesOf(day.stops[0]?.arrivalTime) ?? 540) : now + s.travelDurationMinutes;
      leave = arrive + (stay < 0 ? stay + 1440 : stay);
    }
    const hop: Hop | undefined =
      s.travelDurationMinutes > 0
        ? {
            minutes: s.travelDurationMinutes,
            km: s.travelDistanceKm,
            estimated: s.travelSource === "estimate",
            leaveAt: i === 0 ? undefined : arrive - s.travelDurationMinutes,
            walks: s.travelDistanceKm !== undefined && s.travelDistanceKm < 0.9,
          }
        : undefined;
    if (isReturn(s) && i === stops.length - 1) {
      back = { stop: s, arrive, hop };
      return;
    }
    const travels = isTransfer(s);
    let light = partOf(arrive, dusk, s.forSunset);
    if (part && PART_ORDER.indexOf(light) < PART_ORDER.indexOf(part)) light = part; // the light never goes back
    blocks.push({
      stop: s,
      arrive,
      leave: Math.max(arrive, leave),
      part: light,
      opensPart: light !== part,
      number: travels || isReturn(s) ? undefined : ++number,
      hop,
      gap: order ? undefined : gaps.get(s.id),
      issue: issueFor(review, s.id),
      travels,
    });
    part = light;
    now = leave;
  });

  return {
    blocks,
    back,
    sunset: dusk,
    travel: blocks.reduce((sum, b) => sum + (b.hop?.minutes ?? 0) + (b.travels ? b.leave - b.arrive : 0), back?.hop?.minutes ?? 0),
    end: back?.arrive ?? blocks[blocks.length - 1]?.leave ?? 0,
    stops: blocks.filter((b) => !b.travels).length,
  };
}

/** "9 stops, 2 h 59 min travel, home 11:30 pm". */
export function dayTotals(t: DayTimeline, home = true): string {
  if (t.blocks.length === 0) return "Free all day";
  return [plural(t.stops, "stop"), t.travel > 0 && `${spell(t.travel)} travel`, home && `${t.back ? "home" : "done"} ${clock(t.end)}`].filter(Boolean).join(", ");
}

/** What to say in small letters under a stop: a problem first, then what makes it special. */
export function hintFor(b: StopBlock, sunset: number): { text: string; color: string } | null {
  const s = b.stop;
  if (s.status === "done") return { text: "You’ve been here", color: "good" };
  if (s.status === "skipped") return { text: "Skipped", color: "tx2" };
  if (b.issue) return { text: b.issue.text, color: b.issue.level === "bad" ? "crit" : b.issue.level === "warn" ? "warn" : "tx2" };
  if (s.fixedStartTime) return { text: `Booked for ${clock(minutesOf(s.fixedStartTime) ?? 0)}`, color: "good" };
  if (s.forSunset) return { text: `Best seat for the ${clock(sunset, true)} sunset`, color: "sunInk" };
  return null;
}

/** "Fort, 1 h 15 min" for a visit, "Lunch, 45 min" for a meal. */
export function stopLine(b: StopBlock, place: KnownPlace | undefined, currency: string): string {
  const s = b.stop;
  if (isMealSlot(s)) return "Not picked yet. Tap for places close by";
  const kind = isMeal(s) ? mealLabel(s) : isTransfer(s) ? null : lookOfStop(s, place).label;
  return [kind, spell(b.leave - b.arrive), s.cost ? formatMoney(s.cost, currency) : null].filter(Boolean).join(", ");
}

/** "leave for the airport". */
export const stationOf = (type: string): string => (type === "flight" ? "the airport" : type === "train" ? "the station" : type === "ferry" ? "the jetty" : "your ride");
export const rideIcon = (type: string): IconName => (type === "flight" ? "plane" : type === "ferry" ? "boat" : "cab");

// ---------------------------------------------------------------------------------------------
// What a day is about

type Places = Map<string, KnownPlace>;

/** The best-known stops of a day, in the order you see them. */
function knownFor(day: ItineraryDay, places: Places, count: number): string[] {
  const visits = day.stops.filter((s) => isEditable(s) && !isMeal(s) && s.status !== "skipped");
  const fame = (s: ItineraryStop) => places.get(s.placeId)?.userRatingCount ?? 0;
  const top = new Set([...visits].sort((a, b) => fame(b) - fame(a)).slice(0, count));
  return [...new Set(visits.filter((s) => top.has(s)).map((s) => shortName(s.placeName)))];
}

export interface DayNaming {
  places: Places;
  /** The day trip this day is, when it is one. */
  outTo?: string;
  city: string;
  /** How many days are spent in the same city. */
  cityDays: number;
}

/** What a day is about: the day trip, the move, or its two best-known stops. */
export function dayTitle(day: ItineraryDay, { places, outTo, city }: DayNaming): string {
  if (outTo) return `Day trip to ${outTo}`;
  if (day.dayType === "transfer" && day.transferLabel) return day.transferLabel;
  const two = knownFor(day, places, 2);
  if (two.length === 0) return day.transferLabel ?? (day.stops.length === 0 ? "A free day" : `An easy day in ${day.legName ?? city}`);
  return two.join(" and ");
}

/** A day in a word or two, for the map's labels: the day trip, the city when it's the only day
 * there, or the best-known stop. "North Goa" four times over says nothing. */
export function dayWhere(day: ItineraryDay, { places, outTo, city, cityDays }: DayNaming): string {
  if (outTo) return outTo;
  const name = day.legName ?? city;
  return cityDays < 2 ? name : (knownFor(day, places, 1)[0] ?? name);
}
