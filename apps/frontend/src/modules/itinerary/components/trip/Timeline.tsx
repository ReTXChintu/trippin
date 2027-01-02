import { Box, Flex } from "@chakra-ui/react";
import { closestCenter, DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useState } from "react";
import { TIcon } from "@/components/ui/icons";
import { IconBtn } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { dragWords } from "@/utils/drag-words";
import type { FreeGap, ItineraryDay } from "@/modules/itinerary/types";
import { isMealSlot, mealLabel, stopTitle, takesStops, type DayTimeline, type StopBlock } from "@/modules/itinerary/utils/timeline";
import { shortName } from "@/utils/words";
import { BackRow, GapRow, HopRow, PartHeading, RideRow, slotOf, SpineRow, StopCard, StopMark } from "./timeline-parts";
import { usePlan } from "./usePlan";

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
      {back && <BackRow back={back} last={!lastGap && !review?.home} faded={faded} />}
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
