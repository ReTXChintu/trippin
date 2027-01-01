import L from "leaflet";
import { useMemo } from "react";
import { Marker, Polyline } from "react-leaflet";
import { BaseMap, escapeHtml, FitPoints, type Point } from "@/modules/itinerary/components/map/map-kit";

export interface RouteTown extends Point {
  id: string;
  name: string;
}

const townPin = (n: number, name: string): L.DivIcon =>
  L.divIcon({
    className: "",
    html: `<div style="position:relative;width:34px;height:34px"><span style="position:absolute;left:17px;top:1px;z-index:-1;height:32px;display:flex;align-items:center;padding:0 14px 0 24px;border-radius:99px;background:var(--card);color:var(--ink);font:700 13px 'Plus Jakarta Sans',sans-serif;white-space:nowrap;box-shadow:var(--lift)">${escapeHtml(name)}</span><span style="display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;height:100%;border-radius:50%;background:var(--d${((n - 1) % 8) + 1});color:var(--dt);border:3px solid var(--card);font:800 14px 'Plus Jakarta Sans',sans-serif;box-shadow:var(--lift)">${n}</span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });

/** The towns picked so far, in order. The dotted line only joins them: it isn't the road. */
export function RouteMap({ towns, bottom = 40 }: { towns: RouteTown[]; bottom?: number }) {
  const line = useMemo(() => towns.map((t) => [t.lat, t.lng] as [number, number]), [towns]);
  return (
    <BaseMap label="Map of your towns" zoomButtons={false} creditOnTop>
      <FitPoints points={towns} maxZoom={8} pad={{ l: 50, r: 120, t: 50, b: bottom }} />
      {line.length > 1 && <Polyline positions={line} pathOptions={{ color: "var(--ink)", weight: 4, dashArray: "1 10", lineCap: "round" }} interactive={false} />}
      {towns.map((t, i) => (
        <Marker key={t.id} position={[t.lat, t.lng]} icon={townPin(i + 1, t.name)} title={t.name} keyboard={false} />
      ))}
    </BaseMap>
  );
}
