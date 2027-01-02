import { api } from "@/lib/api";
import type { Itinerary, PlanReview } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import type { Trip } from "@/modules/trips/types/trip.types";
import type { AskAbout } from "@/store/askStore";
import type { Screen } from "./screen";

export interface DayNumbers {
  verdict: string;
  stops: number;
  driveMinutes: number;
  /** HH:mm; empty when there is nothing on the day. */
  ends: string;
}
export interface DayEffect {
  dayNumber: number;
  date: string;
  before: DayNumbers;
  after: DayNumbers;
  brings: string[];
  solves: string[];
  /** The day as it will be, in order. */
  plan?: { time: string; name: string }[];
}
/** Something it offers to do. */
export interface Offer {
  kind: "plan" | "bag";
  title: string;
  state: "open" | "done" | "dismissed";
  lines: string[];
  effects: DayEffect[];
  label?: string;
}
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
  about?: string;
  placeIds?: string[];
  offer?: Offer;
  next?: string[];
}
export interface Talk {
  messages: ChatMessage[];
  places: Place[];
}
export interface OfferAnswer {
  offer: Offer;
  itinerary?: Itinerary;
  review?: PlanReview;
  trip?: Trip;
}

const params = (tripId?: string) => ({ params: tripId ? { tripId } : {} });
export const getTalk = (tripId?: string) => api.get<{ data: Talk }>("/assistant", params(tripId)).then((r) => r.data.data);
export const clearTalk = (tripId?: string) => api.delete<{ data: Talk }>("/assistant", params(tripId)).then((r) => r.data.data);
export const ask = (body: { tripId?: string; text: string; about?: AskAbout; screen: Screen }) => api.post<{ data: Talk }>("/assistant", body).then((r) => r.data.data);
export const answerOffer = (body: { tripId: string; messageId: string; action: "do" | "undo" | "dismiss" }) => api.post<{ data: OfferAnswer }>("/assistant/offer", body).then((r) => r.data.data);
