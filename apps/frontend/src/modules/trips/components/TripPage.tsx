import { Box, Button, Flex, Text, useMediaQuery } from "@chakra-ui/react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { BottomBar, NavPills, Page, TopBar, type NavEntry } from "@/components/layout/Bars";
import { TIcon, type IconName } from "@/components/ui/icons";
import { Bones, Btn, Faces, IconBtn, Nothing, Title } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { AskTrippin } from "@/modules/assistant/AskTrippin";
import { PlanProvider } from "@/modules/itinerary/components/trip/PlanProvider";
import { PlanSheets } from "@/modules/itinerary/components/trip/PlanSheets";
import { PlanTab } from "@/modules/itinerary/components/trip/PlanTab";
import { usePlan, type TripTab } from "@/modules/itinerary/components/trip/usePlan";
import { useTripQuery } from "@/modules/trips/hooks/useTrips";
import type { Trip } from "@/modules/trips/types/trip.types";
import { daysBetween, spanWords, todayYmd } from "@/utils/words";
import { Desk, DESK } from "./desk/Desk";
import { BookedTab } from "./tabs/BookedTab";
import { CrewTab } from "./tabs/CrewTab";
import { PackTab } from "./tabs/PackTab";
import { PlacesTab } from "./tabs/PlacesTab";

const TABS: { key: TripTab; label: string; icon: IconName }[] = [
  { key: "plan", label: "Plan", icon: "route" },
  { key: "places", label: "Places", icon: "pin" },
  { key: "booked", label: "Booked", icon: "ticket" },
  { key: "crew", label: "Crew", icon: "crew" },
  { key: "pack", label: "Pack", icon: "bag" },
];

/** Links from before the page had five tabs. */
const OLD_TABS: Record<string, [TripTab, string?]> = {
  stays: ["booked", "stays"],
  bookings: ["booked", "rides"],
  budget: ["booked", "money"],
  food: ["places", "food"],
  guide: ["places", "guide"],
  checklist: ["pack"],
  apps: ["crew", "apps"],
};

/** "23 to 28 January, 23 days to go". */
function whenWords(trip: Trip): string {
  const today = todayYmd();
  const from = trip.startDate.slice(0, 10);
  const to = trip.endDate.slice(0, 10);
  const left = daysBetween(today, from);
  const now = left > 1 ? `${left} days to go` : left === 1 ? "tomorrow" : today <= to ? `day ${1 - left} of ${daysBetween(from, to) + 1}` : "";
  return [spanWords(from, to), now].filter(Boolean).join(", ");
}

/** One trip: the plan, the places, what's booked, who's coming and what to pack. On a laptop all of
 * it is one screen; on phones and tablets it has tabs. */
export function TripPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: trip, isLoading, error, refetch } = useTripQuery(id);

  const [desk] = useMediaQuery(DESK, { ssr: false });

  const asked = params.get("tab") ?? "plan";
  const old = OLD_TABS[asked];
  const tab: TripTab = old?.[0] ?? TABS.find((t) => t.key === asked)?.key ?? "plan";
  const view = params.get("view") ?? old?.[1] ?? null;
  const city = params.get("city");
  const day = Number(params.get("day")) || null;

  useEffect(() => {
    if (!trip) return;
    const was = document.title;
    document.title = `${trip.title}, Trippin`;
    return () => {
      document.title = was;
    };
  }, [trip]);

  const goTo = (next: TripTab, nextView?: string, nextCity?: string) => {
    const to = new URLSearchParams();
    // On the desk the open day stays open beside whatever you look at.
    if (next !== "plan" || desk) to.set("tab", next);
    if (desk && day) to.set("day", String(day));
    if (nextView) to.set("view", nextView);
    if (nextCity ?? city) to.set("city", (nextCity ?? city)!);
    setParams(to);
    window.scrollTo({ top: 0 });
  };
  const openDay = (n: number | null) => {
    const to = new URLSearchParams(desk ? params : undefined);
    to.delete("day");
    // Choosing places leaves little room for a day: opening one goes back to the days.
    if (desk && n && tab !== "booked" && tab !== "pack") {
      to.set("tab", "plan");
      to.delete("view");
    }
    if (n) to.set("day", String(n));
    setParams(to, { replace: tab === "plan" });
  };

  const nav: NavEntry[] = TABS.map((t) => ({ ...t, on: t.key === tab, onClick: () => goTo(t.key) }));

  if (!trip)
    return (
      <>
        <TopBar>
          <NavPills label="Trip" items={nav} />
        </TopBar>
        <Page>
          {isLoading ? (
            <Bones rows={4} h={120} />
          ) : (
            <Nothing
              icon="route"
              title="Can’t open this trip"
              action={
                <Flex gap="8px">
                  <Btn onClick={() => void refetch()}>Try again</Btn>
                  <Btn as={Link} to="/dashboard" variant="secondary">
                    All trips
                  </Btn>
                </Flex>
              }
            >
              {error ? getApiErrorMessage(error) : "It may have been deleted, or you’re not on it any more."}
            </Nothing>
          )}
        </Page>
      </>
    );

  if (desk)
    return (
      <PlanProvider trip={trip} goTo={goTo} openDay={openDay}>
        <Desk tab={params.get("tab") ? tab : day ? "plan" : null} view={view} city={city} day={day} when={whenWords(trip)} />
      </PlanProvider>
    );

  return (
    <PlanProvider trip={trip} goTo={goTo} openDay={openDay}>
      <TripBar nav={nav} />
      <Page>
        <Kept name="plan" tab={tab}>
          <PlanTab dayNumber={day} />
        </Kept>
        <Kept name="places" tab={tab}>
          <PlacesTab view={view} city={city} />
        </Kept>
        <Kept name="booked" tab={tab}>
          <BookedTab view={view} />
        </Kept>
        <Kept name="crew" tab={tab}>
          <CrewTab view={view} />
        </Kept>
        <Kept name="pack" tab={tab}>
          <PackTab />
        </Kept>
      </Page>
      <BottomBar label="Trip" items={nav} />
      <AskTrippin day={tab === "plan" ? day : null} tab={tab} />
      <PlanSheets />
    </PlanProvider>
  );
}

/** A tab stays as you left it (searches, half-written comments) once it's been opened. The plan is
 * drawn again: its maps and measurements need to be on the page. */
function Kept({ name, tab, children }: { name: TripTab; tab: TripTab; children: ReactNode }) {
  const [seen, setSeen] = useState(false);
  const on = name === tab;
  if (on && !seen) setSeen(true);
  if (!on && (!seen || name === "plan")) return null;
  return <Box display={on ? "block" : "none"}>{children}</Box>;
}

/** The trip's name, its tabs, undo, and the way to share it. */
function TripBar({ nav }: { nav: NavEntry[] }) {
  const { trip, people, itinerary, canEdit, undo, busy, openSheet, goTo } = usePlan();
  const undoing = canEdit && itinerary?.undoLabel;
  return (
    <TopBar>
      <Box minW={0} flex={{ base: 1, lg: "0 1 auto" }} pl={{ lg: "16px" }} borderLeftWidth={{ base: 0, lg: "1px" }} borderColor="ln">
        <Title as="p" size={17} noOfLines={1}>
          {trip.title}
        </Title>
        <Text fontSize="13px" lineHeight={1.35} color="tx2" noOfLines={1} className="num">
          {whenWords(trip)}
        </Text>
      </Box>
      <NavPills label="Trip" items={nav} />
      <Box flex={{ lg: 1 }} />
      {undoing && (
        <>
          <Btn display={{ base: "none", xl: "inline-flex" }} variant="ghost" icon="undo" isDisabled={busy} title={`Undo: ${undoing}`} onClick={() => void undo()}>
            Undo
          </Btn>
          <IconBtn display={{ base: "inline-flex", xl: "none" }} icon="undo" label={`Undo: ${undoing}`} color="ac" isDisabled={busy} onClick={() => void undo()} />
        </>
      )}
      {people.length > 1 && (
        <Button variant="unstyled" h="44px" display={{ base: "none", xl: "flex" }} alignItems="center" borderRadius="full" aria-label={`The crew, ${people.length} people`} onClick={() => goTo("crew")}>
          <Faces people={people} size={34} />
        </Button>
      )}
      <Btn display={{ base: "none", sm: "inline-flex" }} icon="share" onClick={() => openSheet({ t: "more" })}>
        Share
      </Btn>
      <Button display={{ base: "inline-flex", sm: "none" }} w="44px" minW="44px" h="44px" p={0} aria-label="Share, settings and more" onClick={() => openSheet({ t: "more" })}>
        <TIcon name="share" size={20} />
      </Button>
    </TopBar>
  );
}
