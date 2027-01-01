import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { closestCenter, DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useState, type ReactNode } from "react";
import { TIcon } from "@/components/ui/icons";
import { IconBtn, Photo, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { dragWords } from "@/utils/drag-words";
import type { DayJourney, FreeGap, ItineraryDay } from "@/modules/itinerary/types";
import {
  DAY_PARTS,
  hintFor,
  isMeal,
  isMealSlot,
  mealLabel,
  partOf,
  rideIcon,
  stationOf,
  stopIcon,
  stopLine,
  stopTitle,
  takesStops,
  type DayPart,
  type DayTimeline,
  type Hop,
  type StopBlock,
} from "@/modules/itinerary/utils/timeline";
import { mapsUrl } from "./sheets/maps-url";
import { ampm, clock, clockDigits, clockOf, kmWords, minutesOf, shortName, spell } from "@/utils/words";
import { usePlan } from "./usePlan";

const TIME = { base: "38px", sm: "48px" };

/** A row of the day: a time (or nothing), the line with a mark on it, and what's beside it. */
function SpineRow({ part, minutes, mark, first, last, faded, children }: { part: DayPart; minutes?: number; mark?: ReactNode; first?: boolean; last?: boolean; faded?: boolean; children: ReactNode }) {
  return (
    <Flex position="relative" gap={{ base: "6px", sm: "8px" }} opacity={faded ? 0.3 : 1} transition="opacity .2s">
      <Box w={TIME} flexShrink={0} textAlign="right" pt={minutes === undefined ? 0 : "15px"} lineHeight={1.1} className="num">
        {minutes !== undefined && (
          <>
            <Text fontSize={{ base: "13px", sm: "14px" }} fontWeight={800}>
              {clockDigits(minutes)}
            </Text>
            <Text fontSize="11.5px" fontWeight={600} color="tx2" mt="2px">
              {ampm(minutes)}
            </Text>
          </>
        )}
      </Box>
      <Box position="relative" w="28px" flexShrink={0}>
        <Box position="absolute" left="12px" w="4px" top={first ? "24px" : 0} bottom={last ? "auto" : 0} h={last ? "24px" : undefined} bg={DAY_PARTS[part].color} />
        {mark && (
          <Flex position="relative" justify="center" pt="11px">
            {mark}
          </Flex>
        )}
      </Box>
      <Box flex={1} minW={0}>
        {children}
      </Box>
    </Flex>
  );
}

/** "Morning", "Golden hour, sun sets at 6:25 pm". */
function PartHeading({ part, sunset }: { part: DayPart; sunset: number }) {
  const { label, icon } = DAY_PARTS[part];
  return (
    <Flex align="center" gap="13px" pl={{ base: "49px", sm: "61px" }} pt="14px" pb="6px">
      <TIcon name={icon} size={18} />
      <Title as="h3" size={15}>
        {label}
      </Title>
      {part === "golden" && (
        <Text fontSize="13px" fontWeight={600} color="tx2">
          Sun sets at {clock(sunset)}
        </Text>
      )}
    </Flex>
  );
}

/** The way to the next stop, with a + to put something in between. */
function HopRow({ hop, part, title, onAdd, faded, first }: { hop: Hop; part: DayPart; title: string; onAdd?: () => void; faded: boolean; first: boolean }) {
  const { trip } = usePlan();
  const mode = trip.transportationMode;
  const walks = hop.walks || mode === "Walking";
  const how = walks ? "walk" : hop.km === undefined ? (mode === "Self Drive" ? "by car" : mode === "Bike" ? "by bike" : mode === "Public Transport" ? "by bus or train" : "by cab") : kmWords(hop.km);
  return (
    <SpineRow part={part} faded={faded} first={first}>
      <Flex align="center" gap="7px" minH="44px" pl="2px" fontSize="13px" color="tx2" className="num">
        <TIcon name={walks ? "walk" : "cab"} size={18} />
        <Box flex={1}>
          <Box as="b" color="tx">
            {hop.estimated ? "about " : ""}
            {spell(hop.minutes)}
          </Box>{" "}
          {how}
          {hop.leaveAt !== undefined && `, leave ${clockDigits(hop.leaveAt)}`}
        </Box>
        {onAdd && <IconBtn icon="plus" iconSize={18} label={`Add a stop before ${title}`} color="ac" onClick={onAdd} />}
      </Flex>
    </SpineRow>
  );
}

/** Free time, with something nearby that fits in it. */
function GapRow({ gap, part, onFill, faded }: { gap: FreeGap; part: DayPart; onFill?: () => void; faded: boolean }) {
  const idea = gap.idea && shortName(gap.idea.name);
  return (
    <SpineRow part={part} faded={faded}>
      <Flex my="4px" px="14px" py="10px" minH="58px" align="center" gap="10px" border="2px dashed" borderColor="ln2" borderRadius="16px" fontSize="13px" flexWrap="wrap">
        <Box flex="1 1 180px">
          <Text fontWeight={700}>{spell(gap.minutes)} free</Text>
          <Text color="tx2">{idea ? `${idea} fits here${(gap.idea!.extraMinutes ?? 0) >= 5 ? `, ${spell(gap.idea!.extraMinutes)} more on the road` : ", hardly out of your way"}.` : "Time to do nothing. You earned it."}</Text>
        </Box>
        {idea && onFill && (
          <Button size="sm" variant="secondary" leftIcon={<TIcon name="plus" size={16} />} onClick={onFill} aria-label={`Add ${idea} here`}>
            Add it
          </Button>
        )}
      </Flex>
    </SpineRow>
  );
}

/** The ride there on the first day, or home on the last. */
function RideRow({ ride, home, sunset, faded, first, onOpen }: { ride: DayJourney; home: boolean; sunset: number; faded: boolean; first?: boolean; onOpen: () => void }) {
  const at = minutesOf(ride.at) ?? 0;
  return (
    <SpineRow part={partOf(at, sunset)} minutes={at} last={home} first={first} faded={faded} mark={<EndMark icon={rideIcon(ride.type)} />}>
      <Button variant="unstyled" display="block" h="auto" w="full" textAlign="left" whiteSpace="normal" px="4px" pt="12px" pb="8px" borderRadius="12px" fontWeight={500} _hover={{ color: "ac" }} onClick={onOpen}>
        <Text fontWeight={700} fontSize="14.5px">
          {ride.title}
        </Text>
        <Text fontSize="13px" color="tx2">
          {home ? `Leave for ${stationOf(ride.type)} by ${clockOf(ride.leaveBy)}` : `Out and ready by about ${clockOf(ride.ready)}`}
        </Text>
      </Button>
    </SpineRow>
  );
}

const EndMark = ({ icon }: { icon: "bed" | "plane" | "boat" | "cab" | Parameters<typeof TIcon>[0]["name"] }) => (
  <Flex w="28px" h="28px" borderRadius="full" align="center" justify="center" bg="tx" color="bg" boxShadow="0 0 0 3px var(--bg)">
    <TIcon name={icon} size={15} />
  </Flex>
);

/** The stop's number on the line; a tick once you've been, a dot for the way between cities. */
function StopMark({ block, color }: { block: StopBlock; color: string }) {
  const s = block.stop;
  const off = s.status === "done" || s.status === "skipped";
  if (block.number === undefined) return <Box w="16px" h="16px" mt="6px" borderRadius="full" bg={color} boxShadow="0 0 0 3px var(--bg)" />;
  return (
    <Flex w="28px" h="28px" align="center" justify="center" borderRadius="full" bg={off ? "ln" : color} color={off ? "tx" : "pin.fg"} boxShadow="0 0 0 3px var(--bg)" fontSize="13px" fontWeight={800} lineHeight={1} className="num">
      {s.status === "done" ? <TIcon name="check" size={16} /> : block.number}
    </Flex>
  );
}

/** One stop: photo, name, how long, what to know, and a grip to move it. */
function StopCard({ block, sunset, color, lifted, grip }: { block: StopBlock; sunset: number; color: string; lifted?: boolean; grip?: ReactNode }) {
  const { trip, places, photo, openStop, hover, setHover } = usePlan();
  const s = block.stop;
  const place = places.get(s.placeId);
  const hint = hintFor(block, sunset);
  const off = s.status === "done" || s.status === "skipped";
  const golden = s.forSunset && !off;
  const lit = hover === s.id || lifted;
  const why = s.notes || s.visitIntel?.why;
  return (
    <Flex
      onMouseEnter={() => setHover(s.id)}
      onMouseLeave={() => setHover(null)}
      align="stretch"
      bg={golden ? "linear-gradient(100deg, var(--suns), var(--card) 78%)" : "sf"}
      borderWidth="1px"
      borderColor={lit ? color : golden ? "sun" : "ln"}
      borderRadius="18px"
      boxShadow={lifted ? "ds2" : lit ? `0 0 0 1px ${color}` : undefined}
      transition="border-color .15s, box-shadow .15s"
    >
      <Button
        variant="unstyled"
        display="flex"
        alignItems="center"
        gap={{ base: "10px", sm: "14px" }}
        flex={1}
        minW={0}
        h="auto"
        justifyContent="flex-start"
        p={{ base: "8px", sm: "10px" }}
        pr={{ base: 0, sm: "4px" }}
        textAlign="left"
        whiteSpace="normal"
        fontWeight={500}
        borderRadius="18px"
        onClick={() => openStop(s)}
      >
        <Photo src={photo(s.placeId, 240)} icon={stopIcon(s, place)} w={{ base: "58px", sm: "104px" }} h={{ base: "64px", sm: "78px" }} borderRadius="12px" opacity={off ? 0.55 : 1} />
        <Box flex={1} minW={0}>
          <Title as="h4" size={16.5} fontSize={{ base: "15.5px", sm: "16.5px" }} color={off ? "tx2" : undefined} textDecoration={s.status === "skipped" ? "line-through" : undefined} noOfLines={2}>
            {isMeal(s) && !isMealSlot(s) ? s.placeName : stopTitle(s)}
          </Title>
          <Text fontSize="13px" color="tx2" mt="2px" className="num">
            {stopLine(block, place, trip.currency || "INR")}
          </Text>
          {why && (
            <Text fontSize="13px" color="tx2" noOfLines={1} display={{ base: "none", sm: "-webkit-box" }}>
              {why}
            </Text>
          )}
          {hint && (
            <Text fontSize="12.5px" fontWeight={700} color={hint.color} mt="2px" className="num">
              {hint.text}
            </Text>
          )}
        </Box>
      </Button>
      <Flex align="center" flexShrink={0} pr={{ base: 0, sm: "4px" }} sx={{ "@media (max-width: 479px)": { "& > button": { minWidth: "34px", width: "34px" } } }}>
        {grip}
      </Flex>
    </Flex>
  );
}

function SortableStop({ block, sunset, color, movable, busy, last, first }: { block: StopBlock; sunset: number; color: string; movable: boolean; busy: boolean; last: boolean; first: boolean }) {
  const say = useSay();
  const s = block.stop;
  const pinned = s.locked || block.travels;
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: s.id, disabled: pinned || !movable || busy });
  const title = shortName(stopTitle(s));
  const { hover } = usePlan();

  return (
    <Box
      ref={(el: HTMLDivElement | null) => setNodeRef(el)}
      data-stop={s.id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      opacity={isDragging ? 0.25 : 1}
      position="relative"
      zIndex={hover === s.id ? 1 : 0}
    >
      <SpineRow part={block.part} minutes={block.arrive} mark={<StopMark block={block} color={color} />} last={last} first={first}>
        <StopCard
          block={block}
          sunset={sunset}
          color={color}
          grip={
            !movable ? null : pinned ? (
              <IconBtn
                icon="lock"
                iconSize={18}
                label={block.travels ? `${title} is booked` : `${title} is pinned`}
                onClick={() => say(block.travels ? "Your way to the next city stays put" : `${title} is pinned. Unpin it to move it`, { icon: "lock" })}
              />
            ) : (
              <IconBtn ref={setActivatorNodeRef} icon="grip" iconSize={20} label={`Drag to move ${title}`} cursor="grab" isDisabled={busy} sx={{ touchAction: "none" }} {...attributes} {...listeners} />
            )
          }
        />
      </SpineRow>
    </Box>
  );
}

/** Where a new stop before a block goes, as the server counts: travel doesn't count. */
const slotOf = (blocks: StopBlock[], i: number): number => blocks.slice(0, i).filter((b) => !b.travels).length;

/** The day in order: a heading for each part of it, the way between stops, free time, and the stops. */
export function Timeline({ day, line, order, onOrder }: { day: ItineraryDay; line: DayTimeline; order: string[] | null; onOrder: (ids: string[] | null) => void }) {
  const { canEdit, busy, act, whenOf, openSheet, reviewOf, goTo, setHover } = usePlan();
  const [lifted, setLifted] = useState<string | null>(null);
  const review = reviewOf(day.dayNumber);
  const edits = canEdit && takesStops(day);
  const color = `var(--d${((day.dayNumber - 1) % 8) + 1})`;
  const { blocks, back, sunset } = line;
  const working = busy || order !== null;
  const faded = lifted !== null;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  useEffect(() => () => setHover(null), [setHover]);

  const drop = async ({ active, over }: DragEndEvent) => {
    setLifted(null);
    if (!over || active.id === over.id) return;
    const from = blocks.findIndex((b) => b.stop.id === active.id);
    // Travel between cities is booked: nothing goes above it when it opens the day.
    const opening = blocks.findIndex((b) => !b.travels);
    const to = Math.max(opening, blocks.findIndex((b) => b.stop.id === over.id));
    if (from === to) return;
    const moved = blocks[from].stop;
    const ids = arrayMove(
      blocks.map((b) => b.stop.id),
      from,
      to,
    );
    if (back) ids.push(back.stop.id);
    onOrder(ids);
    await act({ action: "reorder", dayNumber: day.dayNumber, stopIds: ids }, { tell: (a) => `${shortName(isMealSlot(moved) ? mealLabel(moved) : moved.placeName)} is now ${whenOf(a, { stopId: moved.id })?.replace(/^\w+, /, "at ") ?? "there"}. The rest moved to fit.` });
    onOrder(null);
  };

  const fill = (gap: FreeGap, index: number) =>
    edits && !working && gap.idea
      ? () =>
          void act(
            { action: "movePlaceToDay", placeId: gap.idea!.placeId, toDayNumber: day.dayNumber, targetIndex: index },
            { tell: (a) => `${shortName(gap.idea!.name)} is on ${whenOf(a, { placeId: gap.idea!.placeId }) ?? "the plan"}` },
          )
      : undefined;

  const lastGap = order === null ? review?.gaps.find((g) => g.beforeStopId === "home") : undefined;
  const held = blocks.find((b) => b.stop.id === lifted);
  const ends = !back && !lastGap && !review?.home;

  return (
    <DndContext accessibility={dragWords((id) => blocks.find((b) => b.stop.id === id)?.stop.placeName)} sensors={sensors} collisionDetection={closestCenter} onDragStart={(e) => setLifted(String(e.active.id))} onDragCancel={() => setLifted(null)} onDragEnd={(e) => void drop(e)}>
      <SortableContext items={blocks.map((b) => b.stop.id)} strategy={verticalListSortingStrategy}>
        {review?.arrival && <RideRow ride={review.arrival} home={false} sunset={sunset} faded={faded} first onOpen={() => goTo("booked", "rides")} />}
        {blocks.map((b, i) => {
          const before = blocks[i - 1];
          return (
            <Box key={b.stop.id}>
              {/* Free time belongs to the light it starts in. */}
              {b.gap && <GapRow gap={b.gap} part={before?.part ?? b.part} faded={faded} onFill={fill(b.gap, slotOf(blocks, i))} />}
              {b.opensPart && <PartHeading part={b.part} sunset={sunset} />}
              {b.hop ? (
                <HopRow
                  hop={b.hop}
                  part={b.part}
                  title={stopTitle(b.stop)}
                  faded={faded}
                  first={i === 0 && !review?.arrival}
                  onAdd={edits && !working ? () => openSheet({ t: "add", day: day.dayNumber, slot: slotOf(blocks, i), beforeId: b.stop.id, afterId: before?.stop.id }) : undefined}
                />
              ) : (
                !b.gap &&
                !b.opensPart && (
                  <SpineRow part={b.part} faded={faded}>
                    <Box h="10px" />
                  </SpineRow>
                )
              )}
              <SortableStop block={b} sunset={sunset} color={color} movable={edits} busy={working} first={i === 0 && !b.hop && !review?.arrival} last={ends && i === blocks.length - 1} />
            </Box>
          );
        })}
      </SortableContext>
      {back && (
        <SpineRow part="night" minutes={back.arrive} last={!lastGap && !review?.home} faded={faded} mark={<EndMark icon="bed" />}>
          <Box px="4px" pt="12px" pb="8px">
            <Text fontWeight={700} fontSize="14.5px">
              {stopTitle(back.stop)}
            </Text>
            <Text fontSize="13px" color="tx2" className="num">
              {back.hop && [spell(back.hop.minutes), back.hop.km !== undefined && kmWords(back.hop.km)].filter(Boolean).join(", ")}
              {back.stop.coordinates && (
                <Box as="a" href={mapsUrl(back.stop.coordinates)} target="_blank" rel="noreferrer" color="ac" fontWeight={700} ml={back.hop ? "8px" : 0}>
                  Directions
                </Box>
              )}
            </Text>
          </Box>
        </SpineRow>
      )}
      {lastGap && blocks.length > 0 && <GapRow gap={lastGap} part={blocks[blocks.length - 1].part} faded={faded} onFill={fill(lastGap, slotOf(blocks, blocks.length))} />}
      {review?.home && <RideRow ride={review.home} home sunset={sunset} faded={faded} onOpen={() => goTo("booked", "rides")} />}
      <DragOverlay dropAnimation={{ duration: 180 }}>
        {held && (
          <Box pl={{ base: "78px", sm: "92px" }}>
            <Box transform="rotate(-1deg)">
              <StopCard block={held} sunset={sunset} color={color} lifted grip={<Flex w="44px" justify="center" color={color}><TIcon name="grip" size={20} /></Flex>} />
            </Box>
          </Box>
        )}
      </DragOverlay>
    </DndContext>
  );
}
