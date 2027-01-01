import { Box, Flex, Grid, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { TripScene } from "@/components/trips/TripScene";
import { Title } from "@/components/ui/kit";
import { BAR, SIDE, TopBar } from "./Bars";

/** The pages you see before you're in: a picture with the point of it on one side, what to do on the
 * other. On phones the picture is a band across the top. */
export function Front({ seed, title, sub, over, action, children }: { seed: string; title: string; sub?: ReactNode; over?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Flex direction="column" minH="100dvh" bg="bg">
      <TopBar home="/">
        <Box flex={1} />
        {action}
      </TopBar>
      <Grid flex={1} templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 1.25fr) minmax(420px, 1fr)" }} templateRows={{ base: "auto 1fr", lg: "1fr" }}>
        <Flex as="section" position="relative" direction="column" justify="flex-end" gap="10px" minH={{ base: "230px", md: "320px", lg: `calc(100dvh - ${BAR}px)` }} px={SIDE} py={{ base: "20px", md: "32px" }} overflow="hidden" color="#fff" isolation="isolate">
          <TripScene seed={seed} position="absolute" inset={0} w="full" h="full" zIndex={-2} />
          <Box position="absolute" inset={0} zIndex={-1} bg="linear-gradient(0deg, rgba(4,24,22,.84), rgba(4,24,22,.5) 42%, rgba(4,24,22,.06) 78%)" />
          {over}
          <Title as="h1" size={46} fontSize={{ base: "32px", md: "46px" }} color="inherit" overflowWrap="anywhere">
            {title}
          </Title>
          {sub && (
            <Text fontSize={{ base: "15px", md: "17px" }} lineHeight={1.45} fontWeight={600}>
              {sub}
            </Text>
          )}
        </Flex>
        <Flex as="main" direction="column" justify={{ base: "flex-start", lg: "center" }} px={{ base: "16px", md: "28px", xl: "56px" }} py={{ base: "24px", md: "32px" }}>
          {children}
        </Flex>
      </Grid>
    </Flex>
  );
}
