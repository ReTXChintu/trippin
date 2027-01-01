import { Box, Button, Flex, FormControl, FormErrorMessage, FormLabel, Grid, Progress, Radio, RadioGroup, Spinner, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bones, Btn, Disc, LinkRow, Note, Seg, Sheet, Sub, Tag } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import type { AiProviderName, ProfileDTO } from "@/modules/profile/api/profile.api";
import { GOOGLE_CONSOLE } from "@/modules/profile/constants/google-console";
import { useAiModelsQuery, useGoogleUsageQuery, useUpdateAiSettings, useUpdateApiKeys } from "@/modules/profile/hooks/useProfile";
import { Group } from "./Group";
import { Secret } from "./Secret";

const out = (href: string) => ({ as: "a" as const, href, target: "_blank", rel: "noreferrer" });
const AI_NAME: Record<AiProviderName, string> = { openai: "OpenAI", gemini: "Gemini" };

// ---------------------------------------------------------------------------------------------
// Your own keys

const KEYS = [
  { id: "openai", name: "OpenAI", does: "Sets up trips, answers questions, writes guides", field: "openaiApiKey", clear: "clearOpenai", starts: "sk-", get: "Get one at platform.openai.com", href: "https://platform.openai.com/api-keys", note: "" },
  { id: "gemini", name: "Gemini", does: "The same, from Google, with a good free amount", field: "geminiApiKey", clear: "clearGemini", starts: "", get: "Get one at aistudio.google.com", href: "https://aistudio.google.com/app/apikey", note: "" },
  { id: "maps", name: "Google Maps", does: "Finds places, photos, opening hours and real drives", field: "googleMapsApiKey", clear: "clearGoogleMaps", starts: "AIza", get: "How to get one, step by step", href: "/help/google-maps-key", note: "Google bills your own Google Cloud account, past the free amount each month." },
] as const;
type Key = (typeof KEYS)[number];

const savedOf = (p: ProfileDTO, id: Key["id"]) =>
  id === "openai" ? { has: p.hasOpenaiKey, last4: p.openaiApiKeyLast4, shared: p.serverKeys?.openai } : id === "gemini" ? { has: p.hasGeminiKey, last4: p.geminiApiKeyLast4, shared: p.serverKeys?.gemini } : { has: p.hasGoogleMapsKey, last4: p.googleMapsApiKeyLast4, shared: false };

export function KeyRows({ profile }: { profile: ProfileDTO }) {
  const [open, setOpen] = useState<Key | null>(null);
  return (
    <>
      {KEYS.map((k) => {
        const s = savedOf(profile, k.id);
        return (
          <LinkRow
            key={k.id}
            icon="key"
            title={k.name}
            sub={k.does}
            aside={
              <Tag tone={s.has ? "good" : s.shared ? "soft" : "plain"} className="num">
                {s.has ? (s.last4 ? `Ends in ${s.last4}` : "Added") : s.shared ? "Trippin’s own" : "Not added"}
              </Tag>
            }
            onClick={() => setOpen(k)}
          />
        );
      })}
      {open && <KeySheet key={open.id} of={open} saved={savedOf(profile, open.id)} onClose={() => setOpen(null)} />}
    </>
  );
}

function KeySheet({ of, saved, onClose }: { of: Key; saved: ReturnType<typeof savedOf>; onClose: () => void }) {
  const say = useSay();
  const update = useUpdateApiKeys();
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState<string>();
  const removing = update.isPending && !text;
  const run = (change: Parameters<typeof update.mutate>[0], done: string) =>
    update.mutate(change, {
      onSuccess: () => {
        say(done);
        onClose();
      },
      onError: (e) => setWrong(getApiErrorMessage(e)),
    });
  const save = () => (text.trim() ? run({ [of.field]: text.trim() }, `${of.name} key saved`) : setWrong("Paste a key first"));
  return (
    <Sheet
      isOpen
      onClose={onClose}
      title={`${of.name} key`}
      sub={saved.has ? "A new key replaces the one you have" : of.does}
      footer={
        <Flex gap="10px">
          {saved.has && (
            <Button variant="danger" size="lg" flex={1} isLoading={removing} isDisabled={update.isPending && !removing} onClick={() => run({ [of.clear]: true }, `${of.name} key removed`)}>
              Remove
            </Button>
          )}
          <Button size="lg" flex={1} isLoading={update.isPending && !removing} isDisabled={removing} onClick={save}>
            Save key
          </Button>
        </Flex>
      }
    >
      <Grid
        as="form"
        gap="12px"
        pt="4px"
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          save();
        }}
      >
        {saved.has && (
          <Note tone="good" icon="check">
            {saved.last4 ? `You have a key that ends in ${saved.last4}.` : "You have a key."}
          </Note>
        )}
        {!saved.has && saved.shared && <Note icon="key">Trippin’s own key is doing this for you now. Add yours to use your own account.</Note>}
        <FormControl isInvalid={Boolean(wrong)}>
          <FormLabel>{saved.has ? "New key" : "Key"}</FormLabel>
          <Secret
            placeholder={of.starts ? `Starts with ${of.starts}` : "Paste a key"}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setWrong(undefined);
            }}
          />
          <FormErrorMessage>{wrong}</FormErrorMessage>
        </FormControl>
        <Sub>Kept encrypted, and never shown again in full. {of.note}</Sub>
        {of.href.startsWith("/") ? (
          <LinkRow as={Link} to={of.href} icon="link" title={of.get} mx="-12px" w="calc(100% + 24px)" />
        ) : (
          <LinkRow {...out(of.href)} icon="link" title={of.get} mx="-12px" w="calc(100% + 24px)" />
        )}
      </Grid>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------------------------
// Which AI, and which of its models

const FEW = 6;

export function AiSheet({ isOpen, onClose, profile }: { isOpen: boolean; onClose: () => void; profile: ProfileDTO }) {
  const say = useSay();
  const save = useUpdateAiSettings();
  const has: Record<AiProviderName, boolean> = { openai: profile.hasOpenaiKey || Boolean(profile.serverKeys?.openai), gemini: profile.hasGeminiKey || Boolean(profile.serverKeys?.gemini) };
  const start = profile.ai.activeProvider ?? profile.ai.preferredProvider ?? "openai";
  const [who, setWho] = useState<AiProviderName>(start);
  const [model, setModel] = useState({ openai: profile.ai.openaiModel, gemini: profile.ai.geminiModel });
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    setWho(start);
    setModel({ openai: profile.ai.openaiModel, gemini: profile.ai.geminiModel });
    setAll(false);
  }, [isOpen, start, profile.ai.openaiModel, profile.ai.geminiModel]);

  const list = useAiModelsQuery(who, isOpen && has[who]);
  const known = list.data?.models ?? [];
  const picked = model[who];
  // The saved model stays pickable even when it's no longer listed.
  const full = known.some((m) => m.id === picked) ? known : [{ id: picked, label: picked, recommended: false, note: undefined }, ...known];
  const ordered = [...full.filter((m) => m.recommended), ...full.filter((m) => !m.recommended)];
  const shown = all ? ordered : ordered.filter((m, i) => i < FEW || m.id === picked);
  const changed = who !== profile.ai.activeProvider || model.openai !== profile.ai.openaiModel || model.gemini !== profile.ai.geminiModel;

  const send = () =>
    save.mutate(
      { aiProvider: who, ...(has.openai ? { openaiModel: model.openai } : {}), ...(has.gemini ? { geminiModel: model.gemini } : {}) },
      {
        onSuccess: () => {
          say(`${AI_NAME[who]} helps you from now on`);
          onClose();
        },
        onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }),
      },
    );

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Which AI helps you"
      sub="It sets up trips, answers questions and writes the guides"
      footer={
        <Button w="full" size="lg" isLoading={save.isPending} isDisabled={!has[who] || !changed} onClick={send}>
          Save
        </Button>
      }
    >
      <Grid gap="14px" pt="4px">
        <Seg<AiProviderName> label="Whose AI" value={who} onChange={(w) => { setWho(w); setAll(false); }} options={[{ value: "openai", label: "OpenAI" }, { value: "gemini", label: "Gemini" }]} />
        {!has[who] ? (
          <Note icon="key">Add your {AI_NAME[who]} key first, under “Your own keys”.</Note>
        ) : (
          <>
            {list.isLoading && (
              <Flex role="status" align="center" gap="10px" color="tx2" fontSize="13px" fontWeight={600}>
                <Spinner size="sm" /> Asking {AI_NAME[who]} what your key can use
              </Flex>
            )}
            {(list.isError || (list.data && !list.data.live)) && <Note tone="warn" icon="warn">Couldn’t ask {AI_NAME[who]} for its list. Check the key if this stays.</Note>}
            <RadioGroup value={picked} onChange={(v) => setModel((m) => ({ ...m, [who]: v }))} aria-label="Model">
              {shown.map((m) => (
                <Flex as="label" key={m.id} align="center" gap="12px" minH="52px" px="12px" py="8px" mb="4px" borderRadius="14px" cursor="pointer" bg={m.id === picked ? "sunk" : undefined} _hover={{ bg: "sunk" }}>
                  <Radio value={m.id} />
                  <Box flex={1} minW={0}>
                    <Text fontSize="14.5px" fontWeight={700} lineHeight={1.3} overflowWrap="anywhere">
                      {m.label}
                    </Text>
                    {(m.note || m.label !== m.id) && <Sub overflowWrap="anywhere">{m.note ?? m.id}</Sub>}
                  </Box>
                  {m.recommended && <Tag tone="sunny">Good pick</Tag>}
                </Flex>
              ))}
            </RadioGroup>
            {ordered.length > shown.length && (
              <Button variant="ghost" color="ac" justifySelf="start" onClick={() => setAll(true)}>
                Show all {ordered.length}
              </Button>
            )}
            <Sub>Bigger ones write better guides. They take longer and cost more on your key.</Sub>
          </>
        )}
      </Grid>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------------------------
// What Google Maps did this month

const usd = (n: number) => (n === 0 ? "$0" : n < 0.01 ? "under $0.01" : `$${n.toFixed(2)}`);
const num = (n: number) => n.toLocaleString("en-IN");

export function GoogleUse() {
  const { data, isLoading, isError } = useGoogleUsageQuery();
  const [open, setOpen] = useState(false);
  const month = data?.lines.reduce((s, l) => s + l.month, 0) ?? 0;
  const today = data?.lines.reduce((s, l) => s + l.today, 0) ?? 0;
  return (
    <Group id="google-usage" title="Google Maps this month" sub={data?.source === "own" ? "What Trippin asked Google with your key" : undefined}>
      {isLoading ? (
        <Bones rows={1} h={64} />
      ) : isError || !data ? (
        <Sub>Couldn’t load this month’s numbers.</Sub>
      ) : data.source === "none" ? (
        <Flex gap="12px" align="flex-start">
          <Disc icon="key" />
          <Box minW={0}>
            <Sub>Add your Google Maps key to search for places, see photos and get real drives. It takes about 10 minutes.</Sub>
            <Btn as={Link} to="/help/google-maps-key" variant="secondary" mt="10px">
              Show me how
            </Btn>
          </Box>
        </Flex>
      ) : (
        <>
          <Grid templateColumns="1fr 1fr" gap="10px">
            <Figure n={usd(data.estimatedUsd)} tone={data.estimatedUsd > 0 ? "warn" : undefined}>
              {data.estimatedUsd > 0 ? "Past the free amount, about" : "All within the free amount"}
            </Figure>
            <Figure n={num(month)}>{month === 1 ? "request" : "requests"}, {num(today)} today</Figure>
          </Grid>
          <Button variant="secondary" w="full" mt="12px" onClick={() => setOpen(true)}>
            See it all
          </Button>
          <Sheet isOpen={open} onClose={() => setOpen(false)} title="Google Maps this month" sub="Each kind of request has its own free amount. It starts again on the 1st.">
            <Grid gap="16px" pt="6px">
              {data.lines.length === 0 && <Note icon="check">Nothing asked yet this month.</Note>}
              {data.lines.map((l) => {
                const share = (l.month / l.freePerMonth) * 100;
                return (
                  <Box key={l.sku}>
                    <Flex justify="space-between" gap="10px" fontSize="14px">
                      <Text fontWeight={700}>{l.label}</Text>
                      {l.estimatedUsd > 0 && <Text fontWeight={700} color="warn" className="num">{usd(l.estimatedUsd)}</Text>}
                    </Flex>
                    <Progress my="6px" h="8px" value={Math.min(100, share)} sx={{ "& > div": { bg: share >= 100 ? "critFill" : share >= 80 ? "warnFill" : "fill" } }} aria-label={`${l.label}: ${num(l.month)} of ${num(l.freePerMonth)} free`} />
                    <Sub className="num">
                      {num(l.month)} of {num(l.freePerMonth)} free{l.today ? `, ${num(l.today)} today` : ""}. Google calls it {l.tier}.
                    </Sub>
                  </Box>
                );
              })}
              <Sub>These are only Trippin’s own requests, at Google’s list prices before taxes and credits. Your real bill is in Google Cloud.</Sub>
              <Box mx="-12px">
                <LinkRow icon="rupee" title="Your bill" {...out(GOOGLE_CONSOLE.billing)} />
                <LinkRow icon="bell" title="Get told before it costs too much" {...out(GOOGLE_CONSOLE.budgets)} />
                <LinkRow icon="lock" title="Set a limit for each day" {...out(GOOGLE_CONSOLE.quotas)} />
                <LinkRow icon="clock" title="Google’s own count" {...out(GOOGLE_CONSOLE.metrics)} />
              </Box>
            </Grid>
          </Sheet>
        </>
      )}
    </Group>
  );
}

function Figure({ n, tone, children }: { n: string; tone?: "warn"; children: React.ReactNode }) {
  return (
    <Box p="12px 14px" borderRadius="14px" bg="sunk">
      <Text fontFamily="heading" fontWeight={800} fontSize="24px" lineHeight={1.1} color={tone ?? "tx"} className="num">
        {n}
      </Text>
      <Sub fontSize="12px">{children}</Sub>
    </Box>
  );
}
