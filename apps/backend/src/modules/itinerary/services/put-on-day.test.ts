import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { saveGoa } from "@/test/goa";

/** Dropping places on days through the real service and a real (throwaway) database. The trip is the
 * Goa one the phone's tests use. */

let mongo: MongoMemoryServer;
let plan: typeof import("./itinerary.service");
let review: typeof import("./itinerary-review.service");
let Trips: (typeof import("@/repositories/trip.repository"))["TripRepository"];
let Itineraries: (typeof import("@/models/Itinerary"))["Itinerary"];
const me = new mongoose.Types.ObjectId().toString();
let tripId = "";

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri("put-on-day");
  plan = await import("./itinerary.service");
  review = await import("./itinerary-review.service");
  Trips = (await import("@/repositories/trip.repository")).TripRepository;
  Itineraries = (await import("@/models/Itinerary")).Itinerary;
  tripId = await saveGoa(me);
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

const put = async (placeId: string, toDayNumber: number, targetIndex?: number) => {
  const r = await plan.movePlaceFromOptional(me, { tripId, placeId, toDayNumber, targetIndex });
  assert.ok(r.success, r.success ? "" : r.error);
  return r.data!.itinerary;
};
const on = (days: { dayNumber: number; stops: { placeId?: string }[] }[], id: string) => days.filter((d) => d.stops.some((s) => s.placeId === id)).map((d) => d.dayNumber);

describe("putting places on days", () => {
  it("says how a place fits before anything is planned", async () => {
    const r = await review.getFits(me, { tripId, placeId: "agonda" });
    assert.ok(r.success, r.success ? "" : r.error);
    assert.deepEqual(r.data!.ideas[0].fits.map((f) => f.dayNumber).sort(), [1, 2]);
  });

  it("starts the days when a place is dropped on one, and picks it too", async () => {
    const itinerary = await put("agonda", 2);
    assert.equal(itinerary.days.length, 6);
    assert.deepEqual(on(itinerary.days, "agonda"), [2]);
    assert.ok(itinerary.days[2].stops.some((s) => s.stopType === "transfer"), "the move north is there already");
    const trip = await Trips.findByIdForUser(tripId, me);
    assert.ok(trip!.legs[0].selectedPlaceIds.includes("agonda"));
  });

  it("can be undone back to empty days", async () => {
    const r = await plan.undoItineraryChange(me, { tripId });
    assert.ok(r.success, r.success ? "" : r.error);
    assert.deepEqual(on(r.data!.itinerary.days, "agonda"), []);
    await put("agonda", 2);
  });

  it("plans the rest around what was dropped", async () => {
    const r = await plan.generateItinerary(me, { tripId });
    assert.ok(r.success, r.success ? "" : r.error);
    assert.deepEqual(on(r.data!.itinerary.days, "agonda"), [2]);
    assert.ok(r.data!.itinerary.days.every((d) => d.stops.length > 0), "every day has something");
  });

  it("moves a place to the day it is dropped on, however often", async () => {
    for (const day of [1, 2, 1, 5]) assert.deepEqual(on((await put("agonda", day)).days, "agonda"), [day]);
    const history = (await Itineraries.findOne({ tripId }).lean())!.history;
    assert.match(history[history.length - 1].label, /^Move Agonda Beach to Day 5/);
    const back = await plan.undoItineraryChange(me, { tripId });
    assert.ok(back.success);
    assert.deepEqual(on(back.data!.itinerary.days, "agonda"), [1]);
  });

  it("does nothing when it's dropped where it already is", async () => {
    const before = (await Itineraries.findOne({ tripId }).lean())!.history.length;
    await put("agonda", 1);
    assert.equal((await Itineraries.findOne({ tripId }).lean())!.history.length, before);
  });

  it("won't take a place the trip doesn't know", async () => {
    const r = await plan.movePlaceFromOptional(me, { tripId, placeId: "nowhere", toDayNumber: 1 });
    assert.equal(r.success, false);
  });
});
