import type { Request, Response } from "express";
import { sendError, sendResult, type ActionResult } from "@/lib/response";
import {
  getItineraryForTrip,
  getItineraryRoutes,
  generateItinerary,
  generateItinerarySummary,
  generateLegGuide,
  generateAiCandidate,
  getItineraryComparison,
  keepSystemItinerary,
  keepAiItinerary,
  applyMergedDays,
  movePlaceFromOptional,
  reorderItineraryStops,
  moveItineraryStop,
  updateMealSlot,
  setStopLock,
  addStop,
  updateStop,
  removeStop,
  swapStop,
  undoItineraryChange,
  setStopStatus,
  replanFromNow,
  aiEditPlan,
  optimizeDayRoute,
  applyDayChange,
  setDayStart,
} from "@/modules/itinerary/services/itinerary.service";
import { getFits, previewDayChange, previewLate, withReview } from "@/modules/itinerary/services/itinerary-review.service";
import { getMealSuggestions } from "@/modules/itinerary/services/itinerary-meals.service";

export async function get(req: Request, res: Response) {
  const result = await getItineraryForTrip(req.user!.sub, req.params.id);
  return sendResult(res, await withReview(req.user!.sub, req.params.id, result), 200);
}

/** Where a stop, a place or every idea would fit on the plan. */
export async function fits(req: Request, res: Response) {
  const { stopId, placeId, insteadOf } = req.query;
  return sendResult(res, await getFits(req.user!.sub, { tripId: req.params.id, stopId, placeId, insteadOf }));
}

/** What a ready-made change ("Sleep in", "Less driving"…) would do to a day. Saves nothing. */
export async function changePreview(req: Request, res: Response) {
  const { dayNumber, change } = req.query;
  return sendResult(res, await previewDayChange(req.user!.sub, { tripId: req.params.id, dayNumber, change }));
}

/** The rest of the day when you set off later. Saves nothing. */
export async function latePreview(req: Request, res: Response) {
  const { dayNumber, time, fromStopId, skipStopId } = req.query;
  return sendResult(res, await previewLate(req.user!.sub, { tripId: req.params.id, dayNumber, time, fromStopId, skipStopId }));
}

export async function getRoutes(req: Request, res: Response) {
  const result = await getItineraryRoutes(req.user!.sub, {
    tripId: req.params.id,
    legId: req.query.legId,
    dayNumber: req.query.dayNumber,
  });
  return sendResult(res, result, 200);
}

export async function mealSuggestions(req: Request, res: Response) {
  const result = await getMealSuggestions(req.user!.sub, {
    tripId: req.params.id,
    dayNumber: req.query.dayNumber,
    stopId: req.query.stopId,
  });
  return sendResult(res, result, 200);
}

export async function act(req: Request, res: Response) {
  const tripId = req.params.id;
  const body = req.body ?? {};
  const action = body.action ?? "generate";
  const userId = req.user!.sub;

  /** Every change answers with the new plan and its review. */
  const done = async <T extends object>(result: ActionResult<T>) => sendResult(res, await withReview(userId, tripId, result));

  switch (action) {
    case "generate":
      return done(await generateItinerary(userId, { tripId, legId: body.legId }));
    case "summarize":
      return done(await generateItinerarySummary(userId, { tripId }));
    case "generateAiCandidate":
      return done(await generateAiCandidate(userId, { tripId, legId: body.legId, instructions: body.instructions }));
    case "getComparison":
      return done(await getItineraryComparison(userId, { tripId, legId: body.legId }));
    case "keepSystem":
      return done(await keepSystemItinerary(userId, { tripId, legId: body.legId }));
    case "keepAi":
      return done(await keepAiItinerary(userId, { tripId, legId: body.legId }));
    case "applyMergedDays":
      return done(
        await applyMergedDays(userId, {
          tripId,
          legId: body.legId,
          days: body.days,
          newlyScheduledFromOptional: body.newlyScheduledFromOptional,
        }),
      );
    case "movePlaceToDay":
      return done(
        await movePlaceFromOptional(userId, {
          tripId,
          placeId: body.placeId,
          toDayNumber: body.toDayNumber,
          legId: body.legId,
          targetIndex: body.targetIndex,
        }),
      );
    case "generateGuide":
      return done(await generateLegGuide(userId, { tripId, legId: body.legId }));
    case "reorder":
      return done(
        await reorderItineraryStops(userId, {
          tripId,
          dayNumber: body.dayNumber,
          stopIds: body.stopIds,
        }),
      );
    case "moveStop":
      return done(
        await moveItineraryStop(userId, {
          tripId,
          stopId: body.stopId,
          fromDayNumber: body.fromDayNumber,
          toDayNumber: body.toDayNumber,
          targetIndex: body.targetIndex,
        }),
      );
    case "updateMealSlot":
      return done(
        await updateMealSlot(userId, {
          tripId,
          dayNumber: body.dayNumber,
          stopId: body.stopId,
          arrivalTime: body.arrivalTime,
          departureTime: body.departureTime,
          placeId: body.placeId,
          clearPlace: body.clearPlace,
        }),
      );
    case "setLock":
      return done(await setStopLock(userId, { tripId, dayNumber: body.dayNumber, stopId: body.stopId, locked: body.locked }));
    case "addStop":
      return done(
        await addStop(userId, {
          tripId,
          dayNumber: body.dayNumber,
          placeId: body.placeId,
          name: body.name,
          fixedStartTime: body.fixedStartTime,
          durationMinutes: body.durationMinutes,
          notes: body.notes,
        }),
      );
    case "updateStop":
      return done(
        await updateStop(userId, {
          tripId,
          dayNumber: body.dayNumber,
          stopId: body.stopId,
          durationMinutes: body.durationMinutes,
          fixedStartTime: body.fixedStartTime,
          notes: body.notes,
          cost: body.cost,
        }),
      );
    case "removeStop":
      return done(await removeStop(userId, { tripId, dayNumber: body.dayNumber, stopId: body.stopId }));
    case "swapStop":
      return done(await swapStop(userId, { tripId, dayNumber: body.dayNumber, stopId: body.stopId, placeId: body.placeId }));
    case "setStatus":
      return done(await setStopStatus(userId, { tripId, dayNumber: body.dayNumber, stopId: body.stopId, status: body.status ?? null }));
    case "replanFromNow":
      return done(await replanFromNow(userId, { tripId, dayNumber: body.dayNumber, time: body.time, fromStopId: body.fromStopId, skipStopId: body.skipStopId }));
    case "optimizeDay":
      return done(await optimizeDayRoute(userId, { tripId, dayNumber: body.dayNumber }));
    case "changeDay":
      return done(await applyDayChange(userId, { tripId, dayNumber: body.dayNumber, change: body.change }));
    case "setDayStart":
      return done(await setDayStart(userId, { tripId, dayNumber: body.dayNumber, time: body.time ?? null }));
    case "aiEdit":
      return done(await aiEditPlan(userId, { tripId, instruction: body.instruction }));
    case "undo":
      return done(await undoItineraryChange(userId, { tripId }));
    default:
      return sendError(res, "Unknown action", 400);
  }
}
