import { Box, Button, Flex, Grid, Text } from "@chakra-ui/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Btn, Chip, Loading, Note, Sheet, Sub } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { getLatePreview } from "@/modules/itinerary/api/itinerary.api";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { clockOf, hhmm, shortName, spell } from "@/utils/words";

const CHOICES = [15, 30, 60, 90];

/** "How late are you?": the rest of the day at its new times, before any of it changes. `leave` is
 * when the plan had you setting off for that stop, in minutes. */
export function LateSheet({ dayNumber, fromStopId, leave, now, onClose }: { dayNumber: number; fromStopId: string; leave: number; now: number; onClose: () => void }) {
  const { trip, act, busy } = usePlan();
  // Already late by the clock: start from the first choice that covers it.
  const [by, setBy] = useState(() => CHOICES.find((m) => m >= now - leave) ?? 90);
  // Never in the past, on the five minutes, and today.
  const time = hhmm(Math.min(Math.ceil(Math.max(leave + by, now) / 5) * 5, 1435));
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["late-preview", trip.id, dayNumber, time, fromStopId],
    queryFn: () => getLatePreview(trip.id, { dayNumber, time, fromStopId }),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const use = async (skipStopId?: string) => {
    const ok = await act({ action: "replanFromNow", dayNumber, time, fromStopId, ...(skipStopId ? { skipStopId } : {}) }, { said: "Done. The crew sees the new times too" });
    if (ok) onClose();
  };
  const skip = data?.skip;
  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="How late are you?"
      sub="The rest of the day moves with you"
      footer={
        <Grid gap="8px">
          {skip && (
            <Btn variant="sunny" size="lg" icon={skip.saves === "sunset" ? "sunset" : "next"} h="auto" minH="48px" py="8px" whiteSpace="normal" isDisabled={busy || isFetching} onClick={() => void use(skip.stopId)}>
              Skip {shortName(skip.name)}, {skip.saves === "sunset" ? "catch the sunset" : "keep the rest"}
            </Btn>
          )}
          <Button size="lg" isLoading={busy} isDisabled={!data || isFetching} onClick={() => void use()}>
            Use these times
          </Button>
        </Grid>
      }
    >
      <Grid gap="12px" pt="4px">
        <Flex gap="8px" flexWrap="wrap" role="group" aria-label="How late">
          {CHOICES.map((m) => (
            <Chip key={m} on={m === by} isDisabled={busy} onClick={() => setBy(m)} aria-label={`${spell(m)} late`}>
              {spell(m)}
            </Chip>
          ))}
        </Flex>
        {isFetching ? (
          <Loading label="Moving the rest of the day" />
        ) : error ? (
          <Note
            tone="warn"
            icon="warn"
            action={
              <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                Try again
              </Button>
            }
          >
            {getApiErrorMessage(error)}
          </Note>
        ) : (
          <Box as="ol" listStyleType="none" borderWidth="1px" borderColor="ln" borderRadius="18px" px="14px">
            {data?.lines.map((l, i) => (
              <Flex as="li" key={l.stopId} gap="12px" py="10px" minH="54px" align="center" borderTopWidth={i ? "1px" : 0} borderColor="ln">
                <Box w="74px" flexShrink={0} className="num">
                  <Text fontSize="14px" fontWeight={800}>
                    {clockOf(l.after)}
                  </Text>
                  {l.before !== l.after && (
                    <Text as="s" fontSize="12px" color="tx2">
                      <Box as="span" srOnly>
                        instead of{" "}
                      </Box>
                      {clockOf(l.before)}
                    </Text>
                  )}
                </Box>
                <Box minW={0}>
                  <Text fontSize="14.5px" fontWeight={700} lineHeight={1.3}>
                    {shortName(l.name.replace(/^Return to\s+/i, "Back to "))}
                  </Text>
                  {l.trouble ? (
                    <Text fontSize="12.5px" fontWeight={600} color="crit">
                      {l.trouble}
                    </Text>
                  ) : (
                    l.before === l.after && <Sub>No change</Sub>
                  )}
                </Box>
              </Flex>
            ))}
          </Box>
        )}
      </Grid>
    </Sheet>
  );
}
