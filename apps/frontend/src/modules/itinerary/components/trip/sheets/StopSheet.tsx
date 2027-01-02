import { Box, FormControl, FormLabel, Grid, SimpleGrid, Text, Textarea } from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import { dayToken } from "@/components/ui/day";
import { TIcon } from "@/components/ui/icons";
import { Btn, Card, IconBtn, Note, Sheet, Sub, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { hoursOn } from "@/modules/itinerary/utils/opening";
import { isEditable, isMeal, isMealSlot, isReturn, isTransfer, lookOfStop, mealLabel, stopIcon, stopTitle } from "@/modules/itinerary/utils/timeline";
import { useAsk } from "@/store/askStore";
import { clock, dayWords, minutesOf, shortName, spell, todayYmd } from "@/utils/words";
import { usePlan } from "../usePlan";
import { ActTile, Hero, OpenBar, PlaceTags, WhyBox } from "./parts";
import { PlaceTalk } from "./PlaceTalk";
import { mapsUrl } from "./maps-url";

/** One stop: what it is, why it's then, how long you stay, and everything you can do with it. */
export function StopSheet({ stopId }: { stopId: string }) {
  const plan = usePlan();
  const { openSheet, find, places, photo, reviewOf, act, busy, trip } = plan;
  const say = useSay();
  const showAsk = useAsk((s) => s.show);
  const close = () => openSheet(null);
  const at = find(stopId);
  const stop = at?.stop;
  const day = at?.day;

  // What was typed is kept when the sheet closes, whatever closed it.
  const [note, setNote] = useState(stop?.notes ?? "");
  const kept = useRef({ was: stop?.notes ?? "", now: stop?.notes ?? "", day: day?.dayNumber ?? 1 });
  if (day) kept.current.day = day.dayNumber;
  const saveNote = () => {
    const k = kept.current;
    if (k.now.trim() === k.was.trim()) return;
    k.was = k.now;
    void act({ action: "updateStop", dayNumber: k.day, stopId, notes: k.now.trim() }, { quiet: true });
  };

  /** How long to stay, while you're still pressing + and −. */
  const [minutes, setMinutes] = useState<number | null>(null);
  const settle = useRef<{ timer: number; value: number } | null>(null);
  const saveStay = () => {
    const s = settle.current;
    if (!s) return;
    settle.current = null;
    window.clearTimeout(s.timer);
    void act({ action: "updateStop", dayNumber: kept.current.day, stopId, durationMinutes: s.value }, { quiet: true }).then(() => {
      if (!settle.current) setMinutes(null);
    });
  };
  const leave = useRef(() => {});
  leave.current = () => {
    saveNote();
    saveStay();
  };
  useEffect(() => () => leave.current(), []);

  if (!stop || !day) {
    return (
      <Sheet isOpen onClose={close} title="It’s gone" sub="Someone took this stop off the plan">
        <Btn variant="secondary" onClick={close}>
          Back to the plan
        </Btn>
      </Sheet>
    );
  }

  const place = places.get(stop.placeId);
  const look = lookOfStop(stop, place);
  const review = reviewOf(day.dayNumber);
  const meal = isMeal(stop);
  const edits = plan.canEdit && isEditable(stop);
  const settled = stop.status === "done" || stop.status === "skipped";
  const started = day.date <= todayYmd();
  const from = minutesOf(stop.arrivalTime) ?? 0;
  const until = minutesOf(stop.departureTime) ?? from;
  const stay = minutes ?? (until >= from ? until - from : until - from + 1440);
  const issues = review?.issues.filter((i) => i.stopId === stop.id) ?? [];
  const name = shortName(stop.placeName);

  const stayBy = (by: number) => {
    const value = Math.min(720, Math.max(15, stay + by));
    setMinutes(value);
    if (settle.current) window.clearTimeout(settle.current.timer);
    settle.current = { value, timer: window.setTimeout(saveStay, 650) };
  };

  /** Changes places with the stop before or after. */
  const shift = (by: number) => {
    const stops = day.stops.filter((s) => !isReturn(s));
    const i = stops.indexOf(stop);
    const other = stops[i + by];
    if (!other || isTransfer(other)) return say(`It’s already ${by < 0 ? "first" : "last"}`);
    const ids = stops.map((s) => s.id);
    ids.splice(i + by, 0, ids.splice(i, 1)[0]);
    void act({ action: "reorder", dayNumber: day.dayNumber, stopIds: [...ids, ...day.stops.filter(isReturn).map((s) => s.id)] }, { quiet: true });
  };

  const status = async (value: "done" | "skipped" | null) => {
    const ok = await act({ action: "setStatus", dayNumber: day.dayNumber, stopId: stop.id, status: value }, { quiet: true });
    if (!ok) return;
    close();
    if (value) say(value === "done" ? `${name}, done. Nice one` : `${name} skipped`);
  };

  return (
    <Sheet
      isOpen
      onClose={close}
      label={stopTitle(stop)}
      flush
      top={
        <Hero
          src={photo(stop.placeId, 700)}
          icon={stopIcon(stop, place)}
          title={stopTitle(stop)}
          sub={[meal && !isMealSlot(stop) && mealLabel(stop), dayWords(day.date), clock(from)].filter(Boolean).join(", ")}
        >
          <IconBtn icon="close" label="Close" onClick={close} position="absolute" top="12px" right="12px" bg="sf" color="tx" _hover={{ bg: "sunk" }} />
        </Hero>
      }
    >
      <Grid gap="12px" px="16px" pt="14px">
        {isEditable(stop) && <PlaceTags label={isMealSlot(stop) ? mealLabel(stop) : look.label} place={place} stop={stop} />}
        {issues.map((i) => (
          <Note key={i.text} tone={i.level === "bad" ? "bad" : i.level === "warn" ? "warn" : "plain"} icon={i.level === "note" ? "note" : "warn"}>
            {i.text}
          </Note>
        ))}
        {issues.length === 0 &&
          stop.warnings?.map((w) => (
            <Note key={w} tone="warn" icon="warn">
              {w}
            </Note>
          ))}
        {place?.description && (
          <Text fontSize="14px" lineHeight="1.5">
            {place.description}
          </Text>
        )}
        {isEditable(stop) && <OpenBar from={from} to={from + stay} hours={hoursOn(stop, place, day.date)} color={`var(--d${((day.dayNumber - 1) % 8) + 1})`} sunset={minutesOf(review?.sunset)} />}
        {edits && !settled && (
          <Card p="8px 10px" display="flex" alignItems="center" borderRadius="20px">
            <IconBtn icon="minus" label="Stay 15 minutes less" bg="sunk" color="tx" isDisabled={stay <= 15} onClick={() => stayBy(-15)} />
            <Box flex={1} textAlign="center" aria-live="polite">
              <Title as="div" size={19} className="num">
                {spell(stay)}
              </Title>
              {review && <Sub>{minutes !== null || busy ? "Working out the rest of the day" : `Day ends ${clock(review.endMin)}, ${review.verdict.toLowerCase()}`}</Sub>}
            </Box>
            <IconBtn icon="plus" label="Stay 15 minutes more" bg="sunk" color="tx" onClick={() => stayBy(15)} />
          </Card>
        )}
        {isEditable(stop) && <WhyBox title="Why now" place={place} stop={stop} />}

        {isEditable(stop) && (
          <Btn variant="secondary" icon="chat" onClick={() => showAsk({ name: shortName(stopTitle(stop)), placeId: stop.placeId, day: day.dayNumber })}>
            Ask about this
          </Btn>
        )}
        {(stop.coordinates || edits) && (
          <SimpleGrid columns={3} spacing="8px">
            {stop.coordinates && (
              <ActTile icon="nav" href={mapsUrl(stop.coordinates, stop.placeName)}>
                Directions
              </ActTile>
            )}
            {edits && (
              <>
                <ActTile icon="swap" onClick={() => openSheet({ t: "swap", stopId })}>
                  Swap it
                </ActTile>
                {!isMealSlot(stop) && (
                  <ActTile icon="move" onClick={() => (stop.locked ? say("It’s pinned to this day. Unpin it first") : openSheet({ t: "move", stopId }))}>
                    Other day
                  </ActTile>
                )}
                <ActTile icon="lock" on={stop.locked} disabled={busy} onClick={() => void act({ action: "setLock", dayNumber: day.dayNumber, stopId, locked: !stop.locked }, { quiet: true })}>
                  {stop.locked ? "Unpin" : "Pin it"}
                </ActTile>
                <ActTile icon="clock" onClick={() => openSheet({ t: "time", stopId })}>
                  Set time
                </ActTile>
                <ActTile
                  icon="trash"
                  danger
                  onClick={() => {
                    close();
                    void act({ action: "removeStop", dayNumber: day.dayNumber, stopId }, { said: meal ? `${stopTitle(stop)} is off the plan` : `${name} is back in your ideas` });
                  }}
                >
                  Take out
                </ActTile>
              </>
            )}
          </SimpleGrid>
        )}
        {edits && !settled && (
          <SimpleGrid columns={2} spacing="8px">
            <Btn variant="secondary" isDisabled={busy || stop.locked} onClick={() => shift(-1)}>
              Go earlier
            </Btn>
            <Btn variant="secondary" isDisabled={busy || stop.locked} onClick={() => shift(1)}>
              Go later
            </Btn>
          </SimpleGrid>
        )}
        {place && !isMealSlot(stop) && isEditable(stop) && (
          <Btn variant="secondary" icon="camera" onClick={() => openSheet({ t: "about", placeId: stop.placeId, day: day.dayNumber })}>
            Photos and reviews
          </Btn>
        )}
        {plan.canEdit && isEditable(stop) && !meal && (started || settled) && (
          <SimpleGrid columns={settled ? 1 : 2} spacing="8px">
            {settled ? (
              <Btn variant="secondary" icon="undo" isDisabled={busy} onClick={() => void status(null)}>
                {stop.status === "done" ? "Not been here yet" : "Put it back"}
              </Btn>
            ) : (
              <>
                <Btn icon="check" isDisabled={busy} onClick={() => void status("done")}>
                  Been here
                </Btn>
                <Btn variant="secondary" isDisabled={busy} onClick={() => void status("skipped")}>
                  Skip it
                </Btn>
              </>
            )}
          </SimpleGrid>
        )}
        {edits ? (
          <FormControl>
            <FormLabel>Note for everyone</FormLabel>
            <Textarea
              rows={2}
              value={note}
              placeholder="Booked under Riya’s name"
              onChange={(e) => {
                setNote(e.target.value);
                kept.current.now = e.target.value;
              }}
              onBlur={saveNote}
            />
          </FormControl>
        ) : (
          stop.notes && (
            <Card p="12px 14px" display="flex" gap="10px" borderRadius="18px">
              <TIcon name="note" size={18} color="tx2" />
              <Text fontSize="14px">{stop.notes}</Text>
            </Card>
          )
        )}
        {stop.placeId && isEditable(stop) && <PlaceTalk trip={trip} people={plan.people} placeId={stop.placeId} name={name} stopId={stop.id} />}
        <Box h="4px" bg={dayToken(day.dayNumber)} borderRadius="full" w="44px" mx="auto" mt="4px" aria-hidden />
      </Grid>
    </Sheet>
  );
}
