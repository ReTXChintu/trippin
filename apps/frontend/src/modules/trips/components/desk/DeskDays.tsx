import { Box, Button, Flex, Grid, Spinner, Text } from "@chakra-ui/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { TIcon } from "@/components/ui/icons";
import { Bones, Btn, Disc, Milestone, Note, Nothing, Photo, Sub, Tag, Title, VerdictTag } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { Checks } from "@/modules/itinerary/components/trip/Checks";
import { PlanningSteps } from "@/modules/itinerary/components/trip/Planning";
import { Notices } from "@/modules/itinerary/components/trip/PlanTab";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { useItineraryQuery } from "@/modules/itinerary/hooks/useItinerary";
import type { ItineraryDay } from "@/modules/itinerary/types";
import { isEditable, isMeal, isMealSlot, isTransfer, stopIcon, stopTitle, takesStops, type StopBlock } from "@/modules/itinerary/utils/timeline";
import { getEffectiveStays, getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";
import { clock, countWord, dateNumber, longDay, plural, shortName, spanWords, spell, todayYmd, weekday } from "@/utils/words";
import { dayMark, fitOn, nightsIn, roomIn, type DayVerdictWords } from "./desk-days";
import { DeskDay } from "./DeskDay";
import { useDesk } from "./useDesk";

const TONES: Record<DayVerdictWords["tone"], string> = { good: "good", warn: "warn", bad: "crit", plain: "tx2" };

/** The left side: every day to drop places on, or one of them opened. */
export function DeskDays({ open }: { open: number | null }) {
  const { trip, planning, openDay } = usePlan();
  const { days } = useDesk()!;
  const { isLoading, error, refetch } = useItineraryQuery(trip.id);
  const day = days.find((d) => d.dayNumber === open);

  if (isLoading) return <Bones rows={6} h={92} p="20px" />;
  if (error)
    return (
      <Nothing icon="wifioff" title="Couldn’t open the plan" action={<Btn onClick={() => void refetch()}>Try again</Btn>}>
        {getApiErrorMessage(error)}
      </Nothing>
    );
  if (planning)
    return (
      <Flex flex={1} direction="column" justify="center" p="26px" bg="hero" color="onHero">
        <PlanningSteps />
      </Flex>
    );
  return (
    <>
      {day && <DayStrip open={day.dayNumber} onAll={() => openDay(null)} />}
      <Box key={day?.dayNumber ?? "all"} data-desk-scroll flex={1} minH={0} overflowY="auto" overscrollBehavior="contain" px="16px" pt={day ? "12px" : "18px"} pb="18px" sx={{ scrollbarWidth: "thin" }}>
        {day ? <DeskDay day={day} /> : <AllDays />}
      </Box>
      {!day && <PlanFooter />}
    </>
  );
}

/** The days as tabs while one is open. Each takes what you drop on it. */
function DayStrip({ open, onAll }: { open: number; onAll: () => void }) {
  const { openDay, titleOf } = usePlan();
  const { days, drag, setOverDay } = useDesk()!;
  const today = todayYmd();
  return (
    <Flex role="group" aria-label="Days" gap="4px" p="8px" bg="sunk" overflowX="auto" flexShrink={0} sx={{ scrollbarWidth: "none" }}>
      <Button variant="unstyled" type="button" display="flex" flexDirection="column" alignItems="center" justifyContent="center" gap="1px" flexShrink={0} w="52px" h="52px" borderRadius="14px" fontSize="11.5px" lineHeight={1.2} fontWeight={700} _hover={{ bg: "sf" }} onClick={onAll}>
        <TIcon name="back" size={18} />
        All days
      </Button>
      {days.map((d) => {
        const on = d.dayNumber === open;
        const over = drag.drop.day === d.dayNumber;
        const color = `var(--d${((d.dayNumber - 1) % 8) + 1})`;
        const fit = drag.held && drag.pointer ? fitOn(d, drag.fits, drag.held.legId, drag.held.fromDay) : null;
        return (
          <Button
            key={d.dayNumber}
            data-desk-day={d.dayNumber}
            variant="unstyled"
            type="button"
            aria-pressed={on}
            aria-label={`${longDay(d.date)}, ${titleOf(d)}`}
            title={`${longDay(d.date)}, ${titleOf(d)}`}
            display="flex"
            flexDirection="column"
            alignItems="center"
            justifyContent="center"
            flex="1 0 46px"
            h="52px"
            borderRadius="14px"
            bg={on ? color : over ? "sf" : "transparent"}
            color={on ? "pin.fg" : "tx"}
            opacity={fit && !takesStops(d) ? 0.35 : 1}
            boxShadow={over ? `inset 0 0 0 2.5px ${on ? "var(--card)" : color}` : fit?.tone === "good" && !on ? "inset 0 0 0 2px var(--good)" : undefined}
            className="num"
            _hover={on ? undefined : { bg: "sf" }}
            onMouseEnter={() => setOverDay(d.dayNumber)}
            onMouseLeave={() => setOverDay(null)}
            onClick={() => openDay(d.dayNumber)}
          >
            <Box fontFamily="heading" fontWeight={800} fontSize="17px" lineHeight={1.2} color={on ? "inherit" : color}>
              {dateNumber(d.date)}
            </Box>
            <Box fontSize="11.5px" fontWeight={600} lineHeight={1.3}>
              {d.date === today ? "Today" : weekday(d.date).slice(0, 3)}
            </Box>
          </Button>
        );
      })}
    </Flex>
  );
}

function AllDays() {
  const { trip, legs, review, canEdit } = usePlan();
  const { days, drag } = useDesk()!;
  const [checking, setChecking] = useState(false);
  const today = days.find((d) => d.date === todayYmd());
  const planned = days.some((d) => d.stops.some(isEditable));
  const count = review?.checks.length ?? 0;
  const holding = Boolean(drag.pointer) && drag.held?.kind === "place";
  return (
    <Grid gap={holding ? "9px" : "12px"} templateColumns="minmax(0, 1fr)">
      <Flex align="flex-start" gap="10px">
        <Box flex={1} minW={0}>
          <Title as="h1" size={23}>
            Your {days.length < 10 ? countWord(days.length) : days.length} {days.length === 1 ? "day" : "days"}
          </Title>
          <Sub>{!canEdit ? "Open a day to see its times" : planned ? "Drag a place onto any day, or open a day" : "Drag places here, or let Trippin plan them"}</Sub>
        </Box>
        {planned && review && count === 0 && review.days.length > 0 && (
          <Tag tone="good" icon="check" mt="4px">
            This plan works
          </Tag>
        )}
      </Flex>
      {!holding && <Notices />}
      {today && !holding && (
        <Note tone="sun" icon="nav" action={<Btn as={Link} to={`/trips/${trip.id}/today`} size="sm">What’s next</Btn>}>
          You’re on this trip. Today is day {today.dayNumber}.
        </Note>
      )}
      {count > 0 && !holding && (
        <Box>
          <Button variant="unstyled" type="button" aria-expanded={checking} display="flex" alignItems="center" gap="9px" w="full" minH="44px" px="12px" borderRadius="14px" bg="warnSoft" color="warn" fontSize="13.5px" fontWeight={700} onClick={() => setChecking((v) => !v)}>
            <TIcon name="warn" size={18} />
            <Box flex={1} textAlign="left">
              {plural(count, "thing")} to look at
            </Box>
            <TIcon name={checking ? "up" : "down"} size={18} />
          </Button>
          {checking && (
            <Box mt="8px">
              <Checks />
            </Box>
          )}
        </Box>
      )}
      {days.map((d, i) => {
        const leg = legs.find((l) => l.id === d.legId);
        const opens = leg && d.legId !== days[i - 1]?.legId;
        return (
          <Box key={d.dayNumber} minW={0}>
            {opens && <StayHead leg={leg} first={i === 0} />}
            <DayRow day={d} held={Boolean(drag.held && !drag.saving)} />
          </Box>
        );
      })}
    </Grid>
  );
}

/** Where you sleep for the days under it, and whether enough is picked to fill them. */
function StayHead({ leg, first }: { leg: TripLeg; first: boolean }) {
  const { trip, places, days: planned, goTo } = usePlan();
  const { days, choosing, drag } = useDesk()!;
  const bed = getEffectiveStays(leg)[0];
  const gaps = getUncoveredNights(leg).length;
  const nights = nightsIn(leg);
  const room = roomIn(leg, trip, days, places);
  const open = (planned.length === 0 || choosing) && !drag.pointer;
  const [words, tone] = room.picked < room.low ? (["Room for more", "plain"] as const) : room.picked <= room.high ? (["About right", "good"] as const) : (["Too many", "warn"] as const);
  const end = room.high * 1.35 || 1;
  return (
    <Box mt={first ? 0 : "8px"} mb="10px">
      <Button variant="unstyled" type="button" display="flex" alignItems="center" gap="11px" w="full" h="auto" textAlign="left" whiteSpace="normal" borderRadius="14px" _hover={{ color: "ac" }} onClick={() => goTo("booked", "stays", leg.id)}>
        <Disc icon="bed" size={38} borderRadius="12px" bg="tx" color="bg" />
        <Box flex={1} minW={0}>
          <Text fontWeight={700} fontSize="15px" lineHeight={1.25} noOfLines={1}>
            {bed ? shortName(bed.name) : "No bed yet"}
          </Text>
          <Text fontSize="12.5px" fontWeight={500} color={gaps > 0 ? "warn" : "tx2"} noOfLines={1} className="num">
            {leg.name || leg.baseCity}, {gaps > 0 && bed ? `${plural(gaps, "night")} without a bed` : nights > 0 ? plural(nights, "night") : "just the day"}
            {!choosing && gaps === 0 && nights > 0 && `, ${spanWords(leg.startDate, leg.leaveDate ?? leg.endDate)}`}
          </Text>
        </Box>
        {open && room.days > 0 && <Tag tone={tone}>{words}</Tag>}
      </Button>
      {open && room.days > 0 && (
        <Box mt="8px">
          <Box position="relative" h="8px" borderRadius="full" bg="sunk" overflow="hidden" role="img" aria-label={`${room.picked} picked. ${room.low} to ${room.high} is about right`}>
            <Box position="absolute" top={0} bottom={0} left={`${(room.low / end) * 100}%`} w={`${((room.high - room.low) / end) * 100}%`} bg="goodSoft" />
            <Box position="absolute" top={0} bottom={0} left={0} w={`${Math.min(100, (room.picked / end) * 100)}%`} borderRadius="full" bg={tone === "warn" ? "warn" : "ac"} transition="width .4s" />
          </Box>
          <Sub fontSize="12.5px" mt="4px" className="num">
            {room.picked} picked. {room.low} to {room.high} fill {plural(room.days, "day")} nicely
          </Sub>
        </Box>
      )}
    </Box>
  );
}

/** A day at a glance: what's on it in order, and the free time between. Drop something on it and it
 * goes where it fits best. */
function DayRow({ day, held }: { day: ItineraryDay; held: boolean }) {
  const { lineOf, reviewOf, titleOf, openDay, legOf } = usePlan();
  const { drag, setOverDay, chipRoom } = useDesk()!;
  const line = lineOf(day);
  const review = reviewOf(day.dayNumber);
  const color = `var(--d${((day.dayNumber - 1) % 8) + 1})`;
  const over = drag.drop.day === day.dayNumber;
  const fit = held && drag.held ? fitOn(day, drag.fits, drag.held.legId, drag.held.fromDay) : null;
  const coming = drag.saving && over ? drag.held : null;
  const lastGap = review?.gaps.find((g) => g.beforeStopId === "home");
  const { chips, more } = chipsFor(line.blocks, lastGap?.minutes, chipRoom);
  /** Holding a place from the right: the days close up so that all of them are in reach. */
  const small = held && drag.held?.kind === "place";
  const empty = line.blocks.length === 0;
  const closed = held && !takesStops(day);
  const ride = day.stops.find(isTransfer);
  const today = day.date === todayYmd();
  const town = legOf(day)?.name ?? day.legName;
  const title = empty ? (day.dayType === "transfer" ? (day.transferLabel ?? "On the way") : town ? `In ${town}` : "A free day") : titleOf(day);
  return (
    <Flex
      data-desk-day={day.dayNumber}
      gap="11px"
      p={small ? "6px 8px" : "8px"}
      borderRadius="20px"
      bg={over ? "sunk" : "sf"}
      borderWidth="1px"
      borderColor={today ? color : "ln"}
      outline={over ? `3px solid ${color}` : fit?.tone === "good" ? "2px solid var(--good)" : "none"}
      outlineOffset="-1px"
      opacity={closed ? 0.45 : 1}
      transition="background .15s, opacity .2s"
      onMouseEnter={() => setOverDay(day.dayNumber)}
      onMouseLeave={() => setOverDay(null)}
    >
      <Button variant="unstyled" type="button" display="block" h="auto" minW={0} flexShrink={0} alignSelf="flex-start" borderRadius="23px 23px 10px 10px" aria-label={`Open ${longDay(day.date)}`} onClick={() => openDay(day.dayNumber)}>
        <Milestone day={day.dayNumber} top={dateNumber(day.date)} bottom={weekday(day.date).slice(0, 3)} w={small ? 42 : 46} minH={small ? "50px" : "64px"} />
      </Button>
      <Box flex={1} minW={0}>
        <Flex align="flex-start" gap="8px">
          <Button variant="unstyled" type="button" display="block" h="auto" minW={0} flex={1} textAlign="left" whiteSpace="normal" borderRadius="8px" _hover={{ color: "ac" }} onClick={() => openDay(day.dayNumber)}>
            <Title as="h3" size={15.5} noOfLines={1}>
              {title}
            </Title>
            <Text fontSize="12.5px" fontWeight={fit ? 700 : 500} lineHeight={1.35} color={fit ? TONES[fit.tone] : "tx2"} noOfLines={fit ? 2 : 1} className="num">
              {fit
                ? fit.words
                : empty
                  ? takesStops(day)
                    ? [`Day ${day.dayNumber}`, ride && ride.travelDurationMinutes ? `${spell(ride.travelDurationMinutes)} on the way` : "nothing planned yet"].join(", ")
                    : dayMark(day)
                  : line.stops === 0
                    ? `Day ${day.dayNumber}, free from ${clock(line.end)}`
                    : [today ? "Today" : `Day ${day.dayNumber}`, plural(line.stops, "stop"), `${line.back ? "back" : "done"} ${clock(line.end)}`].join(", ")}
            </Text>
          </Button>
          {!fit && review && !empty && review.verdict !== "Easy" && review.verdict !== "Comfortable" && <VerdictTag verdict={review.verdict} />}
        </Flex>
        {coming ? (
          <Flex align="center" gap="8px" mt="7px" minH="44px" fontSize="13px" fontWeight={700}>
            <Spinner size="sm" />
            {drag.held?.fromDay === undefined ? "Adding" : "Moving"} {shortName(coming.stop.placeName)}
          </Flex>
        ) : small ? null : empty ? (
          takesStops(day) && (
            <Flex mt="7px" h="44px" px="12px" align="center" gap="8px" border="2px dashed" borderColor={over ? color : "ln2"} borderRadius="13px" color="tx2" fontSize="12.5px" fontWeight={600}>
              <TIcon name="plus" size={16} />
              Drop places here
            </Flex>
          )
        ) : (
          <Flex mt="7px" gap="6px" h="57px">
            {chips.map((c, i) => (typeof c === "number" ? <GapChip key={`free-${i}`} minutes={c} /> : <StopChip key={c.stop.id} block={c} day={day} color={color} />))}
            {more > 0 && (
              <Button variant="unstyled" type="button" w="34px" minW="34px" h="40px" borderRadius="12px" bg="sunk" fontSize="12.5px" fontWeight={700} className="num" aria-label={`${plural(more, "more stop")}. Open the day`} onClick={() => openDay(day.dayNumber)}>
                +{more}
              </Button>
            )}
          </Flex>
        )}
      </Box>
    </Flex>
  );
}

/** The stops and the free time that fit in one row, in order. When they don't all fit, meals give way
 * first: you look here for what you'll see. */
function chipsFor(blocks: StopBlock[], lastGap: number | undefined, room: number): { chips: (StopBlock | number)[]; more: number } {
  const stops = blocks.filter((b) => !isMealSlot(b.stop));
  const gaps = stops.filter((b) => b.gap).length + (lastGap ? 1 : 0);
  let keep = stops;
  if (stops.length + gaps > room) {
    const spare = stops.filter((b) => isMeal(b.stop));
    while (keep.length + gaps > room - 1 && spare.length) {
      const out = spare.pop();
      keep = keep.filter((b) => b !== out);
    }
    keep = keep.slice(0, Math.max(1, room - 1 - gaps));
  }
  const kept = new Set(keep);
  const chips: (StopBlock | number)[] = [];
  for (const b of stops) {
    if (b.gap) chips.push(b.gap.minutes);
    if (kept.has(b)) chips.push(b);
  }
  if (lastGap) chips.push(lastGap);
  return { chips, more: stops.length - keep.length };
}

/** A stop as its photo and its time. Drag it to another day, or press it. */
function StopChip({ block: b, day, color }: { block: StopBlock; day: ItineraryDay; color: string }) {
  const { photo, places, openStop, setHover, hover, canEdit } = usePlan();
  const desk = useDesk()!;
  const s = b.stop;
  const name = stopTitle(s);
  const holding = desk.drag.held?.stop.id === s.id;
  return (
    <Button
      variant="unstyled"
      type="button"
      h="auto"
      minW={0}
      w="44px"
      flexShrink={0}
      aria-label={`${name}, ${clock(b.arrive)}`}
      title={`${name}, ${clock(b.arrive)}`}
      cursor={canEdit && !b.travels ? "grab" : "pointer"}
      opacity={holding ? 0.3 : 1}
      sx={{ userSelect: "none", touchAction: "pan-y" }}
      onPointerDown={(e) => desk.grabStop(s, day, e)}
      onClick={() => !desk.drag.justDragged() && openStop(s)}
      onMouseEnter={() => !desk.drag.held && setHover(s.id)}
      onMouseLeave={() => !desk.drag.held && setHover(null)}
    >
      <Photo src={photo(s.placeId, 120)} icon={stopIcon(s, places.get(s.placeId))} iconSize={18} w="44px" h="40px" borderRadius="12px" boxShadow={hover === s.id ? `0 0 0 2.5px ${color}` : undefined} />
      <Box mt="2px" fontSize="11.5px" lineHeight="15px" fontWeight={700} textAlign="center" color={b.issue && b.issue.level !== "note" ? "crit" : "tx2"} className="num">
        {clock(b.arrive, true)}
      </Box>
    </Button>
  );
}

/** "45 min", "2 h", "2½ h": small enough for a chip. */
function roughly(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const halves = Math.round(minutes / 30);
  return `${Math.floor(halves / 2)}${halves % 2 ? "½" : ""} h`;
}

/** Free time between two stops. */
const GapChip = ({ minutes }: { minutes: number }) => (
  <Flex direction="column" align="center" justify="center" flexShrink={0} h="40px" w="46px" border="1.5px dashed" borderColor="ln2" borderRadius="12px" fontSize="11.5px" lineHeight="14px" fontWeight={700} color="tx2" whiteSpace="nowrap" className="num" title={`${spell(minutes)} free`}>
    <Box color="tx">{roughly(minutes)}</Box>
    free
  </Flex>
);

/** The one big thing to do next: plan the days, or find the rest of the picks a day. */
function PlanFooter() {
  const { legs, days, canEdit, act, busy, onPlan, goTo } = usePlan();
  const desk = useDesk()!;
  if (!canEdit) return null;
  const picks = legs.flatMap((l) => l.selectedPlaceIds);
  const idle = picks.filter((id) => !onPlan.has(id)).length;
  const planned = days.length > 0;
  const bare = desk.days.filter((d) => takesStops(d) && !d.stops.some(isEditable)).length;
  const partly = bare < desk.days.filter(takesStops).length;
  const stays = legs.filter((l) => getEffectiveStays(l).length > 0).length;
  const generate = async () => {
    if (await act({ action: "generate" }, { said: partly ? "The rest of your days are planned" : "Your trip is ready" })) goTo("plan");
  };
  // Every day has something on it: what's left over goes where you drag it.
  if (planned && (bare === 0 || idle === 0)) return null;
  return (
    <Box px="16px" pt="12px" pb="14px" borderTopWidth="1px" borderColor="ln" flexShrink={0}>
      {picks.length === 0 ? (
        <Btn w="full" variant="sunny" size="lg" icon="heart" onClick={() => goTo("places")}>
          Pick places first
        </Btn>
      ) : (
        <Btn w="full" variant="sunny" size="lg" icon="route" isDisabled={busy} onClick={() => void generate()}>
          {partly ? "Plan the rest" : "Plan my days"}
        </Btn>
      )}
      <Sub textAlign="center" mt="7px" className="num">
        {picks.length === 0
          ? "The days are made from the places you pick"
          : partly
            ? "What you put on a day yourself stays there"
            : `Made from your ${plural(picks.length, "place")}${stays ? ` and ${plural(stays, "stay")}` : ""}`}
      </Sub>
    </Box>
  );
}
