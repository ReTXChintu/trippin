import { Box, Flex, Grid, Select, Text, Textarea } from "@chakra-ui/react";
import { useState, type FormEvent } from "react";
import { Btn, Card, IconBtn, Note, Photo, SearchBox, Sheet, Sub } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { PlaceSearchInput } from "@/modules/places/components/PlaceSearchInput";
import type { HotelOption } from "@/modules/trips/api/trips.api";
import { useHotelSearch, useUpdateLegStays } from "@/modules/trips/hooks/useTrips";
import type { TripLeg, TripStay } from "@/modules/trips/types/trip-leg.types";
import { formatMoney } from "@/modules/trips/utils/money";
import { addDays, firstUncoveredRange, getEffectiveStays, newStayId, nightCount } from "@/modules/trips/utils/stay.utils";
import { clockOf, dayWords, kmWords, plural, spanWords } from "@/utils/words";
import { Facts } from "./BedsAndTickets";
import { CopyRow, CurrencyField, Field, MoneyField, OpenLinkRow, SaveButton } from "./form-kit";
import type { BookedSheet } from "./kinds";

type Open = (sheet: BookedSheet | null) => void;

/** A stay with everything about it, the form to add or change one, and finding one near your places. */
export function StaySheets({ sheet, open }: { sheet: BookedSheet | null; open: Open }) {
  const { legs } = usePlan();
  const leg = sheet && "legId" in sheet ? legs.find((l) => l.id === sheet.legId) : undefined;
  if (!sheet || !leg) return null;
  if (sheet.t === "find") return <FindStay leg={leg} open={open} />;
  if (sheet.t === "stay") return <StayForm key={sheet.draft.id ?? sheet.draft.googlePlaceId ?? "new"} first={leg} draft={sheet.draft} onClose={() => open(null)} onFind={(legId) => open({ t: "find", legId })} />;
  if (sheet.t === "seeStay") {
    const stay = getEffectiveStays(leg).find((s) => s.id === sheet.id);
    return stay ? <SeeStay leg={leg} stay={stay} open={open} /> : null;
  }
  return null;
}

/** Saves a town's stays and says how many nights are still open. A hotel from before stays existed
 * becomes a real stay the first time its town is saved. */
function useSaveStays() {
  const { trip } = usePlan();
  const say = useSay();
  const update = useUpdateLegStays(trip.id);
  const save = async (leg: TripLeg, stays: TripStay[], said: string, undo?: TripStay[]): Promise<boolean> => {
    try {
      const { uncoveredNights } = await update.mutateAsync({ legId: leg.id, stays });
      say(said, {
        more: uncoveredNights.length ? `${plural(uncoveredNights.length, "night")} still without a bed` : undefined,
        undo: undo ? () => void save(leg, undo, "Back as it was") : undefined,
      });
      return true;
    } catch (err) {
      say(getApiErrorMessage(err), { tone: "bad" });
      return false;
    }
  };
  return { save, busy: update.isPending };
}

function SeeStay({ leg, stay, open }: { leg: TripLeg; stay: TripStay; open: Open }) {
  const { trip, canEdit } = usePlan();
  const { save, busy } = useSaveStays();
  const currency = stay.currency || trip.currency;
  const nights = nightCount(stay);
  const maps = stay.googlePlaceId
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stay.name)}&query_place_id=${stay.googlePlaceId}`
    : stay.coordinates && `https://www.google.com/maps/search/?api=1&query=${stay.coordinates.lat},${stay.coordinates.lng}`;
  const drop = async () => {
    const all = getEffectiveStays(leg);
    if (await save(leg, all.filter((s) => s.id !== stay.id), `${stay.name} is off the trip`, all)) open(null);
  };
  const facts = [
    ...(stay.checkInTime ? [{ label: "Check in from", value: clockOf(stay.checkInTime) }] : []),
    ...(stay.checkOutTime ? [{ label: "Check out by", value: clockOf(stay.checkOutTime) }] : []),
    ...(stay.pricePerNight !== undefined ? [{ label: "A night", value: formatMoney(stay.pricePerNight, currency) }] : []),
    ...(stay.pricePerNight !== undefined && nights > 1 ? [{ label: "In all", value: formatMoney(stay.pricePerNight * nights, currency) }] : []),
  ];
  return (
    <Sheet
      isOpen
      onClose={() => open(null)}
      title={stay.name}
      sub={`${spanWords(stay.checkInDate, stay.checkOutDate)}, ${plural(nights, "night")}`}
      footer={
        canEdit ? (
          <Flex gap="8px">
            <Btn flex={1} variant="secondary" icon="note" onClick={() => open({ t: "stay", legId: leg.id, draft: stay })}>
              Change it
            </Btn>
            <Btn variant="danger" icon="trash" isLoading={busy} onClick={() => void drop()}>
              Take it off
            </Btn>
          </Flex>
        ) : undefined
      }
    >
      <Grid gap="12px">
        {stay.address && <Text fontSize="14px">{stay.address}</Text>}
        {maps && (
          <Btn as="a" {...{ href: maps, target: "_blank", rel: "noreferrer" }} variant="secondary" icon="pin">
            Open in Google Maps
          </Btn>
        )}
        {!stay.coordinates && (
          <Note tone="warn" icon="pin">
            It isn’t on the map yet. {canEdit ? "Change it and pick it from the search, so days can start at its door." : "Days can’t start at its door until it is."}
          </Note>
        )}
        {facts.length > 0 && (
          <Card p="14px">
            <Facts facts={facts} />
          </Card>
        )}
        {(stay.confirmationNumber || stay.bookingUrl) && (
          <Card p="4px">
            {stay.confirmationNumber && <CopyRow label="Booking number" value={stay.confirmationNumber} />}
            {stay.bookingUrl && <OpenLinkRow url={stay.bookingUrl} />}
          </Card>
        )}
        {stay.rating !== undefined && <Sub className="num">{stay.rating.toFixed(1)} on Google</Sub>}
        {stay.notes && (
          <Box p="14px" borderRadius="18px" bg="sunk" fontSize="14px" whiteSpace="pre-wrap">
            {stay.notes}
          </Box>
        )}
      </Grid>
    </Sheet>
  );
}

function StayForm({ first, draft, onClose, onFind }: { first: TripLeg; draft: Partial<TripStay>; onClose: () => void; onFind: (legId: string) => void }) {
  const { trip, legs } = usePlan();
  const { save, busy } = useSaveStays();
  const edit = Boolean(draft.id);
  const [legId, setLegId] = useState(first.id);
  const [s, setS] = useState<Partial<TripStay>>(draft);
  const [wrong, setWrong] = useState<string | null>(null);
  const set = (fields: Partial<TripStay>) => setS((was) => ({ ...was, ...fields }));
  const leg = legs.find((l) => l.id === legId) ?? first;
  const last = leg.leaveDate ?? leg.endDate;
  const nights = s.checkInDate && s.checkOutDate ? nightCount({ checkInDate: s.checkInDate, checkOutDate: s.checkOutDate }) : 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = s.name?.trim();
    const bad = !name ? "Which place is it?" : !s.checkInDate || !s.checkOutDate ? "Which nights is it for?" : nights < 1 ? "Check out has to be after check in." : null;
    setWrong(bad);
    if (bad) return;
    const stay: TripStay = {
      ...(s as TripStay),
      id: s.id ?? newStayId(),
      name: name!,
      checkInTime: s.checkInTime || undefined,
      checkOutTime: s.checkOutTime || undefined,
      confirmationNumber: s.confirmationNumber?.trim() || undefined,
      currency: s.pricePerNight === undefined ? undefined : s.currency || trip.currency,
      bookingUrl: s.bookingUrl?.trim() || undefined,
      notes: s.notes?.trim() || undefined,
    };
    const all = getEffectiveStays(leg);
    const next = edit ? all.map((x) => (x.id === stay.id ? stay : x)) : [...all, stay];
    if (await save(leg, next, edit ? "Saved" : `${stay.name} is on the trip`)) onClose();
  };

  return (
    <Sheet isOpen onClose={onClose} title={edit ? "Your stay" : "A place to stay"} sub="Days start and end at its door" width={480}>
      <Grid as="form" noValidate gap="14px" onSubmit={(e: FormEvent) => void submit(e)}>
        {!edit && legs.length > 1 && (
          <Field label="Where">
            <Select
              value={legId}
              onChange={(e) => {
                const next = legs.find((l) => l.id === e.target.value);
                if (!next) return;
                setLegId(next.id);
                set(firstUncoveredRange(next));
              }}
            >
              {legs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name || l.baseCity}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <PlaceSearchInput
          label="Name of the place"
          placeholder="Hotel, homestay, hostel"
          mode="hotel"
          city={leg.baseCity}
          country={leg.country}
          value={s.name ?? ""}
          onSelect={(p) => set({ name: p.name, address: p.address, googlePlaceId: p.googlePlaceId, coordinates: p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : undefined })}
          onText={(name) => set({ name, address: undefined, googlePlaceId: undefined, coordinates: undefined })}
        />
        {s.name && !s.coordinates && <Sub>Pick it from the list so your days can start at its door. A name on its own works too, without the map.</Sub>}
        {!edit && !s.name && (
          <Btn variant="secondary" icon="search" onClick={() => onFind(leg.id)}>
            Find one near your places
          </Btn>
        )}
        <Grid templateColumns="1fr 1fr" gap="12px">
          <Field
            label="Check in"
            type="date"
            min={leg.startDate}
            max={last}
            value={s.checkInDate}
            onChange={(checkInDate) => set({ checkInDate, checkOutDate: checkInDate && (!s.checkOutDate || s.checkOutDate <= checkInDate) ? addDays(checkInDate, 1) : s.checkOutDate })}
          />
          <Field label="Check out" type="date" min={s.checkInDate ? addDays(s.checkInDate, 1) : leg.startDate} max={addDays(last, 1)} value={s.checkOutDate} onChange={(checkOutDate) => set({ checkOutDate })} help={nights > 0 ? plural(nights, "night") : undefined} />
          <Field label="Check in from" type="time" value={s.checkInTime} onChange={(checkInTime) => set({ checkInTime })} />
          <Field label="Check out by" type="time" value={s.checkOutTime} onChange={(checkOutTime) => set({ checkOutTime })} />
        </Grid>
        <Field label="Booking number" value={s.confirmationNumber} onChange={(confirmationNumber) => set({ confirmationNumber })} autoComplete="off" />
        <Grid templateColumns="1fr 120px" gap="12px">
          <MoneyField label="Price a night" value={s.pricePerNight} onChange={(pricePerNight) => set({ pricePerNight })} />
          <CurrencyField value={s.currency || trip.currency} home={trip.currency} onChange={(currency) => set({ currency })} />
        </Grid>
        <Field label="Link" value={s.bookingUrl} onChange={(bookingUrl) => set({ bookingUrl })} placeholder="https://" inputMode="url" />
        <Field label="Notes">
          <Textarea rows={3} value={s.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} placeholder="Breakfast, who to call, the gate code" />
        </Field>
        {wrong && (
          <Note tone="bad" icon="warn" role="alert">
            {wrong}
          </Note>
        )}
        <SaveButton busy={busy} />
      </Grid>
    </Sheet>
  );
}

/** Hotels scored by how close they are to the places you picked. */
function FindStay({ leg, open }: { leg: TripLeg; open: Open }) {
  const { trip } = usePlan();
  const search = useHotelSearch(trip.id);
  const [text, setText] = useState("");
  const town = leg.name || leg.baseCity;
  const range = firstUncoveredRange(leg);
  const found = search.data;
  const look = (e: FormEvent) => {
    e.preventDefault();
    search.mutate({ legId: leg.id, query: text.trim() || undefined, ...range });
  };
  const line = (h: HotelOption) =>
    [
      h.rating !== undefined && `${h.rating.toFixed(1)} on Google`,
      h.priceLevel,
      h.placesWithin15Min !== undefined ? `close to ${plural(h.placesWithin15Min, "place")} you picked` : h.distanceToCenterKm !== undefined && `${kmWords(h.distanceToCenterKm)} from the centre`,
    ]
      .filter(Boolean)
      .join(", ");
  return (
    <Sheet isOpen onClose={() => open(null)} title={`A bed in ${town}`} sub={`${dayWords(range.checkInDate)} to ${dayWords(range.checkOutDate)}`} width={520}>
      <Grid gap="12px">
        <Flex as="form" gap="8px" onSubmit={look}>
          <SearchBox flex={1} value={text} onChange={setText} label="What kind of place" placeholder="By the beach, cheap, quiet" />
          <Btn type="submit" h="48px" isLoading={search.isPending}>
            Search
          </Btn>
        </Flex>
        {search.error ? (
          <Note tone="bad" icon="warn" role="alert">
            {getApiErrorMessage(search.error)}
          </Note>
        ) : !found ? (
          <Sub>{leg.selectedPlaceIds.length ? "Trippin puts the ones closest to your places first." : "Pick a few places first and the ones close to them come out on top."}</Sub>
        ) : found.hotels.length === 0 ? (
          <Sub>Nothing found. Try other words.</Sub>
        ) : (
          <>
            {found.hotels.map((h) => (
              <Card key={h.googlePlaceId} p="10px" borderRadius="18px">
                <Flex gap="12px" align="center">
                  <Photo src={h.photoUrl} icon="bed" w="72px" h="72px" borderRadius="14px" />
                  <Box flex={1} minW={0}>
                    <Text fontWeight={700} lineHeight={1.25}>
                      {h.name}
                    </Text>
                    <Sub fontSize="12.5px" className="num">
                      {line(h) || h.address}
                    </Sub>
                  </Box>
                </Flex>
                <Flex mt="10px" gap="6px">
                  <Btn
                    size="sm"
                    flex={1}
                    icon="plus"
                    aria-label={`Stay at ${h.name}`}
                    onClick={() => open({ t: "stay", legId: leg.id, draft: { ...range, name: h.name, address: h.address, coordinates: h.coordinates, googlePlaceId: h.googlePlaceId, rating: h.rating, bookingUrl: h.bookingUrl } })}
                  >
                    Stay here
                  </Btn>
                  <Btn as="a" {...{ href: h.bookingUrl, target: "_blank", rel: "noreferrer" }} size="sm" variant="secondary">
                    See prices
                  </Btn>
                  <IconBtn as="a" {...{ href: h.googleMapsUrl, target: "_blank", rel: "noreferrer" }} icon="pin" size={40} label={`${h.name} on Google Maps`} />
                </Flex>
              </Card>
            ))}
            <Sub>Adding one here doesn’t book it. Book on the hotel’s own page, then put the number in.</Sub>
          </>
        )}
      </Grid>
    </Sheet>
  );
}
