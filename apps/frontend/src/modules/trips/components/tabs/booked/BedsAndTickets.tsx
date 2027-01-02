import { Box, Button, Flex, Grid, type GridProps, Text } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import { dayToken } from "@/components/ui/day";
import { TIcon, type IconName } from "@/components/ui/icons";
import { Btn, Card, Nothing, Sub, Tag, Title } from "@/components/ui/kit";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { TRANSPORT_BOOKING_TYPES, type TripBooking } from "@/modules/trips/types/trip-extras.types";
import type { TripLeg, TripStay } from "@/modules/trips/types/trip-leg.types";
import { addDays, firstUncoveredRange, getEffectiveStays, getNightStay, getUncoveredNights, nightCount } from "@/modules/trips/utils/stay.utils";
import { clockOf, countWord, dayWords, listWords, longDay, plural } from "@/utils/words";
import { VehicleRentals } from "../VehicleRentals";
import { BookingSheets } from "./BookingSheets";
import { StaySheets } from "./StaySheets";
import { BOOKING_KINDS, hopsOf, nightsOf, takes, type BookedSheet } from "./kinds";

/** Which nights have a bed, every stay and booking in the order it happens, and what's missing. */
export function BedsAndTickets() {
  const { trip, legs, canEdit } = usePlan();
  const [sheet, setSheet] = useState<BookedSheet | null>(null);
  const hops = hopsOf(trip, legs);
  const ticketed = new Set(trip.bookings.map((b) => b.transferId).filter(Boolean));

  const cards: { at: string; key: string; card: ReactNode }[] = [];
  for (const leg of legs) {
    for (const s of getEffectiveStays(leg)) {
      // Most places let you in from 2 pm.
      cards.push({ at: `${s.checkInDate} ${s.checkInTime ?? "14:00"}`, key: `s-${s.id}`, card: <StayCard leg={leg} stay={s} onClick={() => setSheet({ t: "seeStay", legId: leg.id, id: s.id })} /> });
    }
    const open = getUncoveredNights(leg);
    if (open.length > 0) {
      cards.push({
        at: `${open[0]} 14:01`,
        key: `n-${leg.id}`,
        card: (
          <TicketCard
            icon="bed"
            title={`A bed in ${leg.name || leg.baseCity}`}
            line={open.length > 3 ? `${plural(open.length, "night")} from ${dayWords(open[0])}` : `The ${open.length === 1 ? "night" : "nights"} of ${listWords(open.map(dayWords))}`}
            tag={<Tag tone="warn">Missing</Tag>}
          >
            {canEdit && (
              <Grid templateColumns="1fr 1fr" gap="8px">
                <Btn size="sm" variant="secondary" icon="search" onClick={() => setSheet({ t: "find", legId: leg.id })} aria-label={`Find a stay in ${leg.name || leg.baseCity}`}>
                  Find one
                </Btn>
                <Btn size="sm" variant="secondary" icon="plus" onClick={() => setSheet({ t: "stay", legId: leg.id, draft: firstUncoveredRange(leg) })} aria-label={`Add your stay in ${leg.name || leg.baseCity}`}>
                  Add yours
                </Btn>
              </Grid>
            )}
          </TicketCard>
        ),
      });
    }
  }
  if (canEdit) {
    for (const h of hops) {
      if (ticketed.has(h.id)) continue;
      cards.push({
        at: `${h.date} 00:02`,
        key: `h-${h.id}`,
        card: (
          <TicketCard
            icon="move"
            title={`${h.from} to ${h.to}`}
            line={`${longDay(h.date)}. Add the ticket and that day starts when you’re there.`}
            tag={<Tag>No ticket</Tag>}
            onClick={() => setSheet({ t: "booking", hop: h.id, draft: { type: "train", startDate: h.date, transferId: h.id, fromPlace: h.from, toPlace: h.to } })}
          />
        ),
      });
    }
  }
  for (const b of trip.bookings) {
    cards.push({ at: `${b.startDate} ${b.startTime ?? "00:03"}`, key: `b-${b.id}`, card: <BookingCard booking={b} onClick={() => setSheet({ t: "seeBooking", id: b.id })} /> });
  }
  cards.sort((a, b) => a.at.localeCompare(b.at));
  const nothing = trip.bookings.length === 0 && legs.every((l) => getEffectiveStays(l).length === 0);

  return (
    <Grid gap="16px">
      <Nights
        legs={legs}
        onAdd={canEdit ? () => setSheet({ t: "choose" }) : undefined}
        onNight={(leg, date, stay) =>
          stay ? setSheet({ t: "seeStay", legId: leg.id, id: stay.id }) : canEdit ? setSheet({ t: "stay", legId: leg.id, draft: { checkInDate: date, checkOutDate: addDays(date, 1) } }) : undefined
        }
      />
      {nothing && !canEdit ? (
        <Nothing icon="ticket" title="Nothing booked yet">
          Stays and tickets show up here once someone adds them.
        </Nothing>
      ) : (
        <Grid gap="14px" templateColumns="repeat(auto-fill, minmax(min(100%, 300px), 1fr))" alignItems="start">
          {cards.map((c) => (
            <Box key={c.key}>{c.card}</Box>
          ))}
        </Grid>
      )}
      {canEdit && <Sub>{trip.bookings.length === 0 ? "No tickets or tables yet. Add them and the days move around them." : "Times go straight into the plan."}</Sub>}
      <Box mt="10px">
        <VehicleRentals />
      </Box>
      <BookingSheets sheet={sheet} open={setSheet} hops={hops} />
      <StaySheets sheet={sheet} open={setSheet} />
    </Grid>
  );
}

/** Every night of the trip as a block in its town's colour. */
function Nights({ legs, onAdd, onNight }: { legs: TripLeg[]; onAdd?: () => void; onNight: (leg: TripLeg, date: string, stay?: TripStay) => void }) {
  const { days } = usePlan();
  const nights = legs.flatMap((leg) => nightsOf(leg).map((date) => ({ leg, date, stay: getNightStay(leg, date) })));
  const left = nights.filter((n) => !n.stay).length;
  const covered = nights.length - left;
  /** A town takes the colour of its first day. */
  const color = (leg: TripLeg) => dayToken(days.find((d) => d.legId === leg.id)?.dayNumber ?? legs.indexOf(leg) + 1);
  const same = (a?: (typeof nights)[number], b?: (typeof nights)[number]) => Boolean(a && b && a.leg.id === b.leg.id && a.stay?.id === b.stay?.id);
  const words = countWord(left);
  return (
    <Card p={{ base: "14px", md: "18px" }}>
      <Flex align="center" gap="10px" flexWrap="wrap">
        <Title as="h2" size={20}>
          {nights.length === 0 ? "Beds and tickets" : left === 0 ? "Every night has a bed" : covered === 0 ? "No beds yet" : `${words[0].toUpperCase()}${words.slice(1)} ${left === 1 ? "night needs" : "nights need"} a bed`}
        </Title>
        {nights.length > 0 && (
          <Tag tone={left === 0 ? "good" : "warn"}>
            {covered} of {nights.length}
          </Tag>
        )}
        <Box flex={1} />
        {onAdd && (
          <Btn icon="plus" onClick={onAdd}>
            Add a booking
          </Btn>
        )}
      </Flex>
      {nights.length > 0 && (
        <Grid mt="14px" gap="8px 4px" templateColumns={{ base: `repeat(${Math.min(nights.length, 7)}, minmax(0, 1fr))`, md: `repeat(${Math.min(nights.length, 14)}, minmax(0, 1fr))` }}>
          {nights.map((n, i) => (
            <Button key={`${n.leg.id}-${n.date}`} type="button" variant="unstyled" display="block" w="full" h="auto" borderRadius="14px" aria-label={`${longDay(n.date)}, ${n.stay?.name ?? "no bed yet"}`} title={n.stay?.name ?? "No bed yet"} onClick={() => onNight(n.leg, n.date, n.stay)}>
              <Flex
                h="46px"
                align="center"
                justify="center"
                bg={n.stay ? color(n.leg) : "warnSoft"}
                color={n.stay ? "pin.fg" : "warn"}
                borderLeftRadius={same(nights[i - 1], n) ? "4px" : "14px"}
                borderRightRadius={same(n, nights[i + 1]) ? "4px" : "14px"}
              >
                <TIcon name={n.stay ? "moon" : "bed"} size={18} />
              </Flex>
              <Text mt="3px" fontSize="12.5px" fontWeight={700} color="tx2" textAlign="center" noOfLines={1} className="num">
                {dayWords(n.date)}
              </Text>
            </Button>
          ))}
        </Grid>
      )}
    </Card>
  );
}

/** A tile, a title, a tag, and up to three facts under a dashed line, like the stub of a ticket. */
function TicketCard({ icon, title, line, tag, facts = [], onClick, children }: { icon: IconName; title: string; line?: string; tag?: ReactNode; facts?: { label: string; value: string }[]; onClick?: () => void; children?: ReactNode }) {
  const top = (
    <Flex gap="12px" p="14px" align="flex-start" textAlign="left">
      <Flex w="54px" h="54px" align="center" justify="center" borderRadius="14px" bg="sunk" color="ac" flexShrink={0}>
        <TIcon name={icon} size={24} />
      </Flex>
      <Box flex={1} minW={0}>
        <Title as="h3" size={17}>
          {title}
        </Title>
        {line && (
          <Sub mt="2px" fontWeight={500}>
            {line}
          </Sub>
        )}
      </Box>
      {tag}
    </Flex>
  );
  const stub = facts.length > 0 && <Facts facts={facts} px="14px" py="11px" borderTopWidth="2px" borderStyle="dashed" borderColor="ln" />;
  return (
    <Card overflow="hidden">
      {onClick ? (
        <Button type="button" variant="unstyled" display="block" w="full" h="auto" whiteSpace="normal" fontWeight="inherit" borderRadius="xl" _hover={{ bg: "sunk" }} onClick={onClick}>
          {top}
          {stub}
        </Button>
      ) : (
        <>
          {top}
          {stub}
        </>
      )}
      {children && (
        <Box px="14px" py="12px" borderTopWidth="2px" borderStyle="dashed" borderColor="ln">
          {children}
        </Box>
      )}
    </Card>
  );
}

/** Short facts side by side: a small label over what it is. */
export function Facts({ facts, ...rest }: { facts: { label: string; value: string }[] } & GridProps) {
  return (
    <Grid templateColumns={`repeat(${facts.length}, minmax(0, auto))`} justifyContent="space-between" gap="14px" textAlign="left" {...rest}>
      {facts.map((f) => (
        <Box key={f.label} minW={0}>
          <Text fontSize="12.5px" fontWeight={500} color="tx2">
            {f.label}
          </Text>
          <Text data-private={f.label === "Number" || undefined} fontSize="14px" fontWeight={700} lineHeight={1.35} className="num" overflowWrap="anywhere">
            {f.value}
          </Text>
        </Box>
      ))}
    </Grid>
  );
}

function StayCard({ leg, stay, onClick }: { leg: TripLeg; stay: TripStay; onClick: () => void }) {
  return (
    <TicketCard
      icon="bed"
      title={stay.name}
      line={stay.address ?? (leg.name || leg.baseCity)}
      tag={stay.confirmationNumber ? <Tag tone="good">Booked</Tag> : <Tag>Added</Tag>}
      facts={[
        { label: "Check in", value: [dayWords(stay.checkInDate), clockOf(stay.checkInTime)].filter(Boolean).join(", ") },
        { label: "Check out", value: [dayWords(stay.checkOutDate), clockOf(stay.checkOutTime)].filter(Boolean).join(", ") },
        { label: "Nights", value: String(nightCount(stay)) },
      ]}
      onClick={onClick}
    />
  );
}

function BookingCard({ booking: b, onClick }: { booking: TripBooking; onClick: () => void }) {
  const kind = BOOKING_KINDS[b.type] ?? BOOKING_KINDS.other;
  const travel = TRANSPORT_BOOKING_TYPES.includes(b.type);
  const way = b.fromPlace && b.toPlace ? `${b.fromPlace} to ${b.toPlace}` : undefined;
  const long = travel ? takes(b) : undefined;
  const gets = clockOf(b.endTime);
  const facts = [
    { label: travel ? "Leaves" : "Day", value: [dayWords(b.startDate), travel ? clockOf(b.startTime) : ""].filter(Boolean).join(", ") },
    ...(!travel && b.startTime ? [{ label: "Time", value: clockOf(b.startTime) }] : []),
    ...(travel && gets ? [{ label: "Gets in", value: gets }] : []),
    ...(long ? [{ label: "Takes", value: long }] : b.confirmationNumber ? [{ label: "Number", value: b.confirmationNumber }] : []),
  ];
  return <TicketCard icon={kind.icon} title={b.title} line={[way !== b.title && way, b.provider, !way && !b.provider && kind.label].filter(Boolean).join(", ")} tag={<Tag tone="good">Booked</Tag>} facts={facts} onClick={onClick} />;
}
