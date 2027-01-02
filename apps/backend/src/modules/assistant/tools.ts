import { haversineKm } from "@/utils/geo";
import type { AssistantOffer } from "@/models/AssistantChat";
import { getUserApiKeys } from "@/lib/services/trip-api-keys.service";
import { basisOf, changePlan, effectsOf, planChanges, type PlanChange } from "@/modules/assistant/changes";
import { at, dayName, isPicked, placeLine, said, spell, type OpenTrip } from "@/modules/assistant/brief";
import { getFits, type IdeaFit } from "@/modules/itinerary/services/itinerary-review.service";
import { settleDays } from "@/modules/itinerary/services/itinerary.service";
import { placeKind, type PlaceKind } from "@/modules/itinerary/planner/place-profile";
import { learnAccess } from "@/modules/places/services/place-access.service";
import { PlacesService } from "@/modules/places/services/places.service";
import { mapSearchResultToPlace } from "@/modules/places/utils/google-places.mapper";
import { getBudgetSummary } from "@/modules/trips/services/trip-budget.service";
import { listComments } from "@/modules/trips/services/trip-collab.service";
import { emergencyNumbersFor } from "@/modules/trips/services/trip-offline.service";
import { CHECKLIST_CATEGORIES, type ChecklistCategory } from "@/modules/trips/types/trip-extras.types";
import { PlaceCacheRepository } from "@/repositories/place-cache.repository";
import { TripRepository } from "@/repositories/trip.repository";

export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

const text = (description: string) => ({ type: "string", description });
const list = (items: Record<string, unknown>, description: string) => ({ type: "array", items, description });
const params = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required });

const KINDS: Record<string, PlaceKind[]> = {
  beach: ["beach", "island", "waterside"],
  nature: ["waterfall", "park", "wildlife", "viewpoint", "cave", "island"],
  history: ["fort", "palace", "monument", "museum", "gallery", "temple", "church"],
  food: ["restaurant", "cafe"],
  nightlife: ["bar", "nightmarket"],
  shopping: ["market", "nightmarket", "mall"],
  fun: ["themepark", "spa", "sight"],
};

export const REPLY: Tool = {
  name: "reply",
  description: "Your answer to the person. Call it once, last.",
  parameters: params(
    {
      text: text("The answer itself."),
      places: list({ type: "string" }, "Short names (p4) of places you recommend, at most 4. They are shown as photo cards that can be dragged onto a day. Leave it out when you don't recommend any."),
      next: list({ type: "string" }, "Up to 3 short questions the person may want to ask next, in their own words, under 45 letters each."),
    },
    ["text"],
  ),
};

const LOOK: Tool[] = [
  {
    name: "place_details",
    description: "Everything known about up to 6 places: hours, entry, what it is, who voted for it, what the crew said, how far from the stay, and how it would go on each day (fits, tight or not, and why). Use it to compare places or to find the best day for one.",
    parameters: params({ places: list({ type: "string" }, "Short names, like p4") }, ["places"]),
  },
  {
    name: "list_places",
    description: "Places this trip knows: picked ones and ideas found around the towns. Use it before suggesting any place.",
    parameters: params({
      show: { type: "string", enum: ["all", "picked", "not_on_a_day", "ideas"], description: "ideas = not picked yet. Default all." },
      town: text("Only this town, by its name"),
      kind: { type: "string", enum: Object.keys(KINDS) },
      name: text("Part of a name to look for"),
    }),
  },
  {
    name: "look_up",
    description: "More about the trip: money (budget, spent, who owes who), bag (packing list), crew (votes and comments), guide (local food, markets, tips), emergency (numbers to call).",
    parameters: params({ about: list({ type: "string", enum: ["money", "bag", "crew", "guide", "emergency"] }, "One or more") }, ["about"]),
  },
];

const CHANGE: Tool[] = [
  {
    name: "find_places",
    description: "Searches Google for places the trip doesn't know yet, near one of its towns, and adds them to the ideas. Only when list_places has nothing suitable. At most twice per answer.",
    parameters: params({ town: text("One of the trip's towns"), looking_for: text("What to find, like 'quiet cafe with sea view'") }, ["town", "looking_for"]),
  },
  {
    name: "suggest_changes",
    description:
      "Works out changes to the plan and offers them with a Do it button. Nothing is saved until the person presses it. Says what each day becomes. Calling it again replaces the offer.\nEach change has `do` and its own fields:\nput: place (p4) or stop (d2s3), day, and position (1 = first) only if the order matters. Adds it, or moves it from wherever it is.\nremove: stop.\nminutes: stop, minutes. How long to stay.\ntime: stop, time (HH:mm) for a fixed start, or no time to let it float.\npin: stop, on (true or false).\norder: day, stops in the new order.\nstart: day, time. When the day begins.\ntidy: day, how: order (best order), later (sleep in), drive (less driving), easy (fewer stops), beach (more beach), cheap (cheaper).\neat: stop (a meal), place (a restaurant).\nadd: day, name, minutes, time (optional). Something that isn't a place, like a rest.\nmeals: day. Adds breakfast, lunch and dinner where the day has room and doesn't have them, with a restaurant each. A day that had nothing on it gets them by itself.",
    parameters: params(
      {
        title: text("What it does, in a few words, like 'Make Day 4 lighter'"),
        changes: list(
          params(
            {
              do: { type: "string", enum: ["put", "remove", "minutes", "time", "pin", "order", "start", "tidy", "eat", "add", "meals"] },
              place: { type: "string" },
              stop: { type: "string" },
              day: { type: "integer" },
              position: { type: "integer" },
              minutes: { type: "integer" },
              time: text("HH:mm, 24-hour"),
              on: { type: "boolean" },
              stops: { type: "array", items: { type: "string" } },
              how: { type: "string", enum: ["order", "later", "drive", "easy", "beach", "cheap"] },
              name: { type: "string" },
            },
            ["do"],
          ),
          "In the order they should happen",
        ),
        meals: { type: "boolean", description: "false only when they don't want meals on days that were empty" },
      },
      ["title", "changes"],
    ),
  },
  {
    name: "suggest_packing",
    description: "Offers things for the packing list, with a Do it button. Look at the bag first, so nothing is in it twice.",
    parameters: params({ title: text("Like 'Pack for the beach'"), items: list(params({ text: { type: "string" }, kind: { type: "string", enum: [...CHECKLIST_CATEGORIES] } }, ["text"]), "At most 15") }, ["title", "items"]),
  },
];

export const toolsFor = (t: OpenTrip | null): Tool[] => (!t ? [REPLY] : t.role === "viewer" ? [...LOOK, REPLY] : [...LOOK, ...CHANGE, REPLY]);

/** What the tools leave behind for the answer. */
export interface Findings {
  offer?: AssistantOffer;
  searches: number;
}

type Args = Record<string, unknown>;
const many = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null || v === "" ? [] : [v]);

export async function runTool(t: OpenTrip, name: string, args: Args, found: Findings): Promise<string> {
  switch (name) {
    case "place_details":
      return placeDetails(t, args);
    case "list_places":
      return listPlaces(t, args);
    case "look_up":
      return lookUp(t, args);
    case "find_places":
      return t.role === "viewer" ? "They can only look at this trip." : findPlaces(t, args, found);
    case "suggest_changes":
      return t.role === "viewer" ? "They can only look at this trip." : await suggestChanges(t, args, found);
    case "suggest_packing":
      return t.role === "viewer" ? "They can only look at this trip." : suggestPacking(t, args, found);
    default:
      return `There is no tool called ${name}.`;
  }
}

const FIT = { yes: "fits", tight: "tight", no: "doesn't fit" };

async function placeDetails(t: OpenTrip, args: Args): Promise<string> {
  const ids = [...new Set(many(args.places).map((r) => t.refs.id(r, "p")))].filter((x): x is string => Boolean(x)).slice(0, 6);
  if (!ids.length) return "None of those is a place on this trip. Use list_places for their short names.";
  await knowAccess(t, ids);
  const comments = await listComments(t.userId, t.trip.id);
  const out: string[] = [];
  for (const id of ids) {
    const p = t.places.get(id);
    if (!p) continue;
    const stop = t.plan.days.flatMap((d) => d.stops).find((s) => s.placeId === id);
    const fits = await getFits(t.userId, { tripId: t.trip.id, ...(stop ? { stopId: stop.id } : { placeId: id }) }).catch(() => null);
    const idea: IdeaFit | undefined = fits?.success ? fits.data?.ideas[0] : undefined;
    const votes = (t.trip.placeVotes[id] ?? []).map((u) => t.people.find((x) => x.id === u)?.name.split(" ")[0]).filter(Boolean);
    const talk = comments.success ? comments.data.comments.filter((c) => c.targetId === id || (stop && c.targetId === stop.id)).slice(-5) : [];
    const beds = t.legs.flatMap((l) => l.stays).filter((s) => s.coordinates && p.coordinates).map((s) => ({ name: s.name, km: haversineKm(s.coordinates!, p.coordinates!) })).sort((a, b) => a.km - b.km);
    out.push(
      [
        placeLine(t, p),
        p.description && `  ${said(p.description, 400)}`,
        p.recommendedVisitTime && `  Best time: ${said(p.recommendedVisitTime, 80)}`,
        p.priceLevel && `  Price level: ${p.priceLevel.replace("PRICE_LEVEL_", "").toLowerCase().replace(/_/g, " ")}`,
        `  Hours: ${p.weekdayDescriptions?.length ? p.weekdayDescriptions.join("; ") : "not known"}`,
        beds[0] && `  ${beds[0].km.toFixed(1)} km in a straight line from ${said(beds[0].name, 60)}`,
        votes.length ? `  Hearts from ${votes.join(", ")}` : "",
        ...talk.map((c) => `  ${c.userName.split(" ")[0]} said: "${said(c.text)}"`),
        idea?.fits.length ? `  ${stop ? "If moved to another day" : "On each day"}: ${idea.fits.map((f) => `Day ${f.dayNumber} ${FIT[f.verdict]} (${f.why}${f.addMinutes ? `, ${f.addMinutes} min more travel` : ""}, day becomes ${f.pace})`).join("; ")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  return out.join("\n");
}

function listPlaces(t: OpenTrip, args: Args): string {
  const show = String(args.show ?? "all");
  const town = said(String(args.town ?? "")).toLowerCase();
  const wanted = said(String(args.name ?? "")).toLowerCase();
  const kinds = KINDS[String(args.kind ?? "")];
  const legs = town ? t.legs.filter((l) => `${l.name} ${l.baseCity}`.toLowerCase().includes(town)) : t.legs;
  const onDay = new Set(t.plan.days.flatMap((d) => d.stops.map((s) => s.placeId)));
  const out: string[] = [];
  for (const l of legs) {
    const ids = [...new Set([...l.selectedPlaceIds, ...l.discoveryPoolIds, ...l.foodPoolIds, ...l.marketPoolIds])];
    const places = ids
      .map((id) => t.places.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p?.googlePlaceId))
      .filter((p) => !kinds || kinds.includes(placeKind(p)))
      .filter((p) => !wanted || p.name.toLowerCase().includes(wanted))
      .filter((p) => (show === "picked" ? isPicked(t, p.googlePlaceId!) : show === "not_on_a_day" ? !onDay.has(p.googlePlaceId!) : show === "ideas" ? !isPicked(t, p.googlePlaceId!) && !onDay.has(p.googlePlaceId!) : true))
      .sort((a, b) => Number(isPicked(t, b.googlePlaceId!)) - Number(isPicked(t, a.googlePlaceId!)) || score(b) - score(a));
    if (places.length) out.push(`${l.name}${places.length > 30 ? ` (best 30 of ${places.length})` : ""}:`, ...places.slice(0, 30).map((p) => `  ${placeLine(t, p)}`));
  }
  return out.join("\n") || "Nothing like that is known to this trip yet.";
}
/** A 4.9 from three people counts for less than a 4.6 from thousands. */
const score = (p: { rating?: number; userRatingCount?: number }) => (p.rating ?? 0) * Math.log10(10 + (p.userRatingCount ?? 0));

async function lookUp(t: OpenTrip, args: Args): Promise<string> {
  const out: string[] = [];
  for (const about of new Set(many(args.about).map(String))) {
    if (about === "money") {
      const r = await getBudgetSummary(t.userId, t.trip.id);
      if (!r.success) continue;
      const b = r.data;
      const name = (id: string) => b.members.find((m) => m.id === id)?.name.split(" ")[0] ?? "someone";
      out.push(
        `Money in ${b.currency}. Budget ${b.budgetAmount ?? "not set"}. Expected ${Math.round(b.planned.total)} (stays ${Math.round(b.planned.stays)}, bookings ${Math.round(b.planned.bookings)}, activities ${Math.round(b.planned.activities)})${b.planned.nightsWithoutPrice ? `, ${b.planned.nightsWithoutPrice} nights have no price` : ""}. Spent ${Math.round(b.spent.total)}: ${Object.entries(b.spent.byCategory).filter(([, v]) => v).map(([k, v]) => `${k} ${Math.round(v)}`).join(", ") || "nothing"}.`,
        ...b.settlements.map((s) => `  ${name(s.from)} owes ${name(s.to)} ${Math.round(s.amount)}`),
      );
    } else if (about === "bag") {
      out.push("Packing list:", ...(t.trip.checklist.length ? t.trip.checklist.map((i) => `  ${i.done ? "packed" : "to do"}: ${said(i.text, 100)} (${i.category})`) : ["  empty"]));
    } else if (about === "crew") {
      const votes = Object.entries(t.trip.placeVotes).filter(([id, who]) => who.length && t.places.has(id)).sort((a, b) => b[1].length - a[1].length);
      const talk = await listComments(t.userId, t.trip.id);
      out.push("Hearts:", ...(votes.length ? votes.slice(0, 20).map(([id, who]) => `  ${t.places.get(id)!.name}: ${who.length} of ${t.people.length}`) : ["  none"]));
      if (talk.success) out.push("Last comments:", ...talk.data.comments.slice(-15).map((c) => `  ${c.userName.split(" ")[0]}${c.targetLabel ? ` on ${said(c.targetLabel, 60)}` : ""}: "${said(c.text)}"`));
    } else if (about === "guide") {
      for (const l of t.legs) {
        const g = l.destinationBrief;
        out.push(g ? `${l.name}. Food: ${g.localFood.join(", ")}. Known for: ${g.specialties.join(", ")}. Markets: ${g.markets.map((m) => `${m.name} (${m.whatToBuy.join(", ")})`).join("; ")}. Tips: ${g.generalTips.join(" ")}` : `${l.name}: no guide written yet. It can be made under Places, Local guide.`);
      }
    } else if (about === "emergency") {
      out.push(`Emergency in ${t.trip.destinationCountry}: ${emergencyNumbersFor(t.trip.destinationCountry).map((n) => `${n.label} ${n.number}`).join(", ")}`);
    }
  }
  return out.join("\n") || "Nothing to tell.";
}

const SEARCH_KM = 40;

async function findPlaces(t: OpenTrip, args: Args, found: Findings): Promise<string> {
  if (++found.searches > 2) return "That's enough searching for one answer. Use what you have.";
  const town = said(String(args.town ?? "")).toLowerCase();
  const query = said(String(args.looking_for ?? ""), 100);
  const leg = t.legs.find((l) => `${l.name} ${l.baseCity}`.toLowerCase().includes(town)) ?? t.legs[0];
  const saved = t.trip.legs.find((l) => l.id === leg?.id);
  if (!query || !leg || !saved) return "Say what to look for and in which town.";
  // Searches are on the trip owner's own Google account, like every other search of the trip.
  const key = (await getUserApiKeys(t.trip.userId)).googleMaps?.trim();
  if (!key) return "Searching Google needs the trip owner's Google Maps key, and there is none. Use list_places.";
  const near = leg.hotelCoordinates ?? leg.stays.find((s) => s.coordinates)?.coordinates ?? leg.selectedPlaceIds.map((id) => t.places.get(id)?.coordinates).find(Boolean);
  try {
    const results = await PlacesService.searchPlaces({ query: near ? query : `${query} in ${leg.baseCity}`, country: leg.country, location: near, restrictKm: near ? SEARCH_KM : undefined, googleMapsApiKey: key });
    const places = results.filter((r) => !r.types?.includes("lodging")).slice(0, 8).map((r) => mapSearchResultToPlace(r, { city: leg.baseCity, state: leg.state, country: leg.country }));
    if (!places.length) return "Google found nothing like that there.";
    await PlaceCacheRepository.upsertMany(places);
    for (const p of places) if (p.googlePlaceId) t.places.set(p.googlePlaceId, p);
    const fresh = places.map((p) => p.googlePlaceId!).filter((id) => id && !saved.discoveryPoolIds.includes(id) && !saved.foodPoolIds.includes(id));
    if (fresh.length) {
      const now = await TripRepository.findByIdForUser(t.trip.id, t.userId);
      if (now) await TripRepository.update(t.trip.id, t.userId, { legs: now.legs.map((l) => (l.id === saved.id ? { ...l, discoveryPoolIds: [...new Set([...l.discoveryPoolIds, ...fresh])] } : l)) });
    }
    return places.map((p) => placeLine(t, p)).join("\n");
  } catch {
    return "The search didn't work just now. Use list_places.";
  }
}

/** The model's short names turned into real ids; what it made up is told back to it. */
function readChanges(t: OpenTrip, raw: unknown): { changes: PlanChange[] } | { wrong: string } {
  const wrong: string[] = [];
  const stop = (ref: unknown) => t.refs.id(ref, "d") ?? (wrong.push(`${String(ref)} is not a stop on the plan`), undefined);
  const place = (ref: unknown) => t.refs.id(ref, "p") ?? (wrong.push(`${String(ref)} is not a known place`), undefined);
  const list = many(raw).map((c) => {
    const { place: p, stop: s, stops, ...rest } = (c ?? {}) as Args;
    return {
      ...rest,
      ...(p ? { placeId: place(p) } : {}),
      ...(s ? { stopId: stop(s) } : {}),
      ...(stops ? { stopIds: many(stops).map(stop).filter(Boolean) } : {}),
      ...(rest.do === "time" ? { time: rest.time || null } : {}),
    };
  });
  if (wrong.length) return { wrong: wrong.join(". ") };
  const parsed = planChanges.safeParse(list);
  if (!parsed.success) return { wrong: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join(".")}: ${i.message}`).join(". ") };
  return { changes: parsed.data };
}

/** As long as an answer may wait to hear which places have no road. */
const ACCESS_WAIT_MS = 12_000;

/** Makes sure the planner knows how these places are reached, as far as that can be found out. */
async function knowAccess(t: OpenTrip, ids: string[]): Promise<void> {
  const unknown = ids.filter((id) => t.places.has(id) && !t.places.get(id)!.access);
  if (!unknown.length) return;
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([learnAccess(unknown.map((id) => t.places.get(id)!)), new Promise<void>((done) => (timer = setTimeout(done, ACCESS_WAIT_MS)))]);
  clearTimeout(timer);
  for (const p of await PlacesService.getCachedPlaces(unknown)) {
    if (!p.access) continue;
    for (const known of [t.places, t.env.placesById]) {
      const was = known.get(p.googlePlaceId!);
      if (was) known.set(p.googlePlaceId!, { ...was, access: p.access });
    }
  }
}

async function suggestChanges(t: OpenTrip, args: Args, found: Findings): Promise<string> {
  const read = readChanges(t, args.changes);
  if ("wrong" in read) return `Not offered. ${read.wrong}.`;
  await knowAccess(t, [...new Set([...read.changes.flatMap((c) => ("placeId" in c && c.placeId ? [c.placeId] : [])), ...t.plan.days.flatMap((d) => d.stops.map((s) => s.placeId))])].filter(Boolean));
  // A place from the ideas isn't loaded with the plan: the planner has to know it.
  const env = { ...t.env, placesById: new Map([...t.places, ...t.env.placesById]) };
  const next = changePlan(t.plan, env, read.changes, args.meals !== false);
  if (!next.lines.length) return `Not offered. ${next.refused.join(" ")}`;
  // What is shown is what gets saved: real roads and real restaurants, not a first guess.
  const numbers = new Set(next.days.map((d) => d.dayNumber));
  const changed = new Map(next.days.map((d) => [d.dayNumber, d]));
  const days = (await settleDays(env, t.plan.days.map((d) => changed.get(d.dayNumber) ?? d), numbers, next.meals)).filter((d) => numbers.has(d.dayNumber));
  // Restaurants found for it needn't be looked for again if it tries something else.
  t.env.foodPlaces = env.foodPlaces;
  for (const s of days.flatMap((d) => d.stops)) {
    const p = s.placeId ? env.placesById.get(s.placeId) : undefined;
    if (p && !t.places.has(s.placeId)) t.places.set(s.placeId, p);
  }
  const effects = effectsOf(t.plan.days, days, env);
  found.offer = {
    kind: "plan",
    title: said(String(args.title ?? ""), 80) || "Change the plan",
    state: "open",
    lines: next.lines,
    effects,
    changes: read.changes,
    meals: args.meals !== false,
    // Without the empty fields, which the database would turn into nulls.
    days: JSON.parse(JSON.stringify(days)),
    basis: basisOf(t.trip, t.plan.days, [...numbers]),
  };
  const tell = (n: { verdict: string; stops: number; driveMinutes: number; ends: string }) => (n.ends ? `${n.verdict}, ${n.stops} stops, ${spell(n.driveMinutes)} travelling, ends ${at(n.ends)}` : "empty");
  return [
    `Offered with a Do it button: ${next.lines.join("; ")}.`,
    ...next.refused.map((r) => `Left out: ${r}`),
    ...effects.map((e) => `Day ${e.dayNumber}, ${dayName(e.date)}: was ${tell(e.before)}. Becomes ${tell(e.after)}: ${(e.plan ?? []).map((s) => `${at(s.time)} ${s.name}`).join(", ")}.${e.brings.length ? ` New problems: ${e.brings.join(" ")}` : ""}${e.solves.length ? ` Solves: ${e.solves.join(" ")}` : ""}`),
  ].join("\n");
}

function suggestPacking(t: OpenTrip, args: Args, found: Findings): string {
  const has = new Set(t.trip.checklist.map((i) => i.text.trim().toLowerCase()));
  const items = many(args.items)
    .map((i) => ({ text: said(String((i as Args)?.text ?? ""), 120), category: String((i as Args)?.kind ?? "packing") }))
    .map((i) => ({ ...i, category: (CHECKLIST_CATEGORIES as readonly string[]).includes(i.category) ? (i.category as ChecklistCategory) : "packing" }))
    .filter((i) => i.text && !has.has(i.text.toLowerCase()))
    .slice(0, 15);
  if (!items.length) return "Not offered. All of that is on the list already.";
  found.offer = { kind: "bag", title: said(String(args.title ?? ""), 80) || "Add to the bag", state: "open", lines: items.map((i) => i.text), effects: [], items };
  return `Offered with a Do it button: ${items.map((i) => i.text).join(", ")}.`;
}
