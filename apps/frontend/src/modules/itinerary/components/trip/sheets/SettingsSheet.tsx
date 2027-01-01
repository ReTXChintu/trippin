import { Box, Button, Collapse, Flex, FormControl, FormHelperText, FormLabel, Grid, Input, Select, SimpleGrid, Switch, Textarea, Wrap } from "@chakra-ui/react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { IconName } from "@/components/ui/icons";
import { Btn, Card, Chip, Note, Sheet, Sub, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { INTEREST_CATEGORIES } from "@/constants/interests";
import { getApiErrorMessage } from "@/lib/api";
import { CityInput, type CityValue } from "@/modules/trips/components/create/CityInput";
import { DayTripsEditor } from "@/modules/trips/components/workspace/DayTripsEditor";
import { NightsStepper } from "@/modules/trips/components/NightsStepper";
import { useUpdateTrip } from "@/modules/trips/hooks/useTrips";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";
import { COMMON_CURRENCIES } from "@/modules/trips/utils/money";
import { addTown, changeTown, moveTrip, nightsIn, removeTown, setNights, type TripShape } from "@/modules/trips/utils/trip-edit";
import { tripToFormValues } from "@/modules/trips/utils/trip-form.utils";
import type { TripFormValues } from "@/modules/trips/validators/trip.validator";
import { listWords, spanWords } from "@/utils/words";
import { usePlan } from "../usePlan";

const PACE = { Relaxed: "Easy", Balanced: "Balanced", "Fast Paced": "Packed" } as const;
const WAYS: Record<TripFormValues["transportationMode"], [string, IconName]> = { Cab: ["Cabs", "cab"], "Self Drive": ["Own car", "key"], Bike: ["Scooter", "move"], Walking: ["Walking", "walk"], "Public Transport": ["Bus and metro", "route"] };
const SPENDING = { budget: "Careful", moderate: "Comfortable", luxury: "Treat ourselves" } as const;
const STATUS = { draft: "Still planning", active: "Going", completed: "Done", archived: "Put away" } as const;

type Form = Omit<TripFormValues, "legs" | "transfers"> & TripShape;

function formOf(values: TripFormValues): Form {
  const legs = [...((values.legs ?? []) as TripLeg[])].sort((a, b) => a.order - b.order).map((l) => ({ ...l, startDate: l.startDate.slice(0, 10), endDate: l.endDate.slice(0, 10), arrivalTime: l.arrivalTime || undefined, departureTime: l.departureTime || undefined }));
  return { ...values, legs, transfers: (values.transfers ?? []) as TripShape["transfers"] };
}

/** What the days are worked out from: when this changes, the plan may not fit any more. */
const planKey = (f: Form): string =>
  JSON.stringify([f.startDate, f.endDate, f.dailyStartTime, f.dailyEndTime, f.transportationMode, f.travelStyle, f.useFlexibleSchedule, f.legs.map((l) => [l.id, l.baseCity, l.startDate, l.endDate, l.arrivalTime, l.departureTime, l.dayTrips?.map((d) => [d.name, d.date])])]);

const lines = (text: string): string[] => text.split("\n").map((l) => l.trim()).filter(Boolean);

/** Dates, towns, pace and the rest. Nothing is saved until you press Save, and the plan is only
 * made again if you say so. */
export function SettingsSheet() {
  const { trip, canEdit, days, act, openSheet } = usePlan();
  const say = useSay();
  const update = useUpdateTrip(trip.id);
  const [was] = useState(() => formOf(tripToFormValues(trip)));
  const [form, setForm] = useState(was);
  const [must, setMust] = useState(() => was.mustVisitPlaces.join("\n"));
  const [skip, setSkip] = useState(() => was.excludedPlaces.join("\n"));
  const [lost, setLost] = useState<string[]>([]);
  const [asking, setAsking] = useState<"leave" | "plan" | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const shape = (next: TripShape) => setForm((f) => ({ ...f, startDate: next.startDate, endDate: next.endDate, legs: next.legs, transfers: next.transfers }));
  const body = (): Form => ({ ...form, title: form.title.trim(), mustVisitPlaces: lines(must), excludedPlaces: lines(skip) });
  const changed = JSON.stringify(body()) !== JSON.stringify(was);
  const close = () => openSheet(null);

  const save = async () => {
    if (form.title.trim().length < 2) return say("Give the trip a name first", { tone: "bad" });
    if (form.legs.some((l) => l.endDate < l.startDate) || form.endDate < form.startDate) return say("A town can’t end before it starts", { tone: "bad" });
    setSaving(true);
    try {
      await update.mutateAsync(body() as unknown as Record<string, unknown>);
      if (days.length > 0 && planKey(form) !== planKey(was)) setAsking("plan");
      else {
        close();
        say("Saved");
      }
    } catch (err) {
      say(getApiErrorMessage(err), { tone: "bad" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Sheet
        isOpen
        onClose={() => (changed && canEdit && !saving && asking !== "plan" ? setAsking("leave") : close())}
        title="Trip settings"
        sub={canEdit ? "Nothing changes until you save" : "Only people who can edit the trip can change these"}
        width={520}
        footer={
          canEdit ? (
            <Button size="lg" w="full" isLoading={saving} isDisabled={!changed} onClick={() => void save()}>
              Save
            </Button>
          ) : undefined
        }
      >
        <Box as="fieldset" disabled={!canEdit} border={0} p={0} m={0} minW={0}>
          <Grid gap="18px">
            <FormControl>
              <FormLabel>Name</FormLabel>
              <Input size="lg" value={form.title} maxLength={120} onChange={(e) => set("title", e.target.value)} />
            </FormControl>

            <Towns form={form} canEdit={canEdit} onChange={shape} onLost={(names) => setLost((l) => [...new Set([...l, ...names])])} />
            {lost.length > 0 && (
              <Note tone="warn" icon="bed">
                {listWords(lost)} no longer {lost.length === 1 ? "fits" : "fit"} these dates and {lost.length === 1 ? "comes" : "come"} off the trip when you save.
              </Note>
            )}
            {form.startDate !== was.startDate && trip.bookings.length > 0 && <Sub>Bookings keep their own dates, so check them after.</Sub>}

            <Pick label="Pace" options={PACE} value={form.travelStyle} onPick={(v) => set("travelStyle", v)} />
            <SimpleGrid columns={2} spacing="10px">
              <FormControl>
                <FormLabel>Days start at</FormLabel>
                <Input size="lg" type="time" value={form.dailyStartTime} onChange={(e) => set("dailyStartTime", e.target.value || was.dailyStartTime)} />
              </FormControl>
              <FormControl>
                <FormLabel>Home by</FormLabel>
                <Input size="lg" type="time" value={form.dailyEndTime} onChange={(e) => set("dailyEndTime", e.target.value || was.dailyEndTime)} />
              </FormControl>
            </SimpleGrid>
            <FormControl display="flex" alignItems="center" gap="12px">
              <Switch id="flexible" isChecked={form.useFlexibleSchedule} onChange={(e) => set("useFlexibleSchedule", e.target.checked)} />
              <FormLabel htmlFor="flexible" mb={0} fontWeight={600}>
                Go to each place at its best time of day
              </FormLabel>
            </FormControl>

            <FormControl as="fieldset">
              <FormLabel as="legend">Getting around</FormLabel>
              <Wrap spacing="8px">
                {(Object.keys(WAYS) as (keyof typeof WAYS)[]).map((k) => (
                  <Chip key={k} icon={WAYS[k][1]} on={form.transportationMode === k} isDisabled={!canEdit} onClick={() => set("transportationMode", k)}>
                    {WAYS[k][0]}
                  </Chip>
                ))}
              </Wrap>
            </FormControl>

            <Pick label="Spending" options={SPENDING} value={form.budgetLevel} onPick={(v) => set("budgetLevel", v)} />
            <Grid templateColumns="minmax(0,1fr) 112px" gap="10px">
              <FormControl>
                <FormLabel>Budget for the trip</FormLabel>
                <Input
                  size="lg"
                  inputMode="decimal"
                  placeholder="Optional"
                  value={form.budgetAmount === undefined || form.budgetAmount === null ? "" : String(form.budgetAmount)}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, "");
                    set("budgetAmount", digits === "" ? (was.budgetAmount ? 0 : undefined) : Number(digits));
                  }}
                />
              </FormControl>
              <FormControl>
                <FormLabel>In</FormLabel>
                <Select size="lg" value={form.currency} onChange={(e) => set("currency", e.target.value)}>
                  {[...new Set([was.currency || "INR", ...COMMON_CURRENCIES])].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <FormControl as="fieldset">
              <FormLabel as="legend">You all love</FormLabel>
              <Wrap spacing="8px">
                {INTEREST_CATEGORIES.map((x) => {
                  const on = form.interests.includes(x);
                  return (
                    <Chip key={x} on={on} isDisabled={!canEdit} onClick={() => set("interests", on ? form.interests.filter((i) => i !== x) : [...form.interests, x])}>
                      {x}
                    </Chip>
                  );
                })}
              </Wrap>
            </FormControl>

            <Lines label="Must do" value={must} onChange={setMust} />
            <Lines label="Skip" value={skip} onChange={setSkip} />
            <FormControl>
              <FormLabel>Notes</FormLabel>
              <Textarea rows={3} placeholder="Anything the plan should know" value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
            </FormControl>

            <Pick label="Where it’s at" options={STATUS} value={form.status} onPick={(v) => set("status", v)} />
          </Grid>
        </Box>
      </Sheet>

      <ConfirmDialog isOpen={asking === "leave"} onClose={() => setAsking(null)} onConfirm={close} title="Leave without saving?" description="What you changed here will be lost." confirmLabel="Leave" cancelLabel="Stay" isDestructive />
      <ConfirmDialog
        isOpen={asking === "plan"}
        onClose={() => {
          close();
          say("Saved");
        }}
        onConfirm={() => {
          close();
          void act({ action: "generate" }, { said: "Your new plan is ready" });
        }}
        title="Plan the days again?"
        description="Your changes are saved, but the day by day plan was made for the old ones. Pinned stops and what you added yourself stay."
        confirmLabel="Plan again"
        cancelLabel="Keep mine"
      />
    </>
  );
}

function Pick<K extends string>({ label, options, value, onPick }: { label: string; options: Record<K, string>; value: K | undefined; onPick: (k: K) => void }) {
  const { canEdit } = usePlan();
  return (
    <FormControl as="fieldset">
      <FormLabel as="legend">{label}</FormLabel>
      <Wrap spacing="8px">
        {(Object.keys(options) as K[]).map((k) => (
          <Chip key={k} on={value === k} isDisabled={!canEdit} onClick={() => onPick(k)}>
            {options[k]}
          </Chip>
        ))}
      </Wrap>
    </FormControl>
  );
}

const Lines = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
  <FormControl>
    <FormLabel>{label}</FormLabel>
    <Textarea rows={2} placeholder="One on each line" value={value} onChange={(e) => onChange(e.target.value)} />
  </FormControl>
);

/** When the trip starts, and the towns with their nights. */
function Towns({ form, canEdit, onChange, onLost }: { form: Form; canEdit: boolean; onChange: (next: TripShape) => void; onLost: (names: string[]) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [town, setTown] = useState<CityValue | null>(null);
  const { legs } = form;

  // Trips from before towns existed have dates only.
  if (legs.length === 0)
    return (
      <SimpleGrid columns={2} spacing="10px">
        <FormControl>
          <FormLabel>From</FormLabel>
          <Input size="lg" type="date" value={form.startDate} onChange={(e) => e.target.value && onChange({ ...form, startDate: e.target.value, endDate: form.endDate < e.target.value ? e.target.value : form.endDate })} />
        </FormControl>
        <FormControl>
          <FormLabel>To</FormLabel>
          <Input size="lg" type="date" min={form.startDate} value={form.endDate} onChange={(e) => e.target.value && onChange({ ...form, endDate: e.target.value })} />
        </FormControl>
      </SimpleGrid>
    );

  return (
    <Box as="section" aria-label="Dates and towns">
      <FormControl>
        <FormLabel>Starts on</FormLabel>
        <Input size="lg" type="date" value={form.startDate} onChange={(e) => e.target.value && onChange(moveTrip(form, e.target.value))} />
        <FormHelperText>{spanWords(form.startDate, form.endDate)}. Everything in the trip moves along.</FormHelperText>
      </FormControl>
      <Grid gap="10px" mt="14px">
        {legs.map((leg, i) => {
          const nights = nightsIn(legs, i);
          const open = editing === leg.id;
          const name = leg.name || leg.baseCity;
          const outs = leg.dayTrips?.length ? leg.dayTrips : leg.dayTripAreas.map((n, k) => ({ id: `area-${k}`, name: n }));
          const change = (fields: Partial<TripLeg>) => onChange(changeTown(form, i, fields));
          const setN = (n: number) => {
            const next = setNights(form, i, n);
            onChange(next.trip);
            if (next.lost.length) onLost(next.lost);
          };
          return (
            <Card key={leg.id} borderRadius="18px" px="14px" py="10px">
              <Flex align="center" gap="6px" flexWrap="wrap">
                <Box flex="1 1 140px" minW={0}>
                  <Title as="h3" size={16}>
                    {name}
                  </Title>
                  <Sub>
                    {spanWords(leg.startDate, leg.endDate)}
                    {outs.length > 0 && `, day out to ${listWords(outs.map((d) => d.name).filter(Boolean))}`}
                  </Sub>
                </Box>
                <NightsStepper name={name} nights={nights} min={legs.length === 1 ? 0 : 1} readOnly={!canEdit} onChange={setN} />
              </Flex>
              {canEdit && (
                <Button variant="link" size="sm" fontSize="13px" minH="32px" aria-expanded={open} onClick={() => setEditing(open ? null : leg.id)}>
                  {open ? "Done" : "Times, day trips and more"}
                </Button>
              )}
              <Collapse in={open} animateOpacity unmountOnExit>
                <Grid gap="12px" pt="10px" pb="6px">
                  <SimpleGrid columns={2} spacing="10px">
                    <FormControl>
                      <FormLabel>Called</FormLabel>
                      <Input value={leg.name} onChange={(e) => change({ name: e.target.value })} />
                    </FormControl>
                    <FormControl>
                      <FormLabel>Town</FormLabel>
                      <CityInput
                        value={{ city: leg.baseCity, state: leg.state, country: leg.country }}
                        onChange={(v) => change({ baseCity: v.city, ...(v.country ? { country: v.country, state: v.state } : {}) })}
                      />
                    </FormControl>
                    <FormControl>
                      <FormLabel>First day</FormLabel>
                      <Input type="date" value={leg.startDate} onChange={(e) => e.target.value && change({ startDate: e.target.value })} />
                    </FormControl>
                    <FormControl isInvalid={leg.endDate < leg.startDate}>
                      <FormLabel>Last day</FormLabel>
                      <Input type="date" min={leg.startDate} value={leg.endDate} onChange={(e) => e.target.value && change({ endDate: e.target.value })} />
                    </FormControl>
                    <FormControl>
                      <FormLabel>Get there at</FormLabel>
                      <Input type="time" value={leg.arrivalTime ?? ""} onChange={(e) => change({ arrivalTime: e.target.value || undefined })} />
                    </FormControl>
                    <FormControl>
                      <FormLabel>Leave at</FormLabel>
                      <Input type="time" value={leg.departureTime ?? ""} onChange={(e) => change({ departureTime: e.target.value || undefined })} />
                    </FormControl>
                  </SimpleGrid>
                  <Box>
                    <FormLabel as="div">Day trips from {name}</FormLabel>
                    <DayTripsEditor value={outs} onChange={(next) => change({ dayTrips: next, dayTripAreas: next.map((d) => d.name).filter(Boolean) })} startDate={leg.startDate} endDate={leg.endDate} country={leg.country} />
                  </Box>
                  {legs.length > 1 && (
                    <Btn variant="danger" size="sm" icon="close" justifySelf="start" onClick={() => onChange(removeTown(form, i))}>
                      Take {name} out of the trip
                    </Btn>
                  )}
                </Grid>
              </Collapse>
            </Card>
          );
        })}
        {canEdit &&
          (town ? (
            <Card borderRadius="18px" p="14px">
              <FormControl>
                <FormLabel>Where to next?</FormLabel>
                <CityInput value={town} onChange={setTown} autoFocus placeholder="Search a town" />
              </FormControl>
              {town.city.trim().length > 1 && !town.country && (
                <FormControl mt="10px">
                  <FormLabel>Country</FormLabel>
                  <Input value={town.country} onChange={(e) => setTown({ ...town, country: e.target.value })} />
                </FormControl>
              )}
              <Flex gap="8px" mt="12px">
                <Button
                  isDisabled={town.city.trim().length < 2 || (town.country || form.destinationCountry).length < 2}
                  onClick={() => {
                    onChange(addTown(form, { name: town.city.trim(), state: town.state, country: town.country || form.destinationCountry }));
                    setTown(null);
                  }}
                >
                  Add it, two nights
                </Button>
                <Button variant="ghost" onClick={() => setTown(null)}>
                  Not now
                </Button>
              </Flex>
            </Card>
          ) : (
            <Btn variant="secondary" size="lg" icon="plus" onClick={() => setTown({ city: "", country: "" })}>
              Add a town
            </Btn>
          ))}
      </Grid>
    </Box>
  );
}
