import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useSay } from "@/components/ui/say";
import { asStop, withStopAt } from "@/modules/itinerary/components/trip/useGridDrag";
import { usePlan } from "@/modules/itinerary/components/trip/usePlan";
import { getFits } from "@/modules/itinerary/api/itinerary.api";
import type { DayFit, ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import { isEditable, isMealSlot, isTransfer, mealLabel, takesStops } from "@/modules/itinerary/utils/timeline";
import type { KnownPlace } from "@/modules/places/utils/place-look";
import { shortName } from "@/utils/words";
import { dayMark } from "./desk-days";

/** What's in your hand: a place from the right, or a stop that's already on a day. */
export interface Held {
  kind: "place" | "stop";
  stop: ItineraryStop;
  /** The day it's on now, if it's on one. */
  fromDay?: number;
  /** The town it's in. */
  legId?: string;
}

/** From the press on, before it has really moved. */
interface Pressed extends Held {
  x: number;
  y: number;
  on: boolean;
  touch: boolean;
  timer?: number;
}

export interface Drop {
  day: number | null;
  /** Where among the day's stops, or null for wherever it fits best. */
  index: number | null;
  /** Over the places: take it off its day. */
  out: boolean;
}

export interface DeskDrag {
  held: Held | null;
  drop: Drop;
  pointer: { x: number; y: number } | null;
  /** Let go, and on its way to the server. */
  saving: boolean;
  /** How it would go on each day; null until the server has said. */
  fits: DayFit[] | null;
  justDragged: () => boolean;
}

const NOWHERE: Drop = { day: null, index: null, out: false };
/** Close to the edge of a list, it scrolls. */
const EDGE = 56;

/** Dragging anything onto any day. A place from the right goes on the day you drop it on, and if it
 * was on another day it leaves that one. Dropping a stop back on the places takes it off. */
export function useDeskDrag(days: ItineraryDay[]) {
  const { trip, canEdit, busy, act, whenOf, onPlan, setHover } = usePlan();
  const say = useSay();
  const queryClient = useQueryClient();
  const held = useRef<Pressed | null>(null);
  const over = useRef<Drop>(NOWHERE);
  const dragged = useRef(false);
  const [shown, setShown] = useState<Held | null>(null);
  const [drop, setDrop] = useState<Drop>(NOWHERE);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [fits, setFits] = useState<DayFit[] | null>(null);

  const clear = useCallback(() => {
    window.clearTimeout(held.current?.timer);
    held.current = null;
    over.current = NOWHERE;
    setShown(null);
    setDrop(NOWHERE);
    setPointer(null);
    setSaving(false);
    setHover(null);
  }, [setHover]);

  const ignoreClick = () => {
    dragged.current = true;
    window.setTimeout(() => (dragged.current = false), 80);
  };

  /** Really being dragged now, not only pressed. */
  const lift = useCallback(
    (h: Pressed) => {
      const s = h.stop;
      if (s.locked || isTransfer(s)) {
        held.current = null;
        ignoreClick();
        say(isTransfer(s) ? "Your way to the next city stays put" : `${shortName(s.placeName)} is pinned. Unpin it to move it`, { icon: "lock" });
        return;
      }
      h.on = true;
      setShown({ kind: h.kind, stop: s, fromDay: h.fromDay, legId: h.legId });
      setFits(null);
      const at = s.placeId ? onPlan.get(s.placeId) : undefined;
      const stopId = h.kind === "stop" ? s.id : at?.stop.id;
      setHover(stopId ?? s.placeId);
      const params = stopId ? { stopId } : { placeId: s.placeId };
      if (!stopId && !s.placeId) return setFits([]);
      queryClient
        .fetchQuery({ queryKey: ["itinerary-fits", trip.id, params], queryFn: () => getFits(trip.id, params), staleTime: 1000 * 60 * 5 })
        .then((r) => held.current === h && setFits(r.ideas[0]?.fits ?? []))
        // It can still be dropped; the day just can't say how it would go.
        .catch(() => held.current === h && setFits([]));
    },
    [onPlan, queryClient, say, setHover, trip.id],
  );

  const move = useCallback(
    (e: PointerEvent) => {
      const h = held.current;
      if (!h) return;
      if (!h.on) {
        if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < 6) return;
        // A finger that moves before it has rested is scrolling.
        if (h.touch) return clear();
        lift(h);
        if (!held.current) return;
      }
      setPointer({ x: e.clientX, y: e.clientY });
      over.current = whereIs(e.clientX, e.clientY, h, days);
      setDrop((was) => (was.day === over.current.day && was.index === over.current.index && was.out === over.current.out ? was : over.current));
    },
    [clear, days, lift],
  );

  const letGo = useCallback(async () => {
    const h = held.current;
    if (!h) return;
    if (!h.on) return clear();
    window.clearTimeout(h.timer);
    held.current = null;
    ignoreClick();
    setPointer(null);
    const { day: n, index, out } = over.current;
    const s = h.stop;
    const name = shortName(isMealSlot(s) ? mealLabel(s) : s.placeName);
    const day = days.find((d) => d.dayNumber === n);
    const when = (answer: Parameters<typeof whenOf>[0]) => whenOf(answer, { stopId: h.kind === "stop" ? s.id : undefined, placeId: s.placeId || undefined });
    setSaving(true);
    if (out && h.fromDay !== undefined) {
      await act({ action: "removeStop", dayNumber: h.fromDay, stopId: s.id }, { said: `${name} is off ${dayMark(days.find((d) => d.dayNumber === h.fromDay)!)}` });
    } else if (day && !takesStops(day)) {
      say("That’s a travel day. Pick another day", { icon: "cab" });
    } else if (day && day.dayNumber === h.fromDay && index === null) {
      if (h.kind === "place") say(`${name} is already on ${dayMark(day)}`);
    } else if (day && h.kind === "place") {
      await act(
        { action: "movePlaceToDay", placeId: s.placeId, toDayNumber: day.dayNumber, ...(index === null ? {} : { targetIndex: index }) },
        { tell: (a) => `${name} ${h.fromDay === undefined ? "is on" : "moved to"} ${when(a) ?? dayMark(day)}` },
      );
    } else if (day && day.dayNumber === h.fromDay) {
      const ids = withStopAt(
        day.stops.filter((x) => x.id !== s.id),
        s.id,
        index!,
      );
      if (ids.join() !== day.stops.map((x) => x.id).join())
        await act({ action: "reorder", dayNumber: day.dayNumber, stopIds: ids }, { tell: (a) => `${name} is now ${when(a)?.replace(/^\w+, /, "at ") ?? "there"}. The rest moved to fit.` });
    } else if (day) {
      await act({ action: "moveStop", stopId: s.id, fromDayNumber: h.fromDay, toDayNumber: day.dayNumber, ...(index === null ? {} : { targetIndex: index }) }, { tell: (a) => `${name} moved to ${when(a) ?? dayMark(day)}` });
    }
    clear();
  }, [act, clear, days, say, whenOf]);

  useEffect(() => {
    const up = () => void letGo();
    const key = (e: KeyboardEvent) => e.key === "Escape" && held.current && clear();
    const cancel = () => held.current && clear();
    // A held place follows the finger; the list under it must not.
    const still = (e: TouchEvent) => held.current?.on && e.preventDefault();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    window.addEventListener("touchmove", still, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      window.removeEventListener("touchmove", still);
    };
  }, [move, letGo, clear]);

  // Near the top or foot of a list it scrolls, for as long as you stay there.
  const dragging = pointer !== null;
  const at = useRef(pointer);
  useEffect(() => {
    at.current = pointer;
  }, [pointer]);
  useEffect(() => {
    if (!dragging) return;
    const timer = window.setInterval(() => {
      const p = at.current;
      const list = p && document.elementFromPoint(p.x, p.y)?.closest<HTMLElement>("[data-desk-scroll]");
      if (!p || !list) return;
      const r = list.getBoundingClientRect();
      if (p.y < r.top + EDGE) list.scrollTop -= 10;
      else if (p.y > r.bottom - EDGE) list.scrollTop += 10;
    }, 16);
    return () => window.clearInterval(timer);
  }, [dragging]);

  const start = (h: Held, e: ReactPointerEvent) => {
    if (e.button !== 0 || !canEdit || busy || saving || held.current) return;
    if ((e.target as HTMLElement).closest("[data-no-drag]")) return;
    const next: Pressed = { ...h, x: e.clientX, y: e.clientY, on: false, touch: e.pointerType === "touch" };
    held.current = next;
    if (next.touch)
      next.timer = window.setTimeout(() => {
        if (held.current !== next) return;
        lift(next);
        if (next.on) setPointer({ x: next.x, y: next.y });
      }, 280);
  };

  const drag: DeskDrag = { held: shown, drop, pointer, saving, fits, justDragged: () => dragged.current };
  return {
    drag,
    grabPlace: (p: KnownPlace, legId: string | undefined, e: ReactPointerEvent) => {
      const id = p.googlePlaceId!;
      const on = onPlan.get(id);
      const stop = on?.stop ?? asStop({ placeId: id, name: p.name, minutes: p.minutes ?? p.averageVisitDurationMinutes ?? 60, coordinates: p.coordinates, category: p.category });
      start({ kind: "place", stop, fromDay: on?.day.dayNumber, legId }, e);
    },
    grabStop: (stop: ItineraryStop, day: ItineraryDay, e: ReactPointerEvent) => {
      if (isEditable(stop) || isTransfer(stop)) start({ kind: "stop", stop, fromDay: day.dayNumber, legId: day.legId }, e);
    },
  };
}

/** What the pointer is over. In an open day it counts the stops above it; anywhere else on a day
 * means "wherever it fits". */
function whereIs(x: number, y: number, held: Held, days: ItineraryDay[]): Drop {
  const el = document.elementFromPoint(x, y);
  if (held.kind === "stop" && el?.closest("[data-desk-places]")) return { ...NOWHERE, out: true };
  const at = el?.closest<HTMLElement>("[data-desk-day]");
  const day = days.find((d) => d.dayNumber === Number(at?.dataset.deskDay));
  if (!at || !day) return NOWHERE;
  if (at.dataset.deskOpen === undefined) return { day: day.dayNumber, index: null, out: false };
  const rows = [...at.querySelectorAll<HTMLElement>("[data-stop]")].filter((r) => r.dataset.travels === undefined && r.dataset.stop !== held.stop.id);
  const index = rows.filter((r) => {
    const box = r.getBoundingClientRect();
    return box.top + box.height / 2 < y;
  }).length;
  return { day: day.dayNumber, index, out: false };
}
