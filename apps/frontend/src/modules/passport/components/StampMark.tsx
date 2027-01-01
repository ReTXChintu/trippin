import { Box, Flex, Text } from "@chakra-ui/react";
import { dayToken } from "@/components/ui/day";
import { TIcon } from "@/components/ui/icons";
import { placeLook } from "@/modules/places/utils/place-look";
import { shortName, stampDate } from "@/utils/words";
import type { PassportStamp } from "../passport.api";

const SHAPES = [
  "M48 6a42 42 0 1 0 0 84 42 42 0 0 0 0-84z",
  "M48 5l37 21.5v43L48 91 11 69.5v-43z",
  "M18 12h60a10 10 0 0 1 10 10v52a10 10 0 0 1-10 10H18A10 10 0 0 1 8 74V22a10 10 0 0 1 10-10z",
  "M12 90V44a36 36 0 0 1 72 0v46z",
];

/** The same place always gets the same shape and tilt, here and on the phone. */
const numberOf = (seed: string) => [...seed].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 0x80000000, 7);

/** A passport stamp: the place's icon, its name and the day. Faint and dashed while it's to come. */
export function StampMark({ stamp, size = 104 }: { stamp: PassportStamp; size?: number }) {
  const n = numberOf(stamp.placeId || stamp.name);
  const shape = SHAPES[n % SHAPES.length];
  // The hexagon narrows to its foot, and the arch is narrow at its top.
  const lift = [0, -5, 0, 4][n % SHAPES.length];
  const name = shortName(stamp.name);
  const date = stampDate(stamp.date);
  return (
    <Box role="img" aria-label={`${name}, ${stamp.stamped ? `stamped ${date}` : "not yet"}`} title={stamp.name} position="relative" w={`${size}px`} h={`${size}px`} color={dayToken(stamp.dayNumber)} opacity={stamp.stamped ? 1 : 0.6} transform={`rotate(${((n >> 4) % 13) - 6}deg)`}>
      <Box as="svg" viewBox="0 0 96 96" position="absolute" inset={0} w="full" h="full" fill="none" stroke="currentColor" strokeLinejoin="round" aria-hidden>
        <path d={shape} strokeWidth={stamp.stamped ? 3 : 2.6} strokeDasharray={stamp.stamped ? undefined : "4 5"} />
        <path d={shape} strokeWidth={1.5} transform="translate(48 48) scale(.86) translate(-48 -48)" />
      </Box>
      <Flex position="absolute" inset={0} direction="column" align="center" justify="center" pt={`${Math.max(0, lift)}%`} pb={`${Math.max(0, -lift)}%`} px="17%" textAlign="center">
        <TIcon name={placeLook({ category: stamp.category, name: stamp.name }).icon} size={Math.round(size * 0.2)} />
        <Text mt="1px" maxW="full" fontSize={`${Math.max(11, size * (name.length > 16 ? 0.105 : 0.118))}px`} lineHeight={1.08} fontWeight={800} noOfLines={2} overflowWrap="anywhere">
          {name}
        </Text>
        <Text fontSize={`${Math.max(10.5, size * 0.105)}px`} lineHeight={1.25} fontWeight={600} className="num">
          {date}
        </Text>
      </Flex>
    </Box>
  );
}
