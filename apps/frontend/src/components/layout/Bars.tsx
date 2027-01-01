import { Box, Button, Flex } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BrandLogo, BrandMark } from "@/components/brand/BrandLogo";
import { TIcon, type IconName } from "@/components/ui/icons";

/** The top bar's height: what sticks below it has to know. */
export const BAR = 64;
/** The sides of every page: 16px on phones, 28px beyond. */
export const SIDE = { base: "16px", md: "28px" };

/** One bar across the top of every page. */
export function TopBar({ home = "/dashboard", children }: { home?: string; children?: ReactNode }) {
  return (
    <Flex as="header" position="sticky" top={0} zIndex="docked" h={`${BAR}px`} align="center" gap={{ base: "8px", lg: "14px" }} px={SIDE} bg="sf" borderBottomWidth="1px" borderColor="ln">
      <Box as={Link} to={home} aria-label="Trippin, all trips" flexShrink={0} borderRadius="12px" py="4px" _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "2px" }}>
        <Box display={{ base: "none", xl: "block" }}>
          <BrandLogo size={36} fontSize="24px" />
        </Box>
        <Box display={{ base: "flex", xl: "none" }}>
          <BrandMark size={34} />
        </Box>
      </Box>
      {children}
    </Flex>
  );
}

export interface NavEntry {
  key: string;
  label: string;
  icon: IconName;
  on: boolean;
  to?: string;
  onClick?: () => void;
  /** Something new or missing there. */
  dot?: string;
}

const Dot = ({ label }: { label: string }) => <Box as="span" role="img" aria-label={label} display="block" w="9px" h="9px" borderRadius="full" bg="sun" boxShadow="0 0 0 2px var(--card)" />;

/** The pages, as pills in the top bar. Phones have them at the bottom. */
export function NavPills({ label, items }: { label: string; items: NavEntry[] }) {
  return (
    <Flex as="nav" aria-label={label} gap="4px" display={{ base: "none", lg: "flex" }} flexShrink={0}>
      {items.map((t) => (
        <Button
          key={t.key}
          {...(t.to ? { as: Link, to: t.to } : { type: "button" as const, onClick: t.onClick })}
          aria-current={t.on ? "page" : undefined}
          variant="unstyled"
          display="inline-flex"
          alignItems="center"
          gap="8px"
          h="44px"
          px={{ lg: "12px", xl: "15px" }}
          borderRadius="full"
          fontSize="14px"
          fontWeight={700}
          color={t.on ? "ac" : "tx2"}
          bg={t.on ? "sunk" : "transparent"}
          _hover={{ bg: "sunk" }}
        >
          <TIcon name={t.icon} size={18} />
          {t.label}
          {t.dot && <Dot label={t.dot} />}
        </Button>
      ))}
    </Flex>
  );
}

/** The same pages at the foot of the screen on phones. */
export function BottomBar({ label, items }: { label: string; items: NavEntry[] }) {
  return (
    <Flex
      as="nav"
      aria-label={label}
      display={{ base: "flex", lg: "none" }}
      position="fixed"
      left={0}
      right={0}
      bottom={0}
      zIndex="docked"
      pb="env(safe-area-inset-bottom)"
      bg="sf"
      borderTopWidth="1px"
      borderColor="ln"
    >
      {items.map((t) => (
        <Flex
          key={t.key}
          as={t.to ? Link : "button"}
          {...(t.to ? { to: t.to } : { type: "button", onClick: t.onClick })}
          aria-current={t.on ? "page" : undefined}
          direction="column"
          align="center"
          justify="center"
          gap="2px"
          flex={1}
          minW={0}
          h="66px"
          fontSize="12px"
          fontWeight={700}
          color={t.on ? "ac" : "tx2"}
          _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "-3px" }}
        >
          <Flex position="relative" align="center" justify="center" w="52px" h="30px" borderRadius="full" bg={t.on ? "sunk" : "transparent"} transition="background .2s">
            <TIcon name={t.icon} size={22} />
            {t.dot && (
              <Box position="absolute" top="1px" right="9px" lineHeight={0}>
                <Dot label={t.dot} />
              </Box>
            )}
          </Flex>
          {t.label}
        </Flex>
      ))}
    </Flex>
  );
}

/** The page itself, as wide as the screen. The bottom bar never covers the end of it. */
export function Page({ children, ...rest }: { children: ReactNode } & React.ComponentProps<typeof Box>) {
  return (
    <Box as="main" px={SIDE} pt={{ base: "16px", md: "22px" }} pb={{ base: "100px", lg: "40px" }} overflowX="clip" {...rest}>
      {children}
    </Box>
  );
}
