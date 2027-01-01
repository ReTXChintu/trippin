import { Box, Flex } from "@chakra-ui/react";
import { Seg } from "@/components/ui/kit";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { BedsAndTickets } from "./booked/BedsAndTickets";
import { MoneyPage } from "./booked/MoneyPage";

/** Beds, tickets and what it all costs. */
export function BookedTab({ view }: { view: string | null }) {
  const { goTo } = usePlan();
  const money = view === "money";
  return (
    <Box>
      <Flex mb="16px">
        <Seg<"booked" | "money">
          label="Booked"
          value={money ? "money" : "booked"}
          onChange={(v) => goTo("booked", v === "money" ? "money" : undefined)}
          options={[
            { value: "booked", label: "Beds and tickets", icon: "ticket" },
            { value: "money", label: "Trip money", icon: "rupee" },
          ]}
        />
      </Flex>
      {money ? <MoneyPage /> : <BedsAndTickets />}
    </Box>
  );
}
