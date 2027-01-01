import { Box, Button, Flex, Grid } from "@chakra-ui/react";
import { addMonths, format, getDaysInMonth, parseISO } from "date-fns";
import { useState } from "react";
import { IconBtn, Title } from "@/components/ui/kit";
import { longDay, todayYmd } from "@/utils/words";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A month to press the first day in. The days of the trip are filled in from there. */
export function Calendar({ start, end, onPick }: { start: string; end: string; onPick: (ymd: string) => void }) {
  const [month, setMonth] = useState(() => start.slice(0, 7));
  const [seen, setSeen] = useState(start);
  // The start can also be typed: show its month.
  if (seen !== start) {
    setSeen(start);
    setMonth(start.slice(0, 7));
  }
  const first = parseISO(`${month}-01`);
  const today = todayYmd();
  const turn = (by: number) => setMonth(format(addMonths(first, by), "yyyy-MM"));
  const lead = (first.getDay() + 6) % 7;
  const days = Array.from({ length: getDaysInMonth(first) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  return (
    <Box>
      <Flex align="center" gap="4px" mb="6px">
        <Title as="h3" size={17} flex={1} aria-live="polite">
          {format(first, "MMMM yyyy")}
        </Title>
        <IconBtn icon="back" label="The month before" iconSize={20} isDisabled={month <= today.slice(0, 7)} onClick={() => turn(-1)} />
        <IconBtn icon="next" label="The month after" iconSize={20} onClick={() => turn(1)} />
      </Flex>
      <Grid templateColumns="repeat(7, minmax(0, 1fr))" rowGap="4px" textAlign="center">
        {WEEK.map((d) => (
          <Box key={d} fontSize="12px" fontWeight={700} color="tx2" pb="4px" aria-hidden>
            {d.slice(0, 1)}
          </Box>
        ))}
        {days.map((d, i) => {
          const on = d >= start && d <= end;
          const edge = d === start || d === end;
          return (
            <Button
              key={d}
              type="button"
              variant="unstyled"
              aria-label={`Start on ${longDay(d)}`}
              aria-pressed={d === start}
              isDisabled={d < today}
              onClick={() => onPick(d)}
              gridColumnStart={i === 0 ? lead + 1 : undefined}
              display="flex"
              minW={0}
              h="44px"
              fontSize="14px"
              fontWeight={700}
              className="num"
              bg={edge ? "fill" : on ? "sunk" : "transparent"}
              color={edge ? "onFill" : "tx"}
              borderRadius={d === start && d === end ? "13px" : d === start ? "13px 0 0 13px" : d === end ? "0 13px 13px 0" : on ? 0 : "13px"}
              boxShadow={d === today && !edge ? "inset 0 0 0 1.5px var(--line)" : undefined}
              _hover={edge ? {} : { bg: "sunk" }}
            >
              {Number(d.slice(8))}
            </Button>
          );
        })}
      </Grid>
    </Box>
  );
}
