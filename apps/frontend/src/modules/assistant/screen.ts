import type { Plan } from "@/modules/itinerary/components/trip/usePlan";

/** What is in front of the person, for the assistant to read. */
export interface Screen {
  page: string;
  day?: number;
  placeId?: string;
  stopId?: string;
  showing: string[];
  typed: { label: string; value: string }[];
  text: string;
}

const PAGES: [RegExp, string][] = [
  [/^\/dashboard/, "All trips"],
  [/^\/trips\/new/, "Making a new trip"],
  [/^\/trips\/[^/]+\/today/, "Today, during the trip"],
  [/^\/trips\/[^/]+\/itinerary\/compare/, "Comparing with an AI plan"],
  [/^\/trips\/[^/]+/, "The trip"],
  [/^\/passport/, "Passport, the stamps of places been to"],
  [/^\/alerts/, "Alerts"],
  [/^\/profile/, "Me, the settings"],
  [/^\/help\/google-maps-key/, "The guide to getting a Google Maps key"],
];
/** Pages with keys and accounts on them: the assistant hears which page it is, and nothing on it. */
const CLOSED = /^\/profile/;
/** Never read, wherever it is: the chat itself, and what is marked as nobody else's business. */
const SKIP = "[data-ask], [data-private], [aria-hidden=true], script, style, noscript, svg";
const SECRET = /password|passcode|secret|token|\bkey\b|pnr|confirmation|booking number|card number/i;
const MOST = 6000;

const inView = (r: DOMRect) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
const clean = (s: string | null | undefined, max: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** With a sheet open, that is what the person looks at; the page behind it is dimmed. */
const inFront = (): HTMLElement => [...document.querySelectorAll<HTMLElement>("[role=dialog]")].filter((d) => !d.closest("[data-ask]")).at(-1) ?? document.body;

function wordsIn(root: HTMLElement): string {
  const out: string[] = [];
  let size = 0;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let block: Element | null = null;
  for (let n = walk.nextNode(); n && size < MOST; n = walk.nextNode()) {
    const text = clean(n.textContent, 600);
    const el = n.parentElement;
    if (!text || !el || el.closest(SKIP)) continue;
    if (!inView(el.getBoundingClientRect()) || (el.checkVisibility && !el.checkVisibility())) continue;
    // Words of one card or row stay on one line.
    const own = el.closest("button, a, li, p, h1, h2, h3, article, section");
    if (own && own === block) out[out.length - 1] += ` ${text}`;
    else out.push(text);
    block = own;
    size += text.length + 1;
  }
  return out.join("\n").slice(0, MOST);
}

function labelOf(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
  return clean(el.getAttribute("aria-label") || [...(el.labels ?? [])].map((l) => l.textContent).join(" ") || el.getAttribute("placeholder") || el.name, 120);
}

function typedIn(root: HTMLElement): Screen["typed"] {
  return [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select")]
    .filter((el) => !el.closest(SKIP) && el.type !== "password" && el.type !== "hidden" && el.type !== "file" && inView(el.getBoundingClientRect()))
    .map((el) => ({ el, label: labelOf(el) }))
    .filter(({ el, label }) => !SECRET.test(`${label} ${el.name} ${el.getAttribute("placeholder") ?? ""}`))
    .map(({ el, label }) => {
      const on = el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio");
      const value = on ? (el.checked ? "on" : "") : el instanceof HTMLSelectElement ? clean(el.selectedOptions[0]?.textContent, 600) : clean(el.value, 600);
      return { label: label || "A box", value };
    })
    .filter((f) => f.value)
    .slice(0, 30);
}

/** Reads the page at the moment of asking, so it is always as it is now, saved or not. */
export function readScreen(pathname: string, plan: Plan | null, where?: { tab?: string; day?: number | null }): Screen {
  const page = PAGES.find(([p]) => p.test(pathname))?.[1] ?? "Trippin";
  if (CLOSED.test(pathname)) return { page, showing: [], typed: [], text: "" };
  const root = inFront();
  const sheet = plan?.sheet;
  const day = where?.day ?? (sheet && "day" in sheet ? sheet.day : undefined) ?? undefined;
  return {
    page: [page, where?.tab].filter(Boolean).join(", "),
    day,
    placeId: sheet && "placeId" in sheet ? sheet.placeId : undefined,
    stopId: sheet && "stopId" in sheet ? sheet.stopId : undefined,
    showing: [...root.querySelectorAll<HTMLElement>("[aria-pressed=true], [aria-current=page]")]
      .filter((e) => !e.closest(SKIP) && inView(e.getBoundingClientRect()))
      .map((e) => clean(e.getAttribute("aria-label") || e.innerText, 160))
      .filter(Boolean)
      .slice(0, 20),
    typed: typedIn(root),
    text: wordsIn(root),
  };
}
