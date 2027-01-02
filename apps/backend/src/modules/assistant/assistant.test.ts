// Ask Trippin through the real service and a real (throwaway) database. The pass-port panel's AI is
// played by a small server that answers what the test tells it to.
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, it } from "node:test";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import type { ItineraryStop } from "@/modules/itinerary/types";
import { saveGoa } from "@/test/goa";

type Call = { name: string; arguments: Record<string, unknown> };
type Body = { messages: { role: string; content: string }[]; tools: { name: string }[]; own?: unknown; tier?: string; json?: unknown };
type Turn = Call[] | string | ((body: Body) => Call[] | string) | { status: number; code: string };

let mongo: MongoMemoryServer;
let panel: http.Server;
let turns: Turn[] = [];
const reached: string[] = [];
let heard: { body: Body; user?: string }[] = [];
let assistant: typeof import("./assistant.service");
let plan: typeof import("@/modules/itinerary/services/itinerary.service");
const me = new mongoose.Types.ObjectId().toString();
const guest = new mongoose.Types.ObjectId().toString();
let tripId = "";

const say = (text: string, more: Record<string, unknown> = {}): Call[] => [{ name: "reply", arguments: { text, ...more } }];

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri("assistant");
  panel = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw) as Body;
      // How places are reached is its own question, asked beside the talk.
      if (body.json) {
        const places = body.messages.at(-1)!.content.split("\n").map((l, i) => ({ n: i + 1, ...(/Butterfly/.test(l) ? { by: "boat", how: "Boat from Palolem or Agonda", minutes: 25 } : { by: "road", how: "", minutes: 0 }) }));
        reached.push(body.messages.at(-1)!.content);
        res.setHeader("content-type", "application/json");
        return res.end(JSON.stringify({ text: "", json: { places }, toolCalls: [], finish: "stop", provider: "x", model: "y", usage: { input: 1, output: 1 } }));
      }
      heard.push({ body, user: req.headers["x-connect-user"] as string });
      let turn = turns.shift() ?? "…";
      res.setHeader("content-type", "application/json");
      try {
        if (typeof turn === "function") turn = turn(body);
      } catch (err) {
        // A mistake in the test itself: say so, or the question waits for its answer until the time is up.
        console.error("The made-up answer failed", err, body.messages.at(-1)?.content);
        return res.writeHead(400).end(JSON.stringify({ error: "the test's own answer failed", code: "bad_request" }));
      }
      if (!Array.isArray(turn) && typeof turn === "object") return res.writeHead(turn.status).end(JSON.stringify({ error: "no", code: turn.code }));
      const calls = typeof turn === "string" ? [] : turn;
      res.end(JSON.stringify({ text: typeof turn === "string" ? turn : "", toolCalls: calls.map((c, i) => ({ id: `c${heard.length}${i}`, ...c })), finish: calls.length ? "tools" : "stop", provider: "x", model: "y", usage: { input: 1, output: 1 } }));
    });
  });
  await new Promise<void>((r) => panel.listen(0, "127.0.0.1", r));
  process.env.CONNECT_URL = `http://127.0.0.1:${(panel.address() as AddressInfo).port}`;
  process.env.CONNECT_TOKEN = "test";
  assistant = await import("./assistant.service");
  plan = await import("@/modules/itinerary/services/itinerary.service");
  tripId = await saveGoa(me, {
    memberIds: [guest],
    viewerIds: [guest],
    bookings: [{ id: "b1", type: "flight", title: "Flight to Goa", startDate: "2027-01-23", startTime: "06:00", endTime: "08:00", confirmationNumber: "SECRET9" }],
  });
  const made = await plan.generateItinerary(me, { tripId });
  assert.ok(made.success);
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
  panel.closeAllConnections();
  panel.close();
});

beforeEach(() => {
  turns = [];
  heard = [];
});

const ask = async (text: string, more: Record<string, unknown> = {}, who = me) => {
  const r = await assistant.ask(who, { tripId, text, ...more });
  assert.ok(r.success, r.success ? "" : r.error);
  return r.data.messages[1];
};
const days = async () => {
  const r = await plan.getItineraryForTrip(me, tripId);
  assert.ok(r.success);
  return r.data!.itinerary!.days;
};
const dayWith = async (placeId: string) => (await days()).filter((d) => d.stops.some((s) => s.placeId === placeId)).map((d) => d.dayNumber);
const system = (i = 0) => heard[i].body.messages[0].content;
const lastTold = (i: number) => heard[i].body.messages.at(-1)!.content;
/** The short name the model was given for a place. */
const refOf = (text: string, name: string) => new RegExp(`(p\\d+) ${name}|${name}[^\\n]*?\\[(p\\d+)\\]`).exec(text)!.slice(1).find(Boolean)!;

describe("Ask Trippin", () => {
  it("knows the saved plan and the screen, but no booking numbers", async () => {
    turns = [say("Day 1 looks good.")];
    const m = await ask("How does day 1 look?", { screen: { page: "Trip, my days", day: 1, typed: [{ label: "Notes", value: "no stairs please" }], text: "Your six days" } });
    assert.equal(m.text, "Day 1 looks good.");
    assert.match(system(), /Day 1, Sat 23 Jan/);
    assert.match(system(), /d1s1 /);
    assert.match(system(), /Flight to Goa/);
    assert.ok(!system().includes("SECRET9"));
    assert.match(lastTold(0), /Day 1 is open/);
    assert.match(lastTold(0), /Notes: no stairs please/);
    assert.match(lastTold(0), /How does day 1 look\?$/);
    assert.equal(heard[0].user, me);
  });

  it("compares places with the planner's own numbers, and shows only real ones", async () => {
    turns = [
      [{ name: "list_places", arguments: { name: "Agonda" } }],
      (b) => [{ name: "place_details", arguments: { places: [refOf(b.messages.at(-1)!.content, "Agonda Beach")] } }],
      (b) => say("Take **Agonda** (p1).", { places: [refOf(b.messages.at(-1)!.content, "Agonda Beach"), "p999"], next: ["Which day is best?"] }),
    ];
    const m = await ask("Agonda or Palolem?");
    assert.match(lastTold(2), /On each day: .*Day \d (fits|tight|doesn't fit)/);
    assert.equal(m.text, "Take **Agonda**.");
    assert.deepEqual(m.placeIds, ["agonda"]);
    assert.deepEqual(m.next, ["Which day is best?"]);
  });

  it("offers a change, saves nothing until Do it, and undoes it", async () => {
    turns = [
      [{ name: "list_places", arguments: { name: "Agonda" } }],
      (b) => [{ name: "suggest_changes", arguments: { title: "Add Agonda", changes: [{ do: "put", place: refOf(b.messages.at(-1)!.content, "Agonda Beach"), day: 2 }] } }],
      say("Day 2 has room for it."),
    ];
    const m = await ask("Put Agonda on a day");
    assert.deepEqual(m.offer?.lines, ["Add Agonda Beach to Day 2, Sun 24"]);
    assert.equal(m.offer?.effects[0].dayNumber, 2);
    assert.ok(!("changes" in m.offer!), "ids stay on the server");
    assert.match(lastTold(2), /Day 2, Sun 24 Jan: was .*Becomes /);
    assert.deepEqual(await dayWith("agonda"), []);

    const both = await Promise.all([assistant.answerOffer(me, { tripId, messageId: m.id, action: "do" }), assistant.answerOffer(me, { tripId, messageId: m.id, action: "do" })]);
    assert.deepEqual(both.map((r) => r.success).sort(), [false, true], "a double press does it once");
    assert.deepEqual(await dayWith("agonda"), [2]);

    const undone = await assistant.answerOffer(me, { tripId, messageId: m.id, action: "undo" });
    assert.ok(undone.success, undone.success ? "" : undone.error);
    assert.deepEqual(await dayWith("agonda"), []);
    const chat = await assistant.getChat(me, tripId);
    assert.ok(chat.success && chat.data.messages.find((x) => x.id === m.id)?.offer?.state === "open");
  });

  it("fills an empty day with meals and real times, and saves exactly what it showed", async () => {
    const own = await saveGoa(me, { dailyStartTime: "09:00", dailyEndTime: "23:30" });
    const put = (b: Body, name: string) => refOf(b.messages.at(-1)!.content, name);
    turns = [
      [{ name: "list_places", arguments: {} }],
      (b) => [{ name: "suggest_changes", arguments: { title: "Two days", changes: [{ do: "put", place: put(b, "Agonda Beach"), day: 1 }, { do: "start", day: 1, time: "16:00" }, { do: "put", place: put(b, "Cabo de Rama Fort"), day: 2 }] } }],
      say("Like this."),
    ];
    const m = await ask("Plan the first two days", { tripId: own });
    assert.deepEqual(m.offer!.lines.slice(-2), ["Dinner on Day 1, Sat 23", "Breakfast, lunch and dinner on Day 2, Sun 24"]);
    assert.ok(!("days" in m.offer!) && !("basis" in m.offer!), "the saved days stay on the server");
    assert.match(lastTold(2), /Agonda Beach, .*Dinner/);

    const done = await assistant.answerOffer(me, { tripId: own, messageId: m.id, action: "do" });
    assert.ok(done.success, done.success ? "" : done.error);
    for (const e of m.offer!.effects) {
      const saved: ItineraryStop[] = done.data.itinerary!.days.find((d) => d.dayNumber === e.dayNumber)!.stops;
      assert.deepEqual(saved.map((s) => s.arrivalTime), e.plan!.map((p) => p.time), `day ${e.dayNumber}`);
      assert.ok(saved.length > 1);
    }
    const again = await plan.getItineraryForTrip(me, own);
    assert.ok(again.success && again.data!.itinerary!.days.every((d) => d.stops.every((s) => Object.values(s).every((v) => v !== null))), "no nulls come back from the chat");

    turns = [[{ name: "suggest_changes", arguments: { title: "Meals", changes: [{ do: "meals", day: 2 }] } }], say("It has them.")];
    await ask("Add meals to day 2", { tripId: own });
    assert.match(lastTold(heard.length - 1), /has no room for more meals, or has them already/);
  });

  it("leaves meals out when asked to", async () => {
    const own = await saveGoa(me);
    turns = [[{ name: "list_places", arguments: { name: "Agonda" } }], (b) => [{ name: "suggest_changes", arguments: { title: "Agonda", meals: false, changes: [{ do: "put", place: refOf(b.messages.at(-1)!.content, "Agonda Beach"), day: 2 }] } }], say("Done.")];
    const m = await ask("Only Agonda, no meals", { tripId: own });
    assert.deepEqual(m.offer!.lines, ["Add Agonda Beach to Day 2, Sun 24"]);
    const done = await assistant.answerOffer(me, { tripId: own, messageId: m.id, action: "do" });
    assert.ok(done.success && !done.data.itinerary!.days[1].stops.some((s) => s.stopType === "meal"));
  });

  it("says when no road goes somewhere, and doesn't keep it for sunset", async () => {
    const { PlaceCacheRepository } = await import("@/repositories/place-cache.repository");
    const agonda = (await PlaceCacheRepository.findByGoogleId("agonda"))!;
    await PlaceCacheRepository.upsert("butterfly", { ...agonda, googlePlaceId: "butterfly", name: "Butterfly Beach", access: undefined });
    const own = await saveGoa(me);
    const { Trip } = await import("@/models/Trip");
    await Trip.updateOne({ _id: own }, { $push: { "legs.0.selectedPlaceIds": "butterfly" } });
    const offer = async (time: string) => {
      turns = [
        [{ name: "list_places", arguments: { name: "Butterfly" } }],
        (b) => [{ name: "suggest_changes", arguments: { title: "Butterfly", changes: [{ do: "start", day: 2, time }, { do: "put", place: refOf(b.messages.at(-1)!.content, "Butterfly Beach"), day: 2 }] } }],
        say("By boat."),
      ];
      return (await ask("Butterfly Beach on day 2", { tripId: own })).offer!.effects[0];
    };
    const late = await offer("16:00");
    assert.match(late.brings.join(), /No road goes here, and you'd only leave at .* with sunset at .*Boat from Palolem or Agonda\./);
    const early = await offer("09:00");
    assert.deepEqual(early.brings, ["Butterfly Beach: No road goes here. Boat from Palolem or Agonda. About 25 min by boat each way is counted in."]);
    assert.ok(early.plan!.find((p) => p.name === "Butterfly Beach")!.time < "12:00", "not held for the sunset");
    assert.match(system(), /Butterfly Beach \([^)]*NO ROAD: Boat from Palolem or Agonda/);
    assert.equal(reached.join("\n").match(/Butterfly/g)!.length, 1, "asked once, then remembered");
  });

  it("takes several places in one change, and hears which pick would still have fitted", async () => {
    const own = await saveGoa(me);
    const named = (b: Body, name: string) => refOf(b.messages[0].content + b.messages.filter((x) => x.role === "tool").map((x) => x.content).join("\n"), name);
    turns = [
      [{ name: "list_places", arguments: {} }],
      (b) => [{ name: "place_details", arguments: { places: ["Butterfly Beach", "Cabo de Rama Fort", "Agonda Beach"].map((n) => named(b, n)) } }],
      // Some models send the list as text.
      (b) => [{ name: "suggest_changes", arguments: { title: "Day 2", changes: JSON.stringify([{ do: "put", places: [named(b, "Cabo de Rama Fort"), named(b, "Agonda Beach")], day: 2 }]) } }],
      say("Two places."),
    ];
    const m = await ask("Plan day 2", { tripId: own });
    const first = heard.length - 1;
    assert.match(lastTold(first - 1), /Butterfly Beach[\s\S]*?On each day: .*Day 2 fits/, "the boat isn't held against a day with nothing on it");
    assert.deepEqual(m.offer!.lines.slice(0, 2), ["Add Cabo de Rama Fort to Day 2, Sun 24", "Add Agonda Beach to Day 2, Sun 24"]);
    const hint = /^NOT READY YET\. They also picked (.+?), which has no day yet and does fit Day 2: .*back by \d+:\d\d [ap]m/.exec(lastTold(first));
    assert.ok(hint, lastTold(first));

    turns = [[{ name: "list_places", arguments: {} }], (b) => [{ name: "suggest_changes", arguments: { title: "Day 2", changes: [{ do: "put", places: [hint[1], "Cabo de Rama Fort", "Agonda Beach"].map((n) => named(b, n)), day: 2 }] } }], say("Three.")];
    const fuller = (await ask("And the other one", { tripId: own })).offer!.effects[0];
    assert.equal(fuller.brings.filter((x) => !/No road goes here/.test(x)).length, 0, fuller.brings.join());
  });

  it("keeps a place for the sunset when told to", async () => {
    const own = await saveGoa(me);
    turns = [[{ name: "list_places", arguments: { name: "Agonda" } }], (b) => [{ name: "suggest_changes", arguments: { title: "Sunset", changes: [{ do: "put", place: refOf(b.messages.at(-1)!.content, "Agonda Beach"), day: 2, sunset: true }] } }], say("At sunset.")];
    const m = await ask("Agonda for the sunset", { tripId: own });
    assert.equal(m.offer!.lines[0], "Add Agonda Beach to Day 2, Sun 24, for the sunset");
    const at = m.offer!.effects[0].plan!.find((p) => p.name === "Agonda Beach")!.time;
    assert.ok(at >= "16:00" && at < "18:15", at);
  });

  it("several changes are one undo", async () => {
    const [d1, d2] = await days();
    const before = JSON.stringify((await days()).map((d) => d.stops.map((s) => s.id)));
    const sights = d1.stops.map((s, i) => ({ s, i })).filter(({ s }) => s.stopType !== "meal" && s.stopType !== "transfer" && s.stopType !== "return");
    turns = [[{ name: "suggest_changes", arguments: { title: "Lighter Saturday", changes: [{ do: "put", stop: `d1s${sights[0].i + 1}`, day: d2.dayNumber }, { do: "add", day: 1, name: "A nap", minutes: 45 }, { do: "start", day: 1, time: "10:00" }] } }], say("Like this.")];
    const m = await ask("Make day 1 lighter");
    assert.equal(m.offer?.lines.length, 3);
    const r = await assistant.answerOffer(me, { tripId, messageId: m.id, action: "do" });
    assert.ok(r.success, r.success ? "" : r.error);
    assert.deepEqual(await dayWith(sights[0].s.placeId), [2]);
    assert.ok((await days())[0].stops.some((s) => s.placeName === "A nap"));
    assert.ok((await assistant.answerOffer(me, { tripId, messageId: m.id, action: "undo" })).success);
    assert.equal(JSON.stringify((await days()).map((d) => d.stops.map((s) => s.id))), before);
  });

  it("doesn't do an offer the plan has moved past", async () => {
    turns = [[{ name: "list_places", arguments: { name: "Agonda" } }], (b) => [{ name: "suggest_changes", arguments: { title: "Add Agonda", changes: [{ do: "put", place: refOf(b.messages.at(-1)!.content, "Agonda Beach"), day: 2 }] } }], say("Here.")];
    const m = await ask("Put Agonda somewhere");
    await plan.movePlaceFromOptional(me, { tripId, placeId: "agonda", toDayNumber: 1 });
    const r = await assistant.answerOffer(me, { tripId, messageId: m.id, action: "do" });
    assert.ok(!r.success && /has changed since/.test(r.error));
    assert.deepEqual(await dayWith("agonda"), [1]);
    await plan.undoItineraryChange(me, { tripId });
  });

  it("is told when it names something that isn't there", async () => {
    turns = [[{ name: "suggest_changes", arguments: { title: "x", changes: [{ do: "put", place: "p998", day: 2 }] } }], [{ name: "suggest_changes", arguments: { title: "x", changes: [{ do: "remove", stop: "d1s99" }] } }], say("I can't find that.")];
    const m = await ask("Add the moon");
    assert.match(lastTold(1), /p998 is not a known place/);
    assert.match(lastTold(2), /d1s99 is not a stop/);
    assert.equal(m.offer, undefined);
  });

  it("offers packing, and takes it out again", async () => {
    turns = [[{ name: "suggest_packing", arguments: { title: "For the beach", items: [{ text: "Snorkel mask" }, { text: "Dry bag", kind: "nonsense" }] } }], say("Two things.")];
    const m = await ask("What should I pack?");
    const done = await assistant.answerOffer(me, { tripId, messageId: m.id, action: "do" });
    assert.ok(done.success && ["Snorkel mask", "Dry bag"].every((x) => done.data.trip!.checklist.some((i) => i.text === x)));
    const undone = await assistant.answerOffer(me, { tripId, messageId: m.id, action: "undo" });
    assert.ok(undone.success && !undone.data.trip!.checklist.some((i) => i.text === "Snorkel mask"));
  });

  it("people who only look can ask, and nothing more", async () => {
    turns = [[{ name: "suggest_changes", arguments: { title: "x", changes: [{ do: "start", day: 1, time: "10:00" }] } }], say("Ask the owner.")];
    const m = await ask("Start later", {}, guest);
    assert.ok(!heard[0].body.tools.some((t) => t.name.startsWith("suggest") || t.name === "find_places"));
    assert.equal(m.offer, undefined);
    const mine = await assistant.getChat(guest, tripId);
    assert.ok(mine.success && mine.data.messages.length === 2, "everyone has their own chat");
    const other = await assistant.getChat(new mongoose.Types.ObjectId().toString(), tripId);
    assert.ok(!other.success);
  });

  it("works outside a trip", async () => {
    turns = [[{ name: "read_trip", arguments: { trip: "t1" } }], say("Goa is next.")];
    const r = await assistant.ask(me, { text: "Which trip is next?" });
    assert.ok(r.success && r.data.messages[1].text === "Goa is next.");
    assert.match(lastTold(1), /Day 1, Sat 23 Jan/);
  });

  it("always answers in the end, and says plainly when it can't", async () => {
    turns = [...Array.from({ length: 6 }, (): Turn => [{ name: "look_up", arguments: { about: ["bag"] } }]), (b) => say(b.tools.map((t) => t.name).join())];
    assert.equal((await ask("Loop")).text, "reply");

    for (const [code, status, words] of [["no_provider", 503, /isn't switched on/], ["user_limit", 429, /questions for today/], ["bad_request", 400, /couldn't answer/]] as const) {
      turns = [{ status, code }];
      const r = await assistant.ask(me, { tripId, text: "Hi" });
      assert.ok(!r.success && words.test(r.error), code);
    }
  });

  it("always uses the panel's AI, the stronger model inside a trip, and never someone's own key", async () => {
    const { User } = await import("@/models/User");
    process.env.ENCRYPTION_SECRET ??= "a test secret of at least 32 characters";
    const { encryptApiKey } = await import("@/lib/crypto/api-key-crypto");
    await User.collection.updateOne({ _id: new mongoose.Types.ObjectId(me) }, { $set: { openaiApiKeyEncrypted: encryptApiKey("sk-their-own"), aiProvider: "openai" } }, { upsert: true });
    turns = [say("In a trip."), say("Anywhere.")];
    await ask("Is day 1 full?");
    assert.ok((await assistant.ask(me, { text: "What is Bag?" })).success);
    assert.deepEqual(heard.map((h) => h.body.tier), ["smart", "fast"]);
    assert.ok(heard.every((h) => h.body.own === undefined));
  });

  it("wraps up when it has looked things up for long enough", async (t) => {
    const clock = Date.now;
    let ahead = 0;
    t.mock.method(Date, "now", () => clock() + ahead);
    turns = [() => ((ahead = 60_000), [{ name: "list_places", arguments: {} }]), say("Done.")];
    assert.equal((await ask("Plan it all")).text, "Done.");
    assert.ok(heard[0].body.tools.length > 1);
    assert.deepEqual(heard[1].body.tools.map((x) => x.name), ["reply"]);
  });

  it("doesn't start another slow look when the answer would come too late", async (t) => {
    const clock = Date.now;
    let ahead = 0;
    t.mock.method(Date, "now", () => clock() + ahead);
    turns = [() => ((ahead = 35_000), [{ name: "list_places", arguments: {} }]), say("Done.")];
    assert.equal((await ask("Plan it all")).text, "Done.");
    assert.deepEqual(heard[1].body.tools.map((x) => x.name), ["reply"]);
  });

  it("has a daily limit that failures don't use up", async () => {
    const { AssistantUse } = await import("@/models/AssistantChat");
    const use = { userId: guest, day: new Date().toISOString().slice(0, 10) };
    await AssistantUse.updateOne(use, { asked: assistant.ASKS_PER_DAY - 1 });
    turns = [{ status: 400, code: "bad_request" }, say("Last one.")];
    assert.ok(!(await assistant.ask(guest, { tripId, text: "a" })).success);
    assert.ok((await assistant.ask(guest, { tripId, text: "b" })).success);
    const over = await assistant.ask(guest, { tripId, text: "c" });
    assert.ok(!over.success && over.status === 429);
  });

  it("forgets when asked to", async () => {
    await assistant.clearChat(me, tripId);
    const chat = await assistant.getChat(me, tripId);
    assert.ok(chat.success && chat.data.messages.length === 0);
  });
});
