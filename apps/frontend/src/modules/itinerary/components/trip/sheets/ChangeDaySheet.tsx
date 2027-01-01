import { Box, Button, FormControl, FormLabel, Grid, SimpleGrid, Text, Textarea, Wrap } from "@chakra-ui/react";
import { useState } from "react";
import { TIcon, type IconName } from "@/components/ui/icons";
import { Btn, Card, Chip, Disc, Note, Sheet, SkyBar, Title } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { useChangePreviewQuery } from "@/modules/itinerary/hooks/useItinerary";
import type { ChangeNote, ChangePreview, DayChange, DayReview } from "@/modules/itinerary/types";
import { timelineOf } from "@/modules/itinerary/utils/timeline";
import { clock, plural, spell, weekday } from "@/utils/words";
import { usePlan } from "../usePlan";
import { Wait } from "./parts";

const LABELS: Record<DayChange, string> = { order: "Best order", later: "Sleep in", drive: "Less driving", easy: "Fewer stops", beach: "More beach time", cheap: "Spend less" };

/** "Change Saturday": pick a change, see the day before and after side by side, then decide. */
export function ChangeDaySheet({ day: dayNumber }: { day: number }) {
  const { trip, days, reviewOf, act, openSheet, hasAiKey } = usePlan();
  const [change, setChange] = useState<DayChange | null>(null);
  const [words, setWords] = useState("");
  const [saving, setSaving] = useState(false);
  const { data: preview, isFetching, error, refetch } = useChangePreviewQuery(trip.id, dayNumber, change);
  const day = days.find((d) => d.dayNumber === dayNumber);
  const close = () => openSheet(null);
  if (!day) return null;
  const name = weekday(day.date);
  const offered = reviewOf(dayNumber)?.changes ?? [];

  const send = async (body: { action: string } & Record<string, unknown>, said?: string) => {
    setSaving(true);
    if (await act(body, { said })) close();
    else setSaving(false);
  };

  return (
    <Sheet
      isOpen
      onClose={close}
      title={`Change ${name}`}
      sub="Nothing changes until you say so"
      footer={
        change && preview?.possible && !isFetching ? (
          <SimpleGrid columns={2} spacing="8px">
            <Button size="lg" variant="secondary" isDisabled={saving} onClick={close}>
              Keep mine
            </Button>
            <Button size="lg" isLoading={saving} onClick={() => void send({ action: "changeDay", dayNumber, change }, `${name} updated`)}>
              Use this day
            </Button>
          </SimpleGrid>
        ) : undefined
      }
    >
      <Grid gap="14px">
        {offered.length > 0 && (
          <Wrap spacing="8px">
            {offered.map((c) => (
              <Chip key={c} on={change === c} isDisabled={saving} onClick={() => setChange(change === c ? null : c)}>
                {LABELS[c] ?? c}
              </Chip>
            ))}
          </Wrap>
        )}
        {change ? (
          <>
            {isFetching ? (
              <Wait label="Trying a few versions of the day" />
            ) : error ? (
              <Wait label="" error={getApiErrorMessage(error)} retry={() => void refetch()} />
            ) : preview && !preview.possible ? (
              <Card p="14px" display="flex" gap="12px" alignItems="center">
                <Disc icon="check" bg="goodSoft" color="good" />
                <Text fontWeight={700}>{preview.reason ?? "This day is already as good as it gets that way."}</Text>
              </Card>
            ) : (
              preview && <Compare preview={preview} dayNumber={dayNumber} />
            )}
            <Button variant="link" justifySelf="center" minH="44px" isDisabled={saving} onClick={() => setChange(null)}>
              Say it your way instead
            </Button>
          </>
        ) : hasAiKey ? (
          <>
            <FormControl>
              <FormLabel>{offered.length ? "Or say it your way" : "Say what you’d like"}</FormLabel>
              <Textarea rows={3} maxLength={600} value={words} placeholder="Maa joins us, so fewer stairs" onChange={(e) => setWords(e.target.value)} />
            </FormControl>
            <Btn size="lg" icon="spark" isLoading={saving} loadingText="Changing the day" isDisabled={!words.trim()} onClick={() => void send({ action: "aiEdit", instruction: `On day ${dayNumber} (${day.date}): ${words.trim()}` })}>
              Make the change
            </Btn>
          </>
        ) : (
          <Note icon="key">Changing a day in your own words needs an AI key. The trip’s owner can add one under Me.</Note>
        )}
      </Grid>
    </Sheet>
  );
}

const NOTE_ICONS: Record<string, [IconName, string]> = { removed: ["minus", "crit"], longer: ["plus", "good"], moved: ["swap", "good"], swapped: ["swap", "good"], start: ["sun", "warn"] };

/** The day now and the day it would be, number by number, and what's different. */
function Compare({ preview, dayNumber }: { preview: ChangePreview; dayNumber: number }) {
  const { days, lineOf } = usePlan();
  const now = days.find((d) => d.dayNumber === dayNumber);
  const before = now && lineOf(now);
  const after = timelineOf(preview.day, { review: preview.after });
  const bars = (line: typeof after) => line.blocks.map((b) => ({ from: b.arrive, to: b.leave, travel: b.travels }));
  return (
    <Card overflow="hidden" animation="t-up .3s cubic-bezier(.2,1,.4,1)">
      <SimpleGrid columns={2}>
        <Side head="Now" r={preview.before} other={preview.after} />
        <Side head="New" r={preview.after} other={preview.before} fresh />
      </SimpleGrid>
      <Grid gap="6px" px="14px" py="12px" borderTopWidth="1px" borderColor="ln">
        {before && <SkyBar blocks={bars(before)} sunset={before.sunset} day={dayNumber} height={20} opacity={0.6} label="The day now" />}
        <SkyBar blocks={bars(after)} sunset={after.sunset} day={dayNumber} height={20} label="The new day" />
      </Grid>
      {preview.notes.length > 0 && (
        <Grid gap="8px" px="14px" py="12px" borderTopWidth="1px" borderColor="ln">
          {preview.notes.map((n: ChangeNote) => {
            const [icon, color] = NOTE_ICONS[n.kind] ?? ["check", "good"];
            return (
              <Box key={n.text} display="flex" gap="8px" fontSize="13.5px">
                <TIcon name={icon} size={18} color={color} mt="1px" />
                {n.text}
              </Box>
            );
          })}
        </Grid>
      )}
    </Card>
  );
}

function Side({ head, r, other, fresh }: { head: string; r: DayReview; other: DayReview; fresh?: boolean }) {
  const line = (big: string, small: string, moved: boolean) => (
    <Box mt="8px">
      <Title as="div" size={18} color={fresh && moved ? "good" : undefined} className="num">
        {big}
      </Title>
      <Text fontSize="11.5px" color={fresh ? "tx" : "tx2"}>
        {small}
      </Text>
    </Box>
  );
  return (
    <Box p="14px" bg={fresh ? "goodSoft" : undefined}>
      <Text fontSize="12.5px" fontWeight={700} color={fresh ? "good" : "tx2"}>
        {head}
      </Text>
      {line(plural(r.visits, "stop"), r.verdict, r.visits !== other.visits)}
      {line(spell(r.driveMinutes), "on the road", r.driveMinutes !== other.driveMinutes)}
      {line(clock(r.startMin), "first stop", r.startMin !== other.startMin)}
      {line(clock(r.endMin), "home by", r.endMin !== other.endMin)}
    </Box>
  );
}
