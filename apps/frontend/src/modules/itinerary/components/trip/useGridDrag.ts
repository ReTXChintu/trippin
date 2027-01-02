import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useSay } from "@/components/ui/say";
import type { IdeaFit, ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import { isEditable, isMealSlot, isReturn, isTransfer, mealLabel, takesStops } from "@/modules/itinerary/utils/timeline";
import { hhmm, minutesOf, shortName, weekday } from "@/utils/words";
import type { GridDay } from "./TimeGrid";
import { usePlan, type Placing } from "./usePlan";

interface Held {
  id: string;
  stop: ItineraryStop;
  fromDay?: number;
  x: number;
  y: number;
  on: boolean;
}

/** An idea as a stop, so it can be drawn on a day before it's there. */
export function asStop(idea: Pick<IdeaFit, "placeId" | "name" | "minutes" | "coordinates" | "category"> & { fits?: IdeaFit["fits"] }): ItineraryStop {
  const at = minutesOf(idea.fits?.[0]?.arrivalTime) ?? 600;
  return {
    id: idea.placeId,
    placeId: idea.placeId,
    placeName: idea.name,
    sequence: 0,
    arrivalTime: hhmm(at),
    departureTime: hhmm(at + Math.max(30, idea.minutes)),
    visitDurationMinutes: idea.minutes,
    travelDurationMinutes: 15,
    coordinates: idea.coordinates,
    category: idea.category,
  };
}

/** The stops in order with one put before the nth that isn't travel. Travel that opens the day stays first. */
export function withStopAt(rest: ItineraryStop[], id: string, index: number): string[] {
  let at = 0;
  let left = index;
  while (at < rest.length && !isReturn(rest[at]) && (isTransfer(rest[at]) || left > 0)) {
    if (!isTransfer(rest[at])) left--;
    at++;
  }
  const ids = rest.map((s) => s.id);
  ids.splice(at, 0, id);
  return ids;
}

/** Dragging stops between days, ideas onto days, and stops back out. The day under the pointer is
 * drawn with it inside; the server works out the times when you let go. */
export function useGridDrag() {
  const plan = usePlan();
  const { days, lineOf, act, whenOf } = plan;
  const say = useSay();
  const held = useRef<Held | null>(null);
  const dragged = useRef(false);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [out, setOut] = useState(false);
  const now = useRef<{ placing: Placing | null; out: boolean }>({ placing: null, out: false });

  const grid = useMemo<GridDay[]>(
    () =>
      days.map((day) => {
        const touched = placing && (placing.day === day.dayNumber || (placing.fromDay === day.dayNumber && (placing.day !== null || out)));
        if (!placing || !touched) return { day, line: lineOf(day), rough: false };
        const rest = day.stops.filter((s) => s.id !== placing.id);
        const next: ItineraryDay = { ...day, stops: placing.day === day.dayNumber ? [...rest, placing.stop] : rest };
        const ids = placing.day === day.dayNumber ? withStopAt(rest, placing.id, placing.index) : rest.map((s) => s.id);
        return { day: next, line: lineOf(next, ids), rough: true };
      }),
    [days, lineOf, placing, out],
  );

  const show = useCallback((p: Placing | null, isOut: boolean) => {
    now.current = { placing: p, out: isOut };
    setPlacing(p);
    setOut(isOut);
  }, []);

  const letGo = useCallback(async () => {
    const h = held.current;
    held.current = null;
    setPointer(null);
    if (!h?.on) return;
    dragged.current = true;
    window.setTimeout(() => (dragged.current = false), 60);
    const { placing: p, out: isOut } = now.current;
    const name = shortName(isMealSlot(h.stop) ? mealLabel(h.stop) : h.stop.placeName);
    if (isOut && h.fromDay !== undefined) {
      show({ id: h.id, stop: h.stop, fromDay: h.fromDay, day: null, index: 0, saving: true }, true);
      await act({ action: "removeStop", dayNumber: h.fromDay, stopId: h.id }, { said: `${name} is back in your ideas` });
    } else if (p?.day) {
      const day = days.find((d) => d.dayNumber === p.day)!;
      const saving = { ...p, saving: true };
      if (h.fromDay === undefined) {
        show(saving, false);
        await act({ action: "movePlaceToDay", placeId: h.id, toDayNumber: p.day, targetIndex: p.index }, { tell: (a) => `${name} is on ${whenOf(a, { placeId: h.id }) ?? weekday(day.date)}` });
      } else if (h.fromDay === p.day) {
        const was = day.stops.map((s) => s.id);
        const ids = withStopAt(
          day.stops.filter((s) => s.id !== h.id),
          h.id,
          p.index,
        );
        if (ids.join() !== was.join()) {
          show(saving, false);
          await act({ action: "reorder", dayNumber: p.day, stopIds: ids }, { tell: (a) => `${name} is now ${whenOf(a, { stopId: h.id })?.replace(/^\w+, /, "at ") ?? "there"}. The rest moved to fit.` });
        }
      } else {
        show(saving, false);
        await act(
          { action: "moveStop", stopId: h.id, fromDayNumber: h.fromDay, toDayNumber: p.day, targetIndex: p.index },
          { tell: (a) => `${name} moved to ${whenOf(a, { stopId: h.id, placeId: h.stop.placeId || undefined }) ?? weekday(day.date)}` },
        );
      }
    }
    show(null, false);
  }, [act, days, show, whenOf]);

  const drag = useCallback(
    (e: PointerEvent) => {
      const h = held.current;
      if (!h) return;
      if (!h.on) {
        if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < 6) return;
        if (h.stop.locked || isTransfer(h.stop)) {
          held.current = null;
          dragged.current = true;
          window.setTimeout(() => (dragged.current = false), 60);
          say(isTransfer(h.stop) ? "Your way to the next city stays put" : `${shortName(h.stop.placeName)} is pinned. Unpin it to move it`, { icon: "lock" });
          return;
        }
        h.on = true;
      }
      setPointer({ x: e.clientX, y: e.clientY });
      if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      else if (e.clientY < 110) window.scrollBy(0, -14);

      const shelf = document.querySelector("[data-ideas]")?.getBoundingClientRect();
      const isOut = h.fromDay !== undefined && Boolean(shelf && e.clientX > shelf.left && e.clientX < shelf.right && e.clientY > shelf.top && e.clientY < shelf.bottom);
      let day: number | null = null;
      let index = 0;
      for (const col of document.querySelectorAll<HTMLElement>("[data-day]")) {
        const r = col.getBoundingClientRect();
        if (e.clientX < r.left - 4 || e.clientX > r.right + 4 || e.clientY < r.top - 90 || e.clientY > r.bottom + 20) continue;
        const n = Number(col.dataset.day);
        const target = days.find((d) => d.dayNumber === n);
        if (!target || !takesStops(target)) continue;
        day = n;
        // Counted against the day as it is, so the row doesn't jump about under the pointer.
        const blocks = lineOf(target).blocks.filter((b) => !b.travels && b.stop.id !== h.id);
        const scale = Number(col.dataset.minutes) / r.height;
        const minute = Number(col.dataset.from) + (e.clientY - r.top) * scale;
        index = blocks.filter((b) => (b.arrive + b.leave) / 2 < minute).length;
      }
      const was = now.current;
      if (was.out !== isOut || was.placing?.day !== day || was.placing?.index !== index || !was.placing) show({ id: h.id, stop: h.stop, fromDay: h.fromDay, day, index }, isOut);
    },
    [days, lineOf, say, show],
  );

  useEffect(() => {
    const cancel = () => {
      if (!held.current) return;
      held.current = null;
      setPointer(null);
      show(null, false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && cancel();
    const up = () => void letGo();
    window.addEventListener("pointermove", drag);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", drag);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
    };
  }, [drag, letGo, show]);

  const start = (h: Omit<Held, "x" | "y" | "on">, e: ReactPointerEvent) => {
    if (e.button !== 0 || !plan.canEdit || plan.busy || held.current) return;
    held.current = { ...h, x: e.clientX, y: e.clientY, on: false };
  };

  return {
    grid,
    placing,
    pointer,
    out,
    grabStop: (stop: ItineraryStop, day: ItineraryDay, e: ReactPointerEvent) => !isReturn(stop) && (isEditable(stop) || isTransfer(stop)) && start({ id: stop.id, stop, fromDay: day.dayNumber }, e),
    grabIdea: (idea: IdeaFit, e: ReactPointerEvent) => !(e.target as HTMLElement).closest("[data-no-drag]") && start({ id: idea.placeId, stop: asStop(idea) }, e),
    justDragged: () => dragged.current,
  };
}
