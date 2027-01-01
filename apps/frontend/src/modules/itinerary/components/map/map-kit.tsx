import { decode } from "@googlemaps/polyline-codec";
import L from "leaflet";
import { useEffect, type ReactNode } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { DayRoute } from "@/modules/itinerary/api/itinerary.api";

export interface Point {
  lat: number;
  lng: number;
}
export type Line = [number, number][];

/** A map in the look's own colours, sized by its box. */
export function BaseMap({ children, zoomButtons = true, creditOnTop, label }: { children: ReactNode; zoomButtons?: boolean; /** When something lies over the foot of the map. */ creditOnTop?: boolean; label: string }) {
  return (
    <div role="region" aria-label={label} style={{ position: "absolute", inset: 0, isolation: "isolate" }}>
      <MapContainer center={[20.6, 78.96]} zoom={5} style={{ height: "100%", width: "100%" }} zoomControl={false} scrollWheelZoom zoomSnap={0.25}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <PlainCredit top={creditOnTop} />
        <AutoResize />
        {zoomButtons && <ZoomTopRight />}
        {children}
      </MapContainer>
    </div>
  );
}

/** Only OpenStreetMap's credit in the corner, which its licence asks for. */
function PlainCredit({ top }: { top?: boolean }) {
  const map = useMap();
  useEffect(() => {
    map.attributionControl?.setPrefix(false).setPosition(top ? "topright" : "bottomright");
  }, [map, top]);
  return null;
}

/** Keeps Leaflet's size in step with its box (tab switches, panel resizes). */
export function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/** Leaflet's zoom buttons, top right. */
export function ZoomTopRight() {
  const map = useMap();
  useEffect(() => {
    const control = L.control.zoom({ position: "topright" });
    control.addTo(map);
    return () => {
      control.remove();
    };
  }, [map]);
  return null;
}

/** Shows all the points whenever they change, with room at the sides for what lies over the map. */
export function FitPoints({ points, pad, maxZoom = 15 }: { points: Point[]; pad?: { l?: number; r?: number; t?: number; b?: number }; maxZoom?: number }) {
  const map = useMap();
  const { l = 40, r = 40, t = 40, b = 40 } = pad ?? {};
  const key = points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join("|") + `|${l},${r},${t},${b}`;
  useEffect(() => {
    if (points.length === 0) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let first = true;
    // The map is often put into a box that has only just appeared: measure it first.
    const fit = () => {
      map.invalidateSize();
      const size = map.getSize();
      if (size.x === 0 || size.y === 0) return;
      const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
      const room = { paddingTopLeft: L.point(l, t), paddingBottomRight: L.point(r, b), maxZoom };
      if (first || calm) map.fitBounds(bounds, { ...room, animate: false });
      else map.flyToBounds(bounds, { ...room, duration: 0.8 });
      first = false;
    };
    const timer = window.setTimeout(fit, 30);
    return () => window.clearTimeout(timer);
    // Again only when the points themselves change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

/** The roads of a day, or null when there are none to draw. */
export function routeLines(route: DayRoute | undefined): Line[] | null {
  const encoded = route?.overviewPolyline ? [route.overviewPolyline] : (route?.segmentPolylines ?? []);
  try {
    const lines = encoded.map((p) => decode(p, 5) as Line).filter((l) => l.length >= 2);
    return lines.length ? lines : null;
  } catch {
    return null;
  }
}

/** Names come from people and from Google; pins are drawn as HTML. */
export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
