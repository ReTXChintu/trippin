import { Box, Button, Flex, Grid, Spinner, Text, Textarea } from "@chakra-ui/react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Bones, Btn, Card, Chip, Nothing, Note, Sub, Tag, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { canEditTrip, isTripOwner } from "@/lib/trip-access";
import type { PlanAnswer } from "@/modules/itinerary/api/itinerary.api";
import {
  useApplyMergedDays,
  useGenerateAiCandidate,
  useItineraryComparisonQuery,
  useKeepAiItinerary,
  useKeepSystemItinerary,
  useUndoItinerary,
} from "@/modules/itinerary/hooks/useItinerary";
import type { ItineraryDay, ItineraryDayWithDistance, OptionalItineraryPlace } from "@/modules/itinerary/types";
import { useTripQuery } from "@/modules/trips/hooks/useTrips";
import { useAuthStore } from "@/store/authStore";
import { listWords } from "@/utils/words";
import { CompareBoard } from "./CompareBoard";
import type { FinalDayState } from "./compare.types";
import { differenceLabels, instructionExamples, roundKm } from "./compare.utils";
import { CompareDay } from "./CompareDay";

const NO_DAYS: ItineraryDayWithDistance[] = [];

/** What you asked the AI for, kept for this visit so a reload doesn't lose it. */
function useWishes(key: string) {
  const read = () => {
    try {
      return sessionStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  };
  const [wishes, setWishes] = useState(read);
  return [
    wishes,
    (text: string) => {
      setWishes(text);
      try {
        sessionStorage.setItem(key, text);
      } catch {
        // Storage is off: it just isn't kept.
      }
    },
  ] as const;
}

/** Your plan beside one the AI made: keep yours, take all of the AI's, or pick day by day. */
export function ComparePage() {
  const { id: tripId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const legId = params.get("legId") ?? undefined;
  return (
    <Compare
      // Another town is another comparison: start it fresh.
      key={legId ?? "all"}
      tripId={tripId}
      legId={legId}
      onLeg={(next) => setParams(next ? { legId: next } : {}, { replace: true })}
    />
  );
}

function Compare({ tripId, legId, onLeg }: { tripId: string; legId?: string; onLeg: (legId?: string) => void }) {
  const navigate = useNavigate();
  const say = useSay();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const { data: trip } = useTripQuery(tripId);
  const query = useItineraryComparisonQuery(tripId, legId);
  const make = useGenerateAiCandidate(tripId);
  const keepMine = useKeepSystemItinerary(tripId);
  const keepAi = useKeepAiItinerary(tripId);
  const merge = useApplyMergedDays(tripId);
  const undo = useUndoItinerary(tripId);

  const [picked, setPicked] = useState<Map<string, FinalDayState>>(new Map());
  const [wishes, setWishes] = useWishes(`trippin.aiInstructions.${tripId}.${legId ?? "all"}`);
  const [wishNote, setWishNote] = useState<string | null>(null);
  const [byHand, setByHand] = useState(false);

  const days = query.data?.currentDays ?? NO_DAYS;
  const ai = query.data?.aiCandidate ?? null;
  const aiByDate = useMemo(() => new Map((ai?.days ?? []).map((d) => [d.date, d])), [ai]);
  const leftOut = useMemo(() => {
    const map = new Map<string, OptionalItineraryPlace>();
    for (const p of [...(query.data?.currentOptionalPlaces ?? []), ...(ai?.optionalPlaces ?? [])]) if (!map.has(p.placeId)) map.set(p.placeId, p);
    return [...map.values()];
  }, [query.data, ai]);

  const back = (
    <Btn as={Link} to={`/trips/${tripId}`} variant="ghost" icon="back" ml="-12px">
      {trip?.title ?? "Back to the trip"}
    </Btn>
  );

  if (query.isLoading)
    return (
      <Grid gap="16px" templateColumns="minmax(0, 1fr)">
        <Box>{back}</Box>
        <Bones rows={3} h={190} />
      </Grid>
    );
  if (!query.data)
    return (
      <Grid gap="16px" templateColumns="minmax(0, 1fr)">
        <Box>{back}</Box>
        <Card>
          <Nothing icon="wifioff" title="Couldn’t load the two plans" action={<Btn isLoading={query.isFetching} onClick={() => void query.refetch()}>Try again</Btn>}>
            Your plan is safe. {getApiErrorMessage(query.error)}
          </Nothing>
        </Card>
      </Grid>
    );

  const legs = [...(trip?.legs ?? [])].sort((a, b) => a.order - b.order);
  const leg = legId ? legs.find((l) => l.id === legId) : undefined;
  const where = leg ? leg.name || leg.baseCity : legs.length === 1 ? legs[0].name || legs[0].baseCity : "the whole trip";
  const showTown = !legId && legs.length > 1;
  const canEdit = trip ? canEditTrip(trip, me) : false;
  const isOwner = trip ? isTripOwner(trip, me) : false;
  const hasAiKey = trip?.ownerApiKeys ? trip.ownerApiKeys.hasAiKey : true;
  const making = make.isPending;
  const saving = keepMine.isPending || keepAi.isPending || merge.isPending;

  const km = (list: ItineraryDayWithDistance[]) => roundKm(list.reduce((sum, d) => sum + (d.distanceKm ?? 0), 0));
  const myKm = km(days);
  const aiKm = ai ? km(ai.days) : 0;

  /** A day you haven't touched is your own. */
  const stateFor = (map: Map<string, FinalDayState>, date: string): FinalDayState | undefined => {
    const mine = days.find((d) => d.date === date);
    return map.get(date) ?? (mine ? { stops: mine.stops, pendingOptional: [], dressCode: mine.dressCode, source: "system" } : undefined);
  };
  const choose = (date: string, side: "system" | "ai") => {
    const from = side === "system" ? days.find((d) => d.date === date) : aiByDate.get(date);
    if (from) setPicked((now) => new Map(now).set(date, { stops: from.stops, pendingOptional: now.get(date)?.pendingOptional ?? [], dressCode: from.dressCode, source: side }));
  };

  // A day that is still yours, with nothing added, has nothing to save.
  const changed = days.filter((d) => {
    const f = picked.get(d.date);
    return f && (f.source !== "system" || f.pendingOptional.length > 0);
  });
  const isEdited = (d: ItineraryDayWithDistance) => picked.get(d.date)?.source === "custom" || (picked.get(d.date)?.pendingOptional.length ?? 0) > 0;
  const dayList = (list: ItineraryDayWithDistance[]) => `${list.length === 1 ? "day" : "days"} ${listWords(list.map((d) => String(d.dayNumber)))}`;
  const aiDays = changed.filter((d) => !isEdited(d));
  const editedDays = changed.filter(isEdited);
  const result = changed.length === 0 ? "So far it’s your plan as it is." : `${[aiDays.length ? `The AI’s ${dayList(aiDays)}` : "", editedDays.length ? `${aiDays.length ? "y" : "Y"}our own mix on ${dayList(editedDays)}` : ""].filter(Boolean).join(", ")}${changed.length < days.length ? ", the rest yours" : ""}.`;

  const fail = (error: unknown) => say(getApiErrorMessage(error), { tone: "bad" });

  const makePlan = async () => {
    try {
      const answer = await make.mutateAsync({ legId, instructions: wishes });
      setPicked(new Map());
      setWishNote(answer.instructionNote ?? null);
      say(ai ? "A new AI plan is here" : "The AI’s plan is ready. Pick the days you like");
    } catch (error) {
      fail(error);
    }
  };

  /** Back to the trip with the new plan, and a way to take it back. */
  const finish = async (work: Promise<PlanAnswer>, said: string) => {
    try {
      const answer = await work;
      navigate(`/trips/${tripId}`);
      say(said, {
        undo: answer.itinerary?.undoLabel
          ? () =>
              undo.mutateAsync().then(
                () => say("Back as it was", { icon: "undo" }),
                fail,
              )
          : undefined,
      });
    } catch (error) {
      fail(error);
    }
  };

  const saveMix = () => {
    const merged: ItineraryDay[] = [];
    const newlyScheduledFromOptional: { date: string; placeId: string }[] = [];
    for (const d of changed) {
      const f = picked.get(d.date)!;
      merged.push({
        dayNumber: d.dayNumber,
        date: d.date,
        legId: d.legId,
        legName: d.legName,
        dayType: d.dayType,
        transferLabel: d.transferLabel,
        dressCode: f.dressCode,
        stops: f.stops.map((s, i) => ({ ...s, sequence: i + 1 })),
      });
      for (const p of f.pendingOptional) newlyScheduledFromOptional.push({ date: d.date, placeId: p.placeId });
    }
    void finish(merge.mutateAsync({ legId, days: merged, newlyScheduledFromOptional }), "Your plan has the days you picked");
  };

  const names = days.flatMap((d) => d.stops).filter((s) => s.placeId && !["meal", "transfer", "return"].includes(s.stopType ?? "")).map((s) => s.placeName);
  const wishBox = canEdit && hasAiKey && !making && (
    <Card p="16px">
      <Title as="h2" size={18}>
        {ai ? "Ask for a different one" : "Ask the AI for its own plan"}
      </Title>
      <Sub mt="3px">Say what matters, or leave it empty. Places you tie to a day stay on that day.</Sub>
      <Textarea
        mt="12px"
        rows={2}
        maxLength={1000}
        value={wishes}
        isDisabled={saving}
        aria-label="What matters for this plan"
        placeholder="Museums in the mornings, and no early start on the last day"
        onChange={(e) => setWishes(e.target.value)}
      />
      <Flex mt="12px" gap="12px" align="center" wrap="wrap">
        <Flex wrap="wrap" gap="8px" flex="1 1 260px" minW={0}>
          {instructionExamples(names).map((x) => (
            <Chip key={x} isDisabled={saving} maxW="100%" onClick={() => setWishes(wishes.trim() ? `${wishes.trim().replace(/[.;,]?$/, ".")} ${x}` : x)}>
              <Text as="span" noOfLines={1}>
                {x}
              </Text>
            </Chip>
          ))}
        </Flex>
        <Btn icon="spark" variant={ai ? "secondary" : "primary"} isDisabled={saving} onClick={() => void makePlan()}>
          {ai ? "Make another" : "Make an AI plan"}
        </Btn>
      </Flex>
    </Card>
  );

  return (
    <Grid gap="16px" templateColumns="minmax(0, 1fr)">
      <Box>
        {back}
        <Title as="h1" size={28} mt="2px">
          Yours beside the AI’s
        </Title>
        <Sub mt="4px" fontSize="14px">
          A second plan for {where}, made by AI. Take the days you like. Nothing changes until you save.
        </Sub>
      </Box>

      {legs.length > 1 && (
        <Flex role="group" aria-label="Which part of the trip" gap="8px" overflowX="auto" mx={{ base: "-16px", md: 0 }} px={{ base: "16px", md: "2px" }} py="2px" sx={{ scrollbarWidth: "none" }}>
          <Chip on={!legId} isDisabled={making || saving} onClick={() => onLeg()}>
            Whole trip
          </Chip>
          {legs.map((l) => (
            <Chip key={l.id} on={l.id === legId} isDisabled={making || saving} onClick={() => onLeg(l.id)}>
              {l.name || l.baseCity}
            </Chip>
          ))}
        </Flex>
      )}

      {trip && !canEdit && <Note icon="eye">You’re just looking. Someone who can edit the trip can change the plan.</Note>}
      {days.length === 0 && (
        <Card>
          <Nothing icon="cal" title="No days planned yet" action={<Btn as={Link} to={`/trips/${tripId}`}>Go to the plan</Btn>}>
            Make the day by day plan first. Then you can see what the AI would do.
          </Nothing>
        </Card>
      )}

      {days.length > 0 && canEdit && !hasAiKey && (
        <Note icon="spark" action={isOwner ? <Btn as={Link} to="/profile" size="sm">Add a key</Btn> : undefined}>
          {isOwner ? "This needs an AI key. Add yours in Settings and it works here." : "This is off until the person who made the trip adds an AI key."}
        </Note>
      )}
      {making && (
        <Card p="20px" role="status">
          <Flex align="center" gap="14px">
            <Spinner color="ac" flexShrink={0} />
            <Box>
              <Text fontWeight={700}>Making a plan for {where}</Text>
              <Sub>This can take a minute. Yours stays as it is.</Sub>
            </Box>
          </Flex>
        </Card>
      )}
      {days.length > 0 && wishBox}
      {wishNote && ai && !making && (
        <Note icon="spark">
          <b>What it did with your wishes.</b> {wishNote}
        </Note>
      )}

      {days.length > 0 && (
        <>
          {ai && !making && (
            <Flex gap="8px" wrap="wrap">
              <Tag>Yours, {myKm} km in all</Tag>
              <Tag tone={aiKm < myKm ? "good" : "plain"}>The AI’s, {aiKm} km in all</Tag>
            </Flex>
          )}
          <Grid gap="14px" templateColumns={{ base: "minmax(0, 1fr)", "2xl": ai ? "repeat(2, minmax(0, 1fr))" : "repeat(3, minmax(0, 1fr))", xl: ai ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))" }}>
            {days.map((d) => {
              const other = aiByDate.get(d.date);
              return (
                <CompareDay
                  key={d.date}
                  mine={d}
                  ai={ai && !making ? (other ?? null) : undefined}
                  choice={isEdited(d) ? null : ((picked.get(d.date)?.source as "system" | "ai" | undefined) ?? "system")}
                  differences={other ? differenceLabels(d, other) : []}
                  showTown={showTown}
                  onChoose={canEdit && !saving ? (side) => choose(d.date, side) : undefined}
                />
              );
            })}
          </Grid>
        </>
      )}

      {ai && !making && (
        <Box>
          <Btn variant="secondary" icon={byHand ? "up" : "down"} aria-expanded={byHand} onClick={() => setByHand(!byHand)}>
            {byHand ? "Hide the board" : "Mix the days by hand"}
          </Btn>
          {byHand && (
            <Box mt="14px">
              <CompareBoard currentDays={days} aiByDate={aiByDate} optionalPlaces={leftOut} stateFor={stateFor} finalByDate={picked} setFinalByDate={setPicked} showCity={showTown} readOnly={!canEdit || saving} />
            </Box>
          )}
        </Box>
      )}

      {ai && canEdit && !making && (
        <Flex
          position="sticky"
          bottom={{ base: "calc(76px + env(safe-area-inset-bottom))", lg: "16px" }}
          zIndex={5}
          align="center"
          gap="10px 14px"
          wrap="wrap"
          p="12px 14px"
          bg="sf"
          borderWidth="1px"
          borderColor="ln"
          borderRadius="xl"
          boxShadow="ds2"
        >
          <Text flex="1 1 220px" fontSize="13.5px" fontWeight={600} aria-live="polite">
            {result}
          </Text>
          <Flex gap="8px" wrap="wrap" flex={{ base: "1 1 100%", md: "0 0 auto" }}>
            <Button variant="secondary" flex={{ base: "1 1 auto", md: "none" }} isLoading={keepMine.isPending} isDisabled={saving} onClick={() => void finish(keepMine.mutateAsync(legId), "Kept your plan")}>
              Keep mine
            </Button>
            <Button variant="secondary" flex={{ base: "1 1 auto", md: "none" }} isLoading={keepAi.isPending} isDisabled={saving} onClick={() => void finish(keepAi.mutateAsync(legId), "You’re on the AI’s plan now")}>
              Take all of the AI’s
            </Button>
            <Button flex={{ base: "1 1 100%", sm: "1 1 auto", md: "none" }} isLoading={merge.isPending} isDisabled={saving || changed.length === 0} onClick={saveMix}>
              Save the days I picked
            </Button>
          </Flex>
        </Flex>
      )}
    </Grid>
  );
}
