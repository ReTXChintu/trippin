import { Box, Flex, Grid, Text } from "@chakra-ui/react";
import { Btn, Card, Disc, IconBtn, Sub, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { useDiscoverVehicleRentals } from "@/modules/places/hooks/usePlaces";
import { getEffectiveStays } from "@/modules/trips/utils/stay.utils";

/** Scooters and cars to rent near each stay, for trips where you drive yourself. */
export function VehicleRentals() {
  const { trip, legs, canEdit } = usePlan();
  const say = useSay();
  const look = useDiscoverVehicleRentals(trip.id);
  const drives = trip.transportationMode === "Self Drive" || trip.transportationMode === "Bike";
  const towns = legs.filter((l) => l.vehicleRentalSuggestions.length > 0 || (drives && canEdit));
  if (towns.length === 0) return null;
  const search = (legId: string) =>
    look.mutate(legId, {
      onSuccess: (r) => say(r.vehicleRentalSuggestions.length ? `Found ${r.vehicleRentalSuggestions.length} close to your stay` : "No rentals found close by"),
      onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }),
    });
  return (
    <Box as="section">
      <Title as="h2" size={20}>
        Scooters and cars to rent
      </Title>
      {towns.map((leg) => {
        const stay = getEffectiveStays(leg).find((s) => s.coordinates);
        const place = leg.name || leg.baseCity;
        return (
          <Box key={leg.id} mt="10px">
            <Flex align="center" gap="10px" flexWrap="wrap" mb="8px">
              <Sub fontSize="14px" flex="1 1 200px">
                {stay || leg.hotelCoordinates ? `${place}, near ${stay?.name ?? leg.hotelName ?? "your stay"}` : `${place}. Add a stay first, then look for rentals near it.`}
              </Sub>
              {canEdit && (stay || leg.hotelCoordinates) && (
                <Btn size="sm" variant="secondary" icon="search" isLoading={look.isPending && look.variables === leg.id} isDisabled={look.isPending} onClick={() => search(leg.id)}>
                  {leg.vehicleRentalSuggestions.length ? "Look again" : "Find rentals"}
                </Btn>
              )}
            </Flex>
            <Grid gap="10px" templateColumns="repeat(auto-fill, minmax(min(100%, 300px), 1fr))">
              {leg.vehicleRentalSuggestions.map((r) => (
                <Card key={r.googlePlaceId} p="10px" borderRadius="18px" display="flex" alignItems="center" gap="12px">
                  <Disc icon="key" size={44} />
                  <Box flex={1} minW={0}>
                    <Text fontWeight={700} lineHeight={1.25}>
                      {r.name}
                    </Text>
                    <Sub fontSize="12.5px" className="num">
                      {[r.distanceKm != null && `${r.distanceKm} km from your stay`, r.vehicleTypes.join(", "), r.rating != null && `${r.rating.toFixed(1)} on Google`].filter(Boolean).join(", ")}
                    </Sub>
                  </Box>
                  {r.phone && <IconBtn as="a" {...{ href: `tel:${r.phone}` }} icon="phone" label={`Call ${r.name}`} />}
                  {r.googleMapsUrl && <IconBtn as="a" {...{ href: r.googleMapsUrl, target: "_blank", rel: "noreferrer" }} icon="pin" label={`${r.name} on Google Maps`} />}
                </Card>
              ))}
            </Grid>
          </Box>
        );
      })}
    </Box>
  );
}
