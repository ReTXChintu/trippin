import type { Coordinates } from "@/utils/geo";

/** Countries with one clock that never changes, or changes in a way `Intl` knows. */
const ZONES: Record<string, string> = {
  india: "Asia/Kolkata",
  "sri lanka": "Asia/Colombo",
  nepal: "Asia/Kathmandu",
  bhutan: "Asia/Thimphu",
  bangladesh: "Asia/Dhaka",
  maldives: "Indian/Maldives",
  thailand: "Asia/Bangkok",
  vietnam: "Asia/Ho_Chi_Minh",
  cambodia: "Asia/Phnom_Penh",
  laos: "Asia/Vientiane",
  singapore: "Asia/Singapore",
  malaysia: "Asia/Kuala_Lumpur",
  philippines: "Asia/Manila",
  japan: "Asia/Tokyo",
  "south korea": "Asia/Seoul",
  china: "Asia/Shanghai",
  "hong kong": "Asia/Hong_Kong",
  taiwan: "Asia/Taipei",
  "united arab emirates": "Asia/Dubai",
  uae: "Asia/Dubai",
  oman: "Asia/Muscat",
  qatar: "Asia/Qatar",
  "saudi arabia": "Asia/Riyadh",
  turkey: "Europe/Istanbul",
  egypt: "Africa/Cairo",
  "united kingdom": "Europe/London",
  ireland: "Europe/Dublin",
  france: "Europe/Paris",
  germany: "Europe/Berlin",
  italy: "Europe/Rome",
  spain: "Europe/Madrid",
  switzerland: "Europe/Zurich",
  austria: "Europe/Vienna",
  netherlands: "Europe/Amsterdam",
  belgium: "Europe/Brussels",
  greece: "Europe/Athens",
  "czech republic": "Europe/Prague",
  czechia: "Europe/Prague",
  "new zealand": "Pacific/Auckland",
};

const offsets = new Map<string, number>();

function offsetMinutes(date: string, at: Coordinates, country?: string): number {
  const zone = ZONES[(country ?? "").trim().toLowerCase()];
  if (!zone) return Math.round(at.lng / 15) * 60;
  // Asking for a time zone is slow, and a plan asks for the same few days thousands of times.
  const key = zone + date.slice(0, 10);
  const known = offsets.get(key);
  if (known !== undefined) return known;
  const noon = new Date(`${date.slice(0, 10)}T12:00:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(noon)
      .map((p) => [p.type, Number(p.value)]),
  );
  const offset = Math.round((Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - noon.getTime()) / 60_000);
  if (offsets.size > 2000) offsets.clear();
  offsets.set(key, offset);
  return offset;
}

/** Today's date where the trip is, not where the server is. */
export function localDate(at: Coordinates | undefined, country?: string, now = new Date()): string {
  const today = now.toISOString().slice(0, 10);
  const offset = at || ZONES[(country ?? "").trim().toLowerCase()] ? offsetMinutes(today, at ?? { lat: 0, lng: 0 }, country) : 0;
  return new Date(now.getTime() + offset * 60_000).toISOString().slice(0, 10);
}

export interface SunTimes {
  sunrise: number;
  sunset: number;
}

/** Sunrise and sunset on the local clock, in minutes since midnight (NOAA's short formula, good to a
 * minute or two). Null where the sun doesn't rise or set that day. */
export function sunTimes(date: string, at: Coordinates, country?: string): SunTimes | null {
  const day = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  const dayOfYear = Math.floor((day.getTime() - Date.UTC(day.getUTCFullYear(), 0, 0)) / 86_400_000);
  const g = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const equation =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const declination =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const rad = Math.PI / 180;
  const cosHour =
    Math.cos(90.833 * rad) / (Math.cos(at.lat * rad) * Math.cos(declination)) - Math.tan(at.lat * rad) * Math.tan(declination);
  if (cosHour < -1 || cosHour > 1) return null;
  const hour = Math.acos(cosHour) / rad;
  const offset = offsetMinutes(date, at, country);
  const local = (sign: number) => Math.round(720 - 4 * (at.lng + sign * hour) - equation + offset);
  return { sunrise: local(1), sunset: local(-1) };
}
