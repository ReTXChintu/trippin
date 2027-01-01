import {
  Box,
  FormControl,
  FormLabel,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  List,
  ListItem,
  Spinner,
  Text,
  visuallyHiddenStyle,
} from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { TIcon } from "@/components/ui/icons";
import { SEARCH_DEBOUNCE_MS, SEARCH_MIN_QUERY_LENGTH } from "@/constants/google-places";
import { searchPlaces, getPlaceDetails } from "@/modules/places/api/places.api";
import type { PlaceSearchResult } from "@/modules/places/types/place.types";

export interface PlaceSelection {
  googlePlaceId: string;
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
}

interface PlaceSearchInputProps {
  label: string;
  placeholder?: string;
  mode: "hotel" | "place";
  city?: string;
  country?: string;
  /** Day-trip towns to search as well as the city. */
  areas?: string[];
  value?: string;
  onSelect: (selection: PlaceSelection) => void;
  onClear?: () => void;
  /** What was typed, when a name of your own is good enough. */
  onText?: (text: string) => void;
  /** Keep the label for screen readers only (the design shows a bare search field). */
  hideLabel?: boolean;
  autoFocus?: boolean;
}

function generateSessionToken(): string {
  return crypto.randomUUID();
}

export function PlaceSearchInput({
  label,
  placeholder,
  mode,
  city,
  country,
  areas,
  value,
  onSelect,
  onClear,
  onText,
  hideLabel,
  autoFocus,
}: PlaceSearchInputProps) {
  const [query, setQuery] = useState(value ?? "");
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [sessionToken] = useState(generateSessionToken);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value !== undefined) setQuery(value);
  }, [value]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const runSearch = useCallback(
    async (searchQuery: string) => {
      if (searchQuery.trim().length < SEARCH_MIN_QUERY_LENGTH) {
        setResults([]);
        return;
      }

      setIsLoading(true);
      try {
        const data = await searchPlaces({
          query: searchQuery,
          city,
          country,
          sessionToken,
          type: mode === "hotel" ? "hotels" : "places",
          areas: mode === "place" && areas?.length ? areas.join(",") : undefined,
        });
        setResults(data.results);
        setIsOpen(true);
      } catch {
        setResults([]);
      } finally {
        setIsLoading(false);
      }
    },
    [city, country, mode, sessionToken, areas],
  );

  const handleChange = (text: string) => {
    setQuery(text);
    onText?.(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (text.trim().length < SEARCH_MIN_QUERY_LENGTH) {
      setResults([]);
      setIsOpen(false);
      onClear?.();
      return;
    }

    debounceRef.current = setTimeout(() => runSearch(text), SEARCH_DEBOUNCE_MS);
  };

  const handleSelect = async (result: PlaceSearchResult) => {
    setQuery(result.name);
    setIsOpen(false);
    setResults([]);

    if (result.coordinates) {
      onSelect({
        googlePlaceId: result.googlePlaceId,
        name: result.name,
        address: result.address,
        lat: result.coordinates.lat,
        lng: result.coordinates.lng,
      });
      return;
    }

    try {
      const details = await getPlaceDetails({
        placeId: result.googlePlaceId,
        city,
        country,
      });
      const p = details.place;
      onSelect({
        googlePlaceId: result.googlePlaceId,
        name: p.name,
        address: p.formattedAddress ?? result.address,
        lat: p.coordinates?.lat,
        lng: p.coordinates?.lng,
      });
    } catch {
      onSelect({
        googlePlaceId: result.googlePlaceId,
        name: result.name,
        address: result.address,
      });
    }
  };

  return (
    <Box ref={containerRef} position="relative">
      <FormControl>
        <FormLabel sx={hideLabel ? visuallyHiddenStyle : undefined}>{label}</FormLabel>
        <InputGroup>
          <InputLeftElement pointerEvents="none" color="tx2">
            <TIcon name="search" size={18} />
          </InputLeftElement>
          <Input
            autoFocus={autoFocus}
            value={query}
            onChange={(e) => handleChange(e.target.value)}
            placeholder={placeholder}
            onFocus={() => results.length > 0 && setIsOpen(true)}
          />
          {isLoading && (
            <InputRightElement>
              <Spinner size="sm" />
            </InputRightElement>
          )}
        </InputGroup>

        {isOpen && results.length > 0 && (
          <Box
            position="absolute"
            zIndex={9}
            w="full"
            mt={1}
            bg="sf"
            borderWidth="1px"
            borderColor="ln"
            borderRadius="16px"
            boxShadow="ds2"
            py={1}
            maxH="240px"
            overflowY="auto"
          >
            <List spacing={0}>
              {results.map((r) => (
                <ListItem
                  key={r.googlePlaceId}
                  px="14px"
                  py="9px"
                  cursor="pointer"
                  _hover={{ bg: "sunk" }}
                  _focusVisible={{ bg: "sunk", outline: "none" }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void handleSelect(r);
                    }
                  }}
                  onClick={() => handleSelect(r)}
                >
                  <Text fontWeight={700} fontSize="14px">
                    {r.name}
                  </Text>
                  {r.address && (
                    <Text fontSize="12.5px" color="tx2" noOfLines={1}>
                      {r.address}
                    </Text>
                  )}
                </ListItem>
              ))}
            </List>
          </Box>
        )}
      </FormControl>
    </Box>
  );
}
