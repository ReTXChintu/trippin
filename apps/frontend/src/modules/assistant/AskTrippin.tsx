import { Box, Button, Flex, Grid, Portal, Text, Textarea, useMediaQuery } from "@chakra-ui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useLocation, useMatch } from "react-router-dom";
import { TIcon } from "@/components/ui/icons";
import { Btn, Disc, IconBtn, Note, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { PlanContext } from "@/modules/itinerary/components/trip/usePlan";
import { useDesk } from "@/modules/trips/components/desk/useDesk";
import { useAsk } from "@/store/askStore";
import { answerOffer, ask, clearTalk, getTalk, type ChatMessage, type Talk } from "./assistant.api";
import { OfferCard } from "./OfferCard";
import { PlaceCards } from "./PlaceCards";
import { questionsFor } from "./questions";
import { readScreen } from "./screen";
import { askPlace, type AskSpot } from "./spot";

const EMPTY: Talk = { messages: [], places: [] };

/** The button that floats on every page, and the chat behind it. Inside a trip it knows the plan, and
 * what is on the screen at that moment; its changes wait for "Do it". */
export function AskTrippin({ spot, day = null, tab }: { spot?: AskSpot; day?: number | null; tab?: string }) {
  const { open, show, hide, sheet } = useAsk();
  const plan = useContext(PlanContext);
  const desk = useDesk();
  const [wide] = useMediaQuery("(min-width: 768px)", { ssr: false });
  const width = useWindowWidth();

  const gap = spot ? width - spot.left - spot.right : 0;
  const at = spot ? askPlace(width, spot) : { right: 24, w: 400 };
  // Beside an open sheet, or over the far side of the page when the sheet leaves too little.
  const right = sheet && wide ? Math.min(sheet.width + 34, Math.max(24, width - at.w - 14)) : at.right;
  // A stop is taken off its day by dropping it on the places, which may be under the chat.
  const held = Boolean(desk?.drag.pointer) && desk?.drag.held?.kind === "stop";

  const ui = (
    <Box data-ask>
      {open ? (
        <Chat
          box={
            wide
              ? { right: `${right}px`, bottom: spot || sheet ? "20px" : { base: "84px", lg: "24px" }, w: `${at.w}px`, h: spot || sheet ? "calc(100dvh - 96px)" : "min(calc(100dvh - 120px), 760px)", borderRadius: "28px" }
              : { left: 0, right: 0, bottom: 0, top: 0, borderRadius: 0 }
          }
          through={held}
          onClose={hide}
          day={day}
          tab={tab}
        />
      ) : (
        !(sheet && !wide) && (
          <Button
            type="button"
            aria-label="Ask Trippin"
            variant="unstyled"
            display="inline-flex"
            alignItems="center"
            justifyContent="center"
            gap="8px"
            position="fixed"
            zIndex={sheet ? "modal" : "sticky"}
            right={{ base: "16px", md: `${sheet ? sheet.width + 34 : spot ? spot.right + 14 : 24}px` }}
            bottom={spot && !sheet ? (spot.choosing ? "80px" : "24px") : { base: plan || !spot ? "calc(80px + env(safe-area-inset-bottom))" : "24px", lg: "24px" }}
            h="52px"
            minW="52px"
            px={{ base: 0, md: spot && gap < 320 && !sheet ? 0 : "19px" }}
            borderRadius="full"
            bg="tx"
            color="bg"
            boxShadow="ds2"
            fontSize="14.5px"
            fontWeight={700}
            transition="transform .2s"
            _hover={{ transform: "translateY(-2px)" }}
            _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "3px" }}
            sx={{ "@media (prefers-reduced-motion: reduce)": { transition: "none", transform: "none !important" } }}
            onClick={() => show()}
          >
            <TIcon name="spark" size={22} color="var(--un)" />
            <Box as="span" display={{ base: "none", md: spot && gap < 320 && !sheet ? "none" : "inline" }}>
              Ask Trippin
            </Box>
          </Button>
        )
      )}
    </Box>
  );
  // An open sheet keeps the keyboard to itself, so the chat moves into it.
  return <Portal key={sheet ? "sheet" : "page"} containerRef={sheet ? { current: sheet.el } : undefined}>{ui}</Portal>;
}

function useWindowWidth() {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return w;
}

function Chat({ box, through, onClose, day, tab }: { box: Record<string, unknown>; /** What lies under it is needed for a moment. */ through: boolean; onClose: () => void; day: number | null; tab?: string }) {
  const plan = useContext(PlanContext);
  const desk = useDesk();
  const { pathname } = useLocation();
  const match = useMatch("/trips/:id/*");
  const tripId = plan?.trip.id ?? (match && match.params.id !== "new" ? match.params.id : undefined);
  const { about, setAbout, draft, setDraft } = useAsk();
  const say = useSay();
  const cache = useQueryClient();
  const key = useMemo(() => ["assistant", tripId ?? ""], [tripId]);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: key, queryFn: () => getTalk(tripId), staleTime: 60_000, retry: 1 });
  const talk = data ?? EMPTY;
  const foot = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const asking = useMutation({
    // Kept apart by trip, so an answer that comes after moving on still lands in its own talk.
    mutationFn: (q: { text: string; about: typeof about }) => ask({ tripId, text: q.text, about: q.about ?? undefined, screen: readScreen(pathname, plan, { tab, day }) }),
    onSuccess: (fresh) => {
      cache.setQueryData<Talk>(key, (was = EMPTY) => ({ messages: [...was.messages, ...fresh.messages], places: [...was.places, ...fresh.places] }));
      // It may have found places the lists here haven't heard of.
      if (tripId && fresh.places.some((p) => p.googlePlaceId && !plan?.places.has(p.googlePlaceId))) void cache.invalidateQueries({ queryKey: ["trip-places", tripId] });
    },
  });
  const wiping = useMutation({
    mutationFn: () => clearTalk(tripId),
    onSuccess: (empty) => cache.setQueryData(key, empty),
    onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }),
  });
  const deciding = useMutation({
    mutationFn: (v: { messageId: string; action: "do" | "undo" | "dismiss" }) => answerOffer({ tripId: tripId!, ...v }),
    onSuccess: (r, v) => {
      cache.setQueryData<Talk>(key, (was = EMPTY) => ({ ...was, messages: was.messages.map((m) => (m.id === v.messageId ? { ...m, offer: r.offer } : m)) }));
      if (v.action === "dismiss") return;
      if (r.itinerary) cache.setQueryData(["itinerary", tripId], { itinerary: r.itinerary, review: r.review });
      for (const name of r.itinerary ? ["itinerary-fits", "itinerary-route", "itinerary-comparison", "trip-places", "trip-bundle"] : []) void cache.invalidateQueries({ queryKey: [name, tripId] });
      if (r.itinerary && !r.review) void cache.invalidateQueries({ queryKey: ["itinerary", tripId] });
      void cache.invalidateQueries({ queryKey: ["trips", tripId] });
    },
    onError: (e) => {
      say(getApiErrorMessage(e), { tone: "bad" });
      void refetch();
    },
  });

  const send = (text: string) => {
    const words = text.trim();
    if (!words || asking.isPending) return;
    const q = { text: words, about };
    setDraft("");
    setAbout(null);
    asking.mutate(q);
  };

  const waiting = asking.isPending ? asking.variables : null;
  const failed = asking.isError ? asking.variables : null;
  const count = talk.messages.length + (waiting ? 1 : 0) + (failed ? 1 : 0);
  // The newest question at the top, so a long answer is read from its start.
  const list = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !count) return;
    const asked = [...el.querySelectorAll<HTMLElement>("[data-mine]")].at(-1);
    const calm = first.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: asked ? asked.offsetTop - 12 : el.scrollHeight, behavior: calm ? "auto" : "smooth" });
    first.current = false;
  }, [count, waiting]);

  useEffect(() => input.current?.focus({ preventScroll: true }), [about]);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(140, el.scrollHeight)}px`;
  }, [draft]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !desk?.drag.held) {
      e.stopPropagation();
      onClose();
    }
  };

  const last = talk.messages.at(-1);
  const asked = new Set(talk.messages.slice(-6).map((m) => m.text));
  const ready = questionsFor(plan, { about, day, choosing: desk?.choosing ?? tab === "places", side: tab, path: pathname }).filter((q) => !asked.has(q));
  const next = !about && last?.next?.length ? last.next : ready;
  const places = useMemo(() => new Map(talk.places.map((p) => [p.googlePlaceId!, p])), [talk.places]);
  const empty = !count && !isLoading && !error;

  return (
    <Flex
      as="section"
      role="region"
      aria-label="Ask Trippin"
      direction="column"
      position="fixed"
      zIndex="modal"
      overflow="hidden"
      bg="bg"
      boxShadow="ds2"
      outline="1px solid var(--line)"
      opacity={through ? 0 : 1}
      pointerEvents={through ? "none" : "auto"}
      transition="opacity .15s"
      animation="t-rise .28s cubic-bezier(.2,1,.4,1)"
      sx={{ "@media (prefers-reduced-motion: reduce)": { animation: "none" } }}
      onKeyDown={onKey}
      {...box}
    >
      <Flex align="center" gap="10px" pl="16px" pr="8px" h="60px" flexShrink={0} bg="sunk">
        <Disc icon="spark" size={36} bg="tx" color="var(--un)" />
        <Box flex={1} minW={0}>
          <Title as="h2" size={17}>
            Ask Trippin
          </Title>
          <Text fontSize="12px" color="tx2" lineHeight={1.3} noOfLines={1}>
            {plan ? "Knows this trip and sees your screen" : "Knows your trips and how Trippin works"}
          </Text>
        </Box>
        {talk.messages.length > 0 && <IconBtn icon="trash" label="Clear this chat" iconSize={19} color="tx2" isLoading={wiping.isPending} isDisabled={asking.isPending} onClick={() => wiping.mutate()} />}
        <IconBtn icon="close" label="Close the chat" onClick={onClose} />
      </Flex>

      <Flex ref={list} position="relative" direction="column" gap="16px" flex={1} minH={0} overflowY="auto" overscrollBehavior="contain" px="16px" py="16px" sx={{ scrollbarWidth: "thin" }}>
        {isLoading && <Dots label="Opening the chat" />}
        {error && (
          <Note tone="warn" icon="warn" action={<Btn size="sm" variant="secondary" bg="sf" onClick={() => void refetch()}>Try again</Btn>}>
            {getApiErrorMessage(error)}
          </Note>
        )}
        {empty && (
          <Box mt="auto">
            <Title as="h3" size={24}>
              {about ? `What about ${about.name}?` : "What would you like to know?"}
            </Title>
            <Text mt="6px" mb="14px" fontSize="14px" lineHeight={1.5} color="tx2">
              {plan ? "Ask me to compare two places, check a day, or fix it. I show you every change before it happens." : "Ask about any of your trips, or how to do something here."}
            </Text>
            <Grid gap="8px">
              {ready.map((q) => (
                <Ready key={q} q={q} onAsk={send} tall />
              ))}
            </Grid>
          </Box>
        )}
        <Flex as="ol" role="log" aria-live="polite" direction="column" gap="16px" listStyleType="none" m={0} p={0}>
          {talk.messages.map((m) => (
            <Message key={m.id} m={m}>
              {m.placeIds && <PlaceCards ids={m.placeIds} known={places} />}
              {m.offer && tripId && (
                <OfferCard
                  offer={m.offer}
                  canEdit={plan?.canEdit ?? true}
                  busy={deciding.isPending && deciding.variables.messageId === m.id ? deciding.variables.action : null}
                  locked={deciding.isPending || Boolean(plan?.busy)}
                  canUndo={m.offer.kind === "bag" || !plan || plan.itinerary?.undoLabel === m.offer.label}
                  onAnswer={(action) => deciding.mutate({ messageId: m.id, action })}
                />
              )}
            </Message>
          ))}
          {(waiting ?? failed) && <Message m={{ id: "now", role: "user", text: (waiting ?? failed)!.text, at: "", about: (waiting ?? failed)!.about?.name }} />}
        </Flex>
        {waiting && <Dots label={plan ? "Looking at your trip" : "Thinking"} />}
        {failed && (
          <Note tone="warn" icon="warn" action={<Btn size="sm" variant="secondary" bg="sf" onClick={() => asking.mutate(failed)}>Try again</Btn>}>
            {getApiErrorMessage(asking.error)}
          </Note>
        )}
        <Box ref={foot} flexShrink={0} />
      </Flex>

      <Box flexShrink={0} pt="8px" pb="calc(12px + env(safe-area-inset-bottom))" borderTopWidth="1px" borderColor="ln">
        {!empty && !waiting && (
          <Flex gap="8px" px="12px" pb="8px" overflowX="auto" sx={{ scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
            {next.map((q) => (
              <Ready key={q} q={q} onAsk={send} />
            ))}
          </Flex>
        )}
        <Box mx="12px" borderRadius="20px" bg="sf" boxShadow="inset 0 0 0 1.5px var(--line2)" _focusWithin={{ boxShadow: "inset 0 0 0 2px var(--p)" }}>
          {about && (
            <Flex align="center" pl="14px" pt="6px" fontSize="12.5px" fontWeight={700} color="ac">
              <TIcon name={about.placeId ? "pin" : "cal"} size={16} />
              <Text ml="6px" noOfLines={1}>
                {about.name}
              </Text>
              <IconBtn icon="close" label={`Not about ${about.name}`} size={30} iconSize={14} color="tx2" onClick={() => setAbout(null)} />
            </Flex>
          )}
          <Flex align="flex-end" gap="4px" p="4px">
            <Textarea
              ref={input}
              aria-label="Your question"
              placeholder="Ask anything about your trip"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                send(draft);
              }}
              maxLength={2000}
              rows={1}
              minH="44px"
              py="11px"
              pl="12px"
              pr="4px"
              fontSize={{ base: "16px", md: "14.5px" }}
              lineHeight={1.45}
              variant="unstyled"
              resize="none"
              sx={{ scrollbarWidth: "thin" }}
            />
            <IconBtn icon="earlier" label="Send" filled isDisabled={!draft.trim() || asking.isPending} onClick={() => send(draft)} />
          </Flex>
        </Box>
      </Box>
    </Flex>
  );
}

function Ready({ q, onAsk, tall }: { q: string; onAsk: (q: string) => void; tall?: boolean }) {
  return (
    <Button
      type="button"
      variant="unstyled"
      display="flex"
      alignItems="center"
      justifyContent="space-between"
      gap="8px"
      flexShrink={0}
      h="auto"
      minH={tall ? "48px" : "38px"}
      px={tall ? "16px" : "14px"}
      py="6px"
      borderRadius={tall ? "16px" : "full"}
      bg="sf"
      boxShadow="inset 0 0 0 1px var(--line)"
      fontSize={tall ? "14.5px" : "13px"}
      fontWeight={700}
      textAlign="left"
      whiteSpace={tall ? "normal" : "nowrap"}
      _hover={{ bg: "sunk" }}
      onClick={() => onAsk(q)}
    >
      {q}
      {tall && <TIcon name="next" size={18} color="tx2" />}
    </Button>
  );
}

function Message({ m, children }: { m: ChatMessage; children?: React.ReactNode }) {
  if (m.role === "user")
    return (
      <Box as="li" data-mine alignSelf="flex-end" maxW="88%" px="14px" py="9px" borderRadius="18px 18px 5px 18px" bg="tx" color="bg" fontSize="14.5px" lineHeight={1.45} whiteSpace="pre-wrap" overflowWrap="anywhere">
        {m.about && (
          <Text fontSize="12px" fontWeight={700} opacity={0.8}>
            About {m.about}
          </Text>
        )}
        {m.text}
      </Box>
    );
  return (
    <Box as="li" fontSize="14.5px" lineHeight={1.55} overflowWrap="anywhere">
      <Words text={m.text} />
      {children}
    </Box>
  );
}

/** Bold and short lists, and nothing else: no links, no pictures, no markup from outside. */
function Words({ text }: { text: string }) {
  const bold = (line: string) => line.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part.replace(/(^|\s)\*(\S[^*]*)\*/g, "$1$2")));
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      blocks.push({ list: false, lines: [] });
      continue;
    }
    const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    const at = blocks.at(-1);
    if (at && at.list === Boolean(item) && at.lines.length) at.lines.push(item ? item[1] : line);
    else blocks.push({ list: Boolean(item), lines: [item ? item[1] : line] });
  }
  return (
    <Grid gap="8px">
      {blocks
        .filter((b) => b.lines.length)
        .map((b, i) =>
          b.list ? (
            <Grid as="ul" key={i} gap="4px" pl="18px" m={0} sx={{ listStyleType: "disc" }}>
              {b.lines.map((l, j) => (
                <li key={j}>{bold(l)}</li>
              ))}
            </Grid>
          ) : (
            <Text key={i} whiteSpace="pre-wrap">
              {b.lines.map((l, j) => (
                <span key={j}>
                  {j > 0 && "\n"}
                  {bold(l)}
                </span>
              ))}
            </Text>
          ),
        )}
    </Grid>
  );
}

function Dots({ label }: { label: string }) {
  return (
    <Flex role="status" align="center" gap="10px" color="tx2" fontSize="13.5px" fontWeight={600}>
      <Flex gap="4px" aria-hidden>
        {[0, 1, 2].map((i) => (
          <Box
            key={i}
            w="7px"
            h="7px"
            borderRadius="full"
            bg="ac"
            sx={{ "@keyframes ask-dot": { "0%, 60%, 100%": { opacity: 0.25 }, "30%": { opacity: 1 } }, animation: `ask-dot 1.2s ${i * 0.16}s infinite`, "@media (prefers-reduced-motion: reduce)": { animation: "none", opacity: 0.6 } }}
          />
        ))}
      </Flex>
      {label}
    </Flex>
  );
}
