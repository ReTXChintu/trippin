import { Box, Grid, Text } from "@chakra-ui/react";
import { useState } from "react";
import { Btn, Card, DayDisc, Disc, Sub, Title } from "@/components/ui/kit";
import type { PlanCheck } from "@/modules/itinerary/types";
import { usePlan } from "./usePlan";

/** What's worth fixing in the plan, each with a fix the server has already tried. */
export function Checks() {
  const { review, canEdit, act, find, openStop, openDay, goTo, busy } = usePlan();
  const [all, setAll] = useState(false);
  const [fixing, setFixing] = useState<string | null>(null);
  // A plan the server hasn't looked at has no opinion on it: say nothing rather than "it works".
  if (!review || (review.checks.length === 0 && review.days.length === 0)) return null;
  const { checks } = review;

  if (checks.length === 0)
    return (
      <Card display="flex" alignItems="center" gap="12px" px="14px" py="10px" w="fit-content" maxW="full">
        <Disc icon="check" size={36} bg="goodSoft" color="good" />
        <Box>
          <Title as="h2" size={16}>
            This plan works
          </Title>
          <Sub>Every place is open when you arrive</Sub>
        </Box>
      </Card>
    );

  const shown = all || checks.length <= 4 ? checks : checks.slice(0, 4);
  const fix = async (c: PlanCheck) => {
    const { label: _label, screen, ...body } = c.fix!;
    if (body.action === "open") return goTo("booked", screen === "bookings" ? "rides" : "stays");
    setFixing(c.id);
    await act(body);
    setFixing(null);
  };
  const open = (c: PlanCheck) => {
    const at = c.stopId ? find(c.stopId) : undefined;
    if (at) openStop(at.stop);
    else if (c.dayNumber) openDay(c.dayNumber);
  };

  return (
    <Box as="section" aria-label={`${checks.length} ${checks.length === 1 ? "thing" : "things"} to look at`}>
      <Grid templateColumns="repeat(auto-fit, minmax(min(290px, 100%), 1fr))" gap="12px">
        {shown.map((c) => (
          <Card key={c.id} display="flex" alignItems="center" gap="10px" px="12px" py="10px" animation="t-rise .35s both">
            {c.dayNumber ? <DayDisc day={c.dayNumber} /> : <Disc icon={c.level === "note" ? "note" : "warn"} size={28} bg={c.level === "note" ? "sunk" : "warnSoft"} color={c.level === "note" ? "tx2" : "warn"} />}
            <Box
              flex={1}
              minW={0}
              as={c.dayNumber ? "button" : "div"}
              {...(c.dayNumber ? { type: "button", onClick: () => open(c) } : {})}
              textAlign="left"
              borderRadius="8px"
              _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "3px" }}
            >
              <Text fontWeight={700} fontSize="13.5px" lineHeight={1.25}>
                {c.title}
              </Text>
              {c.detail && <Sub fontSize="12.5px">{c.detail}</Sub>}
            </Box>
            {c.fix && canEdit && (
              <Btn size="sm" variant="secondary" whiteSpace="normal" h="auto" minH="40px" py="6px" px="12px" maxW="118px" lineHeight={1.2} isLoading={fixing === c.id} isDisabled={busy} onClick={() => void fix(c)}>
                {c.fix.label}
              </Btn>
            )}
          </Card>
        ))}
      </Grid>
      {shown.length < checks.length && (
        <Btn variant="ghost" size="sm" mt="6px" onClick={() => setAll(true)}>
          Show all {checks.length}
        </Btn>
      )}
    </Box>
  );
}
