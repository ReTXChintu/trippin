import type { Plan } from "@/modules/itinerary/components/trip/usePlan";
import { takesStops } from "@/modules/itinerary/utils/timeline";
import { getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import type { AskAbout } from "@/store/askStore";
import { shortName, spell, weekday } from "@/utils/words";

const unique = (list: (string | false | null | undefined)[], most = 4) => [...new Set(list.filter((x): x is string => Boolean(x)))].slice(0, most);

/** Questions worth asking about what is on the screen right now. */
export function questionsFor(plan: Plan | null, at: { about: AskAbout | null; day: number | null; choosing: boolean; side?: string; path: string }): string[] {
  if (!plan) {
    if (at.path.startsWith("/trips/new")) return ["Help me choose where to go", "How many days do I need?", "When is the best time to go?"];
    if (/\/today/.test(at.path)) return ["What’s next?", "We’re running late. What can we skip?", "Where should we eat now?"];
    return ["Which trip is next?", "What is left to do for it?", "How do I plan a trip here?"];
  }
  const { days, legs, trip, canEdit, reviewOf } = plan;
  const planned = days.some((d) => d.stops.length > 0);

  if (at.about?.placeId) {
    const name = shortName(at.about.name);
    const on = plan.onPlan.get(at.about.placeId);
    return unique([`Is ${name} worth it?`, on ? `Is Day ${on.day.dayNumber} the best day for ${name}?` : `Which day is best for ${name}?`, `What is near ${name}?`, on && canEdit && `What could we do instead of ${name}?`]);
  }

  const n = at.about?.day ?? at.day;
  const day = n ? days.find((d) => d.dayNumber === n) : undefined;
  if (n && (!day || !day.stops.length)) return [`What should we do on Day ${n}?`, "Which of our places fit on it?"];
  if (day) {
    const review = reviewOf(day.dayNumber);
    const gap = [...(review?.gaps ?? [])].sort((a, b) => b.minutes - a.minutes)[0];
    const trouble = review && (review.verdict === "Too much" || review.verdict === "Full" || review.issues.some((i) => i.level !== "note"));
    return unique([`How does Day ${day.dayNumber} look?`, trouble && canEdit && `Fix Day ${day.dayNumber}`, gap && takesStops(day) && `What fits in the ${spell(gap.minutes)} that are free?`, `Where should we eat on ${weekday(day.date)}?`, canEdit && `Make Day ${day.dayNumber} easier`]);
  }

  if (at.side === "pack") return unique([canEdit && "What should we pack?", "What are we forgetting?", "Will it rain?"]);
  if (at.side === "booked") return ["What is left to book?", "Are we within the budget?", "Who owes who?"];
  const town = legs[0]?.name || trip.destinationCity;
  if (at.choosing || !planned) return unique([`What should we not miss in ${town}?`, "Which of our places should we drop?", "What is missing from our list?", !planned && "How many places fit in a day?"]);

  const worst = days.find((d) => (reviewOf(d.dayNumber)?.issues ?? []).some((i) => i.level === "bad")) ?? days.find((d) => reviewOf(d.dayNumber)?.verdict === "Too much");
  const bare = legs.flatMap((l) => getUncoveredNights(l))[0];
  return unique(["How does the whole trip look?", worst && canEdit && `Fix Day ${worst.dayNumber}`, bare && `Where should we sleep on ${weekday(bare)}?`, "What would you change?", "Which day is the hardest?"]);
}
