import { Box, Button, Flex, FormControl, FormErrorMessage, FormHelperText, FormLabel, Input, Select, Text, type InputProps } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { LinkRow } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { COMMON_CURRENCIES } from "@/modules/trips/utils/money";
import { linkOf } from "./kinds";

/** A labelled box to type in. */
export function Field({ label, value, onChange, help, error, children, ...rest }: { label: string; value?: string; onChange?: (text: string) => void; help?: ReactNode; error?: string; children?: ReactNode } & Omit<InputProps, "onChange" | "value">) {
  return (
    <FormControl isInvalid={Boolean(error)} minW={0}>
      <FormLabel>{label}</FormLabel>
      {children ?? <Input value={value ?? ""} onChange={(e) => onChange?.(e.target.value)} {...rest} />}
      {error ? <FormErrorMessage>{error}</FormErrorMessage> : help && <FormHelperText>{help}</FormHelperText>}
    </FormControl>
  );
}

/** An amount that may be left empty. */
export function MoneyField({ label, value, onChange, ...rest }: { label: string; value?: number; onChange: (n: number | undefined) => void } & Omit<InputProps, "onChange" | "value">) {
  return <Field label={label} type="number" inputMode="decimal" min={0} step="any" value={value === undefined ? "" : String(value)} onChange={(t) => onChange(t === "" ? undefined : Number(t))} {...rest} />;
}

export function CurrencyField({ value, home, onChange }: { value: string; home: string; onChange: (code: string) => void }) {
  return (
    <Field label="Currency">
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        {[...new Set([home, value, ...COMMON_CURRENCIES])].map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** A booking number; pressing it copies it. */
export function CopyRow({ label, value }: { label: string; value: string }) {
  const say = useSay();
  return (
    <LinkRow
      data-private
      icon="ticket"
      title={value}
      sub={`${label}. Press to copy`}
      onClick={() =>
        void navigator.clipboard.writeText(value).then(
          () => say(`Copied ${value}`),
          () => say("Couldn’t copy it. Select the number instead", { tone: "bad" }),
        )
      }
    />
  );
}

export function OpenLinkRow({ url }: { url: string }) {
  let host = url;
  try {
    host = new URL(linkOf(url)).host;
  } catch {
    // Not a web address; shown as it was typed.
  }
  return <LinkRow as="a" {...{ href: linkOf(url), target: "_blank", rel: "noreferrer" }} icon="link" title="Open the booking" sub={host} />;
}

/** Save at the foot of a form sheet. */
export const SaveButton = ({ busy, children = "Save" }: { busy: boolean; children?: ReactNode }) => (
  <Button type="submit" size="lg" w="full" isLoading={busy}>
    {children}
  </Button>
);

/** A question answered by pressing one of a few chips. */
export function Pick({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box role="group" aria-label={label}>
      <Text fontSize="13px" fontWeight={700} mb="8px">
        {label}
      </Text>
      <Flex gap="8px" flexWrap="wrap">
        {children}
      </Flex>
    </Box>
  );
}
