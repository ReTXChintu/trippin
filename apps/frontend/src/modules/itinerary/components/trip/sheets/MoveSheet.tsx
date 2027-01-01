import { useState } from "react";
import { Sheet } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { useFitsQuery } from "@/modules/itinerary/hooks/useItinerary";
import type { DayFit } from "@/modules/itinerary/types";
import { dayWords, shortName, weekday } from "@/utils/words";
import { usePlan } from "../usePlan";
import { FitList, Wait } from "./parts";

/** "Move Chapora Fort": every other day, best first, with what it would do to that day. */
export function MoveSheet({ stopId }: { stopId: string }) {
  const { trip, find, act, whenOf, openSheet } = usePlan();
  const at = find(stopId);
  const { data, error, isLoading, refetch } = useFitsQuery(trip.id, { stopId });
  const [saving, setSaving] = useState<number | null>(null);
  const close = () => openSheet(null);
  if (!at) return null;
  const { stop, day } = at;
  const fits = data?.ideas[0]?.fits ?? [];
  const name = shortName(stop.placeName);

  const pick = async (f: DayFit) => {
    setSaving(f.dayNumber);
    const ok = await act(
      { action: "moveStop", stopId, fromDayNumber: day.dayNumber, toDayNumber: f.dayNumber, targetIndex: f.index },
      { tell: (a) => `${name} moved to ${whenOf(a, { stopId, placeId: stop.placeId }) ?? dayWords(f.date)}` },
    );
    if (ok) close();
    else setSaving(null);
  };

  return (
    <Sheet
      isOpen
      onClose={close}
      onBack={() => openSheet({ t: "stop", stopId })}
      title={`Move ${name}`}
      sub={
        isLoading
          ? "Looking at every other day"
          : error
            ? undefined
            : fits.length === 0
              ? "There’s no other day to move it to"
              : fits.some((f) => f.verdict !== "no")
                ? "Best day first. Trippin picks the right time."
                : `${weekday(day.date)} is already the best day for it. You can still move it.`
      }
    >
      {isLoading ? <Wait label="Trying it on every day" /> : error ? <Wait label="" error={getApiErrorMessage(error)} retry={() => void refetch()} /> : <FitList fits={fits} saving={saving} onPick={(f) => void pick(f)} />}
    </Sheet>
  );
}
