import { Box, Button, Flex, Grid, Text } from "@chakra-ui/react";
import { useState, type FormEvent } from "react";
import { useNarrow } from "@/components/layout/narrow";
import { TIcon } from "@/components/ui/icons";
import { Btn, Card, Chip, Face, IconBtn, Note, Sheet, Sub, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { useAddChecklistItems, useChecklistSuggestionsQuery, useRemoveChecklistItem, useUpdateChecklistItem } from "@/modules/trips/hooks/useTrips";
import type { ChecklistCategory, ChecklistItem } from "@/modules/trips/types/trip-extras.types";
import { useAuthStore } from "@/store/authStore";
import { dayWords, daysBetween, firstName, todayYmd } from "@/utils/words";
import { Field, Pick, SaveButton } from "./booked/form-kit";

const GROUPS: { key: ChecklistCategory; title: string }[] = [
  { key: "packing", title: "In the bag" },
  { key: "documents", title: "Papers" },
  { key: "todo", title: "Before you go" },
];

/** The packing list: tick, add, hand out, take off. */
export function PackTab() {
  const narrow = useNarrow();
  const { trip, people, canEdit } = usePlan();
  const say = useSay();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const update = useUpdateChecklistItem(trip.id);
  const remove = useRemoveChecklistItem(trip.id);
  const add = useAddChecklistItems(trip.id);
  const asked = useChecklistSuggestionsQuery(trip.id);
  const [form, setForm] = useState<Partial<ChecklistItem> | null>(null);
  const [all, setAll] = useState(false);
  /** Ticks on their way to the server, shown as if they were there. */
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const done = (i: ChecklistItem) => ticks[i.id] ?? i.done;

  const items = trip.checklist;
  const known = new Set(items.map((i) => i.text.trim().toLowerCase()));
  // The ones with a reason are about this trip, so they come first.
  const ideas = canEdit ? (asked.data?.suggestions ?? []).filter((s) => !known.has(s.text.trim().toLowerCase())).sort((a, b) => Number(!a.reason) - Number(!b.reason)) : [];
  const shown = all ? ideas : ideas.slice(0, 6);
  const bad = (e: unknown) => say(getApiErrorMessage(e), { tone: "bad" });

  const tick = async (item: ChecklistItem) => {
    const want = !done(item);
    setTicks((t) => ({ ...t, [item.id]: want }));
    try {
      await update.mutateAsync({ id: item.id, done: want });
    } catch (e) {
      bad(e);
    }
    setTicks(({ [item.id]: _, ...rest }) => rest);
  };
  const drop = (item: ChecklistItem) =>
    remove.mutate(item.id, {
      onSuccess: () => {
        setForm(null);
        const { id: _, ...again } = item;
        say(`${item.text} is off the list`, { undo: () => add.mutate([again], { onError: bad }) });
      },
      onError: bad,
    });
  const take = (list: typeof ideas) => add.mutate(list.map((s) => ({ text: s.text, category: s.category })), { onError: bad });
  const taking = (text: string) => add.isPending && add.variables.some((v) => v.text === text);

  return (
    <Grid gap="16px" templateColumns={narrow ? "minmax(0, 1fr)" : { base: "minmax(0, 1fr)", lg: "minmax(300px, 1fr) minmax(0, 2.4fr)" }} alignItems="start">
      <Grid gap="16px" position={narrow ? "static" : { lg: "sticky" }} top="84px">
        <Bag packed={items.filter(done).length} all={items.length} />
        {canEdit && (
          <Btn size="lg" icon="plus" onClick={() => setForm({})}>
            Add something
          </Btn>
        )}
        {asked.error && items.length === 0 && canEdit && (
          <Note icon="wifioff" action={<Button size="sm" variant="secondary" onClick={() => void asked.refetch()}>Try again</Button>}>
            Couldn’t get ideas for this trip.
          </Note>
        )}
      </Grid>
      <Grid gap="16px" templateColumns="repeat(auto-fit, minmax(min(100%, 290px), 1fr))" alignItems="start">
        {GROUPS.map((g) => {
          const mine = items.filter((i) => (GROUPS.some((x) => x.key === i.category) ? i.category : "todo") === g.key);
          if (mine.length === 0) return null;
          return (
            <Card key={g.key} as="section" aria-label={g.title} p="14px 6px 6px">
              <Flex px="8px" align="baseline" gap="8px" mb="4px">
                <Title as="h2" size={18} flex={1}>
                  {g.title}
                </Title>
                <Sub className="num">
                  {mine.filter(done).length} of {mine.length}
                </Sub>
              </Flex>
              {mine.map((item) => (
                <Row key={item.id} item={item} done={done(item)} onTick={canEdit ? () => void tick(item) : undefined} onMore={canEdit ? () => setForm(item) : undefined} />
              ))}
            </Card>
          );
        })}
        {ideas.length > 0 && (
          <Card as="section" aria-label="Because of your plan" p="14px 6px 6px">
            <Flex px="8px" align="center" gap="8px">
              <Box flex={1}>
                <Title as="h2" size={18}>
                  Because of your plan
                </Title>
                <Sub>From your days, your bookings and the weather</Sub>
              </Box>
              {ideas.length > 1 && (
                <Button size="sm" variant="ghost" isDisabled={add.isPending} onClick={() => take(ideas)}>
                  Add all
                </Button>
              )}
            </Flex>
            {shown.map((s) => (
              <Flex key={s.text} align="center" gap="10px" minH="56px" pl="8px" py="4px">
                <Box flex={1} minW={0}>
                  <Text fontSize="14.5px" fontWeight={700} lineHeight={1.3}>
                    {s.text}
                  </Text>
                  <Sub>{s.reason ?? GROUPS.find((g) => g.key === s.category)?.title}</Sub>
                </Box>
                <IconBtn icon="plus" label={`Add ${s.text}`} bg="sunk" color="ac" isLoading={taking(s.text)} isDisabled={add.isPending} onClick={() => take([s])} />
              </Flex>
            ))}
            {ideas.length > shown.length && (
              <Button variant="ghost" size="sm" onClick={() => setAll(true)}>
                See all {ideas.length}
              </Button>
            )}
          </Card>
        )}
      </Grid>
      {form && <ItemForm key={form.id ?? "new"} draft={form} onClose={() => setForm(null)} onDrop={form.id ? () => drop(form as ChecklistItem) : undefined} dropping={remove.isPending} me={me} people={people} />}
    </Grid>
  );
}

/** The suitcase, filling up as things go in. */
function Bag({ packed, all }: { packed: number; all: number }) {
  const { trip, canEdit } = usePlan();
  const days = daysBetween(todayYmd(), trip.startDate.slice(0, 10));
  const left = all - packed;
  const title = all === 0 ? "An empty bag" : left === 0 ? "All packed" : `${packed} of ${all} in the bag`;
  const line =
    all === 0
      ? canEdit
        ? "Add your own, or start with what this trip needs."
        : "Nobody has added anything yet."
      : left === 0
        ? days === 1
          ? "Get some sleep. You leave tomorrow."
          : days === 0
            ? "You leave today. Have a good one."
            : days < 0
              ? "Nothing left to do."
              : `Ready, with ${days} days to spare.`
        : days === 0
          ? `You leave today. ${left} to go.`
          : days === 1
            ? `You leave tomorrow. ${left} to go.`
            : days > 7 && packed < 3
              ? `${days} days left. No rush.`
              : days > 1 && packed < 3
                ? `${days} days left.`
                : `Nicely done. ${left} to go.`;
  const full = all === 0 ? 0 : Math.max(0.04, packed / all);
  return (
    <Flex align="center" gap="18px" p={{ base: "16px", md: "20px" }} borderRadius="xl" bg="hero" color="onHero" role="status">
      <Box as="svg" viewBox="0 0 92 100" w="104px" flexShrink={0} aria-hidden>
        <path d="M32 18V9a5 5 0 0 1 5-5h18a5 5 0 0 1 5 5v9" fill="none" stroke="currentColor" strokeWidth="5" />
        <rect x="6" y="18" width="80" height="70" rx="14" fill="#fff" />
        <clipPath id="bag">
          <rect x="9" y="21" width="74" height="64" rx="11" />
        </clipPath>
        <g clipPath="url(#bag)">
          <rect x="9" y="21" width="74" height="64" fill="#ffd43b" style={{ transform: `translateY(${64 * (1 - full)}px)`, transition: "transform .6s cubic-bezier(.3,1.3,.5,1)" }} />
        </g>
        <path d="M28 18v70M64 18v70" stroke="#08302c" strokeOpacity=".25" strokeWidth="4" />
        <circle cx="22" cy="93" r="5" fill="currentColor" />
        <circle cx="70" cy="93" r="5" fill="currentColor" />
      </Box>
      <Box>
        <Title as="h2" size={27} color="inherit">
          {title}
        </Title>
        <Text mt="4px" fontSize="14px" lineHeight={1.4} className="num">
          {line}
        </Text>
      </Box>
    </Flex>
  );
}

function Row({ item, done, onTick, onMore }: { item: ChecklistItem; done: boolean; onTick?: () => void; onMore?: () => void }) {
  const { people } = usePlan();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const at = people.findIndex((p) => p.id === item.assigneeId);
  const who = people[at];
  const line = [who ? (who.id === me ? "You have this" : `${firstName(who.name)} has this`) : people.length > 1 && "Shared by everyone", item.dueDate && `by ${dayWords(item.dueDate)}`].filter(Boolean).join(", ");
  return (
    <Flex align="center" borderRadius="14px" _hover={onTick && { bg: "sunk" }}>
      <Button type="button" role="checkbox" aria-checked={done} variant="unstyled" display="flex" alignItems="center" justifyContent="flex-start" gap="12px" flex={1} minW={0} h="auto" minH="56px" px="8px" py="6px" textAlign="left" whiteSpace="normal" borderRadius="14px" isDisabled={!onTick} _disabled={{ opacity: 1, cursor: "default" }} onClick={onTick}>
        <Flex w="28px" h="28px" align="center" justify="center" borderRadius="9px" borderWidth="2px" borderColor={done ? "fill" : onTick ? "tx2" : "ln2"} bg={done ? "fill" : "transparent"} color="onFill" flexShrink={0} transition="background .15s">
          {done && (
            <Box display="flex" animation="t-pop .25s cubic-bezier(.3,1.6,.5,1)">
              <TIcon name="check" size={18} />
            </Box>
          )}
        </Flex>
        <Box minW={0}>
          <Text fontSize="14.5px" fontWeight={700} lineHeight={1.3} textDecoration={done ? "line-through" : undefined} overflowWrap="anywhere">
            {item.text}
          </Text>
          {line && <Sub fontWeight={500}>{line}</Sub>}
        </Box>
      </Button>
      {onMore ? (
        <Button type="button" variant="unstyled" display="flex" alignItems="center" justifyContent="center" w="44px" minW="44px" h="44px" borderRadius="full" aria-label={`Change ${item.text}`} title="Change it" color="tx2" onClick={onMore}>
          {who ? <Face person={who} index={at} size={30} /> : <TIcon name="more" size={20} />}
        </Button>
      ) : (
        who && <Face person={who} index={at} size={30} mr="8px" />
      )}
    </Flex>
  );
}

function ItemForm({ draft, onClose, onDrop, dropping, me, people }: { draft: Partial<ChecklistItem>; onClose: () => void; onDrop?: () => void; dropping: boolean; me: string; people: { id: string; name: string }[] }) {
  const { trip } = usePlan();
  const say = useSay();
  const add = useAddChecklistItems(trip.id);
  const update = useUpdateChecklistItem(trip.id);
  const [text, setText] = useState(draft.text ?? "");
  const [category, setCategory] = useState<ChecklistCategory>(draft.category ?? "packing");
  const [who, setWho] = useState(draft.assigneeId ?? "");
  const [wrong, setWrong] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const what = text.trim();
    if (!what) return setWrong("Say what it is first.");
    try {
      // An empty name hands it back to everyone.
      if (draft.id) await update.mutateAsync({ id: draft.id, text: what, category, assigneeId: who });
      else await add.mutateAsync([{ text: what, category, ...(who && { assigneeId: who }) }]);
      onClose();
      if (!draft.id) say(`${what} is on the list`);
    } catch (err) {
      setWrong(getApiErrorMessage(err));
    }
  };
  return (
    <Sheet isOpen onClose={onClose} title={draft.id ? "Change it" : "Add to the bag"}>
      <Grid as="form" noValidate gap="16px" onSubmit={(e: FormEvent) => void submit(e)}>
        <Field label="What is it?" value={text} onChange={setText} maxLength={200} placeholder="Snorkel, beach towel" autoFocus={!draft.id} />
        <Pick label="Where does it go?">
          {GROUPS.map((g) => (
            <Chip key={g.key} on={g.key === category} onClick={() => setCategory(g.key)}>
              {g.title}
            </Chip>
          ))}
        </Pick>
        {people.length > 1 && (
          <Pick label="Who carries it?">
            <Chip on={!who} onClick={() => setWho("")}>
              Everyone
            </Chip>
            {[...people]
              .sort((a, b) => Number(b.id === me) - Number(a.id === me))
              .map((p) => (
                <Chip key={p.id} on={who === p.id} onClick={() => setWho(p.id)}>
                  {p.id === me ? "Me" : firstName(p.name)}
                </Chip>
              ))}
          </Pick>
        )}
        {wrong && (
          <Note tone="bad" icon="warn" role="alert">
            {wrong}
          </Note>
        )}
        <SaveButton busy={add.isPending || update.isPending}>{draft.id ? "Save" : "Add"}</SaveButton>
        {onDrop && (
          <Btn variant="danger" icon="trash" isLoading={dropping} onClick={onDrop}>
            Take it off the list
          </Btn>
        )}
      </Grid>
    </Sheet>
  );
}
