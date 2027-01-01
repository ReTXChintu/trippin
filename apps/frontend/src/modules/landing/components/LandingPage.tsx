import { Box, Button, Flex, Grid, Link as Anchor, SimpleGrid, Text, Textarea } from "@chakra-ui/react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BRAND_NAME } from "@/components/brand/BrandLogo";
import { SIDE, TopBar } from "@/components/layout/Bars";
import { useApkInfo } from "@/components/layout/useApkInfo";
import { TripScene } from "@/components/trips/TripScene";
import { TIcon, type IconName } from "@/components/ui/icons";
import { Btn, Card, Chip, DayDisc, Disc, SkyBar, Sub, Tag, Title } from "@/components/ui/kit";
import { clockDigits, ampm } from "@/utils/words";
import { savePendingTripPrompt } from "../pending-prompt";

const HOW: [IconName, string, string][] = [
  ["spark", "Say where", "In one sentence, or pick the towns and nights yourself."],
  ["heart", "Like places", "Search or swipe. Everyone gives hearts, and the most wanted rise to the top."],
  ["bed", "Add your stays", "Every day starts and ends where you sleep."],
  ["route", "Get your days", "Real times, the way between stops, and a good spot at sunset."],
  ["move", "Change anything", "Drag it, swap it, pin it. Trippin says what fits, and every step can be undone."],
  ["crew", "Bring everyone", "One link. Some can change the plan, others just look, vote and comment."],
  ["ticket", "Keep it together", "Tickets, stays, packing and what it all costs."],
  ["nav", "Go", "Today shows what’s next, on your phone, even with no signal."],
];

const ASK = ["Five days in Goa with friends, beaches and old forts", "Two weeks in Japan in April, food and temples", "A slow weekend in Jaipur"];

/** What Trippin is, for someone who just got here. */
export function LandingPage() {
  const apk = useApkInfo();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const start = (e?: FormEvent) => {
    e?.preventDefault();
    const said = text.trim();
    if (said) savePendingTripPrompt(said);
    navigate(`/login?callbackUrl=${encodeURIComponent(said ? "/trips/new?mode=describe" : "/trips/new")}`);
  };
  const jump = { display: "flex", alignItems: "center", h: "44px", px: "14px", borderRadius: "full", fontSize: "14px", fontWeight: 700, color: "tx2", _hover: { bg: "sunk", color: "tx" } } as const;
  return (
    <Flex direction="column" minH="100dvh" bg="bg" overflowX="clip">
      <TopBar home="/">
        <Flex as="nav" aria-label="On this page" display={{ base: "none", md: "flex" }}>
          <Anchor href="#how-it-works" {...jump}>
            How it goes
          </Anchor>
          <Anchor href="#about-ai" {...jump}>
            About AI
          </Anchor>
        </Flex>
        <Box flex={1} />
        {apk && (
          <Btn as="a" href={apk.url} download="trippin.apk" title={`Trippin for Android, version ${apk.version}`} variant="ghost" colorScheme="gray" icon="phone" display={{ base: "none", sm: "inline-flex" }}>
            Get the app
          </Btn>
        )}
        <Btn as={Link} to="/login">
          Sign in
        </Btn>
      </TopBar>

      <Box as="main" flex={1}>
        <Grid as="section" px={SIDE} pt={{ base: "20px", md: "28px" }} pb={{ base: "28px", md: "44px" }} gap={{ base: "24px", lg: "44px" }} templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1.1fr)" }} alignItems="center">
          <Box>
            <Title as="h1" size={62} fontSize={{ base: "40px", md: "54px", xl: "66px" }} lineHeight={1.02}>
              Plan the trip, not the group chat.
            </Title>
            <Text mt="16px" fontSize={{ base: "16px", md: "18px" }} lineHeight={1.5} color="tx2">
              Say where you’re going. Trippin lines up the days around where you sleep, what’s open and when the sun sets, and keeps everyone on the same plan.
            </Text>
            <Card as="form" mt="22px" p="14px" borderRadius="3xl" boxShadow="ds2" onSubmit={start}>
              <Textarea
                aria-label="Describe your trip"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                placeholder="Where, how long, and what you love"
                fontSize="16px"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) start();
                }}
              />
              <Flex gap="8px" mt="10px" flexWrap="wrap" role="group" aria-label="Examples">
                {ASK.map((a) => (
                  <Chip key={a} h="auto" minH="40px" py="6px" whiteSpace="normal" textAlign="left" flexShrink={1} aria-pressed={undefined} onClick={() => setText(a)}>
                    {a}
                  </Chip>
                ))}
              </Flex>
              <Flex mt="14px" gap="12px" align="center" flexWrap="wrap">
                <Btn type="submit" size="lg" w={{ base: "full", sm: "auto" }}>
                  Start planning
                </Btn>
                <Button as={Link} to={`/login?callbackUrl=${encodeURIComponent("/trips/new")}`} variant="ghost" color="ac">
                  Or pick the towns yourself
                </Button>
              </Flex>
            </Card>
            <Flex mt="16px" gap="8px 18px" flexWrap="wrap" fontSize="14px" fontWeight={600}>
              {["Free to start", "Any country, any money", "Works with no signal"].map((t) => (
                <Flex key={t} align="center" gap="6px">
                  <TIcon name="check" size={18} color="good" />
                  {t}
                </Flex>
              ))}
            </Flex>
          </Box>
          <Example />
        </Grid>

        <Box as="section" id="how-it-works" px={SIDE} py={{ base: "28px", md: "40px" }} bg="sf" borderTopWidth="1px" borderBottomWidth="1px" borderColor="ln" sx={{ scrollMarginTop: "64px" }}>
          <Title as="h2" size={34} fontSize={{ base: "27px", md: "34px" }} mb="20px">
            From “we should go” to “turn left here”
          </Title>
          <SimpleGrid as="ol" listStyleType="none" columns={{ base: 1, sm: 2, lg: 4 }} spacing={{ base: "18px", md: "26px" }}>
            {HOW.map(([icon, title, body]) => (
              <Flex as="li" key={title} gap="14px">
                <Disc icon={icon} size={48} />
                <Box>
                  <Title as="h3" size={19}>
                    {title}
                  </Title>
                  <Sub mt="3px" fontSize="14px">
                    {body}
                  </Sub>
                </Box>
              </Flex>
            ))}
          </SimpleGrid>
        </Box>

        <Flex as="section" id="about-ai" px={SIDE} py={{ base: "28px", md: "40px" }} gap="18px" align="flex-start" sx={{ scrollMarginTop: "64px" }}>
          <Disc icon="spark" size={56} display={{ base: "none", sm: "flex" }} />
          <Box>
            <Title as="h2" size={25}>
              AI, only if you want it
            </Title>
            <Text mt="6px" fontSize="16px" lineHeight={1.5} color="tx2">
              The days are worked out from opening hours, distances and your own choices, not made up. AI can read your sentence, answer questions and write a guide to a town. It uses your own OpenAI or Gemini key, or a shared one. Without any, you still get the whole planner.
            </Text>
          </Box>
        </Flex>
      </Box>

      <Flex as="footer" px={SIDE} py="18px" align="center" justify="space-between" gap="12px" flexWrap="wrap" borderTopWidth="1px" borderColor="ln">
        <Sub>© {BRAND_NAME}. Made with SpendLog and InFrame.</Sub>
        {apk && (
          <Anchor href={apk.url} download="trippin.apk" fontSize="14px" fontWeight={700} color="ac" py="10px">
            Get the Android app
          </Anchor>
        )}
      </Flex>
    </Flex>
  );
}

const STOPS: { at: number; to: number; icon: IconName; name: string; text: string; way?: string }[] = [
  { at: 615, to: 735, icon: "beach", name: "Butterfly Beach", text: "2 h", way: "30 min by boat" },
  { at: 765, to: 840, icon: "eat", name: "Lunch by the water", text: "1 h 15 min", way: "30 min by boat" },
  { at: 885, to: 975, icon: "fort", name: "Cabo de Rama Fort", text: "1 h 30 min", way: "45 min by cab" },
  { at: 1010, to: 1120, icon: "beach", name: "Agonda Beach", text: "Best seat for the sunset", way: "35 min by cab" },
];

/** A made-up day, drawn the way the planner draws a real one. */
function Example() {
  return (
    <Box as="figure" m={0} position="relative" borderRadius="3xl" overflow="hidden" isolation="isolate" p={{ base: "90px 12px 12px", md: "150px 24px 24px", lg: "170px 28px 28px" }} boxShadow="ds2">
      <TripScene seed="trip" position="absolute" inset={0} w="full" h="full" zIndex={-1} />
      <Card p={{ base: "14px", md: "20px" }} borderRadius="3xl" boxShadow="ds2">
        <Flex align="flex-start" justify="space-between" gap="10px">
          <Box as="figcaption">
            <Title as="h2" size={23}>
              Boats, a cliff fort, Agonda
            </Title>
            <Sub mt="2px">An example day in Goa</Sub>
          </Box>
          <Tag tone="good">Comfortable</Tag>
        </Flex>
        <SkyBar mt="12px" day={1} sunset={1105} height={32} times blocks={STOPS.map((s) => ({ from: s.at, to: s.to }))} label="Four stops between 10:15 am and 6:40 pm, sunset 6:25 pm" />
        <Box as="ol" listStyleType="none" mt="8px">
          {STOPS.map((s, i) => (
            <Box as="li" key={s.name}>
              {s.way && (
                <Flex align="center" gap="8px" pl="66px" minH="28px" fontSize="13px" color="tx2" className="num">
                  <TIcon name={s.way.includes("boat") ? "boat" : "cab"} size={16} />
                  {s.way}
                </Flex>
              )}
              <Flex align="center" gap="12px">
                <Box w="42px" textAlign="right" lineHeight={1.1} className="num">
                  <Text fontSize="14px" fontWeight={800}>
                    {clockDigits(s.at)}
                  </Text>
                  <Text fontSize="11.5px" color="tx2" fontWeight={600}>
                    {ampm(s.at)}
                  </Text>
                </Box>
                <Flex flex={1} minW={0} align="center" gap="12px" px="12px" py="9px" borderRadius="16px" borderWidth="1px" borderColor={i === 3 ? "sun" : "ln"} bg={i === 3 ? "sunSoft" : "sf"}>
                  <DayDisc day={1} size={28}>
                    {i + 1}
                  </DayDisc>
                  <Box flex={1} minW={0}>
                    <Text fontSize="14.5px" fontWeight={700} lineHeight={1.25}>
                      {s.name}
                    </Text>
                    <Sub>{s.text}</Sub>
                  </Box>
                  <TIcon name={i === 3 ? "sunset" : s.icon} size={22} color={i === 3 ? "sunInk" : "tx2"} />
                </Flex>
              </Flex>
            </Box>
          ))}
        </Box>
      </Card>
    </Box>
  );
}
