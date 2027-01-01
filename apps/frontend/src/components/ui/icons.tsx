import { Box, type BoxProps } from "@chakra-ui/react";

/** The app's line icons, the same drawings as on the phone: 24 by 24, two units thick, round ends. */
const PATHS = {
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  down: "M6 9l6 6 6-6",
  up: "M6 15l6-6 6 6",
  earlier: "M12 20V5M6 11l6-6 6 6",
  later: "M12 4v15M6 13l6 6 6-6",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  route: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7",
  pin: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  ticket: "M4 7h16v3.5a1.5 1.5 0 0 0 0 3V17H4v-3.5a1.5 1.5 0 0 0 0-3zM14 7v2M14 11v2M14 15v2",
  crew: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.4-3.6 3-5.5 6.5-5.5s6.1 1.9 6.5 5.5M16 4.5a3.2 3.2 0 0 1 0 6M18 14.8c2 .8 3.2 2.5 3.5 5.2",
  bag: "M6 8h12a2 2 0 0 1 2 2v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a2 2 0 0 1 2-2zM9 8V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8M8 12v4M16 12v4",
  home: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z",
  passport: "M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11.5 13.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.5 17h6",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4",
  me: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.6-4 3.5-6 7.5-6s6.9 2 7.5 6",
  cab: "M4 16v-3.5l2-5A2 2 0 0 1 7.9 6h8.2A2 2 0 0 1 18 7.5l2 5V16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4.5 12h15M7 17v2M17 17v2M7.5 14.5h.01M16.5 14.5h.01",
  walk: "M13 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM9 21l2.5-5.5L10 13l1-5 3 2.5 3 .5M11 8L8 10v3M12 13.5l2.5 3L15 21",
  boat: "M3 15h18l-2.5 4.5h-13zM12 15V4l6 8h-6M9.5 12L12 7",
  bed: "M3 18V7M3 14h18v4M21 14v-1.5A3.5 3.5 0 0 0 17.5 9H10v5M6.5 12a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z",
  eat: "M7 3v7a2 2 0 0 0 2 2v9M5 3v5M9 3v5M11 3v7a2 2 0 0 1-2 2M17 21v-7h-2V7c0-2.5 1-4 3-4v18",
  beach: "M12 21V10M4 10a8 8 0 0 1 16 0zM3 21h18",
  fort: "M4 21V8h3v2h2.5V8h5v2H17V8h3v13zM10 21v-4a2 2 0 0 1 4 0v4M4 8V5M20 8V5",
  sight: "M4 21h16M6 21V10M10 21V10M14 21V10M18 21V10M3 10h18L12 4z",
  market: "M4 10l1.5-5h13L20 10M4 10a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 10M5.5 13v7h13v-7M10 20v-4h4v4",
  music: "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
  move: "M4 7h13l-3-3M20 17H7l3 3",
  swap: "M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  note: "M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7M8.5 12.5h4",
  trash: "M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13",
  star: "M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z",
  heart: "M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.5 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4",
  sunset: "M3 18h18M7 18a5 5 0 0 1 10 0M12 4v5M9.5 6.8L12 9.3l2.5-2.5M4.5 12.5l1.5 1M19.5 12.5l-1.5 1M7 21.5h10",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  warn: "M12 4l9 16H3zM12 10v4.5M12 17.5h.01",
  undo: "M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6",
  share: "M12 15V4M8 7.5L12 3.5l4 4M5 12v8h14v-8",
  link: "M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  cal: "M4 6h16v14H4zM4 10h16M8 3.5V7M16 3.5V7",
  pdf: "M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 16.5h4",
  wifioff: "M3 3l18 18M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 4-2.5M19 12a10 10 0 0 0-5.5-2.9M12 19h.01",
  save: "M12 4v11M8 11l4 4 4-4M5 20h14",
  nav: "M21 3L3 10.5l7.5 3L13.5 21z",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  eyeoff: "M4 4l16 16M9.5 6A10 10 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.3 8A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9.6 9.6 0 0 0 4-.9M10 10a3 3 0 0 0 4 4",
  grip: "M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01",
  camera: "M4 8h3l1.5-2.5h7L17 8h3v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z",
  rupee: "M7 5h10M7 9h10M7 5h3.5a4 4 0 0 1 0 8H7l7 7",
  key: "M14.5 13a4.5 4.5 0 1 0-4.3-3.2L3.5 16.5V20H7v-2h2v-2h2l1-1.3a4.5 4.5 0 0 0 2.5.3zM15.5 8.5h.01",
  plane: "M10.5 13.5L4 11l1.5-1.5 6 .5L16 5.5a1.8 1.8 0 0 1 2.5 2.5L14 12.5l.5 6L13 20z",
  chat: "M4 5h16v11H10l-4 4v-4H4z",
  gear: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8",
  phone: "M6 3h4l1.5 5L9 9.5a11 11 0 0 0 5.5 5.5l1.5-2.5 5 1.5v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z",
  umbrella: "M12 12v6.5a2 2 0 0 0 4 0M3.5 12a8.5 8.5 0 0 1 17 0zM12 3.5V2",
} as const;

export type IconName = keyof typeof PATHS;

/** An icon. It says nothing to a screen reader: the words beside it, or the button's label, do. */
export function TIcon({ name, size = 22, ...rest }: { name: IconName; size?: number } & Omit<BoxProps, "size">) {
  return (
    <Box
      as="svg"
      viewBox="0 0 24 24"
      w={`${size}px`}
      h={`${size}px`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      flexShrink={0}
      aria-hidden
      {...(rest as object)}
    >
      <path d={PATHS[name]} />
    </Box>
  );
}
