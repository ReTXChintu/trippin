import { Box, Flex, Grid, Select, Text, Textarea } from "@chakra-ui/react";
import { useState, type FormEvent } from "react";
import { Btn, Card, Chip, LinkRow, Note, Sheet, Sub } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import type { BookingInput } from "@/modules/trips/api/trips.api";
import { useRemoveBooking, useSaveBooking } from "@/modules/trips/hooks/useTrips";
import { TRANSPORT_BOOKING_TYPES, type BookingType, type TripBooking } from "@/modules/trips/types/trip-extras.types";
import { formatMoney } from "@/modules/trips/utils/money";
import { firstUncoveredRange, getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import { clockOf, dayWords, longDay, minutesOf } from "@/utils/words";
import { Facts } from "./BedsAndTickets";
import { CopyRow, CurrencyField, Field, MoneyField, OpenLinkRow, SaveButton } from "./form-kit";
import { BOOKING_KINDS, takes, type BookedSheet, type Hop } from "./kinds";

interface Props {
  sheet: BookedSheet | null;
  open: (sheet: BookedSheet | null) => void;
  hops: Hop[];
}

/** Choosing what to add, the form for it, and a booking with everything written down about it. */
export function BookingSheets({ sheet, open, hops }: Props) {
  const { trip, legs } = usePlan();
  const close = () => open(null);
  if (sheet?.t === "choose") {
    const leg = legs.find((l) => getUncoveredNights(l).length > 0) ?? legs[0];
    return (
      <Sheet isOpen onClose={close} title="Add a booking" sub="Times go straight into the plan">
        <LinkRow icon="plane" title="Flight or train" sub="Bus, car and boat too" onClick={() => open({ t: "booking", draft: { type: "flight" } })} />
        {leg && <LinkRow icon="bed" title="A place to stay" sub="Days start and end at its door" onClick={() => open({ t: "stay", legId: leg.id, draft: firstUncoveredRange(leg) })} />}
        <LinkRow icon="eat" title="A table or a ticket" sub="Restaurant, tour, show" onClick={() => open({ t: "booking", draft: { type: "restaurant" } })} />
        <LinkRow icon="note" title="Something else" sub="Type it in" onClick={() => open({ t: "booking", draft: { type: "other" } })} />
      </Sheet>
    );
  }
  if (sheet?.t === "booking") return <BookingForm key={sheet.draft.id ?? sheet.hop ?? "new"} draft={sheet.draft} hops={hops} onClose={close} />;
  if (sheet?.t === "seeBooking") {
    const booking = trip.bookings.find((b) => b.id === sheet.id);
    return booking ? <SeeBooking booking={booking} hop={hops.find((h) => h.id === booking.transferId)} onClose={close} onEdit={() => open({ t: "booking", draft: booking })} /> : null;
  }
  return null;
}

const withoutId = ({ id: _id, ...rest }: TripBooking): BookingInput => rest;

function SeeBooking({ booking: b, hop, onClose, onEdit }: { booking: TripBooking; hop?: Hop; onClose: () => void; onEdit: () => void }) {
  const { trip, canEdit } = usePlan();
  const say = useSay();
  const save = useSaveBooking(trip.id);
  const remove = useRemoveBooking(trip.id);
  const kind = BOOKING_KINDS[b.type] ?? BOOKING_KINDS.other;
  const travel = TRANSPORT_BOOKING_TYPES.includes(b.type);
  const long = travel ? takes(b) : undefined;
  const drop = () =>
    remove.mutate(b.id, {
      onSuccess: () => {
        onClose();
        say(`${b.title} is off the trip`, { undo: () => save.mutate(withoutId(b), { onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }) }) });
      },
      onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }),
    });
  return (
    <Sheet
      isOpen
      onClose={onClose}
      title={b.title}
      sub={[kind.label, b.provider].filter(Boolean).join(", ")}
      footer={
        canEdit ? (
          <Flex gap="8px">
            <Btn flex={1} variant="secondary" icon="note" onClick={onEdit}>
              Change it
            </Btn>
            <Btn variant="danger" icon="trash" isLoading={remove.isPending} onClick={drop}>
              Take it off
            </Btn>
          </Flex>
        ) : undefined
      }
    >
      <Grid gap="12px">
        <Card p="14px">
          <Facts
            facts={[
              { label: b.fromPlace ? `From ${b.fromPlace}` : travel ? "Leaves" : "When", value: [dayWords(b.startDate), clockOf(b.startTime)].filter(Boolean).join(", ") },
              ...(b.toPlace || b.endTime ? [{ label: b.toPlace ? `To ${b.toPlace}` : travel ? "Gets in" : "Ends", value: [dayWords(b.endDate || b.startDate), clockOf(b.endTime)].filter(Boolean).join(", ") }] : []),
              ...(long ? [{ label: "Takes", value: long }] : []),
            ]}
          />
        </Card>
        {hop && <Sub>This sets the times on {longDay(hop.date)}.</Sub>}
        {(b.confirmationNumber || b.url) && (
          <Card p="4px">
            {b.confirmationNumber && <CopyRow label="Booking number" value={b.confirmationNumber} />}
            {b.url && <OpenLinkRow url={b.url} />}
          </Card>
        )}
        {b.cost !== undefined && (
          <Text fontSize="14px">
            Cost <b className="num">{formatMoney(b.cost, b.currency ?? trip.currency)}</b>
          </Text>
        )}
        {b.notes && (
          <Box p="14px" borderRadius="18px" bg="sunk" fontSize="14px" whiteSpace="pre-wrap">
            {b.notes}
          </Box>
        )}
      </Grid>
    </Sheet>
  );
}

const OUT: BookingType[] = ["restaurant", "tour", "ticket"];

function BookingForm({ draft, hops, onClose }: { draft: Partial<TripBooking>; hops: Hop[]; onClose: () => void }) {
  const { trip } = usePlan();
  const say = useSay();
  const save = useSaveBooking(trip.id);
  const edit = Boolean(draft.id);
  const [b, setB] = useState<Partial<TripBooking>>({ currency: trip.currency, ...draft });
  const [wrong, setWrong] = useState<string | null>(null);
  const set = (fields: Partial<TripBooking>) => setB((was) => ({ ...was, ...fields }));
  const type = b.type ?? "other";
  const travel = TRANSPORT_BOOKING_TYPES.includes(type);
  const kinds: readonly BookingType[] = travel ? TRANSPORT_BOOKING_TYPES : OUT.includes(type) ? OUT : edit ? ["other", ...OUT] : ["other"];

  /** Travel needs no name of its own: where it goes is enough. */
  const name = () => {
    const typed = b.title?.trim();
    if (typed) return typed;
    const from = b.fromPlace?.trim();
    const to = b.toPlace?.trim();
    if (travel && from && to) return `${from} to ${to}`;
    return travel && to ? `${BOOKING_KINDS[type].label} to ${to}` : "";
  };
  const problem = (): string | null => {
    if (!name()) return travel ? "Say where it goes, or give it a name." : "Give it a name first.";
    if (!b.startDate) return "Which day is it?";
    if (b.endDate && b.endDate < b.startDate) return "It can’t end before it starts.";
    const from = minutesOf(b.startTime);
    const to = minutesOf(b.endTime);
    if (from !== null && to !== null && (b.endDate || b.startDate) === b.startDate && to < from) return travel ? "It gets in before it leaves. Is that the next day?" : "It ends before it starts.";
    return null;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const bad = problem();
    setWrong(bad);
    if (bad) return;
    const title = name().slice(0, 120);
    try {
      await save.mutateAsync({
        id: b.id,
        type,
        title,
        provider: b.provider?.trim() || undefined,
        confirmationNumber: b.confirmationNumber?.trim() || undefined,
        startDate: b.startDate!,
        startTime: b.startTime || undefined,
        endDate: b.endDate || undefined,
        endTime: b.endTime || undefined,
        fromPlace: travel ? b.fromPlace?.trim() || undefined : undefined,
        toPlace: travel ? b.toPlace?.trim() || undefined : undefined,
        transferId: travel ? b.transferId || undefined : undefined,
        cost: b.cost,
        currency: b.cost === undefined ? undefined : b.currency,
        url: b.url?.trim() || undefined,
        notes: b.notes?.trim() || undefined,
      });
      onClose();
      say(travel && b.transferId && b.startTime ? "Saved. That day now follows these times" : edit ? "Saved" : `${title} is booked in`);
    } catch (err) {
      setWrong(getApiErrorMessage(err));
    }
  };

  return (
    <Sheet isOpen onClose={onClose} title={edit ? "Your booking" : travel ? "How are you getting there?" : "Add a booking"} sub="Times go straight into the plan" width={480}>
      <Grid as="form" noValidate gap="14px" onSubmit={(e: FormEvent) => void submit(e)}>
        {kinds.length > 1 && (
          <Flex role="group" aria-label="What is it?" gap="8px" flexWrap="wrap">
            {kinds.map((k) => (
              <Chip key={k} icon={BOOKING_KINDS[k].icon} on={k === type} onClick={() => set({ type: k })}>
                {BOOKING_KINDS[k].label}
              </Chip>
            ))}
          </Flex>
        )}
        {travel ? (
          <Grid templateColumns="1fr 1fr" gap="12px">
            <Field label="From" value={b.fromPlace} onChange={(fromPlace) => set({ fromPlace })} />
            <Field label="To" value={b.toPlace} onChange={(toPlace) => set({ toPlace })} />
          </Grid>
        ) : (
          <Field label="Name" value={b.title} onChange={(title) => set({ title })} maxLength={120} placeholder={type === "restaurant" ? "Dinner by the sea" : "Boat trip, walking tour"} />
        )}
        <Grid templateColumns="1fr 1fr" gap="12px">
          <Field
            label={travel ? "Leaves on" : "Day"}
            type="date"
            value={b.startDate}
            onChange={(startDate) =>
              set({
                startDate,
                endDate: b.endDate && b.endDate < startDate ? startDate : b.endDate,
                // A journey on the day you change towns is most likely that one.
                transferId: travel && !b.transferId ? hops.find((h) => h.date === startDate)?.id : b.transferId,
              })
            }
          />
          <Field label={travel ? "At" : "Time"} type="time" value={b.startTime} onChange={(startTime) => set({ startTime })} />
          <Field label={travel ? "Gets in on" : "Ends on"} type="date" min={b.startDate} value={b.endDate} onChange={(endDate) => set({ endDate })} help="Only if it’s another day" />
          <Field label="At" aria-label={travel ? "Gets in at" : "Ends at"} type="time" value={b.endTime} onChange={(endTime) => set({ endTime })} />
        </Grid>
        {travel && hops.length > 0 && (
          <Field label="Does it take you to the next town?" help="Then that day follows these times.">
            <Select value={b.transferId ?? ""} onChange={(e) => set({ transferId: e.target.value || undefined })}>
              <option value="">No</option>
              {hops.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.from} to {h.to}, {dayWords(h.date)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Booking number" value={b.confirmationNumber} onChange={(confirmationNumber) => set({ confirmationNumber })} placeholder="PNR or confirmation" autoComplete="off" />
        <Grid templateColumns="1fr 120px" gap="12px">
          <MoneyField label="Cost" value={b.cost} onChange={(cost) => set({ cost })} />
          <CurrencyField value={b.currency ?? trip.currency} home={trip.currency} onChange={(currency) => set({ currency })} />
        </Grid>
        {travel && <Field label="Name" value={b.title} onChange={(title) => set({ title })} maxLength={120} placeholder={name() || "Flight number, or anything you like"} />}
        <Field label="Booked with" value={b.provider} onChange={(provider) => set({ provider })} />
        <Field label="Link" value={b.url} onChange={(url) => set({ url })} placeholder="https://" inputMode="url" />
        <Field label="Notes">
          <Textarea rows={3} value={b.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} placeholder="Seat, meeting point, bags" />
        </Field>
        {wrong && (
          <Note tone="bad" icon="warn" role="alert">
            {wrong}
          </Note>
        )}
        <SaveButton busy={save.isPending} />
      </Grid>
    </Sheet>
  );
}
