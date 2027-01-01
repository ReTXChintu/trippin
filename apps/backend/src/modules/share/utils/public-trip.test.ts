import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Itinerary } from "@/modules/itinerary/types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { toPublicItinerary, toPublicTrip } from "./public-trip";

const P = "PRIVATE";

describe("a trip's public link", () => {
  it("shows the towns, dates and stays, and nothing that belongs to the crew", () => {
    const trip = {
      id: "t1", userId: P, memberIds: [P], viewerIds: [P], placeVotes: { [P]: [P] }, title: "Goa, slowly",
      destinationCity: "Goa", destinationCountry: "India", startDate: "2027-01-23", endDate: "2027-01-28",
      legs: [{ id: "l1", name: "South Goa", baseCity: "Palolem", stays: [{ id: "s1", name: "Apricot Homestays", address: "Palolem",
        confirmationNumber: P, pricePerNight: P, currency: P, bookingUrl: P, notes: P }] }],
      transfers: [], budgetLevel: P, budgetAmount: P, currency: "INR", interests: ["beaches"], notes: P,
      bookings: [{ id: "b1", title: P, confirmationNumber: P, cost: P }], checklist: [{ id: "c1", text: P }],
      mustVisitPlaces: [P], excludedPlaces: [P], discoveryPoolIds: [P], foodPoolIds: [P], marketPoolIds: [P],
      vehicleRentalSuggestions: [], links: { spendlog: { url: P } }, addedLater: P,
    } as unknown as Trip;
    const shown = toPublicTrip(trip);
    assert.ok(!JSON.stringify(shown).includes(P), JSON.stringify(shown));
    assert.equal(shown.title, "Goa, slowly");
    assert.equal(shown.legs[0].stays?.[0].name, "Apricot Homestays");
    assert.deepEqual([shown.bookings, shown.checklist, shown.memberIds], [[], [], []], "lists stay lists, so the page can read them");
  });

  it("shows the days without notes, costs or progress", () => {
    const plan = {
      id: "i1", tripId: "t1", userId: P, optionalPlaces: [{ placeName: P }], aiCandidates: [{ days: [P] }], undoLabel: P, historyCount: 4,
      summary: "Six slow days.", days: [{ dayNumber: 1, date: "2027-01-23", stops: [{ id: "a", placeName: "Agonda Beach", arrivalTime: "16:40", notes: P, cost: P, status: P }] }],
    } as unknown as Itinerary;
    const shown = toPublicItinerary(plan);
    assert.ok(!JSON.stringify(shown).includes(P), JSON.stringify(shown));
    assert.equal(shown.days[0].stops[0].placeName, "Agonda Beach");
  });
});
