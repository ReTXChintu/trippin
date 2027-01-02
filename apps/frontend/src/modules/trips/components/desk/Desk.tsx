import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BrandMark } from "@/components/brand/BrandLogo";
import { NarrowContext } from "@/components/layout/narrow";
import { TIcon, type IconName } from "@/components/ui/icons";
import { Btn, Faces, Sheet, Title } from "@/components/ui/kit";
import { AskTrippin } from "@/modules/assistant/AskTrippin";
import { askPlace } from "@/modules/assistant/spot";
import { useAsk } from "@/store/askStore";
import { PlanSheets } from "@/modules/itinerary/components/trip/PlanSheets";
import { usePlan, type TripTab } from "@/modules/itinerary/components/trip/usePlan";
import { useItineraryQuery } from "@/modules/itinerary/hooks/useItinerary";
import { BookedTab } from "@/modules/trips/components/tabs/BookedTab";
import { CrewTab } from "@/modules/trips/components/tabs/CrewTab";
import { PackTab } from "@/modules/trips/components/tabs/PackTab";
import { PlacesTab } from "@/modules/trips/components/tabs/PlacesTab";
import { getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import { plural } from "@/utils/words";
import { DeskDays } from "./DeskDays";
import { DeskGhost } from "./DeskGhost";
import { DeskMap } from "./DeskMap";
import { emptyDaysOf } from "./desk-days";
import { DeskContext, type Desk as DeskShared } from "./useDesk";
import { useDeskDrag } from "./useDeskDrag";

/** From this width up a trip is one screen: the days, the map and the places side by side. */
export const DESK = "(min-width: 1100px)";

const SIDE = 24;
const clamp = (low: number, n: number, high: number) => Math.round(Math.min(high, Math.max(low, n)));

function useWidth(): number {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return w;
}

/** The whole trip on a laptop: your days on the left, the map in the middle, and every place on the
 * right to drag onto them. What's booked and the bag are behind the places. */
export function Desk({ tab, view, city, day, when }: { tab: TripTab | null; view: string | null; city: string | null; day: number | null; when: string }) {
  const plan = usePlan();
  const { trip, days: planned, goTo } = plan;
  const { isLoading } = useItineraryQuery(trip.id);
  const frame = useMemo(() => emptyDaysOf(trip), [trip]);
  const days = planned.length ? planned : frame;
  const [town, setTown] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<number | null>(null);
  const { drag, grabPlace, grabStop } = useDeskDrag(days);

  // Places come first: a trip with no days yet opens on choosing them.
  // It stays there when the first place lands on a day.
  const [auto, setAuto] = useState<TripTab | null>(null);
  if (auto === null && !isLoading) setAuto(planned.length ? "plan" : "places");
  const at = tab ?? auto ?? "plan";
  const [last, setLast] = useState<"plan" | "places">(at === "places" ? "places" : "plan");
  const mode = at === "plan" || at === "places" ? at : last;
  if (mode !== last) setLast(mode);
  const choosing = mode === "places" && (at === "places" || at === "crew");
  const side: "places" | "booked" | "pack" = at === "booked" || at === "pack" ? at : "places";
  // The crew opens over whatever was there.
  const before = useRef<TripTab>(mode);
  useEffect(() => {
    if (at !== "crew") before.current = at;
  }, [at]);

  const width = useWidth();
  const left = choosing ? clamp(290, width * 0.225, 400) : clamp(366, width * 0.285, 520);
  const right = choosing ? clamp(500, width * 0.46, 1180) : clamp(344, width * 0.275, 600);

  const spot = { left: left + SIDE, right: right + SIDE, choosing };
  const asking = useAsk((s) => s.open);

  const desk: DeskShared = { days, choosing, chipRoom: Math.floor((left - 32 - 75 + 6) / 51), town, setTown, overDay: drag.pointer ? drag.drop.day : overDay, setOverDay, drag, grabPlace, grabStop };

  return (
    <DeskContext.Provider value={desk}>
      <Box as="main" position="fixed" inset={0} overflow="hidden" bg="map.water" data-dragging={drag.pointer ? "" : undefined} sx={{ "&[data-dragging], &[data-dragging] *": { cursor: "grabbing !important" } }}>
        <DeskMap left={left + SIDE} right={right + SIDE + (asking ? askPlace(width, spot).map : 0)} openDay={day && days.some((d) => d.dayNumber === day) ? day : null} />
        <DeskBar mode={mode} when={width >= 1240 ? when : ""} />
        <Panel label="Your days" left={`${SIDE}px`} w={left}>
          <DeskDays open={day} />
        </Panel>
        <Panel label="Places, bookings and bag" right={`${SIDE}px`} w={right} places taking={drag.held?.kind === "stop" && Boolean(drag.pointer)} over={drag.drop.out}>
          <SideTabs side={side} mode={mode} />
          <NarrowContext.Provider value={right < 760}>
            <Kept on={side === "places"}>
              <PlacesTab view={view} city={city} />
            </Kept>
            <Kept on={side === "booked"}>
              <BookedTab view={view} />
            </Kept>
            <Kept on={side === "pack"}>
              <PackTab />
            </Kept>
          </NarrowContext.Provider>
        </Panel>
      </Box>
      <Sheet isOpen={at === "crew"} onClose={() => goTo(before.current)} title="The crew" width={1120}>
        <CrewTab view={view} />
      </Sheet>
      <AskTrippin spot={spot} day={choosing ? null : day} tab={side === "places" ? mode : side} />
      <DeskGhost />
      <PlanSheets />
    </DeskContext.Provider>
  );
}

/** A rounded sheet lying on the map. */
function Panel({ label, w, places, taking, over, children, ...at }: { label: string; w: number; left?: string; right?: string; places?: boolean; /** A stop is being dragged: it can be dropped here. */ taking?: boolean; over?: boolean; children: ReactNode }) {
  return (
    <Flex
      as="section"
      aria-label={label}
      data-desk-places={places ? "" : undefined}
      position="absolute"
      top="76px"
      bottom="20px"
      {...at}
      w={`${w}px`}
      direction="column"
      overflow="hidden"
      borderRadius="28px"
      bg="bg"
      boxShadow="ds2"
      outline={over ? "3px solid var(--bad)" : taking ? "2px dashed var(--line2)" : "none"}
      outlineOffset="-2px"
      transition="width .3s cubic-bezier(.2,1,.4,1)"
      sx={{ "@media (prefers-reduced-motion: reduce)": { transition: "none" } }}
      zIndex={2}
    >
      {children}
    </Flex>
  );
}

/** One side page, left as it was once it's been opened. */
function Kept({ on, children }: { on: boolean; children: ReactNode }) {
  const [seen, setSeen] = useState(on);
  if (on && !seen) setSeen(true);
  if (!seen) return null;
  return (
    <Box display={on ? "block" : "none"} data-desk-scroll={on ? "" : undefined} flex={1} minH={0} overflowY="auto" overscrollBehavior="contain" px="18px" pt="14px" pb="20px" sx={{ scrollbarWidth: "thin" }}>
      {children}
    </Box>
  );
}

/** What the right side shows, each with what is left to do there. */
function SideTabs({ side, mode }: { side: "places" | "booked" | "pack"; mode: TripTab }) {
  const { trip, legs, places, goTo } = usePlan();
  const nights = legs.reduce((n, l) => n + getUncoveredNights(l).length, 0);
  const booked = new Set(trip.bookings.map((b) => b.transferId).filter(Boolean));
  const open = nights + (trip.transfers ?? []).filter((t) => !booked.has(t.id)).length;
  const left = trip.checklist.filter((i) => !i.done).length;
  const tabs: { key: typeof side; label: string; icon: IconName; sub: string; due?: boolean; go: () => void }[] = [
    { key: "places", label: "Places", icon: "pin", sub: plural(places.size, "place"), go: () => goTo(mode) },
    { key: "booked", label: "Booked", icon: "ticket", sub: open ? `${open} to book` : trip.bookings.length ? "All booked" : "Beds, tickets", due: open > 0, go: () => goTo("booked") },
    { key: "pack", label: "Bag", icon: "bag", sub: left ? `${left} to pack` : trip.checklist.length ? "All packed" : "Empty", due: left > 0, go: () => goTo("pack") },
  ];
  return (
    <Flex as="nav" aria-label="Places, bookings and bag" p="6px" gap="2px" bg="sunk" flexShrink={0}>
      {tabs.map((t) => {
        const on = t.key === side;
        return (
          <Button key={t.key} type="button" variant="unstyled" aria-current={on ? "page" : undefined} display="flex" alignItems="center" justifyContent="center" gap="9px" flex={1} minW={0} h="52px" px="8px" borderRadius="22px" bg={on ? "bg" : "transparent"} boxShadow={on ? "ds1" : "none"} _hover={on ? undefined : { bg: "sf" }} onClick={t.go}>
            <TIcon name={t.icon} size={20} />
            <Box textAlign="left" minW={0}>
              <Text fontSize="14px" lineHeight={1.25} fontWeight={700}>
                {t.label}
              </Text>
              <Text fontSize="12px" lineHeight={1.3} fontWeight={600} color={t.due ? "warn" : "tx2"} noOfLines={1} className="num">
                {t.sub}
              </Text>
            </Box>
          </Button>
        );
      })}
    </Flex>
  );
}

const Pill = ({ children, ...rest }: { children: ReactNode } & React.ComponentProps<typeof Flex>) => (
  <Flex align="center" h="48px" borderRadius="full" bg="sf" boxShadow="ds1" flexShrink={0} {...rest}>
    {children}
  </Flex>
);

/** Along the top: back to all trips, the trip's name, choosing or planning, undo, the crew, share. */
function DeskBar({ mode, when }: { mode: "plan" | "places"; when: string }) {
  const { trip, people, itinerary, canEdit, undo, busy, openSheet, goTo } = usePlan();
  const undoing = canEdit && itinerary?.undoLabel;
  const modes: { key: "places" | "plan"; label: string; icon: IconName }[] = [
    { key: "places", label: canEdit ? "Choose places" : "Places", icon: "heart" },
    { key: "plan", label: "My days", icon: "route" },
  ];
  return (
    <Flex as="header" position="absolute" top="14px" left={`${SIDE}px`} right={`${SIDE}px`} gap="10px" align="center" zIndex={3} pointerEvents="none" sx={{ "& > *": { pointerEvents: "auto" } }}>
      <Flex flex="1 1 0" gap="10px" minW={0}>
        <Pill as={Link} to="/dashboard" pl="7px" pr="16px" gap="9px" fontSize="14px" fontWeight={700} _hover={{ bg: "sunk" }} _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "2px" }}>
          <BrandMark size={34} />
          All trips
        </Pill>
        <Pill px="18px" gap="10px" minW={0} flexShrink={1}>
          <Title as="p" size={18} noOfLines={1} wordBreak="break-all" minW="40px">
            {trip.title}
          </Title>
          {when && (
            <Text fontSize="13px" color="tx2" noOfLines={1} flexShrink={9} minW={0} wordBreak="break-all" className="num">
              {when}
            </Text>
          )}
        </Pill>
      </Flex>
      <Pill role="group" aria-label="What you’re doing" p="4px" gap="2px">
        {modes.map((m) => {
          const on = m.key === mode;
          return (
            <Button key={m.key} type="button" variant="unstyled" aria-pressed={on} display="inline-flex" alignItems="center" gap="8px" h="40px" px="16px" borderRadius="full" bg={on ? "tx" : "transparent"} color={on ? "bg" : "tx"} fontSize="14px" fontWeight={700} _hover={on ? undefined : { bg: "sunk" }} onClick={() => goTo(m.key)}>
              <TIcon name={m.icon} size={18} />
              {m.label}
            </Button>
          );
        })}
      </Pill>
      <Flex flex="1 1 0" gap="10px" justify="flex-end" minW={0}>
        {undoing && (
          <Btn variant="unstyled" display="inline-flex" alignItems="center" h="48px" px="17px" borderRadius="full" bg="sf" boxShadow="ds1" fontSize="14px" icon="undo" isDisabled={busy} title={`Undo: ${undoing}`} _hover={{ bg: "sunk" }} onClick={() => void undo()}>
            Undo
          </Btn>
        )}
        <Button variant="unstyled" h="48px" px="8px" display="flex" alignItems="center" borderRadius="full" bg="sf" boxShadow="ds1" aria-label={`The crew, ${plural(people.length, "person", "people")}`} title="The crew" _hover={{ bg: "sunk" }} onClick={() => goTo("crew")}>
          {people.length > 1 ? <Faces people={people} size={32} max={4} /> : <TIcon name="crew" size={22} style={{ margin: "0 6px" }} />}
        </Button>
        <Btn h="48px" icon="share" borderRadius="full" boxShadow="ds1" onClick={() => openSheet({ t: "more" })}>
          Share
        </Btn>
      </Flex>
    </Flex>
  );
}
