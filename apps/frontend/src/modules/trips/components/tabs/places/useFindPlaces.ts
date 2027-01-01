import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import * as placesApi from "@/modules/places/api/places.api";
import type { KnownPlace } from "@/modules/places/utils/place-look";
import type { PlaceSearchResult } from "@/modules/places/types/place.types";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";
import type { PlaceArea } from "@/modules/trips/utils/trip-places";
import { haversineKm } from "@/utils/geo";

/** Looks on the map for what someone typed, half a second after they stop. Every town and day trip
 * is searched, up to the five the server takes besides the first. */
export function useFindPlaces(text: string, legs: TripLeg[], known: Map<string, KnownPlace>, enabled: boolean) {
  const [asked, setAsked] = useState("");
  const query = text.trim();
  useEffect(() => {
    const timer = window.setTimeout(() => setAsked(query), 500);
    return () => window.clearTimeout(timer);
  }, [query]);
  const towns = [...new Set(legs.flatMap((l) => [l.baseCity || l.name, ...(l.dayTrips?.map((d) => d.name) ?? l.dayTripAreas)]).filter(Boolean))];
  const on = enabled && asked.length >= 3 && query.length >= 3;
  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ["place-search", asked, towns.join(",")],
    queryFn: () => placesApi.searchPlaces({ query: asked, city: towns[0], country: legs[0]?.country, areas: towns.slice(1, 6).join(",") || undefined }),
    enabled: on,
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
  return {
    waiting: enabled && query.length >= 3 && (isFetching || asked !== query),
    found: on ? (data?.results ?? []).filter((r) => r.googlePlaceId && !known.has(r.googlePlaceId)) : [],
    error: on ? error : null,
    again: () => void refetch(),
  };
}

/** Which town a found place belongs to: the nearest one, or the one its address names. Nothing when
 * it can't be told, and then we ask. */
export function areaFor(found: PlaceSearchResult, areas: PlaceArea[]): PlaceArea | undefined {
  if (areas.length === 1) return areas[0];
  if (found.coordinates) {
    let best: [PlaceArea, number] | undefined;
    for (const a of areas)
      for (const p of a.places) {
        if (!p.coordinates) continue;
        const km = haversineKm(found.coordinates, p.coordinates);
        if (!best || km < best[1]) best = [a, km];
      }
    if (best && best[1] < 60) return best[0];
  }
  const address = (found.address ?? "").toLowerCase();
  const named = areas.filter((a) => a.title && address.includes(a.title.toLowerCase()));
  return named.length === 1 ? named[0] : undefined;
}
