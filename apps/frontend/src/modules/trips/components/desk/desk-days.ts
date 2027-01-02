import type { DayFit, ItineraryDay } from "@/modules/itinerary/types";
import { takesStops } from "@/modules/itinerary/utils/timeline";
import { isFood } from "@/modules/trips/utils/trip-places";
import { buildTripDayPlans } from "@/modules/trips/utils/trip-leg.utils";
import type { KnownPlace } from "@/modules/places/utils/place-look";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { clockOf, dayWords, daysBetween, spell } from "@/utils/words";

/** The trip's days before anything is planned, numbered the way the server will number them. */
export function emptyDaysOf(trip: Trip): ItineraryDay[] {
  return buildTripDayPlans(trip).map(({ date, plan }, i) => {
    const leg = plan.type === "sightseeing" ? plan.leg : undefined;
    return {
      dayNumber: i + 1,
      date,
      dayType: plan.type,
      legId: leg?.id,
      legName: leg && (leg.name || leg.baseCity),
      transferLabel: plan.type === "transfer" ? plan.transfer.label : plan.type === "sightseeing" ? plan.transferOnDay?.label : undefined,
      stops: [],
    } as ItineraryDay;
  });
}

/** "Day 2, Sun 24". */
export const dayMark = (day: ItineraryDay): string => `Day ${day.dayNumber}, ${dayWords(day.date)}`;

export interface DayVerdictWords {
  words: string;
  tone: "good" | "warn" | "bad" | "plain";
}

/** What a day says while a place is held: when it fits, or why it's a stretch. You can drop it anyway,
 * except on a day that is all travel. */
export function fitOn(day: ItineraryDay, fits: DayFit[] | null, legId: string | undefined, from: number | undefined): DayVerdictWords {
  if (!takesStops(day)) return { words: day.dayType === "free" ? "Not a day for stops" : "A travel day", tone: "plain" };
  if (day.dayNumber === from) return { words: "It’s on this day now", tone: "plain" };
  const fit = fits?.find((f) => f.dayNumber === day.dayNumber);
  if (fit) {
    if (fit.verdict === "no") return { words: fit.why, tone: "bad" };
    const at = fit.arrivalTime ? clockOf(fit.arrivalTime) : "";
    const words = [at && `${fit.verdict === "tight" ? "Tight" : "Fits"} at ${at}`, fit.addMinutes >= 5 ? `${spell(fit.addMinutes)} more on the road` : at ? "on the way" : ""].filter(Boolean).join(", ");
    return { words: words || (fit.verdict === "tight" ? "Tight" : "Fits"), tone: fit.verdict === "tight" ? "warn" : "good" };
  }
  if (legId && day.legId && day.legId !== legId) return { words: `You’re in ${day.legName ?? "another town"} that day`, tone: "plain" };
  return { words: fits ? "Drop it here" : "Checking the time", tone: "plain" };
}

/** How many picked places fill a town's days nicely, and how many there are. */
export function roomIn(leg: TripLeg, trip: Trip, days: ItineraryDay[], places: Map<string, KnownPlace>) {
  const count = days.filter((d) => d.legId === leg.id && takesStops(d)).length;
  const most = trip.travelStyle === "Relaxed" ? 3 : trip.travelStyle === "Fast Paced" ? 7 : 5;
  const picked = leg.selectedPlaceIds.filter((id) => {
    const p = places.get(id);
    return !p || !isFood(p);
  }).length;
  return { picked, days: count, low: count * 2, high: count * most };
}

export const nightsIn = (leg: TripLeg): number => daysBetween(leg.startDate, leg.leaveDate ?? leg.endDate);
