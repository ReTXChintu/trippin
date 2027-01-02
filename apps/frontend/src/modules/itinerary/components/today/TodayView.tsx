import { Box, Button, Flex, Grid, Text, useMediaQuery } from "@chakra-ui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useOnlineStatus } from "@/components/states/useOnlineStatus";
import { TIcon } from "@/components/ui/icons";
import { Bones, Btn, Card, Disc, IconBtn, Note, Nothing, Photo, Sub, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { DayMap } from "@/modules/itinerary/components/map/DayMap";
import { PlanProvider } from "@/modules/itinerary/components/trip/PlanProvider";
import { PlanSheets } from "@/modules/itinerary/components/trip/PlanSheets";
import { usePlan, type TripTab } from "@/modules/itinerary/components/trip/usePlan";
import { useItineraryQuery } from "@/modules/itinerary/hooks/useItinerary";
import type { ItineraryDay } from "@/modules/itinerary/types";
import { dayGoogleMapsUrl } from "@/modules/itinerary/utils/plan.utils";
import { isMealSlot, stopIcon, stopLine, stopTitle, type DayTimeline, type StopBlock } from "@/modules/itinerary/utils/timeline";
import { BOOKING_KINDS } from "@/modules/trips/components/tabs/booked/kinds";
import { useTripQuery } from "@/modules/trips/hooks/useTrips";
import type { TransportationMode } from "@/types";
import { clock, clockOf, dateNumber, kmWords, longDay, minutesOf, shortName, spanWords, spell, todayYmd, weekday } from "@/utils/words";
import { dayNow, leaveFor, type DayNow } from "./day-now";
import { LateSheet } from "./LateSheet";

/** The stop you've said you're at, by trip. Forgotten when the page is closed: the clock takes over. */
const hereOn = new Map<string, string>();

const GOOGLE_MODE: Record<TransportationMode, string> = { Walking: "walking", Cab: "driving", "Self Drive": "driving", Bike: "bicycling", "Public Transport": "transit" };

const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

/** Today: what's next and how long you have, on the map, with a tick for every place you leave. */
export function TodayView() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { data: trip, isLoading, error, refetch, isFetching } = useTripQuery(id);
  const goTo = (tab: TripTab, view?: string, city?: string) => {
    const to = new URLSearchParams({ ...(tab !== "plan" && { tab }), ...(view && { view }), ...(city && { city }) }).toString();
    navigate(`/trips/${id}${to ? `?${to}` : ""}`);
  };
  if (!trip)
    return isLoading ? (
      <Bones rows={3} h={180} />
    ) : (
      <Nothing icon="wifioff" title="Can’t open this trip" action={<Btn isLoading={isFetching} onClick={() => void refetch()}>Try again</Btn>}>
        {getApiErrorMessage(error)}
      </Nothing>
    );
  return (
    <PlanProvider trip={trip} goTo={goTo} openDay={(n) => navigate(`/trips/${id}${n ? `?day=${n}` : ""}`)}>
      <Today />
      <PlanSheets />
    </PlanProvider>
  );
}

function Today() {
  const { trip, days, weather, naming } = usePlan();
  const { isLoading } = useItineraryQuery(trip.id);
  const [params, setParams] = useSearchParams();
  const [tick, setTick] = useState(nowMinutes);
  useEffect(() => {
    const timer = window.setInterval(() => setTick(nowMinutes()), 20_000);
    return () => window.clearInterval(timer);
  }, []);
  // `?at=14:10` shows the page as it is at that time.
  const now = minutesOf(params.get("at")) ?? tick;
  const today = todayYmd();
  const asked = Number(params.get("day"));
  const day = days.find((d) => d.dayNumber === asked) ?? days.find((d) => d.date === today);
  const back = `/trips/${trip.id}`;

  if (isLoading) return <Bones rows={3} h={180} />;
  const w = day && weather.get(day.date);
  const where = day && (naming(day).outTo ?? naming(day).city);
  return (
    <Grid gap="14px" templateColumns="minmax(0, 1fr)">
      <Flex align="center" gap="8px">
        <IconBtn as={Link} {...{ to: day ? `${back}?day=${day.dayNumber}` : back }} icon="back" label="Back to the plan" ml="-10px" />
        <Box flex={1} minW={0}>
          <Title as="h1" size={26} fontSize={{ base: "21px", md: "26px" }}>
            {day ? `${weekday(day.date)} in ${where}` : trip.title}
          </Title>
          {day && (
            <Sub className="num">
              {[`Day ${day.dayNumber} of ${days.length}`, w && `${Math.round(w.tempMaxC)}° by day`, (w?.rainChance ?? 0) >= 30 && `${w!.rainChance}% chance of rain`].filter(Boolean).join(", ")}
            </Sub>
          )}
        </Box>
      </Flex>
      {days.length > 1 && (
        <Flex gap="6px" role="group" aria-label="Days" overflowX="auto" py="2px" sx={{ scrollbarWidth: "none" }}>
          {days.map((d) => {
            const on = d === day;
            return (
              <Button
                key={d.dayNumber}
                variant="unstyled"
                aria-pressed={on}
                aria-label={longDay(d.date)}
                onClick={() => setParams(d.date === today ? {} : { day: String(d.dayNumber) }, { replace: true })}
                minW="76px"
                h="44px"
                px="12px"
                flexShrink={0}
                borderRadius="full"
                fontSize="13.5px"
                fontWeight={700}
                className="num"
                bg={on ? `day.${((d.dayNumber - 1) % 8) + 1}` : "sf"}
                color={on ? "pin.fg" : "tx"}
                boxShadow={on ? "none" : "inset 0 0 0 1px var(--line)"}
              >
                {d.date === today ? "Today" : `${weekday(d.date).slice(0, 3)} ${dateNumber(d.date)}`}
              </Button>
            );
          })}
        </Flex>
      )}
      {!day || day.stops.length === 0 ? (
        <Card>
          <Nothing
            icon="sun"
            title={!day ? (days.length === 0 ? "No days planned yet" : "You’re not on this trip today") : day.date === today ? "Nothing planned today" : "Nothing planned"}
            action={
              <Btn as={Link} to={day ? `${back}?day=${day.dayNumber}` : back}>
                See the plan
              </Btn>
            }
          >
            {!day ? (days.length === 0 ? "This page follows your plan, so make that first." : `This page comes alive between ${spanWords(trip.startDate, trip.endDate)}. Until then, pick a day to see how it goes.`) : "A day with no alarm. Or pick something from Places."}
          </Nothing>
        </Card>
      ) : (
        <OneDay key={day.dayNumber} day={day} now={day.date === today ? now : null} />
      )}
    </Grid>
  );
}

/** `now` is null on any day but today: nothing to count down to. */
function OneDay({ day, now }: { day: ItineraryDay; now: number | null }) {
  const { trip, lineOf, canEdit, act, busy, openStop, find, bedOf, legOf } = usePlan();
  const say = useSay();
  const client = useQueryClient();
  const online = useOnlineStatus();
  const [here, setHere] = useState(() => hereOn.get(trip.id));
  const [late, setLate] = useState(false);
  const [side] = useMediaQuery("(min-width: 992px)", { ssr: false });
  const line = useMemo(() => lineOf(day), [lineOf, day]);
  const d = now === null ? null : dayNow(line, now, here);
  const edits = canEdit && online;

  const at = (stopId: string | undefined) => {
    if (stopId) hereOn.set(trip.id, stopId);
    else hereOn.delete(trip.id);
    setHere(stopId);
  };
  const done = async (b: StopBlock) => {
    const ok = await act({ action: "setStatus", dayNumber: day.dayNumber, stopId: b.stop.id, status: "done" }, { quiet: true });
    if (!ok) return;
    if (here === b.stop.id) at(undefined);
    void client.invalidateQueries({ queryKey: ["passport"] });
    const name = shortName(stopTitle(b.stop));
    say(b.stop.stopType === "meal" ? `${name} is ticked off` : `${name} is stamped`, b.stop.stopType === "meal" ? undefined : { icon: "passport", more: "It’s in your passport." });
  };
  const way = (s: { coordinates?: { lat: number; lng: number } }) => (s.coordinates ? `https://www.google.com/maps/dir/?api=1&destination=${s.coordinates.lat},${s.coordinates.lng}&travelmode=${GOOGLE_MODE[trip.transportationMode] ?? "driving"}` : undefined);

  const sun = line.blocks.find((b) => b.stop.forSunset && b.stop.status !== "skipped");
  const booked = trip.bookings.filter((b) => b.startDate.slice(0, 10) === day.date);
  const whole = dayGoogleMapsUrl(day, bedOf(day)?.coordinates ?? legOf(day)?.hotelCoordinates, trip.transportationMode);
  const heading = d?.heading;
  const after = d ? d.after : line.blocks;
  const over = d?.phase === "over";

  return (
    <Grid gap={{ base: "14px", lg: "22px" }} templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(420px, 1fr) minmax(0, 1.15fr)" }} alignItems="start">
      <Box order={{ base: 1, lg: 2 }} position={{ lg: "sticky" }} top="84px">
        <Box position="relative" h={{ base: "230px", md: "320px", lg: "calc(100dvh - 104px)" }} minH={{ lg: "460px" }} borderRadius="26px" overflow="hidden" bg="map.water">
          <DayMap
            day={day}
            line={line}
            bottom={40}
            zoomButtons={side}
            onStop={(id) => {
              const found = find(id);
              if (found) openStop(found.stop);
            }}
          />
        </Box>
      </Box>
      <Grid gap="16px" order={{ base: 2, lg: 1 }} templateColumns="minmax(0, 1fr)">
        {!canEdit && <Note icon="eye">You can look around. Only people who can edit the trip tick stops off.</Note>}
        {d ? (
          <>
            <NowCard d={d} line={line} edits={edits} busy={busy} way={way} onHere={() => at(d.block?.stop.id)} onDone={() => d.block && void done(d.block)} />
            <Flex gap="8px" flexWrap="wrap">
              {edits && heading && !heading.travels && (
                <Btn variant="secondary" icon="clock" flex="1 1 150px" onClick={() => setLate(true)}>
                  Running late
                </Btn>
              )}
              {whole && (
                <Btn as="a" href={whole} target="_blank" rel="noreferrer" variant="secondary" icon="route" flex="1 1 150px">
                  Day in Google Maps
                </Btn>
              )}
            </Flex>
            {sun && now !== null && now < line.sunset && (
              <Flex gap="14px" align="center" p="14px 16px" borderRadius="xl" bg="sunSoft">
                <TIcon name="sunset" size={26} color="sunInk" />
                <Box>
                  <Text fontWeight={700} className="num">
                    Sunset at {clock(line.sunset)}, {shortName(sun.stop.placeName)}
                  </Text>
                  <Sub color="tx">{sunWords(sun, line.sunset, d)}</Sub>
                </Box>
              </Flex>
            )}
          </>
        ) : (
          <Note icon="cal">This is {longDay(day.date)}. On the day, this page follows the clock.</Note>
        )}
        {booked.length > 0 && (
          <List title="Booked">
            {booked.map((b) => (
              <Flex key={b.id} gap="12px" align="center" py="10px" minH="60px">
                <Disc icon={BOOKING_KINDS[b.type].icon} />
                <Box minW={0} flex={1}>
                  <Text fontSize="14.5px" fontWeight={700}>
                    {b.title}
                  </Text>
                  <Sub className="num">
                    {[clockOf(b.startTime), b.provider].filter(Boolean).join(", ")}
                    {b.confirmationNumber && (
                      <span data-private>
                        {(b.startTime || b.provider) && ", "}number {b.confirmationNumber}
                      </span>
                    )}
                  </Sub>
                </Box>
              </Flex>
            ))}
          </List>
        )}
        {d && d.missed.length > 0 && (
          <List title="Been to these?" sub="They’re not ticked off yet">
            {d.missed.map((b) => (
              <Row
                key={b.stop.id}
                block={b}
                trailing={
                  edits && (
                    <Button variant="ghost" color="ac" flexShrink={0} isDisabled={busy} onClick={() => void done(b)}>
                      {b.stop.stopType === "meal" ? "Tick it off" : "Stamp it"}
                    </Button>
                  )
                }
              />
            ))}
          </List>
        )}
        {(after.length > 0 || (line.back && !over)) && (
          <List title={d ? "After this" : "The whole day"}>
            {after.map((b) => (
              <Row key={b.stop.id} block={b} />
            ))}
            {line.back && (
              <Flex align="center" gap="12px" minH="56px">
                <Time at={line.back.arrive} />
                <Text flex={1} fontSize="14.5px" fontWeight={700}>
                  {stopTitle(line.back.stop)}
                </Text>
                <TIcon name="bed" size={20} color="tx2" />
              </Flex>
            )}
          </List>
        )}
        <Settled day={day} line={line} />
        <Btn as={Link} to={`/trips/${trip.id}?day=${day.dayNumber}`} variant="secondary" icon="route">
          See the whole day
        </Btn>
      </Grid>
      {late && heading && now !== null && <LateSheet dayNumber={day.dayNumber} fromStopId={heading.stop.id} leave={leaveFor(heading)} now={now} onClose={() => setLate(false)} />}
    </Grid>
  );
}

function sunWords(sun: StopBlock, sunset: number, d: DayNow): string {
  if (d.phase === "here" && d.block === sun) return "You’re in the right place. Phones down for the last two minutes.";
  if (sun.stop.status === "done") return "You’ve been. Look west from wherever you are.";
  const spare = sunset - sun.arrive;
  return spare > 0 ? `The plan has you there ${spell(spare)} before` : "The plan gets you there too late. Press Running late to fix it.";
}

/** What's next, how long there is, and the one thing to press. */
function NowCard({ d, line, edits, busy, way, onHere, onDone }: { d: DayNow; line: DayTimeline; edits: boolean; busy: boolean; way: (s: { coordinates?: { lat: number; lng: number } }) => string | undefined; onHere: () => void; onDone: () => void }) {
  const { trip, places, openStop, openSheet } = usePlan();
  const b = d.block;
  const card = { p: "18px", borderRadius: "3xl", boxShadow: "ds2" } as const;
  if (!b) {
    const seen = line.blocks.filter((x) => x.stop.status === "done").length;
    const home = line.back && way(line.back.stop);
    return (
      <Card as="section" aria-label="Now" {...card}>
        <Flex gap="14px" align="center">
          <Disc icon="moon" size={56} />
          <Box>
            <Title as="h2" size={23}>
              That’s the day
            </Title>
            <Sub fontSize="14px">{seen === 0 ? "Nothing left on the plan" : `${seen} ${seen === 1 ? "stop" : "stops"} ticked off. Sleep well.`}</Sub>
          </Box>
        </Flex>
        {home && (
          <Btn as="a" href={home} target="_blank" rel="noreferrer" icon="nav" size="lg" w="full" mt="14px">
            Take me back
          </Btn>
        )}
      </Card>
    );
  }
  const here = d.phase === "here";
  const isLate = d.phase === "late";
  const s = b.stop;
  const hop = b.hop;
  const facts = here || !hop ? stopLine(b, places.get(s.placeId), trip.currency || "INR") : [`${spell(hop.minutes)}${hop.walks ? " on foot" : ""}`, hop.km !== undefined && kmWords(hop.km)].filter(Boolean).join(", ");
  const go = way(s);
  const slot = isMealSlot(s);
  return (
    <Card as="section" aria-label="Now" aria-live="polite" {...card}>
      <Flex gap="16px" align="center">
        <Ring minutes={d.minutes} share={d.share} color={here ? "var(--p)" : isLate ? "var(--chakra-colors-warnFill)" : "var(--sun)"} late={isLate} />
        <Box flex={1} minW={0}>
          <Text fontSize="13.5px" fontWeight={700} color={here ? "ac" : isLate ? "warn" : "sunInk"} className="num">
            {d.lead}
          </Text>
          <Title as="h2" size={24} overflowWrap="anywhere">
            <Button variant="unstyled" h="auto" minH={0} fontSize="inherit" fontFamily="inherit" fontWeight="inherit" lineHeight="inherit" textAlign="left" whiteSpace="normal" _hover={{ color: "ac" }} onClick={() => openStop(s)}>
              {stopTitle(s)}
            </Button>
          </Title>
          <Sub fontSize="14px" className="num">
            {facts}
          </Sub>
          {!here && b.issue && (
            <Sub color="warn" fontWeight={600}>
              {b.issue.text}
            </Sub>
          )}
        </Box>
      </Flex>
      {!b.travels && (
        <Flex gap="8px" mt="16px" flexWrap="wrap">
          {here ? (
            edits && (
              <Btn size="lg" w="full" icon={s.stopType === "meal" ? "check" : "passport"} isLoading={busy} onClick={onDone}>
                {s.stopType === "meal" ? "Done, what’s next?" : "Stamp it and move on"}
              </Btn>
            )
          ) : (
            <>
              {slot && edits ? (
                <Btn size="lg" flex="1 1 180px" icon="eat" onClick={() => openSheet({ t: "swap", stopId: s.id })}>
                  Pick where to eat
                </Btn>
              ) : (
                go && (
                  <Btn as="a" href={go} target="_blank" rel="noreferrer" size="lg" flex="1 1 180px" icon="nav">
                    Take me there
                  </Btn>
                )
              )}
              {edits && (
                <Button size="lg" variant="secondary" flex="1 1 120px" onClick={onHere}>
                  We’re here
                </Button>
              )}
            </>
          )}
        </Flex>
      )}
    </Card>
  );
}

/** Minutes left, as a ring that runs down. */
function Ring({ minutes, share, color, late }: { minutes: number; share: number; color: string; late: boolean }) {
  const long = minutes >= 100;
  const round = 2 * Math.PI * 41;
  return (
    <Box role="img" aria-label={`${spell(minutes)}${late ? " late" : ""}`} position="relative" w="92px" h="92px" flexShrink={0}>
      <Box as="svg" viewBox="0 0 92 92" w="full" h="full" transform="rotate(-90deg)" fill="none" strokeWidth="9" strokeLinecap="round">
        <circle cx="46" cy="46" r="41" stroke="var(--soft)" />
        {share > 0.005 && <circle cx="46" cy="46" r="41" stroke={color} strokeDasharray={`${round * share} ${round}`} style={{ transition: "stroke-dasharray .6s" }} />}
      </Box>
      <Flex position="absolute" inset={0} direction="column" align="center" justify="center" lineHeight={1.05} className="num">
        <Text fontFamily="heading" fontWeight={800} fontSize={long ? "22px" : "27px"}>
          {long ? `${Math.floor(minutes / 60)} h` : minutes}
        </Text>
        <Text fontSize="11.5px" color="tx2" fontWeight={600}>
          {long ? (minutes % 60 ? `${minutes % 60} min` : "") : late ? "min late" : "min"}
        </Text>
      </Flex>
    </Box>
  );
}

function List({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <Box as="section" aria-label={title}>
      <Title as="h2" size={19}>
        {title}
      </Title>
      {sub && <Sub>{sub}</Sub>}
      <Card mt="8px" px="14px" py="2px" sx={{ "& > * + *": { borderTop: "1px solid var(--line)" } }}>
        {children}
      </Card>
    </Box>
  );
}

const Time = ({ at }: { at: number }) => (
  <Text w="66px" flexShrink={0} fontSize="13.5px" fontWeight={800} className="num">
    {clock(at)}
  </Text>
);

/** A stop in the list of what's to come. */
function Row({ block: b, trailing }: { block: StopBlock; trailing?: ReactNode }) {
  const { trip, places, photo, openStop } = usePlan();
  const s = b.stop;
  const place = places.get(s.placeId);
  return (
    <Flex align="center" gap="8px">
      <Button variant="unstyled" display="flex" alignItems="center" gap="12px" flex={1} minW={0} h="auto" minH="62px" py="8px" textAlign="left" whiteSpace="normal" fontWeight={500} borderRadius="12px" onClick={() => openStop(s)}>
        <Time at={b.arrive} />
        <Box flex={1} minW={0}>
          <Text fontSize="14.5px" fontWeight={700} lineHeight={1.3}>
            {stopTitle(s)}
          </Text>
          <Sub className="num">{trailing || !b.hop ? stopLine(b, place, trip.currency || "INR") : `${spell(b.hop.minutes)} ${b.hop.walks ? "on foot" : "on the road"}`}</Sub>
        </Box>
        {!trailing && <Photo src={photo(s.placeId, 120)} icon={stopIcon(s, place)} w="44px" h="44px" borderRadius="11px" iconSize={20} />}
      </Button>
      {trailing}
    </Flex>
  );
}

/** What's ticked off or skipped so far. Pressing one opens it, where that can be undone. */
function Settled({ day, line }: { day: ItineraryDay; line: DayTimeline }) {
  const { openStop } = usePlan();
  const gone = line.blocks.filter((b) => b.stop.status);
  if (gone.length === 0 || day.stops.length === 0) return null;
  return (
    <List title="So far today">
      {gone.map((b) => (
        <Button key={b.stop.id} variant="unstyled" display="flex" alignItems="center" gap="12px" w="full" h="auto" minH="52px" py="6px" textAlign="left" whiteSpace="normal" fontWeight={600} onClick={() => openStop(b.stop)}>
          <TIcon name={b.stop.status === "done" ? "check" : "close"} size={18} color={b.stop.status === "done" ? "good" : "tx2"} />
          <Text flex={1} minW={0} fontSize="14.5px" color="tx2" textDecoration={b.stop.status === "skipped" ? "line-through" : undefined}>
            {stopTitle(b.stop)}
          </Text>
          <Sub>{b.stop.status === "done" ? "Been" : "Skipped"}</Sub>
        </Button>
      ))}
    </List>
  );
}
