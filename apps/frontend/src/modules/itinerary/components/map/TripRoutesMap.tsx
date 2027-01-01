import { Box, Flex } from "@chakra-ui/react";
import L from "leaflet";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Marker, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { DayDisc } from "@/components/ui/kit";
import { stayPin, dayVar } from "@/modules/itinerary/components/map-pins";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { dayWhere, isEditable } from "@/modules/itinerary/utils/timeline";
import { getEffectiveStays } from "@/modules/trips/utils/stay.utils";
import { BaseMap, FitPoints, routeLines, type Line, type Point } from "./map-kit";

interface DayOnMap {
  day: number;
  where: string;
  lines: Line[];
  /** Real roads, or straight lines between the stops. */
  roads: boolean;
  anchor: Point;
  points: Point[];
}

/** The whole trip on a map: each day's way in its own colour, and its name joined to it by a dotted
 * line. */
export function TripRoutesMap({ onDay, hoverDay }: { onDay: (dayNumber: number) => void; hoverDay?: number | null }) {
  const { days, routes, naming, legs } = usePlan();
  const [over, setOver] = useState<number | null>(null);
  const lit = over ?? hoverDay ?? null;

  const drawn = useMemo<DayOnMap[]>(
    () =>
      days.flatMap((d) => {
        const points = d.stops.filter((s) => s.coordinates && isEditable(s)).map((s) => s.coordinates!);
        if (points.length === 0) return [];
        const mid = { lat: points.reduce((n, p) => n + p.lat, 0) / points.length, lng: points.reduce((n, p) => n + p.lng, 0) / points.length };
        const anchor = [...points].sort((a, b) => Math.hypot(a.lat - mid.lat, a.lng - mid.lng) - Math.hypot(b.lat - mid.lat, b.lng - mid.lng))[0];
        const roads = routeLines(routes.get(d.dayNumber));
        return [{ day: d.dayNumber, where: dayWhere(d, naming(d)), lines: roads ?? [points.map((p) => [p.lat, p.lng] as [number, number])], roads: Boolean(roads), anchor, points }];
      }),
    [days, routes, naming],
  );
  const beds = legs.flatMap((l) => getEffectiveStays(l).filter((s) => s.coordinates));
  const all = useMemo(() => drawn.flatMap((d) => d.points), [drawn]);

  return (
    <BaseMap label="Map of the whole trip" zoomButtons={false}>
      <FitPoints points={all} pad={{ l: 176, r: 30, t: 34, b: 34 }} />
      {drawn.map((d) =>
        d.lines.map((line, i) => (
          <Fragment key={`${d.day}-${i}`}>
            <Polyline positions={line} pathOptions={{ color: "var(--card)", weight: 6.5, opacity: lit === null || lit === d.day ? 0.9 : 0.2 }} interactive={false} />
            <Polyline
              positions={line}
              pathOptions={{ color: dayVar(d.day), weight: lit === d.day ? 5 : 3.5, opacity: lit === null || lit === d.day ? 1 : 0.3, dashArray: d.roads ? undefined : "2 7" }}
              eventHandlers={{ click: () => onDay(d.day), mouseover: () => setOver(d.day), mouseout: () => setOver(null) }}
            />
          </Fragment>
        )),
      )}
      {beds.map((s) => (
        <Marker key={s.id} position={[s.coordinates!.lat, s.coordinates!.lng]} icon={stayPin}>
          <Tooltip>{s.name}</Tooltip>
        </Marker>
      ))}
      <DayLabels days={drawn} lit={lit} onOver={setOver} onDay={onDay} />
    </BaseMap>
  );
}

const LABEL_W = 148;
const LABEL_H = 36;

function DayLabels({ days, lit, onOver, onDay }: { days: DayOnMap[]; lit: number | null; onOver: (day: number | null) => void; onDay: (day: number) => void }) {
  const map = useMap();
  const [, redraw] = useState(0);
  const again = () => redraw((n) => n + 1);
  useMapEvents({ move: again, zoom: again, resize: again, viewreset: again });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) L.DomEvent.disableClickPropagation(box.current);
  }, []);

  const size = map.getSize();
  const step = Math.min(LABEL_H + 6, (size.y - 24) / Math.max(1, days.length));
  // Too many days for the height: numbers on the map itself, no names.
  const named = step >= LABEL_H - 6;
  const at = days.map((d) => ({ d, p: map.latLngToContainerPoint([d.anchor.lat, d.anchor.lng]) })).sort((a, b) => a.p.y - b.p.y);
  let next = 12;
  const placed = at.map(({ d, p }) => {
    const y = Math.max(next, p.y - LABEL_H / 2);
    next = y + step;
    return { d, p, y };
  });
  // Pushed off the foot of the map: move up just enough.
  let floor = size.y - 26 - LABEL_H;
  for (let i = placed.length - 1; i >= 0; i--) {
    placed[i].y = Math.max(12, Math.min(placed[i].y, floor));
    floor = placed[i].y - step;
  }

  return (
    <Box ref={box} position="absolute" inset={0} zIndex={700} pointerEvents="none">
      {named && (
        <Box as="svg" position="absolute" inset={0} w="full" h="full" aria-hidden>
          {placed.map(({ d, p, y }) => (
            <line key={d.day} x1={14 + LABEL_W} y1={y + LABEL_H / 2} x2={p.x} y2={p.y} stroke={dayVar(d.day)} strokeWidth={2} strokeDasharray="1 5" strokeLinecap="round" opacity={lit === null || lit === d.day ? 1 : 0.25} />
          ))}
        </Box>
      )}
      {placed.map(({ d, p, y }) => (
        <Flex
          key={d.day}
          as="button"
          type="button"
          onClick={() => onDay(d.day)}
          onMouseEnter={() => onOver(d.day)}
          onMouseLeave={() => onOver(null)}
          aria-label={`Day ${d.day}, ${d.where}`}
          position="absolute"
          left={named ? "14px" : `${p.x - 14}px`}
          top={`${named ? y : p.y - 14}px`}
          w={named ? `${LABEL_W}px` : "28px"}
          h={named ? `${LABEL_H}px` : "28px"}
          pl={named ? "5px" : 0}
          align="center"
          gap="7px"
          borderRadius="full"
          bg="sf"
          boxShadow={lit === d.day ? `0 0 0 2px ${dayVar(d.day)}` : "ds1"}
          pointerEvents="auto"
          opacity={lit === null || lit === d.day ? 1 : 0.65}
          _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "2px" }}
        >
          <DayDisc day={d.day} size={named ? 26 : 28} />
          {named && (
            <Box as="span" fontSize="13px" fontWeight={700} noOfLines={1} pr="8px" textAlign="left">
              {d.where}
            </Box>
          )}
        </Flex>
      ))}
    </Box>
  );
}
