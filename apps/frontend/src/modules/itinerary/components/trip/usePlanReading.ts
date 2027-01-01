import { useCallback, useMemo } from "react";
import type { DayReview, ItineraryDay } from "@/modules/itinerary/types";
import { dayTripName } from "@/modules/itinerary/utils/route-insights";
import { timelineOf } from "@/modules/itinerary/utils/timeline";
import type { KnownPlace } from "@/modules/places/utils/place-look";
import type { DayWeather } from "@/modules/trips/types/trip-extras.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { getDayStartStay } from "@/modules/trips/utils/stay.utils";
import { getEffectiveLegs } from "@/modules/trips/utils/trip-leg.utils";

/** How a day reads: which town it's in, where it starts from, what it's called, and its stops in
 * order. The same on your own trip and on a shared link. */
export function usePlanReading({ trip, days, places, reviews, weather }: { trip: Trip; days: ItineraryDay[]; places: Map<string, KnownPlace>; reviews: Map<number, DayReview>; weather: Map<string, DayWeather> }) {
  const legs = useMemo(() => getEffectiveLegs(trip), [trip]);
  const legOf = useCallback((day: ItineraryDay) => legs.find((l) => l.id === day.legId) ?? legs.find((l) => day.date >= l.startDate && day.date <= l.endDate), [legs]);
  const bedOf = useCallback(
    (day: ItineraryDay) => {
      const leg = legOf(day);
      return leg ? getDayStartStay(leg, day.date) : undefined;
    },
    [legOf],
  );
  const naming = useCallback(
    (day: ItineraryDay) => {
      const leg = legOf(day);
      return {
        places,
        outTo: dayTripName(day, leg?.dayTrips, bedOf(day)?.coordinates ?? leg?.hotelCoordinates),
        city: leg?.name || leg?.baseCity || trip.destinationCity,
        cityDays: days.filter((d) => d.legId === day.legId).length,
      };
    },
    [legOf, bedOf, places, days, trip.destinationCity],
  );
  const lineOf = useCallback(
    (day: ItineraryDay, order?: string[]) => timelineOf(day, { review: reviews.get(day.dayNumber), sunset: weather.get(day.date)?.sunset, order }),
    [reviews, weather],
  );
  return { legs, legOf, bedOf, naming, lineOf };
}
