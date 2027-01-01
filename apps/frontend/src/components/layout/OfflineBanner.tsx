import { Flex, Text } from "@chakra-ui/react";
import { useOnlineStatus } from "@/components/states/useOnlineStatus";
import { TIcon } from "@/components/ui/icons";

/** Shown while there's no connection: the pages still open from the last copy they saw. */
export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <Flex role="status" align="center" justify="center" gap="8px" minH="36px" px="16px" py="6px" bg="warnSoft" color="warn" fontSize="13px" fontWeight={600}>
      <TIcon name="wifioff" size={17} />
      <Text>No connection. This is what you saw last, and changes have to wait.</Text>
    </Flex>
  );
}
