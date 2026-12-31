import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { buildPassport } from "@/modules/passport/passport.service";

const trip = (id: string, startDate: string, endDate: string) =>
  ({ id, title: id, destinationCity: id, startDate: `${startDate}T00:00:00.000Z`, endDate: `${endDate}T00:00:00.000Z`, status: "draft" }) as Trip;
const stop = (placeName: string, extra: Partial<ItineraryStop> = {}): ItineraryStop => ({
  id: placeName, placeId: placeName, placeName, sequence: 1, arrivalTime: "10:00", departureTime: "11:00",
  visitDurationMinutes: 60, travelDurationMinutes: 5, travelDistanceKm: 5, coordinates: { lat: 1, lng: 1 }, stopType: "sight", ...extra,
});
const day = (stops: ItineraryStop[], date = "2026-10-09"): ItineraryDay => ({ dayNumber: 1, date, stops });
const done = { status: "done" } as const;

describe("the passport", () => {
  const indore = trip("Indore", "2026-10-09", "2026-10-12");
  const goa = trip("Goa", "2027-01-23", "2027-01-28");
  const later = trip("Leh", "2027-06-01", "2027-06-08");
  const days = new Map([
    ["Indore", [day([
      stop("Rajwada", done),
      stop("Lunch place", { ...done, stopType: "meal", travelDistanceKm: 0.4 }),
      stop("Sarafa", { ...done, travelDistanceKm: 0.3 }),
      stop("Lake", { status: "skipped" }),
      stop("Temple", { travelDistanceKm: 0.2 }),
      stop("Back", { stopType: "return" }),
    ])]],
    ["Goa", [day([stop("Fort")], "2027-01-23")]],
    ["Leh", [day([stop("Pass")], "2027-06-01")]],
  ]);

  it("stamps what was ticked off, and counts meals and walks", () => {
    const p = buildPassport([indore, goa, later], days, "2026-12-31");
    assert.deepEqual([p.places, p.walkedKm, p.mealsOut], [2, 0.7, 1]);
    assert.deepEqual(p.pages.map((x) => x.title), ["Goa", "Indore"], "the next trip first; the one after waits");
    assert.deepEqual(p.pages[1].stamps.map((s) => s.name), ["Rajwada", "Sarafa"], "nothing about what was missed");
    assert.deepEqual(p.pages[0].stamps.map((s) => s.stamped), [false]);
  });
});
