import { Box, Button, Flex, Grid, Input, Text, Textarea } from "@chakra-ui/react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { TIcon } from "@/components/ui/icons";
import { Bones, Btn, Card, Chip, Disc, Face, Faces, IconBtn, LinkRow, Note, Photo, Sheet, Sub, Tag, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { getApiErrorMessage } from "@/lib/api";
import { usePlan, type Person } from "@/modules/itinerary/components/trip/usePlan";
import { lookOfPlace } from "@/modules/places/utils/place-look";
import { ConnectedApps } from "@/modules/suite/components/ConnectedApps";
import {
  useAddComment,
  useAddTripMember,
  useCommentsQuery,
  useDeleteComment,
  useInviteLink,
  useRemovePendingTripMember,
  useRemoveTripMember,
  useSetMemberRole,
  useTripMembersQuery,
} from "@/modules/trips/hooks/useTrips";
import type { TripComment } from "@/modules/trips/types/trip-collab.types";
import { fameOf, whenWords } from "@/modules/trips/utils/trip-places";
import { useAuthStore } from "@/store/authStore";
import { ago, daysBetween, firstName, plural, todayYmd } from "@/utils/words";
import { Field, Pick } from "./booked/form-kit";

const ROLE_WORDS = { owner: "Owner", editor: "Can edit", viewer: "Can vote" } as const;
const ROLES = [
  ["editor", "Edit the plan"],
  ["viewer", "View and vote"],
] as const;
type Role = (typeof ROLES)[number][0];

/** Who's coming, what they want, the shared money and photos, and what everyone is saying. */
export function CrewTab({ view }: { view: string | null }) {
  const { trip } = usePlan();
  const apps = useRef<HTMLDivElement>(null);
  const talk = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const at = view === "talk" ? talk : view === "apps" ? apps : null;
    at?.current?.scrollIntoView({ block: "center" });
  }, [view]);
  return (
    <Grid gap="16px" templateColumns={{ base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))", xl: "minmax(280px, 1fr) minmax(0, 1.25fr) minmax(0, 1.25fr)" }} alignItems="start">
      <Grid gap="16px">
        <People />
        <Wanted />
      </Grid>
      <Box ref={apps} order={{ base: 3, lg: 0 }} gridRow={{ lg: "2", xl: "auto" }} gridColumn={{ lg: "1 / -1", xl: "auto" }}>
        <ConnectedApps tripId={trip.id} />
      </Box>
      <Box ref={talk}>
        <Talk focus={view === "talk"} />
      </Box>
    </Grid>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card as="section" aria-label={title} p={{ base: "14px", md: "18px" }}>
      <Title as="h2" size={20} mb="8px">
        {title}
      </Title>
      {children}
    </Card>
  );
}

function People() {
  const { trip, people, isOwner, canEdit } = usePlan();
  const say = useSay();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const { data } = useTripMembersQuery(trip.id);
  const withdraw = useRemovePendingTripMember(trip.id);
  const [open, setOpen] = useState<Person | "invite" | null>(null);
  const emailOf = (id: string) => data?.members.find((m) => m.id === id)?.email;
  return (
    <Part title="Who’s coming">
      <Box mx="-8px">
        {people.map((p, i) => {
          const mayChange = isOwner && p.role !== "owner";
          return (
            <Flex
              key={p.id}
              {...(mayChange && { as: "button", type: "button", "aria-label": `${p.name}, ${ROLE_WORDS[p.role]}. Change`, onClick: () => setOpen(p), _hover: { bg: "sunk" } })}
              align="center"
              gap="12px"
              w="full"
              minH="58px"
              px="8px"
              borderRadius="14px"
              textAlign="left"
            >
              <Face person={p} index={i} size={42} />
              <Box flex={1} minW={0}>
                <Text fontSize="14.5px" fontWeight={700} noOfLines={1}>
                  {p.id === me ? `${p.name} (you)` : p.name}
                </Text>
                {emailOf(p.id) && <Sub noOfLines={1}>{emailOf(p.id)}</Sub>}
              </Box>
              <Tag tone={p.role === "owner" ? "sunny" : "plain"}>{ROLE_WORDS[p.role]}</Tag>
              {mayChange && <TIcon name="next" size={18} color="tx2" />}
            </Flex>
          );
        })}
        {(data?.pending ?? []).map((p) => (
          <Flex key={p.email} minH="58px" px="8px" align="center" gap="12px">
            <Disc icon="clock" size={42} color="tx2" />
            <Box flex={1} minW={0}>
              <Text fontSize="14.5px" fontWeight={700} noOfLines={1}>
                {p.email}
              </Text>
              <Sub>Invited, joins when they first sign in</Sub>
            </Box>
            {canEdit ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Cancel the invite to ${p.email}`}
                isLoading={withdraw.isPending && withdraw.variables === p.email}
                onClick={() => withdraw.mutate(p.email, { onSuccess: () => say("Invite cancelled"), onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }) })}
              >
                Cancel
              </Button>
            ) : (
              <Tag>Invited</Tag>
            )}
          </Flex>
        ))}
      </Box>
      {people.length === 1 && <Sub mt="4px">{canEdit ? "Just you so far. Better with company?" : "Just one person so far."}</Sub>}
      {canEdit && (
        <Btn mt="12px" w="full" icon="link" onClick={() => setOpen("invite")}>
          Invite someone
        </Btn>
      )}
      {open === "invite" && <Invite onClose={() => setOpen(null)} />}
      {open && open !== "invite" && <PersonSheet person={open} email={emailOf(open.id)} onClose={() => setOpen(null)} />}
    </Part>
  );
}

/** A link to paste in the group, or an email. */
function Invite({ onClose }: { onClose: () => void }) {
  const { trip } = usePlan();
  const getLink = useInviteLink(trip.id);
  const add = useAddTripMember(trip.id);
  const [role, setRole] = useState<Role>("editor");
  const [email, setEmail] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const link = getLink.data?.role === role ? getLink.data : null;

  const run = async (work: () => Promise<string>) => {
    setSaid(null);
    setWrong(null);
    try {
      setSaid(await work());
    } catch (e) {
      setWrong(getApiErrorMessage(e));
    }
  };
  const copy = (reset = false) =>
    run(async () => {
      const { url } = await getLink.mutateAsync({ role, reset });
      const copied = await navigator.clipboard.writeText(url).then(
        () => true,
        () => false,
      );
      if (!copied) return "Here’s the link. Copy it from below.";
      return reset ? "New link copied. The old one no longer works." : "Link copied. Paste it in the group.";
    });
  const send = (e: FormEvent) => {
    e.preventDefault();
    const to = email.trim();
    if (!to.includes("@")) return setWrong("That doesn’t look like an email address.");
    void run(async () => {
      const { invited } = await add.mutateAsync(to);
      setEmail("");
      return invited ? "Invite sent. They join when they first sign in." : "They’re on the trip.";
    });
  };
  const daysLeft = link ? daysBetween(todayYmd(), todayYmd(new Date(link.expiresAt))) : 0;

  return (
    <Sheet isOpen onClose={onClose} title="Invite to the trip" sub={trip.title}>
      <Grid gap="16px">
        <Pick label="They can">
          {ROLES.map(([r, words]) => (
            <Chip
              key={r}
              on={r === role}
              onClick={() => {
                setRole(r);
                setSaid(null);
                setWrong(null);
              }}
            >
              {words}
            </Chip>
          ))}
        </Pick>
        <Btn size="lg" icon="link" isLoading={getLink.isPending} onClick={() => void copy()}>
          Copy the link
        </Btn>
        {said && (
          <Note tone="good" icon="check" role="status">
            {said}
          </Note>
        )}
        {link ? (
          <Box>
            <Input value={link.url} isReadOnly aria-label="Invite link" onFocus={(e) => e.target.select()} />
            <Flex mt="6px" align="center" justify="space-between" gap="10px" flexWrap="wrap">
              <Sub>{[daysLeft <= 0 ? "Works until tonight" : `Works for ${plural(daysLeft, "more day")}`, link.uses > 0 && `${plural(link.uses, "person has", "people have")} used it`].filter(Boolean).join(". ")}</Sub>
              <Button size="sm" variant="ghost" isDisabled={getLink.isPending} onClick={() => void copy(true)}>
                Make a new link
              </Button>
            </Flex>
          </Box>
        ) : (
          <Sub>Anyone with it can join after signing in.</Sub>
        )}
        {role === "editor" && (
          <Grid as="form" noValidate gap="10px" pt="14px" borderTopWidth="1px" borderColor="ln" onSubmit={send}>
            <Field label="Or by email" type="email" value={email} onChange={setEmail} placeholder="kabir@example.com" />
            <Button type="submit" variant="secondary" isLoading={add.isPending} isDisabled={!email.trim()}>
              Send invite
            </Button>
          </Grid>
        )}
        {wrong && (
          <Note tone="bad" icon="warn" role="alert">
            {wrong}
          </Note>
        )}
      </Grid>
    </Sheet>
  );
}

/** What one person can do on the trip. Only the owner gets here. */
function PersonSheet({ person, email, onClose }: { person: Person; email?: string; onClose: () => void }) {
  const { trip } = usePlan();
  const say = useSay();
  const setRole = useSetMemberRole(trip.id);
  const remove = useRemoveTripMember(trip.id);
  const [role, pick] = useState<Role>(person.role === "viewer" ? "viewer" : "editor");
  const [sure, setSure] = useState(false);
  const first = firstName(person.name);
  const bad = (e: unknown) => say(getApiErrorMessage(e), { tone: "bad" });
  const done = (text: string) => ({
    onSuccess: () => {
      onClose();
      say(text);
    },
    onError: bad,
  });
  return (
    <Sheet
      isOpen
      onClose={onClose}
      title={person.name}
      sub={email}
      footer={
        <Button w="full" size="lg" isDisabled={role === person.role} isLoading={setRole.isPending} onClick={() => setRole.mutate({ userId: person.id, role }, done(`${first} can ${role === "viewer" ? "view and vote" : "edit the plan"}`))}>
          Save
        </Button>
      }
    >
      <Grid gap="18px">
        <Pick label={`What can ${first} do on this trip?`}>
          {ROLES.map(([r, words]) => (
            <Chip key={r} on={r === role} onClick={() => pick(r)}>
              {words}
            </Chip>
          ))}
        </Pick>
        <Btn variant="danger" icon="trash" onClick={() => setSure(true)}>
          Remove from the trip
        </Btn>
      </Grid>
      <ConfirmDialog
        isOpen={sure}
        onClose={() => setSure(false)}
        onConfirm={() => remove.mutate(person.id, done(`${first} is off the trip`))}
        title={`Remove ${first}?`}
        description={`${first} won’t see this trip any more. You can invite them again later.`}
        confirmLabel="Remove"
        cancelLabel="Keep them"
        isDestructive
        isLoading={remove.isPending}
      />
    </Sheet>
  );
}

/** The places with the most hearts. */
function Wanted() {
  const { trip, people, places, onPlan, photo, openPlace } = usePlan();
  const wanted = [...places]
    .map(([id, p]) => ({ id, p, fans: people.filter((x) => trip.placeVotes?.[id]?.includes(x.id)) }))
    .filter((w) => w.fans.length > 0)
    .sort((a, b) => b.fans.length - a.fans.length || fameOf(b.p) - fameOf(a.p))
    .slice(0, 5);
  if (wanted.length === 0) return null;
  return (
    <Part title="Most wanted">
      <Box mx="-8px">
        {wanted.map(({ id, p, fans }) => {
          const at = onPlan.get(id);
          return (
            <LinkRow
              key={id}
              px="8px"
              lead={<Photo src={photo(id, 160)} icon={lookOfPlace(p).icon} w="48px" h="48px" borderRadius="13px" />}
              title={p.name}
              sub={[people.length < 2 ? "You want to go" : fans.length === people.length ? "Everyone wants to go" : `${fans.length} of ${people.length} want to go`, at && whenWords(at)].filter(Boolean).join(", ")}
              aside={<Faces people={fans} size={26} max={3} />}
              onClick={() => openPlace(id)}
            />
          );
        })}
      </Box>
    </Part>
  );
}

/** Everything said on the trip, oldest first, whatever it was about. */
function Talk({ focus }: { focus: boolean }) {
  const { trip, people, places, find, openPlace } = usePlan();
  const say = useSay();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const { data, isLoading, error, refetch } = useCommentsQuery(trip.id, { live: true });
  const add = useAddComment(trip.id);
  const remove = useDeleteComment(trip.id);
  const [text, setText] = useState("");
  const [all, setAll] = useState(false);
  const [gone, setGone] = useState<TripComment | null>(null);
  const said = data?.comments ?? [];
  const shown = all ? said : said.slice(-8);
  const bad = (e: unknown) => say(getApiErrorMessage(e), { tone: "bad" });
  /** The place it's about, when that's still in the trip. */
  const placeOf = (c: TripComment) => (c.targetType === "place" ? (places.has(c.targetId) ? c.targetId : undefined) : c.targetType === "stop" ? find(c.targetId)?.stop.placeId : undefined);
  const send = () => {
    if (!text.trim() || add.isPending) return;
    add.mutate({ targetType: "trip", targetId: "", text: text.trim() }, { onSuccess: () => setText(""), onError: bad });
  };
  return (
    <Part title="What everyone is saying">
      {said.length > shown.length && (
        <Button size="sm" variant="ghost" ml="-8px" onClick={() => setAll(true)}>
          See {said.length - shown.length} earlier
        </Button>
      )}
      {isLoading && <Bones rows={2} h={56} />}
      {error && !data && (
        <Note tone="warn" icon="wifioff" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
          {getApiErrorMessage(error)}
        </Note>
      )}
      {data && said.length === 0 && <Sub>{people.length > 1 ? "Nobody has said anything yet. Go first?" : "Leave a note here, and whoever joins will see it."}</Sub>}
      <Grid gap="12px" my="12px" aria-live="polite">
        {shown.map((c) => {
          const at = people.findIndex((p) => p.id === c.userId);
          const mine = c.userId === me;
          const place = placeOf(c);
          const words = (
            <>
              <Text fontSize="13px" color="tx2">
                <Text as="b" color="tx" mr="6px">
                  {mine ? "You" : firstName(people[at]?.name ?? c.userName)}
                </Text>
                {[c.targetLabel && `on ${c.targetLabel}`, ago(c.createdAt)].filter(Boolean).join(", ")}
              </Text>
              <Text fontSize="14.5px" lineHeight={1.45} whiteSpace="pre-wrap" overflowWrap="anywhere">
                {c.text}
              </Text>
            </>
          );
          return (
            <Flex key={c.id} gap="10px" align="flex-start">
              <Face person={people[at] ?? { name: c.userName }} index={Math.max(at, 0)} size={36} />
              <Flex flex={1} minW={0} bg="sunk" borderRadius="6px 18px 18px 18px" align="flex-start">
                {place ? (
                  <Button type="button" variant="unstyled" display="block" flex={1} minW={0} h="auto" px="13px" py="9px" textAlign="left" whiteSpace="normal" fontWeight={500} borderRadius="inherit" onClick={() => openPlace(place)}>
                    {words}
                  </Button>
                ) : (
                  <Box flex={1} minW={0} px="13px" py="9px">
                    {words}
                  </Box>
                )}
                {(mine || trip.userId === me) && <IconBtn icon="trash" label={`Delete “${c.text.slice(0, 40)}”`} size={40} iconSize={16} color="tx2" onClick={() => setGone(c)} />}
              </Flex>
            </Flex>
          );
        })}
      </Grid>
      <Flex
        as="form"
        gap="8px"
        align="flex-end"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          send();
        }}
      >
        <Textarea
          autoFocus={focus}
          rows={1}
          minH="48px"
          maxLength={2000}
          aria-label="Say something to the crew"
          placeholder="Say something"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          sx={{ fieldSizing: "content", maxHeight: "160px" }}
        />
        <Button type="submit" h="48px" isLoading={add.isPending} isDisabled={!text.trim()}>
          Send
        </Button>
      </Flex>
      <ConfirmDialog
        isOpen={Boolean(gone)}
        onClose={() => setGone(null)}
        onConfirm={() => gone && remove.mutate(gone.id, { onSettled: () => setGone(null), onError: bad })}
        title="Delete this?"
        description={`“${gone?.text ?? ""}”`}
        confirmLabel="Delete"
        isDestructive
        isLoading={remove.isPending}
      />
    </Part>
  );
}
