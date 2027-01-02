import { createContext, useContext, type PointerEvent as ReactPointerEvent } from "react";
import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import type { KnownPlace } from "@/modules/places/utils/place-look";
import type { DeskDrag } from "./useDeskDrag";

/** What the days on the left, the map, and the places on the right share on a laptop. */
export interface Desk {
  /** Every day of the trip, planned or still empty. */
  days: ItineraryDay[];
  /** Big photos to choose from, or the days with the places beside them. */
  choosing: boolean;
  /** The town whose places are shown, or null for all of them. */
  /** How many small photos fit beside a day's date. */
  chipRoom: number;
  town: string | null;
  setTown: (legId: string | null) => void;
  /** The day under the pointer. */
  overDay: number | null;
  setOverDay: (day: number | null) => void;
  drag: DeskDrag;
  grabPlace: (place: KnownPlace, legId: string | undefined, e: ReactPointerEvent) => void;
  grabStop: (stop: ItineraryStop, day: ItineraryDay, e: ReactPointerEvent) => void;
}

export const DeskContext = createContext<Desk | null>(null);

/** The desk, or null on a phone or tablet. */
export const useDesk = (): Desk | null => useContext(DeskContext);
