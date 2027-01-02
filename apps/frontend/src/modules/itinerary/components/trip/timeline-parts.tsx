import { Box, Button, Flex, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { TIcon } from "@/components/ui/icons";
import { IconBtn, Photo, Title } from "@/components/ui/kit";
import type { DayJourney, FreeGap } from "@/modules/itinerary/types";
import { DAY_PARTS, hintFor, isMeal, isMealSlot, partOf, rideIcon, stationOf, stopIcon, stopLine, stopTitle, type DayPart, type DayTimeline, type Hop, type StopBlock } from "@/modules/itinerary/utils/timeline";
import { ampm, clock, clockDigits, clockOf, kmWords, minutesOf, shortName, spell } from "@/utils/words";
import { mapsUrl } from "./sheets/maps-url";
import { usePlan } from "./usePlan";

/** The rows a day is drawn from: its stops, the ways between them, free time and the rides. */

const TIME = { base: "38px", sm: "48px" };

/** A row of the day: a time (or nothing), the line with a mark on it, and what's beside it. */
export function SpineRow({ part, minutes, mark, first, last, faded, children }: { part: DayPart; minutes?: number; mark?: ReactNode; first?: boolean; last?: boolean; faded?: boolean; children: ReactNode }) {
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
export function PartHeading({ part, sunset }: { part: DayPart; sunset: number }) {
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
export function HopRow({ hop, part, title, onAdd, faded, first }: { hop: Hop; part: DayPart; title: string; onAdd?: () => void; faded: boolean; first: boolean }) {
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
export function GapRow({ gap, part, onFill, faded }: { gap: FreeGap; part: DayPart; onFill?: () => void; faded: boolean }) {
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
export function RideRow({ ride, home, sunset, faded, first, onOpen }: { ride: DayJourney; home: boolean; sunset: number; faded: boolean; first?: boolean; onOpen: () => void }) {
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

export const EndMark = ({ icon }: { icon: "bed" | "plane" | "boat" | "cab" | Parameters<typeof TIcon>[0]["name"] }) => (
  <Flex w="28px" h="28px" borderRadius="full" align="center" justify="center" bg="tx" color="bg" boxShadow="0 0 0 3px var(--bg)">
    <TIcon name={icon} size={15} />
  </Flex>
);

/** The stop's number on the line; a tick once you've been, a dot for the way between cities. */
export function StopMark({ block, color }: { block: StopBlock; color: string }) {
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
export function StopCard({ block, sunset, color, lifted, grip, slim }: { block: StopBlock; sunset: number; color: string; lifted?: boolean; grip?: ReactNode; /** In a narrow panel: a smaller photo and no second line of words. */ slim?: boolean }) {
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
        gap={slim ? "10px" : { base: "10px", sm: "14px" }}
        flex={1}
        minW={0}
        h="auto"
        justifyContent="flex-start"
        p={slim ? "7px" : { base: "8px", sm: "10px" }}
        pr={{ base: 0, sm: "4px" }}
        textAlign="left"
        whiteSpace="normal"
        fontWeight={500}
        borderRadius="18px"
        onClick={() => openStop(s)}
      >
        <Photo src={photo(s.placeId, 240)} icon={stopIcon(s, place)} w={slim ? "54px" : { base: "58px", sm: "104px" }} h={slim ? "58px" : { base: "64px", sm: "78px" }} borderRadius="12px" opacity={off ? 0.55 : 1} />
        <Box flex={1} minW={0}>
          <Title as="h4" size={16.5} fontSize={slim ? "15px" : { base: "15.5px", sm: "16.5px" }} color={off ? "tx2" : undefined} textDecoration={s.status === "skipped" ? "line-through" : undefined} noOfLines={2}>
            {isMeal(s) && !isMealSlot(s) ? s.placeName : stopTitle(s)}
          </Title>
          <Text fontSize="13px" color="tx2" mt="2px" className="num">
            {stopLine(block, place, trip.currency || "INR")}
          </Text>
          {why && !slim && (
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

/** Where a new stop before a block goes, as the server counts: travel doesn't count. */
export const slotOf = (blocks: StopBlock[], i: number): number => blocks.slice(0, i).filter((b) => !b.travels).length;

/** Back to bed at the end of the day. */
export function BackRow({ back, last, faded }: { back: NonNullable<DayTimeline["back"]>; last: boolean; faded: boolean }) {
  return (
    <SpineRow part="night" minutes={back.arrive} last={last} faded={faded} mark={<EndMark icon="bed" />}>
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
  );
}
