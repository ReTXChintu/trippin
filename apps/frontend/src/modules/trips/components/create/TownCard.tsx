import { Box, Button, Collapse, Flex, FormControl, FormErrorMessage, FormHelperText, FormLabel, Grid, Input, SimpleGrid } from "@chakra-ui/react";
import { useState } from "react";
import { Btn, Card, DayDisc, IconBtn, Sub, Title } from "@/components/ui/kit";
import { PlaceSearchInput } from "@/modules/places/components/PlaceSearchInput";
import { NightsStepper } from "@/modules/trips/components/NightsStepper";
import { DayTripsEditor } from "@/modules/trips/components/workspace/DayTripsEditor";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";
import { nightsIn } from "@/modules/trips/utils/trip-edit";
import { listWords, spanWords } from "@/utils/words";

/** One town of a trip being made: its nights, and the details behind a press. */
export function TownCard({ legs, at, tried, onNights, onChange, onMove, onRemove }: { legs: TripLeg[]; at: number; tried: boolean; onNights: (n: number) => void; onChange: (fields: Partial<TripLeg>) => void; onMove: (to: number) => void; onRemove: () => void }) {
  const leg = legs[at];
  const name = leg.baseCity;
  // Typed by hand, without picking from the list: the country isn't known.
  const [typed] = useState(!leg.country);
  const [open, setOpen] = useState(false);
  const outs = leg.dayTrips ?? [];
  const known = [spanWords(leg.startDate, leg.endDate), outs.some((d) => d.name) && `day out to ${listWords(outs.map((d) => d.name).filter(Boolean))}`, leg.hotelName && `staying at ${leg.hotelName}`].filter(Boolean).join(", ");
  return (
    <Card borderRadius="18px" p="12px 14px">
      <Flex align="center" gap="10px" flexWrap="wrap">
        <DayDisc day={at + 1} size={32} />
        <Box flex="1 1 130px" minW={0}>
          <Title as="h2" size={18} overflowWrap="anywhere">
            {name}
          </Title>
          <Sub>{known}</Sub>
        </Box>
        <NightsStepper name={name} nights={nightsIn(legs, at)} min={legs.length === 1 ? 0 : 1} onChange={onNights} />
      </Flex>
      {typed && (
        <FormControl mt="10px" isInvalid={tried && leg.country.trim().length < 2}>
          <FormLabel>Which country is it in?</FormLabel>
          <Input value={leg.country} onChange={(e) => onChange({ country: e.target.value })} />
          <FormErrorMessage>We need this to find places there</FormErrorMessage>
        </FormControl>
      )}
      <Flex align="center" gap="2px" mt="4px" mb="-6px">
        <Button type="button" variant="link" fontSize="13px" minH="44px" aria-expanded={open} onClick={() => setOpen(!open)}>
          Times, stay and day trips
        </Button>
        <Box flex={1} />
        {at > 0 && <IconBtn icon="earlier" iconSize={18} type="button" label={`Go to ${name} before ${legs[at - 1].baseCity}`} onClick={() => onMove(at - 1)} />}
        {at < legs.length - 1 && <IconBtn icon="later" iconSize={18} type="button" label={`Go to ${name} after ${legs[at + 1].baseCity}`} onClick={() => onMove(at + 1)} />}
        <IconBtn icon="close" iconSize={18} type="button" label={`Take ${name} out`} mr="-8px" onClick={onRemove} />
      </Flex>
      <Collapse in={open} animateOpacity unmountOnExit style={{ overflow: open ? "visible" : "hidden" }}>
        <Grid gap="14px" pt="8px" pb="6px">
          <SimpleGrid columns={2} spacing="10px">
            <FormControl>
              <FormLabel>Get there at</FormLabel>
              <Input type="time" value={leg.arrivalTime ?? ""} onChange={(e) => onChange({ arrivalTime: e.target.value || undefined })} />
              <FormHelperText>The first day starts after</FormHelperText>
            </FormControl>
            <FormControl>
              <FormLabel>Leave at</FormLabel>
              <Input type="time" value={leg.departureTime ?? ""} onChange={(e) => onChange({ departureTime: e.target.value || undefined })} />
              <FormHelperText>The last day ends in time</FormHelperText>
            </FormControl>
          </SimpleGrid>
          <PlaceSearchInput
            label="Already booked a stay?"
            placeholder="Search by its name"
            mode="hotel"
            city={name}
            country={leg.country}
            value={leg.hotelName ?? ""}
            onSelect={(s) => onChange({ hotelName: s.name, hotelAddress: s.address, hotelCoordinates: s.lat !== undefined && s.lng !== undefined ? { lat: s.lat, lng: s.lng } : undefined })}
            onClear={() => onChange({ hotelName: undefined, hotelAddress: undefined, hotelCoordinates: undefined })}
          />
          <Box>
            <FormLabel as="div">Day trips from {name}</FormLabel>
            <DayTripsEditor value={outs} onChange={(next) => onChange({ dayTrips: next, dayTripAreas: next.map((d) => d.name).filter(Boolean) })} startDate={leg.startDate} endDate={leg.endDate} country={leg.country} />
          </Box>
          <Btn variant="secondary" size="sm" justifySelf="start" onClick={() => setOpen(false)}>
            Done
          </Btn>
        </Grid>
      </Collapse>
    </Card>
  );
}
