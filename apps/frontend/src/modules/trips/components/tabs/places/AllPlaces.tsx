import { Box, Button, Flex, Grid, Menu, MenuButton, MenuItem, MenuList, Text, useMediaQuery } from "@chakra-ui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { TIcon } from "@/components/ui/icons";
import { Bones, Btn, Card, Chip, IconBtn, LinkRow, Note, Nothing, Photo, SearchBox, Sheet, Sub, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { bestFit } from "@/modules/itinerary/components/trip/best-fit";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { usePutOnDay } from "@/modules/itinerary/components/trip/usePutOnDay";
import { useIdeasQuery } from "@/modules/itinerary/hooks/useItinerary";
import * as placesApi from "@/modules/places/api/places.api";
import { useDiscoverPlaces, useTripEatShopQuery, useTripPlacesQuery } from "@/modules/places/hooks/usePlaces";
import type { PlaceSearchResult } from "@/modules/places/types/place.types";
import { PLACE_GROUPS, lookOfPlace, placeLook, type KnownPlace, type PlaceGroup } from "@/modules/places/utils/place-look";
import { isOpenNow } from "@/modules/trips/components/tabs/placeMeta";
import { areasOf, daysWords, placeLine, sortPlaces, swipeDeck, type PlaceArea } from "@/modules/trips/utils/trip-places";
import { useAuthStore } from "@/store/authStore";
import { clockOf, firstName, listWords, plural, shortName, weekday } from "@/utils/words";
import { ExploreMap } from "./ExploreMap";
import { PlaceCard } from "./PlaceCard";
import { SwipeSheet } from "./SwipeSheet";
import { areaFor, useFindPlaces } from "./useFindPlaces";

type Filter = PlaceGroup | "wanted" | "open" | null;

/** How many cards a town shows before "See all". */
const FEW = 12;

/** Every place by town: what's on which day, what people want, and more to add. */
export function AllPlaces({ pick }: { pick: ReactNode }) {
  const plan = usePlan();
  const { trip, legs, days, places: known, onPlan, itinerary, canEdit, people, loadingPlaces, openPlace, openDay, photo } = plan;
  const me = useAuthStore((s) => s.user?.id ?? "");
  const say = useSay();
  const queryClient = useQueryClient();
  const hasPlan = days.length > 0;

  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>(null);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [mapOn, setMapOn] = useState(false);
  const [swiping, setSwiping] = useState<KnownPlace[] | null>(null);
  const [asking, setAsking] = useState<PlaceSearchResult | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Set<string> | null>(null);
  const [wide] = useMediaQuery("(min-width: 992px)", { ssr: false });

  // The trip's bundle leaves out the tail of long lists; these have all of it.
  const pool = useTripPlacesQuery(trip.id, "pool");
  const eatShop = useTripEatShopQuery(trip.id);
  const places = useMemo(() => {
    const all = new Map(known);
    for (const p of [...(pool.data?.places ?? []), ...(eatShop.data?.marketPlaces ?? []), ...(eatShop.data?.foodPlaces ?? [])]) {
      if (p.googlePlaceId) all.set(p.googlePlaceId, { ...p, ...all.get(p.googlePlaceId), openingPeriods: p.openingPeriods });
    }
    return all;
  }, [known, pool.data, eatShop.data]);

  const { put, busy: putting } = usePutOnDay();
  const discover = useDiscoverPlaces(trip.id);
  const ideas = useIdeasQuery(trip.id, canEdit && hasPlan);
  const areas = useMemo(() => areasOf({ legs, days, places: places.values(), onPlan, itinerary }), [legs, days, places, onPlan, itinerary]);
  const votes = trip.placeVotes ?? {};
  const pickedIn = new Map(legs.flatMap((l) => l.selectedPlaceIds.map((id) => [id, l.id] as const)));
  const picked = new Set(pickedIn.keys());
  const find = useFindPlaces(text, legs, places, canEdit);

  const q = text.trim().toLowerCase();
  const filtering = Boolean(q || filter);
  const matches = (p: KnownPlace, area: PlaceArea) => {
    const look = lookOfPlace(p);
    if (filter === "wanted" ? !votes[p.googlePlaceId!]?.length : filter === "open" ? isOpenNow(p) !== true : filter && look.group !== filter) return false;
    const words = `${p.name} ${p.formattedAddress ?? ""} ${p.category} ${look.label} ${PLACE_GROUPS[look.group].label} ${area.title}`.toLowerCase();
    return q.split(/\s+/).every((w) => words.includes(w));
  };
  const groups = new Set([...places.values()].map((p) => lookOfPlace(p).group));

  // Picked, and not on a day: they have their own list on top.
  const idle = [...pickedIn].flatMap(([id, legId]) => (places.has(id) && !onPlan.has(id) ? [{ place: places.get(id)!, legId }] : []));
  const resting = new Set(idle.map((i) => i.place.googlePlaceId!));
  const reasons = new Map(itinerary?.optionalPlaces.map((w) => [w.placeId, w.reason]));
  const deck = swipeDeck(places.values(), onPlan, votes, me);
  const swipers = people.filter((p) => p.id !== me && Object.values(votes).some((v) => v.includes(p.id))).map((p) => firstName(p.name));

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["trips", trip.id] }),
      queryClient.invalidateQueries({ queryKey: ["trip-places", trip.id] }),
      queryClient.invalidateQueries({ queryKey: ["trip-bundle", trip.id] }),
      queryClient.invalidateQueries({ queryKey: ["itinerary-fits", trip.id] }),
    ]);
  const work = async (id: string, job: () => Promise<unknown>, said: string, undo?: () => Promise<unknown>): Promise<boolean> => {
    setWorking(id);
    try {
      await job();
      void refresh();
      say(said, { undo: undo ? () => void work(id, undo, "Back as it was") : undefined });
      return true;
    } catch (err) {
      say(getApiErrorMessage(err), { tone: "bad" });
      return false;
    } finally {
      setWorking(null);
    }
  };

  /** With a plan it goes on its best day; before that, picking it is what puts it there. */
  const add = (p: KnownPlace, legId: string) => {
    const id = p.googlePlaceId!;
    if (hasPlan) return void put(id, p.name);
    void work(id, () => placesApi.addPlaceToTrip(trip.id, legId, id), `${shortName(p.name)} is picked`, () => placesApi.removePlaceFromTrip(trip.id, legId, id));
  };
  const drop = (p: KnownPlace, legId: string) => {
    const id = p.googlePlaceId!;
    void work(id, () => placesApi.removePlaceFromTrip(trip.id, legId, id), `${shortName(p.name)} is off your list`, () => placesApi.addPlaceToTrip(trip.id, legId, id));
  };
  const addFound = async (f: PlaceSearchResult, area = areaFor(f, areas)) => {
    if (!area) return setAsking(f);
    setAsking(null);
    await work(f.googlePlaceId, () => placesApi.addPlaceFromSearch(trip.id, area.legId, f.googlePlaceId, area.areaId === "base" ? undefined : area.areaId), `${shortName(f.name)} is in your ideas`);
  };
  const lookFor = (legId: string, again: boolean) =>
    discover.mutate(
      { legId, forceRefresh: again },
      {
        onSuccess: () => {
          void refresh();
          say(again ? "Looked again for new places" : "Here’s what’s there");
        },
        onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }),
      },
    );
  const findingIn = (legId: string) => discover.isPending && discover.variables?.legId === legId;

  // ---- choosing several ----
  const inLeg = (ids: string[]) => {
    const by = new Map<string, string[]>();
    for (const id of ids) {
      const leg = pickedIn.get(id) ?? areas.find((a) => a.places.some((p) => p.googlePlaceId === id))?.legId;
      if (leg) by.set(leg, [...(by.get(leg) ?? []), id]);
    }
    return [...by];
  };
  const list = [...(chosen ?? [])];
  const toPick = list.filter((id) => !picked.has(id));
  const toDrop = list.filter((id) => picked.has(id));
  const bulk = async (ids: string[], job: (legId: string, ids: string[]) => Promise<unknown>, said: string) => {
    if (await work("several", () => Promise.all(inLeg(ids).map(([leg, group]) => job(leg, group))), said)) setChosen(null);
  };

  const sections = areas.flatMap((a) => {
    const all = sortPlaces(
      a.places.filter((p) => matches(p, a) && (filtering || chosen || !resting.has(p.googlePlaceId!))),
      onPlan,
      votes,
      picked,
    );
    if (all.length === 0 && (filtering || a.places.length > 0)) return [];
    return [{ area: a, all }];
  });
  const showing = filtering ? sections.flatMap((s) => s.all) : [...places.values()];
  const missing = legs.flatMap((l) => (l.aiSuggestedPlaceNames ?? []).filter((n) => ![...places.values()].some((p) => p.name.toLowerCase() === n.toLowerCase())));
  const crew = people.length > 1;

  const map = (
    <ExploreMap
      places={showing}
      picked={picked}
      busy={putting ?? working}
      onAdd={
        canEdit
          ? (p) => {
              const leg = pickedIn.get(p.googlePlaceId!) ?? areas.find((a) => a.places.includes(p))?.legId;
              if (leg) add(p, leg);
            }
          : undefined
      }
    />
  );

  return (
    <Box>
      <Flex gap="10px" align="center" flexWrap="wrap">
        <SearchBox value={text} onChange={setText} label="Search places" placeholder="Search for a place" busy={find.waiting} flex="1 1 260px" maxW={{ lg: "460px" }} />
        {pick}
        <Box flex={{ lg: 1 }} />
        <Btn variant="secondary" icon={mapOn ? "close" : "route"} aria-pressed={mapOn} onClick={() => setMapOn((v) => !v)}>
          {mapOn ? "Hide the map" : "Map"}
        </Btn>
        {deck.length > 1 && (
          <Btn icon="heart" onClick={() => setSwiping(deck)} title={swipers.length ? `${listWords(swipers.length > 4 ? [...swipers.slice(0, 3), `${swipers.length - 3} more`] : swipers)} ${swipers.length === 1 ? "has" : "have"} picked. Your turn.` : `${deck.length} places to say yes or no to.`}>
            {crew ? "Swipe with the crew" : "Swipe through ideas"}
          </Btn>
        )}
      </Flex>

      <Flex gap="8px" mt="12px" mx={{ base: "-16px", md: 0 }} px={{ base: "16px", md: 0 }} py="2px" overflowX="auto" flexWrap={{ md: "wrap" }} sx={{ scrollbarWidth: "none" }}>
        <Chip on={!filter} onClick={() => setFilter(null)}>
          All
        </Chip>
        {(Object.keys(PLACE_GROUPS) as PlaceGroup[])
          .filter((g) => groups.has(g))
          .map((g) => (
            <Chip key={g} icon={PLACE_GROUPS[g].icon} on={filter === g} onClick={() => setFilter(filter === g ? null : g)}>
              {PLACE_GROUPS[g].label}
            </Chip>
          ))}
        {Object.values(votes).some((v) => v.length > 0) && (
          <Chip icon="heart" on={filter === "wanted"} onClick={() => setFilter(filter === "wanted" ? null : "wanted")}>
            Wanted
          </Chip>
        )}
        {[...places.values()].some((p) => p.openingPeriods?.length) && (
          <Chip icon="clock" on={filter === "open"} onClick={() => setFilter(filter === "open" ? null : "open")}>
            Open now
          </Chip>
        )}
        {canEdit && places.size > 0 && (
          <Btn variant="ghost" icon={chosen ? "close" : "check"} flexShrink={0} onClick={() => setChosen(chosen ? null : new Set())}>
            {chosen ? "Stop choosing" : "Choose several"}
          </Btn>
        )}
      </Flex>

      {mapOn && !wide && (
        <Box mt="14px" h="min(62dvh, 460px)">
          {map}
        </Box>
      )}

      <Grid mt="18px" gap="24px" templateColumns={{ base: "minmax(0,1fr)", lg: mapOn ? "minmax(0,1.1fr) minmax(0,1fr)" : "minmax(0,1fr)" }} alignItems="start">
        <Grid gap="26px" minW={0}>
          {loadingPlaces && places.size === 0 && <Bones rows={3} h={150} />}

          {!filtering && !chosen && idle.length > 0 && (
            <Box as="section">
              <Title as="h2" size={20}>
                {hasPlan ? "Picked, no day yet" : "Picked for the trip"}
              </Title>
              <Sub>{hasPlan ? "They wait here until a day has room" : "The plan is made from these"}</Sub>
              <Grid mt="10px" gap="10px" templateColumns="repeat(auto-fill, minmax(min(100%, 300px), 1fr))">
                {idle.map(({ place: p, legId }) => {
                  const id = p.googlePlaceId!;
                  const idea = ideas.data?.ideas.find((i) => i.placeId === id);
                  const fit = idea && bestFit(idea);
                  const line = fit ? `Fits ${weekday(fit.date).slice(0, 3)}, ${clockOf(fit.arrivalTime)}` : (reasons.get(id) ?? (idea ? "No day has room yet" : placeLine(trip, p)));
                  return (
                    <Card key={id} p="8px" borderRadius="18px" display="flex" alignItems="center" gap="10px">
                      <Photo src={photo(id, 160)} icon={lookOfPlace(p).icon} w="58px" h="58px" borderRadius="13px" />
                      <Box flex={1} minW={0}>
                        <Text as="button" type="button" display="block" textAlign="left" fontWeight={700} lineHeight={1.25} noOfLines={2} _hover={{ textDecoration: "underline" }} onClick={() => openPlace(id)}>
                          {shortName(p.name)}
                        </Text>
                        <Sub fontSize="12.5px" className="num" noOfLines={2}>
                          {line}
                        </Sub>
                      </Box>
                      {canEdit && (
                        <Flex flexShrink={0}>
                          <IconBtn icon="close" iconSize={18} label={`Take ${shortName(p.name)} off the list`} color="tx2" isLoading={working === id} onClick={() => drop(p, legId)} />
                          {hasPlan && <IconBtn icon="plus" label={`Put ${shortName(p.name)} on its best day`} bg="sunk" color="ac" isLoading={putting === id} onClick={() => add(p, legId)} />}
                        </Flex>
                      )}
                    </Card>
                  );
                })}
              </Grid>
            </Box>
          )}

          {sections.map(({ area: a, all }) => {
            const key = `${a.legId}/${a.areaId}`;
            const pill = daysWords(a.days);
            const planned = a.places.filter((p) => onPlan.has(p.googlePlaceId!)).length;
            const more = a.places.filter((p) => !onPlan.has(p.googlePlaceId!) && !resting.has(p.googlePlaceId!)).length;
            const shown = filtering || chosen || opened.has(key) || all.length <= FEW + 2 ? all : all.slice(0, Math.max(FEW, Math.min(planned + 4, FEW * 2)));
            return (
              <Box as="section" key={key} minW={0}>
                <Flex align="center" gap="14px" flexWrap="wrap" mb="10px">
                  <Box>
                    <Title as="h2" size={20}>
                      {a.title}
                    </Title>
                    <Sub>
                      {a.places.length === 0
                        ? a.areaId === "base"
                          ? "No places yet"
                          : "A day out, no places yet"
                        : [planned > 0 && `${planned} on the plan`, more > 0 && `${more} ${planned > 0 ? "more " : ""}to pick from`].filter(Boolean).join(", ")}
                    </Sub>
                  </Box>
                  {pill && (
                    <Button type="button" variant="unstyled" display="inline-flex" alignItems="center" h="44px" px="16px" borderRadius="full" bg={`day.${((a.days[0].dayNumber - 1) % 8) + 1}`} color="pin.fg" fontSize="13px" fontWeight={700} className="num" title="Open this day" onClick={() => openDay(a.days[0].dayNumber)}>
                      {pill}
                    </Button>
                  )}
                  <Box flex={1} />
                  {canEdit && !filtering && !chosen && a.areaId === "base" && a.places.length > 0 && (
                    <Btn variant="ghost" size="sm" icon="spark" isLoading={findingIn(a.legId)} isDisabled={discover.isPending} onClick={() => lookFor(a.legId, true)}>
                      Find more
                    </Btn>
                  )}
                  {chosen && all.length > 0 && (
                    <Btn
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const ids = all.map((p) => p.googlePlaceId!);
                        const every = ids.every((id) => chosen.has(id));
                        const next = new Set(chosen);
                        ids.forEach((id) => (every ? next.delete(id) : next.add(id)));
                        setChosen(next);
                      }}
                    >
                      {all.every((p) => chosen.has(p.googlePlaceId!)) ? "None of these" : `All ${all.length}`}
                    </Btn>
                  )}
                </Flex>
                {a.places.length === 0 ? (
                  <Card p="20px">
                    <Nothing
                      py="0"
                      icon="search"
                      title="Nothing picked out here yet"
                      action={
                        canEdit &&
                        a.areaId === "base" && (
                          <Btn icon="spark" isLoading={findingIn(a.legId)} loadingText="Looking around" isDisabled={discover.isPending} onClick={() => lookFor(a.legId, false)}>
                            Find places
                          </Btn>
                        )
                      }
                    >
                      {canEdit ? `Trippin can find the best of ${a.title}, or search for a place you know.` : "Places show up here once someone adds them."}
                    </Nothing>
                  </Card>
                ) : (
                  <Grid gap={{ base: "14px 12px", md: "18px 14px" }} templateColumns={{ base: "repeat(2, minmax(0, 1fr))", md: "repeat(auto-fill, minmax(200px, 1fr))" }}>
                    {shown.map((p) => {
                      const id = p.googlePlaceId!;
                      const canAdd = canEdit && !onPlan.has(id) && (hasPlan || !picked.has(id));
                      return (
                        <PlaceCard
                          key={id}
                          place={p}
                          picked={picked.has(id)}
                          busy={putting === id || working === id}
                          onAdd={canAdd ? () => add(p, a.legId) : undefined}
                          choosing={Boolean(chosen)}
                          chosen={chosen?.has(id)}
                          onChoose={() => {
                            const next = new Set(chosen);
                            if (!next.delete(id)) next.add(id);
                            setChosen(next);
                          }}
                        />
                      );
                    })}
                  </Grid>
                )}
                {shown.length < all.length && (
                  <Btn variant="secondary" size="sm" mt="14px" onClick={() => setOpened((s) => new Set(s).add(key))} aria-label={`See all ${all.length} in ${a.title}`}>
                    See all {all.length}
                  </Btn>
                )}
              </Box>
            );
          })}

          {q && find.waiting && <Sub>Looking on the map</Sub>}
          {find.found.length > 0 && (
            <Box as="section">
              <Title as="h2" size={20}>
                Found on the map
              </Title>
              <Sub>Not in your trip yet</Sub>
              <Grid mt="10px" gap="10px" templateColumns="repeat(auto-fill, minmax(min(100%, 320px), 1fr))">
                {find.found.map((f) => (
                  <Card key={f.googlePlaceId} p="8px 10px" borderRadius="18px" display="flex" alignItems="center" gap="12px">
                    <Photo icon={placeLook({ category: f.types?.join(" ").replaceAll("_", " "), name: f.name }).icon} w="52px" h="52px" borderRadius="13px" />
                    <Box flex={1} minW={0}>
                      <Text fontWeight={700} lineHeight={1.25} noOfLines={2}>
                        {f.name}
                      </Text>
                      <Sub fontSize="12.5px" noOfLines={2}>
                        {f.address}
                      </Sub>
                    </Box>
                    <Btn size="sm" px="14px" flexShrink={0} isLoading={working === f.googlePlaceId} aria-label={`Add ${f.name}`} onClick={() => void addFound(f)}>
                      Add
                    </Btn>
                  </Card>
                ))}
              </Grid>
            </Box>
          )}
          {find.error && (
            <Note icon="search" action={<Btn size="sm" variant="secondary" onClick={find.again}>Try again</Btn>}>
              {getApiErrorMessage(find.error)}
            </Note>
          )}
          {filtering && sections.length === 0 && !find.waiting && find.found.length === 0 && (
            <Nothing icon="search" title={q ? "Nothing by that name yet" : "Nothing like that here"}>
              {q ? "Try the area or the kind of place, like “fort”." : "Take the filter off to see everything."}
            </Nothing>
          )}

          {canEdit && !filtering && !chosen && missing.length > 0 && (
            <Box as="section">
              <Title as="h2" size={18}>
                Also suggested
              </Title>
              <Sub>These weren’t found on the map by themselves. Press one to look for it.</Sub>
              <Flex mt="10px" gap="8px" flexWrap="wrap">
                {missing.slice(0, 12).map((name) => (
                  <Chip
                    key={name}
                    icon="search"
                    onClick={() => {
                      setText(name);
                      window.scrollTo({ top: 0 });
                    }}
                  >
                    {name}
                  </Chip>
                ))}
              </Flex>
            </Box>
          )}
        </Grid>
        {mapOn && wide && (
          <Box position="sticky" top="84px" h="calc(100dvh - 104px)" minH="420px">
            {map}
          </Box>
        )}
      </Grid>

      {chosen && (
        <Flex position="sticky" bottom={{ base: "84px", lg: "16px" }} zIndex={5} mt="18px" mx="auto" w="fit-content" maxW="100%" align="center" gap="8px" p="8px" pl="18px" borderRadius="22px" bg="sf" boxShadow="ds2" flexWrap="wrap">
          <Text fontWeight={700} fontSize="14px" mr="6px" aria-live="polite">
            {list.length === 0 ? "Press the ones you mean" : plural(list.length, "place")}
          </Text>
          {toPick.length > 0 && (
            <Btn size="sm" icon="plus" isLoading={working === "several"} onClick={() => void bulk(toPick, (leg, ids) => placesApi.bulkAddPlacesToTrip(trip.id, leg, ids), `${plural(toPick.length, "place")} picked`)}>
              Pick {toPick.length}
            </Btn>
          )}
          {toDrop.length > 0 && (
            <Btn size="sm" variant="danger" icon="trash" isLoading={working === "several"} onClick={() => void bulk(toDrop, (leg, ids) => placesApi.bulkRemovePlacesFromTrip(trip.id, leg, ids), `${plural(toDrop.length, "place")} off your list`)}>
              Take {toDrop.length} off
            </Btn>
          )}
          {toDrop.length > 0 && areas.some((a) => a.areaId !== "base") && (
            <Menu placement="top">
              <MenuButton as={Button} size="sm" variant="secondary" rightIcon={<TIcon name="down" size={16} />}>
                Keep under
              </MenuButton>
              <MenuList>
                {areas
                  .filter((a) => toDrop.some((id) => pickedIn.get(id) === a.legId))
                  .map((a) => {
                    const here = toDrop.filter((id) => pickedIn.get(id) === a.legId);
                    return (
                      <MenuItem key={`${a.legId}/${a.areaId}`} onClick={() => void bulk(here, (leg, ids) => placesApi.setPlaceArea(trip.id, leg, ids, a.areaId), `${plural(here.length, "place")} kept under ${a.title}`)}>
                        {a.title}
                      </MenuItem>
                    );
                  })}
              </MenuList>
            </Menu>
          )}
          <IconBtn icon="close" label="Stop choosing" onClick={() => setChosen(null)} />
        </Flex>
      )}

      {swiping && <SwipeSheet deck={swiping} onClose={() => setSwiping(null)} />}
      {asking && (
        <Sheet isOpen onClose={() => setAsking(null)} title="Which stop is it near?" sub={asking.name}>
          {areas.map((a) => (
            <LinkRow key={`${a.legId}/${a.areaId}`} icon="pin" title={a.title} sub={daysWords(a.days)} onClick={() => void addFound(asking, a)} />
          ))}
        </Sheet>
      )}
    </Box>
  );
}
