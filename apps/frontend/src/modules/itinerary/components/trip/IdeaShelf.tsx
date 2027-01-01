import { Box, Flex, Grid, Text } from "@chakra-ui/react";
import { useState, type PointerEvent as ReactPointerEvent } from "react";
import { Btn, Photo, Sub, Title } from "@/components/ui/kit";
import { useIdeasQuery } from "@/modules/itinerary/hooks/useItinerary";
import type { IdeaFit } from "@/modules/itinerary/types";
import { placeLook } from "@/modules/places/utils/place-look";
import { dateNumber, shortName, weekday } from "@/utils/words";
import { bestFit } from "./best-fit";
import { fitLine } from "./sheets/parts";
import { usePlan } from "./usePlan";

/** Picked places that aren't on a day. Each says where it fits; drag one onto a day, or press. */
export function IdeaShelf({ onGrab, dropping, taking }: { onGrab?: (idea: IdeaFit, e: ReactPointerEvent) => void; dropping?: boolean; taking?: boolean }) {
  const { trip, canEdit, days, goTo } = usePlan();
  const { data, isError, isLoading } = useIdeasQuery(trip.id, canEdit);
  const [all, setAll] = useState(false);
  if (!canEdit) return null;
  const ideas = data?.ideas ?? [];
  const shown = all ? ideas : ideas.slice(0, 6);
  /** A short trip has one of each weekday; a long one needs the date too. */
  const long = days.length > 7;
  return (
    <Box data-ideas borderRadius="22px" outline={taking ? "3px dashed var(--bad)" : dropping ? "2px dashed var(--line)" : "none"} outlineOffset="6px">
      <Flex justify="space-between" align="flex-end" gap="10px">
        <Box>
          <Title as="h2" size={19}>
            Not in the plan yet
          </Title>
          <Sub>{dropping ? "Drop here to take it out" : ideas.length > 0 && onGrab ? "Drag one onto a day" : "Places you picked and haven’t used"}</Sub>
        </Box>
        <Btn variant="link" size="sm" onClick={() => goTo("places")}>
          All places
        </Btn>
      </Flex>
      {ideas.length === 0 ? (
        <Sub mt="12px" p="16px" borderRadius="18px" bg="sunk">
          {isLoading ? "Checking what fits where" : isError ? "Couldn’t check what fits just now." : "Everything you picked is in the plan. Pick more in Places and they’ll wait here."}
        </Sub>
      ) : (
        <Grid gap="10px" mt="10px" templateColumns="repeat(auto-fill, minmax(min(100%, 280px), 1fr))">
          {shown.map((idea) => (
            <IdeaCard key={idea.placeId} idea={idea} long={long} onGrab={onGrab} />
          ))}
        </Grid>
      )}
      {shown.length < ideas.length && (
        <Btn variant="ghost" size="sm" mt="6px" onClick={() => setAll(true)}>
          Show all {ideas.length}
        </Btn>
      )}
    </Box>
  );
}

function IdeaCard({ idea, long, onGrab }: { idea: IdeaFit; long: boolean; onGrab?: (idea: IdeaFit, e: ReactPointerEvent) => void }) {
  const { act, busy, photo, places, openPlace, whenOf } = usePlan();
  const [adding, setAdding] = useState(false);
  const best = bestFit(idea);
  const name = shortName(idea.name);
  const look = placeLook({ kind: places.get(idea.placeId)?.kind, category: idea.category, name: idea.name });
  const add = async () => {
    if (!best) return openPlace(idea.placeId);
    setAdding(true);
    await act({ action: "movePlaceToDay", placeId: idea.placeId, toDayNumber: best.dayNumber, targetIndex: best.index }, { tell: (a) => `${name} is on ${whenOf(a, { placeId: idea.placeId }) ?? "the plan"}` });
    setAdding(false);
  };
  return (
    <Flex
      onPointerDown={onGrab ? (e) => onGrab(idea, e) : undefined}
      align="center"
      gap="12px"
      p="8px"
      borderRadius="18px"
      bg="sf"
      borderWidth="1px"
      borderColor="ln"
      cursor={onGrab ? "grab" : undefined}
      sx={{ touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none" }}
      _hover={onGrab ? { boxShadow: "ds1" } : undefined}
    >
      <Photo src={photo(idea.placeId, 160)} icon={look.icon} w="58px" h="58px" borderRadius="13px" />
      <Box flex={1} minW={0}>
        <Text
          as="button"
          type="button"
          onClick={() => openPlace(idea.placeId)}
          display="block"
          textAlign="left"
          fontWeight={700}
          lineHeight={1.25}
          noOfLines={2}
          borderRadius="6px"
          _hover={{ textDecoration: "underline" }}
          _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "2px" }}
        >
          {name}
        </Text>
        <Sub fontSize="12.5px" className="num">
          {best ? fitLine(best) : (idea.reason ?? "Every day nearby is full")}
        </Sub>
      </Box>
      <Btn data-no-drag size="sm" variant={best ? "primary" : "secondary"} px="12px" flexShrink={0} isLoading={adding} isDisabled={busy} onClick={() => void add()} aria-label={best ? `Add ${name} to ${weekday(best.date)}` : `Look at ${name}`}>
        {best ? `Add to ${weekday(best.date).slice(0, 3)}${long ? ` ${dateNumber(best.date)}` : ""}` : "No room"}
      </Btn>
    </Flex>
  );
}
