import type { IconName } from "@/components/ui/icons";
import type { Place } from "@/modules/places/types/place.types";

/** What a place is, in the few groups people think in. */
export type PlaceGroup = "beach" | "history" | "worship" | "nature" | "market" | "food" | "night" | "other";

export const PLACE_GROUPS: Record<PlaceGroup, { label: string; icon: IconName }> = {
  beach: { label: "Beaches", icon: "beach" },
  history: { label: "Forts and history", icon: "fort" },
  worship: { label: "Temples and churches", icon: "sight" },
  nature: { label: "Nature", icon: "sun" },
  market: { label: "Markets", icon: "market" },
  food: { label: "Food", icon: "eat" },
  night: { label: "Nights out", icon: "music" },
  other: { label: "Sights", icon: "pin" },
};

/** The planner's words for places, as people say them. */
const KINDS: Record<string, [string, PlaceGroup]> = {
  temple: ["Temple", "worship"],
  church: ["Church", "worship"],
  museum: ["Museum", "history"],
  gallery: ["Gallery", "history"],
  palace: ["Palace", "history"],
  fort: ["Fort", "history"],
  monument: ["Monument", "history"],
  viewpoint: ["Viewpoint", "nature"],
  beach: ["Beach", "beach"],
  waterside: ["By the water", "nature"],
  waterfall: ["Waterfall", "nature"],
  park: ["Park", "nature"],
  wildlife: ["Wildlife", "nature"],
  island: ["Island", "nature"],
  cave: ["Caves", "history"],
  themepark: ["Theme park", "other"],
  market: ["Market", "market"],
  nightmarket: ["Night market", "market"],
  mall: ["Mall", "market"],
  bar: ["Bar", "night"],
  cafe: ["Café", "food"],
  restaurant: ["Restaurant", "food"],
  spa: ["Spa", "other"],
};

/** Read from the category and the name when the server didn't say. First match wins. */
const GUESSES: [RegExp, string][] = [
  [/\bbeach/, "beach"],
  [/\bfort\b/, "fort"],
  [/temple|mandir|mosque|masjid|dargah|gurudwara|worship|spiritual|jyotirling/, "temple"],
  [/church|cathedral|basilica/, "church"],
  [/palace|mahal|wada\b|haveli/, "palace"],
  [/museum/, "museum"],
  [/\bghat\b|lake|river|sangam/, "waterside"],
  [/falls|waterfall/, "waterfall"],
  [/market|bazaar|bazar|shopping/, "market"],
  [/park|garden|nature|hill|valley/, "park"],
  [/\bbar\b|pub|club|nightlife/, "bar"],
  [/cafe|café|coffee|bakery/, "cafe"],
  [/restaurant|food|dhaba|kitchen/, "restaurant"],
  [/histor|monument|chhatri|tomb/, "monument"],
];

export interface PlaceLook {
  /** "Beach", "Fort"… */
  label: string;
  group: PlaceGroup;
  icon: IconName;
}

export function placeLook({ kind, category, name = "" }: { kind?: string; category?: string; name?: string }): PlaceLook {
  const text = `${name} ${category ?? ""}`.toLowerCase();
  const key = kind ?? GUESSES.find(([p]) => p.test(text))?.[1] ?? "sight";
  const [label, group] = KINDS[key] ?? ["Sight", "other"];
  return { label, group, icon: PLACE_GROUPS[group].icon };
}

/** A saved place, with the extras the trip bundle knows (what kind it is, how long people stay). */
export type KnownPlace = Place & { kind?: string; minutes?: number };

export const lookOfPlace = (p: KnownPlace): PlaceLook => placeLook({ kind: p.kind, category: p.category, name: p.name });
