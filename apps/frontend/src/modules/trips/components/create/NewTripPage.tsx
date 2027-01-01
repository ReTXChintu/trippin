import { Box, Button, Collapse, Flex, FormControl, FormLabel, Grid, Input, Select, SimpleGrid, Switch, Text, Textarea, Wrap } from "@chakra-ui/react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SIDE } from "@/components/layout/Bars";
import type { IconName } from "@/components/ui/icons";
import { TIcon } from "@/components/ui/icons";
import { Btn, Card, Chip, Disc, Seg, Sub, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { INTEREST_CATEGORIES } from "@/constants/interests";
import { getApiErrorMessage } from "@/lib/api";
import { PlaceSearchInput } from "@/modules/places/components/PlaceSearchInput";
import { useCreateTrip } from "@/modules/trips/hooks/useTrips";
import { COMMON_CURRENCIES } from "@/modules/trips/utils/money";
import { addDays } from "@/modules/trips/utils/stay.utils";
import { addTown, changeTown, moveTrip, removeTown, reorderTown, setNights, type TripShape } from "@/modules/trips/utils/trip-edit";
import { createTripSchema } from "@/modules/trips/validators/trip.validator";
import type { TransportationMode, TravelStyle, TripStatus } from "@/types";
import { haversineKm } from "@/utils/geo";
import { parseCommaSeparated } from "@/utils/trip.utils";
import { daysBetween, listWords, longDay, plural, spanWords, todayYmd } from "@/utils/words";
import { Calendar } from "./Calendar";
import { CityInput, type CityValue } from "./CityInput";
import { DescribeTrip } from "./DescribeTrip";
import { RouteMap, type RouteTown } from "./RouteMap";
import { TownCard } from "./TownCard";

const PACES: { value: TravelStyle; label: string; text: string; dots: number }[] = [
  { value: "Relaxed", label: "Easy", text: "3 or 4 stops a day", dots: 3 },
  { value: "Balanced", label: "Balanced", text: "5 or 6 stops a day", dots: 5 },
  { value: "Fast Paced", label: "Packed", text: "7 or more", dots: 8 },
];
const WAYS: [TransportationMode, string, IconName][] = [
  ["Cab", "Cabs", "cab"],
  ["Self Drive", "Own car", "key"],
  ["Bike", "Scooter", "move"],
  ["Public Transport", "Bus and metro", "route"],
  ["Walking", "Mostly walking", "walk"],
];
const SPENDING = [
  ["budget", "Careful"],
  ["moderate", "Comfortable"],
  ["luxury", "Treat ourselves"],
] as const;

/** A new trip: pick it yourself, or say it in a sentence. */
export function NewTripPage() {
  const [params, setParams] = useSearchParams();
  const describe = params.get("mode") === "describe";
  const how = (
    <Flex align="center" justify="space-between" gap="12px" flexWrap="wrap">
      <Title as="h1" size={28}>
        {describe ? "What’s the plan?" : "Where to?"}
      </Title>
      <Seg
        label="How to start"
        value={describe ? "describe" : "pick"}
        onChange={(v) => setParams(v === "describe" ? { mode: "describe" } : {}, { replace: true })}
        options={[
          { value: "pick", label: "Pick towns" },
          { value: "describe", label: "Say it", icon: "spark" },
        ]}
      />
    </Flex>
  );
  return describe ? <Describe how={how} /> : <PickTowns how={how} />;
}

const GETS: [IconName, string, string][] = [
  ["pin", "Your towns, in order", "One or several, with nights in each and room for the way between"],
  ["cal", "Real dates", "From the month or dates you mention. Without any, it starts in two weeks"],
  ["heart", "What you like", "Your pace, how you get around and what you enjoy, from your own words"],
];

function Describe({ how }: { how: ReactNode }) {
  return (
    <Grid gap="18px" templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 1.5fr) minmax(320px, 1fr)" }} alignItems="start">
      <Grid gap="16px" templateColumns="minmax(0, 1fr)">
        {how}
        <Text color="tx2">Where, how long, when, and what you enjoy. You can change all of it after.</Text>
        <DescribeTrip rows={6} />
      </Grid>
      <Card as="section" aria-label="What you get" p="16px">
        <Title as="h2" size={19} mb="14px">
          What Trippin sets up
        </Title>
        <Grid gap="16px">
          {GETS.map(([icon, title, text]) => (
            <Flex key={title} gap="12px">
              <Disc icon={icon} />
              <Box>
                <Text fontSize="14.5px" fontWeight={700}>
                  {title}
                </Text>
                <Sub>{text}</Sub>
              </Box>
            </Flex>
          ))}
        </Grid>
      </Card>
    </Grid>
  );
}

const nameOf = (towns: string[]): string => (towns.length === 0 ? "" : towns.length <= 3 ? `${listWords(towns)} trip` : `${towns[0]} to ${towns[towns.length - 1]}`);

function PickTowns({ how }: { how: ReactNode }) {
  const navigate = useNavigate();
  const say = useSay();
  const create = useCreateTrip();
  const [shape, setShape] = useState<TripShape>(() => {
    const start = addDays(todayYmd(), 14);
    return { startDate: start, endDate: start, legs: [], transfers: [] };
  });
  const [spots, setSpots] = useState<Record<string, { lat: number; lng: number }>>({});
  const [adder, setAdder] = useState<CityValue>({ city: "", country: "" });
  const [tried, setTried] = useState(false);
  const [more, setMore] = useState(false);
  const [f, setF] = useState({
    pace: "Balanced" as TravelStyle,
    way: "Cab" as TransportationMode,
    spending: undefined as (typeof SPENDING)[number][0] | undefined,
    love: [] as string[],
    title: "",
    from: "09:00",
    to: "20:00",
    bestTime: false,
    budget: "",
    currency: "",
    must: [] as string[],
    skip: "",
    notes: "",
    status: "draft" as TripStatus,
    spendlog: false,
    inframe: false,
  });
  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]) => setF((was) => ({ ...was, [key]: value }));

  const { legs } = shape;
  const names = legs.map((l) => l.baseCity);
  const days = daysBetween(shape.startDate, shape.endDate) + 1;
  const towns = useMemo<RouteTown[]>(() => legs.flatMap((l) => (spots[l.id] ? [{ id: l.id, name: l.baseCity, ...spots[l.id] }] : [])), [legs, spots]);

  const add = (v: CityValue) => {
    const next = addTown(shape, { name: v.city.trim(), state: v.state, country: v.country.trim() }, 3);
    setShape(next);
    const id = next.legs[next.legs.length - 1].id;
    if (v.lat !== undefined && v.lng !== undefined) setSpots((s) => ({ ...s, [id]: { lat: v.lat!, lng: v.lng! } }));
    setAdder({ city: "", country: "" });
  };
  const apart = (i: number): string | undefined => {
    const a = spots[legs[i - 1]?.id];
    const b = spots[legs[i].id];
    const km = a && b ? haversineKm(a, b) : 0;
    return km < 1 ? undefined : `about ${km < 100 ? Math.round(km) : Math.round(km / 10) * 10} km apart`;
  };

  const submit = async () => {
    setTried(true);
    if (legs.length === 0) return say("Add a town first", { tone: "bad" });
    const lost = legs.find((l) => l.country.trim().length < 2);
    if (lost) return say(`Which country is ${lost.baseCity} in?`, { tone: "bad" });
    const read = createTripSchema.safeParse({
      title: f.title.trim() || nameOf(names),
      destinationCity: legs.length === 1 ? names[0] : `${names[0]} → ${names[names.length - 1]}`,
      destinationState: legs[0].state,
      destinationCountry: legs[0].country,
      ...shape,
      dailyStartTime: f.from,
      dailyEndTime: f.to,
      useFlexibleSchedule: f.bestTime,
      transportationMode: f.way,
      travelStyle: f.pace,
      budgetLevel: f.spending,
      currency: f.currency || undefined,
      budgetAmount: f.budget,
      interests: f.love,
      mustVisitPlaces: f.must,
      excludedPlaces: parseCommaSeparated(f.skip),
      notes: f.notes.trim() || undefined,
      status: f.status,
    });
    if (!read.success) return say(read.error.issues[0]?.message ?? "Something here isn’t right", { tone: "bad" });
    try {
      const { trip } = await create.mutateAsync({ ...read.data, links: { spendlog: f.spendlog, inframe: f.inframe } });
      navigate(`/trips/${trip.id}?tab=places`);
      say("Your trip is set up", { more: "Now pick the places you’d like to see." });
    } catch (err) {
      say(getApiErrorMessage(err), { tone: "bad" });
    }
  };

  const button = (
    <Btn type="submit" size="lg" icon="next" isLoading={create.isPending} loadingText="Setting it up" flexShrink={0}>
      Pick places
    </Btn>
  );

  return (
    <Grid
      as="form"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void submit();
      }}
      gap="18px"
      templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 1.25fr) minmax(340px, 1fr)" }}
      alignItems="start"
    >
      <Grid gap="18px" templateColumns="minmax(0, 1fr)">
        {how}
        <Grid gap="18px" alignItems="start" templateColumns={{ base: "minmax(0, 1fr)", md: "minmax(0, 1.15fr) minmax(290px, 1fr)", lg: "minmax(0, 1fr)", xl: "minmax(0, 1.15fr) minmax(300px, 1fr)" }}>
          <Box as="section" aria-label="Towns" minW={0}>
            {legs.map((leg, i) => (
              <Box key={leg.id}>
                {i > 0 && (
                  <Flex align="center" gap="8px" pl="16px" minH="32px" color="tx2" fontSize="13px" fontWeight={600} className="num">
                    <TIcon name="route" size={16} />
                    {[longDay(leg.startDate), apart(i)].filter(Boolean).join(", ")}
                  </Flex>
                )}
                <TownCard
                  legs={legs}
                  at={i}
                  tried={tried}
                  onNights={(n) => setShape(setNights(shape, i, n).trip)}
                  onChange={(fields) => setShape(changeTown(shape, i, fields))}
                  onMove={(to) => setShape(reorderTown(shape, i, to))}
                  onRemove={() => setShape(legs.length > 1 ? removeTown(shape, i) : { ...shape, endDate: shape.startDate, legs: [], transfers: [] })}
                />
              </Box>
            ))}
            <Box mt={legs.length ? "12px" : 0}>
              <CityInput value={adder} onChange={setAdder} onPick={add} clearOnPick onEnterText={(city) => add({ city, country: "" })} big isInvalid={tried && legs.length === 0} ariaLabel="Add a town" placeholder={legs.length === 0 ? "Search a town or city" : "Add another town"} />
            </Box>
            <Sub mt="10px" px="4px">
              {legs.length === 0 ? "Going to more than one place? Add them in the order you’ll go. Trippin leaves room for the way between." : "The day you move belongs to the next town."}
            </Sub>
          </Box>
          <Card as="section" aria-label="When" p="14px 16px 16px">
            <FormControl display="flex" alignItems="center" gap="12px" mb="10px">
              <FormLabel m={0} flex={1} fontFamily="heading" fontSize="19px" fontWeight={800}>
                When?
              </FormLabel>
              <Input type="date" w="160px" aria-label="First day" min={todayYmd()} value={shape.startDate} onChange={(e) => e.target.value && setShape(moveTrip(shape, e.target.value))} />
            </FormControl>
            <Calendar start={shape.startDate} end={shape.endDate} onPick={(d) => setShape(moveTrip(shape, d))} />
            <Sub mt="10px">{legs.length === 0 ? "Press the first day. The rest follows from the nights in each town." : `${spanWords(shape.startDate, shape.endDate)}, ${plural(days, "day")}. Change the nights to make it longer.`}</Sub>
          </Card>
        </Grid>

        <Ask title="What’s your pace?">
          <Grid role="group" aria-label="Pace" templateColumns="repeat(3, minmax(0, 1fr))" gap="10px">
            {PACES.map((p) => (
              <PaceTile key={p.value} {...p} on={f.pace === p.value} onPick={() => set("pace", p.value)} />
            ))}
          </Grid>
        </Ask>
        <Grid gap="18px" templateColumns={{ base: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" }}>
          <Ask title="How will you get around?">
            <Wrap spacing="8px" role="group" aria-label="Getting around">
              {WAYS.map(([v, label, icon]) => (
                <Chip key={v} icon={icon} on={f.way === v} onClick={() => set("way", v)}>
                  {label}
                </Chip>
              ))}
            </Wrap>
          </Ask>
          <Ask title="How will you spend?">
            <Wrap spacing="8px" role="group" aria-label="Spending">
              {SPENDING.map(([v, label]) => (
                <Chip key={v} on={f.spending === v} onClick={() => set("spending", f.spending === v ? undefined : v)}>
                  {label}
                </Chip>
              ))}
            </Wrap>
          </Ask>
        </Grid>
        <Ask title="What do you love?">
          <Wrap spacing="8px" role="group" aria-label="What you love">
            {INTEREST_CATEGORIES.map((x) => {
              const on = f.love.includes(x);
              return (
                <Chip key={x} on={on} onClick={() => set("love", on ? f.love.filter((i) => i !== x) : [...f.love, x])}>
                  {x}
                </Chip>
              );
            })}
          </Wrap>
        </Ask>

        <Card as="section" aria-label="Anything else" p="6px 8px">
          <Button type="button" variant="unstyled" display="flex" alignItems="center" gap="12px" w="full" h="auto" minH="56px" px="10px" textAlign="left" whiteSpace="normal" borderRadius="14px" aria-expanded={more} onClick={() => setMore(!more)}>
            <Box flex={1}>
              <Text fontSize="15px" fontWeight={700}>
                Anything else?
              </Text>
              <Sub>A name, your hours, a budget, must do and skip, and sharing costs and photos</Sub>
            </Box>
            <TIcon name={more ? "up" : "down"} size={20} color="tx2" />
          </Button>
          <Collapse in={more} animateOpacity unmountOnExit>
            <SimpleGrid columns={{ base: 1, md: 2 }} spacing="16px" p="10px 10px 14px">
              <FormControl>
                <FormLabel>Name</FormLabel>
                <Input value={f.title} maxLength={120} onChange={(e) => set("title", e.target.value)} placeholder={nameOf(names) || "Goa with the gang"} />
              </FormControl>
              <SimpleGrid columns={2} spacing="10px">
                <FormControl>
                  <FormLabel>Days start at</FormLabel>
                  <Input type="time" value={f.from} onChange={(e) => e.target.value && set("from", e.target.value)} />
                </FormControl>
                <FormControl>
                  <FormLabel>Home by</FormLabel>
                  <Input type="time" value={f.to} onChange={(e) => e.target.value && set("to", e.target.value)} />
                </FormControl>
              </SimpleGrid>
              <Grid templateColumns="minmax(0, 1fr) 130px" gap="10px">
                <FormControl>
                  <FormLabel>Budget for the trip</FormLabel>
                  <Input inputMode="decimal" placeholder="Optional" value={f.budget} onChange={(e) => set("budget", e.target.value.replace(/[^\d]/g, ""))} />
                </FormControl>
                <FormControl>
                  <FormLabel>In</FormLabel>
                  <Select value={f.currency} onChange={(e) => set("currency", e.target.value)}>
                    <option value="">Local money</option>
                    {COMMON_CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <FormControl>
                <FormLabel>Where it’s at</FormLabel>
                <Select value={f.status} onChange={(e) => set("status", e.target.value as TripStatus)}>
                  <option value="draft">Still planning</option>
                  <option value="active">Going</option>
                  <option value="completed">Done</option>
                  <option value="archived">Put away</option>
                </Select>
              </FormControl>
              <Box>
                <PlaceSearchInput label="Must do" placeholder="Search a place" mode="place" city={names[0]} country={legs[0]?.country} onSelect={(p) => !f.must.includes(p.name) && set("must", [...f.must, p.name])} />
                {f.must.length > 0 && (
                  <Wrap spacing="8px" mt="8px">
                    {f.must.map((p) => (
                      <Chip key={p} on icon="close" aria-label={`Take ${p} off`} aria-pressed={undefined} onClick={() => set("must", f.must.filter((x) => x !== p))}>
                        {p}
                      </Chip>
                    ))}
                  </Wrap>
                )}
              </Box>
              <FormControl>
                <FormLabel>Skip</FormLabel>
                <Input value={f.skip} onChange={(e) => set("skip", e.target.value)} placeholder="Clubs, long drives" />
              </FormControl>
              <FormControl gridColumn={{ md: "span 2" }}>
                <FormLabel>Notes</FormLabel>
                <Textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Who’s coming, steps to avoid, anything the plan should know" />
              </FormControl>
              <OnOff id="best-time" title="Each place at its best time" sub="Forts in the evening, markets when they’re lively" on={f.bestTime} onChange={(v) => set("bestTime", v)} />
              <OnOff id="with-spendlog" title="Split costs in SpendLog" sub="Makes a group there for everyone on the trip" on={f.spendlog} onChange={(v) => set("spendlog", v)} />
              <OnOff id="with-inframe" title="Share photos in InFrame" sub="One album for the whole crew" on={f.inframe} onChange={(v) => set("inframe", v)} />
            </SimpleGrid>
          </Collapse>
        </Card>
      </Grid>

      {/* The map with the trip so far on it. On phones only the button stays, above the bar. */}
      <Box position={{ base: "static", lg: "sticky" }} top="84px" h={{ base: "340px", lg: "calc(100dvh - 104px)" }} minH={{ lg: "460px" }}>
        <Box position="relative" h="full" borderRadius="3xl" overflow="hidden" borderWidth="1px" borderColor="ln" bg="map.land">
          <RouteMap towns={towns} bottom={190} />
          <Box position="absolute" left="12px" right="12px" bottom="12px" zIndex={500} p="14px 16px" borderRadius="20px" bg="sf" boxShadow="ds2">
            <Title as="h2" size={21} noOfLines={2}>
              {f.title.trim() || nameOf(names) || "Your trip starts here"}
            </Title>
            <Sub mt="2px">{legs.length === 0 ? "Add a town and it shows up on the map." : [spanWords(shape.startDate, shape.endDate), plural(days, "day"), PACES.find((p) => p.value === f.pace)?.label.toLowerCase().concat(" pace")].join(", ")}</Sub>
            <Flex mt="12px" align="center" gap="12px" display={{ base: "none", lg: "flex" }}>
              {button}
              <Sub>The days are only planned when you say so.</Sub>
            </Flex>
          </Box>
        </Box>
      </Box>
      <Box display={{ base: "grid", lg: "none" }} position="sticky" bottom="calc(66px + env(safe-area-inset-bottom))" zIndex={600} mx={{ base: "-16px", md: "-28px" }} px={SIDE} py="10px" bg="bg" borderTopWidth="1px" borderColor="ln">
        {button}
      </Box>
    </Grid>
  );
}

const Ask = ({ title, children }: { title: string; children: ReactNode }) => (
  <Box as="section" aria-label={title} minW={0}>
    <Title as="h2" size={19} mb="10px">
      {title}
    </Title>
    {children}
  </Box>
);

function PaceTile({ label, text, dots, on, onPick }: { label: string; text: string; dots: number; on: boolean; onPick: () => void }) {
  return (
    <Button type="button" variant="unstyled" aria-pressed={on} onClick={onPick} display="flex" flexDirection="column" alignItems="flex-start" justifyContent="space-between" gap="18px" h="auto" minH="112px" p="14px" textAlign="left" whiteSpace="normal" borderRadius="18px" bg={on ? "fill" : "sunk"} color={on ? "onFill" : "tx"}>
      <Flex gap="4px" flexWrap="wrap" maxW="86px" aria-hidden>
        {Array.from({ length: dots }, (_, i) => (
          <Box key={i} w={{ base: "9px", sm: "12px" }} h={{ base: "9px", sm: "12px" }} borderRadius="full" bg="currentColor" />
        ))}
      </Flex>
      <Box>
        <Text fontFamily="heading" fontSize="17px" fontWeight={800} lineHeight={1.15}>
          {label}
        </Text>
        <Text fontSize="12.5px" fontWeight={600} lineHeight={1.3}>
          {text}
        </Text>
      </Box>
    </Button>
  );
}

function OnOff({ id, title, sub, on, onChange }: { id: string; title: string; sub: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Flex align="center" gap="12px" minH="48px">
      <Box as="label" htmlFor={id} flex={1} minW={0} cursor="pointer">
        <Text fontSize="14.5px" fontWeight={700}>
          {title}
        </Text>
        <Sub>{sub}</Sub>
      </Box>
      <Switch id={id} isChecked={on} onChange={(e) => onChange(e.target.checked)} />
    </Flex>
  );
}
