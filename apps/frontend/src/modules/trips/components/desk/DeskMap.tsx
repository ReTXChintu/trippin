import { Box, Flex } from "@chakra-ui/react";
import L from "leaflet";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Marker, Polyline, useMap, useMapEvents } from "react-leaflet";
import { IconBtn } from "@/components/ui/kit";
import { dayVar } from "@/modules/itinerary/components/map-pins";
import { BaseMap, FitPoints, escapeHtml, routeLines, type Point } from "@/modules/itinerary/components/map/map-kit";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { isEditable, isMeal } from "@/modules/itinerary/utils/timeline";
import { LookAround, Watch, type Seen } from "@/modules/trips/components/tabs/places/ExploreMap";
import { getEffectiveStays } from "@/modules/trips/utils/stay.utils";
import { haversineKm } from "@/utils/geo";
import { shortName } from "@/utils/words";
import { useDesk } from "./useDesk";

/** How a place shows: its photo, a small dot in its day's colour, or a ring for an idea. */
type Look = "photo" | "dot" | "ring";

interface Pin {
  /** The stop's id when it's on a day, else the place's: the same id the lists light up. */
  id: string;
  placeId: string;
  name: string;
  at: Point;
  look: Look;
  day?: number;
  badge?: string;
  src?: string;
  faded: boolean;
}

interface Bed {
  id: string;
  name: string;
  at: Point;
}

const FONT = "'Plus Jakarta Sans',sans-serif";
const BED_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/></svg>';
const SIZE: Record<Look, number> = { photo: 44, dot: 20, ring: 14 };

/** Leaflet draws a marker again whenever it's given a new icon, so the same one is kept. */
const icons = new Map<string, L.DivIcon>();
function iconOf(key: string, make: () => L.DivIconOptions): L.DivIcon {
  let icon = icons.get(key);
  if (!icon) {
    if (icons.size > 1500) icons.clear();
    icon = L.divIcon({ className: "", ...make() });
    icons.set(key, icon);
  }
  return icon;
}

const labelHtml = (name: string, side: "left" | "right", half: number, strong: boolean) =>
  `<span style="position:absolute;${side === "right" ? "left" : "right"}:${half * 2 + 5}px;top:50%;transform:translateY(-50%);white-space:nowrap;font:700 13px ${FONT};color:var(--ink);${strong ? "background:var(--card);padding:5px 11px;border-radius:99px;box-shadow:var(--lift)" : "text-shadow:0 0 3px var(--card),0 0 3px var(--card),0 0 6px var(--card),0 0 6px var(--card)"}">${escapeHtml(name)}</span>`;

function pinIcon(p: Pin, lit: boolean, side: "left" | "right" | null): L.DivIcon {
  const color = p.day ? dayVar(p.day) : "var(--p)";
  return iconOf([p.look, p.day, p.badge, p.src, p.name, p.faded, lit, side].join("|"), () => {
    const size = lit ? (p.look === "photo" ? 54 : 26) : SIZE[p.look];
    const label = side || lit ? labelHtml(p.name, side ?? "right", size / 2, lit) : "";
    const photo = p.look === "photo";
    const badge = p.badge
      ? `<span style="position:absolute;right:-8px;top:-8px;min-width:21px;height:21px;padding:0 5px;box-sizing:border-box;border-radius:99px;display:grid;place-items:center;background:${color};color:var(--dt);border:2px solid var(--card);font:800 11.5px ${FONT}">${p.badge}</span>`
      : "";
    const inside = photo && p.src ? `<img src="${escapeHtml(p.src)}" alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;display:block" onerror="this.remove()">` : "";
    const body = photo
      ? `<span style="display:block;box-sizing:border-box;width:100%;height:100%;overflow:hidden;border-radius:${lit ? 17 : 14}px;border:3px solid ${p.day ? color : "var(--card)"};background:${p.day ? color : "var(--p)"};box-shadow:0 0 0 1.5px var(--card),var(--lift)">${inside}</span>`
      : `<span style="display:block;box-sizing:border-box;width:100%;height:100%;border-radius:50%;border:${p.look === "ring" ? `3px solid ${lit ? "var(--p)" : "var(--ink)"}` : "2.5px solid var(--card)"};background:${p.look === "ring" ? "var(--card)" : color};box-shadow:0 1px 5px rgba(4,24,22,.3)"></span>`;
    // A small dot still has a target big enough to press.
    const box = Math.max(size, 28);
    return {
      html: `<div style="width:${box}px;height:${box}px;display:grid;place-items:center;opacity:${p.faded && !lit ? 0.45 : 1}"><div style="position:relative;width:${size}px;height:${size}px">${label}${body}${badge}</div></div>`,
      iconSize: [box, box],
      iconAnchor: [box / 2, box / 2],
    };
  });
}

const bedIcon = (bed: Bed, named: boolean): L.DivIcon =>
  iconOf(`bed|${bed.name}|${named}`, () => ({
    html: `<div style="display:flex;align-items:center;gap:8px;height:36px;width:max-content;box-sizing:border-box;padding:0 ${named ? 13 : 9}px 0 9px;border-radius:13px;background:var(--ink);color:var(--bg);border:2px solid var(--card);box-shadow:var(--lift);font:700 13px ${FONT};white-space:nowrap">${BED_SVG}${named ? `<span>${escapeHtml(bed.name)}</span>` : ""}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  }));

/** The whole screen behind the panels: where you sleep, every place, and each day's way in its own
 * colour. `left` and `right` are how much of it the panels cover. */
export function DeskMap({ left, right, openDay }: { left: number; right: number; openDay: number | null }) {
  const plan = usePlan();
  const { legs, places, onPlan, days, lineOf, photo, hover, canEdit } = plan;
  const { choosing, town, overDay, drag } = useDesk()!;
  const [seen, setSeen] = useState<Seen | null>(null);
  const lit = overDay ?? openDay;

  const beds = useMemo<Bed[]>(() => legs.flatMap((l) => getEffectiveStays(l).filter((s) => s.coordinates).map((s) => ({ id: s.id, name: shortName(s.name), at: s.coordinates! }))), [legs]);
  const picked = useMemo(() => new Set(legs.flatMap((l) => l.selectedPlaceIds)), [legs]);
  const numbers = useMemo(() => {
    const day = days.find((d) => d.dayNumber === openDay);
    return new Map(day ? lineOf(day).blocks.map((b) => [b.stop.id, b.number]) : []);
  }, [days, openDay, lineOf]);

  const held = drag.held?.stop.placeId;
  const pins = useMemo<Pin[]>(() => {
    const out: Pin[] = [];
    for (const p of places.values()) {
      const id = p.googlePlaceId;
      if (!id || !p.coordinates || !p.name) continue;
      const on = onPlan.get(id);
      if (on) {
        if (!isEditable(on.stop)) continue;
        const here = on.day.dayNumber === openDay;
        // Every meal as a photo would hide the sights.
        const look: Look = openDay ? (here ? "photo" : "dot") : isMeal(on.stop) ? "dot" : "photo";
        out.push({ id: on.stop.id, placeId: id, name: shortName(p.name), at: p.coordinates, look, day: on.day.dayNumber, badge: look === "photo" ? `${openDay ? (numbers.get(on.stop.id) ?? "") : on.day.dayNumber}` : undefined, src: look === "photo" ? photo(id, 160) : undefined, faded: openDay !== null && !here });
      } else if (picked.has(id)) out.push({ id, placeId: id, name: shortName(p.name), at: p.coordinates, look: "photo", src: photo(id, 160), faded: openDay !== null });
      // Ideas are for choosing. With the days open only the one you point at shows.
      else if (choosing || hover === id || held === id) out.push({ id, placeId: id, name: shortName(p.name), at: p.coordinates, look: "ring", faded: false });
    }
    return out;
  }, [places, onPlan, picked, openDay, numbers, choosing, photo, hover, held]);

  const points = useMemo<Point[]>(() => {
    // Somewhere far off by mistake would zoom the whole map out.
    const near = (p: Point) => !beds.length || beds.some((b) => haversineKm(b.at, p) < 120);
    const shown = pins.filter((p) => near(p.at));
    if (openDay) {
      const day = days.find((d) => d.dayNumber === openDay);
      const at = shown.filter((p) => p.day === openDay).map((p) => p.at);
      const bed = day && (plan.bedOf(day)?.coordinates ?? plan.legOf(day)?.hotelCoordinates);
      if (at.length || bed) return [...at, ...(bed ? [bed] : [])];
    }
    const leg = town ? legs.find((l) => l.id === town) : undefined;
    if (leg) {
      const mine = new Set([...leg.selectedPlaceIds, ...days.filter((d) => d.legId === leg.id).flatMap((d) => d.stops.map((s) => s.placeId))]);
      const at = [...shown.filter((p) => mine.has(p.placeId)).map((p) => p.at), ...getEffectiveStays(leg).flatMap((s) => (s.coordinates ? [s.coordinates] : []))];
      if (at.length) return at;
    }
    const mine = [...shown.filter((p) => p.look === "photo" || p.day).map((p) => p.at), ...beds.map((b) => b.at)];
    return mine.length > 1 ? mine : [...mine, ...shown.map((p) => p.at)];
    // The ideas that come and go under the pointer must not move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, onPlan, picked, beds, legs, days, openDay, town, choosing]);

  return (
    <Box
      position="absolute"
      inset={0}
      sx={{
        ".leaflet-bottom.leaflet-right": { right: `${right}px`, bottom: "2px", transition: "right .3s" },
        ".leaflet-marker-icon": { transition: "none" },
        // The land is the background here: photos and ways are what should stand out.
        ".leaflet-tile-pane": { opacity: 0.72 },
        ".leaflet-container": { background: "var(--chakra-colors-map-water)" },
      }}
    >
      <BaseMap label="Map of the trip" zoomButtons={false}>
        <FitPoints points={points} pad={{ l: left + 64, r: right + 96, t: 104, b: 84 }} maxZoom={14} />
        <Watch onMove={setSeen} />
        <Ways lit={lit} openDay={openDay} />
        <Pins pins={pins} beds={beds} left={left} right={right} />
        <MapButtons left={left} right={right} points={points} seen={choosing && canEdit ? seen : null} />
      </BaseMap>
    </Box>
  );
}

/** Each day's roads, or straight lines until they're known. */
function Ways({ lit, openDay }: { lit: number | null; openDay: number | null }) {
  const { days, routes, openDay: open } = usePlan();
  const ways = useMemo(
    () =>
      days.map((d) => {
        const stops = d.stops.filter((s) => s.coordinates && isEditable(s)).map((s) => [s.coordinates!.lat, s.coordinates!.lng] as [number, number]);
        const roads = routeLines(routes.get(d.dayNumber));
        return { n: d.dayNumber, roads: Boolean(roads), lines: roads ?? (stops.length > 1 ? [stops] : []) };
      }),
    [days, routes],
  );
  return ways.map(({ n, roads, lines }) => {
    const bright = lit === null || lit === n;
    return lines.map((line, i) => (
      <Fragment key={`${n}-${i}`}>
        <Polyline positions={line} pathOptions={{ color: "var(--card)", weight: openDay === n ? 9 : 7, opacity: bright ? 0.9 : 0.25, lineCap: "round", lineJoin: "round" }} interactive={false} />
        <Polyline positions={line} pathOptions={{ color: dayVar(n), weight: lit === n ? 5 : 3.5, opacity: bright ? 1 : 0.28, dashArray: roads ? undefined : "2 9", lineCap: "round", lineJoin: "round" }} eventHandlers={{ click: () => open(n) }} />
      </Fragment>
    ));
  });
}

type Box4 = [number, number, number, number];
const meets = (a: Box4, b: Box4) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Photos that would cover each other step apart, and a name shows only where it covers nothing. */
function Pins({ pins, beds, left, right }: { pins: Pin[]; beds: Bed[]; left: number; right: number }) {
  const map = useMap();
  const { hover, setHover, openPlace, openStop, find, goTo } = usePlan();
  const held = Boolean(useDesk()?.drag.held);
  const [layout, setLayout] = useState<{ at: Map<string, [number, number]>; side: Map<string, "left" | "right">; beds: Set<string> }>({ at: new Map(), side: new Map(), beds: new Set() });

  const arrange = () => {
    const size = map.getSize();
    if (size.x === 0) return;
    const spots = pins.map((p) => ({ p, r: p.look === "photo" ? 25 : SIZE[p.look] / 2 + 2, at: map.latLngToLayerPoint([p.at.lat, p.at.lng]) }));
    const photos = spots.filter((s) => s.p.look === "photo");
    const nights = beds.map((b) => map.latLngToLayerPoint([b.at.lat, b.at.lng]));
    // A photo that is in view steps aside within the free part of the map, never under a panel.
    const from = map.containerPointToLayerPoint([left + 34, 104]);
    const to = map.containerPointToLayerPoint([size.x - right - 34, size.y - 34]);
    const inView = photos.filter((s) => s.at.x > from.x - 34 && s.at.x < to.x + 34 && s.at.y > from.y - 34 && s.at.y < to.y + 34);
    const keepIn = () => {
      for (const s of inView) s.at = L.point(Math.min(to.x, Math.max(from.x, s.at.x)), Math.min(to.y, Math.max(from.y, s.at.y)));
    };
    for (let round = 0; round < 30; round++) {
      keepIn();
      let moved = false;
      // Photos make way for the beds.
      for (const [i, s] of photos.entries())
        for (const n of nights) {
          const d = Math.hypot(s.at.x - n.x, s.at.y - n.y);
          if (d >= 46) continue;
          const angle = d < 0.5 ? i * 1.3 : Math.atan2(s.at.y - n.y, s.at.x - n.x);
          s.at = L.point(n.x + Math.cos(angle) * 46.5, n.y + Math.sin(angle) * 46.5);
          moved = true;
        }
      for (let i = 0; i < photos.length; i++)
        for (let j = i + 1; j < photos.length; j++) {
          const a = photos[i].at;
          const b = photos[j].at;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d >= 50) continue;
          const angle = d < 0.5 ? (i + j) * 1.3 : Math.atan2(b.y - a.y, b.x - a.x);
          const push = (50 - d) / 2 + 0.2;
          photos[i].at = L.point(a.x - Math.cos(angle) * push, a.y - Math.sin(angle) * push);
          photos[j].at = L.point(b.x + Math.cos(angle) * push, b.y + Math.sin(angle) * push);
          moved = true;
        }
      if (!moved) break;
    }
    keepIn();
    // Names stay clear of the panels, of the pins and of each other.
    const taken: Box4[] = spots.filter((s) => s.p.look !== "ring").map((s) => [s.at.x - s.r, s.at.y - s.r, s.at.x + s.r, s.at.y + s.r]);
    const free = (box: Box4, own?: Box4) => {
      const a = map.layerPointToContainerPoint([box[0], box[1]]);
      const b = map.layerPointToContainerPoint([box[2], box[3]]);
      return a.x > left + 6 && b.x < size.x - right - 6 && a.y > 74 && b.y < size.y - 6 && !taken.some((t) => t !== own && meets(box, t));
    };
    const named = new Set<string>();
    for (const b of beds) {
      const p = map.latLngToLayerPoint([b.at.lat, b.at.lng]);
      const wide: Box4 = [p.x - 18, p.y - 18, p.x + 34 + b.name.length * 7.6, p.y + 18];
      const box: Box4 = free(wide) ? wide : [p.x - 18, p.y - 18, p.x + 18, p.y + 18];
      if (box === wide) named.add(b.id);
      taken.push(box);
    }
    const side = new Map<string, "left" | "right">();
    for (const [i, s] of spots.filter((x) => x.p.look !== "ring").entries()) {
      if (s.p.look !== "photo" || s.p.faded) continue;
      const w = s.p.name.length * 7.2 + 8;
      for (const where of ["right", "left"] as const) {
        const box: Box4 = where === "right" ? [s.at.x + s.r, s.at.y - 9, s.at.x + s.r + w, s.at.y + 9] : [s.at.x - s.r - w, s.at.y - 9, s.at.x - s.r, s.at.y + 9];
        if (!free(box, taken[i])) continue;
        side.set(s.p.id, where);
        taken.push(box);
        break;
      }
    }
    setLayout({
      side,
      beds: named,
      at: new Map(
        photos.map((s) => {
          const ll = map.layerPointToLatLng(s.at);
          return [s.p.id, [ll.lat, ll.lng]];
        }),
      ),
    });
  };
  // Pins that appear under the pointer don't push the others around.
  const key = pins.filter((p) => p.look !== "ring").map((p) => `${p.id}${p.look}${p.faded}`).join();
  useMapEvents({ zoomend: arrange, viewreset: arrange, resize: arrange });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(arrange, [key, beds, map, left, right]);

  // Pointing at something in a list that's out of sight brings it into view.
  const fromMap = useRef(false);
  useEffect(() => {
    if (!hover || fromMap.current) return;
    const pin = pins.find((p) => p.id === hover);
    if (!pin) return;
    const timer = window.setTimeout(() => {
      const at = map.latLngToContainerPoint([pin.at.lat, pin.at.lng]);
      const size = map.getSize();
      if (at.x < left + 30 || at.x > size.x - right - 30 || at.y < 90 || at.y > size.y - 30) map.panBy([at.x - (left + size.x - right) / 2, at.y - size.y / 2], { animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches });
    }, 350);
    return () => window.clearTimeout(timer);
    // Only when something else is pointed at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover]);

  return (
    <>
      {beds.map((b) => (
        <Marker key={b.id} position={[b.at.lat, b.at.lng]} icon={bedIcon(b, layout.beds.has(b.id))} title={b.name} alt={`You sleep at ${b.name}`} zIndexOffset={500} eventHandlers={{ click: () => goTo("booked", "stays") }} />
      ))}
      {pins.map((p) => {
        const on = hover === p.id;
        return (
          <Marker
            key={p.placeId}
            position={layout.at.get(p.id) ?? [p.at.lat, p.at.lng]}
            icon={pinIcon(p, on, hover && !on ? null : (layout.side.get(p.id) ?? null))}
            zIndexOffset={on ? 2000 : p.faded ? 0 : p.look === "photo" ? 700 : p.look === "dot" ? 300 : 0}
            title={p.name}
            alt={p.name}
            eventHandlers={{
              click: () => {
                const stop = find(p.id)?.stop;
                if (stop) openStop(stop);
                else openPlace(p.placeId);
              },
              mouseover: () => {
                // What you hold stays lit, whatever it passes over.
                if (held) return;
                fromMap.current = true;
                setHover(p.id);
              },
              mouseout: () => {
                if (held) return;
                fromMap.current = false;
                setHover(null);
              },
            }}
          />
        );
      })}
    </>
  );
}

/** Closer, further, everything; and while choosing, a search of the part you see. */
function MapButtons({ left, right, points, seen }: { left: number; right: number; points: Point[]; seen: Seen | null }) {
  const map = useMap();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    L.DomEvent.disableClickPropagation(box.current);
    L.DomEvent.disableScrollPropagation(box.current);
  }, []);
  const all = () =>
    points.length > 0 &&
    map.flyToBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { paddingTopLeft: [left + 64, 104], paddingBottomRight: [right + 96, 84], maxZoom: 14, duration: 0.6 });
  return (
    <Flex ref={box} position="absolute" left={`${left + 14}px`} right={`${right + 14}px`} bottom="24px" zIndex={900} gap="10px" flexWrap="wrap" pointerEvents="none" sx={{ "& > *": { pointerEvents: "auto" } }}>
      <Flex bg="sf" borderRadius="full" boxShadow="ds1" px="4px" h="44px" align="center">
        <IconBtn icon="plus" label="Closer" size={40} iconSize={18} onClick={() => map.zoomIn()} />
        <IconBtn icon="minus" label="Further out" size={40} iconSize={18} onClick={() => map.zoomOut()} />
        <IconBtn icon="route" label="Show the whole trip" size={40} iconSize={18} onClick={all} />
      </Flex>
      {seen && <LookAround seen={seen} />}
    </Flex>
  );
}
