import { useCallback, useState } from "react";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { getFits } from "@/modules/itinerary/api/itinerary.api";
import { useIdeasQuery } from "@/modules/itinerary/hooks/useItinerary";
import { shortName } from "@/utils/words";
import { bestFit } from "./best-fit";
import { usePlan } from "./usePlan";

/** Puts a place on its best day and says where it went. When no day has room it says so and opens
 * the place, which lists every day. `busy` is the place on its way. */
export function usePutOnDay() {
  const { trip, canEdit, days, act, whenOf, openSheet } = usePlan();
  const say = useSay();
  const { data } = useIdeasQuery(trip.id, canEdit && days.length > 0);
  const [busy, setBusy] = useState<string | null>(null);
  const put = useCallback(
    async (placeId: string, fullName: string) => {
      const name = shortName(fullName);
      setBusy(placeId);
      try {
        const idea = data?.ideas.find((i) => i.placeId === placeId) ?? (await getFits(trip.id, { placeId })).ideas[0];
        const best = idea && bestFit(idea);
        if (!best) {
          say(`No day has room for ${name} yet`, { tone: "bad" });
          openSheet({ t: "place", placeId });
          return;
        }
        await act({ action: "movePlaceToDay", placeId, toDayNumber: best.dayNumber, targetIndex: best.index }, { tell: (a) => `${name} is on ${whenOf(a, { placeId }) ?? "the plan"}` });
      } catch (err) {
        say(getApiErrorMessage(err), { tone: "bad" });
      } finally {
        setBusy(null);
      }
    },
    [data, trip.id, act, whenOf, openSheet, say],
  );
  return { put, busy };
}
