import { Box, Flex, Grid, Text } from "@chakra-ui/react";
import { TIcon } from "@/components/ui/icons";
import { Card, DayDisc, Seg, Sub, Tag } from "@/components/ui/kit";
import type { ItineraryDayWithDistance } from "@/modules/itinerary/types";
import { clockOf, longDay } from "@/utils/words";
import { stopsLabel } from "./compare.utils";

/** One date, your day beside the AI's, and which of the two you'll take. */
export function CompareDay({
  mine,
  ai,
  choice,
  differences,
  showTown,
  onChoose,
}: {
  mine: ItineraryDayWithDistance;
  /** Undefined while there is no AI plan; null when it has nothing for this date. */
  ai?: ItineraryDayWithDistance | null;
  /** Null once you've mixed the day by hand. */
  choice: "system" | "ai" | null;
  differences: string[];
  showTown: boolean;
  onChoose?: (side: "system" | "ai") => void;
}) {
  return (
    <Card as="section" aria-label={`Day ${mine.dayNumber}, ${longDay(mine.date)}`} p="14px" minW={0}>
      <Flex align="center" gap="10px 12px" wrap="wrap">
        <DayDisc day={mine.dayNumber} size={34} />
        <Box flex="1 1 150px" minW={0}>
          <Text fontWeight={800} fontSize="15.5px" lineHeight={1.25}>
            {longDay(mine.date)}
          </Text>
          {(showTown || mine.dayType === "transfer") && <Sub>{[showTown && mine.legName, mine.dayType === "transfer" && (mine.transferLabel ?? "Travel day")].filter(Boolean).join(", ")}</Sub>}
        </Box>
        {choice === null && <Tag tone="sunny">Your own mix</Tag>}
        {ai && onChoose && (
          <Seg<"system" | "ai" | "">
            label={`Which plan for day ${mine.dayNumber}`}
            value={choice ?? ""}
            options={[
              { value: "system", label: "Mine" },
              { value: "ai", label: "The AI’s" },
            ]}
            onChange={(side) => side && onChoose(side)}
          />
        )}
      </Flex>
      {differences.length > 0 && (
        <Flex mt="10px" gap="6px" wrap="wrap">
          {differences.map((d) => (
            <Tag key={d} tone="soft">
              {d}
            </Tag>
          ))}
        </Flex>
      )}
      <Grid mt="12px" gap="10px" templateColumns={ai === undefined ? "minmax(0, 1fr)" : { base: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }}>
        <Side title="Mine" day={mine} on={ai !== undefined && choice === "system"} />
        {ai !== undefined && <Side title="The AI’s" day={ai} on={choice === "ai"} />}
      </Grid>
    </Card>
  );
}

function Side({ title, day, on }: { title: string; day: ItineraryDayWithDistance | null; on: boolean }) {
  const stops = day?.stops.filter((s) => s.stopType !== "transfer" && s.stopType !== "return" && !(s.stopType === "meal" && !s.placeId)) ?? [];
  return (
    <Box p="12px" borderRadius="16px" bg={on ? "acSoft" : "sf2"} borderWidth="2px" borderColor={on ? "ac" : "transparent"} minW={0}>
      <Flex align="center" gap="6px" minH="22px">
        <Text fontWeight={800} fontSize="13.5px" color={on ? "ac" : "tx"}>
          {title}
        </Text>
        {on && <TIcon name="check" size={16} color="ac" />}
        <Sub ml="auto" textAlign="right" className="num">
          {day ? stopsLabel(day) : ""}
        </Sub>
      </Flex>
      {stops.length === 0 ? (
        <Sub mt="6px">{day ? "Nothing on this day." : "It has no plan for this day."}</Sub>
      ) : (
        <Grid as="ol" listStyleType="none" mt="8px" gap="5px" templateColumns="auto minmax(0, 1fr)" columnGap="10px" fontSize="13.5px" lineHeight={1.35}>
          {stops.map((s) => (
            <Box as="li" key={s.id} display="contents">
              <Text as="span" color="tx2" textAlign="right" className="num" whiteSpace="nowrap">
                {clockOf(s.arrivalTime)}
              </Text>
              <Text as="span" fontWeight={s.stopType === "meal" ? 500 : 700} color={s.stopType === "meal" ? "tx2" : "tx"} overflowWrap="anywhere">
                {s.placeName}
              </Text>
            </Box>
          ))}
        </Grid>
      )}
    </Box>
  );
}
