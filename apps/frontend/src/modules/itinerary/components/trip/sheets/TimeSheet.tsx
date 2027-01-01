import { Button, FormControl, FormHelperText, FormLabel, Grid, Input, SimpleGrid } from "@chakra-ui/react";
import { useState } from "react";
import { Sheet } from "@/components/ui/kit";
import { isMeal, isMealSlot, mealLabel } from "@/modules/itinerary/utils/timeline";
import { clock, hhmm, minutesOf, shortName, spell } from "@/utils/words";
import { usePlan } from "../usePlan";

/** "Set a time for Zest": when you get there and leave, and what it costs. The day moves around it. */
export function TimeSheet({ stopId }: { stopId: string }) {
  const { find, act, openSheet, trip } = usePlan();
  const at = find(stopId);
  const [from, setFrom] = useState(at?.stop.arrivalTime ?? "10:00");
  const [to, setTo] = useState(at?.stop.departureTime ?? "11:00");
  const [cost, setCost] = useState(at?.stop.cost ? String(at.stop.cost) : "");
  const [saving, setSaving] = useState<"keep" | "clear" | null>(null);
  const close = () => openSheet(null);
  if (!at) return null;
  const { stop, day } = at;
  const meal = isMeal(stop);
  const a = minutesOf(from);
  const b = minutesOf(to);
  const stay = a === null || b === null ? 0 : b > a ? b - a : b - a + 1440;
  const right = a !== null && b !== null && stay >= 10 && stay <= 720;
  const name = shortName(isMealSlot(stop) ? mealLabel(stop) : stop.placeName);

  /** Arriving later moves leaving with it: how long you stay is the same. */
  const arrive = (value: string) => {
    const next = minutesOf(value);
    if (next !== null && stay > 0) setTo(hhmm(next + stay));
    setFrom(value);
  };

  const save = async (clear: boolean) => {
    setSaving(clear ? "clear" : "keep");
    const amount = cost.trim() === "" ? null : Number(cost);
    const ok = await act(
      meal
        ? { action: "updateMealSlot", dayNumber: day.dayNumber, stopId, arrivalTime: from, departureTime: to }
        : {
            action: "updateStop",
            dayNumber: day.dayNumber,
            stopId,
            fixedStartTime: clear ? null : from,
            durationMinutes: stay,
            ...(amount !== null || stop.cost !== undefined ? { cost: amount } : {}),
          },
      { said: clear ? `${name} can move with the day again` : `${name} is at ${clock(a ?? 0)}. The rest moved to fit.` },
    );
    if (ok) close();
    else setSaving(null);
  };

  return (
    <Sheet
      isOpen
      onClose={close}
      onBack={isMealSlot(stop) ? () => openSheet({ t: "swap", stopId }) : () => openSheet({ t: "stop", stopId })}
      title={`Set a time for ${isMealSlot(stop) ? mealLabel(stop).toLowerCase() : name}`}
      sub="The day moves around it"
      footer={
        <Grid gap="8px">
          <Button size="lg" isLoading={saving === "keep"} isDisabled={!right || !!saving} onClick={() => void save(false)}>
            Keep this time
          </Button>
          {stop.fixedStartTime && !meal && (
            <Button size="lg" variant="secondary" isLoading={saving === "clear"} isDisabled={!!saving} onClick={() => void save(true)}>
              Let it move with the day
            </Button>
          )}
        </Grid>
      }
    >
      <SimpleGrid columns={2} spacing="12px" pt="4px">
        <FormControl>
          <FormLabel>Arrive</FormLabel>
          <Input type="time" size="lg" fontWeight={700} value={from} onChange={(e) => arrive(e.target.value)} />
        </FormControl>
        <FormControl isInvalid={b !== null && !right}>
          <FormLabel>Leave</FormLabel>
          <Input type="time" size="lg" fontWeight={700} value={to} onChange={(e) => setTo(e.target.value)} />
        </FormControl>
      </SimpleGrid>
      <FormControl>
        <FormHelperText mt="8px">{right ? `${spell(stay)} there` : "Stay between 10 minutes and 12 hours"}</FormHelperText>
      </FormControl>
      {!meal && (
        <FormControl mt="16px">
          <FormLabel>What it costs each of you, in {trip.currency || "INR"}</FormLabel>
          <Input inputMode="decimal" value={cost} placeholder="Leave empty if you don’t know" onChange={(e) => setCost(e.target.value.replace(/[^0-9.]/g, ""))} />
        </FormControl>
      )}
    </Sheet>
  );
}
