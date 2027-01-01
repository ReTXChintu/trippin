import { Box, Flex } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { Link, useLocation, useMatch } from "react-router-dom";
import { Btn, Face } from "@/components/ui/kit";
import { useAlertsQuery } from "@/modules/notifications/hooks/useAlerts";
import { useAuthStore } from "@/store/authStore";
import { plural } from "@/utils/words";
import { BottomBar, NavPills, Page, TopBar, type NavEntry } from "./Bars";
import { OfflineBanner } from "./OfflineBanner";

/** Every signed-in page. A trip's own page brings its own bar: it has the trip's name and tabs. */
export function AppLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const match = useMatch("/trips/:id");
  const user = useAuthStore((s) => s.user);
  const { data: alerts } = useAlertsQuery();
  const onTrip = Boolean(match && match.params.id !== "new");
  if (onTrip)
    return (
      <Box minH="100dvh" bg="bg">
        <OfflineBanner />
        {children}
      </Box>
    );

  const unread = alerts?.unreadCount ?? 0;
  const news = unread > 0 ? `${plural(unread, "new alert")}` : undefined;
  const trips: NavEntry = { key: "trips", label: "Trips", icon: "home", to: "/dashboard", on: pathname === "/dashboard" || (pathname.startsWith("/trips") && pathname !== "/trips/new") };
  const passport: NavEntry = { key: "passport", label: "Passport", icon: "passport", to: "/passport", on: pathname === "/passport" };
  const bell: NavEntry = { key: "alerts", label: "Alerts", icon: "bell", to: "/alerts", on: pathname === "/alerts", dot: news };
  const me: NavEntry = { key: "me", label: "Me", icon: "me", to: "/profile", on: pathname === "/profile" };
  return (
    <Box minH="100dvh" bg="bg">
      <OfflineBanner />
      <TopBar>
        <NavPills label="Main" items={[trips, passport, bell]} />
        <Box flex={1} />
        <Btn as={Link} to="/trips/new" icon="plus">
          New trip
        </Btn>
        <Flex as={Link} to="/profile" aria-label="You and your settings" title="You and your settings" borderRadius="full" p="2px" _focusVisible={{ outline: "3px solid var(--p)" }}>
          <Face person={{ name: user?.name ?? "You", avatar: user?.avatar ?? undefined }} size={40} />
        </Flex>
      </TopBar>
      <Page>{children}</Page>
      <BottomBar label="Main" items={[trips, passport, bell, me]} />
    </Box>
  );
}
