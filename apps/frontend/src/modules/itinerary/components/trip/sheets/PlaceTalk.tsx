import { Box, Button, Flex, Input } from "@chakra-ui/react";
import { useState, type FormEvent } from "react";
import { Card, Chip, Face, Faces, IconBtn, Sub } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { useAddComment, useCommentsQuery, useDeleteComment, useVotePlace } from "@/modules/trips/hooks/useTrips";
import type { Trip } from "@/modules/trips/types/trip.types";
import { useAuthStore } from "@/store/authStore";
import { firstName } from "@/utils/words";
import type { Person } from "../usePlan";

/** Who wants to go here, a heart to join them, and what people say about it. Everyone on the trip
 * can do both, even those who can't change the plan. */
export function PlaceTalk({ trip, people, placeId, name, stopId }: { trip: Trip; people: Person[]; placeId: string; name: string; stopId?: string }) {
  const say = useSay();
  const me = useAuthStore((s) => s.user?.id ?? "");
  const vote = useVotePlace(trip.id);
  const add = useAddComment(trip.id);
  const remove = useDeleteComment(trip.id);
  const { data } = useCommentsQuery(trip.id, { live: true });
  const [text, setText] = useState("");

  const voters = new Set(trip.placeVotes?.[placeId] ?? []);
  if (vote.isPending) {
    if (vote.variables.voted) voters.add(me);
    else voters.delete(me);
  }
  const mine = voters.has(me);
  const who = people.filter((p) => voters.has(p.id));
  const said = (data?.comments ?? []).filter((c) => c.targetId === placeId || (stopId && c.targetId === stopId));

  const heart = () => vote.mutate({ placeId, voted: !mine }, { onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }) });
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || add.isPending) return;
    add.mutate({ targetType: "place", targetId: placeId, targetLabel: name, text: text.trim() }, { onSuccess: () => setText(""), onError: (err) => say(getApiErrorMessage(err), { tone: "bad" }) });
  };

  return (
    <Card p="10px 12px" borderRadius="20px">
      <Flex align="center" gap="10px">
        {who.length > 0 && <Faces people={who} size={28} />}
        <Sub flex={1}>{voters.size === 0 ? "Who wants to go?" : people.length > 1 ? `${voters.size} of ${people.length} want this` : "You want this"}</Sub>
        <Chip on={mine} icon="heart" onClick={heart} isDisabled={vote.isPending} aria-label={mine ? "You want to go. Take your heart back" : "I want to go"}>
          {mine ? "You too" : "Me too"}
        </Chip>
      </Flex>
      {said.map((c) => (
        <Flex key={c.id} gap="8px" mt="10px" align="flex-start" role="group">
          <Face person={{ name: c.userName, avatar: people.find((p) => p.id === c.userId)?.avatar }} index={Math.max(0, people.findIndex((p) => p.id === c.userId))} size={28} />
          <Box bg="sunk" borderRadius="5px 14px 14px 14px" px="12px" py="8px" fontSize="14px" lineHeight="1.4" minW={0} overflowWrap="anywhere">
            <Box as="b" fontSize="12.5px" mr="6px">
              {c.userId === me ? "You" : firstName(c.userName)}
            </Box>
            {c.text}
          </Box>
          {(c.userId === me || trip.userId === me) && (
            <IconBtn icon="trash" label={`Delete what ${c.userId === me ? "you" : firstName(c.userName)} said`} size={34} iconSize={16} isDisabled={remove.isPending} onClick={() => remove.mutate(c.id, { onError: (err) => say(getApiErrorMessage(err), { tone: "bad" }) })} />
          )}
        </Flex>
      ))}
      <Flex as="form" onSubmit={send} gap="8px" mt="10px">
        <Input size="sm" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Say something about it" aria-label={`Comment on ${name}`} />
        <Button type="submit" variant="secondary" isLoading={add.isPending} isDisabled={!text.trim()}>
          Send
        </Button>
      </Flex>
    </Card>
  );
}
