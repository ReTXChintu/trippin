import { Box, Flex, Input, List, ListItem, Spinner, Text } from "@chakra-ui/react";
import { useEffect, useId, useRef, useState } from "react";
import { TIcon } from "@/components/ui/icons";
import { Sub } from "@/components/ui/kit";
import { searchCities, type CityMatch } from "@/modules/places/api/places.api";

export interface CityValue {
  city: string;
  state?: string;
  country: string;
  lat?: number;
  lng?: number;
}

const DEBOUNCE_MS = 250;

/** Type a town and pick it from the list: its country and region come with it. Needs no Maps key. */
export function CityInput({
  value,
  onChange,
  placeholder = "Kyoto",
  autoFocus,
  isInvalid,
  size = "md",
  big,
  ariaLabel = "Town",
  onPick,
  clearOnPick,
  onEnterText,
}: {
  value: CityValue;
  onChange: (value: CityValue) => void;
  placeholder?: string;
  autoFocus?: boolean;
  isInvalid?: boolean;
  size?: "sm" | "md";
  /** A search box of its own, rather than a field in a form. */
  big?: boolean;
  ariaLabel?: string;
  /** Called only when a city is chosen from the list. */
  onPick?: (value: CityValue) => void;
  /** Empty the field after a pick (used to add cities one after another). */
  clearOnPick?: boolean;
  /** Enter with no list open: lets a typed name be used as is. */
  onEnterText?: (text: string) => void;
}) {
  const [query, setQuery] = useState(value.city);
  const [results, setResults] = useState<CityMatch[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => setQuery(value.city), [value.city]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const search = (q: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const { cities } = await searchCities(q);
        setResults(cities);
        setActive(0);
        setOpen(cities.length > 0);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);
  };

  const pick = (c: CityMatch) => {
    const picked = { city: c.name, state: c.state, country: c.country, lat: c.lat, lng: c.lng };
    onChange(picked);
    onPick?.(picked);
    setQuery(clearOnPick ? "" : c.name);
    setResults([]);
    setOpen(false);
  };

  return (
    <Box ref={box} position="relative" w="full">
      {big && (
        <Flex position="absolute" left="16px" top={0} h="52px" align="center" color="tx2" pointerEvents="none" zIndex={1}>
          <TIcon name="search" size={20} />
        </Flex>
      )}
      <Input
        size={big ? undefined : size}
        value={query}
        h={big ? "52px" : undefined}
        pl={big ? "48px" : undefined}
        pr={loading ? "40px" : undefined}
        borderRadius={big ? "16px" : undefined}
        autoFocus={autoFocus}
        isInvalid={isInvalid}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        onChange={(e) => {
          setQuery(e.target.value);
          // Typing a new name forgets the old pick until one is chosen (or typed in full).
          onChange({ city: e.target.value, state: undefined, country: e.target.value === value.city ? value.country : "" });
          search(e.target.value);
        }}
        onFocus={() => results.length > 0 && setOpen(true)}
        onKeyDown={(e) => {
          if (!open) {
            if (e.key === "Enter" && onEnterText) {
              e.preventDefault();
              if (query.trim().length >= 2) onEnterText(query.trim());
            }
            return;
          }
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (results[active]) pick(results[active]);
          } else if (e.key === "Escape") {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {loading && (
        <Flex position="absolute" right="12px" top={0} h="full" align="center">
          <Spinner size="sm" />
        </Flex>
      )}
      {open && (
        <List id={`${id}-list`} role="listbox" aria-label="Towns" position="absolute" zIndex={9} top="calc(100% + 6px)" w="full" p="6px" bg="sf" borderWidth="1px" borderColor="ln" borderRadius="18px" boxShadow="ds2" maxH="320px" overflowY="auto">
          {results.map((c, i) => (
            <ListItem
              key={`${c.name}-${c.state}-${c.country}-${c.lat}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              px="12px"
              py="8px"
              minH="48px"
              borderRadius="13px"
              cursor="pointer"
              bg={i === active ? "sunk" : undefined}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(c);
              }}
            >
              <Text fontSize="14.5px" fontWeight={700} lineHeight={1.3}>
                {c.name}
              </Text>
              <Sub>{[c.state, c.country].filter(Boolean).join(", ")}</Sub>
            </ListItem>
          ))}
        </List>
      )}
    </Box>
  );
}
