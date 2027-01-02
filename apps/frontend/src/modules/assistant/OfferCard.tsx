import { Box, Flex, Grid, Text } from "@chakra-ui/react";
import { TIcon } from "@/components/ui/icons";
import { Btn, Card, Milestone } from "@/components/ui/kit";
import { clockOf, dateNumber, plural, spell, weekday } from "@/utils/words";
import type { DayEffect, Offer } from "./assistant.api";

/** What it would change, what each day becomes, and the button that does it. */
export function OfferCard({ offer, canEdit, busy, locked, canUndo, onAnswer }: { offer: Offer; canEdit: boolean; busy: "do" | "undo" | "dismiss" | null; locked: boolean; canUndo: boolean; onAnswer: (action: "do" | "undo" | "dismiss") => void }) {
  const done = offer.state === "done";
  const off = offer.state === "dismissed";
  return (
    <Card as="section" aria-label={offer.title} mt="12px" borderRadius="20px" overflow="hidden" opacity={off ? 0.6 : 1}>
      <Box px="14px" pt="12px" pb="10px">
        <Text fontFamily="heading" fontSize="17px" fontWeight={800} lineHeight={1.2}>
          {offer.title}
        </Text>
        <Grid as="ul" gap="5px" mt="8px" listStyleType="none" p={0} m={0}>
          {offer.lines.map((l) => (
            <Flex as="li" key={l} gap="8px" fontSize="13.5px" lineHeight={1.4} fontWeight={600} mt="2px">
              <TIcon name={done ? "check" : offer.kind === "bag" ? "bag" : "next"} size={17} color={done ? "good" : "ac"} style={{ marginTop: 1 }} />
              <span>{l}</span>
            </Flex>
          ))}
        </Grid>
      </Box>
      {offer.effects.length > 0 && !off && (
        <Grid bg="sunk" px="14px" py="10px" gap="10px">
          {offer.effects.map((e) => (
            <Effect key={e.dayNumber} e={e} done={done} />
          ))}
        </Grid>
      )}
      {canEdit && !off && (
        <Flex align="center" gap="6px" px="14px" py="10px">
          {done ? (
            <>
              <Flex align="center" gap="6px" flex={1} color="good" fontSize="14px" fontWeight={700}>
                <TIcon name="check" size={18} />
                Done
              </Flex>
              {canUndo && (
                <Btn size="sm" h="40px" variant="ghost" icon="undo" isLoading={busy === "undo"} isDisabled={locked} onClick={() => onAnswer("undo")}>
                  Undo
                </Btn>
              )}
            </>
          ) : (
            <>
              <Btn h="44px" px="22px" icon="check" isLoading={busy === "do"} loadingText="Doing it" isDisabled={locked} onClick={() => onAnswer("do")}>
                Do it
              </Btn>
              <Btn h="44px" variant="ghost" colorScheme="gray" isLoading={busy === "dismiss"} isDisabled={locked} onClick={() => onAnswer("dismiss")}>
                No thanks
              </Btn>
            </>
          )}
        </Flex>
      )}
    </Card>
  );
}

/** One day, before and after. Only what is different is said. */
function Effect({ e, done }: { e: DayEffect; done: boolean }) {
  const { before: a, after: b } = e;
  const facts = [
    a.stops !== b.stops && ([plural(a.stops, "stop"), String(b.stops)] as const),
    a.ends !== b.ends && b.ends && ([a.ends ? `ends ${clockOf(a.ends)}` : "", a.ends ? clockOf(b.ends) : `ends ${clockOf(b.ends)}`] as const),
    Math.abs(a.driveMinutes - b.driveMinutes) >= 5 && ([a.driveMinutes ? `${spell(a.driveMinutes)} travel` : "", a.driveMinutes ? spell(b.driveMinutes) : `${spell(b.driveMinutes)} travel`] as const),
  ].filter((x): x is readonly [string, string] => Boolean(x));
  return (
    <Flex gap="10px" align="flex-start">
      <Milestone top={dateNumber(e.date)} bottom={weekday(e.date).slice(0, 3)} day={e.dayNumber} w={36} />
      <Box minW={0} flex={1} fontSize="13px" lineHeight={1.45} className="num">
        <Text fontWeight={700}>
          {done || a.verdict === b.verdict || !a.ends ? b.verdict : `${a.verdict}, then ${b.verdict.toLowerCase()}`}
        </Text>
        {facts.length > 0 && (
          <Text color="tx2">
            {facts.map(([was, now], i) => (
              <span key={now + i}>
                {i > 0 && ", "}
                {was && !done ? (
                  <>
                    {was}
                    <Box as="span" aria-label=" becomes " role="img" mx="3px">
                      →
                    </Box>
                    <b>{now}</b>
                  </>
                ) : was ? (
                  was.replace(/^(ends )?.*?( travel| stops?)?$/, (_, x = "", y = "") => `${x}${now}${y}`)
                ) : (
                  now
                )}
              </span>
            ))}
          </Text>
        )}
        {e.plan && e.plan.length > 0 && (
          <Grid as="ol" aria-label={`${weekday(e.date)}, hour by hour`} templateColumns="auto 1fr" columnGap="10px" rowGap="2px" my="5px" p={0} listStyleType="none">
            {e.plan.map((s, i) => (
              <Box as="li" key={`${s.time}${s.name}${i}`} display="contents">
                <Text as="span" color="tx2" whiteSpace="nowrap" textAlign="right">
                  {clockOf(s.time)}
                </Text>
                <Text as="span" fontWeight={600} overflowWrap="anywhere">
                  {s.name}
                </Text>
              </Box>
            ))}
          </Grid>
        )}
        {e.solves.slice(0, 2).map((s) => (
          <Text key={s} color="good" fontWeight={600}>
            Fixes: {s}
          </Text>
        ))}
        {e.brings.slice(0, 2).map((s) => (
          <Text key={s} color="warn" fontWeight={600}>
            Watch out: {s}
          </Text>
        ))}
      </Box>
    </Flex>
  );
}
