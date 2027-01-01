import { useQueryClient } from "@tanstack/react-query";
import { useSay } from "@/components/ui/say";
import { getMealSuggestions, type MealSuggestion } from "@/modules/itinerary/api/itinerary.api";
import { buildItineraryPdfHtml } from "@/modules/itinerary/services/itinerary-pdf.service";
import { getTripPlaces } from "@/modules/places/api/places.api";
import type { Place } from "@/modules/places/types/place.types";
import { getWeather } from "@/modules/trips/api/trips.api";
import { formatItineraryAsIcs } from "@/modules/itinerary/services/itinerary-ics.service";
import {
  formatItineraryAsMarkdown,
  formatItineraryAsText,
  getItineraryExportFilename,
} from "@/modules/itinerary/services/itinerary-export.service";
import type { Itinerary } from "@/modules/itinerary/types";
import type { Trip } from "@/modules/trips/types/trip.types";

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Settles after `ms` with undefined, so one slow call can't hold up the PDF. */
function within<T>(promise: Promise<T>, ms = 10000): Promise<T | undefined> {
  return Promise.race([promise.catch(() => undefined), new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);
}

/** Prints an HTML page from a hidden frame. The browser's dialog offers "Save as PDF". */
async function printHtml(html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  // Wait for the fonts and the logo, but never more than a few seconds.
  await within(
    Promise.all([
      doc.fonts?.ready,
      ...Array.from(doc.images).map((img) => (img.complete ? undefined : new Promise((r) => ((img.onload = r), (img.onerror = r))))),
    ]),
    4000,
  );
  const win = frame.contentWindow!;
  win.focus();
  win.print();
  setTimeout(() => frame.remove(), 60_000);
}

/** The plan as a file: calendar, text, Markdown, PDF. Nothing happens until there is a plan. */
export function useItineraryExport(trip: Trip, itinerary: Itinerary | null | undefined) {
  const say = useSay();
  const queryClient = useQueryClient();

  const copyMarkdown = async () => {
    if (!itinerary) return;
    const markdown = formatItineraryAsMarkdown(trip, itinerary);
    try {
      await navigator.clipboard.writeText(markdown);
      say("Copied. Paste it anywhere");
    } catch {
      say("Couldn’t copy it. Try the text file instead", { tone: "bad" });
    }
  };

  const downloadText = () => {
    if (!itinerary) return;
    const text = formatItineraryAsText(trip, itinerary);
    downloadFile(getItineraryExportFilename(trip, "txt"), text, "text/plain;charset=utf-8");
    say("Saved to your downloads");
  };

  const downloadMarkdown = () => {
    if (!itinerary) return;
    const markdown = formatItineraryAsMarkdown(trip, itinerary);
    downloadFile(getItineraryExportFilename(trip, "md"), markdown, "text/markdown;charset=utf-8");
    say("Saved to your downloads");
  };

  const downloadIcs = () => {
    if (!itinerary) return;
    downloadFile(getItineraryExportFilename(trip, "ics"), formatItineraryAsIcs(trip, itinerary), "text/calendar;charset=utf-8");
    say("Saved. Open it to put every stop in your calendar");
  };

  const print = async () => {
    if (!itinerary) return;
    say("Getting your PDF ready");
    try {
      const weatherP = within(queryClient.fetchQuery({ queryKey: ["weather", trip.id], queryFn: () => getWeather(trip.id), staleTime: 1000 * 60 * 60 }));
      const placesP = Promise.all(
        (trip.legs.length ? trip.legs.map((l) => l.id) : [undefined]).map((legId) =>
          within(queryClient.fetchQuery({ queryKey: ["trip-places", trip.id, "selected", legId], queryFn: () => getTripPlaces(trip.id, "selected", legId) })),
        ),
      );
      // Meals still to pick: the same nearby ideas the plan shows, a few at a time.
      const open = itinerary.days.flatMap((day) => day.stops.filter((s) => s.stopType === "meal" && !s.placeId).map((stop) => ({ day, stop })));
      const mealIdeas = new Map<string, MealSuggestion[]>();
      for (let i = 0; i < open.length; i += 4) {
        await Promise.all(
          open.slice(i, i + 4).map(async ({ day, stop }) => {
            const res = await within(
              queryClient.fetchQuery({
                queryKey: ["meal-suggestions", trip.id, day.dayNumber, stop.id],
                queryFn: () => getMealSuggestions(trip.id, { dayNumber: day.dayNumber, stopId: stop.id }),
                staleTime: 1000 * 60 * 10,
              }),
              8000,
            );
            const list = res?.suggestions ?? [];
            const good = list.filter((s) => s.openAtMealTime !== false);
            const ideas = [...good.filter((s) => s.source === "nearby"), ...good.filter((s) => s.source !== "nearby")].slice(0, 3);
            if (ideas.length) mealIdeas.set(stop.id, ideas);
          }),
        );
      }
      const [weather, placeLists] = await Promise.all([weatherP, placesP]);
      const places = new Map<string, Place>();
      for (const list of placeLists) for (const p of list?.places ?? []) if (p.googlePlaceId) places.set(p.googlePlaceId, p);

      const html = buildItineraryPdfHtml({
        trip,
        itinerary,
        weather: new Map((weather?.days ?? []).map((w) => [w.date, w])),
        places,
        mealIdeas,
        origin: window.location.origin,
      });
      await printHtml(html);
    } catch {
      say("Couldn’t make the PDF. Try once more", { tone: "bad" });
    }
  };

  return { available: Boolean(itinerary), copyMarkdown, downloadText, downloadMarkdown, downloadIcs, print };
}
