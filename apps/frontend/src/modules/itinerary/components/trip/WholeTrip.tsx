import { Box, Flex, Grid, Text, useMediaQuery } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { TIcon } from "@/components/ui/icons";
import { Btn, Card, Milestone, Note, Photo, SkyBar, Sub, Title, VerdictTag } from "@/components/ui/kit";
import { TripRoutesMap } from "@/modules/itinerary/components/map/TripRoutesMap";
import { useIdeasQuery } from "@/modules/itinerary/hooks/useItinerary";
import type { ItineraryDay } from "@/modules/itinerary/types";
import { dayTotals, isTransfer, lookOfStop, stopIcon } from "@/modules/itinerary/utils/timeline";
import { getEffectiveStays, getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import { dateNumber, daysBetween, longDay, minutesOf, plural, shortName, spell, todayYmd, weekday } from "@/utils/words";
import { Checks } from "./Checks";
import { DragGhost } from "./DragGhost";
import { IdeaShelf } from "./IdeaShelf";
import { TimeGrid } from "./TimeGrid";
import { useGridDrag } from "./useGridDrag";
import { usePlan } from "./usePlan";

/** Every day at once. On a big screen that's a week view you can drag in, beside the map and the
 * ideas; on a phone, a card for each day under the map. */
export function WholeTrip() {
  const { days, trip, openDay } = usePlan();
  const [big] = useMediaQuery("(min-width: 768px)", { ssr: false });
  const today = days.find((d) => d.date === todayYmd());
  return (
    <Grid gap={{ base: "14px", md: "18px" }}>
      {today && (
        <Note tone="sun" icon="nav" action={<Btn as={Link} to={`/trips/${trip.id}/today`} size="sm">What’s next</Btn>}>
          You’re on this trip. Today is day {today.dayNumber}.
        </Note>
      )}
      {!big && <PhoneMap onDay={openDay} />}
      <Towns />
      <Checks />
      {big ? <Planner /> : <DayCards />}
    </Grid>
  );
}

const PhoneMap = ({ onDay }: { onDay: (n: number) => void }) => (
  <Box position="relative" h="260px" borderRadius="26px" overflow="hidden" bg="map.water">
    <TripRoutesMap onDay={onDay} />
  </Box>
);

/** The grid, and beside it the map and what isn't used yet. */
function Planner() {
  const { days, trip, canEdit, openDay } = usePlan();
  const drag = useGridDrag();
  const { data } = useIdeasQuery(trip.id, canEdit);
  const [side] = useMediaQuery("(min-width: 1280px)", { ssr: false });
  const shelf = <IdeaShelf onGrab={drag.grabIdea} dropping={drag.placing?.fromDay !== undefined && !drag.placing.saving} taking={drag.out} />;
  const map = (
    <Box position="relative" h={side ? "430px" : "360px"} borderRadius="26px" overflow="hidden" bg="map.water">
      <TripRoutesMap onDay={openDay} hoverDay={drag.placing?.day} />
    </Box>
  );
  return (
    <Box data-dragging={drag.pointer ? "" : undefined} sx={{ "&[data-dragging], &[data-dragging] *": { cursor: "grabbing !important" } }}>
      <Grid templateColumns={side ? "minmax(0,1fr) 372px" : "minmax(0,1fr)"} gap="22px" alignItems="start">
        {!side && (
          <Grid templateColumns={canEdit ? { base: "minmax(0,1fr)", lg: "minmax(0,1fr) minmax(0,1fr)" } : "minmax(0,1fr)"} gap="18px" alignItems="start">
            {map}
            {shelf}
          </Grid>
        )}
        <TimeGrid days={drag.grid} placing={drag.placing} onGrab={drag.grabStop} justDragged={drag.justDragged} />
        {side && (
          <Grid gap="18px" position={days.length ? "sticky" : "static"} top="80px" maxH="calc(100dvh - 96px)" overflowY="auto" overscrollBehavior="contain" mx="-8px" px="8px" pb="8px" sx={{ scrollbarWidth: "thin" }}>
            {map}
            {shelf}
          </Grid>
        )}
      </Grid>
      {drag.placing && drag.pointer && <DragGhost placing={drag.placing} out={drag.out} x={drag.pointer.x} y={drag.pointer.y} ideas={data?.ideas ?? []} />}
    </Box>
  );
}

/** Each town with its nights and bed, and how long it takes to get to the next. */
function Towns() {
  const { legs, days, goTo } = usePlan();
  if (legs.length < 2) return null;
  const drive = (legId: string) => {
    const move = days.find((d) => d.legId === legId && d.stops.some(isTransfer))?.stops.find(isTransfer);
    if (!move) return undefined;
    const m = (minutesOf(move.departureTime) ?? 0) - (minutesOf(move.arrivalTime) ?? 0);
    return m > 0 ? m : move.travelDurationMinutes || undefined;
  };
  return (
    <Flex as="section" aria-label="Where you stay" overflowX="auto" align="stretch" gap="4px" sx={{ scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
      {legs.map((leg, i) => {
        const nights = daysBetween(leg.startDate, leg.leaveDate ?? leg.endDate);
        const bed = getEffectiveStays(leg)[0];
        const gaps = getUncoveredNights(leg).length;
        const minutes = i > 0 ? drive(leg.id) : undefined;
        return (
          <Flex key={leg.id} flex={`${nights + 2} 1 0`} minW="fit-content" align="stretch">
            {i > 0 && (
              <Flex w="66px" flexShrink={0} direction="column" align="center" justify="center" color="tx2" fontSize="12px" fontWeight={700} className="num">
                <TIcon name="cab" size={20} />
                {minutes !== undefined && spell(minutes)}
              </Flex>
            )}
            <Card
              as="button"
              type="button"
              flex={1}
              minW="140px"
              minH="58px"
              px="14px"
              py="9px"
              textAlign="left"
              borderRadius="16px"
              _hover={{ bg: "sunk" }}
              _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "-3px" }}
              onClick={() => goTo("booked", "stays", leg.id)}
            >
              <Title as="h3" size={16}>
                {leg.name || leg.baseCity}
              </Title>
              <Sub className="num">
                {nights === 0 ? "Just the day" : plural(nights, "night")}
                {nights > 0 && (
                  <Box as="span" color={gaps > 0 ? "warn" : undefined} fontWeight={gaps > 0 ? 700 : undefined}>
                    , {gaps === 0 && bed ? shortName(bed.name) : bed ? `${plural(gaps, "night")} without a bed` : "no bed yet"}
                  </Box>
                )}
              </Sub>
            </Card>
          </Flex>
        );
      })}
    </Flex>
  );
}

function DayCards() {
  const { days } = usePlan();
  return (
    <>
      <Title as="h2" size={20} mt="4px">
        Day by day
      </Title>
      <Grid gap="12px">
        {days.map((d) => (
          <DayCard key={d.dayNumber} day={d} />
        ))}
      </Grid>
      <IdeaShelf />
    </>
  );
}

/** A day at a glance: its date, what it's about, how full it is, and its photos. */
export function DayCard({ day }: { day: ItineraryDay }) {
  const { lineOf, reviewOf, titleOf, openDay, photo, places } = usePlan();
  const line = lineOf(day);
  const review = reviewOf(day.dayNumber);
  const today = day.date === todayYmd();
  const done = day.stops.filter((s) => s.status === "done").length;
  const seen = [...new Map(day.stops.filter((s) => s.placeId && photo(s.placeId, 160)).map((s) => [s.placeId, s])).values()].slice(0, 5);
  return (
    <Card
      as="button"
      type="button"
      textAlign="left"
      w="full"
      p="12px"
      borderColor={today ? `var(--d${((day.dayNumber - 1) % 8) + 1})` : "ln"}
      _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "2px" }}
      onClick={() => openDay(day.dayNumber)}
    >
      <Flex align="center" gap="12px">
        <Milestone day={day.dayNumber} top={dateNumber(day.date)} bottom={weekday(day.date).slice(0, 3)} w={50} />
        <Box flex={1} minW={0}>
          <Text as="span" srOnly>
            {longDay(day.date)}.
          </Text>
          <Title as="h3" size={16.5} noOfLines={2}>
            {titleOf(day)}
          </Title>
          <Sub mt="2px" className="num">
            {[today && "Today", dayTotals(line, false), done > 0 && `${done} done`].filter(Boolean).join(", ")}
          </Sub>
        </Box>
        {review && line.blocks.length > 0 && <VerdictTag verdict={review.verdict} />}
      </Flex>
      {line.blocks.length > 0 && <SkyBar mt="10px" blocks={line.blocks.map((b) => ({ from: b.arrive, to: b.leave, travel: b.travels }))} sunset={line.sunset} day={day.dayNumber} />}
      {seen.length > 0 && (
        <Flex gap="6px" mt="10px">
          {seen.map((s) => (
            <Photo key={s.id} src={photo(s.placeId, 160)} icon={stopIcon(s, places.get(s.placeId))} alt={lookOfStop(s, places.get(s.placeId)).label} flex="1 1 0" minW={0} h="50px" borderRadius="10px" iconSize={18} />
          ))}
        </Flex>
      )}
    </Card>
  );
}
