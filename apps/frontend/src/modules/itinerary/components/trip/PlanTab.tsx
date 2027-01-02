import { Box, Grid } from "@chakra-ui/react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bones, Btn, Note, Nothing } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { useItineraryQuery } from "@/modules/itinerary/hooks/useItinerary";
import { isEditable, isMeal } from "@/modules/itinerary/utils/timeline";
import { buildTripDayPlans } from "@/modules/trips/utils/trip-leg.utils";
import { DayTabs } from "./DayTabs";
import { DayView } from "./DayView";
import { NoPlanYet, PlanningSteps } from "./Planning";
import { usePlan } from "./usePlan";
import { WholeTrip } from "./WholeTrip";

/** The plan: the whole trip, or one day of it. */
export function PlanTab({ dayNumber }: { dayNumber: number | null }) {
  const { trip, days, planning } = usePlan();
  const { isLoading, error, refetch } = useItineraryQuery(trip.id);
  const day = days.find((d) => d.dayNumber === dayNumber) ?? null;
  const planned = days.some((d) => d.stops.some((s) => isEditable(s) && !isMeal(s)));

  // A new day starts at its top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [day?.dayNumber]);

  if (isLoading) return <Bones rows={4} h={110} />;
  if (error)
    return (
      <Nothing icon="wifioff" title="Couldn’t open the plan" action={<Btn onClick={() => void refetch()}>Try again</Btn>}>
        {getApiErrorMessage(error)}
      </Nothing>
    );
  if (!planned) return <NoPlanYet />;

  return (
    <Grid gap={{ base: "12px", md: "14px" }}>
      <Box position={{ lg: day ? "sticky" : "static" }} top="64px" zIndex={7} bg="bg" mt={{ base: "-6px", md: "-10px" }} mx={{ base: "-16px", md: "-28px" }} px={{ base: "16px", md: "28px" }} pt="6px" pb="4px" minW={0}>
        <DayTabs open={day?.dayNumber ?? null} />
      </Box>
      <Notices />
      {planning ? (
        <Box p={{ base: "24px", md: "40px" }} borderRadius="30px" bg="hero" color="onHero">
          <PlanningSteps />
        </Box>
      ) : day ? (
        <DayView key={day.dayNumber} day={day} />
      ) : (
        <WholeTrip />
      )}
    </Grid>
  );
}

/** Things about the trip that change how to read the plan. */
export function Notices() {
  const { trip, days, canEdit, isOwner, hasMapsKey, hasAiKey, act, busy, goTo } = usePlan();
  const stale = useMemo(() => {
    const now = buildTripDayPlans(trip).map((p) => p.date).join();
    return days.length > 0 && now !== "" && now !== days.map((d) => d.date).join();
  }, [trip, days]);
  const key = `trippin.keysNote.${trip.id}`;
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  const hide = () => {
    setSeen(true);
    try {
      localStorage.setItem(key, "1");
    } catch {
      // Storage is off: it shows again next time.
    }
  };
  const missing = canEdit && !seen && (!hasMapsKey || !hasAiKey);
  if (!stale && canEdit && !missing) return null;
  return (
    <Grid gap="8px">
      {stale && (
        <Note tone="warn" icon="cal" action={canEdit && <Btn size="sm" isDisabled={busy} onClick={() => void act({ action: "generate" }, { said: "Your new plan is ready" })}>Plan again</Btn>}>
          The dates or towns changed, and this plan is for the old ones. Planning again keeps what you pinned and what you added yourself.
        </Note>
      )}
      {!canEdit && (
        <Note icon="eye" action={<Btn size="sm" variant="secondary" bg="sf" onClick={() => goTo("crew", "talk")}>Ask to edit</Btn>}>
          You can look around, vote and comment. Changing the plan is for people who can edit it.
        </Note>
      )}
      {missing && (
        <Note
          icon="key"
          action={
            <>
              {isOwner && (
                <Btn as={Link} to="/profile" size="sm" variant="secondary" bg="sf">
                  Add a key
                </Btn>
              )}
              <Btn size="sm" variant="ghost" onClick={hide}>
                Hide
              </Btn>
            </>
          }
        >
          {!hasMapsKey ? "Without a Google Maps key, travel times are estimates and search finds less." : ""} {!hasAiKey ? "Without an AI key, changing the plan in your own words is off." : ""}
          {!isOwner && " The person who made the trip can add one."}
        </Note>
      )}
    </Grid>
  );
}
