import { Box, Flex, Grid, Spinner, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { TIcon, type IconName } from "@/components/ui/icons";
import { Btn, Card, Disc, LinkRow, Sub, Title } from "@/components/ui/kit";
import { getUncoveredNights } from "@/modules/trips/utils/stay.utils";
import { listWords, plural } from "@/utils/words";
import { usePlan } from "./usePlan";

/** A trip with no days planned: one button makes the plan, and says what it's doing meanwhile. */
export function NoPlanYet() {
  const { canEdit, legs, act, planning, goTo } = usePlan();
  const picked = legs.reduce((n, l) => n + l.selectedPlaceIds.length, 0);
  const empty = legs.filter((l) => l.selectedPlaceIds.length === 0);
  const nights = legs.reduce((n, l) => n + getUncoveredNights(l).length, 0);
  return (
    <Grid templateColumns={{ base: "minmax(0,1fr)", lg: "minmax(0,1.2fr) minmax(320px,1fr)" }} gap="22px" alignItems="stretch">
      <Flex direction="column" justify="center" align="flex-start" gap="14px" minH={{ base: "320px", lg: "420px" }} p={{ base: "24px", md: "44px" }} borderRadius="30px" bg="hero" color="onHero">
        {planning ? (
          <PlanningSteps />
        ) : (
          <>
            <Title as="h1" size={34} fontSize={{ base: "28px", md: "38px" }}>
              Ready when you are
            </Title>
            <Text fontSize="16px" lineHeight={1.5} maxW="56ch">
              {canEdit
                ? "Trippin groups places that are close together, gets you there while they’re open, and keeps a good spot for every sunset. You can change all of it."
                : "Nobody has planned the days yet. They’ll show up here."}
            </Text>
            {canEdit && (
              <Btn variant="sunny" size="xl" icon="spark" mt="6px" onClick={() => void act({ action: "generate" }, { said: "Your trip is ready" })}>
                Plan my trip
              </Btn>
            )}
          </>
        )}
      </Flex>
      <Card p="14px" display="flex" flexDirection="column" justifyContent="center">
        <Title as="h2" size={20} px="12px" pb="6px">
          It’s better with these
        </Title>
        <Step
          icon="pin"
          done={picked > 0 && empty.length === 0}
          title={picked === 0 ? "Pick the places you want" : plural(picked, "place") + " picked"}
          sub={picked === 0 ? "Leave it and Trippin picks well-known ones for you" : empty.length > 0 ? `Nothing picked in ${listWords(empty.map((l) => l.name || l.baseCity))} yet` : "They all get looked at first"}
          onClick={() => goTo("places", undefined, empty[0]?.id)}
        />
        <Step
          icon="bed"
          done={nights === 0}
          title={nights === 0 ? "Every night has a bed" : `${plural(nights, "night")} without a bed`}
          sub={nights === 0 ? "Days start and end there" : "Add where you stay and the days start from there"}
          onClick={() => goTo("booked", "stays")}
        />
        <Step icon="ticket" title="Flights and trains" sub="Add them and the first and last day fit around them" onClick={() => goTo("booked", "rides")} />
      </Card>
    </Grid>
  );
}

const Step = ({ icon, done, title, sub, onClick }: { icon: IconName; done?: boolean; title: string; sub: string; onClick: () => void }) => (
  <Flex align="center">
    <Disc icon={done ? "check" : icon} bg={done ? "goodSoft" : "sunk"} color={done ? "good" : "ac"} />
    <LinkRow title={title} sub={sub} onClick={onClick} />
  </Flex>
);

const STEPS = ["Grouping places that are close together", "Checking what is open, and when", "Saving a good spot for every sunset", "Leaving time to eat and do nothing"];

/** What the planner does, one line lighting up after the other. The last stays lit until it's done:
 * nobody knows how long it takes, so it doesn't pretend to. */
export function PlanningSteps() {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setAt((n) => Math.min(n + 1, STEPS.length - 1)), 2600);
    return () => window.clearInterval(t);
  }, []);
  return (
    <Box role="status">
      <Title as="h1" size={28} mb="14px">
        Putting your days together
      </Title>
      {STEPS.map((s, i) => (
        <Flex key={s} align="center" gap="12px" py="7px" opacity={i <= at ? 1 : 0.45} transition="opacity .6s">
          <Flex w="28px" h="28px" borderRadius="full" align="center" justify="center" bg={i < at ? "sun" : "rgba(127,127,127,.28)"} color={i < at ? "#2a0f06" : "inherit"} flexShrink={0}>
            {i < at ? <TIcon name="check" size={16} /> : i === at ? <Spinner size="sm" /> : null}
          </Flex>
          <Text fontWeight={700} fontSize="15px">
            {s}
          </Text>
        </Flex>
      ))}
      <Sub color="inherit" opacity={0.85} mt="12px">
        This can take a minute. You can leave this page, the plan will be here.
      </Sub>
    </Box>
  );
}
