import { Box, Flex, Grid, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { useNarrow } from "@/components/layout/narrow";
import type { IconName } from "@/components/ui/icons";
import { Btn, Card, Chip, Disc, Nothing, Sub, Tag, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { useGenerateLegGuide } from "@/modules/itinerary/hooks/useItinerary";
import { splitDish } from "@/modules/trips/components/tabs/placeMeta";
import type { LegDestinationBrief } from "@/modules/trips/types/trip-enrichment.types";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";

/** Picks which town the page is about. Nothing to pick on a one-town trip. */
export function TownChips({ legs, value, onChange }: { legs: TripLeg[]; value: string; onChange: (legId: string) => void }) {
  if (legs.length < 2) return null;
  return (
    <Flex gap="8px" flexWrap="wrap" role="group" aria-label="Town">
      {legs.map((l) => (
        <Chip key={l.id} on={l.id === value} onClick={() => onChange(l.id)}>
          {l.name || l.baseCity}
        </Chip>
      ))}
    </Flex>
  );
}

/** What a town is known for: its food, markets, festivals and small print. */
export function GuidePage({ city }: { city: string | null }) {
  const { trip, legs, goTo, canEdit, hasAiKey } = usePlan();
  const say = useSay();
  const write = useGenerateLegGuide(trip.id);
  const leg = legs.find((l) => l.id === city) ?? legs[0];
  if (!leg) return null;
  const name = leg.name || leg.baseCity;
  const brief = leg.destinationBrief;
  const go = () => write.mutate(leg.id, { onSuccess: () => say(`The guide to ${name} is here`), onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }) });
  return (
    <Box>
      <Flex align="center" gap="12px" flexWrap="wrap" mb="16px">
        <TownChips legs={legs} value={leg.id} onChange={(id) => goTo("places", "guide", id)} />
        <Box flex={1} />
        {brief && canEdit && (
          <Btn variant="secondary" icon="spark" isLoading={write.isPending} loadingText="Writing it again" onClick={go}>
            Write it again
          </Btn>
        )}
      </Flex>
      {brief ? (
        <>
          <Guide brief={brief} />
          <Sub mt="12px">Written by AI. Check opening times and festival dates before you go.</Sub>
        </>
      ) : (
        <Card>
          <Nothing
            icon="sight"
            title={`A local guide to ${name}`}
            action={
              canEdit && (
                <Btn icon="spark" isDisabled={!hasAiKey} isLoading={write.isPending} loadingText="Writing it" onClick={go}>
                  Write the guide
                </Btn>
              )
            }
          >
            {canEdit
              ? `What to eat, which markets to walk, what to buy, festivals on your dates and good things to know.${hasAiKey ? "" : " It needs an AI key. The trip’s owner can add one under Me."}`
              : "It shows up here once someone who can edit asks for it."}
          </Nothing>
        </Card>
      )}
    </Box>
  );
}

export function Guide({ brief }: { brief: LegDestinationBrief }) {
  const narrow = useNarrow();
  return (
    <Grid gap="16px" templateColumns={narrow ? "minmax(0, 1fr)" : { base: "minmax(0,1fr)", md: "repeat(2, minmax(0,1fr))", xl: "repeat(3, minmax(0,1fr))" }} alignItems="start">
      <Part icon="star" title="Known for" empty={brief.specialties.length === 0}>
        <Flex gap="8px" flexWrap="wrap">
          {brief.specialties.map((s) => (
            <Tag key={s} fontSize="13px" minH="32px" px="12px">
              {s}
            </Tag>
          ))}
        </Flex>
      </Part>
      <Part icon="eat" title="What to eat" empty={brief.localFood.length === 0}>
        <Lines items={brief.localFood.map(splitDish)} />
      </Part>
      <Part icon="market" title="Markets and what to buy" empty={brief.markets.length === 0}>
        <Lines items={brief.markets.map((m) => ({ name: m.name, description: m.whatToBuy.join(", ") }))} />
      </Part>
      <Part icon="music" title="Festivals and events" empty={brief.festivals.length === 0} none="Nothing big on your dates.">
        <Lines items={brief.festivals.map(splitDish)} />
      </Part>
      <Part icon="note" title="Good to know" empty={brief.generalTips.length === 0}>
        <Grid as="ul" gap="8px" listStyleType="none" fontSize="14px" lineHeight={1.45}>
          {brief.generalTips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </Grid>
      </Part>
    </Grid>
  );
}

function Part({ icon, title, empty, none = "Nothing listed.", children }: { icon: IconName; title: string; empty: boolean; none?: string; children: ReactNode }) {
  return (
    <Card as="section" p="18px">
      <Flex align="center" gap="10px" mb="12px">
        <Disc icon={icon} size={36} />
        <Title as="h2" size={18}>
          {title}
        </Title>
      </Flex>
      {empty ? <Sub>{none}</Sub> : children}
    </Card>
  );
}

function Lines({ items }: { items: { name: string; description?: string }[] }) {
  return (
    <Grid as="ul" gap="9px" listStyleType="none">
      {items.map((i) => (
        <Box as="li" key={i.name + (i.description ?? "")}>
          <Text fontSize="14px" fontWeight={700} lineHeight={1.35}>
            {i.name}
          </Text>
          {i.description && <Sub>{i.description}</Sub>}
        </Box>
      ))}
    </Grid>
  );
}

