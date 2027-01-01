import { api } from "@/lib/api";
import type {
  ChangePreview,
  DayChange,
  IdeaFit,
  Itinerary,
  ItineraryDay,
  ItineraryDayWithDistance,
  LatePreview,
  OptionalItineraryPlace,
  PlanReview,
} from "@/modules/itinerary/types";
import type { Trip } from "@/modules/trips/types/trip.types";

export interface AiCandidateResponse {
  days: ItineraryDayWithDistance[];
  optionalPlaces: OptionalItineraryPlace[];
  generatedAt: string;
}

export interface ComparisonResponse {
  currentDays: ItineraryDayWithDistance[];
  currentOptionalPlaces: OptionalItineraryPlace[];
  aiCandidate: AiCandidateResponse | null;
}

export interface DayRouteHop {
  fromStopId: string;
  toStopId: string;
  distanceKm: number;
  durationMinutes: number;
}

export interface DayRoute {
  dayNumber: number;
  /** Empty for public transport, which is routed hop by hop — see segmentPolylines. */
  overviewPolyline: string;
  segmentPolylines?: string[];
  totalDistanceKm: number;
  totalDurationMinutes: number;
  hops: DayRouteHop[];
}

/** Every answer that carries a plan carries its review too. */
export interface PlanAnswer {
  itinerary: Itinerary;
  review?: PlanReview | null;
  message?: string;
}

export async function getItinerary(tripId: string): Promise<{ itinerary: Itinerary | null; review?: PlanReview | null }> {
  const res = await api.get(`/trips/${tripId}/itinerary`);
  return res.data.data;
}

export async function generateAiCandidate(
  tripId: string,
  legId?: string,
  instructions?: string,
): Promise<ComparisonResponse & { instructionNote?: string }> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "generateAiCandidate", legId, instructions: instructions?.trim() || undefined });
  return res.data.data;
}

export async function getItineraryComparison(tripId: string, legId?: string): Promise<ComparisonResponse> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "getComparison", legId });
  return res.data.data;
}

export async function keepSystemItinerary(tripId: string, legId?: string): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "keepSystem", legId });
  return res.data.data;
}

export async function keepAiItinerary(tripId: string, legId?: string): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "keepAi", legId });
  return res.data.data;
}

export interface ApplyMergedDaysParams {
  legId?: string;
  days: ItineraryDay[];
  newlyScheduledFromOptional?: { date: string; placeId: string }[];
}

export async function applyMergedDays(
  tripId: string,
  params: ApplyMergedDaysParams,
): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "applyMergedDays", ...params });
  return res.data.data;
}

export async function movePlaceToDay(
  tripId: string,
  params: { placeId: string; toDayNumber: number; legId?: string; targetIndex?: number },
): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "movePlaceToDay", ...params });
  return res.data.data;
}

export async function getItineraryRoutes(
  tripId: string,
  params?: { legId?: string; dayNumber?: number },
): Promise<{ days: DayRoute[] }> {
  const res = await api.get(`/trips/${tripId}/itinerary/routes`, { params });
  return res.data.data;
}

export async function generateLegGuide(tripId: string, legId: string): Promise<{ trip: Trip }> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "generateGuide", legId });
  return res.data.data;
}

export interface UpdateMealSlotParams {
  dayNumber: number;
  stopId: string;
  arrivalTime?: string;
  departureTime?: string;
  placeId?: string;
  clearPlace?: boolean;
}

export async function updateMealSlot(
  tripId: string,
  params: UpdateMealSlotParams,
): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "updateMealSlot", ...params });
  return res.data.data;
}

export interface AddStopParams {
  dayNumber: number;
  placeId?: string;
  name?: string;
  fixedStartTime?: string;
  durationMinutes?: number;
  notes?: string;
}

export async function addStop(tripId: string, params: AddStopParams): Promise<PlanAnswer & { stopId: string }> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "addStop", ...params });
  return res.data.data;
}

export interface UpdateStopParams {
  dayNumber: number;
  stopId: string;
  durationMinutes?: number;
  /** null clears a fixed time */
  fixedStartTime?: string | null;
  notes?: string;
  /** null clears the cost */
  cost?: number | null;
}

export async function updateStop(tripId: string, params: UpdateStopParams): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "updateStop", ...params });
  return res.data.data;
}

export async function removeStop(
  tripId: string,
  params: { dayNumber: number; stopId: string },
): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "removeStop", ...params });
  return res.data.data;
}

export async function undoItinerary(tripId: string): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "undo" });
  return { ...res.data.data, message: res.data.message };
}

export interface MealSuggestion {
  googlePlaceId: string;
  name: string;
  address?: string;
  coordinates?: { lat: number; lng: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  cuisine?: string;
  distanceKm?: number;
  walkMinutes?: number;
  openAtMealTime: boolean | null;
  hoursToday?: string;
  photoUrl?: string;
  source: "nearby" | "saved";
}

export interface MealSuggestionsResponse {
  mealType?: string;
  time: string;
  anchorLabel: string;
  suggestions: MealSuggestion[];
}

export async function getMealSuggestions(
  tripId: string,
  params: { dayNumber: number; stopId: string },
): Promise<MealSuggestionsResponse> {
  const res = await api.get(`/trips/${tripId}/itinerary/meal-suggestions`, { params });
  return res.data.data;
}

export async function optimizeDay(tripId: string, dayNumber?: number): Promise<PlanAnswer & { savedKm: number }> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "optimizeDay", dayNumber });
  return { ...res.data.data, message: res.data.message };
}

export interface ReplanFromNowParams {
  dayNumber: number;
  time: string;
  fromStopId?: string;
  skipStopId?: string;
}

export async function replanFromNow(tripId: string, params: ReplanFromNowParams): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, { action: "replanFromNow", ...params });
  return res.data.data;
}

/** The whole-plan actions that only name what they change; the answer is the new plan and its review. */
export async function editPlan(tripId: string, body: { action: string } & Record<string, unknown>): Promise<PlanAnswer> {
  const res = await api.post(`/trips/${tripId}/itinerary`, body);
  return { ...res.data.data, message: res.data.message };
}

export type FitsQuery = { placeId: string } | { stopId: string } | { insteadOf: string } | Record<string, never>;

/** Where something would fit: a place, a stop on another day, or things to go to instead of a stop.
 * With no query: everything picked that isn't on a day yet. */
export async function getFits(tripId: string, params: FitsQuery = {}): Promise<{ ideas: IdeaFit[] }> {
  const res = await api.get(`/trips/${tripId}/itinerary/fits`, { params });
  return res.data.data;
}

export async function getChangePreview(tripId: string, params: { dayNumber: number; change: DayChange }): Promise<ChangePreview> {
  const res = await api.get(`/trips/${tripId}/itinerary/change-preview`, { params });
  return res.data.data;
}

export async function getLatePreview(tripId: string, params: ReplanFromNowParams): Promise<LatePreview> {
  const res = await api.get(`/trips/${tripId}/itinerary/late-preview`, { params });
  return res.data.data;
}
