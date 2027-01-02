import { Box, Button, Flex, FormControl, Grid, Switch, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useApkInfo } from "@/components/layout/useApkInfo";
import { Bones, Btn, Chip, Disc, Face, LinkRow, Note, Sheet, Sub, Tag, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { LOOKS, useLook, type Look } from "@/lib/look";
import { useLogout } from "@/modules/auth/hooks/useAuth";
import { profileSchema } from "@/modules/auth/validators/auth.validator";
import type { ProfileDTO } from "@/modules/profile/api/profile.api";
import { useProfileQuery, useUpdateNotifications, useUpdateProfile } from "@/modules/profile/hooks/useProfile";
import type { SuiteApp } from "@/modules/suite/types/suite.types";
import { Field } from "@/modules/trips/components/tabs/booked/form-kit";
import { useTripsQuery } from "@/modules/trips/hooks/useTrips";
import { useAuthStore } from "@/store/authStore";
import type { Voice } from "@/types";
import { plural } from "@/utils/words";
import { Group } from "./Group";
import { AiSheet, GoogleUse, KeyRows } from "./Keys";

/** You: how the app looks and talks, your own keys, and the apps your trips share. */
export function MePage() {
  const user = useAuthStore((s) => s.user);
  const { data, error, isLoading, isFetching, refetch } = useProfileQuery();
  const profile = data?.profile;
  const [editing, setEditing] = useState(false);
  const { hash } = useLocation();

  // Links from elsewhere land on the right card, once it's there.
  const ready = Boolean(profile);
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [ready, hash]);

  const name = profile?.name ?? user?.name ?? "You";
  return (
    <Grid gap="18px" templateColumns="minmax(0, 1fr)">
      <Flex align="center" gap="16px">
        <Face person={{ name, avatar: profile?.avatar ?? user?.avatar ?? undefined }} size={68} />
        <Box flex={1} minW={0}>
          <Title as="h1" size={26} overflowWrap="anywhere">
            {name}
          </Title>
          <Sub overflowWrap="anywhere">{profile?.email ?? user?.email}</Sub>
        </Box>
        {profile && (
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
      </Flex>
      {/* Columns fill from the top, so a short card never leaves a hole under it. */}
      <Box sx={{ columns: "3 360px", columnGap: "18px", "& > *": { breakInside: "avoid", mb: "18px" } }}>
        <LookCard />
        {isLoading ? (
          <Bones rows={3} h={150} />
        ) : !profile ? (
          <Note
            tone="warn"
            icon="wifioff"
            action={
              <Button size="sm" variant="secondary" isLoading={isFetching} onClick={() => void refetch()}>
                Try again
              </Button>
            }
          >
            Couldn’t load your settings. {getApiErrorMessage(error)}
          </Note>
        ) : (
          <>
            <TalkCard profile={profile} />
            <Keys profile={profile} />
            <GoogleUse />
          </>
        )}
        <AppsCard />
        <PhoneCard />
        <SignOut />
      </Box>
      {profile && <EditSheet isOpen={editing} onClose={() => setEditing(false)} profile={profile} />}
    </Grid>
  );
}

const DOTS = ["var(--p)", "var(--a)", "var(--sun)"];

/** Each look shown in its own colours. */
function LookCard() {
  const { look, setLook } = useLook();
  return (
    <Group title="Look" sub="Remembered in this browser">
      <Grid role="group" aria-label="Look" templateColumns="repeat(3, minmax(0, 1fr))" gap="10px">
        {LOOKS.map((l) => (
          <LookTile key={l.id} id={l.id} name={l.name} text={l.text} on={look === l.id} onPick={() => setLook(l.id)} />
        ))}
      </Grid>
    </Group>
  );
}

function LookTile({ id, name, text, on, onPick }: { id: Look; name: string; text: string; on: boolean; onPick: () => void }) {
  return (
    <Button
      type="button"
      variant="unstyled"
      data-look={id}
      aria-pressed={on}
      aria-label={`${name}: ${text}`}
      onClick={onPick}
      display="flex"
      flexDirection="column"
      alignItems="flex-start"
      justifyContent="space-between"
      gap="18px"
      h="auto"
      minH="92px"
      p="12px"
      textAlign="left"
      whiteSpace="normal"
      borderRadius="16px"
      bg="var(--bg)"
      color="var(--ink)"
      boxShadow={on ? "inset 0 0 0 3px var(--p)" : "inset 0 0 0 2px var(--line)"}
      _hover={{}}
    >
      <Flex gap="4px">
        {DOTS.map((c) => (
          <Box key={c} w="18px" h="18px" borderRadius="full" bg={c} boxShadow="inset 0 0 0 1px rgba(0,0,0,.06)" />
        ))}
      </Flex>
      <Box>
        <Text fontSize="14.5px" fontWeight={700} lineHeight={1.25}>
          {name}
        </Text>
        <Text fontSize="11.5px" lineHeight={1.25} color="var(--sub)" fontWeight={500}>
          {text}
        </Text>
      </Box>
    </Button>
  );
}

/** The phone's own words for the same reminder, in each voice. */
const VOICES: { id: Voice; name: string; about: string; ping: [string, string] }[] = [
  { id: "mix", name: "Mix", about: "A bit of each", ping: ["Shoes on. 4:10 pm is the plan", "25 min to Chapora Fort. One of you still can’t find their keys."] },
  { id: "cheeky", name: "Cheeky", about: "The friend who’s always late", ping: ["Shoes on. 4:10 pm is the plan", "25 min to Chapora Fort. One of you still can’t find their keys."] },
  { id: "hinglish", name: "Hinglish", about: "Chalo chalo, nikalna hai", ping: ["Chalo chalo, 4:10 pm pe nikalna hai", "Chapora Fort 25 min door hai. Wahan 4:35 pm tak pahunchna hai."] },
  { id: "coach", name: "Coach", about: "Just the facts", ping: ["Leave by 4:10 pm for Chapora Fort", "25 min on the way. You get there at 4:35 pm."] },
];

function TalkCard({ profile }: { profile: ProfileDTO }) {
  const say = useSay();
  const save = useUpdateNotifications();
  const voice = profile.preferences?.voice ?? "mix";
  const crew = profile.preferences?.crewPush !== false;
  const now = VOICES.find((v) => v.id === voice) ?? VOICES[0];
  const change = (c: { voice?: Voice; crewPush?: boolean }) => save.mutate(c, { onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }) });
  return (
    <Group title="How Trippin talks to you" sub={`${now.about}. For alerts here and reminders on your phone`}>
      <Flex role="group" aria-label="Voice" gap="8px" flexWrap="wrap">
        {VOICES.map((v) => (
          <Chip key={v.id} on={v.id === voice} onClick={() => v.id !== voice && change({ voice: v.id })}>
            {v.name}
          </Chip>
        ))}
      </Flex>
      <Box mt="12px" p="12px 14px" borderRadius="14px" bg="sunk" aria-label="Example" role="note">
        <Text fontSize="14px" fontWeight={700} lineHeight={1.35}>
          {now.ping[0]}
        </Text>
        <Sub>{now.ping[1]}</Sub>
      </Box>
      <FormControl display="flex" alignItems="center" gap="12px" mt="14px" pt="14px" borderTopWidth="1px" borderColor="ln">
        <Box as="label" htmlFor="crew-news" flex={1} minW={0} cursor="pointer">
          <Text fontSize="14.5px" fontWeight={700}>
            News from the crew
          </Text>
          <Sub>Who joined, comments, and new dates, sent to your phone. They’re always under Alerts.</Sub>
        </Box>
        <Switch id="crew-news" isChecked={crew} onChange={(e) => change({ crewPush: e.target.checked })} />
      </FormControl>
    </Group>
  );
}

function Keys({ profile }: { profile: ProfileDTO }) {
  const [ai, setAi] = useState(false);
  const active = profile.ai.activeProvider;
  return (
    <Group id="api-keys" title="Your own keys" sub="Optional. Use your own AI or Google Maps account. On a trip you own, the whole crew uses yours.">
      <Box mx="-10px">
        <KeyRows profile={profile} />
        <Box h="1px" bg="ln" mx="12px" my="6px" />
        <LinkRow
          id="ai-settings"
          icon="spark"
          title="Which AI helps you"
          sub={active ? `${active === "openai" ? "OpenAI" : "Gemini"}, ${active === "openai" ? profile.ai.openaiModel : profile.ai.geminiModel}` : "Add an OpenAI or Gemini key to turn it on"}
          onClick={() => setAi(true)}
        />
      </Box>
      <AiSheet isOpen={ai} onClose={() => setAi(false)} profile={profile} />
    </Group>
  );
}

const APPS: { id: SuiteApp; name: string; icon: "rupee" | "camera"; bg: string; color: string; does: string }[] = [
  { id: "spendlog", name: "SpendLog", icon: "rupee", bg: "app.spendlogSoft", color: "app.spendlog", does: "Splits what the trip costs" },
  { id: "inframe", name: "InFrame", icon: "camera", bg: "app.inframeSoft", color: "app.inframe", does: "One album for the trip’s photos" },
];

/** Which trips share their costs and photos. Each trip is switched on from its own Crew page. */
function AppsCard() {
  const navigate = useNavigate();
  const { data: trips } = useTripsQuery();
  const [open, setOpen] = useState<SuiteApp | null>(null);
  const app = APPS.find((a) => a.id === open);
  const on = (id: SuiteApp) => (trips ?? []).filter((t) => t.links?.[id]?.enabled);
  const sorted = [...(trips ?? [])].sort((a, b) => b.startDate.localeCompare(a.startDate));
  return (
    <Group title="Money and photos" sub="Two apps your trips can share">
      <Box mx="-10px">
        {APPS.map((a) => {
          const n = on(a.id).length;
          return <LinkRow key={a.id} lead={<Disc icon={a.icon} bg={a.bg} color={a.color} />} title={a.name} sub={a.does} aside={<Tag tone={n ? "good" : "plain"}>{n ? plural(n, "trip") : "Off"}</Tag>} onClick={() => setOpen(a.id)} />;
        })}
      </Box>
      <Sheet isOpen={Boolean(app)} onClose={() => setOpen(null)} title={app?.name} sub={sorted.length ? "Open a trip to switch it on or off" : app?.does}>
        {sorted.length === 0 && <Sub py="12px">Once you have a trip, you can switch it on from its Crew page.</Sub>}
        {app &&
          sorted.map((t) => {
            const link = t.links?.[app.id];
            const [tone, word] = !link?.enabled ? (["plain", "Off"] as const) : link.status === "linked" ? (["good", "On"] as const) : link.status === "error" ? (["bad", "Needs a look"] as const) : (["warn", "Setting up"] as const);
            return <LinkRow key={t.id} title={t.title} aside={<Tag tone={tone}>{word}</Tag>} onClick={() => navigate(`/trips/${t.id}?tab=crew`)} />;
          })}
      </Sheet>
    </Group>
  );
}

/** Only once there is an app to download. */
function PhoneCard() {
  const apk = useApkInfo();
  if (!apk) return null;
  return (
    <Group title="Trippin on your phone" sub={`Works with no signal, and says when it’s time to leave. Android, version ${apk.version}`}>
      <Btn as="a" href={apk.url} download="trippin.apk" variant="secondary" icon="save" w="full">
        Download the app
      </Btn>
    </Group>
  );
}

function SignOut() {
  const navigate = useNavigate();
  const logout = useLogout();
  return (
    <Button
      variant="secondary"
      w="full"
      isLoading={logout.isPending}
      onClick={() =>
        logout.mutate(undefined, {
          // Sign out of the shared account too, when the identity server offers it.
          onSuccess: ({ endSessionUrl }) => (endSessionUrl ? window.location.assign(endSessionUrl) : navigate("/login")),
          onError: () => navigate("/login"),
        })
      }
    >
      Sign out
    </Button>
  );
}

function EditSheet({ isOpen, onClose, profile }: { isOpen: boolean; onClose: () => void; profile: ProfileDTO }) {
  const say = useSay();
  const save = useUpdateProfile();
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState(profile.avatar ?? "");
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    setName(profile.name);
    setAvatar(profile.avatar ?? "");
    setTried(false);
  }, [isOpen, profile.name, profile.avatar]);

  const read = profileSchema.safeParse({ name: name.trim(), avatar: avatar.trim() });
  const wrong = (field: string) => (tried && !read.success ? read.error.issues.some((i) => i.path[0] === field) : false);
  const send = () => {
    setTried(true);
    if (!read.success) return;
    save.mutate(
      { name: read.data.name, avatar: read.data.avatar || undefined },
      {
        onSuccess: () => {
          say("Saved");
          onClose();
        },
        onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }),
      },
    );
  };
  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="You"
      sub="This is how your crew sees you"
      footer={
        <Button w="full" size="lg" isLoading={save.isPending} onClick={send}>
          Save
        </Button>
      }
    >
      <Grid
        as="form"
        gap="14px"
        pt="4px"
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          send();
        }}
      >
        <Flex justify="center" py="6px">
          <Face key={avatar} person={{ name: name || profile.name, avatar: avatar.trim() || undefined }} size={96} />
        </Flex>
        <Field label="Name" value={name} onChange={setName} autoComplete="name" error={wrong("name") ? "Two letters or more, please" : undefined} />
        <Field label="Picture" value={avatar} onChange={setAvatar} placeholder="https://" inputMode="url" help="A link to a picture. Leave it empty to use your initial." error={wrong("avatar") ? "That isn’t a link. It starts with https://" : undefined} />
        <Box as="button" type="submit" display="none" />
      </Grid>
    </Sheet>
  );
}
