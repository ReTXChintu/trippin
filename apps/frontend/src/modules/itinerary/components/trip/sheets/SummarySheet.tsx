import { Button, Text } from "@chakra-ui/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Btn, Note, Nothing, Sheet } from "@/components/ui/kit";
import { usePlan } from "../usePlan";
import { Wait } from "./parts";

/** The trip told in a few paragraphs, written by AI when asked. */
export function SummarySheet() {
  const { itinerary, act, openSheet, canEdit, hasAiKey, isOwner, busy } = usePlan();
  const [writing, setWriting] = useState(false);
  const text = itinerary?.summary;
  const write = async () => {
    setWriting(true);
    await act({ action: "summarize" }, { said: "Written" });
    setWriting(false);
  };
  return (
    <Sheet
      isOpen
      onClose={() => openSheet(null)}
      title="The trip in words"
      footer={
        canEdit && hasAiKey ? (
          <Button size="lg" w="full" variant={text ? "secondary" : "primary"} isLoading={writing} isDisabled={busy} onClick={() => void write()}>
            {text ? "Write it again" : "Write it"}
          </Button>
        ) : undefined
      }
    >
      {writing ? (
        <Wait label="Writing" />
      ) : text ? (
        <Text whiteSpace="pre-wrap" fontSize="15px" lineHeight={1.65}>
          {text}
        </Text>
      ) : hasAiKey ? (
        <Nothing icon="note" title="Not written yet">
          {canEdit ? "A few lines about the whole trip, good for sending to people who aren’t on it." : "Someone who can edit the trip can have it written."}
        </Nothing>
      ) : (
        <Note icon="spark" action={isOwner ? <Btn as={Link} to="/profile" size="sm">Add a key</Btn> : undefined}>
          {isOwner ? "This needs an AI key. Add yours in Settings and it works here." : "This is off until the person who made the trip adds an AI key."}
        </Note>
      )}
    </Sheet>
  );
}
