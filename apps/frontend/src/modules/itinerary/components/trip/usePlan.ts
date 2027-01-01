import { createContext, useContext } from "react";
import type { DayRoute, PlanAnswer } from "@/modules/itinerary/api/itinerary.api";
import type { DayReview, Itinerary, ItineraryDay, ItineraryStop, PlanReview } from "@/modules/itinerary/types";
import type { DayNaming, DayTimeline } from "@/modules/itinerary/utils/timeline";
import type { KnownPlace } from "@/modules/places/utils/place-look";
import type { DayWeather } from "@/modules/trips/types/trip-extras.types";
import type { TripLeg, TripStay } from "@/modules/trips/types/trip-leg.types";
import type { Trip } from "@/modules/trips/types/trip.types";

/** Someone on the trip, owner first. */
export interface Person {
  id: string;
  name: string;
  avatar?: string;
  role: "owner" | "editor" | "viewer";
}

/** What is open at the side of the page. */
export type PlanSheet =
  | { t: "stop"; stopId: string }
  | { t: "swap"; stopId: string }
  | { t: "move"; stopId: string }
  | { t: "time"; stopId: string }
  | { t: "place"; placeId: string }
  | { t: "about"; placeId: string; day?: number }
  | { t: "add"; day: number; slot?: number; beforeId?: string; afterId?: string }
  | { t: "change"; day: number }
  | { t: "more" }
  | { t: "ask" }
  | { t: "summary" }
  | { t: "settings" };

/** Something being dragged, or dropped and on its way to the server: the plan as it will look. */
export interface Placing {
  /** Stop id, or place id for an idea. */
  id: string;
  stop: ItineraryStop;
  fromDay?: number;
  /** Null while it is over no day. */
  day: number | null;
  index: number;
  /** Dropped, waiting for the server. */
  saving?: boolean;
}

export interface Plan {
  trip: Trip;
  canEdit: boolean;
  isOwner: boolean;
  itinerary: Itinerary | null;
  review: PlanReview | null;
  days: ItineraryDay[];
  legs: TripLeg[];
  people: Person[];
  places: Map<string, KnownPlace>;
  /** What the server's trip bundle said is still on its way. */
  loadingPlaces: boolean;
  weather: Map<string, DayWeather>;
  routes: Map<number, DayRoute>;
  hasMapsKey: boolean;
  hasAiKey: boolean;

  reviewOf: (dayNumber: number) => DayReview | undefined;
  lineOf: (day: ItineraryDay, order?: string[]) => DayTimeline;
  naming: (day: ItineraryDay) => DayNaming;
  titleOf: (day: ItineraryDay) => string;
  legOf: (day: ItineraryDay) => TripLeg | undefined;
  /** Where the day starts from. */
  bedOf: (day: ItineraryDay) => TripStay | undefined;
  photo: (placeId: string | undefined, height?: number) => string | undefined;
  find: (stopId: string) => { stop: ItineraryStop; day: ItineraryDay } | undefined;
  /** Stop ids by the place they're for: is it in the plan already? */
  onPlan: Map<string, { stop: ItineraryStop; day: ItineraryDay }>;

  /** A change is on its way to the server. */
  busy: boolean;
  /** Being planned from scratch. */
  planning: boolean;
  /** Sends a change, says what happened and offers Undo. False when it didn't work. */
  act: (body: { action: string } & Record<string, unknown>, opts?: { said?: string; tell?: (answer: PlanAnswer) => string | undefined; quiet?: boolean }) => Promise<boolean>;
  undo: () => Promise<void>;
  /** "Sat, 4:05 pm". */
  whenOf: (answer: PlanAnswer, at: { stopId?: string; placeId?: string }) => string | undefined;

  sheet: PlanSheet | null;
  openSheet: (sheet: PlanSheet | null) => void;
  openStop: (stop: ItineraryStop) => void;
  /** Its stop when it's on the plan, else the place. */
  openPlace: (placeId: string) => void;

  /** The stop under the pointer, in the list or on the map. */
  hover: string | null;
  setHover: (stopId: string | null) => void;

  goTo: (tab: TripTab, view?: string, city?: string) => void;
  openDay: (dayNumber: number | null) => void;
}

export type TripTab = "plan" | "places" | "booked" | "crew" | "pack";

export const PlanContext = createContext<Plan | null>(null);

export function usePlan(): Plan {
  const plan = useContext(PlanContext);
  if (!plan) throw new Error("usePlan needs a PlanProvider");
  return plan;
}
