import { Flex, Text } from "@chakra-ui/react";
import { IconBtn } from "@/components/ui/kit";
import { plural } from "@/utils/words";

/** How many nights in a town. Zero is only for a trip that is one day long. */
export function NightsStepper({ name, nights, min = 1, readOnly, onChange }: { name: string; nights: number; min?: number; readOnly?: boolean; onChange: (n: number) => void }) {
  return (
    <Flex align="center" gap="2px" flexShrink={0}>
      {!readOnly && <IconBtn icon="minus" iconSize={18} variant="secondary" size={40} label={`One night less in ${name}`} isDisabled={nights <= min} onClick={() => onChange(nights - 1)} />}
      <Text fontWeight={700} minW="74px" textAlign="center" className="num" aria-live="polite">
        {nights === 0 ? "Just the day" : plural(nights, "night")}
      </Text>
      {!readOnly && <IconBtn icon="plus" iconSize={18} variant="secondary" size={40} label={`One night more in ${name}`} isDisabled={nights >= 30} onClick={() => onChange(nights + 1)} />}
    </Flex>
  );
}
