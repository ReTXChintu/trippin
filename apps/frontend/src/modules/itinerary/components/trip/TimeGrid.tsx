import { Box, Flex, Grid, Text } from "@chakra-ui/react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { TIcon, type IconName } from "@/components/ui/icons";
import { Milestone, Photo, VerdictTag } from "@/components/ui/kit";
import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import { dayTotals, isMealSlot, rideIcon, stopIcon, stopTitle, takesStops, type DayTimeline, type StopBlock } from "@/modules/itinerary/utils/timeline";
import { clock, dateNumber, longDay, minutesOf, spell, weekday } from "@/utils/words";
import { usePlan, type Placing } from "./usePlan";

/** An hour of the day, in pixels. */
const HOUR = 46;
const AXIS = 52;
const MIN_COL = 128;
/** A day once the grid scrolls sideways. */
const SIDE_COL = 148;

export interface GridDay {
  day: ItineraryDay;
  line: DayTimeline;
  /** Drawn with something held over it: the times aren't worked out yet. */
  rough: boolean;
}

interface TimeGridProps {
  days: GridDay[];
  placing: Placing | null;
  onGrab: (stop: ItineraryStop, day: ItineraryDay, e: ReactPointerEvent) => void;
  /** Set for a moment after a drag, so letting go isn't also a press. */
  justDragged: () => boolean;
}

/** The trip as a week view: a column for each day, stops at their hours, the sunset right across. */
export function TimeGrid({ days, placing, onGrab, justDragged }: TimeGridProps) {
  const { openStop, openDay, reviewOf, titleOf, canEdit } = usePlan();
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rides = days.map(({ day }) => {
    const r = reviewOf(day.dayNumber);
    const there = r?.arrival && { from: minutesOf(r.arrival.at) ?? 0, to: minutesOf(r.arrival.ready) ?? 0, title: r.arrival.title, icon: rideIcon(r.arrival.type) };
    const home = r?.home && { from: minutesOf(r.home.leaveBy) ?? 0, to: minutesOf(r.home.at) ?? 0, title: r.home.title, icon: rideIcon(r.home.type) };
    return [there, home].filter((x): x is { from: number; to: number; title: string; icon: IconName } => Boolean(x && x.to > x.from));
  });
  const starts = [...days.flatMap(({ line }) => line.blocks.map((b) => b.arrive)), ...rides.flat().map((r) => r.from)];
  const ends = [...days.flatMap(({ line }) => line.blocks.map((b) => b.leave)), ...rides.flat().map((r) => r.to)];
  const top = starts.length ? Math.floor((Math.min(...starts) - 15) / 60) * 60 : 480;
  const bottom = ends.length ? Math.max(top + 600, Math.ceil((Math.max(...ends) + 15) / 60) * 60) : 1440;
  const y = (m: number) => ((m - top) / 60) * HOUR;
  const height = y(bottom);
  const hours: number[] = [];
  for (let h = Math.ceil(top / 60) + 1; h * 60 < bottom; h += 2) hours.push(h * 60);
  const sunset = days.find((d) => d.line.blocks.length)?.line.sunset ?? days[0]?.line.sunset ?? 1100;
  const sideways = width > 0 && width < AXIS + days.length * MIN_COL;
  const glow = (y(sunset) / height) * 100;
  const cols = `${AXIS}px repeat(${days.length}, ${sideways ? `${SIDE_COL}px` : "minmax(0, 1fr)"})`;

  return (
    <Box
      ref={wrap}
      minW={0}
      // Its own scroll area when the days don't fit side by side, so the days' names stay in view.
      {...(sideways ? { overflow: "auto", maxH: "calc(100dvh - 120px)", mr: "-8px", pr: "8px" } : {})}
    >
      <Grid templateColumns={cols} columnGap="8px" position="sticky" top={sideways ? 0 : "64px"} zIndex={6} bg="bg" minW={sideways ? "max-content" : 0}>
        <Box position="sticky" left={0} bg="bg" zIndex={1} />
        {days.map(({ day, line }) => {
          const review = reviewOf(day.dayNumber);
          const title = titleOf(day);
          return (
            <Box
              key={day.dayNumber}
              as="button"
              type="button"
              onClick={() => openDay(day.dayNumber)}
              aria-label={`${longDay(day.date)}. ${title}. ${dayTotals(line)}${review ? `. ${review.verdict}` : ""}. Open the day`}
              textAlign="left"
              borderRadius="16px"
              px="4px"
              pt="6px"
              pb="10px"
              minW={0}
              alignSelf="stretch"
              display="flex"
              flexDirection="column"
              alignItems="stretch"
              _hover={{ bg: "sunk" }}
              _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "-3px" }}
            >
              <Flex align="center" justify="space-between" gap="4px" mb="6px">
                <Milestone day={day.dayNumber} top={dateNumber(day.date)} bottom={weekday(day.date).slice(0, 3)} w={42} />
                {review && line.blocks.length > 0 && <VerdictTag verdict={review.verdict} px="8px" />}
              </Flex>
              <Text fontFamily="heading" fontWeight={800} fontSize="14.5px" lineHeight={1.15} noOfLines={2}>
                {title}
              </Text>
              <Text fontSize="12px" lineHeight={1.4} color="tx2" mt="4px" className="num">
                {line.blocks.length === 0 ? "Free all day" : [line.travel > 0 && `${spell(line.travel)} travel`, `${line.back ? "home" : "done"} ${clock(line.end)}`].filter(Boolean).join(", ")}
              </Text>
            </Box>
          );
        })}
      </Grid>

      <Grid templateColumns={cols} columnGap="8px" position="relative" minW={sideways ? "max-content" : 0}>
        <Box position="sticky" left={0} zIndex={5} bg={sideways ? "bg" : undefined} h={`${height}px`} aria-hidden>
          {hours.map((h) =>
            Math.abs(h - sunset) < 34 ? null : (
              <Text key={h} position="absolute" right="6px" top={`${y(h)}px`} transform="translateY(-50%)" fontSize="11.5px" fontWeight={600} color="tx2" whiteSpace="nowrap" className="num">
                {clock(h)}
              </Text>
            ),
          )}
          <Text position="absolute" right="2px" top={`${y(sunset)}px`} transform="translateY(-50%)" px="7px" py="2px" borderRadius="full" bg="sun" color="#2a0f06" fontSize="11.5px" fontWeight={800} className="num">
            {clock(sunset, true)}
          </Text>
        </Box>

        {days.map(({ day, line, rough }, i) => {
          const over = placing?.day === day.dayNumber;
          const color = `var(--d${((day.dayNumber - 1) % 8) + 1})`;
          return (
            <Box
              key={day.dayNumber}
              data-day={day.dayNumber}
              data-from={top}
              data-minutes={bottom - top}
              position="relative"
              h={`${height}px`}
              minW={0}
              borderRadius="16px"
              borderWidth="1px"
              borderColor={over ? color : "ln"}
              boxShadow={over ? `0 0 0 2px ${color}` : undefined}
              bg={`linear-gradient(180deg, var(--card) 0, var(--card) ${Math.max(0, glow - 14)}%, var(--suns) ${glow}%, var(--soft) ${Math.min(100, glow + 9)}%, var(--soft) 100%)`}
              transition="box-shadow .15s"
            >
              {/* Pressing the empty part of a day opens it. */}
              <Box position="absolute" inset={0} cursor="pointer" onClick={() => !justDragged() && openDay(day.dayNumber)} />
              {line.blocks.length === 0 && (
                <Flex position="absolute" insetX="8px" top="20px" direction="column" align="center" gap="6px" color="tx2" fontSize="12.5px" textAlign="center" pointerEvents="none">
                  <TIcon name={day.dayType === "transfer" ? "cab" : "beach"} size={24} />
                  {day.dayType === "transfer" ? "On the way" : canEdit && takesStops(day) ? "Free. Drop something here" : "Free all day"}
                </Flex>
              )}
              {rides[i].map((r) => (
                <Ride key={r.title + r.from} top={y(r.from)} height={y(r.to) - y(r.from)} {...r} />
              ))}
              {line.blocks.map((b, k) => (
                <GridStop
                  key={b.stop.id}
                  block={b}
                  before={line.blocks[k - 1]}
                  day={day}
                  color={color}
                  y={y}
                  rough={rough}
                  held={placing?.id === b.stop.id}
                  saving={Boolean(placing?.saving)}
                  grabbable={canEdit}
                  onGrab={(e) => onGrab(b.stop, day, e)}
                  onOpen={() => !justDragged() && openStop(b.stop)}
                />
              ))}
            </Box>
          );
        })}

        <Box position="absolute" left={`${AXIS - 4}px`} right={0} top={`${y(sunset)}px`} borderTop="2px solid" borderColor="sun" pointerEvents="none" zIndex={1} />
      </Grid>
    </Box>
  );
}

/** The way there, or home. */
function Ride({ top, height, title, icon, from, to }: { top: number; height: number; title: string; icon: IconName; from: number; to: number }) {
  return (
    <Flex position="absolute" left="4px" right="4px" top={`${top + 1}px`} h={`${Math.max(24, height - 2)}px`} borderRadius="11px" bg="tx" color="bg" px="8px" py="5px" gap="6px" align="flex-start" overflow="hidden" fontSize="12px" fontWeight={700} lineHeight={1.2} pointerEvents="none" title={`${title}, ${clock(from)} to ${clock(to)}`}>
      <TIcon name={icon} size={15} />
      <Box minW={0} noOfLines={Math.max(1, Math.floor((height - 8) / 14))}>
        {title}
      </Box>
    </Flex>
  );
}

function GridStop({
  block: b,
  before,
  day,
  color,
  y,
  rough,
  held,
  saving,
  grabbable,
  onGrab,
  onOpen,
}: {
  block: StopBlock;
  before?: StopBlock;
  day: ItineraryDay;
  color: string;
  y: (m: number) => number;
  rough: boolean;
  held: boolean;
  saving: boolean;
  grabbable: boolean;
  onGrab: (e: ReactPointerEvent) => void;
  onOpen: () => void;
}) {
  const { photo, places, setHover } = usePlan();
  const s = b.stop;
  const top = y(b.arrive) + 1;
  const h = Math.max(24, y(b.leave) - y(b.arrive) - 2);
  const src = h >= 38 ? photo(s.placeId, 240) : undefined;
  const slot = isMealSlot(s);
  const bad = b.issue?.level === "bad";
  const off = s.status === "skipped";
  const place = places.get(s.placeId);
  // The way here, when there's room between the two blocks to say it.
  const from = before ? y(before.arrive) + Math.max(24, y(before.leave) - y(before.arrive) - 2) + 1 : 0;
  const between = before ? top - from : 0;
  const minutes = b.hop?.minutes ?? 0;
  const ring = held ? `0 0 0 3px ${color}` : bad ? "0 0 0 2.5px var(--bad)" : undefined;
  const words = `${stopTitle(s)}, ${clock(b.arrive)} to ${clock(b.leave)}${b.issue ? `. ${b.issue.text}` : ""}`;

  return (
    <>
      {minutes >= 15 && between >= 15 && !rough && (
        <Flex position="absolute" left={0} right={0} top={`${from}px`} h={`${between}px`} align="center" justify="center" gap="4px" fontSize="11.5px" fontWeight={700} color="tx2" pointerEvents="none" className="num">
          <TIcon name={b.hop?.walks ? "walk" : "cab"} size={15} />
          {spell(minutes).replace(/ min$/, minutes >= 60 ? "" : " min")}
        </Flex>
      )}
      <Box
        as="button"
        type="button"
        aria-label={words}
        title={b.issue ? b.issue.text : undefined}
        onPointerDown={grabbable ? onGrab : undefined}
        onClick={onOpen}
        onMouseEnter={() => setHover(s.id)}
        onMouseLeave={() => setHover(null)}
        position="absolute"
        left="4px"
        right="4px"
        top={`${top}px`}
        h={`${h}px`}
        zIndex={held ? 4 : 2}
        borderRadius="11px"
        overflow="hidden"
        textAlign="left"
        bg="sf"
        border={slot ? `1.5px dashed ${color}` : undefined}
        boxShadow={ring}
        opacity={off ? 0.5 : held && saving ? 0.75 : 1}
        cursor={grabbable && !s.locked && !b.travels ? "grab" : "pointer"}
        sx={{ touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none" }}
        transition="top .28s cubic-bezier(.3,.9,.3,1), height .28s, box-shadow .15s"
        _hover={{ zIndex: 3, boxShadow: ring ?? "0 6px 16px rgba(8,48,44,.28)" }}
        _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "1px", zIndex: 5 }}
      >
        {src ? (
          <>
            <Photo src={src} icon={stopIcon(s, place)} position="absolute" inset={0} />
            <Box position="absolute" inset={0} bg="linear-gradient(180deg, rgba(4,24,22,.12), rgba(4,24,22,.82))" />
          </>
        ) : (
          !slot && <Box position="absolute" inset={0} bg={color} opacity={0.18} />
        )}
        {(s.locked || s.status === "done") && h >= 40 && (
          <Flex position="absolute" top="5px" right="5px" w="20px" h="20px" borderRadius="full" align="center" justify="center" bg="sf" color="tx" aria-hidden>
            <TIcon name={s.status === "done" ? "check" : "lock"} size={13} />
          </Flex>
        )}
        <Box position="absolute" left={0} right={0} bottom={0} px="8px" pt="4px" pb={h < 30 ? "4px" : "6px"} fontSize="12.5px" lineHeight={1.2} fontWeight={700} color={src ? "#fff" : "tx"}>
          <Box noOfLines={h >= 62 ? 2 : 1} textDecoration={off ? "line-through" : undefined}>
            {stopTitle(s)}
          </Box>
          {h >= 42 && !rough && (
            <Box fontSize="11.5px" fontWeight={600} opacity={0.92} noOfLines={1} className="num">
              {clock(b.arrive)}
              {h >= 68 && `, ${spell(b.leave - b.arrive)}`}
            </Box>
          )}
        </Box>
        <Box as="span" srOnly>
          {longDay(day.date)}
        </Box>
      </Box>
    </>
  );
}
