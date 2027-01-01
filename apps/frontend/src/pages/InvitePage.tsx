import { Box, Flex, Grid, Text } from "@chakra-ui/react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Front } from "@/components/layout/Front";
import { Btn, Disc, Face, Loading, Note, Nothing, Sub, Tag, Title } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { useAcceptInvite, useInvitePreviewQuery } from "@/modules/trips/hooks/useTrips";
import { useAuthStore } from "@/store/authStore";
import { daysBetween, listWords, plural, spanWords, todayYmd } from "@/utils/words";

const ROLES = {
  editor: { icon: "route", title: "You can change the plan", text: "Add places and stays, move days around, vote and comment. Only the owner decides who’s on the trip." },
  viewer: { icon: "eye", title: "You can look, vote and comment", text: "You see the whole plan, give hearts to what you like, and say something about any stop." },
} as const;

/** What an invite link opens: whose trip it is, where and when, and one button to join. */
export function InvitePage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const say = useSay();
  const { data, isLoading, error } = useInvitePreviewQuery(token);
  const accept = useAcceptInvite();
  const user = useAuthStore((s) => s.user);
  const checking = useAuthStore((s) => s.isLoading);
  const signIn = `/login?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`;
  const action = (
    <Btn as={Link} to={user ? "/dashboard" : signIn} variant="ghost" color="ac">
      {user ? "Your trips" : "Sign in"}
    </Btn>
  );

  if (isLoading || checking) return <Loading minH="100dvh" label="Opening your invite" />;

  if (error || !data)
    return (
      <Front seed="lost invite" title="So close" action={action}>
        <Nothing
          icon="link"
          title="This invite doesn’t work any more"
          action={
            <Btn as={Link} to={user ? "/dashboard" : "/"} variant="secondary">
              {user ? "Go to your trips" : "See what Trippin does"}
            </Btn>
          }
        >
          {getApiErrorMessage(error)}
        </Nothing>
      </Front>
    );

  const join = async () => {
    if (!user) return navigate(signIn);
    try {
      const { tripId } = await accept.mutateAsync(token);
      navigate(`/trips/${tripId}`, { replace: true });
      say("You’re in!", { icon: "crew" });
    } catch (err) {
      say(getApiErrorMessage(err), { tone: "bad" });
    }
  };

  const found = data.dates.match(/\d{4}-\d{2}-\d{2}/g);
  const from = data.startDate?.slice(0, 10) ?? found?.[0];
  const to = data.endDate?.slice(0, 10) ?? found?.[1] ?? from;
  const when = from && to ? spanWords(from, to) : data.dates;
  const left = data.expiresAt ? daysBetween(todayYmd(), data.expiresAt) : null;
  const role = ROLES[data.role];

  return (
    <Front
      seed={data.tripId}
      title={data.tripTitle}
      sub={[when, data.route?.length ? listWords(data.route) : ""].filter(Boolean).join(", ")}
      action={action}
      over={
        <Flex align="center" gap="10px" fontWeight={700}>
          <Face person={{ name: data.invitedBy }} index={1} size={40} />
          {data.invitedBy} wants you along
        </Flex>
      }
    >
      <Grid gap="16px" templateColumns="minmax(0, 1fr)">
        <Title as="h2" size={28}>
          {data.alreadyMember ? "You’re already on this trip" : "Coming along?"}
        </Title>
        {(data.travellers ?? 0) > 1 && <Sub fontSize="15px">{plural(data.travellers!, "person", "people")} on it so far.</Sub>}
        <Flex gap="12px" p="14px" borderRadius="18px" bg="sunk">
          <Disc icon={role.icon} bg="sf" />
          <Box>
            <Text fontSize="14.5px" fontWeight={700}>
              {role.title}
            </Text>
            <Sub>{role.text}</Sub>
          </Box>
        </Flex>
        {data.alreadyMember ? (
          <Btn as={Link} to={`/trips/${data.tripId}`} size="xl" w="full">
            Open the trip
          </Btn>
        ) : (
          <>
            <Btn size="xl" w="full" isLoading={accept.isPending} onClick={() => void join()}>
              {user ? "Join the trip" : "Sign in and join"}
            </Btn>
            {!user && <Sub textAlign="center">No account yet? You make one on the way, and land right here.</Sub>}
            {left !== null && left >= 0 && (
              <Tag icon="clock" justifySelf="center" tone={left <= 1 ? "warn" : "plain"}>
                {left === 0 ? "This link works until tonight" : `This link works for ${plural(left, "more day")}`}
              </Tag>
            )}
            {left !== null && left < 0 && <Note tone="warn" icon="clock">This link has run out. Ask for a new one.</Note>}
          </>
        )}
      </Grid>
    </Front>
  );
}
