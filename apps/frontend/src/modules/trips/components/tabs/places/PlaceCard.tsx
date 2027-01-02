import { Box, Button, Flex, Spinner, Text } from "@chakra-ui/react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { TIcon } from "@/components/ui/icons";
import { IconBtn, Photo, Tag } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { lookOfPlace, type KnownPlace } from "@/modules/places/utils/place-look";
import { useVotePlace } from "@/modules/trips/hooks/useTrips";
import { gemWord, placeLine, whenWords } from "@/modules/trips/utils/trip-places";
import { useAuthStore } from "@/store/authStore";
import { shortName } from "@/utils/words";

/** A place on the laptop's desk: it can be dragged, and lights up with its pin on the map. */
export interface CardOnDesk {
  grab?: (e: ReactPointerEvent) => void;
  justDragged: () => boolean;
  /** Something is being dragged. */
  dragging: boolean;
  /** In your hand right now. */
  held: boolean;
  /** "Added to Day 2, Sun 24". */
  mark?: string;
  height: number;
  /** The plus picks it, and leaves the day for later. */
  picking: boolean;
}

/** A place: its photo, name and what it is. The heart is yours, the plus finds it a day, and once
 * it has one the tag says when. While choosing several, the whole card ticks it. */
export function PlaceCard({ place, picked, busy, onAdd, onDrop, choosing, chosen, onChoose, desk }: { place: KnownPlace; picked: boolean; busy?: boolean; onAdd?: () => void; /** Takes it off the list again. */ onDrop?: () => void; desk?: CardOnDesk; choosing?: boolean; chosen?: boolean; onChoose?: () => void }) {
  const { trip, onPlan, photo, openPlace, days, hover, setHover } = usePlan();
  const id = place.googlePlaceId!;
  const at = onPlan.get(id);
  const gem = gemWord(at?.stop);
  const line = placeLine(trip, place, at?.stop);
  const name = shortName(place.name);
  const lights = at?.stop.id ?? id;
  const top = desk ? { base: `${desk.height - 50}px` } : { base: `${118 - 50}px`, md: `${132 - 50}px` };
  const ring = chosen ? "0 0 0 3px var(--p)" : desk && hover === lights ? `0 0 0 3px ${at ? `var(--d${((at.day.dayNumber - 1) % 8) + 1})` : "var(--p)"}` : undefined;
  return (
    <Box
      position="relative"
      minW={0}
      {...(desk && {
        onPointerDown: desk.grab,
        onClickCapture: (e: React.MouseEvent) => {
          if (!desk.justDragged()) return;
          e.preventDefault();
          e.stopPropagation();
        },
        onMouseEnter: () => !desk.dragging && setHover(lights),
        onMouseLeave: () => !desk.dragging && setHover(null),
        opacity: desk.held ? 0.35 : 1,
        sx: desk.grab ? { userSelect: "none", WebkitUserSelect: "none", touchAction: "pan-y", "& > button:first-of-type": { cursor: "grab" } } : undefined,
      })}
    >
      <Button
        type="button"
        variant="unstyled"
        display="block"
        w="full"
        h="auto"
        textAlign="left"
        whiteSpace="normal"
        borderRadius="16px"
        aria-pressed={choosing ? chosen : undefined}
        aria-label={[choosing ? "Choose" : null, [name, line, at && `on the plan ${whenWords(at)}`, gem].filter(Boolean).join(", ")].filter(Boolean).join(" ")}
        onClick={choosing ? onChoose : () => openPlace(id)}
        sx={{ "&:hover img": { transform: "scale(1.04)" } }}
      >
        <Photo
          src={photo(id, 400)}
          icon={lookOfPlace(place).icon}
          iconSize={30}
          h={desk ? `${desk.height}px` : { base: "118px", md: "132px" }}
          borderRadius="16px"
          boxShadow={ring}
          sx={{ img: { transition: "transform .4s" } }}
        >
          {gem && (
            <Tag tone="sunny" position="absolute" left="8px" top="8px">
              {gem}
            </Tag>
          )}
          {at ? (
            <Tag position="absolute" right="8px" bottom="8px" maxW="calc(100% - 16px)" bg={`day.${((at.day.dayNumber - 1) % 8) + 1}`} color="pin.fg" {...(desk && { left: "8px", right: "auto" })}>
              {desk?.mark ?? whenWords(at)}
            </Tag>
          ) : (
            picked &&
            !onAdd &&
            !onDrop && (
              <Tag tone="good" icon="check" position="absolute" right="8px" bottom="8px">
                Picked
              </Tag>
            )
          )}
        </Photo>
        <Text mt="7px" fontSize="14.5px" fontWeight={700} lineHeight={1.25} noOfLines={2}>
          {name}
        </Text>
        <Text fontSize="13px" fontWeight={500} lineHeight={1.4} color="tx2" noOfLines={2} className="num">
          {line}
        </Text>
      </Button>
      {choosing ? (
        <Flex position="absolute" right="8px" top="8px" w="28px" h="28px" align="center" justify="center" borderRadius="full" bg={chosen ? "fill" : "sf"} color={chosen ? "onFill" : "tx2"} boxShadow="ds1" pointerEvents="none" aria-hidden>
          {chosen && <TIcon name="check" size={18} />}
        </Flex>
      ) : (
        <Heart placeId={id} name={name} />
      )}
      {!choosing && onAdd && (
        <IconBtn
          icon="plus"
          label={days.length && !desk?.picking ? `Put ${name} on its best day` : `Pick ${name}`}
          position="absolute"
          right="6px"
          top={top}
          bg="sf"
          color="ac"
          boxShadow="ds1"
          _hover={{ bg: "sunk" }}
          isLoading={busy}
          spinner={<Spinner size="sm" />}
          onClick={onAdd}
        />
      )}
      {!choosing && onDrop && !onAdd && (
        <IconBtn
          icon="check"
          label={`${name} is picked. Take it off`}
          position="absolute"
          right="6px"
          top={top}
          filled
          boxShadow="ds1"
          isLoading={busy}
          spinner={<Spinner size="sm" />}
          onClick={onDrop}
        />
      )}
    </Box>
  );
}

/** A small heart with how many want to go, in a 44 px target. Everyone on the trip can press it. */
function Heart({ placeId, name }: { placeId: string; name: string }) {
  const { trip, people } = usePlan();
  const say = useSay();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const vote = useVotePlace(trip.id);
  const voters = new Set(trip.placeVotes?.[placeId] ?? []);
  if (vote.isPending) {
    if (vote.variables.voted) voters.add(me);
    else voters.delete(me);
  }
  const mine = voters.has(me);
  const who = people.filter((p) => voters.has(p.id)).map((p) => (p.id === me ? "You" : p.name));
  return (
    <Button
      type="button"
      variant="unstyled"
      position="absolute"
      right="2px"
      top="0"
      minW="44px"
      h="44px"
      px="6px"
      display="flex"
      alignItems="center"
      justifyContent="center"
      aria-pressed={mine}
      aria-label={`${mine ? "You want to go to" : "Say you want to go to"} ${name}${voters.size ? `, ${voters.size} so far` : ""}`}
      title={who.length ? `Wanted by ${who.join(", ")}` : "I want to go"}
      onClick={() => vote.mutate({ placeId, voted: !mine }, { onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }) })}
    >
      <Flex align="center" justify="center" gap="4px" h="30px" minW="30px" px={voters.size ? "8px" : "6px"} borderRadius="full" bg={mine ? "fill" : "sf"} color={mine ? "onFill" : "tx"} boxShadow="ds1" fontSize="12px" fontWeight={700} className="num">
        <TIcon name="heart" size={16} />
        {voters.size > 0 && voters.size}
      </Flex>
    </Button>
  );
}
