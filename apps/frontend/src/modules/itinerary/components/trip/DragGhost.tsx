import { Box, Flex, Portal, Text } from "@chakra-ui/react";
import { Photo } from "@/components/ui/kit";
import type { IdeaFit } from "@/modules/itinerary/types";
import { stopIcon, stopTitle } from "@/modules/itinerary/utils/timeline";
import { clockOf, shortName } from "@/utils/words";
import { usePlan, type Placing } from "./usePlan";

/** What's in your hand while dragging: its photo, name, and what the day under it would make of it. */
export function DragGhost({ placing, out, x, y, ideas }: { placing: Placing; out: boolean; x: number; y: number; ideas: IdeaFit[] }) {
  const { photo, places, days } = usePlan();
  const s = placing.stop;
  const fit = placing.fromDay === undefined ? ideas.find((i) => i.placeId === placing.id)?.fits.find((f) => f.dayNumber === placing.day) : undefined;
  const day = days.find((d) => d.dayNumber === placing.day);
  const [words, color] = out
    ? ["Back to ideas", "crit"]
    : !day
      ? ["Drop it on a day", "tx2"]
      : fit?.verdict === "no"
        ? [fit.why, "crit"]
        : fit?.index === placing.index && fit.arrivalTime
          ? [`${clockOf(fit.arrivalTime)}${fit.addMinutes > 0 ? `, +${fit.addMinutes} min drive` : ", no extra drive"}`, "good"]
          : ["Let go to put it here", "good"];
  return (
    <Portal>
      <Flex
        aria-hidden
        position="fixed"
        zIndex="popover"
        left={`${Math.min(x + 14, window.innerWidth - 196)}px`}
        top={`${y + 10}px`}
        w="184px"
        p="8px"
        gap="10px"
        align="center"
        borderRadius="16px"
        bg="sf"
        border="2px solid"
        borderColor={placing.day ? `var(--d${((placing.day - 1) % 8) + 1})` : "ln2"}
        boxShadow="ds2"
        transform="rotate(-3deg)"
        pointerEvents="none"
      >
        <Photo src={photo(s.placeId, 120)} icon={stopIcon(s, places.get(s.placeId))} w="44px" h="44px" borderRadius="10px" />
        <Box minW={0}>
          <Text fontSize="13px" fontWeight={700} lineHeight={1.2} noOfLines={2}>
            {shortName(stopTitle(s))}
          </Text>
          <Text fontSize="12px" fontWeight={700} color={color} lineHeight={1.25} noOfLines={2} className="num">
            {words}
          </Text>
        </Box>
      </Flex>
    </Portal>
  );
}
