import { Box, Flex, Portal, Text } from "@chakra-ui/react";
import { Photo } from "@/components/ui/kit";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { stopIcon, stopTitle } from "@/modules/itinerary/utils/timeline";
import { dayWords, shortName } from "@/utils/words";
import { fitOn } from "./desk-days";
import { useDesk } from "./useDesk";

const TONES = { good: "good", warn: "warn", bad: "crit", plain: "tx2" } as const;

/** What's in your hand, and what the day under it says about it. */
export function DeskGhost() {
  const { photo, places } = usePlan();
  const { days, drag } = useDesk()!;
  const { held, pointer, drop, fits } = drag;
  if (!held || !pointer) return null;
  const day = days.find((d) => d.dayNumber === drop.day);
  const fit = day && fitOn(day, fits, held.legId, held.fromDay);
  const [words, color] = drop.out
    ? [`Take it off Day ${held.fromDay}`, "crit"]
    : !day || !fit
      ? [held.kind === "stop" ? "Another day, or back to the places" : held.fromDay ? `On Day ${held.fromDay} now. Drop it on another` : "Drop it on a day", "tx2"]
      : drop.index !== null && day.dayNumber === held.fromDay
        ? ["Let go to put it here", "good"]
        : [fit.words, TONES[fit.tone]];
  return (
    <Portal>
      <Flex
        aria-hidden
        position="fixed"
        zIndex="popover"
        left={`${Math.min(pointer.x + 14, window.innerWidth - 236)}px`}
        top={`${Math.min(pointer.y + 10, window.innerHeight - 80)}px`}
        w="224px"
        p="8px"
        gap="10px"
        align="center"
        borderRadius="16px"
        bg="sf"
        border="2px solid"
        borderColor={day ? `var(--d${((day.dayNumber - 1) % 8) + 1})` : "ln2"}
        boxShadow="ds2"
        transform="rotate(-2deg)"
        pointerEvents="none"
      >
        <Photo src={photo(held.stop.placeId, 120)} icon={stopIcon(held.stop, places.get(held.stop.placeId))} w="48px" h="48px" borderRadius="11px" />
        <Box minW={0}>
          <Text fontSize="13.5px" fontWeight={700} lineHeight={1.2} noOfLines={1}>
            {shortName(stopTitle(held.stop))}
          </Text>
          <Text fontSize="12px" fontWeight={700} color={color} lineHeight={1.3} noOfLines={2} className="num">
            {day && !drop.out ? `${dayWords(day.date)}. ` : ""}
            {words}
          </Text>
        </Box>
      </Flex>
    </Portal>
  );
}
