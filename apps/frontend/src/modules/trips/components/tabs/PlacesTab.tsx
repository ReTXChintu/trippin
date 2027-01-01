import { Box, Flex } from "@chakra-ui/react";
import { Seg } from "@/components/ui/kit";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { AllPlaces } from "./places/AllPlaces";
import { FoodPage } from "./places/FoodPage";
import { GuidePage } from "./places/GuidePage";

type View = "all" | "food" | "guide";

/** Every place known for the trip, by town; then food, and what's special about each town. */
export function PlacesTab({ view, city }: { view: string | null; city: string | null }) {
  const { goTo } = usePlan();
  const now: View = view === "food" || view === "guide" ? view : "all";
  const pick = (
    <Seg<View>
      label="Places"
      value={now}
      onChange={(v) => goTo("places", v === "all" ? undefined : v)}
      options={[
        { value: "all", label: "Places", icon: "pin" },
        { value: "food", label: "Food", icon: "eat" },
        { value: "guide", label: "Local guide", icon: "sight" },
      ]}
    />
  );
  if (now === "all") return <AllPlaces pick={pick} />;
  return (
    <Box>
      <Flex mb="18px">{pick}</Flex>
      {now === "food" ? <FoodPage city={city} /> : <GuidePage city={city} />}
    </Box>
  );
}
