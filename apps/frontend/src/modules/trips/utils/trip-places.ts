import type { ItineraryDay, ItineraryStop, Itinerary } from "@/modules/itinerary/types";
import { takesStops } from "@/modules/itinerary/utils/timeline";
import { lookOfPlace, type KnownPlace } from "@/modules/places/utils/place-look";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { clockOf, listWords, weekday } from "@/utils/words";
import { formatMoney } from "./money";
import { BASE_AREA, areaOfPlace, type LegArea } from "./place-areas";

/** What Places, swiping and Food all need to know about a trip's places. The phone sorts and words
 * them the same way (features/trip/tabs/trip_ideas.dart). */

export type OnPlan = Map<string, { stop: ItineraryStop; day: ItineraryDay }>;

/** One part of the trip: a town, or a day out from it. */
export interface PlaceArea {
  legId: string;
  /** The day trip's id, or "base" for the town itself. */
  areaId: string;
  title: string;
  /** The days spent there, in order. */
  days: ItineraryDay[];
  places: KnownPlace[];
}

const POOLS = ["selectedPlaceIds", "discoveryPoolIds", "marketPoolIds", "foodPoolIds"] as const;

/** A city and its day trips, with the centres that are known. */
export function legAreas(leg: TripLeg): LegArea[] {
  return [
    { id: BASE_AREA, name: leg.name || leg.baseCity, isBase: true, center: leg.stays?.[0]?.coordinates ?? leg.hotelCoordinates },
    ...(leg.dayTrips ?? []).filter((d) => d.name).map((d) => ({ id: d.id, name: d.name, isBase: false, center: d.coordinates })),
  ];
}

/** The trip's places by town and day trip, in the order you visit them. */
export function areasOf({ legs, days, places, onPlan, itinerary }: { legs: TripLeg[]; days: ItineraryDay[]; places: Iterable<KnownPlace>; onPlan: OnPlan; itinerary: Itinerary | null }): PlaceArea[] {
  const home = new Map<string, TripLeg>();
  for (const leg of legs) for (const pool of POOLS) for (const id of leg[pool] ?? []) if (!home.has(id)) home.set(id, leg);
  const waiting = new Map(itinerary?.optionalPlaces.map((w) => [w.placeId, w.legId]));
  const first = legs[0];
  const at = new Map<string, KnownPlace[]>();
  for (const p of places) {
    const id = p.googlePlaceId;
    if (!id || !p.name) continue;
    const day = onPlan.get(id)?.day;
    const leg = home.get(id) ?? legs.find((l) => l.id === (day?.legId ?? waiting.get(id))) ?? first;
    if (!leg) continue;
    let area = areaOfPlace(p, leg, legAreas(leg));
    // Something on a day trip's day belongs with that day trip.
    if (area === BASE_AREA && day) area = leg.dayTrips?.find((d) => d.date === day.date)?.id ?? BASE_AREA;
    const key = `${leg.id}/${area}`;
    at.set(key, [...(at.get(key) ?? []), p]);
  }
  return legs.flatMap((leg) => {
    const outDates = new Set(leg.dayTrips?.map((d) => d.date).filter(Boolean));
    return legAreas(leg).map((a) => {
      const date = leg.dayTrips?.find((d) => d.id === a.id)?.date;
      return {
        legId: leg.id,
        areaId: a.id,
        title: a.name,
        days: a.isBase ? days.filter((d) => (d.legId ?? first?.id) === leg.id && takesStops(d) && !outDates.has(d.date)) : days.filter((d) => date && d.date === date),
        places: at.get(`${leg.id}/${a.id}`) ?? [],
      };
    });
  });
}

/** "Day 2, Sun", "Days 1 to 3", "Days 1, 4 and 5"; nothing when there's no plan there. */
export function daysWords(days: ItineraryDay[]): string | undefined {
  if (days.length === 0) return undefined;
  if (days.length === 1) return `Day ${days[0].dayNumber}, ${weekday(days[0].date).slice(0, 3)}`;
  const n = days.map((d) => d.dayNumber);
  if (n[n.length - 1] - n[0] === n.length - 1) return n.length === 2 ? `Days ${n[0]} and ${n[1]}` : `Days ${n[0]} to ${n[n.length - 1]}`;
  return n.length <= 3 ? `Days ${listWords(n.map(String))}` : undefined;
}

/** "Sun 10:45 am". */
export const whenWords = (at: { stop: ItineraryStop; day: ItineraryDay }): string => [weekday(at.day.date).slice(0, 3), clockOf(at.stop.arrivalTime)].filter(Boolean).join(" ");

/** "Beach, about ₹200", "Fort, free", "Temple, rated 4.6". */
export function placeLine(trip: Trip, p: KnownPlace, stop?: ItineraryStop): string {
  const fee = p.entryFee ?? stop?.visitIntel?.entryFee;
  const more =
    stop?.cost && stop.cost > 0
      ? `about ${formatMoney(stop.cost, trip.currency)}`
      : fee && /free/i.test(fee) && fee.length < 24
        ? "free"
        : fee && fee.length <= 12
          ? fee
          : p.rating !== undefined
            ? `rated ${p.rating.toFixed(1)}`
            : undefined;
  return [lookOfPlace(p).label, more].filter(Boolean).join(", ");
}

/** "Hidden gem" or "Worth it", when the plan's notes say so. */
export const gemWord = (stop?: ItineraryStop): string | undefined => ({ "hidden-gem": "Hidden gem", "worth-it": "Worth it", overhyped: undefined })[stop?.visitIntel?.hypeLevel ?? "overhyped"];

/** How sure people are of a place: its rating, weighed by how many said so. */
export const fameOf = (p: KnownPlace): number => (p.rating ?? 0) * Math.log((p.userRatingCount ?? 0) + 2);

export const isFood = (p: KnownPlace): boolean => lookOfPlace(p).group === "food";

/** On the plan first, in the order you'll see them; then what people want, then the best known. */
export function sortPlaces(places: KnownPlace[], onPlan: OnPlan, votes: Record<string, string[]>, picked: Set<string>): KnownPlace[] {
  const planned = places.filter((p) => onPlan.has(p.googlePlaceId!));
  planned.sort((a, b) => {
    const x = onPlan.get(a.googlePlaceId!)!;
    const y = onPlan.get(b.googlePlaceId!)!;
    return x.day.dayNumber - y.day.dayNumber || x.stop.arrivalTime.localeCompare(y.stop.arrivalTime);
  });
  const score = (p: KnownPlace) => (votes[p.googlePlaceId!]?.length ?? 0) * 100 + (picked.has(p.googlePlaceId!) ? 50 : 0) + (isFood(p) ? 0 : 40) + fameOf(p);
  const rest = places.filter((p) => !onPlan.has(p.googlePlaceId!)).sort((a, b) => score(b) - score(a));
  return [...planned, ...rest];
}

/** What's left for someone to say yes or no to, most wanted first. */
export function swipeDeck(places: Iterable<KnownPlace>, onPlan: OnPlan, votes: Record<string, string[]>, me: string): KnownPlace[] {
  const of = (p: KnownPlace) => votes[p.googlePlaceId!] ?? [];
  return [...places]
    .filter((p) => p.googlePlaceId && p.name && !isFood(p) && !onPlan.has(p.googlePlaceId) && !of(p).includes(me))
    .sort((a, b) => of(b).length - of(a).length || fameOf(b) - fameOf(a))
    .slice(0, 20);
}
