import { NotificationRepository } from "@/repositories/notification.repository";
import { UserRepository } from "@/repositories/user.repository";
import type { NotificationType } from "@/models/Notification";
import { NOTIFICATION_VOICES, type NotificationVoice } from "@/types";

type Spoken = Exclude<NotificationVoice, "mix">;
export interface NoteText {
  title: string;
  message: string;
}

/** Something that happened on a trip, before it's put into words. */
export type Note =
  | { type: "trip_member_added"; who: string; trip: string }
  | { type: "trip_member_joined"; who: string; trip: string; access?: "view only" | "can edit" }
  | { type: "trip_member_left"; who: string; trip: string }
  | { type: "trip_comment"; who: string; trip: string; text: string; about?: string }
  | { type: "trip_changed"; who: string; trip: string; before?: string; dates?: string };

/** The voice "Mix" uses for each kind. News you may have to act on is said plainly. */
const MIX: Record<NotificationType, Spoken> = {
  trip_member_added: "cheeky",
  trip_member_joined: "hinglish",
  trip_member_left: "coach",
  trip_comment: "coach",
  trip_changed: "coach",
};

/** The same news in one of the voices. Nobody's gender is guessed, in Hindi verbs either. */
export function say(note: Note, voice: NotificationVoice): NoteText {
  const v = voice === "mix" ? MIX[note.type] : voice;
  const pick = (lines: Record<Spoken, [string, string]>): NoteText => ({ title: lines[v][0], message: lines[v][1] });
  const { who, trip } = note;

  switch (note.type) {
    case "trip_member_added":
      return pick({
        coach: [`${who} added you to ${trip}`, "Open the trip to see the plan."],
        cheeky: [`${who} added you to ${trip}`, "No more “just tell me the plan”. The plan is right here."],
        hinglish: [`${who} ne tumhe ${trip} mein add kiya`, "Plan dekh lo, phir mat bolna ki bataya nahi."],
      });
    case "trip_member_joined": {
      const how = note.access ? ` (${note.access})` : "";
      return pick({
        coach: [`${who} joined your trip`, `${who} is now on "${trip}"${how}.`],
        cheeky: [`${who} is in`, `"${trip}" just got louder${how}.`],
        hinglish: [`${who} ne trip join kar li`, `"${trip}" ki gang badi ho gayi${how}.`],
      });
    }
    case "trip_member_left":
      return pick({
        coach: [`${who} left your trip`, `${who} is no longer on "${trip}".`],
        cheeky: [`${who} is out`, `One seat free on "${trip}".`],
        hinglish: [`${who} ne trip chhod di`, `"${trip}" mein ek seat khaali hai.`],
      });
    case "trip_comment": {
      const quote = `"${note.text}"`;
      const on = note.about ? ` on ${note.about}` : "";
      return pick({
        coach: [`${who} commented${on}`, `${quote}, in ${trip}`],
        cheeky: [`${who} has thoughts${on}`, `${quote}, in ${trip}`],
        hinglish: [`${who} ne kuch kaha${note.about ? `, ${note.about} pe` : ""}`, `${quote}, ${trip} mein`],
      });
    }
    case "trip_changed": {
      const { before, dates } = note;
      if (before && dates) {
        return pick({
          coach: [`${trip}: renamed and new dates`, `${who} renamed "${before}" and moved it to ${dates}.`],
          cheeky: [`${trip}: new name, new dates`, `${who} renamed "${before}" and moved it to ${dates}. Tell your boss.`],
          hinglish: [`${trip}: naya naam, nayi dates`, `${who} ne "${before}" ka naam badla. Ab dates hain ${dates}.`],
        });
      }
      if (before) {
        return pick({
          coach: [`"${before}" is now "${trip}"`, `${who} renamed the trip.`],
          cheeky: [`"${before}" is now "${trip}"`, `${who} renamed it. Same trip, better name.`],
          hinglish: [`"${before}" ab "${trip}" hai`, `${who} ne trip ka naam badal diya.`],
        });
      }
      return pick({
        coach: [`${trip}: new dates`, `${who} moved it to ${dates}.`],
        cheeky: [`${trip}: new dates`, `${who} moved it to ${dates}. Your calendar may want a word.`],
        hinglish: [`${trip} ki dates badal gayi`, `${who} ne nayi dates rakhi: ${dates}. Chutti adjust kar lo.`],
      });
    }
  }
}

export function voiceOf(value: unknown): NotificationVoice {
  return NOTIFICATION_VOICES.includes(value as NotificationVoice) ? (value as NotificationVoice) : "mix";
}

/** Tells one person, in the voice they chose. It's always in the app; it also goes to their phone
 * unless they switched news from the crew off. */
export async function notify(userId: string, note: Note, tripId?: string): Promise<void> {
  const prefs = (await UserRepository.findById(userId))?.preferences;
  await NotificationRepository.create({ userId, type: note.type, ...say(note, voiceOf(prefs?.voice)), tripId, push: prefs?.crewPush !== false });
}
