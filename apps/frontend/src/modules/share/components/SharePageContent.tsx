import { Box } from "@chakra-ui/react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { Page, TopBar } from "@/components/layout/Bars";
import { Bones, Btn, Nothing, Tag } from "@/components/ui/kit";
import { getSharedTrip } from "@/modules/share/api/share.api";
import { useAuthStore } from "@/store/authStore";
import { SharedTrip } from "./SharedTrip";

/** What a shared link opens, signed in or not. */
export function SharePageContent() {
  const { slug = "" } = useParams();
  const user = useAuthStore((s) => s.user);
  const { data, isLoading, error, refetch, isFetching } = useQuery({ queryKey: ["share", slug], queryFn: () => getSharedTrip(slug), enabled: Boolean(slug), retry: false });
  const gone = (error as { response?: { status?: number } } | null)?.response?.status === 404;
  return (
    <Box minH="100dvh" bg="bg" sx={{ "@media print": { bg: "#fff", "header, .no-print": { display: "none !important" } } }}>
      <TopBar home="/">
        <Tag icon="eye">Just looking</Tag>
        <Box flex={1} />
        {data && (
          <Btn variant="ghost" colorScheme="gray" icon="note" onClick={() => window.print()} display={{ base: "none", md: "inline-flex" }}>
            Print
          </Btn>
        )}
        <Btn as={Link} to={user ? "/trips/new" : `/login?callbackUrl=${encodeURIComponent("/trips/new")}`} icon="plus">
          <Box as="span" display={{ base: "none", sm: "inline" }}>
            Plan your own trip
          </Box>
          <Box as="span" display={{ base: "inline", sm: "none" }}>
            Plan yours
          </Box>
        </Btn>
      </TopBar>
      <Page pb="40px">
        {isLoading ? (
          <Bones rows={3} h={170} />
        ) : data ? (
          <SharedTrip trip={data.trip} itinerary={data.itinerary} />
        ) : gone || !error ? (
          <Nothing icon="link" title="This trip isn’t here" py="80px">
            The link may be wrong, or whoever shared it has stopped.
          </Nothing>
        ) : (
          <Nothing icon="wifioff" title="Couldn’t open this trip" py="80px" action={<Btn isLoading={isFetching} onClick={() => void refetch()}>Try again</Btn>}>
            Check your connection, and try once more.
          </Nothing>
        )}
      </Page>
    </Box>
  );
}
