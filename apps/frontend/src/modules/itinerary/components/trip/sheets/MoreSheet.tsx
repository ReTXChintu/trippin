import { Box, Collapse, useDisclosure } from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LinkRow, Sheet, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { useItineraryExport } from "@/modules/itinerary/components/useItineraryExport";
import { isMeal, isMealSlot, mealLabel, stopTitle } from "@/modules/itinerary/utils/timeline";
import { publicLink, useTripActions } from "@/modules/trips/hooks/useTripActions";
import { useAsk } from "@/store/askStore";
import { clockOf, longDay, shortName, spanWords } from "@/utils/words";
import { usePlan, type Plan } from "../usePlan";

/** The plan as people paste it in a group: each day with its times, nothing that needs an app. */
function planAsMessage({ trip, days, titleOf }: Plan): string {
  const out = [`*${trip.title}*`, spanWords(trip.startDate, trip.endDate)];
  for (const d of days) {
    out.push("", `*${longDay(d.date)}: ${titleOf(d)}*`);
    for (const s of d.stops) {
      if (s.status === "skipped") continue;
      out.push(`${clockOf(s.arrivalTime)}  ${isMeal(s) && !isMealSlot(s) ? `${mealLabel(s)} at ${shortName(s.placeName)}` : stopTitle(s)}`);
    }
  }
  return out.join("\n");
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <Box as="section" aria-label={title} mt="14px" _first={{ mt: 0 }}>
    <Title as="h3" size={14} color="tx2" px="12px" mb="2px">
      {title}
    </Title>
    {children}
  </Box>
);

/** Share it, take it with you, plan it again, or change it. */
export function MoreSheet() {
  const plan = usePlan();
  const { trip, itinerary, days, legs, canEdit, isOwner, openSheet, goTo, act } = plan;
  const say = useSay();
  const navigate = useNavigate();
  const actions = useTripActions(trip);
  const files = useItineraryExport(trip, itinerary);
  const formats = useDisclosure();
  const bye = useDisclosure();
  const close = () => openSheet(null);
  const planned = days.length > 0;

  const showAsk = useAsk((s) => s.show);
  /** The sheet goes away first: what happened is said at the foot of the page. */
  const then = (next: () => void) => () => {
    close();
    next();
  };

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(planAsMessage(plan));
      close();
      say("Copied. Paste it in the group");
    } catch {
      say("Couldn’t copy it here", { tone: "bad" });
    }
  };

  const link = async () => {
    if (await actions.copyLink()) close();
  };

  return (
    <>
      <Sheet isOpen onClose={close} title={trip.title} sub={canEdit ? "Share it, take it with you, or change it" : "Share it or take it with you"}>
        <Group title="Share">
          {(canEdit || trip.isPublic) && <LinkRow icon="link" title="Copy a view-only link" sub="Anyone with it can see the plan" isDisabled={Boolean(actions.doing)} onClick={() => void link()} />}
          {trip.isPublic && trip.publicSlug && <LinkRow as="a" href={publicLink(trip.publicSlug)} target="_blank" rel="noreferrer" icon="eye" title="See it as they do" sub="The page the link opens" />}
          {trip.isPublic && canEdit && <LinkRow icon="eyeoff" title="Turn the link off" sub="It stops opening for everyone" isDisabled={Boolean(actions.doing)} onClick={() => void actions.stopSharing()} />}
          <LinkRow icon="crew" title="The crew" sub="Invite people, see who’s coming" onClick={then(() => goTo("crew"))} />
          {planned && <LinkRow icon="chat" title="Copy for WhatsApp" sub="The plan as a neat message" onClick={() => void copyMessage()} />}
        </Group>

        {planned && (
          <Group title="Take it with you">
            <LinkRow icon="pdf" title="Save as a PDF" sub="Every day, with opening times and notes" onClick={then(() => void files.print())} />
            <LinkRow icon="cal" title="Add to your calendar" sub="A file with every stop at its time" onClick={then(files.downloadIcs)} />
            <LinkRow icon="save" title="Other files" sub="Plain text or Markdown" aria-expanded={formats.isOpen} onClick={formats.onToggle} />
            <Collapse in={formats.isOpen} animateOpacity>
              <Box pl="32px">
                <LinkRow title="Copy as Markdown" onClick={then(() => void files.copyMarkdown())} />
                <LinkRow title="Save a Markdown file" onClick={then(files.downloadMarkdown)} />
                <LinkRow title="Save a text file" onClick={then(files.downloadText)} />
              </Box>
            </Collapse>
          </Group>
        )}

        {planned && (
          <Group title="The plan">
            {canEdit && <LinkRow icon="spark" title="Ask Trippin to change it" sub="“Make Tuesday lighter”" onClick={then(() => showAsk(null))} />}
            {canEdit && <LinkRow icon="route" title="Less driving, every day" sub="Puts each day’s stops in the shortest order" onClick={then(() => void act({ action: "optimizeDay" }))} />}
            {canEdit && <LinkRow icon="undo" title="Plan the whole trip again" sub="Keeps what you pinned. You can undo it" onClick={then(() => void act({ action: "generate" }, { said: "Here’s a fresh plan" }))} />}
            {canEdit &&
              legs.length > 1 &&
              legs.map((l) => <LinkRow key={l.id} icon="pin" title={`Plan only ${l.name || l.baseCity} again`} onClick={then(() => void act({ action: "generate", legId: l.id }, { said: `A fresh plan for ${l.name || l.baseCity}` }))} />)}
            {canEdit && <LinkRow icon="swap" title="Compare with an AI plan" sub="Side by side, and take the days you like" onClick={() => navigate(`/trips/${trip.id}/itinerary/compare`)} />}
            <LinkRow icon="note" title="The trip in words" sub={itinerary?.summary ? "Read it" : "A few lines about the whole trip"} onClick={() => openSheet({ t: "summary" })} />
          </Group>
        )}

        <Group title="The trip">
          <LinkRow icon="gear" title="Trip settings" sub={canEdit ? "Dates, places, pace and more" : "Dates and places"} onClick={() => openSheet({ t: "settings" })} />
          <LinkRow icon="plus" title="Make a copy" sub="A new trip that starts from this one" isDisabled={Boolean(actions.doing)} onClick={() => void actions.duplicate()} />
          {canEdit && trip.status !== "archived" && <LinkRow icon="bag" title="Put it away" sub="Off your list, still there when you look for it" isDisabled={Boolean(actions.doing)} onClick={() => void actions.archive()} />}
          <LinkRow icon={isOwner ? "trash" : "close"} tone="bad" title={isOwner ? "Delete this trip" : "Leave this trip"} onClick={bye.onOpen} />
        </Group>
      </Sheet>
      <GoodbyeDialog isOpen={bye.isOpen} onClose={bye.onClose} title={trip.title} isOwner={isOwner} busy={actions.doing === "delete" || actions.doing === "leave"} onYes={() => void (isOwner ? actions.remove() : actions.leave())} />
    </>
  );
}

export function GoodbyeDialog({ isOpen, onClose, title, isOwner, busy, onYes }: { isOpen: boolean; onClose: () => void; title: string; isOwner: boolean; busy: boolean; onYes: () => void }) {
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onYes}
      title={isOwner ? `Delete ${title}?` : `Leave ${title}?`}
      description={
        isOwner
          ? "The plan, bookings, packing list and comments go for everyone, and can’t be brought back. Money in SpendLog and photos in InFrame stay."
          : "It goes from your trips. Someone on it can invite you back."
      }
      confirmLabel={isOwner ? "Delete" : "Leave"}
      cancelLabel={isOwner ? "Keep it" : "Stay"}
      isLoading={busy}
      isDestructive
    />
  );
}
