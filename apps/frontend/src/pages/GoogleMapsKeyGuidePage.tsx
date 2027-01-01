import { Box, Flex, Grid, Link as Out, ListItem, Table, Tbody, Td, Text, Th, Thead, Tr, UnorderedList } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Btn, Card, Sub, Tag, Title } from "@/components/ui/kit";
import { GOOGLE_CONSOLE } from "@/modules/profile/constants/google-console";
import { useGoogleUsageQuery } from "@/modules/profile/hooks/useProfile";

const APIS = [
  { name: "Places API (New)", why: "Finding places, their photos and hours, and food near a stop", href: "https://console.cloud.google.com/apis/library/places.googleapis.com" },
  { name: "Geocoding API", why: "Finding the address you type for a hotel or stay", href: "https://console.cloud.google.com/apis/library/geocoding-backend.googleapis.com" },
  { name: "Directions API", why: "Real roads and travel times between stops", href: "https://console.cloud.google.com/apis/library/directions-backend.googleapis.com" },
];
const CREDENTIALS = "https://console.cloud.google.com/apis/credentials";
/** The calls a trip makes, of all those Google lists. */
const USED = ["autocomplete", "textSearchEnterprise", "nearbyEnterprise", "detailsAtmosphere", "photos", "geocoding", "directions"];

function Away({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Btn as="a" href={href} target="_blank" rel="noreferrer" size="sm" variant="secondary" icon="link" flexShrink={0}>
      {children}
    </Btn>
  );
}

function Step({ n, title, children, action }: { n: number; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card as="li" p={{ base: "16px", md: "20px" }} display="flex" gap="14px">
      <Flex w="36px" h="40px" borderRadius="18px 18px 9px 9px" bg="ac" color="acTx" align="center" justify="center" fontFamily="heading" fontWeight={800} fontSize="17px" flexShrink={0} className="num" aria-hidden>
        {n}
      </Flex>
      <Box flex={1} minW={0}>
        <Title as="h2" size={18} mt="6px">
          {title}
        </Title>
        <Grid mt="8px" gap="8px" templateColumns="minmax(0, 1fr)" fontSize="14.5px" lineHeight={1.5} sx={{ "& b": { fontWeight: 700 } }}>
          {children}
        </Grid>
        {action && <Box mt="14px">{action}</Box>}
      </Box>
    </Card>
  );
}

/** How to get a Google Maps key, lock it down, and keep the bill at nothing. */
export function GoogleMapsKeyGuidePage() {
  const { data } = useGoogleUsageQuery();
  const prices = data?.pricing.filter((p) => USED.includes(p.sku)) ?? [];
  return (
    <Grid gap="16px" templateColumns="minmax(0, 1fr)">
      <Box>
        <Btn as={Link} to="/profile#api-keys" variant="ghost" icon="back" ml="-12px">
          Settings
        </Btn>
        <Title as="h1" size={28} mt="2px">
          Get your Google Maps key
        </Title>
        <Sub mt="6px" fontSize="14.5px">
          Trippin finds places, photos, food and real roads with a key of your own. It takes about ten minutes. Google gives free calls every month, which usually covers a few trips. Past that, Google
          charges your own account.
        </Sub>
      </Box>

      <Grid gap="16px" alignItems="start" templateColumns={{ base: "minmax(0, 1fr)", xl: "minmax(0, 2fr) minmax(380px, 1fr)" }}>
        <Grid as="ol" listStyleType="none" gap="12px" templateColumns="minmax(0, 1fr)">
          <Step n={1} title="Make a Google Cloud project" action={<Away href="https://console.cloud.google.com/projectcreate">Make a project</Away>}>
            <Text>Sign in with your Google account, give the project a name such as “Trippin”, and press Create. Check it is the one chosen at the top of the page.</Text>
          </Step>
          <Step n={2} title="Turn on billing" action={<Away href={GOOGLE_CONSOLE.billing}>Open billing</Away>}>
            <Text>Google wants a card even for the free calls. Link the project to a billing account. New accounts usually get some credit to start with.</Text>
            <Sub>You pay only for calls past the free ones. Step 6 puts a limit on that.</Sub>
          </Step>
          <Step n={3} title="Turn on the three services Trippin uses">
            <Text>
              Open each one and press <b>Enable</b>.
            </Text>
            {APIS.map((a) => (
              <Flex key={a.name} align="center" gap="10px 14px" wrap="wrap" p="12px 14px" borderRadius="14px" bg="sf2">
                <Box flex="1 1 220px" minW={0}>
                  <Text fontWeight={700}>{a.name}</Text>
                  <Sub>{a.why}</Sub>
                </Box>
                <Away href={a.href}>Open it</Away>
              </Flex>
            ))}
            <Sub>You don’t need the Maps JavaScript API. The maps you see in Trippin are free ones.</Sub>
          </Step>
          <Step n={4} title="Make the key" action={<Away href={CREDENTIALS}>Open Credentials</Away>}>
            <Text>
              Press <b>Create credentials</b>, then <b>API key</b>. Google shows the key, which starts with “AIza”. Copy it.
            </Text>
          </Step>
          <Step n={5} title="Lock the key down" action={<Away href={CREDENTIALS}>Open the key</Away>}>
            <Text>Open the key you just made, so nobody can use it for anything else if it ever leaks.</Text>
            <UnorderedList spacing="6px" ml="20px">
              <ListItem>
                <b>API restrictions.</b> Choose “Restrict key” and tick only the three services from step 3.
              </ListItem>
              <ListItem>
                <b>Application restrictions.</b> Choose “IP addresses” and add your Trippin server’s address, or leave it at “None”. Don’t choose “Websites”: Trippin asks Google from its server, not from
                your browser, so that would block everything.
              </ListItem>
            </UnorderedList>
          </Step>
          <Step n={6} title="Put a limit on the spending">
            <UnorderedList spacing="6px" ml="20px">
              <ListItem>
                <b>A daily limit.</b> In Places API (New), open Quotas and lower the requests per day. Google stops there, so there are no surprises.
              </ListItem>
              <ListItem>
                <b>A budget alert.</b> In Billing, open Budgets and alerts, and make a budget of, say, $5 with emails at 50%, 90% and 100%. This only warns you. It doesn’t stop anything, so set the daily
                limit too.
              </ListItem>
            </UnorderedList>
            <Flex gap="8px" wrap="wrap" mt="4px">
              <Away href={GOOGLE_CONSOLE.quotas}>Open quotas</Away>
              <Away href={GOOGLE_CONSOLE.budgets}>Open budgets</Away>
            </Flex>
          </Step>
          <Step
            n={7}
            title="Give Trippin the key"
            action={
              <Btn as={Link} to="/profile#api-keys" icon="key">
                Add it in Settings
              </Btn>
            }
          >
            <Text>In Settings, open the Google Maps key, paste it and save. It is kept encrypted. Trips you own use it, and so do the people you share them with, on those trips only.</Text>
          </Step>
        </Grid>

        <Card as="aside" p={{ base: "16px", md: "20px" }} position={{ xl: "sticky" }} top={{ xl: "84px" }}>
          <Title as="h2" size={20}>
            What it costs
          </Title>
          <Sub mt="6px" fontSize="14px">
            Every kind of call has its own free amount each month. Trippin keeps what it learns about a place for weeks, so planning a trip usually stays inside these. Your own count is in Settings.
          </Sub>
          {prices.length > 0 && (
            <Box mt="14px" overflowX="auto">
              <Table size="sm" sx={{ "th, td": { px: "6px", borderColor: "ln" }, "th:first-of-type, td:first-of-type": { pl: 0 }, "th:last-of-type, td:last-of-type": { pr: 0 }, th: { color: "tx2", textTransform: "none", letterSpacing: 0, fontFamily: "body", fontSize: "12.5px" } }}>
                <Thead>
                  <Tr>
                    <Th>Call</Th>
                    <Th isNumeric>Free a month</Th>
                    <Th isNumeric>Then, for 1,000</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {prices.map((p) => (
                    <Tr key={p.sku}>
                      <Td>
                        {p.label} <Tag minH="20px">{p.tier}</Tag>
                      </Td>
                      <Td isNumeric className="num">
                        {p.freePerMonth.toLocaleString("en-US")}
                      </Td>
                      <Td isNumeric className="num">
                        ${p.usdPer1000.toFixed(2)}
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </Box>
          )}
          <Sub mt="14px">
            Google’s list prices in US dollars from March 2025, before taxes and credits.{" "}
            <Out href="https://developers.google.com/maps/billing-and-pricing/pricing" isExternal color="ac" fontWeight={700}>
              See Google’s own page for the latest
            </Out>
            .
          </Sub>
        </Card>
      </Grid>
    </Grid>
  );
}
