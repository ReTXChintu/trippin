import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { Marker, Polyline, useMap, useMapEvents } from "react-leaflet";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { dayVar, stayPin } from "@/modules/itinerary/components/map-pins";
import type { ItineraryDay } from "@/modules/itinerary/types";
import type { DayTimeline } from "@/modules/itinerary/utils/timeline";
import { stopTitle } from "@/modules/itinerary/utils/timeline";
import { shortName } from "@/utils/words";
import { BaseMap, FitPoints, escapeHtml, routeLines, type Point } from "./map-kit";

interface Pin {
  id: string;
  n: number;
  name: string;
  at: Point;
  done: boolean;
  sunset: boolean;
}

const pinIcon = (pin: Pin, day: number, lit: boolean, named: boolean): L.DivIcon => {
  const size = lit ? 40 : 34;
  const label = named || lit ? `<span style="position:absolute;left:${size / 2}px;top:50%;transform:translateY(-50%);z-index:-1;height:32px;display:flex;align-items:center;padding:0 14px 0 ${size / 2 + 7}px;border-radius:99px;background:var(--card);color:var(--ink);font:700 13px 'Plus Jakarta Sans',sans-serif;white-space:nowrap;box-shadow:var(--lift)">${escapeHtml(pin.name)}</span>` : "";
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;z-index:0;width:${size}px;height:${size}px;opacity:${pin.done ? 0.55 : 1}">${label}<span style="display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;height:100%;border-radius:50%;background:${dayVar(day)};color:var(--dt);border:3px solid ${pin.sunset ? "var(--un)" : "var(--card)"};font:800 14px 'Plus Jakarta Sans',sans-serif;box-shadow:var(--lift)">${pin.n}</span></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

/** One day on the map: its roads, a numbered pin for each stop, and names where there's room. Point
 * at a stop in the list and its pin steps forward, and the other way round. */
export function DayMap({ day, line, bottom = 40, onStop, zoomButtons }: { day: ItineraryDay; line: DayTimeline; bottom?: number; onStop: (stopId: string) => void; zoomButtons?: boolean }) {
  const { routes, bedOf, legOf } = usePlan();
  const bed = bedOf(day)?.coordinates ?? legOf(day)?.hotelCoordinates;
  const backTo = line.back?.stop.coordinates;
  const pins = useMemo<Pin[]>(
    () =>
      line.blocks
        .filter((b) => b.number !== undefined && b.stop.coordinates)
        .map((b) => ({ id: b.stop.id, n: b.number!, name: shortName(stopTitle(b.stop)), at: b.stop.coordinates!, done: b.stop.status !== undefined && b.stop.status !== null, sunset: Boolean(b.stop.forSunset) })),
    [line],
  );
  const roads = useMemo(() => routeLines(routes.get(day.dayNumber)), [routes, day.dayNumber]);
  const straight = [bed, ...pins.map((p) => p.at), backTo].filter((p): p is Point => Boolean(p)).map((p) => [p.lat, p.lng] as [number, number]);
  const lines = roads ?? (straight.length > 1 ? [straight] : []);
  // A day with nothing on the map shows its city.
  const points = pins.length ? [...pins.map((p) => p.at), ...(bed ? [bed] : [])] : bed ? [bed] : [];

  return (
    <BaseMap label="Map of the day" zoomButtons={zoomButtons}>
      <FitPoints points={points} pad={{ l: 60, r: 130, t: 60, b: bottom }} />
      {lines.map((l, i) => (
        <Polyline key={`e${i}`} positions={l} pathOptions={{ color: "var(--card)", weight: 10, opacity: 0.9, lineCap: "round", lineJoin: "round" }} interactive={false} />
      ))}
      {lines.map((l, i) => (
        <Polyline key={`l${i}`} positions={l} pathOptions={{ color: dayVar(day.dayNumber), weight: 5.5, lineCap: "round", lineJoin: "round", dashArray: roads ? undefined : "2 11" }} interactive={false} />
      ))}
      {bed && <Marker position={[bed.lat, bed.lng]} icon={stayPin} title="Where you sleep" keyboard={false} />}
      {backTo && (!bed || bed.lat !== backTo.lat || bed.lng !== backTo.lng) && <Marker position={[backTo.lat, backTo.lng]} icon={stayPin} title="Where you sleep tonight" keyboard={false} />}
      <Pins pins={pins} day={day.dayNumber} onStop={onStop} />
    </BaseMap>
  );
}

/** Pins that would cover each other step apart; names show only where they cover nothing. */
function Pins({ pins, day, onStop }: { pins: Pin[]; day: number; onStop: (id: string) => void }) {
  const map = useMap();
  const { hover, setHover } = usePlan();
  const [layout, setLayout] = useState<{ at: Map<string, [number, number]>; named: Set<string> }>({ at: new Map(), named: new Set() });

  const arrange = () => {
    if (map.getSize().x === 0) return;
    const spots = pins.map((p) => ({ id: p.id, name: p.name, p: map.latLngToLayerPoint([p.at.lat, p.at.lng]) }));
    for (let round = 0; round < 24; round++) {
      let moved = false;
      for (let i = 0; i < spots.length; i++)
        for (let j = i + 1; j < spots.length; j++) {
          const a = spots[i].p;
          const b = spots[j].p;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d >= 36) continue;
          const angle = d < 0.5 ? (i + j) * 1.3 : Math.atan2(b.y - a.y, b.x - a.x);
          const push = (36 - d) / 2 + 0.2;
          spots[i].p = L.point(a.x - Math.cos(angle) * push, a.y - Math.sin(angle) * push);
          spots[j].p = L.point(b.x + Math.cos(angle) * push, b.y + Math.sin(angle) * push);
          moved = true;
        }
      if (!moved) break;
    }
    const named = new Set<string>();
    const taken: [number, number, number, number][] = [];
    for (const s of spots) {
      const box: [number, number, number, number] = [s.p.x, s.p.y - 18, s.p.x + 46 + s.name.length * 7.3, s.p.y + 18];
      const hits =
        map.layerPointToContainerPoint(s.p).x + box[2] - box[0] > map.getSize().x - 6 ||
        taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]) ||
        spots.some((o) => o !== s && o.p.x > box[0] - 14 && o.p.x < box[2] + 14 && Math.abs(o.p.y - s.p.y) < 34);
      if (hits) continue;
      named.add(s.id);
      taken.push(box);
    }
    setLayout({
      named,
      at: new Map(
        spots.map((s) => {
          const ll = map.layerPointToLatLng(s.p);
          return [s.id, [ll.lat, ll.lng]];
        }),
      ),
    });
  };
  useMapEvents({ zoomend: arrange, viewreset: arrange, resize: arrange });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(arrange, [pins, map]);

  // A pointed-at stop that's out of sight comes into view.
  useEffect(() => {
    const pin = hover ? pins.find((p) => p.id === hover) : undefined;
    if (pin && !map.getBounds().contains([pin.at.lat, pin.at.lng])) map.panTo([pin.at.lat, pin.at.lng]);
  }, [hover, pins, map]);

  return pins.map((p) => {
    const lit = hover === p.id;
    return (
      <Marker
        key={p.id}
        position={layout.at.get(p.id) ?? [p.at.lat, p.at.lng]}
        icon={pinIcon(p, day, lit, !hover && layout.named.has(p.id))}
        zIndexOffset={lit ? 1200 : 0}
        title={`${p.n}, ${p.name}`}
        eventHandlers={{ click: () => onStop(p.id), mouseover: () => setHover(p.id), mouseout: () => setHover(null) }}
      />
    );
  });
}
