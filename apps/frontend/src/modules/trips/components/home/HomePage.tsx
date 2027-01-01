import { Box, Flex, Grid, LinkBox, LinkOverlay, Text } from "@chakra-ui/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { TripScene } from "@/components/trips/TripScene";
import { Bones, Btn, Card, Chip, Disc, Faces, LinkRow, Note, Nothing, Photo, SearchBox, Sub, Tag, Title } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { getPhotoUrl } from "@/modules/places/api/places.api";
import { DescribeTrip } from "@/modules/trips/components/create/DescribeTrip";
import { useTripBundleQuery, useTripsQuery } from "@/modules/trips/hooks/useTrips";
import type { Trip } from "@/modules/trips/types/trip.types";
import { getEffectiveStays } from "@/modules/trips/utils/stay.utils";
import { getEffectiveLegs } from "@/modules/trips/utils/trip-leg.utils";
import { countdown, isOver, nudgesFor } from "@/modules/trips/utils/trip-nudges";
import { useAuthStore } from "@/store/authStore";
import { daysBetween, doneIn, longDay, plural, spanWords, todayYmd } from "@/utils/words";
import { TripMenu } from "./TripMenu";

type Shown = "all" | "coming" | "past" | "away";
/** With fewer trips than this, looking is quicker than searching. */
const MANY = 6;

/** The next trip, what's worth doing about it, and all the others. */
export function HomePage() {
  const me = useAuthStore((s) => s.user?.id);
  const { data: trips, isLoading, error, refetch, isFetching } = useTripsQuery();
  const [text, setText] = useState("");
  const [shown, setShown] = useState<Shown>("all");
  const today = todayYmd();

  if (isLoading)
    return (
      <Grid gap="22px" templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 1.9fr) minmax(300px, 1fr)" }}>
        <Bones rows={1} h={340} />
        <Bones rows={3} h={92} />
      </Grid>
    );
  if (!trips)
    return (
      <Nothing icon="wifioff" title="Couldn’t load your trips" action={<Btn isLoading={isFetching} onClick={() => void refetch()}>Try again</Btn>}>
        {getApiErrorMessage(error)}
      </Nothing>
    );
  if (trips.length === 0) return <First />;

  const sorted = [...trips].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const ahead = sorted.filter((t) => !isOver(t, today));
  const over = sorted.filter((t) => isOver(t, today)).reverse();
  const next = ahead[0];
  const q = text.trim().toLowerCase();
  const looking = Boolean(q) || shown !== "all";
  const hit = (t: Trip) => !q || [t.title, t.destinationCity, t.destinationCountry, ...getEffectiveLegs(t).map((l) => l.name || l.baseCity)].some((s) => s?.toLowerCase().includes(q));
  const coming = (looking ? ahead : ahead.slice(1)).filter(hit);
  const past = over.filter((t) => t.status !== "archived" && hit(t));
  const away = over.filter((t) => t.status === "archived" && hit(t));
  const counts: Record<Shown, number> = { all: trips.length, coming: ahead.length, past: over.filter((t) => t.status !== "archived").length, away: over.filter((t) => t.status === "archived").length };
  const group = (key: Shown, title: string, list: Trip[]) =>
    list.length > 0 && (shown === "all" || shown === key) ? (
      <Box as="section" aria-label={title}>
        <Title as="h2" size={23} mb="12px">
          {title}
        </Title>
        <Grid gap="18px" templateColumns="repeat(auto-fill, minmax(min(100%, 300px), 1fr))">
          {list.map((t) => (
            <TripTile key={t.id} trip={t} today={today} isOwner={t.userId === me} />
          ))}
        </Grid>
      </Box>
    ) : null;

  return (
    <Grid gap="26px">
      {next ? (
        <Next trip={next} today={today} />
      ) : (
        <Card>
          <Nothing
            icon="beach"
            title="Nothing coming up"
            action={
              <Btn as={Link} to="/trips/new" icon="plus">
                Plan a trip
              </Btn>
            }
          >
            Where to next?
          </Nothing>
        </Card>
      )}
      {trips.length >= MANY && (
        <Flex gap="10px" flexWrap="wrap" align="center">
          <SearchBox value={text} onChange={setText} label="Find a trip" placeholder="Find a trip or a town" flex={{ base: "1 1 100%", md: "0 1 340px" }} />
          <Flex role="group" aria-label="Which trips" gap="8px" overflowX="auto" py="2px" sx={{ scrollbarWidth: "none" }}>
            {(
              [
                ["all", "All"],
                ["coming", "Coming up"],
                ["past", "Past"],
                ["away", "Put away"],
              ] as const
            )
              .filter(([k]) => k === "all" || counts[k] > 0)
              .map(([k, label]) => (
                <Chip key={k} on={k === shown} onClick={() => setShown(k)} className="num">
                  {label} {counts[k]}
                </Chip>
              ))}
          </Flex>
        </Flex>
      )}
      {group("coming", looking ? "Coming up" : "Your other trips", coming)}
      {group("past", "Past trips", past)}
      {group("away", "Put away", away)}
      {q && coming.length + past.length + away.length === 0 && <Nothing icon="search" title={`No trip called “${text.trim()}”`} />}
    </Grid>
  );
}

/** Before the first trip: say where, and off you go. */
function First() {
  return (
    <Grid gap="22px" templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1fr)" }}>
      <Box position="relative" minH={{ base: "220px", lg: "460px" }} borderRadius="3xl" overflow="hidden">
        <TripScene seed="first trip" position="absolute" inset={0} w="full" h="full" />
      </Box>
      <Flex direction="column" justify="center" gap="14px">
        <Title as="h1" size={38}>
          Where to first?
        </Title>
        <Text fontSize="16px" lineHeight={1.5} color="tx2">
          Say it in a sentence and Trippin sets up the towns and dates. You pick the places, and the days plan themselves around where you sleep.
        </Text>
        <DescribeTrip />
        <Btn as={Link} to="/trips/new" variant="ghost" alignSelf="flex-start" icon="cal">
          Or pick the towns and dates yourself
        </Btn>
      </Flex>
    </Grid>
  );
}

/** The next trip big, with its own best photo once that's known, and what's left to do beside it. */
function Next({ trip, today }: { trip: Trip; today: string }) {
  const { data } = useTripBundleQuery(trip.id);
  const count = countdown(trip, today);
  const on = daysBetween(today, trip.startDate) <= 0;
  const stops = data?.itinerary?.days.flatMap((d) => d.stops).filter((s) => !["transfer", "return", "meal"].includes(s.stopType ?? "")) ?? [];
  const planned = new Set(stops.map((s) => s.placeId));
  const best = [...(data?.places ?? [])]
    .filter((p) => p.photoName && !["restaurant", "cafe", "bar"].includes(p.kind ?? ""))
    .sort((a, b) => Number(planned.has(b.googlePlaceId)) - Number(planned.has(a.googlePlaceId)) || (b.rating ?? 0) * Math.log((b.userRatingCount ?? 0) + 2) - (a.rating ?? 0) * Math.log((a.userRatingCount ?? 0) + 2))[0];
  const stays = getEffectiveLegs(trip).flatMap(getEffectiveStays).length;
  const days = daysBetween(trip.startDate, trip.endDate) + 1;
  const facts = [
    [days, days === 1 ? "day" : "days"],
    ...(stops.length ? [[stops.length, stops.length === 1 ? "stop" : "stops"]] : []),
    ...(stays ? [[stays, stays === 1 ? "stay" : "stays"]] : []),
  ] as [number, string][];
  const nudges = nudgesFor(trip, today, data?.review).slice(0, 4);
  const open = on ? `/trips/${trip.id}/today` : `/trips/${trip.id}`;
  return (
    <Grid gap="22px" templateColumns={{ base: "minmax(0, 1fr)", lg: nudges.length ? "minmax(0, 1.9fr) minmax(300px, 1fr)" : "minmax(0, 1fr)" }}>
      <LinkBox as="article" position="relative" display="flex" flexDirection="column" justifyContent="space-between" gap="24px" minH={{ base: "300px", md: "380px" }} p={{ base: "20px", md: "30px 34px" }} borderRadius="3xl" overflow="hidden" boxShadow="ds2" color="#fff" isolation="isolate" _focusWithin={{ outline: "3px solid var(--p)", outlineOffset: "3px" }}>
        <TripScene seed={trip.id} position="absolute" inset={0} w="full" h="full" zIndex={-2} />
        {best?.photoName && <Photo src={getPhotoUrl(best.photoName, { tripId: trip.id, maxHeightPx: 1000 })} bg="transparent" color="transparent" position="absolute" inset={0} zIndex={-2} />}
        <Box position="absolute" inset={0} zIndex={-1} bg="linear-gradient(90deg, rgba(4,24,22,.76), rgba(4,24,22,.18) 78%), linear-gradient(0deg, rgba(4,24,22,.5), transparent 50%)" />
        <Flex gap="16px" justify="space-between" align="flex-start">
          <Box minW={0}>
            <Title as="h1" size={46} fontSize={{ base: "32px", md: "46px" }} color="inherit" overflowWrap="anywhere">
              <LinkOverlay as={Link} to={open} _focusVisible={{ outline: "none" }}>
                {trip.title}
              </LinkOverlay>
            </Title>
            <Text mt="6px" fontSize={{ base: "14px", md: "16px" }} fontWeight={600}>
              {longDay(trip.startDate)} to {longDay(trip.endDate)}
            </Text>
            {(trip.people?.length ?? 0) > 1 && <Faces people={trip.people!} size={34} ring="#fff" mt="12px" />}
          </Box>
          <Stone {...count} />
        </Flex>
        <Flex gap={{ base: "20px", md: "34px" }} align="flex-end" flexWrap="wrap">
          {facts.map(([n, word]) => (
            <Box key={word} fontWeight={600} lineHeight={1.2}>
              <Text fontFamily="heading" fontWeight={800} fontSize={{ base: "26px", md: "34px" }} lineHeight={1.1} className="num">
                {n}
              </Text>
              {word}
            </Box>
          ))}
          <Btn as="span" ml={{ sm: "auto" }} icon={on ? "nav" : "route"} pointerEvents="none">
            {on ? "See today" : "Open the plan"}
          </Btn>
        </Flex>
      </LinkBox>
      {nudges.length > 0 && (
        <Card as="section" aria-label="What’s left to do" p="14px 8px" borderRadius="3xl">
          <Title as="h2" size={20} px="12px" mb="6px">
            {on ? "While you’re there" : "Before you go"}
          </Title>
          {nudges.map((n) => (
            <LinkRow key={n.title} as={Link} {...{ to: n.to }} lead={<Disc icon={n.icon} size={44} />} title={n.title} sub={n.sub} minH="72px" />
          ))}
        </Card>
      )}
    </Grid>
  );
}

/** The roadside stone from the logo, counting down. */
function Stone({ top, n, unit, said }: { top: string; n: number; unit: string; said: string }) {
  return (
    <Box role="img" aria-label={said} position="relative" w={{ base: "84px", md: "118px" }} flexShrink={0} color="#08302C" animation="t-bob 3.6s ease-in-out infinite">
      <Box as="svg" viewBox="0 0 74 84" w="full" display="block">
        <path d="M3 84V37a34 34 0 0 1 68 0v47z" fill="#fff" />
        <path d="M3 38v-1a34 34 0 0 1 68 0v1z" fill="#FFD43B" />
      </Box>
      <Flex position="absolute" inset={0} direction="column" align="center" textAlign="center" fontWeight={800} lineHeight={1}>
        <Text mt="22%" maxW="76%" fontSize={{ base: "11px", md: "15px" }} noOfLines={1} textTransform="uppercase">
          {top}
        </Text>
        <Text mt={{ base: "10px", md: "14px" }} fontFamily="heading" fontSize={{ base: "30px", md: "44px" }} className="num">
          {n}
        </Text>
        <Text fontSize={{ base: "11.5px", md: "14px" }}>{unit}</Text>
      </Flex>
    </Box>
  );
}

function TripTile({ trip, today, isOwner }: { trip: Trip; today: string; isOwner: boolean }) {
  const over = isOver(trip, today);
  const left = daysBetween(today, trip.startDate);
  const towns = [...new Set(getEffectiveLegs(trip).map((l) => l.name || l.baseCity))].filter(Boolean);
  const nudge = over ? undefined : nudgesFor(trip, today)[0];
  return (
    <LinkBox as={Card} position="relative" overflow="hidden" transition="transform .2s, box-shadow .2s" _hover={{ boxShadow: "ds2", transform: "translateY(-2px)" }} _focusWithin={{ outline: "3px solid var(--p)", outlineOffset: "2px" }}>
      <Box position="relative" h="150px">
        <TripScene seed={trip.id} faded={over} w="full" h="full" />
        <Flex position="absolute" left="12px" top="12px" gap="6px">
          {over ? <Tag>{trip.status === "archived" ? "Put away" : doneIn(trip.endDate, today)}</Tag> : <Tag tone="sunny">{left > 1 ? `${left} days to go` : left === 1 ? "Tomorrow" : "On now"}</Tag>}
        </Flex>
        <Box position="absolute" right="8px" top="6px" zIndex={1}>
          <TripMenu trip={trip} isOwner={isOwner} />
        </Box>
      </Box>
      <Box p="12px 16px 16px">
        <Flex align="flex-start" gap="10px">
          <Box flex={1} minW={0}>
            <Title as="h3" size={19} overflowWrap="anywhere">
              <LinkOverlay as={Link} to={`/trips/${trip.id}`} _focusVisible={{ outline: "none" }}>
                {trip.title}
              </LinkOverlay>
            </Title>
            <Sub mt="3px">
              {spanWords(trip.startDate, trip.endDate)}
              {towns.length > 0 && `, ${towns.slice(0, 3).join(", ")}${towns.length > 3 ? ` and ${plural(towns.length - 3, "more town")}` : ""}`}
            </Sub>
          </Box>
          {(trip.people?.length ?? 0) > 1 && <Faces people={trip.people!} size={28} max={3} />}
        </Flex>
        {nudge && (
          <Note mt="10px" icon={nudge.icon} py="7px" flexWrap="nowrap">
            {nudge.title}
          </Note>
        )}
      </Box>
    </LinkBox>
  );
}
