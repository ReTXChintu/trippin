import { Box, Button, Flex, Grid, Text } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { Bones, Btn, Card, Nothing, Sub, Title } from "@/components/ui/kit";
import { getApiErrorMessage } from "@/lib/api";
import { spanWords, todayYmd } from "@/utils/words";
import { usePassportQuery, type Passport } from "../passport.api";
import { StampMark } from "./StampMark";

/** A stamp for every place you've been to, a page for each trip. */
export function PassportPage() {
  const { data, error, isLoading, isFetching, refetch } = usePassportQuery();
  return (
    <Grid gap="18px" templateColumns="minmax(0, 1fr)">
      <Title as="h1" size={28}>
        Your passport
      </Title>
      {isLoading ? (
        <>
          <Bones rows={1} h={56} />
          <Bones rows={2} h={220} />
        </>
      ) : !data ? (
        <Card>
          <Nothing icon="wifioff" title="Can’t open your passport" action={<Btn isLoading={isFetching} onClick={() => void refetch()}>Try again</Btn>}>
            {getApiErrorMessage(error)}
          </Nothing>
        </Card>
      ) : (
        <>
          <Grid templateColumns="repeat(3, minmax(0, 1fr))" gap="12px">
            {(
              [
                [`${data.places}`, data.places === 1 ? "place stamped" : "places stamped"],
                [`${km(data.walkedKm)} km`, "on foot"],
                [`${data.mealsOut}`, data.mealsOut === 1 ? "meal out" : "meals out"],
              ] as const
            ).map(([n, word]) => (
              <Box key={word}>
                <Text fontFamily="heading" fontWeight={800} fontSize="28px" lineHeight={1.1} color="ac" className="num">
                  {n}
                </Text>
                <Sub>{word}</Sub>
              </Box>
            ))}
          </Grid>
          {data.pages.length === 0 ? (
            <Card>
              <Nothing icon="passport" title="No stamps yet">
                On a trip, open Today and stamp each place as you leave it. They all end up here.
              </Nothing>
            </Card>
          ) : (
            <Grid gap="18px" templateColumns="repeat(auto-fit, minmax(min(100%, 420px), 1fr))" alignItems="start">
              {data.pages.map((p) => (
                <TripStamps key={p.tripId} page={p} />
              ))}
            </Grid>
          )}
        </>
      )}
    </Grid>
  );
}

const km = (n: number) => (n >= 10 || Number.isInteger(n) ? `${Math.round(n)}` : n.toFixed(1));

function TripStamps({ page }: { page: Passport["pages"][number] }) {
  const over = page.endDate < todayYmd();
  const got = page.stamps.filter((s) => s.stamped).length;
  return (
    <Card as="section" aria-label={page.title} p="14px 16px 18px">
      <Flex align="center" gap="12px" mb="14px">
        <Box flex={1} minW={0}>
          <Title as="h2" size={19} overflowWrap="anywhere">
            {page.title}
          </Title>
          <Sub mt="2px">{over ? spanWords(page.startDate, page.endDate) : got === 0 ? "Fills in as you go" : `${got} of ${page.stamps.length} so far`}</Sub>
        </Box>
        <Button as={Link} to={`/trips/${page.tripId}`} variant="ghost" color="ac" flexShrink={0}>
          {over ? "Look back" : "See the plan"}
        </Button>
      </Flex>
      <Grid templateColumns="repeat(auto-fill, minmax(104px, 1fr))" gap="14px 6px" justifyItems="center">
        {page.stamps.map((s) => (
          <StampMark key={s.stopId} stamp={s} />
        ))}
      </Grid>
    </Card>
  );
}
