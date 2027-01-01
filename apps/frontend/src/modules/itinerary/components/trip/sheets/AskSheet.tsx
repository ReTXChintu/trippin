import { Button, Grid, Text, Textarea, Wrap } from "@chakra-ui/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Btn, Chip, Note, Sheet } from "@/components/ui/kit";
import { usePlan } from "../usePlan";
import { Wait } from "./parts";

/** Say in words what to change about the whole plan. The planner checks every change it makes. */
export function AskSheet() {
  const { act, openSheet, hasAiKey, isOwner, days, busy } = usePlan();
  const [words, setWords] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const close = () => openSheet(null);
  const examples = [`Make day ${Math.min(2, days.length)} lighter`, "Keep mornings for the big sights", "Add a rooftop dinner", "Fewer walks"];

  const ask = async (text: string) => {
    const instruction = text.trim();
    if (!instruction) return;
    setAsked(instruction);
    if (await act({ action: "aiEdit", instruction })) close();
    else setAsked(null);
  };

  return (
    <Sheet
      isOpen
      onClose={close}
      title="Change it in your own words"
      sub="Moves stops, takes them out or finds new ones. One Undo puts it all back"
      footer={
        hasAiKey && !asked ? (
          <Button size="lg" w="full" isDisabled={!words.trim() || busy} onClick={() => void ask(words)}>
            Change the plan
          </Button>
        ) : undefined
      }
    >
      {!hasAiKey ? (
        <Note icon="spark" action={isOwner ? <Btn as={Link} to="/profile" size="sm">Add a key</Btn> : undefined}>
          {isOwner ? "This needs an AI key. Add yours in Settings and it works here." : "This is off until the person who made the trip adds an AI key."}
        </Note>
      ) : asked ? (
        <Grid gap="12px">
          <Text fontWeight={700}>“{asked}”</Text>
          <Wait label="Working it out. Your plan stays as it is until it’s done" />
        </Grid>
      ) : (
        <Grid gap="14px">
          <Textarea
            size="lg"
            rows={4}
            value={words}
            maxLength={500}
            aria-label="What to change"
            placeholder="We’re tired on Tuesday, keep it to two places and dinner nearby"
            onChange={(e) => setWords(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void ask(words);
            }}
          />
          <Wrap spacing="8px">
            {examples.map((x) => (
              <Chip key={x} isDisabled={busy} onClick={() => void ask(x)}>
                {x}
              </Chip>
            ))}
          </Wrap>
        </Grid>
      )}
    </Sheet>
  );
}
