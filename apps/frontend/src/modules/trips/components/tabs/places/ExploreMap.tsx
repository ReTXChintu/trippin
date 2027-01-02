import { Box, Flex, Select, Text } from "@chakra-ui/react";
import L from "leaflet";
import { useMemo, useState, type CSSProperties } from "react";
import { Marker, useMap, useMapEvents } from "react-leaflet";
import { TIcon } from "@/components/ui/icons";
import { Btn, IconBtn, Photo } from "@/components/ui/kit";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { BaseMap, FitPoints } from "@/modules/itinerary/components/map/map-kit";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import type { AreaSearchCategory } from "@/modules/places/api/places.api";
import { useSearchArea } from "@/modules/places/hooks/usePlaces";
import { lookOfPlace, type KnownPlace } from "@/modules/places/utils/place-look";
import type { TripLeg } from "@/modules/trips/types/trip-leg.types";
import { placeLine, whenWords } from "@/modules/trips/utils/trip-places";
import { haversineKm } from "@/utils/geo";
import { shortName } from "@/utils/words";

/** The middle of the map, and how far it reaches. */
export interface Seen {
  lat: number;
  lng: number;
  radiusMeters: number;
}

const KINDS: { value: AreaSearchCategory; label: string }[] = [
  { value: "sights", label: "Sights" },
  { value: "nature", label: "Nature" },
  { value: "food", label: "Food" },
  { value: "shopping", label: "Shopping" },
];

const BED = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/></svg>';

function dot(html: string, size: number, style: string): L.DivIcon {
  return L.divIcon({
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `<div style="width:44px;height:44px;display:grid;place-items:center"><div style="width:${size}px;height:${size}px;display:grid;place-items:center;border-radius:50%;border:2.5px solid var(--card);box-shadow:0 2px 8px rgba(4,24,22,.35);font:800 12.5px var(--chakra-fonts-body);${style}">${html}</div></div>`,
  });
}

/** Every place on one map: the ones on a day in that day's colour, picked ones filled, ideas pale.
 * "Look around here" asks for more places in the part of the map you see. */
export function ExploreMap({ places, picked, onAdd, busy }: { places: KnownPlace[]; picked: Set<string>; onAdd?: (p: KnownPlace) => void; busy: string | null }) {
  const { trip, legs, onPlan, canEdit, openPlace, photo } = usePlan();
  const [open, setOpen] = useState<string | null>(null);
  const [seen, setSeen] = useState<Seen | null>(null);
  const shown = useMemo(() => places.filter((p) => p.coordinates && p.googlePlaceId), [places]);
  const beds = legs.flatMap((l) => l.stays ?? []).filter((s) => s.coordinates);
  const card = shown.find((p) => p.googlePlaceId === open);
  const cardAt = card && onPlan.get(card.googlePlaceId!);
  // Far-off strays would zoom the whole map out.
  const near = shown.filter((p) => !beds.length || beds.some((b) => haversineKm(b.coordinates!, p.coordinates!) < 90));

  return (
    <Box position="relative" h="full" minH="inherit" borderRadius="26px" overflow="hidden" bg="map.water">
      <BaseMap label="Every place on a map">
        <FitPoints points={(near.length ? near : shown).map((p) => p.coordinates!)} pad={{ t: 80, b: 50, l: 40, r: 60 }} />
        <Watch onMove={setSeen} onBlank={() => setOpen(null)} />
        {beds.map((b) => (
          <Marker key={b.id} position={[b.coordinates!.lat, b.coordinates!.lng]} title={b.name} alt={b.name} icon={dot(BED, 30, "background:var(--ink);color:var(--card)")} zIndexOffset={400} />
        ))}
        {shown.map((p) => {
          const id = p.googlePlaceId!;
          const on = onPlan.get(id);
          const lit = id === open;
          const color = on ? `var(--d${((on.day.dayNumber - 1) % 8) + 1})` : "var(--p)";
          return (
            <Marker
              key={id}
              position={[p.coordinates!.lat, p.coordinates!.lng]}
              title={p.name}
              alt={p.name}
              zIndexOffset={lit ? 900 : on ? 300 : picked.has(id) ? 200 : 0}
              icon={dot(on ? `${on.day.dayNumber}` : "", on ? 28 : 20, `${on || picked.has(id) || lit ? `background:${color};color:var(--dt)` : `background:var(--card);border-color:${color}`};${lit ? "outline:3px solid var(--sun)" : ""}`)}
              eventHandlers={{ click: () => setOpen(id) }}
            />
          );
        })}
      </BaseMap>
      {canEdit && (
        <Flex position="absolute" top="12px" left="12px" right="66px" justify="center" pointerEvents="none">
          <LookAround seen={seen} />
        </Flex>
      )}
      {card && (
        <Flex position="absolute" left="12px" right="12px" bottom="12px" maxW="420px" align="center" gap="12px" p="8px" borderRadius="20px" bg="sf" boxShadow="ds2">
          <Photo src={photo(card.googlePlaceId, 160)} icon={lookOfPlace(card).icon} w="64px" h="64px" borderRadius="14px" />
          <Box flex={1} minW={0}>
            <Text as="button" type="button" display="block" textAlign="left" fontWeight={700} lineHeight={1.25} noOfLines={2} _hover={{ textDecoration: "underline" }} onClick={() => openPlace(card.googlePlaceId!)}>
              {shortName(card.name)}
            </Text>
            <Text fontSize="13px" color="tx2" className="num">
              {cardAt ? whenWords(cardAt) : placeLine(trip, card)}
            </Text>
          </Box>
          {!cardAt && onAdd && <IconBtn icon="plus" label={`Add ${shortName(card.name)}`} filled isLoading={busy === card.googlePlaceId} onClick={() => onAdd(card)} />}
          <IconBtn icon="next" label={`More about ${shortName(card.name)}`} onClick={() => openPlace(card.googlePlaceId!)} />
        </Flex>
      )}
      {!card && (
        <Flex position="absolute" left="12px" bottom="12px" align="center" gap="12px" px="12px" minH="34px" borderRadius="full" bg="sf" boxShadow="ds1" fontSize="12.5px" fontWeight={600}>
          <Legend style={{ background: "var(--d2)" }}>On a day</Legend>
          <Legend style={{ background: "var(--p)" }}>Picked</Legend>
          <Legend style={{ background: "var(--card)", borderColor: "var(--p)" }}>Ideas</Legend>
          {beds.length > 0 && (
            <Flex align="center" gap="5px">
              <TIcon name="bed" size={16} /> Stay
            </Flex>
          )}
        </Flex>
      )}
    </Box>
  );
}

/** Asks for more places in the part of the map you see. */
export function LookAround({ seen }: { seen: Seen | null }) {
  const { trip, legs } = usePlan();
  const say = useSay();
  const [kind, setKind] = useState<AreaSearchCategory>("sights");
  const search = useSearchArea(trip.id);
  const look = () => {
    if (!seen) return;
    const leg = nearestLeg(legs, seen);
    if (!leg) return;
    search.mutate(
      { legId: leg.id, category: kind, ...seen },
      {
        onSuccess: (r) => say(r.added ? `${r.added} new ${r.added === 1 ? "place" : "places"} on the map` : "Nothing new around here"),
        onError: (e) => say(getApiErrorMessage(e), { tone: "bad" }),
      },
    );
  };
  return (
    <Flex bg="sf" borderRadius="full" boxShadow="ds1" align="center" pl="4px" pointerEvents="auto" maxW="100%">
      <Btn size="sm" variant="ghost" icon="search" h="40px" borderRadius="full" isDisabled={!seen} isLoading={search.isPending} onClick={look}>
        Look around here
      </Btn>
      <Select aria-label="What to look for" value={kind} onChange={(e) => setKind(e.target.value as AreaSearchCategory)} variant="unstyled" h="40px" w="104px" fontSize="13.5px" fontWeight={700} color="tx2">
        {KINDS.map((k) => (
          <option key={k.value} value={k.value}>
            {k.label}
          </option>
        ))}
      </Select>
    </Flex>
  );
}

function Legend({ style, children }: { style: CSSProperties; children: string }) {
  return (
    <Flex align="center" gap="5px">
      <span style={{ width: 12, height: 12, borderRadius: 9, border: "2px solid transparent", ...style }} />
      {children}
    </Flex>
  );
}

function nearestLeg(legs: TripLeg[], at: { lat: number; lng: number }): TripLeg | undefined {
  const far = (l: TripLeg) => {
    const c = l.stays?.find((s) => s.coordinates)?.coordinates ?? l.hotelCoordinates;
    return c ? haversineKm(c, at) : Infinity;
  };
  return [...legs].sort((a, b) => far(a) - far(b))[0];
}

/** What part of the world the map shows. */
export function Watch({ onMove, onBlank }: { onMove: (v: Seen) => void; onBlank?: () => void }) {
  const map = useMap();
  useMapEvents({
    moveend: () => {
      const c = map.getCenter();
      onMove({ lat: c.lat, lng: c.lng, radiusMeters: Math.max(300, Math.round(Math.min(c.distanceTo(map.getBounds().getNorthEast()), 50_000))) });
    },
    click: () => onBlank?.(),
  });
  return null;
}
