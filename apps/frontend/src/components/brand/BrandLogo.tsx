import { Box, HStack, Text } from "@chakra-ui/react";

export const BRAND_NAME = "Trippin";

/** The milestone: a roadside stone with a yellow cap and a T. Its colours follow the look. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <Box as="span" display="inline-flex" flexShrink={0} aria-hidden>
      <svg width={(size * 34) / 38} height={size} viewBox="0 0 34 39.5" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 38V15a14 14 0 0 1 28 0v23z" fill="var(--card)" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M3 17v-2a14 14 0 0 1 28 0v2z" fill="#FFD43B" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M10.5 23h13M17 23v10" fill="none" stroke="var(--pk)" strokeWidth="4" strokeLinecap="round" />
      </svg>
    </Box>
  );
}

/** The mark with the name beside it. */
export function BrandLogo({ size = 32, fontSize = "22px" }: { size?: number; fontSize?: string }) {
  return (
    <HStack spacing="10px">
      <BrandMark size={size} />
      <Text as="span" fontFamily="heading" fontWeight={800} fontSize={fontSize} letterSpacing="-0.01em" lineHeight={1} color="tx">
        {BRAND_NAME}
      </Text>
    </HStack>
  );
}
