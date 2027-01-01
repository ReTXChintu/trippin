import type { IconName } from "@/components/ui/icons";
import type { PlanReview } from "@/modules/itinerary/types";
import type { Trip } from "@/modules/trips/types/trip.types";
import { getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import { getEffectiveLegs } from "@/modules/trips/utils/trip-leg.utils";
import { countWord, dayWords, daysBetween, listWords, plural } from "@/utils/words";

/** Something worth doing about a trip before it starts, worked out from the trip itself. */
export interface Nudge {
  icon: IconName;
  title: string;
  sub: string;
  to: string;
}

const big = (n: number) => countWord(n).replace(/^./, (c) => c.toUpperCase());

/** What is still open on a trip, the most useful first. `review` is what the server thinks of the plan. */
export function nudgesFor(trip: Trip, today: string, review?: PlanReview | null): Nudge[] {
  const home = `/trips/${trip.id}`;
  const out: Nudge[] = [];
  const legs = getEffectiveLegs(trip);
  const hasPlan = review ? review.days.length > 0 : trip.planInfo?.hasPlan;

  const bare = legs.filter((l) => l.selectedPlaceIds.length === 0);
  if (!hasPlan && bare.length > 0) out.push({ icon: "heart", title: bare.length === 1 ? `Pick places in ${bare[0].name || bare[0].baseCity}` : "Pick some places", sub: "Your days are made from what you like", to: `${home}?tab=places` });
  if (hasPlan === false) out.push({ icon: "route", title: "No day plan yet", sub: "Make one and every day gets its stops and times", to: home });

  const checks = review?.checks.filter((c) => c.level !== "note") ?? [];
  if (checks.length > 0) out.push({ icon: "warn", title: `${big(checks.length)} ${checks.length === 1 ? "thing" : "things"} to look at in the plan`, sub: checks[0].title, to: checks.every((c) => c.dayNumber && c.dayNumber === checks[0].dayNumber) ? `${home}?day=${checks[0].dayNumber}` : home });

  const open = legs.map((l) => ({ name: l.name || l.baseCity, nights: getUncoveredNights(l).filter((d) => d >= today) })).filter((l) => l.nights.length > 0);
  if (open.length === 1) out.push({ icon: "bed", title: `No stay in ${open[0].name} yet`, sub: `${plural(open[0].nights.length, "night")} from ${dayWords(open[0].nights[0])}`, to: `${home}?tab=booked` });
  else if (open.length > 1) out.push({ icon: "bed", title: `${big(open.length)} towns still need a stay`, sub: listWords(open.map((l) => l.name)), to: `${home}?tab=booked` });

  const booked = new Set(trip.bookings.map((b) => b.transferId));
  const rides = trip.transfers.filter((t) => !booked.has(t.id) && t.date.slice(0, 10) >= today);
  if (rides.length > 0) out.push({ icon: "ticket", title: rides.length === 1 ? "No ticket between towns yet" : `${big(rides.length)} rides without a ticket`, sub: `The first is on ${dayWords(rides[0].date)}`, to: `${home}?tab=booked` });

  const todo = trip.checklist.filter((c) => !c.done);
  if (todo.length > 0) out.push({ icon: "bag", title: `${big(todo.length)} ${todo.length === 1 ? "thing" : "things"} left on your list`, sub: todo.slice(0, 2).map((c) => c.text).join(", "), to: `${home}?tab=pack` });
  if (trip.people?.length === 1) out.push({ icon: "crew", title: "Going with someone?", sub: "Send them a link and plan it together", to: `${home}?tab=crew` });
  return out;
}

/** Over: past its last day, or put away. */
export const isOver = (t: Trip, today: string): boolean => t.endDate.slice(0, 10) < today || t.status === "completed" || t.status === "archived";

/** What the milestone says: days to go, or which day of the trip it is. */
export function countdown(t: Trip, today: string): { top: string; n: number; unit: string; said: string } {
  const left = daysBetween(today, t.startDate);
  if (left > 0) return { top: t.destinationCity || "Trip", n: left, unit: left === 1 ? "day" : "days", said: left === 1 ? "Starts tomorrow" : `Starts in ${left} days` };
  const total = daysBetween(t.startDate, t.endDate) + 1;
  return { top: "Day", n: 1 - left, unit: `of ${total}`, said: `Day ${1 - left} of ${total}` };
}
