import { Box, Grid } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import type { IconName } from "@/components/ui/icons";
import { Chip, Disc, FitTag, Sheet, Sub, Tag } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { useFitsQuery, useMealSuggestionsQuery } from "@/modules/itinerary/hooks/useItinerary";
import { isMeal, isMealSlot, mealLabel } from "@/modules/itinerary/utils/timeline";
import { placeLook } from "@/modules/places/utils/place-look";
import { clockOf, kmWords, shortName } from "@/utils/words";
import { usePlan } from "../usePlan";
import { Choice, RowPhoto, Wait, fitLine } from "./parts";

interface Option {
  id: string;
  name: string;
  line: string;
  photo?: string;
  icon: IconName;
  tag?: ReactNode;
  saved?: boolean;
}

/** "Instead of Chapora Fort": places close by that fit the same part of the day. For a meal, the
 * restaurants near it that are open then, and the ones you saved. */
export function SwapSheet({ stopId }: { stopId: string }) {
  const { trip, find, act, openSheet, places, photo } = usePlan();
  const at = find(stopId);
  const meal = Boolean(at && isMeal(at.stop));
  const meals = useMealSuggestionsQuery(trip.id, at?.day.dayNumber ?? 0, stopId, meal);
  const instead = useFitsQuery(trip.id, { insteadOf: stopId }, Boolean(at) && !meal);
  const [saving, setSaving] = useState<string | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const close = () => openSheet(null);
  if (!at) return null;
  const { stop, day } = at;
  const slot = isMealSlot(stop);
  const asked = meal ? meals : instead;

  const options: Option[] = meal
    ? (meals.data?.suggestions ?? [])
        .filter((m) => m.googlePlaceId !== stop.placeId)
        .map((m) => ({
          id: m.googlePlaceId,
          name: m.name,
          line: [m.cuisine, m.rating && `${m.rating.toFixed(1)} on Google`, m.priceLevel, m.walkMinutes !== undefined && m.walkMinutes <= 15 ? `${Math.max(1, Math.round(m.walkMinutes))} min on foot` : m.distanceKm !== undefined ? `${kmWords(m.distanceKm)} away` : null].filter(Boolean).join(", "),
          photo: m.photoUrl ?? photo(m.googlePlaceId, 160),
          icon: "eat",
          tag: m.openAtMealTime === null ? undefined : <Tag tone={m.openAtMealTime ? "good" : "bad"}>{m.openAtMealTime ? "Open then" : "Shut then"}</Tag>,
          saved: m.source === "saved",
        }))
    : (instead.data?.ideas ?? []).map((i) => ({
        id: i.placeId,
        name: i.name,
        line: i.fits[0] ? fitLine(i.fits[0]) : (i.reason ?? ""),
        photo: photo(i.placeId, 160),
        icon: placeLook({ kind: places.get(i.placeId)?.kind, category: i.category, name: i.name }).icon,
        tag: i.fits[0] && <FitTag verdict={i.fits[0].verdict} />,
      }));
  const anySaved = options.some((o) => o.saved);
  const shown = savedOnly ? options.filter((o) => o.saved) : options;

  const send = async (id: string, body: Record<string, unknown> & { action: string }, said: string) => {
    setSaving(id);
    if (await act({ ...body, dayNumber: day.dayNumber, stopId }, { said })) close();
    else setSaving(null);
  };
  const use = (o: Option) =>
    send(o.id, { action: meal ? "updateMealSlot" : "swapStop", placeId: o.id }, slot ? `${shortName(o.name)} for ${mealLabel(stop).toLowerCase()}` : `${shortName(o.name)} replaces ${shortName(stop.placeName)}`);
  const free = () =>
    meal
      ? send("free", { action: "updateMealSlot", clearPlace: true }, `${mealLabel(stop)} is open. Eat wherever looks good`)
      : send("free", { action: "removeStop" }, `${shortName(stop.placeName)} is back in your ideas`);

  return (
    <Sheet
      isOpen
      onClose={close}
      onBack={slot ? undefined : () => openSheet({ t: "stop", stopId })}
      title={slot ? `Where’s ${mealLabel(stop).toLowerCase()}?` : `Instead of ${shortName(stop.placeName)}`}
      sub={meal ? `Close to where you are around ${clockOf(stop.arrivalTime)}` : "Same part of the day, close by"}
    >
      <Grid gap="10px">
        {anySaved && (
          <Box display="flex" gap="8px">
            <Chip on={!savedOnly} onClick={() => setSavedOnly(false)}>
              All of them
            </Chip>
            <Chip on={savedOnly} icon="heart" onClick={() => setSavedOnly(true)}>
              Saved by you
            </Chip>
          </Box>
        )}
        {asked.isLoading ? (
          <Wait label={meal ? "Looking for tables nearby" : "Looking for something that fits"} />
        ) : asked.error ? (
          <Wait label="" error={getApiErrorMessage(asked.error)} retry={() => void asked.refetch()} />
        ) : shown.length === 0 ? (
          <Sub fontSize="14px">{meal ? "Nothing found close by. Leave it open and see what’s there." : "Nothing else nearby fits this part of the day."}</Sub>
        ) : (
          shown.map((o) => <Choice key={o.id} lead={<RowPhoto src={o.photo} icon={o.icon} />} title={shortName(o.name)} sub={o.line} tag={o.tag} busy={saving === o.id} onClick={saving ? undefined : () => void use(o)} />)
        )}
        {slot ? (
          <Choice lead={<Disc icon="clock" size={58} borderRadius="14px" />} title="Eat earlier or later" sub="Set another time" onClick={saving ? undefined : () => openSheet({ t: "time", stopId })} />
        ) : (
          <Choice lead={<Disc icon="clock" size={58} borderRadius="14px" />} title="Leave it free" sub={meal ? "Keep the time, pick a place on the day" : "Keep the gap and decide on the day"} busy={saving === "free"} onClick={saving ? undefined : () => void free()} />
        )}
        {slot && (
          <Choice
            lead={<Disc icon="trash" size={58} borderRadius="14px" color="crit" />}
            title={`No ${mealLabel(stop).toLowerCase()} on this day`}
            sub="Take it off the plan"
            busy={saving === "off"}
            onClick={saving ? undefined : () => void send("off", { action: "removeStop" }, `${mealLabel(stop)} is off the plan`)}
          />
        )}
      </Grid>
    </Sheet>
  );
}
