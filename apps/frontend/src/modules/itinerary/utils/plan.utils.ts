import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import type { TransportationMode } from "@/types";

const GOOGLE_TRAVEL_MODE: Record<TransportationMode, string> = {
  Walking: "walking",
  Cab: "driving",
  "Self Drive": "driving",
  Bike: "bicycling",
  "Public Transport": "transit",
};

/** A Google Maps directions link for the whole day (stay → stops → stay), to open on the phone. */
export function dayGoogleMapsUrl(
  day: ItineraryDay,
  start: { lat: number; lng: number } | undefined,
  mode: TransportationMode,
): string | null {
  const points = day.stops
    .filter((s) => s.coordinates && s.stopType !== "transfer")
    .map((s) => `${s.coordinates!.lat},${s.coordinates!.lng}`);
  if (start) points.unshift(`${start.lat},${start.lng}`);
  const unique = points.filter((p, i) => i === 0 || p !== points[i - 1]);
  if (unique.length < 2) return null;

  const params = new URLSearchParams({
    api: "1",
    origin: unique[0],
    destination: unique[unique.length - 1],
    travelmode: GOOGLE_TRAVEL_MODE[mode] ?? "driving",
  });
  // Google Maps URLs accept up to 9 waypoints.
  const waypoints = unique.slice(1, -1).slice(0, 9);
  if (waypoints.length > 0) params.set("waypoints", waypoints.join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function isVisit(stop: ItineraryStop): boolean {
  return stop.stopType !== "meal" && stop.stopType !== "transfer" && stop.stopType !== "return";
}
