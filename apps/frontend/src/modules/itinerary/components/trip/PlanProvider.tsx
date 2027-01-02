import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { canEditTrip, isTripOwner } from "@/lib/trip-access";
import type { PlanAnswer } from "@/modules/itinerary/api/itinerary.api";
import { useAllRoutesQuery, useItineraryQuery, usePlanEdit, useUndoItinerary } from "@/modules/itinerary/hooks/useItinerary";
import { dayTitle, isMealSlot } from "@/modules/itinerary/utils/timeline";
import * as placesApi from "@/modules/places/api/places.api";
import type { KnownPlace } from "@/modules/places/utils/place-look";
import { useTripBundleQuery, useTripMembersQuery, useWeatherQuery } from "@/modules/trips/hooks/useTrips";
import type { Trip } from "@/modules/trips/types/trip.types";
import { useAuthStore } from "@/store/authStore";
import { clockOf, weekday } from "@/utils/words";
import { usePlanReading } from "./usePlanReading";
import { PlanContext, type Person, type Plan, type PlanSheet, type TripTab } from "./usePlan";

/** Everything the trip page knows about the plan, and the ways to change it. */
export function PlanProvider({
  trip,
  goTo,
  openDay,
  children,
}: {
  trip: Trip & { ownerApiKeys?: { hasAiKey: boolean; hasGoogleMapsKey: boolean } };
  goTo: (tab: TripTab, view?: string, city?: string) => void;
  openDay: (dayNumber: number | null) => void;
  children: ReactNode;
}) {
  const say = useSay();
  const queryClient = useQueryClient();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const { data } = useItineraryQuery(trip.id);
  const itinerary = data?.itinerary ?? null;
  const review = data?.review ?? null;
  const { data: bundle, isLoading: loadingBundle } = useTripBundleQuery(trip.id);
  const { data: members } = useTripMembersQuery(trip.id);
  const { data: weatherData } = useWeatherQuery(trip.id);
  const { data: routeData } = useAllRoutesQuery(trip.id, Boolean(itinerary?.days.length));
  const edit = usePlanEdit(trip.id);
  const undoEdit = useUndoItinerary(trip.id);

  const [sheet, setSheet] = useState<PlanSheet | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const pending = useRef(0);
  const [busy, setBusy] = useState(false);

  const days = useMemo(() => itinerary?.days ?? [], [itinerary]);
  const canEdit = canEditTrip(trip, me);

  // The picked places come first and fast; the bundle knows more, a moment later.
  const picked = useQueries({
    queries: (trip.legs.length ? trip.legs.map((l) => l.id) : [undefined]).map((legId) => ({
      queryKey: ["trip-places", trip.id, "selected", legId],
      queryFn: () => placesApi.getTripPlaces(trip.id, "selected", legId),
    })),
    combine: (all) => all.flatMap((q) => q.data?.places ?? []),
  });
  const places = useMemo(() => {
    const out = new Map<string, KnownPlace>();
    for (const p of picked) if (p.googlePlaceId) out.set(p.googlePlaceId, p);
    for (const p of bundle?.places ?? []) {
      const known = out.get(p.googlePlaceId);
      out.set(p.googlePlaceId, { city: "", country: "", source: "google", ...known, ...p, category: p.category ?? known?.category ?? "", formattedAddress: p.address ?? known?.formattedAddress });
    }
    return out;
  }, [picked, bundle]);

  const people = useMemo<Person[]>(() => {
    const avatars = new Map(bundle?.people?.map((p) => [p.id, p.avatar]));
    if (members) return members.members.map((m) => ({ id: m.id, name: m.name, role: m.role, avatar: avatars.get(m.id) }));
    return bundle?.people ?? [];
  }, [members, bundle]);

  const weather = useMemo(() => new Map((weatherData?.days ?? []).map((w) => [w.date, w])), [weatherData]);
  const routes = useMemo(() => new Map((routeData?.days ?? []).map((r) => [r.dayNumber, r])), [routeData]);
  const reviews = useMemo(() => new Map((review?.days ?? []).map((d) => [d.dayNumber, d])), [review]);
  const byStop = useMemo(() => new Map(days.flatMap((day) => day.stops.map((stop) => [stop.id, { stop, day }] as const))), [days]);
  const onPlan = useMemo(() => new Map([...byStop.values()].filter((x) => x.stop.placeId).map((x) => [x.stop.placeId, x])), [byStop]);

  const { legs, legOf, bedOf, naming, lineOf } = usePlanReading({ trip, days, places, reviews, weather });
  const photo = useCallback(
    (placeId: string | undefined, height = 400) => {
      const p = placeId ? places.get(placeId) : undefined;
      if (!p) return undefined;
      return p.photoName ? placesApi.getPhotoUrl(p.photoName, { tripId: trip.id, maxHeightPx: height }) : p.imageUrl;
    },
    [places, trip.id],
  );

  const during = useCallback(async <T,>(work: Promise<T>): Promise<T> => {
    pending.current++;
    setBusy(true);
    try {
      return await work;
    } finally {
      pending.current--;
      setBusy(pending.current > 0);
    }
  }, []);

  const undo = useCallback(async () => {
    try {
      await during(undoEdit.mutateAsync());
      say("Back as it was", { icon: "undo" });
    } catch (err) {
      say(getApiErrorMessage(err), { tone: "bad" });
    }
  }, [during, undoEdit, say]);

  const act = useCallback<Plan["act"]>(
    async (body, { said, tell, quiet } = {}) => {
      const fromScratch = body.action === "generate";
      if (fromScratch) setPlanning(true);
      try {
        const answer = await during(edit.mutateAsync(body));
        const unknown = answer.itinerary?.days.some((d) => d.stops.some((s) => s.placeId && !places.has(s.placeId)));
        // Putting a place on a day picks it too: the lists of picks have to hear about it.
        if (body.action === "movePlaceToDay" && !trip.legs.some((l) => l.selectedPlaceIds.includes(String(body.placeId)))) {
          void queryClient.invalidateQueries({ queryKey: ["trips", trip.id] });
          void queryClient.invalidateQueries({ queryKey: ["trip-places", trip.id] });
        }
        if (unknown || fromScratch) void queryClient.invalidateQueries({ queryKey: ["trip-bundle", trip.id] });
        if (!quiet) say(tell?.(answer) ?? said ?? answer.message ?? "Done", { undo: answer.itinerary?.undoLabel ? () => void undo() : undefined });
        return true;
      } catch (err) {
        say(getApiErrorMessage(err), { tone: "bad" });
        return false;
      } finally {
        if (fromScratch) setPlanning(false);
      }
    },
    [during, edit, places, queryClient, say, trip.id, trip.legs, undo],
  );

  const plan: Plan = {
    trip,
    canEdit,
    isOwner: isTripOwner(trip, me),
    itinerary,
    review,
    days,
    legs,
    people,
    places,
    loadingPlaces: loadingBundle,
    weather,
    routes,
    hasMapsKey: trip.ownerApiKeys?.hasGoogleMapsKey ?? true,
    hasAiKey: trip.ownerApiKeys?.hasAiKey ?? true,
    reviewOf: (n) => reviews.get(n),
    lineOf,
    naming,
    titleOf: (day) => dayTitle(day, naming(day)),
    legOf,
    bedOf,
    photo,
    find: (stopId) => byStop.get(stopId),
    onPlan,
    busy,
    planning,
    act,
    undo,
    whenOf: (answer: PlanAnswer, at) => {
      for (const d of answer.itinerary.days) {
        const s = d.stops.find((x) => (at.stopId && x.id === at.stopId) || (at.placeId && x.placeId === at.placeId));
        if (s) return `${weekday(d.date).slice(0, 3)}, ${clockOf(s.arrivalTime)}`;
      }
      return undefined;
    },
    sheet,
    openSheet: setSheet,
    // A meal with no place yet goes straight to picking one.
    openStop: (stop) => setSheet(isMealSlot(stop) && canEdit ? { t: "swap", stopId: stop.id } : { t: "stop", stopId: stop.id }),
    openPlace: (placeId) => {
      const at = onPlan.get(placeId);
      setSheet(at ? { t: "stop", stopId: at.stop.id } : { t: "place", placeId });
    },
    hover,
    setHover,
    goTo,
    openDay,
  };

  return <PlanContext.Provider value={plan}>{children}</PlanContext.Provider>;
}
