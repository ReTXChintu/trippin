import { notify, say, type Note, type NoteText } from "@/modules/notifications/services/notify.service";
import { UserRepository } from "@/repositories/user.repository";
import type { Trip } from "@/modules/trips/types/trip.types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "20–26 Dec 2026", "28 Dec 2026 – 3 Jan 2027", from ISO dates. */
export function dateRange(startIso: string, endIso: string): string {
  const [sy, sm, sd] = startIso.slice(0, 10).split("-").map(Number);
  const [ey, em, ed] = endIso.slice(0, 10).split("-").map(Number);
  const full = (y: number, m: number, d: number) => `${d} ${MONTHS[m - 1]} ${y}`;
  if (sy === ey && sm === em) return sd === ed ? full(ey, em, ed) : `${sd}–${full(ey, em, ed)}`;
  if (sy === ey) return `${sd} ${MONTHS[sm - 1]} – ${full(ey, em, ed)}`;
  return `${full(sy, sm, sd)} – ${full(ey, em, ed)}`;
}

/** What changed about the trip's name or dates; null when neither did. */
export function tripChange(
  before: Pick<Trip, "title" | "startDate" | "endDate">,
  after: Pick<Trip, "title" | "startDate" | "endDate">,
  actorName: string,
): Note | null {
  const renamed = before.title.trim() !== after.title.trim();
  const moved = before.startDate.slice(0, 10) !== after.startDate.slice(0, 10) || before.endDate.slice(0, 10) !== after.endDate.slice(0, 10);
  const dates = dateRange(after.startDate, after.endDate);
  if (!renamed && !moved) return null;
  return { type: "trip_changed", who: actorName, trip: after.title, before: renamed ? before.title : undefined, dates: moved ? dates : undefined };
}

/** The same, said plainly. */
export function tripChangeNote(before: Parameters<typeof tripChange>[0], after: Parameters<typeof tripChange>[1], actorName: string): NoteText | null {
  const note = tripChange(before, after, actorName);
  return note && say(note, "coach");
}

/** Tells everyone on the trip but whoever changed it (in the app, and on their phones). Never throws. */
export async function notifyTripChanged(before: Trip, after: Trip, actorId: string): Promise<void> {
  try {
    const actor = await UserRepository.findById(actorId);
    const note = tripChange(before, after, actor?.name ?? "Someone");
    if (!note) return;
    const people = new Set([after.userId, ...after.memberIds]);
    people.delete(actorId);
    for (const userId of people) {
      await notify(userId, note, after.id);
    }
  } catch (err) {
    console.error(`[notify] couldn't tell trip ${after.id}'s people about a change:`, err);
  }
}
