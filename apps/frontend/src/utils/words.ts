/** Times, dates, amounts and names the way people say them. The phone app says them the same way. */

/** Minutes from midnight for "09:30"; null when it isn't a time. */
export function minutesOf(hhmm: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** "09:30" for 570. Past midnight wraps round. */
export function hhmm(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "6:25 pm" for 1105 minutes, "9 am" on the hour; short leaves out am/pm. */
export function clock(minutes: number, short = false): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const hour = h % 12 || 12;
  const time = rest ? `${hour}:${String(rest).padStart(2, "0")}` : `${hour}`;
  return short ? time : `${time} ${h < 12 ? "am" : "pm"}`;
}

/** "6:25 pm" for "18:25"; empty when it isn't a time. */
export function clockOf(time: string | null | undefined): string {
  const m = minutesOf(time);
  return m === null ? "" : clock(m);
}

/** "9:00", always with minutes, for a column of times. */
export function clockDigits(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`;
}

export const ampm = (minutes: number): "am" | "pm" => (((minutes % 1440) + 1440) % 1440 < 720 ? "am" : "pm");

/** "2 h 45 min", "45 min". */
export function spell(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** "8.4 km", "37 km". */
export const kmWords = (km: number): string => (km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A calendar date with no time zone in it. */
function dateOf(ymd: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? "");
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

/** "23 to 28 January", "30 January to 3 February", "24 January" for one day. */
export function spanWords(from: string, to: string): string {
  const a = dateOf(from);
  const b = dateOf(to);
  if (!a || !b) return "";
  const end = `${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`;
  if (a.getTime() === b.getTime()) return end;
  const sameMonth = a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear();
  return sameMonth ? `${a.getUTCDate()} to ${end}` : `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} to ${end}`;
}

/** "Done in October", with the year when it isn't this one. */
export function doneIn(end: string, today: string): string {
  const d = dateOf(end);
  if (!d) return "Done";
  return `Done in ${MONTHS[d.getUTCMonth()]}${today.startsWith(String(d.getUTCFullYear())) ? "" : ` ${d.getUTCFullYear()}`}`;
}

/** "23 JAN", as stamped in a passport. */
export const stampDate = (ymd: string): string => {
  const d = dateOf(ymd);
  return d ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3).toUpperCase()}` : "";
};

/** "Sat 23". */
export function dayWords(ymd: string): string {
  const d = dateOf(ymd);
  return d ? `${WEEKDAYS[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()}` : "";
}

/** "Saturday 23 January". */
export function longDay(ymd: string): string {
  const d = dateOf(ymd);
  return d ? `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` : "";
}

/** "Saturday". */
export function weekday(ymd: string): string {
  const d = dateOf(ymd);
  return d ? WEEKDAYS[d.getUTCDay()] : "";
}

/** 23 for "2027-01-23". */
export const dateNumber = (ymd: string): number => dateOf(ymd)?.getUTCDate() ?? 0;

/** Today as the traveller's own calendar has it. */
export function todayYmd(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Whole days from one date to another. */
export function daysBetween(from: string, to: string): number {
  const a = dateOf(from);
  const b = dateOf(to);
  return a && b ? Math.round((b.getTime() - a.getTime()) / 86_400_000) : 0;
}

/** "one", "two"… up to nine, then figures: "five of you". */
export const countWord = (n: number): string =>
  n > 0 && n < 10 ? ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][n] : `${n}`;

/** "1 stop", "3 stops". */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** "Meera, Dev and Ira". */
export function listWords(names: string[]): string {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** A name short enough for a title: "Lal Bagh Palace, Indore" is "Lal Bagh Palace". */
export function shortName(name: string): string {
  const cut = name.split(/\s*[,|(]\s*|\s+[-–—:]\s+/)[0].trim();
  return cut.length < 3 ? name.trim() : cut;
}

/** First word of a person's name. */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? "";

/** "just now", "5 min ago", "3 h ago", "2 d ago". */
export function ago(iso: string): string {
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  if (!Number.isFinite(min)) return "";
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  return min < 1440 ? `${Math.floor(min / 60)} h ago` : `${Math.floor(min / 1440)} d ago`;
}
