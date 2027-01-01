import { Box, Flex } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { Card, Sub, Title } from "@/components/ui/kit";

/** One group of settings. */
export function Group({ title, sub, id, children, aside }: { title: string; sub?: ReactNode; id?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <Card as="section" id={id} aria-label={title} p="14px 16px 16px" sx={{ scrollMarginTop: "84px" }}>
      <Flex align="flex-start" justify="space-between" gap="10px" mb="12px">
        <Box minW={0}>
          <Title as="h2" size={18}>
            {title}
          </Title>
          {sub && <Sub mt="2px">{sub}</Sub>}
        </Box>
        {aside}
      </Flex>
      {children}
    </Card>
  );
}
