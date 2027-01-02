import { Box, Flex, Grid, Text, useMediaQuery } from "@chakra-ui/react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { TIcon, type IconName } from "@/components/ui/icons";
import { Btn, IconBtn, Note, Nothing, Photo, SkyBar, Tag, Title, VerdictTag } from "@/components/ui/kit";
import { DayMap } from "@/modules/itinerary/components/map/DayMap";
import { useIdeasQuery } from "@/modules/itinerary/hooks/useItinerary";
import type { ItineraryDay } from "@/modules/itinerary/types";
import { dayGoogleMapsUrl } from "@/modules/itinerary/utils/plan.utils";
import { dayTotals, takesStops } from "@/modules/itinerary/utils/timeline";
import { placeLook } from "@/modules/places/utils/place-look";
import { useAsk } from "@/store/askStore";
import { clockOf, dayWords, longDay, shortName, todayYmd } from "@/utils/words";
import { Timeline } from "./Timeline";
import { useDayHints } from "./useDayHints";
import { usePlan } from "./usePlan";

/** One day: what it adds up to and every stop in order on the left, its map on the right. */
export function DayView({ day }: { day: ItineraryDay }) {
  const { lineOf, openStop, find } = usePlan();
  /** Set while a drag is being saved: the day in its new order. */
  const [order, setOrder] = useState<string[] | null>(null);
  const line = useMemo(() => lineOf(day, order ?? undefined), [lineOf, day, order]);
  const [beside] = useMediaQuery("(min-width: 992px)", { ssr: false });
  const open = (id: string) => {
    const at = find(id);
    if (at) openStop(at.stop);
  };
  return (
    <Grid templateColumns={{ base: "minmax(0,1fr)", lg: "minmax(440px,5fr) minmax(0,7fr)" }} gap={{ base: "14px", lg: "22px" }} alignItems="start">
      <Box minW={0} order={{ base: 2, lg: 1 }} pb="28px">
        <DayHead day={day} line={line} />
        {line.blocks.length === 0 ? <EmptyDay day={day} /> : <Timeline day={day} line={line} order={order} onOrder={setOrder} />}
      </Box>
      <Box order={{ base: 1, lg: 2 }} position={{ base: "static", lg: "sticky" }} top={{ lg: "148px" }} minW={0}>
        <Box
          position="relative"
          h={{ base: "260px", md: "340px", lg: "calc(100dvh - 168px)" }}
          minH={{ lg: "460px" }}
          borderRadius="26px"
          overflow="hidden"
          bg="map.water"
          // The map's credit stays readable above the cards at its foot.
          sx={{ "&:has([data-near]) .leaflet-bottom": { bottom: "92px" } }}
        >
          <DayMap day={day} line={line} bottom={beside ? 150 : 40} onStop={open} zoomButtons={beside} />
          {beside && <CloseBy day={day} over />}
        </Box>
      </Box>
      {!beside && line.blocks.length > 0 && (
        <Box order={3} minW={0}>
          <CloseBy day={day} />
        </Box>
      )}
    </Grid>
  );
}

const Fact = ({ icon, children }: { icon: IconName; children: React.ReactNode }) => (
  <Flex gap="8px" fontSize="13px" lineHeight="1.45" color="tx2">
    <TIcon name={icon} size={17} mt="1px" />
    <Box>{children}</Box>
  </Flex>
);

/** The day's title, what it adds up to, the sky bar, and what you can do with it. */
export function DayHead({ day, line, slim }: { day: ItineraryDay; line: ReturnType<ReturnType<typeof usePlan>["lineOf"]>; slim?: boolean }) {
  const { trip, titleOf, reviewOf, weather, canEdit, openSheet, busy, act, bedOf, legOf } = usePlan();
  const showAsk = useAsk((s) => s.show);
  const review = reviewOf(day.dayNumber);
  const w = weather.get(day.date);
  const today = day.date === todayYmd();
  const empty = line.blocks.length === 0;
  const issues = (review?.issues ?? []).filter((i) => !i.stopId && i.level !== "note");
  const hints = useDayHints(day);
  const edits = canEdit && takesStops(day);
  const route = dayGoogleMapsUrl(day, bedOf(day)?.coordinates ?? legOf(day)?.hotelCoordinates, trip.transportationMode);
  return (
    <Grid gap="10px" mb="4px">
      <Flex justify="space-between" align="flex-start" gap="12px">
        <Box minW={0}>
          <Title as={slim ? "h2" : "h1"} size={28} fontSize={slim ? "21px" : { base: "24px", sm: "28px" }}>
            {titleOf(day)}
          </Title>
          <Text fontSize="13.5px" color="tx2" mt="4px" className="num">
            {today ? "Today, " : ""}
            {longDay(day.date)}. {dayTotals(line)}
          </Text>
        </Box>
        {review && !empty && <VerdictTag verdict={review.verdict} mt="6px" />}
      </Flex>
      {!empty && <SkyBar blocks={line.blocks.map((b) => ({ from: b.arrive, to: b.leave, travel: b.travels }))} sunset={line.sunset} day={day.dayNumber} height={slim ? 26 : 32} times />}
      {(w || day.dressCode || day.startTime) && (
        <Grid gap="5px">
          {w && (
            <Fact icon={w.rainChance !== undefined && w.rainChance >= 40 ? "umbrella" : "sun"}>
              {Math.round(w.tempMaxC)}° by day, {Math.round(w.tempMinC)}° at night. {w.summary}
              {w.kind === "forecast" ? (w.rainChance !== undefined && w.rainChance >= 20 ? `, ${w.rainChance}% chance of rain` : "") : ", as it usually is"}
              {w.sunrise ? `. Sun up at ${clockOf(w.sunrise)}` : ""}
            </Fact>
          )}
          {day.dressCode && <Fact icon="note">{day.dressCode}</Fact>}
          {day.startTime && (
            <Fact icon="clock">
              This day starts at {clockOf(day.startTime)}, not at the usual {clockOf(trip.dailyStartTime)}.{" "}
              {edits && (
                <Btn variant="link" size="xs" h="auto" fontSize="13px" isDisabled={busy} onClick={() => void act({ action: "setDayStart", dayNumber: day.dayNumber, time: null }, { said: "Back to the usual start" })}>
                  Use the usual start
                </Btn>
              )}
            </Fact>
          )}
        </Grid>
      )}
      {issues.map((i) => (
        <Note key={i.text} tone={i.level === "bad" ? "bad" : "warn"} icon="warn">
          {i.text}
        </Note>
      ))}
      {hints.map((h) => (
        <Note key={h.text} tone={h.tone} icon={h.icon} action={h.label && <Btn size="sm" variant="secondary" bg="sf" isDisabled={busy} onClick={h.run}>{h.label}</Btn>}>
          {h.text}
        </Note>
      ))}
      <Flex gap={slim ? "6px" : "8px"} flexWrap="wrap" sx={slim ? { "& > *": { height: "40px", paddingInline: "11px", fontSize: "13px" } } : undefined}>
        {today && !empty && (
          <Btn as={Link} to={`/trips/${trip.id}/today`} icon="nav">
            What’s next
          </Btn>
        )}
        {edits && (
          <>
            <Btn variant="secondary" icon="plus" onClick={() => openSheet({ t: "add", day: day.dayNumber })}>
              Add a stop
            </Btn>
            <Btn variant="secondary" icon="spark" aria-label="Change this day" onClick={() => openSheet({ t: "change", day: day.dayNumber })}>
              {slim ? "Change" : "Change this day"}
            </Btn>
          </>
        )}
        <Btn variant="secondary" icon="chat" onClick={() => showAsk({ name: `Day ${day.dayNumber}, ${dayWords(day.date)}`, day: day.dayNumber })}>
          Ask
        </Btn>
        {route && slim && (
          <Btn as="a" href={route} target="_blank" rel="noreferrer" variant="ghost" colorScheme="gray" aria-label="Open in Google Maps" title="Open in Google Maps">
            <TIcon name="route" size={19} />
          </Btn>
        )}
        {route && !slim && (
          <Btn as="a" href={route} target="_blank" rel="noreferrer" variant="ghost" colorScheme="gray" icon="link">
            Open in Google Maps
          </Btn>
        )}
      </Flex>
    </Grid>
  );
}

export function EmptyDay({ day }: { day: ItineraryDay }) {
  const { canEdit, openSheet, reviewOf, goTo } = usePlan();
  const edits = canEdit && takesStops(day);
  const review = reviewOf(day.dayNumber);
  const ride = review?.arrival ?? review?.home;
  return (
    <Nothing
      icon={day.dayType === "transfer" ? "cab" : "beach"}
      title={day.dayType === "transfer" ? "On the way" : "Nothing planned"}
      action={
        edits ? (
          <Btn icon="plus" onClick={() => openSheet({ t: "add", day: day.dayNumber })}>
            Add a stop
          </Btn>
        ) : ride ? (
          <Btn variant="secondary" icon="ticket" onClick={() => goTo("booked", "rides")}>
            See what’s booked
          </Btn>
        ) : undefined
      }
    >
      {ride ? `${ride.title}, ${clockOf(ride.at)}.` : edits ? "Keep it free, or add a stop." : "A day to do as you like."}
    </Nothing>
  );
}

/** Ideas that fit today without much more driving: over the foot of the map, or under the day. */
function CloseBy({ day, over }: { day: ItineraryDay; over?: boolean }) {
  const { trip, canEdit, act, whenOf, places, photo, openPlace, busy } = usePlan();
  const { data } = useIdeasQuery(trip.id, canEdit);
  const [adding, setAdding] = useState<string | null>(null);
  const near = (data?.ideas ?? [])
    .flatMap((idea) => idea.fits.filter((f) => f.dayNumber === day.dayNumber && f.verdict !== "no" && f.addMinutes <= 30).map((fit) => ({ idea, fit })))
    .sort((a, b) => a.fit.addMinutes - b.fit.addMinutes)
    .slice(0, 3);
  if (!canEdit || near.length === 0) return null;
  const add = async ({ idea, fit }: (typeof near)[number]) => {
    setAdding(idea.placeId);
    await act({ action: "movePlaceToDay", placeId: idea.placeId, toDayNumber: day.dayNumber, targetIndex: fit.index }, { tell: (a) => `${shortName(idea.name)} is on ${whenOf(a, { placeId: idea.placeId }) ?? "the plan"}` });
    setAdding(null);
  };
  return (
    <Box {...(over ? { "data-near": "", position: "absolute", left: "12px", right: "12px", bottom: "12px", zIndex: 2, pointerEvents: "none" } : { pb: "20px" })}>
      {over ? (
        <Tag bg="sf" color="tx" boxShadow="ds1" mb="8px" fontSize="12.5px" px="12px" minH="30px">
          Close to today, not in the plan
        </Tag>
      ) : (
        <Title as="h2" size={18} mb="10px">
          Close to today, not in the plan
        </Title>
      )}
      <Grid gap="10px" overflowX="auto" pointerEvents="auto" templateColumns={over ? { base: `repeat(${near.length}, minmax(0, 340px))` } : { base: "minmax(0,1fr)", md: "repeat(2, minmax(0,1fr))" }}>
        {near.map((x) => {
          const look = placeLook({ kind: places.get(x.idea.placeId)?.kind, category: x.idea.category, name: x.idea.name });
          return (
            <Flex key={x.idea.placeId} align="center" gap="10px" p="8px" borderRadius="18px" bg="sf" {...(over ? { boxShadow: "ds1" } : { borderWidth: "1px", borderColor: "ln" })} minW={0}>
              <Btn variant="unstyled" display="flex" alignItems="center" justifyContent="flex-start" gap="10px" flex={1} minW={0} h="auto" textAlign="left" whiteSpace="normal" fontWeight={500} onClick={() => openPlace(x.idea.placeId)}>
                <Photo src={photo(x.idea.placeId, 160)} icon={look.icon} w="52px" h="52px" borderRadius="13px" />
                <Box minW={0}>
                  <Text fontSize="13.5px" fontWeight={700} noOfLines={1}>
                    {shortName(x.idea.name)}
                  </Text>
                  <Text fontSize="12.5px" color="tx2" lineHeight="1.35" noOfLines={2} className="num">
                    {[clockOf(x.fit.arrivalTime), x.fit.addMinutes > 0 ? `+${x.fit.addMinutes} min drive` : "no extra drive"].filter(Boolean).join(", ")}
                  </Text>
                </Box>
              </Btn>
              <IconBtn icon="plus" label={`Add ${shortName(x.idea.name)}`} filled isLoading={adding === x.idea.placeId} isDisabled={busy} onClick={() => void add(x)} />
            </Flex>
          );
        })}
      </Grid>
    </Box>
  );
}
