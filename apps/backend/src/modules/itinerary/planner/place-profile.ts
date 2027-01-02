import type { ItineraryStopType } from "@/modules/itinerary/types";
import type { Place } from "@/modules/places/types/place.types";
import type { TravelStyle } from "@/types";

/** What a place is, as far as planning a day goes: how long it takes and when it is at its best. */
export type PlaceKind =
  | "temple"
  | "church"
  | "museum"
  | "gallery"
  | "palace"
  | "fort"
  | "monument"
  | "viewpoint"
  | "beach"
  | "waterside"
  | "waterfall"
  | "park"
  | "wildlife"
  | "island"
  | "cave"
  | "themepark"
  | "market"
  | "nightmarket"
  | "mall"
  | "bar"
  | "cafe"
  | "restaurant"
  | "spa"
  | "sight";

export interface PlaceProfile {
  kind: PlaceKind;
  /** A sensible visit, in minutes, before the travel style is applied. */
  minutes: number;
  /** Arrival times (minutes since midnight) when it is at its best. Empty = any time. */
  best: [number, number][];
  /** How much being outside `best` matters, per minute. */
  weight: number;
  /** Never arrive before this: a night market at noon is an empty street. */
  earliest?: number;
  /** Worth being there as the sun goes down. */
  sunset?: boolean;
  /** Comes alive after dark, so it may run a little past the usual end of the day. */
  night?: boolean;
}

const h = (hours: number, minutes = 0) => hours * 60 + minutes;

const PROFILES: Record<PlaceKind, Omit<PlaceProfile, "kind">> = {
  temple: { minutes: 45, best: [[h(6, 30), h(11)], [h(17), h(19, 30)]], weight: 0.12 },
  church: { minutes: 45, best: [[h(9), h(16, 30)]], weight: 0.12 },
  museum: { minutes: 90, best: [[h(10), h(16)]], weight: 0.12 },
  gallery: { minutes: 45, best: [[h(10), h(17)]], weight: 0.12 },
  palace: { minutes: 90, best: [[h(9), h(15, 30)]], weight: 0.12 },
  fort: { minutes: 90, best: [[h(7, 30), h(11)], [h(15, 30), h(17, 30)]], weight: 0.15, sunset: true },
  monument: { minutes: 30, best: [], weight: 0 },
  viewpoint: { minutes: 45, best: [[h(6), h(9)], [h(16, 30), h(18, 30)]], weight: 0.3, sunset: true },
  beach: { minutes: 120, best: [[h(7), h(11)], [h(15, 30), h(18)]], weight: 0.2, sunset: true },
  waterside: { minutes: 60, best: [[h(7), h(10)], [h(16, 30), h(19)]], weight: 0.2, sunset: true },
  waterfall: { minutes: 90, best: [[h(8), h(14, 30)]], weight: 0.25 },
  park: { minutes: 60, best: [[h(7), h(11)], [h(15, 30), h(18)]], weight: 0.15 },
  wildlife: { minutes: 240, best: [[h(6), h(9)]], weight: 0.4 },
  island: { minutes: 180, best: [[h(8), h(12)]], weight: 0.25 },
  cave: { minutes: 75, best: [[h(9), h(15)]], weight: 0.15 },
  themepark: { minutes: 240, best: [[h(10), h(12)]], weight: 0.3 },
  market: { minutes: 75, best: [[h(16), h(20)]], weight: 0.25 },
  nightmarket: { minutes: 90, best: [[h(20), h(22)]], weight: 1.5, earliest: h(19, 30), night: true },
  mall: { minutes: 75, best: [[h(12), h(20)]], weight: 0.1 },
  bar: { minutes: 90, best: [[h(20), h(22)]], weight: 1.5, earliest: h(19), night: true },
  cafe: { minutes: 45, best: [[h(8), h(18)]], weight: 0.15 },
  restaurant: { minutes: 60, best: [], weight: 0 },
  spa: { minutes: 90, best: [[h(11), h(18)]], weight: 0.1 },
  sight: { minutes: 60, best: [[h(8), h(18)]], weight: 0.12 },
};

/** Google place types, most telling first. */
const BY_TYPE: Record<string, PlaceKind> = {
  night_club: "bar",
  bar: "bar",
  pub: "bar",
  wine_bar: "bar",
  beach: "beach",
  hindu_temple: "temple",
  mosque: "temple",
  synagogue: "temple",
  buddhist_temple: "temple",
  place_of_worship: "temple",
  church: "church",
  museum: "museum",
  art_gallery: "gallery",
  cultural_center: "gallery",
  fort: "fort",
  castle: "fort",
  palace: "palace",
  observation_deck: "viewpoint",
  scenic_spot: "viewpoint",
  lake: "waterside",
  marina: "waterside",
  waterfall: "waterfall",
  national_park: "wildlife",
  wildlife_park: "wildlife",
  wildlife_refuge: "wildlife",
  zoo: "wildlife",
  aquarium: "museum",
  island: "island",
  amusement_park: "themepark",
  water_park: "themepark",
  garden: "park",
  botanical_garden: "park",
  park: "park",
  monument: "monument",
  sculpture: "monument",
  shopping_mall: "mall",
  market: "market",
  flea_market: "market",
  spa: "spa",
  cafe: "cafe",
  coffee_shop: "cafe",
  bakery: "cafe",
  restaurant: "restaurant",
};

/** Names say what a place is far more often than its type does ("tourist_attraction"). */
const BY_NAME: [RegExp, PlaceKind][] = [
  [/\bnight\s+(food\s+)?(market|bazaar|street)|\bsarafa\b|khau\s*gall?i/i, "nightmarket"],
  [/\b(sunset|sunrise)\s+point\b|\bview\s*point\b|\bviewpoint\b|\blookout\b|\bcliffs?\b/i, "viewpoint"],
  [/\b(water)?falls\b|\bwaterfall\b/i, "waterfall"],
  [/\bghats?\b|\blake\b|\bsarovar\b|\bpromenade\b|\bsangam\b|\btalab\b|\bsagar\b(?!.*(temple|mandir))/i, "waterside"],
  [/\bbeach\b/i, "beach"],
  [/\bmandir\b|\btemple\b|\bjyotirlinga\b|\bgurudwara\b|\bgurdwara\b|\bmasjid\b|\bmosque\b|\bdargah\b|\bshaktipeeth\b|\bmonastery\b|\bstupa\b/i, "temple"],
  [/\bchurch\b|\bcathedral\b|\bbasilica\b|\bchapel\b/i, "church"],
  [/\bmuseum\b/i, "museum"],
  [/\bfort\b|\bqila\b|\bkila\b|\bcastle\b/i, "fort"],
  [/\bpalace\b|\bmahal\b|\bhaveli\b/i, "palace"],
  [/\bcaves?\b/i, "cave"],
  [/\bisland\b/i, "island"],
  [/\b(national\s+park|sanctuary|tiger\s+reserve|safari|zoo)\b/i, "wildlife"],
  [/\bbazaa?r\b|\bmarket\b|\bhaat\b|\bchowk\b/i, "market"],
  [/\bchhatri\b|\bgate(way)?\b|\bmemorial\b|\bstatue\b|\bstep\s*well\b|\bbaori\b|\bbaoli\b|\btomb\b/i, "monument"],
  [/\bgarden\b|\bbagh\b(?!.*palace)|\bpark\b/i, "park"],
];

const BY_CATEGORY: Record<string, PlaceKind> = {
  Temples: "temple",
  Spiritual: "temple",
  Museums: "museum",
  Forts: "fort",
  Lakes: "waterside",
  Nature: "park",
  Shopping: "market",
  Cafes: "cafe",
  Food: "restaurant",
};

type Profileable = Pick<Place, "name" | "category" | "subCategory" | "tags" | "userRatingCount" | "access">;

export function placeKind(place: Profileable, stopType?: ItineraryStopType): PlaceKind {
  const primary = place.subCategory ? BY_TYPE[place.subCategory] : undefined;
  // A restaurant called "Beach Shack" is a restaurant; a "tourist attraction" called one is a beach.
  if (primary && ["restaurant", "cafe", "bar", "mall", "spa", "museum"].includes(primary)) return primary;
  if (place.subCategory?.endsWith("_restaurant")) return "restaurant";
  for (const [pattern, kind] of BY_NAME) if (pattern.test(place.name)) return kind;
  if (primary) return primary;
  for (const tag of place.tags ?? []) if (BY_TYPE[tag]) return BY_TYPE[tag];
  if (stopType === "market") return "market";
  if (stopType === "food") return "restaurant";
  return BY_CATEGORY[place.category] ?? "sight";
}

export function placeProfile(place: Profileable, stopType?: ItineraryStopType): PlaceProfile {
  const kind = placeKind(place, stopType);
  const usual = PROFILES[kind];
  if (!noRoad(place)) return { kind, ...usual };
  // The way back is a boat or a path, so it's for the day and not for sunset.
  const day = usual.best.filter(([from]) => from < h(14)).map(([from, to]): [number, number] => [from, Math.min(to, h(14))]);
  return { kind, ...usual, best: day.length ? day : [[h(8), h(14)]], weight: Math.max(usual.weight, 0.2), sunset: undefined };
}

/** True when a car can't take you there. */
export const noRoad = (place: Pick<Place, "access"> | undefined): boolean => place?.access?.by === "walk" || place?.access?.by === "boat";

const STYLE_FACTOR: Record<string, number> = { Relaxed: 1.25, "Fast Paced": 0.8 };

/** Every place used to be cached with a flat 90 minutes; only a different number was ever chosen. */
const UNSET_DURATION = 90;

/** How long to stay, in whole quarter hours. */
export function visitMinutes(
  place: Profileable & Pick<Place, "averageVisitDurationMinutes">,
  stopType: ItineraryStopType | undefined,
  travelStyle: TravelStyle,
): number {
  const chosen = place.averageVisitDurationMinutes;
  let minutes = chosen && chosen !== UNSET_DURATION ? chosen : placeProfile(place, stopType).minutes;
  // Somewhere everybody goes has queues and more to see.
  if ((place.userRatingCount ?? 0) >= 30_000) minutes *= 1.25;
  minutes *= STYLE_FACTOR[travelStyle] ?? 1;
  return Math.max(30, Math.round(minutes / 15) * 15);
}

/** Minutes an arrival at `at` is from the place's best time (0 = inside it). */
export function minutesFromBest(profile: PlaceProfile, at: number): number {
  if (profile.best.length === 0) return 0;
  return Math.min(...profile.best.map(([from, to]) => (at < from ? from - at : at > to ? at - to : 0)));
}
