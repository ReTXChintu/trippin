import { GooglePlacesProvider } from "@/modules/places/services/google-places.provider";
import type { Place } from "@/modules/places/types/place.types";
import { PlaceCacheRepository } from "@/repositories/place-cache.repository";
import { PlacePhotoCacheRepository } from "@/repositories/place-photo-cache.repository";

/** How many places are asked about at once, and how long a page waits for them. */
const AT_ONCE = 8;
const WAIT_MS = 8_000;
/** A place Google has no photo of is asked about again after this long. */
const ASK_AGAIN_MS = 24 * 3_600_000;

/** Pictures are fetched in two sizes only. Google charges for each size of a picture, and a row's
 * thumbnail, a card and the phone can all share one. */
const SIZES = [640, 1200] as const;
export const photoSize = (height: number): number => SIZES.find((s) => height <= s) ?? SIZES[SIZES.length - 1];

const asking = new Map<string, Promise<string[]>>();
const noPhoto = new Map<string, number>();

/** The place's photo names from Google (a free request), kept for next time. Empty when it has none. */
function askNames(placeId: string, apiKey: string): Promise<string[]> {
  const already = asking.get(placeId);
  if (already) return already;
  const work = (async () => {
    const names = await new GooglePlacesProvider(apiKey).getPlacePhotoNames(placeId);
    if (names.length) await PlaceCacheRepository.setPhotoNames(placeId, names);
    else noPhoto.set(placeId, Date.now());
    return names;
  })().finally(() => asking.delete(placeId));
  asking.set(placeId, work);
  return work;
}

/**
 * The same places, each with the name of its first photo. Places saved before photos were kept with
 * them have none, and would show as a plain tile for good; those are looked up here, once. Never
 * fails and never holds a page up for long: what isn't back in time is there on the next visit.
 */
export async function withPhotos(places: Place[], apiKey: string | undefined): Promise<Place[]> {
  const missing = apiKey
    ? places.filter((p) => p.googlePlaceId && !p.photoName && Date.now() - (noPhoto.get(p.googlePlaceId) ?? 0) > ASK_AGAIN_MS)
    : [];
  if (!missing.length) return places;

  const found = new Map<string, string>();
  const queue = [...missing];
  let late = false;
  const worker = async () => {
    for (let p = queue.shift(); p && !late; p = queue.shift()) {
      const [first] = await askNames(p.googlePlaceId!, apiKey!).catch((): string[] => []);
      if (first) found.set(p.googlePlaceId!, first);
    }
  };
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    Promise.all(Array.from({ length: AT_ONCE }, worker)),
    new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        late = true;
        resolve();
      }, WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
  return places.map((p) => (p.googlePlaceId && found.has(p.googlePlaceId) ? { ...p, photoName: found.get(p.googlePlaceId) } : p));
}

type Picture = { contentType: string; data: Buffer };
const fetching = new Map<string, Promise<Picture>>();

async function download(photoName: string, height: number, apiKey: string): Promise<Picture> {
  const uri = await new GooglePlacesProvider(apiKey).getPlacePhotoMediaUrl(photoName, height);
  const res = await fetch(uri);
  if (!res.ok) throw new Error(`Picture download failed: ${res.status}`);
  return { contentType: res.headers.get("content-type") ?? "image/jpeg", data: Buffer.from(await res.arrayBuffer()) };
}

/**
 * One picture from Google, kept so it isn't paid for twice. Google's names for photos run out: then
 * the place is asked for its new ones, and the picture is kept under the old name too, which pages
 * and phones may still hold.
 */
export function fetchPicture(photoName: string, height: number, apiKey: string): Promise<Picture> {
  const key = `${photoName}|${height}`;
  const already = fetching.get(key);
  if (already) return already;
  const work = (async () => {
    let picture: Picture;
    try {
      picture = await download(photoName, height, apiKey);
    } catch (err) {
      const placeId = /^places\/([^/]+)\/photos\//.exec(photoName)?.[1];
      if (!placeId) throw err;
      const old = await PlaceCacheRepository.photoNames(placeId);
      const names = await askNames(placeId, apiKey);
      const fresh = names[Math.max(0, old.indexOf(photoName))] ?? names[0];
      if (!fresh || fresh === photoName) throw err;
      picture = await download(fresh, height, apiKey);
      await PlacePhotoCacheRepository.upsert(fresh, height, picture.contentType, picture.data);
    }
    await PlacePhotoCacheRepository.upsert(photoName, height, picture.contentType, picture.data);
    return picture;
  })().finally(() => fetching.delete(key));
  fetching.set(key, work);
  return work;
}
