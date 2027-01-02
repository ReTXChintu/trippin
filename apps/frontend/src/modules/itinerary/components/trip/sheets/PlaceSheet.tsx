import { Box, Flex, Grid, Link, SimpleGrid, Text } from "@chakra-ui/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { TIcon, type IconName } from "@/components/ui/icons";
import { Btn, Card, IconBtn, Note, Sheet, Sub, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { useFitsQuery } from "@/modules/itinerary/hooks/useItinerary";
import type { DayFit } from "@/modules/itinerary/types";
import { getPlaceDetailRich } from "@/modules/places/api/places.api";
import { useAddPlaceToTrip, useRemovePlaceFromTrip } from "@/modules/places/hooks/usePlaces";
import { lookOfPlace, placeLook, type KnownPlace } from "@/modules/places/utils/place-look";
import { useAsk } from "@/store/askStore";
import { shortName, spell, weekday } from "@/utils/words";
import { usePlan } from "../usePlan";
import { FitList, Hero, PlaceTags, Wait, WhyBox } from "./parts";
import { PhotoRow } from "./Photos";
import { PlaceTalk } from "./PlaceTalk";

/** One place: what it is, photos, hours and reviews, who wants to go, and the best day for it.
 * Opened from a stop (`about`) it only tells about the place. */
export function PlaceSheet({ placeId, about, day }: { placeId: string; about?: boolean; day?: number }) {
  const plan = usePlan();
  const { trip, places, openSheet, act, whenOf, legs, itinerary } = plan;
  const say = useSay();
  const showAsk = useAsk((s) => s.show);
  const close = () => openSheet(null);
  const known = places.get(placeId);
  const stop = plan.onPlan.get(placeId)?.stop;
  const { data: rich, isLoading, error } = useQuery({
    queryKey: ["place-detail", trip.id, placeId],
    queryFn: () => getPlaceDetailRich(trip.id, placeId).then((r) => r.place),
    staleTime: 1000 * 60 * 60,
    retry: false,
  });
  const waiting = itinerary?.optionalPlaces.find((p) => p.placeId === placeId);
  const place: KnownPlace | undefined = known || rich ? ({ ...rich, ...known, description: known?.description ?? rich?.description } as KnownPlace) : undefined;
  const name = place?.name ?? stop?.placeName ?? waiting?.placeName ?? "This place";
  const look = place ? lookOfPlace(place) : placeLook({ category: waiting?.category, name });
  const photos = rich?.photoUrls ?? [];
  const hours = rich?.weekdayDescriptions ?? known?.weekdayDescriptions ?? [];
  const summary = rich?.reviewSummary ?? place?.description;
  const today = weekday(day ? (plan.days.find((d) => d.dayNumber === day)?.date ?? trip.startDate) : trip.startDate);

  // Which city it's kept under.
  const pickedIn = legs.find((l) => l.selectedPlaceIds.includes(placeId));
  const leg = pickedIn ?? legs.find((l) => l.discoveryPoolIds.includes(placeId) || l.foodPoolIds.includes(placeId) || l.marketPoolIds.includes(placeId)) ?? legs[0];
  const add = useAddPlaceToTrip(trip.id, leg?.id ?? "");
  const remove = useRemovePlaceFromTrip(trip.id, leg?.id ?? "");
  const keep = () =>
    (pickedIn ? remove : add).mutate(placeId, {
      onSuccess: () => say(pickedIn ? `${shortName(name)} is off your list` : `${shortName(name)} is on your list`),
      onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }),
    });

  const canPlace = plan.canEdit && !about && plan.days.length > 0;
  const fits = useFitsQuery(trip.id, { placeId }, canPlace);
  const [saving, setSaving] = useState<number | null>(null);
  const put = async (f: DayFit) => {
    setSaving(f.dayNumber);
    const ok = await act(
      { action: "movePlaceToDay", placeId, toDayNumber: f.dayNumber, targetIndex: f.index },
      { tell: (a) => `${shortName(name)} is on ${whenOf(a, { placeId }) ?? "the plan"}` },
    );
    if (ok) close();
    else setSaving(null);
  };
  const list = fits.data?.ideas[0]?.fits ?? [];

  return (
    <Sheet
      isOpen
      onClose={close}
      label={name}
      flush
      top={
        <Hero src={plan.photo(placeId, 700) ?? photos[0]} icon={look.icon} title={shortName(name)} sub={[look.label, known?.minutes ? `plan about ${spell(known.minutes)}` : null].filter(Boolean).join(", ")}>
          {about && stop && <IconBtn icon="back" label="Back to the stop" onClick={() => openSheet({ t: "stop", stopId: stop.id })} position="absolute" top="12px" left="12px" bg="sf" color="tx" _hover={{ bg: "sunk" }} />}
          <IconBtn icon="close" label="Close" onClick={close} position="absolute" top="12px" right="12px" bg="sf" color="tx" _hover={{ bg: "sunk" }} />
        </Hero>
      }
    >
      <Grid gap="12px" px="16px" pt="14px">
        <PlaceTags label={look.label} place={place} />
        {summary ? (
          <Text fontSize="14px" lineHeight="1.5">
            {summary}
          </Text>
        ) : (
          isLoading && <Sub>Finding out more…</Sub>
        )}
        {waiting?.reason && (
          <Note tone="warn" icon="warn">
            {waiting.reason}
          </Note>
        )}
        <PhotoRow photos={photos} name={name} />
        <Btn variant="secondary" icon="chat" onClick={() => showAsk({ name: shortName(name), placeId, day })}>
          Ask about this
        </Btn>
        {!about && plan.canEdit && leg && (
          <Btn variant={pickedIn ? "secondary" : "primary"} icon={pickedIn ? "check" : "plus"} isLoading={add.isPending || remove.isPending} onClick={keep}>
            {pickedIn ? "On your list. Take it off" : "Put it on your list"}
          </Btn>
        )}
        {canPlace && (
          <>
            <Title as="h3" size={18} mt="6px">
              Best day for it
            </Title>
            {fits.isLoading ? (
              <Wait label="Trying it on every day" />
            ) : fits.error ? (
              <Wait label="" error={getApiErrorMessage(fits.error)} retry={() => void fits.refetch()} />
            ) : list.length === 0 ? (
              <Sub>No day can take it.</Sub>
            ) : (
              <FitList fits={list.slice(0, 4)} saving={saving} onPick={(f) => void put(f)} />
            )}
          </>
        )}
        {!about && <PlaceTalk trip={trip} people={plan.people} placeId={placeId} name={shortName(name)} />}
        {hours.length > 0 && (
          <Card p="12px 14px" borderRadius="18px">
            <Text fontWeight={700} fontSize="13px" mb="4px">
              When it’s open
            </Text>
            {hours.map((line) => {
              const [dayName, ...rest] = line.split(": ");
              const on = dayName === today;
              return (
                <Flex key={line} justify="space-between" gap="12px" fontSize="13px" py="3px" color={on ? "tx" : "tx2"} fontWeight={on ? 700 : 500} className="num">
                  <span>{dayName}</span>
                  <Box as="span" textAlign="right">
                    {rest.join(": ")}
                  </Box>
                </Flex>
              );
            })}
          </Card>
        )}
        <WhyBox title="About this place" place={place} />
        {(rich?.reviews?.length ?? 0) > 0 && (
          <Box>
            <Title as="h3" size={18} mb="8px">
              What people say
            </Title>
            <Grid gap="8px">
              {rich!.reviews!.slice(0, 5).map((r, i) => (
                <Card key={i} p="12px 14px" borderRadius="18px">
                  <Flex align="center" gap="8px" fontSize="12.5px" fontWeight={700}>
                    {r.authorName ?? "Someone on Google"}
                    {r.rating !== undefined && (
                      <Flex as="span" align="center" gap="3px" color="tx2">
                        <TIcon name="star" size={14} /> {r.rating}
                      </Flex>
                    )}
                    {r.relativeTime && (
                      <Box as="span" color="tx2" fontWeight={500}>
                        {r.relativeTime}
                      </Box>
                    )}
                  </Flex>
                  <Text fontSize="13.5px" mt="4px" noOfLines={6}>
                    {r.text}
                  </Text>
                </Card>
              ))}
            </Grid>
            <Sub mt="6px">Reviews from Google</Sub>
          </Box>
        )}
        {error && !rich && (
          <Note tone="warn" icon="warn">
            Photos and reviews didn’t load. {getApiErrorMessage(error)}
          </Note>
        )}
        <SimpleGrid columns={rich?.websiteUri ? 3 : 2} spacing="8px">
          <OutLink icon="pin" href={rich?.googleMapsUrl ?? rich?.googleMapsUri ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${placeId}`}>
            Google Maps
          </OutLink>
          <OutLink icon="search" href={rich?.googleSearchUrl ?? `https://www.google.com/search?q=${encodeURIComponent(`${name} ${leg?.baseCity ?? ""}`)}`}>
            Search
          </OutLink>
          {rich?.websiteUri && (
            <OutLink icon="link" href={rich.websiteUri}>
              Website
            </OutLink>
          )}
        </SimpleGrid>
      </Grid>
    </Sheet>
  );
}

function OutLink({ icon, href, children }: { icon: IconName; href: string; children: string }) {
  return (
    <Link href={href} isExternal display="flex" alignItems="center" justifyContent="center" gap="7px" minH="44px" px="8px" borderRadius="13px" bg="sunk" color="tx" fontSize="13px" fontWeight={700} _hover={{ color: "ac" }}>
      <TIcon name={icon} size={18} />
      {children}
    </Link>
  );
}
