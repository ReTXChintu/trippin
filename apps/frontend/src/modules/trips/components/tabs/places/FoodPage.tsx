import { Box, Button, Flex, Grid, Menu, MenuButton, MenuGroup, MenuItem, MenuList, Text } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import { useNarrow } from "@/components/layout/narrow";
import { TIcon } from "@/components/ui/icons";
import { useDesk } from "@/modules/trips/components/desk/useDesk";
import { Bones, Btn, Card, DayDisc, Note, Nothing, Photo, Sub, Tag, Title } from "@/components/ui/kit";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import type { ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import { isMeal, isMealSlot, mealLabel } from "@/modules/itinerary/utils/timeline";
import { useTripEatShopQuery } from "@/modules/places/hooks/usePlaces";
import type { Place } from "@/modules/places/types/place.types";
import { formatDistance, isOpenNow, opensLaterToday, splitDish } from "@/modules/trips/components/tabs/placeMeta";
import { getEffectiveStays } from "@/modules/trips/utils/stay.utils";
import { haversineKm } from "@/utils/geo";
import { clockOf, longDay, shortName, weekday } from "@/utils/words";
import { TownChips } from "./GuidePage";

type Slot = { day: ItineraryDay; stop: ItineraryStop };

/** Eating well: the dishes to try, every meal of the plan, and places to have them at. */
export function FoodPage({ city }: { city: string | null }) {
  const narrow = useNarrow();
  const desk = useDesk();
  const plan = usePlan();
  const { trip, legs, days, legOf, canEdit, goTo, openSheet, openPlace, photo, act } = plan;
  const { data, isLoading, error, refetch } = useTripEatShopQuery(trip.id);
  const [saving, setSaving] = useState<string | null>(null);
  const leg = legs.find((l) => l.id === city) ?? legs[0];
  if (!leg) return null;
  const name = leg.name || leg.baseCity;
  const bed = getEffectiveStays(leg).find((s) => s.coordinates)?.coordinates ?? leg.hotelCoordinates;

  const meals: Slot[] = days.filter((d) => legOf(d)?.id === leg.id).flatMap((day) => day.stops.filter(isMeal).map((stop) => ({ day, stop })));
  const mealDays = [...new Set(meals.map((m) => m.day))];
  const eatenAt = new Map(meals.filter((m) => m.stop.placeId).map((m) => [m.stop.placeId, m]));
  const foods = (data?.foodPlaces ?? []).filter((p) => p.googlePlaceId && leg.foodPoolIds.includes(p.googlePlaceId));
  const markets = (data?.marketPlaces ?? []).filter((p) => p.googlePlaceId && leg.marketPoolIds.includes(p.googlePlaceId));
  const dishes = leg.destinationBrief?.localFood ?? [];
  const slots = meals.filter((m) => m.stop.mealType !== "breakfast");

  const use = async (p: Place, slot: Slot) => {
    setSaving(p.googlePlaceId!);
    await act({ action: "updateMealSlot", dayNumber: slot.day.dayNumber, stopId: slot.stop.id, placeId: p.googlePlaceId }, { said: `${shortName(p.name)} for ${mealLabel(slot.stop).toLowerCase()} on ${weekday(slot.day.date)}` });
    setSaving(null);
  };
  const line = (p: Place) =>
    [p.category && !/restaurant|food/i.test(p.category) ? p.category : null, p.rating !== undefined && `${p.rating.toFixed(1)} on Google`, p.priceLevel, bed && p.coordinates && `${formatDistance(haversineKm(bed, p.coordinates))} from your stay`].filter(Boolean).join(", ");

  const row = (p: Place, action: ReactNode) => {
    const open = isOpenNow(p);
    const later = open === false ? opensLaterToday(p) : undefined;
    return (
      <Card key={p.googlePlaceId} p="8px" borderRadius="18px" display="flex" alignItems="center" gap="12px">
        <Photo src={photo(p.googlePlaceId, 160) ?? p.imageUrl} icon={action === null ? "market" : "eat"} w="62px" h="62px" borderRadius="14px" />
        <Box flex={1} minW={0}>
          <Text as="button" type="button" display="block" textAlign="left" fontWeight={700} lineHeight={1.25} noOfLines={2} _hover={{ textDecoration: "underline" }} onClick={() => openPlace(p.googlePlaceId!)}>
            {shortName(p.name)}
          </Text>
          <Sub fontSize="12.5px" className="num">
            {line(p)}
          </Sub>
          {(open || later) && (
            <Text fontSize="12px" fontWeight={700} color={open ? "good" : "tx2"} className="num">
              {open ? "Open now" : `Opens ${clockOf(later!.replace("Opens ", ""))}`}
            </Text>
          )}
        </Box>
        {action}
      </Card>
    );
  };

  return (
    <Grid gap="26px" templateColumns={narrow ? "minmax(0, 1fr)" : { base: "minmax(0,1fr)", lg: "minmax(0,1.7fr) minmax(320px,1fr)" }} alignItems="start">
      <Grid gap="24px" minW={0}>
        <TownChips legs={legs} value={leg.id} onChange={(id) => goTo("places", "food", id)} />
        <Box as="section">
          <Title as="h2" size={20}>
            What to eat in {name}
          </Title>
          {dishes.length > 0 ? (
            <Grid mt="10px" gap="10px" templateColumns="repeat(auto-fill, minmax(min(100%, 210px), 1fr))">
              {dishes.map((text) => {
                const dish = splitDish(text);
                return (
                  <Card key={text} p="12px 14px" borderRadius="18px">
                    <Text fontWeight={700} fontSize="14.5px" lineHeight={1.3}>
                      {dish.name}
                    </Text>
                    {dish.description && <Sub fontSize="12.5px">{dish.description}</Sub>}
                  </Card>
                );
              })}
            </Grid>
          ) : (
            <Note mt="10px" icon="eat" action={<Btn size="sm" variant="secondary" onClick={() => goTo("places", "guide", leg.id)}>Open the guide</Btn>}>
              The local guide tells you which dishes to look for in {name}.
            </Note>
          )}
        </Box>

        <Box as="section">
          <Title as="h2" size={20}>
            Places to eat
          </Title>
          {isLoading ? (
            <Bones rows={3} mt="10px" />
          ) : error ? (
            <Note mt="10px" tone="warn" icon="warn" action={<Btn size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Btn>}>
              The list didn’t load.
            </Note>
          ) : foods.length === 0 ? (
            <Card mt="10px">
              <Nothing icon="eat" title="No tables found yet" action={<Btn variant="secondary" onClick={() => goTo("places", undefined, leg.id)}>Go to places</Btn>}>
                {canEdit ? `Find places in ${name} and restaurants come along. You can also press any meal in the plan to see what’s close by.` : "They show up here once someone looks for places."}
              </Nothing>
            </Card>
          ) : (
            <Grid mt="10px" gap="10px" templateColumns="repeat(auto-fill, minmax(min(100%, 340px), 1fr))">
              {foods.map((p) => {
                const at = eatenAt.get(p.googlePlaceId!);
                return row(
                  p,
                  at ? (
                    <Tag bg={`day.${((at.day.dayNumber - 1) % 8) + 1}`} color="pin.fg">
                      {weekday(at.day.date).slice(0, 3)} {mealLabel(at.stop).toLowerCase()}
                    </Tag>
                  ) : canEdit && slots.length > 0 ? (
                    <Menu isLazy placement="bottom-end">
                      <MenuButton as={Button} size="sm" variant="secondary" flexShrink={0} isLoading={saving === p.googlePlaceId} rightIcon={<TIcon name="down" size={16} />} aria-label={`Eat at ${shortName(p.name)}`}>
                        Eat here
                      </MenuButton>
                      <MenuList maxH="340px" overflowY="auto" zIndex={20}>
                        {mealDays.map((d) => (
                          <MenuGroup key={d.dayNumber} title={longDay(d.date)}>
                            {slots
                              .filter((s) => s.day === d)
                              .map((s) => (
                                <MenuItem key={s.stop.id} onClick={() => void use(p, s)}>
                                  {mealLabel(s.stop)}, {clockOf(s.stop.arrivalTime)}
                                  {s.stop.placeId ? ` (instead of ${shortName(s.stop.placeName)})` : ""}
                                </MenuItem>
                              ))}
                          </MenuGroup>
                        ))}
                      </MenuList>
                    </Menu>
                  ) : undefined,
                );
              })}
            </Grid>
          )}
        </Box>

        {markets.length > 0 && (
          <Box as="section">
            <Title as="h2" size={20}>
              Markets and shops
            </Title>
            <Grid mt="10px" gap="10px" templateColumns="repeat(auto-fill, minmax(min(100%, 340px), 1fr))">
              {markets.map((p) => row(p, null))}
            </Grid>
          </Box>
        )}
      </Grid>

      <Card as="section" p="18px" position={narrow || desk ? "static" : { lg: "sticky" }} top="84px" maxH={narrow || desk ? undefined : { lg: "calc(100dvh - 104px)" }} overflowY="auto">
        <Title as="h2" size={20}>
          Meals in the plan
        </Title>
        <Sub>Press one to pick a table or change it</Sub>
        {mealDays.length === 0 ? (
          <Sub mt="12px" p="14px" bg="sunk" borderRadius="16px">
            {days.length === 0 ? "Meals get their time once there’s a plan." : "No meals on these days."}
          </Sub>
        ) : (
          mealDays.map((d) => (
            <Flex key={d.dayNumber} gap="12px" mt="14px">
              <DayDisc day={d.dayNumber} size={34} mt="6px">
                {weekday(d.date).slice(0, 2)}
              </DayDisc>
              <Box flex={1} minW={0}>
                {meals
                  .filter((m) => m.day === d)
                  .map(({ stop }) => (
                    <Button key={stop.id} type="button" variant="unstyled" display="flex" w="full" h="auto" minH="44px" py="6px" px="8px" gap="10px" alignItems="center" textAlign="left" whiteSpace="normal" borderRadius="12px" _hover={{ bg: "sunk" }} onClick={() => openSheet(canEdit && isMealSlot(stop) ? { t: "swap", stopId: stop.id } : { t: "stop", stopId: stop.id })}>
                      <Box flex={1} minW={0}>
                        <Text fontSize="14px" fontWeight={700} lineHeight={1.3} noOfLines={1}>
                          {isMealSlot(stop) ? mealLabel(stop) : shortName(stop.placeName)}
                        </Text>
                        <Sub fontSize="12.5px" className="num">
                          {isMealSlot(stop) ? `${clockOf(stop.arrivalTime)}, not picked yet` : `${mealLabel(stop)}, ${clockOf(stop.arrivalTime)}`}
                        </Sub>
                      </Box>
                      {isMealSlot(stop) && canEdit ? <Tag tone="sunny">Pick</Tag> : <TIcon name="next" size={18} color="tx2" />}
                    </Button>
                  ))}
              </Box>
            </Flex>
          ))
        )}
      </Card>
    </Grid>
  );
}
