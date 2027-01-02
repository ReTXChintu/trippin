import { Box, Flex, Spinner, Text } from "@chakra-ui/react";
import { Fragment, useEffect, useMemo } from "react";
import { TIcon } from "@/components/ui/icons";
import { IconBtn } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { DayHead, EmptyDay } from "@/modules/itinerary/components/trip/DayView";
import { BackRow, GapRow, HopRow, PartHeading, RideRow, slotOf, SpineRow, StopCard, StopMark } from "@/modules/itinerary/components/trip/timeline-parts";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import type { FreeGap, ItineraryDay } from "@/modules/itinerary/types";
import { stopTitle, takesStops } from "@/modules/itinerary/utils/timeline";
import { shortName } from "@/utils/words";
import { useDesk } from "./useDesk";

/** One day opened on the left: its times, the ways between, and free time. Drop a place between two
 * stops to put it there; drag a stop up, down, to another day, or back to the places. */
export function DeskDay({ day }: { day: ItineraryDay }) {
  const { lineOf, canEdit, busy, act, whenOf, openSheet, reviewOf, goTo, setHover } = usePlan();
  const say = useSay();
  const { drag, grabStop } = useDesk()!;
  const line = useMemo(() => lineOf(day), [lineOf, day]);
  const review = reviewOf(day.dayNumber);
  const edits = canEdit && takesStops(day);
  const color = `var(--d${((day.dayNumber - 1) % 8) + 1})`;
  const { blocks, back, sunset } = line;
  useEffect(() => () => setHover(null), [setHover]);

  const held = drag.held;
  const over = held && drag.drop.day === day.dayNumber && drag.drop.index !== null;
  const spot = over ? drag.drop.index : null;
  const fill = (gap: FreeGap, index: number) =>
    edits && !busy && gap.idea
      ? () =>
          void act(
            { action: "movePlaceToDay", placeId: gap.idea!.placeId, toDayNumber: day.dayNumber, targetIndex: index },
            { tell: (a) => `${shortName(gap.idea!.name)} is on ${whenOf(a, { placeId: gap.idea!.placeId }) ?? "the plan"}` },
          )
      : undefined;
  const here = held && <DropHere name={shortName(stopTitle(held.stop))} color={color} saving={drag.saving} />;
  const lastGap = review?.gaps.find((g) => g.beforeStopId === "home");
  let rest = 0;

  return (
    <Box data-desk-day={day.dayNumber} data-desk-open="" minH="full">
      <DayHead day={day} line={line} slim />
      {blocks.length === 0 ? (
        held ? (
          <Box mt="14px">{over ? here : <DropHere name={shortName(stopTitle(held.stop))} color="var(--line2)" idle />}</Box>
        ) : (
          <EmptyDay day={day} />
        )
      ) : (
        <Box mt="6px">
          {review?.arrival && <RideRow ride={review.arrival} home={false} sunset={sunset} faded={false} first onOpen={() => goTo("booked", "rides")} />}
          {blocks.map((b, i) => {
            const before = blocks[i - 1];
            const s = b.stop;
            const mine = held?.stop.id === s.id;
            const at = b.travels || mine ? null : rest++;
            const pinned = s.locked || b.travels;
            const title = shortName(stopTitle(s));
            return (
              <Fragment key={s.id}>
                {b.gap && <GapRow gap={b.gap} part={before?.part ?? b.part} faded={false} onFill={fill(b.gap, slotOf(blocks, i))} />}
                {b.opensPart && <PartHeading part={b.part} sunset={sunset} />}
                {b.hop ? (
                  <HopRow
                    hop={b.hop}
                    part={b.part}
                    title={stopTitle(s)}
                    faded={false}
                    first={i === 0 && !review?.arrival}
                    onAdd={edits && !busy ? () => openSheet({ t: "add", day: day.dayNumber, slot: slotOf(blocks, i), beforeId: s.id, afterId: before?.stop.id }) : undefined}
                  />
                ) : (
                  !b.gap &&
                  !b.opensPart && (
                    <SpineRow part={b.part}>
                      <Box h="10px" />
                    </SpineRow>
                  )
                )}
                {at !== null && spot === at && here}
                <Box
                  data-stop={s.id}
                  data-travels={b.travels ? "" : undefined}
                  opacity={mine ? 0.3 : 1}
                  cursor={edits && !pinned ? "grab" : undefined}
                  sx={{ userSelect: "none", touchAction: "pan-y", "& button": edits && !pinned ? { cursor: "grab" } : {} }}
                  onPointerDown={(e) => edits && grabStop(s, day, e)}
                  onClickCapture={(e) => {
                    if (!drag.justDragged()) return;
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                >
                  <SpineRow part={b.part} minutes={b.arrive} mark={<StopMark block={b} color={color} />} last={!back && !lastGap && !review?.home && i === blocks.length - 1} first={i === 0 && !b.hop && !review?.arrival}>
                    <StopCard
                      block={b}
                      sunset={sunset}
                      color={color}
                      slim
                      grip={
                        !edits ? null : pinned ? (
                          <IconBtn
                            data-no-drag
                            icon="lock"
                            size={34}
                            iconSize={17}
                            label={b.travels ? `${title} is booked` : `${title} is pinned`}
                            onClick={() => say(b.travels ? "Your way to the next city stays put" : `${title} is pinned. Unpin it to move it`, { icon: "lock" })}
                          />
                        ) : (
                          <Flex w="30px" justify="center" color="tx2" aria-hidden>
                            <TIcon name="grip" size={19} />
                          </Flex>
                        )
                      }
                    />
                  </SpineRow>
                </Box>
              </Fragment>
            );
          })}
          {spot !== null && spot >= rest && here}
          {back && <BackRow back={back} last={!lastGap && !review?.home} faded={false} />}
          {lastGap && <GapRow gap={lastGap} part={blocks[blocks.length - 1].part} faded={false} onFill={fill(lastGap, slotOf(blocks, blocks.length))} />}
          {review?.home && <RideRow ride={review.home} home sunset={sunset} faded={false} onOpen={() => goTo("booked", "rides")} />}
        </Box>
      )}
    </Box>
  );
}

/** Where it lands if you let go now. It doesn't take the pointer, so it can't get in its own way. */
function DropHere({ name, color, saving, idle }: { name: string; color: string; saving?: boolean; idle?: boolean }) {
  return (
    <Flex align="center" gap="9px" my="6px" ml={idle ? 0 : "56px"} px="14px" minH="46px" border="2px dashed" borderColor={color} borderRadius="15px" bg="sunk" pointerEvents="none" animation="t-rise .18s both">
      {saving ? <Spinner size="sm" /> : <TIcon name="plus" size={18} />}
      <Text fontSize="13.5px" fontWeight={700} noOfLines={1}>
        {idle ? "Drop it here" : name}
      </Text>
    </Flex>
  );
}
