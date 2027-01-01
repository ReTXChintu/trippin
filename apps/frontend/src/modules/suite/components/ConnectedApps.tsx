import { Box, Button, Flex, Grid, Switch, Text, VisuallyHiddenInput } from "@chakra-ui/react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { TIcon } from "@/components/ui/icons";
import { Bones, Btn, Card, IconBtn, Note, Photo, Sheet, Sub, Tag, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import * as suiteApi from "@/modules/suite/api/suite.api";
import { useSetTripLinks, useTripLinksQuery } from "@/modules/suite/hooks/useTripLinks";
import type { ConnectedAppView, InframeSummary, SpendlogSummary, SuiteApp, SuiteCandidate } from "@/modules/suite/types/suite.types";
import { candidateCounts, candidateDates, candidateImpact } from "@/modules/suite/utils/link-candidates";
import { dismissPromo, formatMinor, isPromoDismissed } from "@/modules/suite/utils/promo-dismissal";
import { plural } from "@/utils/words";

/** Each app wears its own colour here, as it does at home. */
const APPS = {
  spendlog: { icon: "rupee", bg: "app.spendlogSoft", color: "app.spendlog", what: "What the trip really costs", turnOn: "Track spending in SpendLog", there: "SpendLog trip", thing: "group", kept: "every payment stays in SpendLog" },
  inframe: { icon: "camera", bg: "app.inframeSoft", color: "app.inframe", what: "Everyone’s trip photos", turnOn: "Share photos in InFrame", there: "InFrame event", thing: "event", kept: "every photo stays in InFrame" },
} as const;

const out = (href: string) => ({ as: "a" as const, href, target: "_blank", rel: "noreferrer" });

/** SpendLog's spending and InFrame's photos for this trip. Both are optional. */
export function ConnectedApps({ tripId }: { tripId: string }) {
  const { data, isLoading, refetch, isFetching } = useTripLinksQuery(tripId);
  return (
    <Box as="section" aria-label="Money and photos">
      <Title as="h2" size={20}>
        Money and photos
      </Title>
      <Sub mb="12px">Two apps that can join this trip. Turn them on or off whenever you like.</Sub>
      {isLoading ? (
        <Bones rows={2} h={150} />
      ) : !data ? (
        <Note
          tone="warn"
          icon="wifioff"
          action={
            <Button size="sm" variant="secondary" isLoading={isFetching} onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          Couldn’t load SpendLog and InFrame for this trip.
        </Note>
      ) : (
        <Grid gap="14px" templateColumns="repeat(auto-fit, minmax(min(100%, 320px), 1fr))" alignItems="start">
          <App app={data.apps.spendlog} canManage={data.canManage} tripId={tripId} />
          <App app={data.apps.inframe} canManage={data.canManage} tripId={tripId} />
        </Grid>
      )}
    </Box>
  );
}

function App({ app, canManage, tripId }: { app: ConnectedAppView; canManage: boolean; tripId: string }) {
  const say = useSay();
  const set = useSetTripLinks(tripId);
  const look = APPS[app.app];
  const [off, setOff] = useState(false);
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState<{ list: SuiteCandidate[]; unsure: boolean } | null>(null);
  const [quiet, setQuiet] = useState(() => isPromoDismissed(app.app));

  const change = async (on: boolean, attachTo?: string | null) => {
    try {
      await set.mutateAsync({ [app.app]: on && attachTo ? { on: true, attachTo } : on });
      setOff(false);
      setFound(null);
      say(on ? `Linking to ${app.name}` : `Unlinked from ${app.name}`, { more: on ? undefined : `Nothing was deleted, ${look.kept}.` });
    } catch (err) {
      say(getApiErrorMessage(err), { tone: "bad" });
    }
  };
  /** The owner's own groups and events come first, so the trip doesn't get a second one. */
  const turnOn = async () => {
    setChecking(true);
    const list = await suiteApi.getLinkCandidates(tripId, app.app).catch(() => null);
    setChecking(false);
    if (list?.length === 0) return change(true);
    setFound({ list: list ?? [], unsure: !list });
  };

  const url = app.url ?? app.summary?.url;
  const promo = app.promo && !quiet && !app.enabled && (app.hasAccount === false || !canManage) ? app.promo : null;
  const skipped = app.skippedMembers.length;
  return (
    <Card p="16px">
      <Flex align="center" gap="12px">
        <Flex w="46px" h="46px" align="center" justify="center" borderRadius="14px" bg={look.bg} color={look.color} flexShrink={0}>
          <TIcon name={look.icon} size={24} />
        </Flex>
        <Box flex={1} minW={0}>
          <Title as="h3" size={18}>
            {app.name}
          </Title>
          <Sub>{look.what}</Sub>
        </Box>
        {app.enabled && app.status === "linked" && <Tag tone="good">Linked</Tag>}
        {app.enabled && app.status === "pending" && <Tag>Setting up</Tag>}
        {app.enabled && app.status === "error" && <Tag tone="bad">Stopped</Tag>}
        {promo && (
          <IconBtn
            icon="close"
            label={`Hide this about ${app.name} for 30 days`}
            iconSize={18}
            color="tx2"
            onClick={() => {
              dismissPromo(app.app);
              setQuiet(true);
            }}
          />
        )}
      </Flex>

      {app.enabled && (
        <Box mt="14px">
          {app.status === "error" ? (
            <Note
              tone="bad"
              icon="warn"
              action={
                canManage && (
                  <Button size="sm" variant="secondary" isLoading={set.isPending} onClick={() => void change(true)}>
                    Try again
                  </Button>
                )
              }
            >
              {app.lastError ?? `Couldn’t link this trip to ${app.name}.`}
            </Note>
          ) : app.summary ? (
            app.app === "spendlog" ? (
              <Spending sum={app.summary as SpendlogSummary} />
            ) : (
              <Photos sum={app.summary as InframeSummary} url={url} />
            )
          ) : app.summaryError ? (
            <Note tone="warn" icon="wifioff">
              {app.summaryError}. The rest of your trip works as usual.
            </Note>
          ) : (
            <Sub>{app.status === "pending" ? `Setting up the ${look.there}. It shows here once it’s ready.` : `Linked. What’s in ${app.name} shows up here.`}</Sub>
          )}
          {skipped > 0 && app.status !== "error" && (
            <Sub mt="10px">
              {plural(skipped, "person", "people")} will join the {look.there} once they sign in to {app.name}.
            </Sub>
          )}
          {url && app.status !== "error" && (
            <Btn {...out(url)} mt="12px" size="sm" variant="secondary" icon="link">
              Open in {app.name}
            </Btn>
          )}
        </Box>
      )}

      {promo && (
        <Box mt="14px" p="14px" borderRadius="18px" bg="sunk">
          <Text fontWeight={700} fontSize="14.5px">
            {promo.title}
          </Text>
          <Sub mt="2px">{promo.body}</Sub>
          <Flex mt="10px" gap="8px" flexWrap="wrap">
            <Btn {...out(promo.apkUrl ?? promo.webUrl)} size="sm" icon="save">
              {promo.cta}
            </Btn>
            <Btn {...out(promo.webUrl)} size="sm" variant="ghost">
              Learn more
            </Btn>
          </Flex>
        </Box>
      )}

      {canManage ? (
        <Flex as="label" align="center" gap="14px" mt="14px" pt="12px" minH="52px" borderTopWidth="1px" borderColor="ln" cursor="pointer">
          <Box flex={1}>
            <Text fontWeight={700} fontSize="14.5px">
              {look.turnOn}
            </Text>
            <Sub>{app.tagline}</Sub>
          </Box>
          <Switch isChecked={app.enabled} isDisabled={set.isPending || checking} onChange={(e) => (e.target.checked ? void turnOn() : setOff(true))} />
        </Flex>
      ) : (
        !app.enabled && !promo && <Sub mt="12px">Not on this trip. The person who made the trip can turn it on.</Sub>
      )}

      {found && <LinkPicker app={app} found={found} busy={set.isPending} onClose={() => setFound(null)} onChoose={(id) => void change(true, id)} />}
      <ConfirmDialog
        isOpen={off}
        onClose={() => setOff(false)}
        onConfirm={() => void change(false)}
        title={`Unlink ${app.name}?`}
        description={`Trippin stops updating the ${look.there}. Nothing is deleted, ${look.kept}, and you can link it again any time.`}
        confirmLabel="Unlink"
        cancelLabel="Keep it"
        isLoading={set.isPending}
      />
    </Card>
  );
}

function Spending({ sum }: { sum: SpendlogSummary }) {
  const money = (minor: number) => formatMinor(minor, sum.currency);
  return (
    <>
      <Text fontFamily="heading" fontWeight={800} fontSize="30px" lineHeight={1.1} className="num">
        {money(sum.totalSpentMinor)}
      </Text>
      <Sub className="num">
        {[
          plural(sum.transactionCount, "payment"),
          `your share ${money(sum.myShareMinor)}`,
          sum.iOweMinor > 0 ? `you owe ${money(sum.iOweMinor)}` : sum.owedToMeMinor > 0 ? `you get back ${money(sum.owedToMeMinor)}` : "all settled",
        ].join(", ")}
      </Sub>
      {sum.settlement.length > 0 && (
        <Box mt="10px" p="12px 14px" borderRadius="16px" bg="sunk" fontSize="14px">
          {sum.settlement.slice(0, 3).map((s, i) => (
            <Flex key={i} justify="space-between" gap="12px" py="3px">
              <Text minW={0} noOfLines={1}>
                {s.fromName} pays {s.toName}
              </Text>
              <Text fontWeight={700} className="num">
                {money(s.amountMinor)}
              </Text>
            </Flex>
          ))}
          {sum.settlement.length > 3 && <Sub>And {sum.settlement.length - 3} more</Sub>}
        </Box>
      )}
    </>
  );
}

function Photos({ sum, url }: { sum: InframeSummary; url?: string }) {
  return (
    <>
      <Flex align="center" gap="14px">
        <Photo src={sum.coverThumbUrl} icon="camera" w="76px" h="76px" borderRadius="16px" />
        <Box>
          <Text fontFamily="heading" fontWeight={800} fontSize="24px" lineHeight={1.15} className="num">
            {plural(sum.photoCount, "photo")}
          </Text>
          <Sub className="num">
            {plural(sum.videoCount, "video")}, {plural(sum.albumCount, "album")}
          </Sub>
        </Box>
      </Flex>
      {sum.needsStorage && (
        <Note
          mt="12px"
          tone="warn"
          icon="warn"
          action={
            url && (
              <Btn {...out(url)} size="sm" variant="secondary">
                Open InFrame
              </Btn>
            )
          }
        >
          Connect a folder in InFrame to start adding photos.
        </Note>
      )}
    </>
  );
}

const FRESH = "";

/** The owner's own groups (or events) this trip could use, each with what linking it changes. */
function LinkPicker({ app, found, busy, onClose, onChoose }: { app: { app: SuiteApp; name: string }; found: { list: SuiteCandidate[]; unsure: boolean }; busy: boolean; onClose: () => void; onChoose: (attachTo: string | null) => void }) {
  const thing = APPS[app.app].thing;
  const [choice, setChoice] = useState(found.list.find((c) => c.linkedHere)?.id ?? FRESH);
  const chosen = found.list.find((c) => c.id === choice);
  const impact = chosen && candidateImpact(chosen.impact);
  const option = (id: string, title: string, lines: string[]) => (
    <Flex key={id} as="label" align="center" gap="12px" p="12px 14px" minH="60px" borderRadius="18px" bg={choice === id ? "acSoft" : "sf"} boxShadow={choice === id ? "inset 0 0 0 2px var(--p)" : "inset 0 0 0 1px var(--line)"} cursor="pointer" _focusWithin={{ outline: "3px solid", outlineColor: "ac", outlineOffset: "2px" }}>
      <VisuallyHiddenInput type="radio" name="link" checked={choice === id} onChange={() => setChoice(id)} />
      <Box flex={1} minW={0}>
        <Text fontWeight={700} fontSize="14.5px">
          {title}
        </Text>
        {lines.map((l) => (
          <Sub key={l} className="num">
            {l}
          </Sub>
        ))}
      </Box>
      {choice === id && <TIcon name="check" size={20} color="ac" />}
    </Flex>
  );
  return (
    <Sheet
      isOpen
      onClose={onClose}
      title={`Link to ${app.name}`}
      sub={found.list.length ? `Use one of your ${thing}s, or start a new one. It takes this trip’s name and dates.` : `This trip gets a new ${app.name} ${thing}.`}
      footer={
        <Button w="full" size="lg" isLoading={busy} onClick={() => onChoose(choice || null)}>
          {chosen ? `Use ${chosen.name}` : `Make a new ${thing}`}
        </Button>
      }
    >
      <Grid gap="10px">
        {found.unsure && (
          <Note tone="warn" icon="wifioff">
            Couldn’t check {app.name} for {thing}s you already have, so only a new one can be made now.
          </Note>
        )}
        <Grid gap="8px" role="radiogroup" aria-label={`Which ${app.name} ${thing}`}>
          {found.list.map((c) =>
            option(c.id, c.name, [candidateDates(c), candidateCounts(app.app, c.counts), c.linkedHere && "Linked to this trip before", c.archived && "Archived"].filter((x): x is string => Boolean(x))),
          )}
          {option(FRESH, `A new ${thing}`, [`Named after this trip`])}
        </Grid>
        {impact && <Note icon="note">{impact}</Note>}
      </Grid>
    </Sheet>
  );
}
