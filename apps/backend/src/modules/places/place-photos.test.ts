// Photos for places that were saved without one, and pictures whose Google name has run out.
// Google is faked; MongoDB is in-memory.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Place } from "@/modules/places/types/place.types";

let mongo: MongoMemoryServer;
let photos: typeof import("@/modules/places/services/place-photos.service");
let PlaceCacheRepository: typeof import("@/repositories/place-cache.repository").PlaceCacheRepository;
const realFetch = globalThis.fetch;

/** What Google has: place id to its photo names now. */
let google: Record<string, string[]> = {};
let asked: { url: string; mask?: string }[] = [];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  photos = await import("@/modules/places/services/place-photos.service");
  ({ PlaceCacheRepository } = await import("@/repositories/place-cache.repository"));
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    asked.push({ url, mask: (init?.headers as Record<string, string> | undefined)?.["X-Goog-FieldMask"] });
    if (url.startsWith("https://pictures.test/")) return new Response(`picture of ${url.slice(22)}`, { headers: { "content-type": "image/png" } });
    const media = /v1\/(places\/([^/]+)\/photos\/[^/]+)\/media/.exec(url);
    if (media) return google[media[2]]?.includes(media[1]) ? json({ photoUri: `https://pictures.test/${media[1]}` }) : json({ error: "expired" }, 404);
    const id = url.split("/").pop()!;
    return id in google ? json(google[id].length ? { photos: google[id].map((name) => ({ name })) } : {}) : json({ error: "no such place" }, 404);
  }) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(() => {
  google = {};
  asked = [];
});

const save = (id: string, more: Partial<Place> = {}) => PlaceCacheRepository.upsert(id, { googlePlaceId: id, name: id, city: "Goa", country: "India", category: "Beach", source: "google", ...more } as Place);
const names = (list: Place[]) => list.map((p) => p.photoName);

test("a place saved without a photo gets one, asked for once and for free", async () => {
  google = { agonda: ["places/agonda/photos/a", "places/agonda/photos/b"] };
  const list = [await save("agonda"), await save("fort", { photoName: "places/fort/photos/f" })];
  assert.deepEqual(names(await photos.withPhotos(list, "key")), ["places/agonda/photos/a", "places/fort/photos/f"]);
  assert.deepEqual(asked.map((a) => a.mask), ["photos"]);

  assert.deepEqual(names(await PlaceCacheRepository.findByGoogleIds(["agonda"])), ["places/agonda/photos/a"]);
});

test("two pages opening together ask about a place once", async () => {
  google = { palolem: ["places/palolem/photos/p"] };
  const list = [await save("palolem")];
  const both = await Promise.all([photos.withPhotos(list, "key"), photos.withPhotos(list, "key")]);
  assert.deepEqual(both.map(names), [["places/palolem/photos/p"], ["places/palolem/photos/p"]]);
  assert.equal(asked.length, 1);
});

test("no photo, no key or a refusal leaves the places as they were", async () => {
  google = { lane: [] };
  const lane = [await save("lane")];
  assert.deepEqual(names(await photos.withPhotos(lane, "key")), [undefined]);
  await photos.withPhotos(lane, "key");
  assert.equal(asked.length, 1, "a place without photos isn't asked about on every visit");

  const gone = [await save("gone")];
  assert.deepEqual(names(await photos.withPhotos(gone, undefined)), [undefined]);
  assert.deepEqual(names(await photos.withPhotos(gone, "key")), [undefined]);
});

test("a photo name that has run out is replaced, and the picture still comes", async () => {
  await save("cabo");
  await PlaceCacheRepository.setPhotoNames("cabo", ["places/cabo/photos/old1", "places/cabo/photos/old2"]);
  google = { cabo: ["places/cabo/photos/new1", "places/cabo/photos/new2"] };
  const picture = await photos.fetchPicture("places/cabo/photos/old2", 640, "key");
  assert.equal(picture.data.toString(), "picture of places/cabo/photos/new2");
  assert.deepEqual(await PlaceCacheRepository.photoNames("cabo"), google.cabo);

  const { PlacePhotoCacheRepository } = await import("@/repositories/place-photo-cache.repository");
  const kept = await PlacePhotoCacheRepository.find("places/cabo/photos/old2", 640);
  assert.equal(kept?.data.toString(), "picture of places/cabo/photos/new2");
});

test("thumbnails and cards share one picture size", () => {
  assert.deepEqual([120, 160, 400, 640, 900, 1200, 4000].map(photos.photoSize), [640, 640, 640, 640, 1200, 1200, 1200]);
});
