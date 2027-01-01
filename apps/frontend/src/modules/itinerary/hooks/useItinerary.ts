import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as itineraryApi from "@/modules/itinerary/api/itinerary.api";
import type { PlanAnswer } from "@/modules/itinerary/api/itinerary.api";
import type { DayChange } from "@/modules/itinerary/types";

export function useItineraryQuery(tripId: string) {
  return useQuery({
    queryKey: ["itinerary", tripId],
    queryFn: () => itineraryApi.getItinerary(tripId),
    enabled: !!tripId,
  });
}

function useInvalidateItinerary(tripId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["itinerary", tripId] });
    queryClient.invalidateQueries({ queryKey: ["itinerary-comparison", tripId] });
    queryClient.invalidateQueries({ queryKey: ["itinerary-route", tripId] });
    queryClient.invalidateQueries({ queryKey: ["itinerary-fits", tripId] });
    queryClient.invalidateQueries({ queryKey: ["trips", tripId] });
  };
}

/** Writes the plan and review the server sent back straight into the cache (no refetch round-trip). */
function useSetItinerary(tripId: string) {
  const queryClient = useQueryClient();
  return ({ itinerary, review }: PlanAnswer) => {
    queryClient.setQueryData(["itinerary", tripId], { itinerary, review });
    if (review === undefined) queryClient.invalidateQueries({ queryKey: ["itinerary", tripId] });
    queryClient.invalidateQueries({ queryKey: ["itinerary-fits", tripId] });
    queryClient.invalidateQueries({ queryKey: ["itinerary-route", tripId] });
    queryClient.invalidateQueries({ queryKey: ["itinerary-comparison", tripId] });
  };
}

/** Every day's real roads at once, for the whole trip's map. The old ones stay while new ones load. */
export function useAllRoutesQuery(tripId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["itinerary-route", tripId, "all"],
    queryFn: () => itineraryApi.getItineraryRoutes(tripId),
    enabled: enabled && !!tripId,
    staleTime: 1000 * 60 * 30,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useItineraryComparisonQuery(tripId: string, legId?: string) {
  return useQuery({
    queryKey: ["itinerary-comparison", tripId, legId],
    queryFn: () => itineraryApi.getItineraryComparison(tripId, legId),
    enabled: !!tripId,
  });
}

export function useGenerateAiCandidate(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ legId, instructions }: { legId?: string; instructions?: string } = {}) =>
      itineraryApi.generateAiCandidate(tripId, legId, instructions),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["itinerary-comparison", tripId] }),
  });
}

export function useKeepSystemItinerary(tripId: string) {
  const invalidate = useInvalidateItinerary(tripId);
  return useMutation({
    mutationFn: (legId?: string) => itineraryApi.keepSystemItinerary(tripId, legId),
    onSuccess: invalidate,
  });
}

export function useKeepAiItinerary(tripId: string) {
  const invalidate = useInvalidateItinerary(tripId);
  return useMutation({
    mutationFn: (legId?: string) => itineraryApi.keepAiItinerary(tripId, legId),
    onSuccess: invalidate,
  });
}

export function useApplyMergedDays(tripId: string) {
  const invalidate = useInvalidateItinerary(tripId);
  return useMutation({
    mutationFn: (params: itineraryApi.ApplyMergedDaysParams) => itineraryApi.applyMergedDays(tripId, params),
    onSuccess: invalidate,
  });
}

export function useGenerateLegGuide(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (legId: string) => itineraryApi.generateLegGuide(tripId, legId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trips", tripId] }),
  });
}

export function useUndoItinerary(tripId: string) {
  const setItinerary = useSetItinerary(tripId);
  return useMutation({
    mutationFn: () => itineraryApi.undoItinerary(tripId),
    onSuccess: (data) => setItinerary(data),
  });
}

export function useMealSuggestionsQuery(tripId: string, dayNumber: number, stopId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["meal-suggestions", tripId, dayNumber, stopId],
    queryFn: () => itineraryApi.getMealSuggestions(tripId, { dayNumber, stopId }),
    enabled: enabled && !!tripId,
    staleTime: 1000 * 60 * 10,
    retry: false,
  });
}

/** Any edit of the plan by its server action; the new plan and its review are shown straight away. */
export function usePlanEdit(tripId: string) {
  const setItinerary = useSetItinerary(tripId);
  return useMutation({
    mutationFn: (body: { action: string } & Record<string, unknown>) => itineraryApi.editPlan(tripId, body),
    onSuccess: (data) => setItinerary(data),
  });
}

/** Picked places that aren't on a day, each with the days it would fit. */
export function useIdeasQuery(tripId: string, enabled = true) {
  return useFitsQuery(tripId, {}, enabled);
}

export function useFitsQuery(tripId: string, params: itineraryApi.FitsQuery, enabled = true) {
  return useQuery({
    queryKey: ["itinerary-fits", tripId, params],
    queryFn: () => itineraryApi.getFits(tripId, params),
    enabled: enabled && !!tripId,
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
}

export function useChangePreviewQuery(tripId: string, dayNumber: number, change: DayChange | null) {
  return useQuery({
    queryKey: ["itinerary-fits", tripId, "change", dayNumber, change],
    queryFn: () => itineraryApi.getChangePreview(tripId, { dayNumber, change: change! }),
    enabled: !!tripId && !!change,
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
}
