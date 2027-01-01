import type { IconName } from "@/components/ui/icons";
import type { ItineraryDay } from "@/modules/itinerary/types";
import { dayRouteInsights } from "@/modules/itinerary/utils/route-insights";
import { addDays, getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import { longDay, shortName } from "@/utils/words";
import { usePlan } from "./usePlan";

export interface DayHint {
  text: string;
  icon: IconName;
  tone: "plain" | "warn";
  label?: string;
  run?: () => void;
}

/** What else is worth saying about a day that the server's check doesn't: a shorter way round, a
 * stop that's far off, no bed the night before, a ride between cities that isn't booked. */
export function useDayHints(day: ItineraryDay): DayHint[] {
  const { trip, canEdit, act, legOf, bedOf, goTo, reviewOf } = usePlan();
  const out: DayHint[] = [];
  const leg = legOf(day);
  const { savingKm, farStops } = dayRouteInsights(day, trip.dailyEndTime, bedOf(day)?.coordinates ?? leg?.hotelCoordinates);
  const checked = new Set(reviewOf(day.dayNumber)?.issues.map((i) => i.stopId));

  for (const [stopId, km] of farStops) {
    const stop = day.stops.find((s) => s.id === stopId);
    if (stop && !checked.has(stopId)) out.push({ icon: "pin", tone: "warn", text: `${shortName(stop.placeName)} is ${km} km from the rest of this day. Check it’s the right place.` });
  }
  if (savingKm > 0 && canEdit)
    out.push({ icon: "route", tone: "plain", text: `Another order saves about ${savingKm} km on the road.`, label: "Shorten it", run: () => void act({ action: "optimizeDay", dayNumber: day.dayNumber }) });
  const nightBefore = addDays(day.date, -1);
  if (leg && day.dayType !== "transfer" && !bedOf(day) && getUncoveredNights(leg).includes(nightBefore))
    out.push({ icon: "bed", tone: "plain", text: `No bed yet for ${longDay(nightBefore)}, so this day starts from the middle of ${leg.name || leg.baseCity}.`, ...(canEdit ? { label: "Add a stay", run: () => goTo("booked", "stays", leg.id) } : {}) });
  const booked = new Set(trip.bookings.map((b) => b.transferId).filter(Boolean));
  const ride = (trip.transfers ?? []).find((t) => t.date === day.date && !booked.has(t.id));
  if (ride) out.push({ icon: "ticket", tone: "plain", text: `${ride.label || "The way to the next city"} isn’t booked yet.`, ...(canEdit ? { label: "Add the booking", run: () => goTo("booked", "rides") } : {}) });
  return out;
}
