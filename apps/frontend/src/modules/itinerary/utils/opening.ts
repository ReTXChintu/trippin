import type { ItineraryStop } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import { weekday } from "@/utils/words";

/** A stretch of the day a place is open, minutes from midnight; past 1440 when it's after midnight. */
export interface OpenWindow {
  from: number;
  to: number;
}

const RANGE = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[–—-]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/g;

function at(h: string, m: string | undefined, half: string | undefined): number {
  let hour = Number(h);
  if (half) hour = (hour % 12) + (half === "pm" ? 12 : 0);
  return hour * 60 + Number(m ?? 0);
}

/** Reads opening hours as the planner writes them ("09:00–13:00, 17:00–22:30") or as Google does
 * ("9:00 AM – 5:30 PM"). Null when they can't be read, empty when it's closed. */
export function openWindows(text: string | null | undefined): OpenWindow[] | null {
  const t = (text ?? "").replace(/[\u202f\u2009\u00a0]/g, " ").trim().toLowerCase();
  if (!t) return null;
  if (t.startsWith("closed")) return [];
  if (t.includes("24 hours")) return [{ from: 0, to: 1440 }];
  const out: OpenWindow[] = [];
  for (const m of t.matchAll(RANGE)) {
    // "7:00 – 11:00 PM" leaves the first half of the day out when both are the same.
    let from = at(m[1], m[2], m[3] ?? m[6]);
    let to = at(m[4], m[5], m[6]);
    if (!m[3] && m[6] && from > to) from -= 720;
    if (to <= from) to += 1440;
    out.push({ from, to });
  }
  return out.length ? out : null;
}

/** The place's hours on a date: the planner's, else Google's line for that weekday. */
export function hoursOn(stop: ItineraryStop | undefined, place: Place | undefined, date: string): string | undefined {
  if (stop?.openingHoursToday) return stop.openingHoursToday;
  const day = weekday(date);
  const line = day ? place?.weekdayDescriptions?.find((l) => l.startsWith(day)) : undefined;
  return line?.slice(day.length + 1).trim();
}

/** What it costs to go in: the planner's estimate, Google's, or what's usual for places like it. */
export function entryFeeFor(stop: ItineraryStop | undefined, place: Place | undefined): string | undefined {
  if (stop?.visitIntel?.entryFee) return stop.visitIntel.entryFee;
  const t = `${stop?.category ?? ""} ${place?.category ?? ""} ${stop?.placeName ?? place?.name ?? ""}`.toLowerCase();
  if (/temple|mandir|church|mosque|masjid|gurudwara|dargah|worship/.test(t)) return "Usually free. A special darshan may cost extra";
  if (place?.entryFee) return place.entryFee;
  if (/ghat|sangam|river|beach|market|bazaar|bazar|street|dukan|chowk|square/.test(t)) return "Free";
  return undefined;
}
