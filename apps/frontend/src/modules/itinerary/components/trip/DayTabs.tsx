import { Box, Flex } from "@chakra-ui/react";
import { useEffect, useRef } from "react";
import { dateNumber, longDay, todayYmd, weekday } from "@/utils/words";
import { usePlan } from "./usePlan";

/** The whole trip, or one of its days. */
export function DayTabs({ open }: { open: number | null }) {
  const { days, legs, openDay, titleOf } = usePlan();
  const row = useRef<HTMLDivElement>(null);
  const today = todayYmd();
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (el && row.current) row.current.scrollTo({ left: el.offsetLeft - row.current.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
  }, [open]);
  return (
    <Flex ref={row} role="group" aria-label="Days" gap="6px" position="relative" overflowX="auto" mx={{ base: "-16px", md: "-28px" }} px={{ base: "16px", md: "28px" }} py="4px" sx={{ scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
      <Tab on={open === null} color="var(--p)" ink="var(--pt)" top="All" foot="Trip" label="The whole trip" onClick={() => openDay(null)} />
      {days.map((d, i) => {
        const color = `var(--d${((d.dayNumber - 1) % 8) + 1})`;
        const newTown = legs.length > 1 && d.legId !== days[i - 1]?.legId;
        return (
          <Flex key={d.dayNumber} gap="6px" align="center">
            {newTown && i > 0 && <Box w="1px" h="32px" bg="ln" flexShrink={0} />}
            <Tab
              on={open === d.dayNumber}
              color={color}
              ink="var(--dt)"
              top={dateNumber(d.date)}
              foot={d.date === today ? "Today" : weekday(d.date).slice(0, 3)}
              label={`${longDay(d.date)}, ${titleOf(d)}`}
              onClick={() => openDay(d.dayNumber)}
            />
          </Flex>
        );
      })}
    </Flex>
  );
}

function Tab({ on, color, ink, top, foot, label, onClick }: { on: boolean; color: string; ink: string; top: React.ReactNode; foot: string; label: string; onClick: () => void }) {
  return (
    <Flex
      as="button"
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      direction="column"
      align="center"
      justify="center"
      minW={{ base: "62px", md: "74px" }}
      minH="56px"
      borderRadius="15px"
      flexShrink={0}
      bg={on ? color : "transparent"}
      color={on ? ink : "tx"}
      transition="background .2s"
      _hover={on ? undefined : { bg: "sunk" }}
      _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "-3px" }}
      className="num"
    >
      <Box fontFamily="heading" fontWeight={800} fontSize="17px" lineHeight={1.2} color={on ? ink : color}>
        {top}
      </Box>
      <Box fontSize="12px" fontWeight={600} lineHeight={1.3}>
        {foot}
      </Box>
    </Flex>
  );
}
