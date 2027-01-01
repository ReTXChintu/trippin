import { Box, Button, Flex, Grid, Modal, ModalContent, ModalOverlay, Text } from "@chakra-ui/react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { TIcon } from "@/components/ui/icons";
import { Btn, Card, Faces, IconBtn, Photo, Sub, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { bestFit } from "@/modules/itinerary/components/trip/best-fit";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { usePutOnDay } from "@/modules/itinerary/components/trip/usePutOnDay";
import { useIdeasQuery } from "@/modules/itinerary/hooks/useItinerary";
import { lookOfPlace, type KnownPlace } from "@/modules/places/utils/place-look";
import { useVotePlace } from "@/modules/trips/hooks/useTrips";
import { fameOf, isFood, placeLine, whenWords } from "@/modules/trips/utils/trip-places";
import { useAuthStore } from "@/store/authStore";
import { clockOf, firstName, shortName, weekday } from "@/utils/words";

/** "Would you go?": one place at a time. Right or the heart for yes, left or the cross to skip. A
 * yes is a vote everyone on the trip sees. */
export function SwipeSheet({ deck: dealt, onClose }: { deck: KnownPlace[]; onClose: () => void }) {
  const { trip, people } = usePlan();
  const say = useSay();
  // Dealt once, so answers coming back don't shuffle the cards under your finger.
  const [deck] = useState(dealt);
  const [at, setAt] = useState(0);
  const [way, setWay] = useState<1 | -1>(1);
  const [yes, setYes] = useState<Set<string>>(new Set());
  const vote = useVotePlace(trip.id);
  const place = deck[at];

  const answer = useCallback(
    (want: boolean) => {
      if (!place) return;
      const id = place.googlePlaceId!;
      setWay(want ? 1 : -1);
      setAt((n) => n + 1);
      if (!want) return;
      setYes((all) => new Set(all).add(id));
      vote.mutate({ placeId: id, voted: true }, { onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }) });
    },
    [place, vote, say],
  );

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") answer(true);
      if (e.key === "ArrowLeft") answer(false);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [answer]);

  return (
    <Modal isOpen onClose={onClose} motionPreset="none" size="full" scrollBehavior="inside">
      <ModalOverlay bg="rgba(4,24,22,.5)" />
      <ModalContent
        aria-label="Would you go?"
        m="auto"
        w="full"
        maxW={{ base: "none", md: "460px" }}
        minH={0}
        h={{ base: "100dvh", md: "min(780px, calc(100dvh - 40px))" }}
        borderRadius={{ base: 0, md: "30px" }}
        bg="bg"
        overflow="hidden"
        animation="t-rise .3s cubic-bezier(.2,1,.4,1)"
      >
        <Flex align="flex-start" px="16px" pt="14px" pr="8px">
          <Box flex={1}>
            <Title as="h2" size={22}>
              {place ? "Would you go?" : yes.size ? "That’s everyone’s say so far" : "That’s all of them"}
            </Title>
            {place && (
              <Sub aria-live="polite" className="num">
                {at + 1} of {deck.length}
              </Sub>
            )}
          </Box>
          <IconBtn icon="close" label="Close" onClick={onClose} mt="-4px" />
        </Flex>
        {place ? (
          <>
            <Box position="relative" flex="1 1 auto" minH={0} m="14px 16px 0">
              <Box position="absolute" inset="10px 14px -8px" bg="sunk" borderRadius="28px" />
              <AnimatePresence initial={false} custom={way}>
                <SwipeCard key={place.googlePlaceId} place={place} way={way} onAnswer={answer} people={people.filter((p) => trip.placeVotes?.[place.googlePlaceId!]?.includes(p.id))} />
              </AnimatePresence>
            </Box>
            <Flex justify="center" gap="22px" pt="24px" pb="calc(22px + env(safe-area-inset-bottom))">
              <Round icon="close" label="Skip it" onClick={() => answer(false)} />
              <Round icon="heart" label="Yes please" main onClick={() => answer(true)} />
            </Flex>
          </>
        ) : (
          <Results yes={yes} onClose={onClose} />
        )}
      </ModalContent>
    </Modal>
  );
}

function Round({ icon, label, main, onClick }: { icon: "close" | "heart"; label: string; main?: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="unstyled"
      aria-label={label}
      title={label}
      w="66px"
      h="66px"
      display="flex"
      alignItems="center"
      justifyContent="center"
      borderRadius="full"
      bg={main ? "fill" : "sf"}
      color={main ? "onFill" : "tx"}
      borderWidth={main ? 0 : "2px"}
      borderColor="ln2"
      onClick={onClick}
    >
      <TIcon name={icon} size={28} />
    </Button>
  );
}

function SwipeCard({ place, way, people, onAnswer }: { place: KnownPlace; way: 1 | -1; people: { id: string; name: string; avatar?: string }[]; onAnswer: (yes: boolean) => void }) {
  const { trip, photo } = usePlan();
  const calm = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 300], [-13, 13]);
  const yes = useTransform(x, [10, 90], [0, 1]);
  const no = useTransform(x, [-90, -10], [1, 0]);
  const words = place.description && place.description.length <= 90 ? place.description : placeLine(trip, place);
  return (
    <motion.div
      drag="x"
      dragSnapToOrigin
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0 }}
      style={{ x, rotate, position: "absolute", inset: 0, cursor: "grab", touchAction: "pan-y" }}
      whileTap={{ cursor: "grabbing" }}
      onDragEnd={(_, info) => {
        if (Math.abs(info.offset.x) > 100 || Math.abs(info.velocity.x) > 600) onAnswer(info.offset.x > 0);
      }}
      custom={way}
      variants={{ gone: (w: 1 | -1) => (calm ? { opacity: 0 } : { x: w * 520, opacity: 0 }) }}
      initial={calm ? false : { scale: 0.96, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit="gone"
      transition={{ duration: calm ? 0 : 0.24 }}
    >
      <Photo src={photo(place.googlePlaceId, 900)} icon={lookOfPlace(place).icon} iconSize={72} w="full" h="full" borderRadius="28px" boxShadow="ds2">
        <Box position="absolute" inset={0} bg="linear-gradient(180deg, rgba(4,24,22,0) 45%, rgba(4,24,22,.86))" />
        <motion.div style={{ opacity: yes, position: "absolute", left: 20, top: 22, rotate: -10 }} aria-hidden>
          <Box px="16px" py="6px" borderRadius="14px" bg="#d8f3e3" color="#0b5a3a" fontFamily="heading" fontWeight={800} fontSize="24px">
            Yes please
          </Box>
        </motion.div>
        <motion.div style={{ opacity: no, position: "absolute", right: 20, top: 22, rotate: 10 }} aria-hidden>
          <Box px="16px" py="6px" borderRadius="14px" bg="#fff" color="#08302c" fontFamily="heading" fontWeight={800} fontSize="24px">
            Skip it
          </Box>
        </motion.div>
        <Box position="absolute" left="20px" right="20px" bottom="18px" color="#fff">
          <Title as="h3" size={30} color="#fff" noOfLines={3}>
            {shortName(place.name)}
          </Title>
          <Text mt="4px" fontSize="14px" lineHeight={1.45} noOfLines={3}>
            {words}
          </Text>
          {people.length > 0 && (
            <Flex align="center" gap="10px" mt="10px" fontSize="13px" fontWeight={700}>
              <Faces people={people} ring="#fff" />
              {people.length === 1 ? `${firstName(people[0].name)} says yes` : `${people.length} of the crew say yes`}
            </Flex>
          )}
        </Box>
      </Photo>
    </motion.div>
  );
}

/** What everyone wants, most wanted first, each with its best day. */
function Results({ yes, onClose }: { yes: Set<string>; onClose: () => void }) {
  const { trip, people, places, onPlan, canEdit, days, photo } = usePlan();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const crew = people.length > 1;
  const canPut = canEdit && days.length > 0;
  const { data } = useIdeasQuery(trip.id, canPut);
  const { put, busy } = usePutOnDay();
  const votes = (id: string) => new Set([...(trip.placeVotes?.[id] ?? []), ...(yes.has(id) ? [me] : [])]).size;
  const shown = [...places.values()]
    .filter((p) => p.googlePlaceId && votes(p.googlePlaceId) > 0 && !isFood(p) && (!onPlan.has(p.googlePlaceId) || yes.has(p.googlePlaceId)))
    .sort((a, b) => votes(b.googlePlaceId!) - votes(a.googlePlaceId!) || fameOf(b) - fameOf(a))
    .slice(0, 8);
  return (
    <Box flex="1 1 auto" minH={0} overflowY="auto" p="14px 16px 24px">
      <Card p="22px" textAlign="center">
        <Title as="h3" size={24}>
          {shown.length === 0 ? "Nothing picked yet" : crew ? "The crew has picked" : "You have picked"}
        </Title>
        <Sub mt="2px" fontSize="14px">
          {shown.length === 0
            ? "Say yes to a few and they show up here."
            : days.length === 0
              ? "The plan can start from these."
              : canEdit
                ? "Trippin found the best day for each."
                : "Someone who can edit can put these on a day."}
        </Sub>
      </Card>
      <Grid gap="10px" mt="10px">
        {shown.map((p) => {
          const id = p.googlePlaceId!;
          const on = onPlan.get(id);
          const best = data?.ideas.find((i) => i.placeId === id);
          const fit = best && bestFit(best);
          return (
            <Card key={id} p="8px" borderRadius="18px" display="flex" alignItems="center" gap="12px">
              <Photo src={photo(id, 160)} icon={lookOfPlace(p).icon} w="62px" h="62px" borderRadius="14px" />
              <Box flex={1} minW={0}>
                <Text fontWeight={700} lineHeight={1.25}>
                  {shortName(p.name)}
                </Text>
                <Sub className="num">
                  {[crew && `${votes(id)} of ${people.length} say yes`, on ? `on ${whenWords(on)}` : fit ? `fits ${weekday(fit.date).slice(0, 3)}, ${clockOf(fit.arrivalTime)}` : best ? "no day has room yet" : null].filter(Boolean).join(". ").replace(/^./, (c) => c.toUpperCase())}
                </Sub>
              </Box>
              {canPut && !on && (
                <Btn size="sm" px="14px" flexShrink={0} isLoading={busy === id} onClick={() => void put(id, p.name)} aria-label={`Put ${shortName(p.name)} on its best day`}>
                  Add
                </Btn>
              )}
            </Card>
          );
        })}
      </Grid>
      <Btn variant="secondary" w="full" mt="14px" onClick={onClose}>
        Back to places
      </Btn>
    </Box>
  );
}
