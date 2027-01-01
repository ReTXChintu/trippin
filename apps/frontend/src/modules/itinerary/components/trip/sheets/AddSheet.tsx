import { Flex, FormControl, FormLabel, Grid, Input } from "@chakra-ui/react";
import { useState, type FormEvent } from "react";
import { Disc, FitTag, IconBtn, Sheet, Sub, Tag, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { useIdeasQuery } from "@/modules/itinerary/hooks/useItinerary";
import type { FitVerdict } from "@/modules/itinerary/types";
import { stopTitle } from "@/modules/itinerary/utils/timeline";
import { useSearchPlaces } from "@/modules/places/hooks/usePlaces";
import { placeLook } from "@/modules/places/utils/place-look";
import { clockOf, minutesOf, shortName, spell, weekday } from "@/utils/words";
import { usePlan } from "../usePlan";
import { Choice, RowPhoto, Wait, fitLine } from "./parts";

const ORDER: FitVerdict[] = ["yes", "tight", "no"];

/** "Add to Saturday": ideas that fit this day best, a search for anything else, what's booked for
 * that day, and a way to add something of your own. A slot puts it between two stops; without one,
 * Trippin finds the best place in the day. */
export function AddSheet({ day: dayNumber, slot, beforeId, afterId }: { day: number; slot?: number; beforeId?: string; afterId?: string }) {
  const { trip, days, legOf, bedOf, naming, find, act, whenOf, openSheet, places, photo, onPlan } = usePlan();
  const say = useSay();
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const ideas = useIdeasQuery(trip.id);
  const search = useSearchPlaces();
  const day = days.find((d) => d.dayNumber === dayNumber);
  const close = () => openSheet(null);
  if (!day) return null;
  const before = beforeId ? find(beforeId)?.stop : undefined;
  const after = afterId ? find(afterId)?.stop : undefined;

  const fits = (ideas.data?.ideas ?? [])
    .flatMap((idea) => idea.fits.filter((f) => f.dayNumber === dayNumber && f.verdict !== "no").map((fit) => ({ idea, fit })))
    .sort((a, b) => ORDER.indexOf(a.fit.verdict) - ORDER.indexOf(b.fit.verdict) || a.fit.addMinutes - b.fit.addMinutes)
    .slice(0, 8);
  // Bookings with a time on this day that aren't in it yet.
  const booked = trip.bookings.filter((b) => b.startDate === day.date && b.startTime && !b.transferId && !day.stops.some((s) => s.placeName === b.title));

  const findPlaces = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 3) return say("Type at least three letters");
    const leg = legOf(day);
    const near = day.stops.find((s) => s.coordinates)?.coordinates ?? bedOf(day)?.coordinates;
    setAsked(q);
    search.mutate({ query: q, city: naming(day).outTo ?? leg?.baseCity, country: trip.destinationCountry, ...(near ? { ...near, radiusKm: 40 } : {}) });
  };

  const done = async (id: string, work: Promise<boolean>) => {
    setSaving(id);
    if (await work) close();
    else setSaving(null);
  };
  /** Something from the trip's own ideas. */
  const put = (placeId: string, name: string, index: number) =>
    done(placeId, act({ action: "movePlaceToDay", placeId, toDayNumber: dayNumber, targetIndex: slot ?? index }, { tell: (a) => `${shortName(name)} is on ${whenOf(a, { placeId }) ?? "the plan"}` }));
  /** Something found by searching, or typed in: the server looks after the rest. */
  const addNew = (name: string, placeId?: string) => done(placeId ?? "own", act({ action: "addStop", dayNumber, ...(placeId ? { placeId } : {}), name }, { said: `${shortName(name)} is on ${weekday(day.date)}` }));
  const addBooking = (b: (typeof booked)[number]) => {
    const from = minutesOf(b.startTime);
    const to = b.endDate && b.endDate !== b.startDate ? null : minutesOf(b.endTime);
    const stay = from !== null && to !== null && to > from ? to - from : 90;
    return done(
      b.id,
      act(
        { action: "addStop", dayNumber, name: b.title, fixedStartTime: b.startTime, durationMinutes: Math.max(10, Math.min(stay, 720)), ...(b.confirmationNumber ? { notes: `Booking ${b.confirmationNumber}` } : {}) },
        { said: `${b.title} is on ${weekday(day.date)}` },
      ),
    );
  };
  const free = saving === null;

  return (
    <Sheet
      isOpen
      onClose={close}
      title={`Add to ${weekday(day.date)}`}
      sub={before ? (after ? `Between ${shortName(stopTitle(after))} and ${shortName(stopTitle(before))}` : `Before ${shortName(stopTitle(before))}`) : "Trippin finds the best slot"}
    >
      <Grid gap="10px">
        <Flex as="form" onSubmit={findPlaces} align="flex-end" gap="8px" mb="4px">
          <FormControl>
            <FormLabel>Find a place</FormLabel>
            <Input value={query} type="search" enterKeyHint="search" placeholder="A café, a beach, a shop" onChange={(e) => setQuery(e.target.value)} />
          </FormControl>
          <IconBtn type="submit" icon="search" label="Search" size={48} bg="sunk" color="tx" borderRadius="14px" isLoading={search.isPending} />
        </Flex>
        {asked ? (
          search.isPending ? (
            <Wait label="Looking around" />
          ) : (
            <>
              {search.error && <Wait label="" error={getApiErrorMessage(search.error)} />}
              {(search.data?.results ?? []).slice(0, 8).map((p) => {
                const look = placeLook({ category: p.types?.join(" "), name: p.name });
                return (
                  <Choice
                    key={p.googlePlaceId}
                    lead={<RowPhoto src={photo(p.googlePlaceId, 160)} icon={look.icon} />}
                    title={p.name}
                    sub={[p.rating && `${p.rating.toFixed(1)} on Google`, p.address].filter(Boolean).join(", ")}
                    tag={onPlan.has(p.googlePlaceId) && <Tag>In the plan</Tag>}
                    busy={saving === p.googlePlaceId}
                    onClick={free ? () => void addNew(p.name, p.googlePlaceId) : undefined}
                  />
                );
              })}
              {search.data && search.data.results.length === 0 && <Sub fontSize="14px">Nothing called that nearby.</Sub>}
              <Choice lead={<Disc icon="note" size={58} borderRadius="14px" />} title={`Just write “${asked}”`} sub="A note in the day, with no place on the map" busy={saving === "own"} onClick={free ? () => void addNew(asked) : undefined} />
            </>
          )
        ) : (
          <>
            {booked.length > 0 && (
              <>
                <Title as="h3" size={17} mt="6px">
                  Booked for this day
                </Title>
                {booked.map((b) => (
                  <Choice key={b.id} lead={<Disc icon="ticket" size={58} borderRadius="14px" />} title={b.title} sub={`At ${clockOf(b.startTime)}. The day moves around it`} busy={saving === b.id} onClick={free ? () => void addBooking(b) : undefined} />
                ))}
              </>
            )}
            {ideas.isLoading ? (
              <Wait label="Finding what fits this day" />
            ) : ideas.error ? (
              <Wait label="" error={getApiErrorMessage(ideas.error)} retry={() => void ideas.refetch()} />
            ) : fits.length === 0 ? (
              <Sub fontSize="14px">None of your other ideas fit this day. Search for something new.</Sub>
            ) : (
              <>
                <Title as="h3" size={17} mt="6px">
                  From your ideas
                </Title>
                {fits.map(({ idea, fit }) => (
                  <Choice
                    key={idea.placeId}
                    lead={<RowPhoto src={photo(idea.placeId, 160)} icon={placeLook({ kind: places.get(idea.placeId)?.kind, category: idea.category, name: idea.name }).icon} />}
                    title={shortName(idea.name)}
                    sub={slot === undefined ? fitLine(fit) : idea.minutes > 0 ? `${spell(idea.minutes)} there` : undefined}
                    // The verdict is for its best slot, so it says nothing about one you chose.
                    tag={slot === undefined && <FitTag verdict={fit.verdict} />}
                    busy={saving === idea.placeId}
                    onClick={free ? () => void put(idea.placeId, idea.name, fit.index) : undefined}
                  />
                ))}
              </>
            )}
          </>
        )}
      </Grid>
    </Sheet>
  );
}
