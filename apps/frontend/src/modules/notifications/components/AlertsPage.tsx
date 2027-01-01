import { Box, Button, Flex, Grid } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import type { IconName } from "@/components/ui/icons";
import { Bones, Btn, Card, Disc, Nothing, Sub, Title } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { ago } from "@/utils/words";
import { useAlertsQuery, useReadAlerts } from "../hooks/useAlerts";
import type { NotificationType } from "../types";

const MARK: Record<NotificationType, [IconName, string, string]> = {
  trip_comment: ["chat", "sunk", "ac"],
  trip_member_added: ["crew", "goodSoft", "good"],
  trip_member_joined: ["crew", "goodSoft", "good"],
  trip_member_left: ["crew", "sunk", "tx2"],
  trip_changed: ["cal", "warnSoft", "warn"],
};

/** What happened on your trips while you were away. Pressing one opens its trip. */
export function AlertsPage() {
  const { data, error, isLoading, isFetching, refetch } = useAlertsQuery();
  const read = useReadAlerts();
  return (
    <Grid gap="16px" templateColumns="minmax(0, 1fr)">
      <Flex align="center" justify="space-between" gap="12px" minH="44px">
        <Title as="h1" size={28}>
          What’s new
        </Title>
        {(data?.unreadCount ?? 0) > 0 && (
          <Button variant="secondary" onClick={() => read.mutate(undefined)}>
            Mark all read
          </Button>
        )}
      </Flex>
      {isLoading ? (
        <Bones rows={4} h={72} />
      ) : !data ? (
        <Card>
          <Nothing icon="wifioff" title="Couldn’t load what’s new" action={<Btn isLoading={isFetching} onClick={() => void refetch()}>Try again</Btn>}>
            {getApiErrorMessage(error)}
          </Nothing>
        </Card>
      ) : data.notifications.length === 0 ? (
        <Card>
          <Nothing icon="bell" title="All quiet">
            When someone joins, comments or moves a trip, you’ll see it here.
          </Nothing>
        </Card>
      ) : (
        <Grid as="ul" listStyleType="none" gap="10px" templateColumns="repeat(auto-fill, minmax(min(100%, 420px), 1fr))">
          {data.notifications.map((n) => {
            const [icon, bg, color] = MARK[n.type] ?? ["bell", "sunk", "ac"];
            return (
              <Box as="li" key={n.id}>
                <Button
                  {...(n.tripId ? { as: Link, to: `/trips/${n.tripId}` } : { type: "button" as const })}
                  onClick={() => !n.read && read.mutate(n.id)}
                  variant="unstyled"
                  display="flex"
                  alignItems="flex-start"
                  gap="12px"
                  w="full"
                  h="full"
                  minH="76px"
                  p="14px"
                  textAlign="left"
                  whiteSpace="normal"
                  fontWeight={500}
                  borderRadius="xl"
                  bg="sf"
                  borderWidth="1px"
                  borderColor={n.read ? "ln" : "acLine"}
                  _hover={{ bg: "sf2" }}
                >
                  <Disc icon={icon} bg={bg} color={color} />
                  <Box flex={1} minW={0}>
                    <Box fontSize="14.5px" lineHeight={1.3} fontWeight={n.read ? 600 : 800} overflowWrap="anywhere">
                      {n.title}
                    </Box>
                    <Sub mt="2px" overflowWrap="anywhere">
                      {n.message}
                    </Sub>
                  </Box>
                  <Flex align="center" gap="8px" flexShrink={0}>
                    <Sub fontSize="12px">{ago(n.createdAt)}</Sub>
                    {!n.read && <Box role="img" aria-label="New" w="9px" h="9px" borderRadius="full" bg="sun" />}
                  </Flex>
                </Button>
              </Box>
            );
          })}
        </Grid>
      )}
    </Grid>
  );
}
