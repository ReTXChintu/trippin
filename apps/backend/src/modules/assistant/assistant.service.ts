import { randomUUID } from "node:crypto";
import { z } from "zod";
import { connect, ConnectorError, type AiAnswer, type AiMessage } from "@/lib/connect";
import { connectDB } from "@/lib/mongodb";
import { getOwnerApiKeysForTrip } from "@/lib/services/trip-api-keys.service";
import { AssistantChat, AssistantUse, type AssistantMessage, type AssistantOffer } from "@/models/AssistantChat";
import { openTrip, said, tripsText, tripText, type OpenTrip } from "@/modules/assistant/brief";
import { basisOf, changePlan, planChanges } from "@/modules/assistant/changes";
import { ABOUT_TRIPPIN, MANNERS } from "@/modules/assistant/knowledge";
import { REPLY, runTool, toolsFor, type Findings, type Tool } from "@/modules/assistant/tools";
import { withReview } from "@/modules/itinerary/services/itinerary-review.service";
import { openPlan, saveChangedDays, settleDays, undoItineraryChange } from "@/modules/itinerary/services/itinerary.service";
import type { PlanReview } from "@/modules/itinerary/planner/review";
import type { Itinerary, ItineraryDay } from "@/modules/itinerary/types";
import { learnAccess } from "@/modules/places/services/place-access.service";
import { withPhotos } from "@/modules/places/services/place-photos.service";
import { PlacesService } from "@/modules/places/services/places.service";
import type { Place } from "@/modules/places/types/place.types";
import { addChecklistItems, removeChecklistItem } from "@/modules/trips/services/trip-checklist.service";
import type { Trip } from "@/modules/trips/types/trip.types";
import { TripRepository } from "@/repositories/trip.repository";

type Result<T> = { success: true; data: T } | { success: false; error: string; status?: number };
const no = (error: string, status?: number) => ({ success: false as const, error, status });

/** Questions a person can ask in a day. */
export const ASKS_PER_DAY = 60;
/** Rounds of looking things up before it has to answer. */
const MAX_ROUNDS = 7;
/** After this long it has to answer with what it knows: the phone app stops waiting at 90 seconds. */
const WRAP_UP_MS = 40_000;
const ANSWER_BY_MS = 50_000;
const KEEP = 80;
/** How much of the talk it remembers. */
const REMEMBER = 12;

const short = (max: number) => z.string().trim().max(max);
/** What the person has in front of them, as the page saw it. */
const screenSchema = z.object({
  page: short(80),
  /** The day that is open. */
  day: z.number().int().min(1).optional(),
  placeId: short(300).optional(),
  stopId: short(120).optional(),
  /** Filters, searches and choices that are on. */
  showing: z.array(short(160)).max(20).default([]),
  /** Typed or chosen, and not sent yet. */
  typed: z.array(z.object({ label: short(120), value: short(600) })).max(30).default([]),
  /** The words that are in view. */
  text: z.string().max(7000).default(""),
});
export type Screen = z.infer<typeof screenSchema>;

const askSchema = z.object({
  tripId: short(64).optional(),
  text: z.string().trim().min(1, "Ask something first").max(2000, "That's a little long. Keep it under 2000 letters"),
  /** What it is about, when it was asked from a place or a day. */
  about: z.object({ name: short(120), placeId: short(300).optional(), day: z.number().int().min(1).optional() }).optional(),
  screen: screenSchema.optional(),
});

export interface Talk {
  messages: AssistantMessage[];
  places: Place[];
}

const today = () => new Date().toISOString().slice(0, 10);
const MINE = (userId: string, tripId: string) => ({ userId, tripId });

export async function getChat(userId: string, tripId = ""): Promise<Result<Talk>> {
  await connectDB();
  if (tripId && !(await TripRepository.getRole(tripId, userId))) return no("Trip not found");
  const chat = await AssistantChat.findOne(MINE(userId, tripId)).lean();
  const messages = (chat?.messages ?? []).map(forPerson);
  return { success: true, data: { messages, places: await placesIn(messages, tripId) } };
}

export async function clearChat(userId: string, tripId = ""): Promise<Result<Talk>> {
  await connectDB();
  await AssistantChat.deleteOne(MINE(userId, tripId));
  return { success: true, data: { messages: [], places: [] } };
}

/** The places the answers show, with what their cards need. */
async function placesIn(messages: AssistantMessage[], tripId: string): Promise<Place[]> {
  const ids = [...new Set(messages.flatMap((m) => m.placeIds ?? []))];
  if (!ids.length) return [];
  const places = await PlacesService.getCachedPlaces(ids);
  const keys = await getOwnerApiKeysForTrip(tripId).catch(() => null);
  return withPhotos(places, keys?.googleMaps).catch(() => places);
}

/** The ids behind an offer are the server's own business. */
function forPerson(m: AssistantMessage): AssistantMessage {
  if (!m.offer) return m;
  const { changes: _changes, items: _items, days: _days, basis: _basis, meals: _meals, ...offer } = m.offer;
  return { ...m, offer };
}

function screenText(t: OpenTrip | null, s: Screen | undefined, about: z.infer<typeof askSchema>["about"]): string {
  const lines: string[] = [];
  const place = (id: string | undefined) => {
    const p = id ? t?.places.get(id) : undefined;
    return p && t ? `${p.name} [${t.refs.place(id!)}]` : undefined;
  };
  if (s) {
    lines.push(`Page: ${s.page}.`);
    if (s.day) lines.push(`Day ${s.day} is open.`);
    const open = place(s.placeId);
    if (open) lines.push(`Looking at ${open}.`);
    const stop = s.stopId ? t?.refs.stopNamed(s.stopId) : undefined;
    if (stop) lines.push(`The stop ${stop} is open.`);
    if (s.showing.length) lines.push(`Showing: ${s.showing.join("; ")}.`);
    if (s.typed.length) lines.push("Typed or chosen, and not saved yet:", ...s.typed.map((f) => `  ${f.label}: ${f.value}`));
    if (s.text) lines.push("Words on the screen:", s.text);
  }
  if (about) lines.push(`They asked this about ${place(about.placeId) ?? said(about.name, 120)}${about.day ? ` (Day ${about.day})` : ""}.`);
  return lines.join("\n");
}

/** Short names and symbols that slipped into the words. */
const tidy = (text: string) =>
  text
    .replace(/\s*[[(]\s*(?:[pt]\d+|d\d+s\d+)(?:\s*,\s*(?:[pt]\d+|d\d+s\d+))*\s*[\])]/gi, "")
    .replace(/^#+\s*/gm, "")
    .replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 6000);

const READ_TRIP: Tool = {
  name: "read_trip",
  description: "One of their trips in full: days, stops, stays, bookings.",
  parameters: { type: "object", properties: { trip: { type: "string", description: "Its short name, like t1" } }, required: ["trip"] },
};

/** What went wrong with the AI, said so a person knows what to do. */
function aiTrouble(err: unknown): { error: string; status: number } {
  if (!(err instanceof ConnectorError)) return { error: "Ask Trippin couldn't answer just now. Try again in a moment.", status: 502 };
  if (["not_configured", "no_provider", "unauthorized", "forbidden"].includes(err.code)) return { error: "Ask Trippin isn't switched on yet.", status: 503 };
  if (err.code === "user_limit" || err.code === "limit") return { error: "That's all the questions for today. Ask again tomorrow.", status: 429 };
  return { error: "Ask Trippin couldn't answer just now. Try again in a moment.", status: 502 };
}

/** Asks the model, lets it look things up and work changes out, and keeps the answer. */
export async function ask(userId: string, raw: unknown): Promise<Result<Talk>> {
  const parsed = askSchema.safeParse(raw);
  if (!parsed.success) return no(parsed.error.issues[0]?.message ?? "Ask something first");
  const { text, about, screen } = parsed.data;
  const tripId = parsed.data.tripId ?? "";
  await connectDB();
  const t = tripId ? await openTrip(userId, tripId) : null;
  if (tripId && !t) return no("Trip not found");

  const use = { userId, day: today() };
  // Which places have no road: asked for now, so the answer is there when something is worked out.
  if (t) void learnAccess([...new Set([...t.plan.days.flatMap((d) => d.stops.map((s) => s.placeId)), ...t.legs.flatMap((l) => l.selectedPlaceIds)])].flatMap((id) => t.places.get(id) ?? []));

  const count = await AssistantUse.findOneAndUpdate(use, { $inc: { asked: 1 }, $setOnInsert: { at: new Date() } }, { upsert: true, returnDocument: "after" });
  const giveBack = () => AssistantUse.updateOne(use, { $inc: { asked: -1 } });
  if (count.asked > ASKS_PER_DAY) {
    await giveBack();
    return no("That's all the questions for today. Ask again tomorrow.", 429);
  }

  const chat = await AssistantChat.findOne(MINE(userId, tripId)).lean();
  const trips: Trip[] = t ? [] : (await TripRepository.findByUser(userId)).slice(0, 40);

  const messages: AiMessage[] = [
    {
      role: "system",
      content: [
        MANNERS,
        t?.role === "viewer" ? "This person can only look at the trip. They can't change it, so don't offer to. They can ask the owner for that." : "",
        t ? "" : "They are not inside a trip now, so you can't offer changes. Use read_trip for questions about one trip.",
        ABOUT_TRIPPIN,
        t ? `<trip>\n${tripText(t)}\n</trip>` : `<trip>\n${tripsText(trips)}\n</trip>`,
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
    ...(chat?.messages ?? []).slice(-REMEMBER).map((m): AiMessage => (m.role === "user" ? { role: "user", content: m.text } : { role: "assistant", content: `${m.text}${m.offer ? `\n(Offered: ${m.offer.title}. ${m.offer.state === "done" ? "They pressed Do it." : m.offer.state === "dismissed" ? "They said no." : "Not done."})` : ""}` })),
    { role: "user", content: `<screen>\n${screenText(t, screen, about)}\n</screen>\n\n${text}` },
  ];

  const found: Findings = { searches: 0 };
  const all = t ? toolsFor(t) : [READ_TRIP, REPLY];
  let answer: { text: string; places: unknown[]; next: unknown[] } | null = null;
  try {
    // The panel already tries its other providers; waiting on top of that only keeps the person waiting.
    const ai = connect({ tries: 1 }).ai;
    // Planning a trip is hard, so it gets the stronger model. Always the panel's AI, never someone's own key.
    const tier = t ? "smart" : "fast";
    const started = Date.now();
    let slowest = 0;
    for (let round = 1; round <= MAX_ROUNDS && !answer; round++) {
      const asked = Date.now();
      // One more look may take as long as the slowest so far, and the answer itself comes after that.
      const last = round === MAX_ROUNDS || asked - started > WRAP_UP_MS || asked - started + slowest > ANSWER_BY_MS;
      const got: AiAnswer = await ai.generate({ tier, messages, tools: last ? [REPLY] : all, temperature: 0.4, maxTokens: 3000 }, { user: userId });
      slowest = Math.max(slowest, Date.now() - asked);
      const reply = got.toolCalls.find((c) => c.name === REPLY.name);
      const work = got.toolCalls.filter((c) => c !== reply);
      // Answering in the same breath as looking something up: the answer can't know what it found.
      if (reply && (!work.length || last)) {
        const list = (v: unknown) => (Array.isArray(v) ? v : []);
        answer = { text: String(reply.arguments.text ?? got.text ?? ""), places: list(reply.arguments.places), next: list(reply.arguments.next) };
        break;
      }
      if (!got.toolCalls.length) {
        answer = { text: got.text, places: [], next: [] };
        break;
      }
      messages.push({ role: "assistant", content: got.text, toolCalls: got.toolCalls });
      for (const call of got.toolCalls) {
        let content: string;
        try {
          if (call === reply) content = "Not sent yet. Read what the other tools said, then reply again.";
          else if (call.name === READ_TRIP.name && !t) {
            const trip = trips[Number(String(call.arguments.trip ?? "").replace(/\D/g, "")) - 1];
            const opened = trip ? await openTrip(userId, trip.id) : null;
            content = opened ? tripText(opened) : "There is no trip with that name.";
          } else content = t ? await runTool(t, call.name, call.arguments, found) : `There is no tool called ${call.name}.`;
        } catch (err) {
          console.error(`The assistant's ${call.name} failed`, err);
          content = "That didn't work just now.";
        }
        messages.push({ role: "tool", toolCallId: call.id, name: call.name, content: content.slice(0, 40_000) });
      }
    }
  } catch (err) {
    await giveBack();
    console.error("The assistant couldn't answer:", err instanceof ConnectorError ? `${err.code} ${err.message}` : err);
    const trouble = aiTrouble(err);
    return no(trouble.error, trouble.status);
  }

  const words = tidy(answer?.text ?? "") || (found.offer ? "Here is what I would change." : "");
  if (!words) {
    await giveBack();
    return no("Ask Trippin couldn't answer just now. Try again in a moment.", 502);
  }
  const placeIds = t ? [...new Set((answer?.places ?? []).map((r) => t.refs.id(r, "p")))].filter((x): x is string => Boolean(x)).slice(0, 4) : [];
  const now = new Date();
  const fresh: AssistantMessage[] = [
    { id: randomUUID(), role: "user", text, at: now, ...(about ? { about: about.name } : {}) },
    {
      id: randomUUID(),
      role: "assistant",
      text: words,
      at: new Date(),
      ...(placeIds.length ? { placeIds } : {}),
      ...(found.offer ? { offer: found.offer } : {}),
      next: (answer?.next ?? []).map((q) => tidy(String(q))).filter((q) => q && q.length <= 80).slice(0, 3),
    },
  ];
  await AssistantChat.updateOne(MINE(userId, tripId), { $push: { messages: { $each: fresh, $slice: -KEEP } } }, { upsert: true });
  return { success: true, data: { messages: fresh.map(forPerson), places: await placesIn(fresh, tripId) } };
}

// --- Do it ---------------------------------------------------------------------------------------

const offerSchema = z.object({ tripId: short(64).min(1), messageId: short(64).min(1), action: z.enum(["do", "undo", "dismiss"]) });
type Done = { offer: AssistantOffer; itinerary?: Itinerary; review?: PlanReview; trip?: Trip };

/** Does, undoes or puts away something the assistant offered. What is done is what was shown: if the
 * plan has moved on since and it would come out differently, it isn't. */
export async function answerOffer(userId: string, raw: unknown): Promise<Result<Done>> {
  const parsed = offerSchema.safeParse(raw);
  if (!parsed.success) return no("That offer isn't there any more.");
  const { tripId, messageId, action } = parsed.data;
  await connectDB();
  const role = await TripRepository.getRole(tripId, userId);
  if (!role) return no("Trip not found");
  if (role === "viewer") return no("You have view-only access to this trip. Ask the owner for edit access.", 403);

  const from = action === "undo" ? "done" : "open";
  const to = action === "do" ? "done" : action === "undo" ? "open" : "dismissed";
  // Taken in one step, so a double press can't do it twice.
  const chat = await AssistantChat.findOneAndUpdate(
    { ...MINE(userId, tripId), messages: { $elemMatch: { id: messageId, "offer.state": from } } },
    { $set: { "messages.$.offer.state": to } },
    { returnDocument: "before" },
  ).lean();
  const offer = chat?.messages.find((m) => m.id === messageId)?.offer;
  if (!offer) return no(action === "undo" ? "There's nothing to undo here." : "That's already taken care of.");

  const set = (fields: Partial<AssistantOffer>) =>
    AssistantChat.updateOne({ ...MINE(userId, tripId), "messages.id": messageId }, { $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`messages.$.offer.${k}`, v])) });
  const shown = (fields: Partial<AssistantOffer>) => forPerson({ id: messageId, role: "assistant", text: "", at: new Date(), offer: { ...offer, ...fields } }).offer!;
  const back = async (error: string, status?: number) => {
    await set({ state: from });
    return no(error, status);
  };
  if (action === "dismiss") return { success: true, data: { offer: shown({ state: to }) } };

  try {
    if (offer.kind === "bag") {
      if (action === "undo") {
        let trip: Trip | undefined;
        for (const item of offer.items ?? []) {
          const id = (item as { id?: string }).id;
          const r = id ? await removeChecklistItem(userId, tripId, id) : null;
          if (r?.success) trip = r.data.trip;
        }
        return { success: true, data: { offer: shown({ state: to }), trip } };
      }
      const before = new Set((await TripRepository.findByIdForUser(tripId, userId))?.checklist.map((i) => i.id));
      const r = await addChecklistItems(userId, tripId, { items: (offer.items ?? []).map(({ text, category }) => ({ text, category })) });
      if (!r.success) return back(r.error);
      const added = r.data.trip.checklist.filter((i) => !before.has(i.id));
      await set({ items: (offer.items ?? []).map((i) => ({ text: i.text, category: i.category, id: added.find((a) => a.text === i.text)?.id })) });
      return { success: true, data: { offer: shown({ state: to }), trip: r.data.trip } };
    }

    if (action === "undo") {
      const now = await openPlan(userId, tripId);
      if (now?.plan.undoLabel !== offer.label) return back("Something else was changed after this. Use Undo at the top to go back step by step.", 409);
      const undone = await withReview(userId, tripId, await undoItineraryChange(userId, { tripId }));
      if (!undone.success || !undone.data) return back(undone.success ? "Nothing to undo" : undone.error);
      return { success: true, data: { offer: shown({ state: to }), ...undone.data } };
    }

    const changes = planChanges.parse(offer.changes);
    const opened = await openPlan(userId, tripId, changes.flatMap((c) => ("placeId" in c && c.placeId ? [c.placeId] : [])));
    if (!opened) return back("Trip not found");
    const next = changePlan(opened.plan, opened.env, changes, offer.days ? offer.meals !== false : false);
    const numbers = new Set(next.days.map((d) => d.dayNumber));
    const same = next.lines.length > 0 && next.lines.join("|") === offer.lines.join("|") && (!offer.days || offer.basis === basisOf(opened.trip, opened.plan.days, [...numbers]));
    if (!same) return back("Your plan has changed since this was worked out. Ask again for a fresh one.", 409);
    const label = `Ask Trippin: ${offer.title}`;
    // The very days that were shown. Offers from before v0.5.2 don't carry them.
    const changed = new Map(next.days.map((d) => [d.dayNumber, d]));
    const days = (offer.days as ItineraryDay[] | undefined) ?? (await settleDays(opened.env, opened.plan.days.map((d) => changed.get(d.dayNumber) ?? d), numbers)).filter((d) => numbers.has(d.dayNumber));
    const itinerary = await saveChangedDays(userId, opened, { ...next, days }, label);
    await set({ label });
    const answer = await withReview(userId, tripId, { success: true, data: { itinerary } });
    return { success: true, data: { offer: shown({ state: to, label }), itinerary, review: answer.success ? answer.data?.review : undefined } };
  } catch (err) {
    console.error("The assistant's offer failed", err);
    return back("That didn't work. Nothing was changed. Try again in a moment.", 500);
  }
}

export async function deleteAssistantChats(tripId: string): Promise<void> {
  await connectDB();
  await AssistantChat.deleteMany({ tripId });
}
