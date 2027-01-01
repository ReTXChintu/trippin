import { Box, Flex, Grid, Text, useMediaQuery } from "@chakra-ui/react";
import { useMemo, useState, type ReactNode } from "react";
import { TIcon } from "@/components/ui/icons";
import { Btn, Card, DayDisc, Note, Sheet, Sub, Tag, Title } from "@/components/ui/kit";
import { TripRoutesMap } from "@/modules/itinerary/components/map/TripRoutesMap";
import { RouteMap } from "@/modules/trips/components/create/RouteMap";
import { DayTabs } from "@/modules/itinerary/components/trip/DayTabs";
import { DayView } from "@/modules/itinerary/components/trip/DayView";
import { mapsUrl } from "@/modules/itinerary/components/trip/sheets/maps-url";
import { PlanContext, usePlan, type Plan } from "@/modules/itinerary/components/trip/usePlan";
import { usePlanReading } from "@/modules/itinerary/components/trip/usePlanReading";
import { DayCard } from "@/modules/itinerary/components/trip/WholeTrip";
import type { Itinerary, ItineraryStop } from "@/modules/itinerary/types";
import { dayTitle, isReturn, lookOfStop, stopIcon, stopTitle } from "@/modules/itinerary/utils/timeline";
import type { Trip } from "@/modules/trips/types/trip.types";
import { getEffectiveStays } from "@/modules/trips/utils/stay.utils";
import { clockOf, daysBetween, listWords, longDay, plural, spanWords, spell } from "@/utils/words";

const PACE: Record<string, string> = { Relaxed: "An easy pace", Balanced: "A balanced pace", "Fast Paced": "Packed days" };
const WAY: Record<string, string> = { Cab: "By cab", "Self Drive": "By car", Bike: "By scooter", Walking: "Mostly on foot", "Public Transport": "By bus and metro" };
const NONE = new Map<never, never>();

/** A shared trip, for anyone with the link. It reads like the trip page, with nothing to change. */
export function SharedTrip({ trip, itinerary }: { trip: Trip; itinerary: Itinerary | null }) {
  const [open, setOpen] = useState<number | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [stop, setStop] = useState<ItineraryStop | null>(null);
  const days = useMemo(() => itinerary?.days ?? [], [itinerary]);
  const reading = usePlanReading({ trip, days, places: NONE, reviews: NONE, weather: NONE });
  const openDay = (n: number | null) => {
    setOpen(n);
    window.scrollTo({ top: 0 });
  };
  const byStop = useMemo(() => new Map(days.flatMap((day) => day.stops.map((s) => [s.id, { stop: s, day }] as const))), [days]);
  const nothing = () => {};
  const plan: Plan = {
    trip,
    canEdit: false,
    isOwner: false,
    itinerary,
    review: null,
    days,
    people: [],
    places: NONE,
    loadingPlaces: false,
    weather: NONE,
    routes: NONE,
    hasMapsKey: true,
    hasAiKey: false,
    ...reading,
    reviewOf: () => undefined,
    titleOf: (day) => dayTitle(day, reading.naming(day)),
    photo: () => undefined,
    find: (id) => byStop.get(id),
    onPlan: NONE,
    busy: false,
    planning: false,
    act: async () => false,
    undo: async () => {},
    whenOf: () => undefined,
    sheet: null,
    openSheet: nothing,
    openStop: setStop,
    openPlace: nothing,
    hover,
    setHover,
    goTo: nothing,
    openDay,
  };
  const day = days.find((d) => d.dayNumber === open);
  const planned = days.some((d) => d.stops.length > 0);
  return (
    <PlanContext.Provider value={plan}>
      <Grid gap="16px" className="no-print" templateColumns="minmax(0, 1fr)">
        {planned && (
          <Box position={{ lg: "sticky" }} top="64px" zIndex={20} bg="bg" my="-6px" py="6px">
            <DayTabs open={open} />
          </Box>
        )}
        {day ? <DayView key={day.dayNumber} day={day} /> : <Whole planned={planned} />}
      </Grid>
      <OnPaper />
      <StopFacts stop={stop} onClose={() => setStop(null)} />
    </PlanContext.Provider>
  );
}

function Whole({ planned }: { planned: boolean }) {
  const { trip, itinerary, days, legs, openDay } = usePlan();
  const [beside] = useMediaQuery("(min-width: 992px)", { ssr: false });
  const n = daysBetween(trip.startDate, trip.endDate) + 1;
  const facts = [PACE[trip.travelStyle], WAY[trip.transportationMode]].filter(Boolean);
  // Without a plan the map shows the beds that are known.
  const beds = legs.flatMap((l) => getEffectiveStays(l).flatMap((s) => (s.coordinates ? [{ id: s.id, name: s.name, ...s.coordinates }] : [])));
  return (
    <>
      <Box>
        <Title as="h1" size={34} fontSize={{ base: "27px", md: "34px" }} overflowWrap="anywhere">
          {trip.title}
        </Title>
        <Text mt="4px" color="tx2" fontSize="15px" className="num">
          {spanWords(trip.startDate, trip.endDate)}, {plural(n, "day")}
          {legs.length > 0 && `, ${listWords([...new Set(legs.map((l) => l.name || l.baseCity))])}`}
        </Text>
      </Box>
      <Grid gap="22px" templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 1.2fr) minmax(0, 1fr)" }} alignItems="start">
        <Box position={{ lg: "sticky" }} top={planned ? "148px" : "84px"} order={{ base: 1, lg: 2 }}>
          {(planned || beds.length > 0) && (
            <Box position="relative" h={{ base: "260px", md: "340px", lg: "calc(100dvh - 168px)" }} minH={{ lg: "460px" }} borderRadius="26px" overflow="hidden" bg="map.water">
              {planned ? <TripRoutesMap onDay={openDay} /> : <RouteMap towns={beds} />}
            </Box>
          )}
        </Box>
        <Grid gap="14px" order={{ base: 2, lg: 1 }} templateColumns="minmax(0, 1fr)">
          {itinerary?.summary && (
            <Card p="14px 16px" bg="sunk" borderColor="transparent">
              <Text fontSize="15px" lineHeight={1.55} whiteSpace="pre-wrap">
                {itinerary.summary}
              </Text>
            </Card>
          )}
          {!planned && (
            <Note icon="route">The days aren’t planned yet. This is the trip so far.</Note>
          )}
          <Grid gap="12px" templateColumns={{ base: "minmax(0, 1fr)", xl: planned && beside ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)" }}>
            {planned
              ? days.map((d) => <DayCard key={d.dayNumber} day={d} />)
              : legs.map((l, i) => (
                  <Card key={l.id} p="14px">
                    <Flex gap="12px" align="center">
                      <DayDisc day={i + 1} size={36} />
                      <Box>
                        <Title as="h2" size={18}>
                          {l.name || l.baseCity}
                        </Title>
                        <Sub>{spanWords(l.startDate, l.leaveDate ?? l.endDate)}</Sub>
                      </Box>
                    </Flex>
                  </Card>
                ))}
          </Grid>
          <About facts={facts} />
        </Grid>
      </Grid>
    </>
  );
}

function About({ facts }: { facts: string[] }) {
  const { trip, legs } = usePlan();
  const stays = [...new Set(legs.flatMap((l) => getEffectiveStays(l).map((s) => s.name)))];
  const row = (icon: Parameters<typeof TIcon>[0]["name"], text: ReactNode) => (
    <Flex gap="10px" fontSize="14px" lineHeight={1.5}>
      <TIcon name={icon} size={18} color="tx2" mt="2px" />
      <Box minW={0} whiteSpace="pre-wrap" overflowWrap="anywhere">
        {text}
      </Box>
    </Flex>
  );
  return (
    <Card as="section" aria-label="About this trip" p="14px 16px">
      <Title as="h2" size={18} mb="10px">
        About this trip
      </Title>
      <Grid gap="8px">
        {facts.length > 0 && row("route", `${facts.join(", ")}, from ${clockOf(trip.dailyStartTime)} to ${clockOf(trip.dailyEndTime)}`)}
        {stays.length > 0 && row("bed", `Staying at ${listWords(stays)}`)}
        {trip.interests.length > 0 && row("heart", listWords(trip.interests))}
        {trip.notes && row("note", trip.notes)}
      </Grid>
    </Card>
  );
}

/** What a stop on a shared trip is. Votes and comments are for the people on it. */
function StopFacts({ stop, onClose }: { stop: ItineraryStop | null; onClose: () => void }) {
  const s = stop;
  const why = s?.notes || s?.visitIntel?.why;
  return (
    <Sheet isOpen={Boolean(s)} onClose={onClose} title={s ? stopTitle(s) : ""} sub={s ? [clockOf(s.arrivalTime) && clockOf(s.departureTime) && `${clockOf(s.arrivalTime)} to ${clockOf(s.departureTime)}`, s.visitDurationMinutes > 0 && spell(s.visitDurationMinutes)].filter(Boolean).join(", ") : undefined}>
      {s && (
        <Grid gap="14px" pt="6px" justifyItems="start">
          <Tag icon={stopIcon(s)}>{lookOfStop(s).label}</Tag>
          {why && (
            <Text fontSize="15px" lineHeight={1.55}>
              {why}
            </Text>
          )}
          {s.coordinates && (
            <Btn as="a" href={mapsUrl(s.coordinates)} target="_blank" rel="noreferrer" icon="nav" size="lg" w="full">
              Directions
            </Btn>
          )}
        </Grid>
      )}
    </Sheet>
  );
}

/** The whole plan as plain lines, only for printing. */
function OnPaper() {
  const { trip, days, titleOf } = usePlan();
  return (
    <Box display="none" sx={{ "@media print": { display: "block", color: "#000" } }}>
      <Title as="h1" size={26}>
        {trip.title}
      </Title>
      <p>{spanWords(trip.startDate, trip.endDate)}</p>
      {days.map((d) => (
        <Box key={d.dayNumber} mt="16px" sx={{ breakInside: "avoid" }}>
          <Title as="h2" size={17}>
            {longDay(d.date)}: {titleOf(d)}
          </Title>
          {d.stops.map((s) => (
            <Flex key={s.id} gap="12px" fontSize="13px" lineHeight={1.7}>
              <Box w="76px" flexShrink={0} className="num">
                {clockOf(s.arrivalTime)}
              </Box>
              <Box>{isReturn(s) ? `Back at ${s.placeName}` : stopTitle(s)}</Box>
            </Flex>
          ))}
        </Box>
      ))}
    </Box>
  );
}
