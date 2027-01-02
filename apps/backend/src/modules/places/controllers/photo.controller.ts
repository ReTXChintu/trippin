import type { Request, Response } from "express";
import { fetchPicture, photoSize } from "@/modules/places/services/place-photos.service";
import { PlacePhotoCacheRepository } from "@/repositories/place-photo-cache.repository";
import {
  ApiKeyError,
  assertGoogleMapsKey,
  getOwnerApiKeysForTrip,
  getUserApiKeys,
} from "@/lib/services/trip-api-keys.service";
import { sendError } from "@/lib/response";
import { TripRepository } from "@/repositories/trip.repository";

export async function getPhoto(req: Request, res: Response) {
  const photoName = req.query.name as string | undefined;
  const tripId = req.query.tripId as string | undefined;
  const maxHeightPx = photoSize(Number.parseInt((req.query.maxHeightPx as string) ?? "400", 10) || 400);

  if (!photoName) {
    return sendError(res, "Missing photo name", 400);
  }

  try {
    const cached = await PlacePhotoCacheRepository.find(photoName, maxHeightPx);
    if (cached) {
      res.set({
        "Content-Type": cached.contentType,
        "Cache-Control": "public, max-age=86400",
        "X-Photo-Cache": "hit",
      });
      return res.send(cached.data);
    }

    // A trip's photos are paid for by its owner, so only people on the trip may ask for them.
    if (tripId && !(await TripRepository.getRole(tripId, req.user!.sub))) return sendError(res, "Trip not found", 404);
    const keys = tripId ? await getOwnerApiKeysForTrip(tripId) : await getUserApiKeys(req.user!.sub);
    assertGoogleMapsKey(keys, tripId ? "trip" : "profile");

    const { contentType, data } = await fetchPicture(photoName, maxHeightPx, keys.googleMaps);

    res.set({
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400",
      "X-Photo-Cache": "miss",
    });
    return res.send(data);
  } catch (err) {
    const status = err instanceof ApiKeyError ? 403 : 500;
    return sendError(res, err instanceof Error ? err.message : "Photo proxy failed", status);
  }
}
