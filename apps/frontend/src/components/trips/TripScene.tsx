import { Box, type BoxProps } from "@chakra-ui/react";

/** Sky top, sky bottom, sun, far hill, near hill. */
const SKIES = [
  ["#F08A6B", "#FFD9A0", "#FFD43B", "#1F7F78", "#08504A"],
  ["#7CCDE0", "#E6F6EC", "#FFD43B", "#35B39A", "#0E7C6C"],
  ["#5B5BA8", "#F5A28C", "#FFE08A", "#3F4C8C", "#232B5C"],
  ["#F6B65B", "#FFF0C7", "#FF6B4A", "#C98343", "#85502A"],
  ["#58B7C9", "#D8F1E4", "#FFF3C4", "#6BAA5E", "#2F6E45"],
  ["#E58AA0", "#FFE3D0", "#FFD43B", "#8E5B8F", "#50305F"],
];

/** A drawn place for a trip without a photo. The same trip always gets the same one, here and on the phone. */
export function TripScene({ seed, faded, ...rest }: { seed: string; faded?: boolean } & BoxProps) {
  let n = 7;
  for (let i = 0; i < seed.length; i++) n = (n * 31 + seed.charCodeAt(i)) % 0x80000000;
  const [top, low, sun, far, near] = SKIES[n % SKIES.length];
  const shift = (Math.floor(n / 7) % 100) / 100;
  const sky = `sky-${n}`;
  const x = 160 * (0.22 + 0.3 * shift);
  return (
    <Box as="svg" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden display="block" filter={faded ? "saturate(.55) opacity(.8)" : undefined} {...rest}>
      <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={top} />
        <stop offset=".72" stopColor={low} />
      </linearGradient>
      <rect width="160" height="100" fill={`url(#${sky})`} />
      <circle cx={x} cy="50" r="29" fill={sun} opacity=".22" />
      <circle cx={x} cy="50" r="17" fill={sun} />
      <path d={`M0 ${66 - 10 * shift}C40 50 80 ${60 + 12 * shift} 109 62C136 62 147 50 160 ${52 + 8 * shift}V100H0z`} fill={far} />
      <path d="M0 86C48 66 99 78 160 70v30H0z" fill={near} />
      <path d="M98 74.800Q115 85 83 100h42Q128 85 100.500 74.800z" fill="#000" opacity=".32" />
      <path d="M99.500 76Q118 86 104 100" fill="none" stroke="#FFD43B" strokeWidth="1.700" strokeDasharray="3 4" strokeLinecap="round" />
    </Box>
  );
}
