import { Box, Button, Flex, useToast } from "@chakra-ui/react";
import { useCallback } from "react";
import { TIcon, type IconName } from "./icons";

interface SayOptions {
  /** Adds an Undo button. */
  undo?: () => void;
  tone?: "good" | "bad";
  icon?: IconName;
  /** A second line. */
  more?: string;
}

/** One line at the foot of the page about what just happened, with Undo when it can be undone.
 * Only the latest shows: two of them would be read as two things to do. */
export function useSay() {
  const toast = useToast();
  return useCallback(
    (text: string, { undo, tone, icon, more }: SayOptions = {}) => {
      toast.closeAll();
      toast({
        duration: undo ? 7000 : tone === "bad" ? 6000 : 3500,
        position: "bottom",
        render: ({ onClose }) => (
          <Flex
            role={tone === "bad" ? "alert" : "status"}
            align="center"
            gap="10px"
            minH="52px"
            maxW="min(560px, calc(100vw - 32px))"
            mb={{ base: "76px", lg: "14px" }}
            pl="16px"
            pr={undo ? "6px" : "16px"}
            py="6px"
            borderRadius="18px"
            bg="tx"
            color="bg"
            boxShadow="ds2"
            fontSize="14px"
            lineHeight="1.35"
            fontWeight={600}
            animation="t-rise .3s cubic-bezier(.2,1,.4,1)"
          >
            <TIcon name={icon ?? (tone === "bad" ? "warn" : "check")} size={20} color="var(--un)" />
            <Box flex={1}>
              {text}
              {more && (
                <Box fontSize="12.5px" fontWeight={500} opacity={0.85}>
                  {more}
                </Box>
              )}
            </Box>
            {undo && (
              <Button
                variant="unstyled"
                h="44px"
                px="14px"
                display="inline-flex"
                alignItems="center"
                color="var(--un)"
                fontWeight={800}
                fontSize="14px"
                onClick={() => {
                  onClose();
                  undo();
                }}
              >
                Undo
              </Button>
            )}
          </Flex>
        ),
      });
    },
    [toast],
  );
}
