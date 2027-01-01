import { Box, Input, type InputProps } from "@chakra-ui/react";
import { useState } from "react";
import { IconBtn } from "@/components/ui/kit";

/** A box for a key or password: hidden as you type it, with an eye to look. */
export function Secret(props: InputProps) {
  const [seen, setSeen] = useState(false);
  return (
    <Box position="relative">
      <Input type={seen ? "text" : "password"} autoComplete="off" spellCheck={false} pr="52px" {...props} />
      <IconBtn icon={seen ? "eyeoff" : "eye"} label={seen ? "Hide password" : "Show password"} aria-pressed={seen} size={44} position="absolute" right="2px" top="50%" transform="translateY(-50%)" _active={{ transform: "translateY(-50%)" }} zIndex={1} onClick={() => setSeen(!seen)} />
    </Box>
  );
}
