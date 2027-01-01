import { Box, Flex, Grid, Textarea } from "@chakra-ui/react";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Btn, Chip, Note, Sub } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { clearPendingTripPrompt, peekPendingTripPrompt } from "@/modules/landing/pending-prompt";
import { useProfileQuery } from "@/modules/profile/hooks/useProfile";
import { useGenerateTripFromPrompt } from "@/modules/trips/hooks/useTrips";

const EXAMPLES = [
  ["Long weekend in Lisbon", "Long weekend in Lisbon, mostly food: cafés, markets and a day in Sintra."],
  ["Two weeks in Rajasthan", "2 weeks in Rajasthan with kids: Jaipur, Jodhpur and Udaipur, forts and lakes."],
  ["Five days in Cape Town", "5 relaxed days in Cape Town: beaches, the winelands and Table Mountain."],
] as const;

/** One sentence in, a trip with its towns and dates out. What was typed on the front page before
 * signing in is picked up here, once. */
export function DescribeTrip({ rows = 3 }: { rows?: number }) {
  const say = useSay();
  const navigate = useNavigate();
  const generate = useGenerateTripFromPrompt();
  const { data } = useProfileQuery();
  const [text, setText] = useState(peekPendingTripPrompt);
  const [wrong, setWrong] = useState<string | null>(null);
  useEffect(() => clearPendingTripPrompt(), []);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (generate.isPending) return;
    if (text.trim().length < 10) return setWrong("Say a bit more: where, how long, and what you like.");
    setWrong(null);
    try {
      const { trip, usedAi } = await generate.mutateAsync(text.trim());
      navigate(`/trips/${trip.id}`);
      say("Your trip is set up", { more: usedAi ? "Look over the towns and dates, then pick places." : "Made without AI, so check the towns and dates." });
    } catch (err) {
      setWrong(getApiErrorMessage(err));
    }
  };

  return (
    <Grid as="form" gap="12px" onSubmit={(e: FormEvent) => void submit(e)}>
      <Textarea
        aria-label="Describe your trip"
        placeholder="10 days in Japan in April: Tokyo, Kyoto and Osaka. We love food and temples."
        rows={rows}
        value={text}
        onChange={(e) => setText(e.target.value)}
        fontSize="16px"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit();
        }}
      />
      <Flex gap="8px" flexWrap="wrap" role="group" aria-label="Examples">
        {EXAMPLES.map(([short, full]) => (
          <Chip key={short} onClick={() => setText(full)} aria-pressed={undefined}>
            {short}
          </Chip>
        ))}
      </Flex>
      {wrong && (
        <Note tone="bad" icon="warn" role="alert">
          {wrong}
        </Note>
      )}
      <Flex gap="14px" align="center" flexWrap="wrap">
        <Btn type="submit" size="lg" icon="spark" isLoading={generate.isPending} loadingText="Setting up your trip" w={{ base: "full", sm: "auto" }}>
          Set up my trip
        </Btn>
        {data && !data.profile.ai.activeProvider && (
          <Box flex="1 1 220px">
            <Sub>You have no AI key yet, so keep it simple, like “3 days in Jaipur”. Keys go under Me.</Sub>
          </Box>
        )}
      </Flex>
    </Grid>
  );
}
