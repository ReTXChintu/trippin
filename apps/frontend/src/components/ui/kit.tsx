/** The pieces the design is made of, shared by every page: sheets, tags, photos, the sky bar. */
import {
  Box,
  type BoxProps,
  Button,
  type ButtonProps,
  forwardRef,
  Flex,
  type FlexProps,
  Heading,
  type HeadingProps,
  Input,
  Modal,
  ModalContent,
  ModalOverlay,
  Spinner,
  Text,
} from "@chakra-ui/react";
import { forwardRef as reactForwardRef, useEffect, useRef, useState, type ReactNode } from "react";
import { TIcon, type IconName } from "./icons";
import { dayToken } from "./day";
import type { DayVerdict, FitVerdict } from "@/modules/itinerary/types";
import { useAsk } from "@/store/askStore";
import { clock } from "@/utils/words";

/** Below this the page is one column and sheets come up from the bottom. */
export const WIDE = "@media (min-width: 981px)";

// ---------------------------------------------------------------------------------------------
// Words

/** A heading in the look's own display face. */
export function Title({ size = 20, children, ...rest }: { size?: number; children: ReactNode } & Omit<HeadingProps, "size">) {
  return (
    <Heading fontSize={`${size}px`} lineHeight={1.12} {...rest}>
      {children}
    </Heading>
  );
}

export function Sub({ children, ...rest }: { children: ReactNode } & BoxProps) {
  return (
    <Box fontSize="13px" lineHeight="1.45" color="tx2" {...rest}>
      {children}
    </Box>
  );
}

// ---------------------------------------------------------------------------------------------
// Tags

export type TagTone = "good" | "warn" | "bad" | "plain" | "sunny" | "soft";
const TAGS: Record<TagTone, [string, string]> = {
  good: ["goodSoft", "good"],
  warn: ["warnSoft", "warn"],
  bad: ["critSoft", "crit"],
  plain: ["sunk", "tx2"],
  soft: ["sunk", "ac"],
  sunny: ["tag", "onTag"],
};

/** A small rounded word: "Comfortable", "Best seat", "Not booked". */
export function Tag({ tone = "plain", icon, children, ...rest }: { tone?: TagTone; icon?: IconName; children: ReactNode } & FlexProps) {
  const [bg, color] = TAGS[tone];
  return (
    <Flex as="span" display="inline-flex" align="center" gap="4px" minH="24px" px="9px" py="2px" borderRadius="full" bg={bg} color={color} fontSize="11.5px" lineHeight="1.3" fontWeight={700} flexShrink={0} className="num" {...rest}>
      {icon && <TIcon name={icon} size={14} />}
      {children}
    </Flex>
  );
}

const VERDICT_TONE: Record<DayVerdict, TagTone> = { Easy: "good", Comfortable: "good", Full: "warn", "Too much": "bad", "Needs a fix": "bad" };
export const VerdictTag = ({ verdict, ...rest }: { verdict: DayVerdict } & FlexProps) => (
  <Tag tone={VERDICT_TONE[verdict] ?? "plain"} {...rest}>
    {verdict}
  </Tag>
);

export const FIT_WORDS: Record<FitVerdict, string> = { yes: "Fits", tight: "Tight", no: "Doesn’t fit" };
export const FitTag = ({ verdict }: { verdict: FitVerdict }) => <Tag tone={verdict === "yes" ? "good" : verdict === "tight" ? "warn" : "bad"}>{FIT_WORDS[verdict]}</Tag>;

// ---------------------------------------------------------------------------------------------
// Things to press

/** A round button with only an icon on it. The label is what it says to a screen reader. */
export const IconBtn = reactForwardRef<HTMLButtonElement, { icon: IconName; label: string; size?: number; iconSize?: number; filled?: boolean } & Omit<ButtonProps, "size">>(function IconBtn(
  { icon, label, size = 44, iconSize = 22, filled, ...rest },
  ref,
) {
  return (
    <Button
      ref={ref}
      aria-label={label}
      title={label}
      variant={filled ? "primary" : "ghost"}
      colorScheme={filled ? "brand" : "gray"}
      w={`${size}px`}
      h={`${size}px`}
      minW={`${size}px`}
      p={0}
      borderRadius="full"
      {...rest}
    >
      <TIcon name={icon} size={iconSize} />
    </Button>
  );
});

/** A button with its icon in front. */
export const Btn = forwardRef<{ icon?: IconName; iconSize?: number } & ButtonProps, "button">(function Btn({ icon, iconSize = 18, children, ...rest }, ref) {
  return (
    <Button ref={ref} leftIcon={icon ? <TIcon name={icon} size={iconSize} /> : undefined} {...rest}>
      {children}
    </Button>
  );
});

/** A chip that is on or off: filters, ready-made changes. */
export function Chip({ on, icon, color, children, ...rest }: { on?: boolean; icon?: IconName; color?: string; children: ReactNode } & ButtonProps) {
  return (
    <Button
      type="button"
      variant="unstyled"
      aria-pressed={on}
      display="inline-flex"
      alignItems="center"
      gap="7px"
      h="44px"
      px="15px"
      flexShrink={0}
      borderRadius="full"
      bg={on ? (color ?? "tx") : "sf"}
      color={on ? (color ? "pin.fg" : "bg") : "tx"}
      boxShadow={on ? "none" : "inset 0 0 0 1px var(--line)"}
      fontSize="13.5px"
      fontWeight={700}
      _hover={on ? undefined : { bg: "sunk" }}
      {...rest}
    >
      {icon && <TIcon name={icon} size={18} />}
      {children}
    </Button>
  );
}

/** Two or three ways to look at the same thing, side by side. */
export function Seg<T extends string>({ value, options, onChange, label, ...rest }: { value: T; options: { value: T; label: string; icon?: IconName }[]; onChange: (value: T) => void; label: string } & Omit<FlexProps, "onChange">) {
  return (
    <Flex role="group" aria-label={label} p="4px" gap="2px" borderRadius="full" bg="sunk" flexShrink={0} {...rest}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Button
            key={o.value}
            type="button"
            variant="unstyled"
            aria-pressed={on}
            display="inline-flex"
            alignItems="center"
            justifyContent="center"
            gap="7px"
            flex="1 1 auto"
            h="40px"
            px={{ base: "11px", sm: "15px" }}
            borderRadius="full"
            bg={on ? "sf" : "transparent"}
            color={on ? "tx" : "tx2"}
            boxShadow={on ? "ds1" : "none"}
            fontSize="13.5px"
            fontWeight={700}
            onClick={() => onChange(o.value)}
          >
            {o.icon && <TIcon name={o.icon} size={18} />}
            {o.label}
          </Button>
        );
      })}
    </Flex>
  );
}

/** A box to type a search in, with a cross to clear it. */
export function SearchBox({ value, onChange, label, placeholder, busy, ...rest }: { value: string; onChange: (text: string) => void; label: string; placeholder?: string; busy?: boolean } & Omit<BoxProps, "onChange">) {
  return (
    <Box position="relative" {...rest}>
      <Box position="absolute" left="15px" top="0" h="full" display="flex" alignItems="center" color="tx2" pointerEvents="none" zIndex={1}>
        {busy ? <Spinner size="sm" /> : <TIcon name="search" size={20} />}
      </Box>
      <Input type="search" aria-label={label} placeholder={placeholder ?? label} value={value} onChange={(e) => onChange(e.target.value)} h="48px" pl="46px" pr="48px" borderRadius="16px" sx={{ "&::-webkit-search-cancel-button": { display: "none" } }} />
      {value && <IconBtn icon="close" label="Clear the search" iconSize={18} position="absolute" right="2px" top="2px" color="tx2" zIndex={1} onClick={() => onChange("")} />}
    </Box>
  );
}

/** A row that goes somewhere: icon, words, what it says now, an arrow. */
interface LinkRowProps extends Omit<ButtonProps, "title"> {
  icon?: IconName;
  /** A picture or a face in front, in place of the icon. */
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  aside?: ReactNode;
  tone?: "bad";
}
export const LinkRow = forwardRef<LinkRowProps, "button">(function LinkRow({ icon, lead, title, sub, aside, tone, ...rest }, ref) {
  return (
    <Button
      ref={ref}
      type={rest.as ? undefined : "button"}
      variant="unstyled"
      display="flex"
      alignItems="center"
      gap="12px"
      w="full"
      h="auto"
      minH="52px"
      px="12px"
      py="8px"
      borderRadius="14px"
      textAlign="left"
      whiteSpace="normal"
      color={tone === "bad" ? "crit" : "tx"}
      _hover={{ bg: "sunk" }}
      {...rest}
    >
      {lead ?? (icon && <TIcon name={icon} size={20} color={tone === "bad" ? "crit" : "tx2"} />)}
      <Box flex={1} minW={0}>
        <Text fontSize="14.5px" fontWeight={700} lineHeight="1.3">
          {title}
        </Text>
        {sub && <Sub fontWeight={500}>{sub}</Sub>}
      </Box>
      {aside}
      <TIcon name="next" size={18} color="tx2" />
    </Button>
  );
});

// ---------------------------------------------------------------------------------------------
// Surfaces

export const Card = forwardRef<BoxProps, "div">(function Card({ children, ...rest }, ref) {
  return (
    <Box ref={ref} bg="sf" borderWidth="1px" borderColor="ln" borderRadius="xl" {...rest}>
      {children}
    </Box>
  );
});

/** A coloured note: something to know, or something wrong. */
export function Note({ tone = "plain", icon, children, action, ...rest }: { tone?: "plain" | "warn" | "bad" | "good" | "sun"; icon?: IconName; children: ReactNode; action?: ReactNode } & FlexProps) {
  const [bg, color] = { plain: ["sunk", "tx"], warn: ["warnSoft", "warn"], bad: ["critSoft", "crit"], good: ["goodSoft", "good"], sun: ["sunSoft", "sunInk"] }[tone];
  return (
    <Flex align="center" gap="10px" px="14px" py="10px" minH="44px" borderRadius="14px" bg={bg} color={color} fontSize="13px" lineHeight="1.4" fontWeight={600} flexWrap="wrap" {...rest}>
      {icon && <TIcon name={icon} size={18} />}
      <Box flex="1 1 200px" minW={0}>
        {children}
      </Box>
      {action}
    </Flex>
  );
}

/** A tinted disc with an icon. */
export function Disc({ icon, size = 40, bg = "sunk", color = "ac", ...rest }: { icon: IconName; size?: number } & FlexProps) {
  return (
    <Flex align="center" justify="center" w={`${size}px`} h={`${size}px`} borderRadius="full" bg={bg} color={color} flexShrink={0} {...rest}>
      <TIcon name={icon} size={Math.round(size * 0.52)} />
    </Flex>
  );
}

/** The day's number (or date) in its own colour. */
export function DayDisc({ day, size = 28, children, ...rest }: { day: number; size?: number; children?: ReactNode } & FlexProps) {
  return (
    <Flex align="center" justify="center" w={`${size}px`} h={`${size}px`} borderRadius="full" bg={dayToken(day)} color="pin.fg" fontWeight={800} fontSize={`${Math.round(size * 0.46)}px`} lineHeight={1} flexShrink={0} className="num" {...rest}>
      {children ?? day}
    </Flex>
  );
}

/** A date cut like the milestone in the logo: round at the top, square at the foot. */
export function Milestone({ top, bottom, day, w = 44, ...rest }: { top: ReactNode; bottom?: ReactNode; day: number; w?: number } & FlexProps) {
  return (
    <Flex
      direction="column"
      align="center"
      justify="center"
      w={`${w}px`}
      minH={`${Math.round(w * 1.1)}px`}
      pt="5px"
      pb="3px"
      borderRadius={`${w / 2}px ${w / 2}px 9px 9px`}
      bg={dayToken(day)}
      color="pin.fg"
      flexShrink={0}
      className="num"
      {...rest}
    >
      <Box fontFamily="heading" fontWeight={800} fontSize={`${Math.round(w * 0.45)}px`} lineHeight={1.05}>
        {top}
      </Box>
      {bottom && (
        <Box fontSize="11.5px" lineHeight={1.2} fontWeight={700}>
          {bottom}
        </Box>
      )}
    </Flex>
  );
}

/** A photo that settles for an icon on a soft ground when there is none, or it won't load. */
export function Photo({ src, icon = "pin", iconSize = 24, alt = "", children, ...rest }: { src?: string | null; icon?: IconName; iconSize?: number; alt?: string; children?: ReactNode } & BoxProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const show = src && broken !== src;
  return (
    <Flex position="relative" overflow="hidden" bg="sunk" color="tx2" align="center" justify="center" flexShrink={0} {...rest}>
      {show ? (
        <Box as="img" src={src} alt={alt} loading="lazy" draggable={false} position="absolute" inset={0} w="full" h="full" objectFit="cover" onError={() => setBroken(src)} />
      ) : (
        <TIcon name={icon} size={iconSize} />
      )}
      {children}
    </Flex>
  );
}

/** Overlapping initials (or pictures) of the people on a trip. */
export function Faces({ people, size = 32, max = 5, ring = "sf", ...rest }: { people: { id?: string; name: string; avatar?: string }[]; size?: number; max?: number; ring?: string } & FlexProps) {
  const shown = people.length > max ? people.slice(0, max - 1) : people;
  const more = people.length - shown.length;
  return (
    <Flex aria-label={people.map((p) => p.name).join(", ")} role="img" flexShrink={0} {...rest}>
      {shown.map((p, i) => (
        <Face key={p.id ?? p.name} person={p} index={i} size={size} ml={i ? `-${Math.round(size * 0.28)}px` : 0} borderWidth="2px" borderColor={ring} />
      ))}
      {more > 0 && (
        <Flex w={`${size}px`} h={`${size}px`} ml={`-${Math.round(size * 0.28)}px`} align="center" justify="center" borderRadius="full" bg="sunk" borderWidth="2px" borderColor={ring} fontSize="11.5px" fontWeight={700}>
          +{more}
        </Flex>
      )}
    </Flex>
  );
}

/** One person: their picture, else their initial on a colour of their own. */
export function Face({ person, index = 0, size = 32, ...rest }: { person: { name: string; avatar?: string }; index?: number; size?: number } & BoxProps) {
  const [broken, setBroken] = useState(false);
  return (
    <Flex w={`${size}px`} h={`${size}px`} align="center" justify="center" borderRadius="full" overflow="hidden" bg={dayToken(index + 1)} color="pin.fg" fontSize={`${Math.round(size * 0.42)}px`} fontWeight={800} lineHeight={1} flexShrink={0} {...rest}>
      {person.avatar && !broken ? (
        <Box as="img" src={person.avatar} alt="" referrerPolicy="no-referrer" w="full" h="full" objectFit="cover" onError={() => setBroken(true)} />
      ) : (
        (person.name.trim()[0] ?? "?").toUpperCase()
      )}
    </Flex>
  );
}

// ---------------------------------------------------------------------------------------------
// The sky bar

export interface SkyBlock {
  from: number;
  to: number;
  travel?: boolean;
  color?: string;
}

/** A day as a strip of sky: morning light to night, the stops as blocks on it, and a white line at
 * sunset. It covers 7 am to midnight, and stretches when the day starts earlier or ends later. */
export function SkyBar({ blocks, sunset, day, height = 26, times, label, ...rest }: { blocks: SkyBlock[]; sunset: number; day: number; height?: number; times?: boolean; label?: string } & BoxProps) {
  // Whole hours, so the ends read as times.
  const from = Math.min(420, ...blocks.map((b) => Math.floor(b.from / 60) * 60));
  const to = Math.max(1440, ...blocks.map((b) => Math.ceil(b.to / 60) * 60));
  const at = (m: number) => Math.min(100, Math.max(0, ((m - from) / (to - from)) * 100));
  const d = at(sunset);
  const sky = `linear-gradient(90deg, #ffe3a3 0, #bfe8f2 ${d * 0.327}%, #9addee ${d * 0.774}%, #ffb184 ${Math.max(d * 0.774, d - 1.2)}%, #7c6fb8 ${d + (100 - d) * 0.207}%, #3b3f78 100%)`;
  const stops = blocks.filter((b) => !b.travel);
  const said =
    label ??
    (stops.length ? `${stops.length} ${stops.length === 1 ? "stop" : "stops"} between ${clock(Math.min(...stops.map((b) => b.from)))} and ${clock(Math.max(...stops.map((b) => b.to)))}` : "Nothing planned") +
      `, sunset ${clock(sunset)}`;
  return (
    <Box role="img" aria-label={said} {...rest}>
      <Box position="relative" h={`${height}px`} borderRadius="9px" overflow="hidden" bg={sky} sx={{ "[data-look=night] &": { filter: "brightness(.86)" } }}>
        {blocks.map((b, i) => (
          <Box
            key={i}
            position="absolute"
            left={`${at(b.from)}%`}
            w={`max(4px, ${at(b.to) - at(b.from)}%)`}
            top={b.travel ? "38%" : "4px"}
            bottom={b.travel ? "38%" : "4px"}
            borderRadius="5px"
            bg={b.travel ? "rgba(255,255,255,.72)" : (b.color ?? dayToken(day))}
            boxShadow={b.travel ? "none" : "0 0 0 1.5px rgba(255,255,255,.8)"}
            transition="left .5s cubic-bezier(.2,1,.4,1), width .5s cubic-bezier(.2,1,.4,1)"
          />
        ))}
        <Box position="absolute" top={0} bottom={0} left={`${d}%`} w="2px" bg="#fff" transition="left .5s" />
      </Box>
      {times && (
        <Box position="relative" h="17px" mt="1px" fontSize="11.5px" color="tx2" aria-hidden className="num">
          <Box position="absolute" left={0}>
            {clock(from)}
          </Box>
          {at(720) > 14 && d - at(720) > 22 && (
            <Box position="absolute" left={`${at(720)}%`} transform="translateX(-50%)">
              noon
            </Box>
          )}
          <Box position="absolute" left={`${d}%`} transform="translateX(-50%)" color="sunInk" fontWeight={700} whiteSpace="nowrap">
            sunset {clock(sunset, true)}
          </Box>
          <Box position="absolute" right={0}>
            {to === 1440 ? "midnight" : clock(to)}
          </Box>
        </Box>
      )}
    </Box>
  );
}

// ---------------------------------------------------------------------------------------------
// Sheets

export interface SheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  sub?: ReactNode;
  /** Says what the sheet is when it has no title of its own. */
  label?: string;
  /** Stays in view above the content: a picture, chips. */
  top?: ReactNode;
  footer?: ReactNode;
  onBack?: () => void;
  width?: number;
  children: ReactNode;
  /** The content brings its own side padding. */
  flush?: boolean;
}

/** Ask Trippin moves in here while the sheet is open. */
function AskSlot({ width }: { width: number }) {
  const setSheet = useAsk((s) => s.setSheet);
  const slot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = slot.current;
    if (el) setSheet({ el, width });
    return () => {
      if (useAsk.getState().sheet?.el === el) setSheet(null);
    };
  }, [setSheet, width]);
  return <div ref={slot} />;
}

/** Where everything about one thing is read and changed: a panel at the right, a sheet from the
 * bottom on phones. */
export function Sheet({ isOpen, onClose, title, sub, label, top, footer, onBack, width = 430, children, flush }: SheetProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} motionPreset="none" scrollBehavior="inside" autoFocus={false} returnFocusOnClose>
      <ModalOverlay bg="rgba(4,24,22,.36)" />
      <ModalContent
        aria-label={typeof title === "string" ? title : label}
        tabIndex={-1}
        position="fixed"
        m={0}
        left={0}
        right={0}
        bottom={0}
        top="auto"
        w="auto"
        maxW="none"
        maxH="min(88dvh, 860px)"
        borderRadius="26px 26px 0 0"
        overflow="hidden"
        animation="t-up .3s cubic-bezier(.2,1,.4,1)"
        sx={{
          outline: "none",
          [WIDE]: { left: "auto", right: "20px", top: "20px", bottom: "20px", width: `min(${width}px, calc(100vw - 40px))`, maxHeight: "none", borderRadius: "28px", animation: "t-side .32s cubic-bezier(.2,1,.4,1)" },
        }}
      >
        <AskSlot width={width} />
        {title !== undefined ? (
          <Flex align="flex-start" gap="6px" px="16px" pt="14px" pb="10px" flexShrink={0}>
            {onBack && <IconBtn icon="back" label="Back" onClick={onBack} ml="-8px" mt="-4px" />}
            <Box flex={1} minW={0} pt="4px">
              <Title as="h2" size={22}>
                {title}
              </Title>
              {sub && <Sub mt="3px">{sub}</Sub>}
            </Box>
            <IconBtn icon="close" label="Close" onClick={onClose} mr="-6px" mt="-4px" />
          </Flex>
        ) : null}
        {top}
        <Box flex="1 1 auto" minH={0} overflowY="auto" overscrollBehavior="contain" px={flush ? 0 : "16px"} pb={footer ? "12px" : "calc(20px + env(safe-area-inset-bottom))"}>
          {children}
        </Box>
        {footer && (
          <Box px="16px" pt="10px" pb="calc(14px + env(safe-area-inset-bottom))" borderTopWidth="1px" borderColor="ln" flexShrink={0}>
            {footer}
          </Box>
        )}
      </ModalContent>
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------------
// Nothing yet, still coming, went wrong

/** Nothing here yet, said kindly, with the one thing to do about it. */
export function Nothing({ icon = "beach", title, children, action, ...rest }: { icon?: IconName; title: ReactNode; children?: ReactNode; action?: ReactNode } & FlexProps) {
  return (
    <Flex direction="column" align="center" textAlign="center" gap="6px" py="32px" px="16px" {...rest}>
      <Disc icon={icon} size={64} mb="6px" />
      <Title as="h2" size={19}>
        {title}
      </Title>
      {children && (
        <Sub maxW="420px" fontSize="14px">
          {children}
        </Sub>
      )}
      {action && <Box mt="10px">{action}</Box>}
    </Flex>
  );
}

export function Loading({ label = "One moment", ...rest }: { label?: string } & FlexProps) {
  return (
    <Flex role="status" align="center" justify="center" gap="12px" py="40px" color="tx2" fontWeight={600} {...rest}>
      <Spinner size="sm" />
      {label}
    </Flex>
  );
}

/** Bars where words will be. */
export function Bones({ rows = 3, h = 76, ...rest }: { rows?: number; h?: number } & BoxProps) {
  return (
    <Box role="status" aria-label="Loading" {...rest}>
      {Array.from({ length: rows }, (_, i) => (
        <Box key={i} h={`${h}px`} mb="10px" borderRadius="18px" bg="sunk" opacity={1 - i * 0.18} sx={{ animation: "t-breathe 1.4s ease-in-out infinite alternate" }} />
      ))}
    </Box>
  );
}
