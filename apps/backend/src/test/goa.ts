import { readFileSync } from "node:fs";

/** The Goa trip the phone's tests use, saved in whatever database is connected: two towns, six days,
 * nothing on them yet. Agonda is known but not picked. */
export async function saveGoa(userId: string, more: Record<string, unknown> = {}): Promise<string> {
  const bundle = JSON.parse(readFileSync(new URL("../../../mobile-app/test/goa_bundle.json", import.meta.url), "utf8"));
  const { PlaceCacheRepository } = await import("@/repositories/place-cache.repository");
  const { connectDB } = await import("@/lib/mongodb");
  const { Trip } = await import("@/models/Trip");
  await connectDB();
  await PlaceCacheRepository.upsertMany(bundle.places.map((p: Record<string, unknown>) => ({ ...p, city: "Goa", country: "India", category: p.category ?? "Sight", source: "google" })));
  const { id: _id, createdAt: _c, updatedAt: _u, placeVotes: _v, ...trip } = bundle.trip;
  const legs = trip.legs.map((l: { selectedPlaceIds: string[] }) => ({ ...l, discoveryPoolIds: [...l.selectedPlaceIds], selectedPlaceIds: l.selectedPlaceIds.filter((id) => id !== "agonda") }));
  const doc = await Trip.create({ ...trip, legs, userId, memberIds: [], viewerIds: [], bookings: [], budgetLevel: "moderate", startDate: new Date(trip.startDate), endDate: new Date(trip.endDate), ...more });
  return String(doc._id);
}
