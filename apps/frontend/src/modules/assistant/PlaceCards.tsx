import { Box, Button, Grid, Text } from "@chakra-ui/react";
import { useContext } from "react";
import { Photo, Tag } from "@/components/ui/kit";
import { PlanContext } from "@/modules/itinerary/components/trip/usePlan";
import * as placesApi from "@/modules/places/api/places.api";
import type { Place } from "@/modules/places/types/place.types";
import { lookOfPlace, type KnownPlace } from "@/modules/places/utils/place-look";
import { dayMark } from "@/modules/trips/components/desk/desk-days";
import { useDesk } from "@/modules/trips/components/desk/useDesk";
import { shortName } from "@/utils/words";

/** The places an answer is about. On a laptop they are dragged onto a day like any other place. */
export function PlaceCards({ ids, known }: { ids: string[]; known: Map<string, Place> }) {
  const plan = useContext(PlanContext);
  const desk = useDesk();
  const cards = ids.map((id) => plan?.places.get(id) ?? known.get(id)).filter((p): p is KnownPlace => Boolean(p?.googlePlaceId));
  if (!plan || !cards.length) return null;
  const drags = desk && plan.canEdit;
  return (
    <Box mt="12px">
      <Grid templateColumns={cards.length === 1 ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))"} gap="10px">
        {cards.map((p) => {
          const id = p.googlePlaceId!;
          const at = plan.onPlan.get(id);
          const leg = plan.legs.find((l) => [l.selectedPlaceIds, l.discoveryPoolIds, l.foodPoolIds, l.marketPoolIds].some((x) => x.includes(id)));
          const look = lookOfPlace(p);
          const src = plan.photo(id, 400) ?? (p.photoName ? placesApi.getPhotoUrl(p.photoName, { tripId: plan.trip.id, maxHeightPx: 400 }) : p.imageUrl);
          return (
            <Box
              key={id}
              minW={0}
              opacity={desk?.drag.held?.stop.placeId === id ? 0.35 : 1}
              onPointerDown={drags ? (e) => desk.grabPlace(p, leg?.id, e) : undefined}
              onClickCapture={(e) => {
                if (!desk?.drag.justDragged()) return;
                e.preventDefault();
                e.stopPropagation();
              }}
              onMouseEnter={() => !desk?.drag.held && plan.setHover(at?.stop.id ?? id)}
              onMouseLeave={() => !desk?.drag.held && plan.setHover(null)}
              sx={drags ? { userSelect: "none", WebkitUserSelect: "none", touchAction: "pan-y", "& button": { cursor: "grab" } } : undefined}
            >
              <Button type="button" variant="unstyled" display="block" w="full" h="auto" textAlign="left" whiteSpace="normal" borderRadius="16px" onClick={() => plan.openPlace(id)}>
                <Photo src={src} icon={look.icon} h={cards.length === 1 ? "132px" : "96px"} borderRadius="16px">
                  {at && (
                    <Tag position="absolute" left="7px" bottom="7px" maxW="calc(100% - 14px)" bg={`day.${((at.day.dayNumber - 1) % 8) + 1}`} color="pin.fg">
                      {dayMark(at.day)}
                    </Tag>
                  )}
                </Photo>
                <Text mt="6px" fontSize="14px" fontWeight={700} lineHeight={1.25} noOfLines={2}>
                  {shortName(p.name)}
                </Text>
                <Text fontSize="12.5px" fontWeight={500} color="tx2" lineHeight={1.35} className="num">
                  {[look.label, p.rating && `rated ${p.rating}`].filter(Boolean).join(", ")}
                </Text>
              </Button>
            </Box>
          );
        })}
      </Grid>
      {drags && (
        <Text mt="6px" fontSize="12.5px" color="tx2">
          Drag {cards.length === 1 ? "it" : "one"} onto a day on the left
        </Text>
      )}
    </Box>
  );
}
