import { Box, Button, Flex, Spinner, Text, Wrap } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { TIcon as TileIcon, type IconName } from "@/components/ui/icons";
import { Btn, Card, FitTag, Loading, Milestone, Note, Photo, Sub, Tag, Title } from "@/components/ui/kit";
import type { DayFit, ItineraryStop } from "@/modules/itinerary/types";
import { entryFeeFor, openWindows } from "@/modules/itinerary/utils/opening";
import { isMeal } from "@/modules/itinerary/utils/timeline";
import type { KnownPlace } from "@/modules/places/utils/place-look";
import { clock, dateNumber, longDay, weekday } from "@/utils/words";
import { usePlan } from "../usePlan";

/** The photo across the top of a place's sheet, with its name on it. */
export function Hero({ src, icon, title, sub, children }: { src?: string; icon: IconName; title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <Photo src={src} icon={icon} iconSize={54} w="full" minH={src ? "196px" : "150px"} color="tx2">
      <Box position="absolute" inset={0} bg={src ? "linear-gradient(180deg, rgba(4,24,22,.12) 30%, rgba(4,24,22,.82))" : undefined} />
      <Box position="absolute" left="16px" right="16px" bottom="12px" color={src ? "#fff" : "tx"}>
        <Title as="h2" size={26} color="inherit" noOfLines={3} pr={src ? 0 : "40px"}>
          {title}
        </Title>
        {sub && (
          <Text fontSize="13px" fontWeight={600} opacity={src ? 1 : 0.8}>
            {sub}
          </Text>
        )}
      </Box>
      {children}
    </Photo>
  );
}

/** "Fort", "4.6 on Google", "Free", "Hidden gem". */
export function PlaceTags({ label, place, stop }: { label: string; place?: KnownPlace; stop?: ItineraryStop }) {
  const fee = entryFeeFor(stop, place);
  const meal = stop && isMeal(stop);
  const hype = stop?.visitIntel?.hypeLevel;
  return (
    <Wrap spacing="6px">
      <Tag>{label}</Tag>
      {place?.rating !== undefined && (
        <Tag icon="star">
          {place.rating.toFixed(1)} on Google
        </Tag>
      )}
      {!meal && fee && fee.length <= 18 && <Tag>{fee}</Tag>}
      {meal && place?.priceLevel && <Tag>{place.priceLevel}</Tag>}
      {hype === "hidden-gem" && <Tag tone="sunny">Hidden gem</Tag>}
      {hype === "worth-it" && <Tag tone="sunny">Worth it</Tag>}
      {hype === "overhyped" && <Tag tone="warn">Crowded and pricey</Tag>}
    </Wrap>
  );
}

/** Why it's worth it, when to go, and what to know before you do. */
export function WhyBox({ title, place, stop }: { title: string; place?: KnownPlace; stop?: ItineraryStop }) {
  const intel = stop?.visitIntel;
  const fee = entryFeeFor(stop, place);
  const lines: [string, string | undefined][] = [
    ["Best time.", intel?.bestTime],
    ["Not so good.", intel?.avoidTime],
    ["Going in.", !(stop && isMeal(stop)) && fee && fee.length > 18 ? fee : undefined],
    ["Good to know.", intel?.tips?.length ? intel.tips.join(" ") : undefined],
    ["Where.", place?.formattedAddress],
  ];
  const rest = lines.filter((l) => l[1]);
  const why = intel?.why ?? stop?.aiNotes;
  if (!why && rest.length === 0) return null;
  return (
    <Box px="14px" py="12px" borderRadius="16px" bg="sunk" fontSize="13.5px" lineHeight="1.45">
      <Text fontWeight={700} fontSize="13px">
        {why ? title : "About this place"}
      </Text>
      {why}
      {rest.map(([head, body]) => (
        <Box key={head} mt="8px">
          <b>{head}</b> {body}
        </Box>
      ))}
    </Box>
  );
}

/** When the place is open as a green band, you as a block on it, and a line at sunset. */
export function OpenBar({ from, to, hours, color, sunset }: { from: number; to: number; hours?: string; color: string; sunset?: number | null }) {
  const open = openWindows(hours);
  const words =
    open === null ? "Hours not listed" : open.length === 0 ? "Closed this day" : open.some((w) => w.to - w.from >= 1440) ? "Open all day" : `Open ${open.map((w) => `${clock(w.from)} to ${clock(w.to)}`).join(", ")}`;
  const at = (m: number) => Math.min(100, Math.max(0, ((m - 420) / 1020) * 100));
  return (
    <Box>
      <Flex justify="space-between" flexWrap="wrap" columnGap="12px" fontSize="13px" mb="6px" className="num">
        <b>
          You’re here {clock(from)} to {clock(to)}
        </b>
        <Box color={open?.length === 0 ? "crit" : "tx2"} fontWeight={open?.length === 0 ? 700 : 500}>
          {words}
        </Box>
      </Flex>
      <Box aria-hidden position="relative" h="26px" borderRadius="9px" bg="sunk" overflow="hidden">
        {open?.map((w, i) => (
          <Box key={i} position="absolute" top={0} bottom={0} left={`${at(w.from)}%`} w={`${at(w.to) - at(w.from)}%`} bg="color-mix(in srgb, var(--good) 24%, var(--goods))" />
        ))}
        <Box position="absolute" top="5px" bottom="5px" left={`${at(from)}%`} w={`max(6px, ${at(to) - at(from)}%)`} borderRadius="6px" bg={color} transition="left .4s, width .4s" />
        {sunset ? <Box position="absolute" top={0} bottom={0} left={`${at(sunset)}%`} w="2px" bg="sun" /> : null}
      </Box>
    </Box>
  );
}

/** Something to pick: a picture or disc, words, a tag. */
export function Choice({ lead, title, sub, tag, busy, onClick, ...rest }: { lead: ReactNode; title: ReactNode; sub?: ReactNode; tag?: ReactNode; busy?: boolean; onClick?: () => void; isDisabled?: boolean }) {
  return (
    <Button
      type="button"
      variant="unstyled"
      onClick={onClick}
      isDisabled={!onClick}
      display="flex"
      alignItems="center"
      gap="12px"
      w="full"
      h="auto"
      minH="80px"
      p="10px 14px 10px 10px"
      textAlign="left"
      whiteSpace="normal"
      bg="sf"
      borderWidth="1px"
      borderColor="ln"
      borderRadius="xl"
      _hover={onClick ? { borderColor: "ac" } : undefined}
      _active={{ transform: "scale(.985)" }}
      _disabled={{ opacity: busy ? 1 : 0.6, cursor: "default" }}
      {...rest}
    >
      {lead}
      <Box flex={1} minW={0}>
        <Text fontSize="14.5px" fontWeight={700} lineHeight="1.3">
          {title}
        </Text>
        {sub && <Sub fontWeight={500}>{sub}</Sub>}
      </Box>
      {busy ? <Spinner size="sm" flexShrink={0} /> : tag}
    </Button>
  );
}

export const RowPhoto = ({ src, icon }: { src?: string; icon: IconName }) => <Photo src={src} icon={icon} w="58px" h="58px" borderRadius="14px" />;

/** Days a place could go on, best first. */
export function FitList({ fits, saving, onPick }: { fits: DayFit[]; saving: number | null; onPick: (f: DayFit) => void }) {
  const { days, titleOf } = usePlan();
  return (
    <Flex direction="column" gap="10px">
      {fits.map((f) => {
        const day = days.find((d) => d.dayNumber === f.dayNumber);
        return (
          <Choice
            key={f.dayNumber}
            lead={<Milestone day={f.dayNumber} top={dateNumber(f.date)} bottom={weekday(f.date).slice(0, 3)} w={48} />}
            title={day ? titleOf(day) : longDay(f.date)}
            sub={fitLine(f)}
            tag={<FitTag verdict={f.verdict} />}
            busy={saving === f.dayNumber}
            onClick={saving === null ? () => onPick(f) : undefined}
          />
        );
      })}
    </Flex>
  );
}

/** "After Dropadi, at 2:15 pm, 12 min more on the road". */
export const fitLine = (f: DayFit): string => [f.why, f.verdict !== "no" && f.addMinutes >= 5 ? `${f.addMinutes} min more on the road` : null].filter(Boolean).join(", ");

/** Waiting for the server, or what went wrong with a way to ask again. */
export function Wait({ label, error, retry }: { label: string; error?: string; retry?: () => void }) {
  if (error)
    return (
      <Note
        tone="bad"
        icon="warn"
        action={
          retry && (
            <Btn size="sm" variant="secondary" onClick={retry}>
              Try again
            </Btn>
          )
        }
      >
        {error}
      </Note>
    );
  return (
    <Card>
      <Loading label={label} py="26px" />
    </Card>
  );
}

/** Big tiles for what you can do with a stop. */
export function ActTile({ icon, children, onClick, danger, on, href, disabled }: { icon: IconName; children: ReactNode; onClick?: () => void; danger?: boolean; on?: boolean; href?: string; disabled?: boolean }) {
  const link = href ? { as: "a" as const, href, target: "_blank", rel: "noreferrer" } : { type: "button" as const, onClick };
  return (
    <Button
      {...link}
      aria-pressed={on}
      isDisabled={disabled}
      variant="unstyled"
      display="flex"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      gap="5px"
      h="auto"
      minH="72px"
      px="6px"
      py="10px"
      borderRadius="16px"
      borderWidth="1px"
      borderColor={on ? "fill" : "ln"}
      bg={on ? "fill" : "sf"}
      color={on ? "onFill" : danger ? "crit" : "tx"}
      fontSize="12.5px"
      lineHeight="1.25"
      fontWeight={700}
      whiteSpace="normal"
      textAlign="center"
      _hover={on ? undefined : { bg: "sunk" }}
      _disabled={{ opacity: 0.6 }}
    >
      <TileIcon name={icon} />
      {children}
    </Button>
  );
}
