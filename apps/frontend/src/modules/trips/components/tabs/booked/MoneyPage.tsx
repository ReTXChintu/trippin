import { Box, Button, Flex, Grid, Select, Text } from "@chakra-ui/react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useNarrow } from "@/components/layout/narrow";
import { Bones, Btn, Card, Chip, Disc, Face, LinkRow, Note, Nothing, Sheet, Sub, Tag, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { usePlan, type Person } from "@/modules/itinerary/components/trip/usePlan";
import { useTripLinksQuery } from "@/modules/suite/hooks/useTripLinks";
import type { SpendlogSummary } from "@/modules/suite/types/suite.types";
import { formatMinor } from "@/modules/suite/utils/promo-dismissal";
import { useBudgetQuery, useRemoveExpense, useSaveExpense } from "@/modules/trips/hooks/useTrips";
import { EXPENSE_CATEGORIES, type BudgetSummary, type Expense, type ExpenseCategory } from "@/modules/trips/types/trip-extras.types";
import { formatMoney } from "@/modules/trips/utils/money";
import { addDays } from "@/modules/trips/utils/stay.utils";
import { useAuthStore } from "@/store/authStore";
import { dayWords, firstName, listWords, longDay, plural, todayYmd } from "@/utils/words";
import { CurrencyField, Field, MoneyField, SaveButton } from "./form-kit";
import { SPEND_KINDS } from "./kinds";

/** What the trip comes to, what was spent, and who owes whom. */
export function MoneyPage() {
  const narrow = useNarrow();
  const { trip, people } = usePlan();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const { data, isLoading, error, refetch, isFetching } = useBudgetQuery(trip.id);
  const [form, setForm] = useState<Partial<Expense> | null>(null);
  if (isLoading) return <Bones rows={3} h={140} />;
  if (!data) {
    return (
      <Note
        tone="warn"
        icon="warn"
        action={
          <Button size="sm" variant="secondary" isLoading={isFetching} onClick={() => void refetch()}>
            Try again
          </Button>
        }
      >
        {getApiErrorMessage(error)}
      </Note>
    );
  }
  const who = (id: string) => {
    const at = people.findIndex((p) => p.id === id);
    return { index: Math.max(at, 0), person: people[at] ?? { name: data.members.find((m) => m.id === id)?.name ?? "Someone" }, name: id === me ? "You" : firstName(people[at]?.name ?? data.members.find((m) => m.id === id)?.name ?? "Someone") };
  };
  return (
    <>
      <Grid gap="16px" templateColumns={narrow ? "minmax(0, 1fr)" : { base: "minmax(0, 1fr)", lg: "minmax(0, 1.1fr) minmax(0, 1fr)" }} alignItems="start">
        <Grid gap="16px">
          <Comes data={data} />
          <FromSpendLog budget={data.budgetAmount} currency={data.currency} />
          <ByDay data={data} />
        </Grid>
        <Grid gap="16px">
          {people.length > 1 && <Settle data={data} who={who} />}
          <Paid data={data} who={who} onAdd={() => setForm({})} onOpen={setForm} />
        </Grid>
      </Grid>
      {form && <ExpenseForm key={form.id ?? "new"} draft={form} data={data} me={me} onClose={() => setForm(null)} />}
    </>
  );
}

type Who = (id: string) => { person: Pick<Person, "name"> & Partial<Person>; index: number; name: string };

/** A block with a heading, as every part of this page is. */
function Part({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <Card as="section" aria-label={title} p={{ base: "14px", md: "18px" }}>
      <Flex align="center" gap="10px" mb="10px" flexWrap="wrap">
        <Title as="h2" size={19} flex="1 1 auto">
          {title}
        </Title>
        {aside}
      </Flex>
      {children}
    </Card>
  );
}

/** The whole bill: what's booked and planned, and what was paid on top. */
function Comes({ data }: { data: BudgetSummary }) {
  const { openSheet, isOwner, canEdit } = usePlan();
  const money = (n: number) => formatMoney(Math.round(n), data.currency);
  const paid = data.spent.byCategory;
  // A bed or a ticket may also be written down once it's paid: take the larger of the two, not both.
  const sums: Record<ExpenseCategory, number> = {
    ...paid,
    stay: Math.max(data.planned.stays, paid.stay),
    transport: Math.max(data.planned.bookings, paid.transport),
    activities: Math.max(data.planned.activities, paid.activities),
  };
  const kinds = EXPENSE_CATEGORIES.filter((c) => sums[c] > 0);
  const total = kinds.reduce((n, c) => n + sums[c], 0);
  const budget = data.budgetAmount;
  const over = budget !== undefined ? total - budget : 0;
  const { nightsWithoutPrice, unconverted } = data.planned;
  return (
    <Card p={{ base: "14px", md: "18px" }}>
      <Flex gap="14px 24px" flexWrap="wrap" align="flex-end">
        <Box flex="1 1 auto">
          <Sub fontWeight={600}>Your plan comes to</Sub>
          <Text fontFamily="heading" fontWeight={800} fontSize="38px" lineHeight={1.1} className="num">
            {money(total)}
          </Text>
        </Box>
        {budget !== undefined ? (
          <Tag tone={over > 0 ? "bad" : "good"} fontSize="13px" minH="32px" px="13px">
            {over > 0 ? `${money(over)} over your ${money(budget)}` : `${money(-over)} left of ${money(budget)}`}
          </Tag>
        ) : (
          (isOwner || canEdit) && (
            <Btn size="sm" variant="secondary" icon="rupee" onClick={() => openSheet({ t: "settings" })}>
              Set a budget
            </Btn>
          )
        )}
      </Flex>
      {total > 0 ? (
        <>
          <Flex mt="14px" h="16px" gap="2px" borderRadius="full" overflow="hidden" bg="sunk" role="img" aria-label={listWords(kinds.map((c) => `${SPEND_KINDS[c].label} ${money(sums[c])}`))}>
            {kinds.map((c) => (
              <Box key={c} flex={`${sums[c]} 1 0`} minW="4px" bg={SPEND_KINDS[c].color} />
            ))}
          </Flex>
          <Grid mt="12px" gap="6px 24px" templateColumns={{ base: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }}>
            {kinds.map((c) => (
              <Flex key={c} align="center" gap="9px" fontSize="14px">
                <Box w="12px" h="12px" borderRadius="4px" bg={SPEND_KINDS[c].color} flexShrink={0} />
                <Text flex={1}>{SPEND_KINDS[c].label}</Text>
                <Text fontWeight={700} className="num">
                  {money(sums[c])}
                </Text>
              </Flex>
            ))}
          </Grid>
          <Sub mt="12px" className="num">
            {money(data.spent.total)} written down as paid so far. {money(data.planned.total)} booked or planned.
          </Sub>
        </>
      ) : (
        <Sub mt="10px">Prices of stays, bookings and tickets add up here, and so does what you pay on the way.</Sub>
      )}
      {(nightsWithoutPrice > 0 || unconverted > 0) && (
        <Note mt="12px" icon="note">
          {[
            nightsWithoutPrice > 0 && `${plural(nightsWithoutPrice, "night has", "nights have")} no price yet.`,
            unconverted > 0 && `${plural(unconverted, "price")} in another currency couldn’t be converted, so ${unconverted === 1 ? "it’s" : "they’re"} not counted.`,
          ]
            .filter(Boolean)
            .join(" ")}
        </Note>
      )}
    </Card>
  );
}

/** What SpendLog says was really spent, when the trip is linked to it. */
function FromSpendLog({ budget, currency }: { budget?: number; currency: string }) {
  const { trip, goTo } = usePlan();
  const on = Boolean(trip.links?.spendlog?.enabled);
  const { data, isLoading } = useTripLinksQuery(trip.id, { enabled: on });
  if (!on) return null;
  const app = data?.apps.spendlog;
  const sum = app?.summary as SpendlogSummary | null | undefined;
  const url = app?.url ?? sum?.url;
  const spent = sum ? sum.totalSpentMinor / 100 : 0;
  const compare = sum && budget !== undefined && sum.currency === currency;
  const money = (minor: number) => formatMinor(minor, sum?.currency ?? currency);
  return (
    <Part
      title="Spent, says SpendLog"
      aside={
        url ? (
          <Btn as="a" {...{ href: url, target: "_blank", rel: "noreferrer" }} size="sm" variant="secondary" icon="link">
            Open SpendLog
          </Btn>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => goTo("crew", "apps")}>
            See the link
          </Button>
        )
      }
    >
      {isLoading ? (
        <Bones rows={1} h={52} />
      ) : sum ? (
        <>
          <Text fontFamily="heading" fontWeight={800} fontSize="28px" lineHeight={1.15} className="num">
            {money(sum.totalSpentMinor)}
          </Text>
          {compare && (
            <Sub className="num" color={spent > budget ? "crit" : "tx2"}>
              {spent > budget ? `${formatMoney(spent - budget, currency)} over your budget` : `${formatMoney(budget - spent, currency)} left of your budget`}
            </Sub>
          )}
          <Sub mt="6px" className="num">
            {[
              `Your share is ${money(sum.myShareMinor)}`,
              sum.iOweMinor > 0 && `you owe ${money(sum.iOweMinor)}`,
              sum.owedToMeMinor > 0 && `you get back ${money(sum.owedToMeMinor)}`,
              plural(sum.transactionCount, "payment"),
            ]
              .filter(Boolean)
              .join(", ")}
            .
          </Sub>
        </>
      ) : (
        <Sub>
          {app?.status === "error"
            ? "The link to SpendLog stopped working. See it under Crew."
            : app?.summaryError
              ? `${app.summaryError}. The rest of your trip works as usual.`
              : app?.status === "pending"
                ? "Setting up the SpendLog trip."
                : "Nothing in SpendLog yet."}
        </Sub>
      )}
    </Part>
  );
}

/** What was paid on each day of the trip. */
function ByDay({ data }: { data: BudgetSummary }) {
  const { trip } = usePlan();
  const from = trip.startDate.slice(0, 10);
  const to = trip.endDate.slice(0, 10);
  const by = new Map<string, number>();
  for (const e of data.expenses) by.set(e.date, (by.get(e.date) ?? 0) + e.amountInTripCurrency);
  const days: string[] = [];
  for (let d = from; d <= to && days.length < 60; d = addDays(d, 1)) days.push(d);
  if (!days.some((d) => by.get(d))) return null;
  const most = Math.max(...days.map((d) => by.get(d) ?? 0), 1);
  const outside = data.expenses.filter((e) => e.date < from || e.date > to).reduce((n, e) => n + e.amountInTripCurrency, 0);
  const money = (n: number) => formatMoney(Math.round(n), data.currency);
  const today = todayYmd();
  return (
    <Part title="Paid each day">
      <Flex align="flex-end" gap={days.length > 14 ? "3px" : "8px"} overflowX="auto" role="list" pt="4px">
        {days.map((d, i) => {
          const n = by.get(d) ?? 0;
          return (
            <Flex key={d} role="listitem" aria-label={`${longDay(d)}, ${money(n)}`} title={`${longDay(d)}: ${money(n)}`} direction="column" align="center" gap="5px" flex="1 1 0" minW={days.length > 14 ? "14px" : "30px"}>
              <Box w="full" maxW="40px" h={`${n > 0 ? Math.max(6, Math.round((n / most) * 92)) : 4}px`} bg={n > 0 ? "c1" : "sunk"} borderRadius="7px 7px 3px 3px" />
              <Text aria-hidden fontSize="12px" fontWeight={d === today ? 800 : 600} color={d === today ? "ac" : "tx2"} className="num" visibility={days.length > 14 && i % 2 ? "hidden" : undefined}>
                {Number(d.slice(8))}
              </Text>
            </Flex>
          );
        })}
      </Flex>
      {outside > 0 && (
        <Sub mt="8px" className="num">
          Another {money(outside)} was paid before or after the trip.
        </Sub>
      )}
    </Part>
  );
}

/** The fewest payments that make everyone even. */
function Settle({ data, who }: { data: BudgetSummary; who: Who }) {
  const money = (n: number) => formatMoney(n, data.currency);
  return (
    <Part title="Who owes who">
      {data.expenses.length === 0 ? (
        <Sub>Write down what you pay for the group, and this works out who pays who back.</Sub>
      ) : (
        <>
          {data.settlements.length === 0 && (
            <Note tone="good" icon="check">
              Everyone is even.
            </Note>
          )}
          {data.settlements.map((s, i) => {
            const from = who(s.from);
            const to = who(s.to);
            return (
              <Flex key={`${s.from}-${s.to}`} align="center" gap="10px" py="9px" borderTopWidth={i ? "1px" : 0} borderColor="ln">
                <Face person={from.person} index={from.index} size={34} />
                <Text flex={1} minW={0} fontSize="14.5px">
                  <b>{from.name}</b> {from.name === "You" ? "owe" : "owes"} <b>{to.name === "You" ? "you" : to.name}</b>
                </Text>
                <Text fontWeight={800} className="num">
                  {money(s.amount)}
                </Text>
              </Flex>
            );
          })}
          <Box as="details" mt="8px" fontSize="13px" color="tx2">
            <Box as="summary" cursor="pointer" fontWeight={700} py="8px">
              What each of you paid
            </Box>
            {data.members.map((m) => (
              <Flex key={m.id} py="5px" gap="10px" className="num" flexWrap="wrap">
                <Text flex="1 1 80px" fontWeight={700} color="tx">
                  {who(m.id).name}
                </Text>
                <Text>paid {money(m.paid)}</Text>
                <Text>share {money(m.share)}</Text>
              </Flex>
            ))}
          </Box>
        </>
      )}
    </Part>
  );
}

function Paid({ data, who, onAdd, onOpen }: { data: BudgetSummary; who: Who; onAdd: () => void; onOpen: (e: Expense) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? data.expenses : data.expenses.slice(0, 8);
  const crew = data.members.length > 1;
  const you = (id: string) => who(id).name.replace(/^You$/, "you");
  return (
    <Part
      title="Paid so far"
      aside={
        <Btn size="sm" icon="plus" onClick={onAdd}>
          Add what you paid
        </Btn>
      }
    >
      {data.expenses.length === 0 && (
        <Nothing icon="rupee" title="Nothing written down yet" py="18px">
          {crew ? "Add what you pay as you go. It’s split between everyone unless you say otherwise." : "Add what you pay as you go."}
        </Nothing>
      )}
      <Box mx="-12px">
        {shown.map((e) => (
          <LinkRow
            key={e.id}
            lead={<Disc icon={SPEND_KINDS[e.category].icon} />}
            title={e.description}
            sub={`${dayWords(e.date)}${crew ? `, ${you(e.paidBy)} paid, ${e.splitWith.length === 1 ? `just for ${you(e.splitWith[0])}` : `split ${e.splitWith.length} ways`}` : ""}`}
            aside={
              <Box textAlign="right" flexShrink={0} className="num">
                <Text fontWeight={800} fontSize="14.5px">
                  {formatMoney(e.amountInTripCurrency, data.currency)}
                </Text>
                {e.currency !== data.currency && <Sub>{formatMoney(e.amount, e.currency)}</Sub>}
              </Box>
            }
            onClick={() => onOpen(e)}
          />
        ))}
      </Box>
      {data.expenses.length > shown.length && (
        <Button mt="6px" variant="ghost" onClick={() => setAll(true)}>
          See all {data.expenses.length}
        </Button>
      )}
    </Part>
  );
}

function ExpenseForm({ draft, data, me, onClose }: { draft: Partial<Expense>; data: BudgetSummary; me: string; onClose: () => void }) {
  const { trip } = usePlan();
  const say = useSay();
  const save = useSaveExpense(trip.id);
  const remove = useRemoveExpense(trip.id);
  const today = todayYmd();
  const from = trip.startDate.slice(0, 10);
  const [e, setE] = useState<Partial<Expense>>({
    category: "food",
    currency: trip.currency,
    date: today >= from && today <= trip.endDate.slice(0, 10) ? today : from,
    paidBy: me,
    splitWith: data.members.map((m) => m.id),
    ...draft,
  });
  const [wrong, setWrong] = useState<string | null>(null);
  const set = (fields: Partial<Expense>) => setE((was) => ({ ...was, ...fields }));
  const split = e.splitWith ?? [];
  const name = (id: string) => (id === me ? "You" : firstName(data.members.find((m) => m.id === id)?.name ?? "Someone"));
  const input = (x: Expense) => ({ description: x.description, category: x.category, amount: x.amount, currency: x.currency, date: x.date, paidBy: x.paidBy, splitWith: x.splitWith });

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const bad = !e.description?.trim() ? "What was it for?" : !e.amount || e.amount <= 0 ? "How much was it?" : !e.date ? "Which day was it?" : split.length === 0 ? "Who was it for? Pick at least one person." : null;
    setWrong(bad);
    if (bad) return;
    try {
      await save.mutateAsync({ id: draft.id, ...input({ ...(e as Expense), description: e.description!.trim() }) });
      onClose();
      say(draft.id ? "Saved" : `${formatMoney(e.amount!, e.currency!)} added`);
    } catch (err) {
      setWrong(getApiErrorMessage(err));
    }
  };
  const drop = () =>
    remove.mutate(draft.id!, {
      onSuccess: () => {
        onClose();
        say(`${draft.description} is off the list`, { undo: () => save.mutate(input(draft as Expense), { onError: (err) => say(getApiErrorMessage(err), { tone: "bad" }) }) });
      },
      onError: (err) => setWrong(getApiErrorMessage(err)),
    });

  return (
    <Sheet isOpen onClose={onClose} title={draft.id ? "What was paid" : "Add what you paid"} width={460}>
      <Grid as="form" noValidate gap="14px" onSubmit={(ev: FormEvent) => void submit(ev)}>
        <Field label="What for?" value={e.description} onChange={(description) => set({ description })} maxLength={120} placeholder="Dinner, scooter, tickets" />
        <Grid templateColumns="1fr 120px" gap="12px">
          <MoneyField label="How much" value={e.amount} onChange={(amount) => set({ amount })} />
          <CurrencyField value={e.currency ?? trip.currency} home={trip.currency} onChange={(currency) => set({ currency })} />
        </Grid>
        <Flex role="group" aria-label="What kind" gap="8px" flexWrap="wrap">
          {EXPENSE_CATEGORIES.map((c) => (
            <Chip key={c} icon={SPEND_KINDS[c].icon} on={e.category === c} onClick={() => set({ category: c })}>
              {SPEND_KINDS[c].label}
            </Chip>
          ))}
        </Flex>
        <Field label="Day" type="date" value={e.date} onChange={(date) => set({ date })} />
        {data.members.length > 1 && (
          <>
            <Field label="Who paid?">
              <Select value={e.paidBy} onChange={(ev) => set({ paidBy: ev.target.value })}>
                {data.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === me ? `You (${m.name})` : m.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Box>
              <Text fontSize="13px" fontWeight={700} mb="8px">
                Who was it for?
              </Text>
              <Flex role="group" aria-label="Who was it for?" gap="8px" flexWrap="wrap">
                {data.members.map((m) => {
                  const on = split.includes(m.id);
                  return (
                    <Chip key={m.id} on={on} icon={on ? "check" : undefined} onClick={() => set({ splitWith: on ? split.filter((x) => x !== m.id) : [...split, m.id] })}>
                      {name(m.id)}
                    </Chip>
                  );
                })}
              </Flex>
              {split.length > 1 && Boolean(e.amount) && (
                <Sub mt="8px" className="num">
                  {formatMoney(e.amount! / split.length, e.currency ?? trip.currency)} each
                </Sub>
              )}
            </Box>
          </>
        )}
        {wrong && (
          <Note tone="bad" icon="warn" role="alert">
            {wrong}
          </Note>
        )}
        <SaveButton busy={save.isPending}>{draft.id ? "Save" : "Add it"}</SaveButton>
        {draft.id && (
          <Btn variant="danger" icon="trash" isLoading={remove.isPending} onClick={drop}>
            Take it off
          </Btn>
        )}
      </Grid>
    </Sheet>
  );
}
