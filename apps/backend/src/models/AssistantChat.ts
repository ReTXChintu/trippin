import mongoose, { Schema, type Document, type Model } from "mongoose";

/** Something the assistant offers to do, and what came of it. */
export interface AssistantOffer {
  kind: "plan" | "bag";
  title: string;
  /** "open" until it's done or turned down. */
  state: "open" | "done" | "dismissed";
  /** What would change, in words. */
  lines: string[];
  /** Each changed day, before and after. */
  effects: AssistantEffect[];
  /** With real ids, as `changePlan` takes them. */
  changes?: unknown[];
  /** The changed days exactly as they will be saved, and what the plan looked like then. */
  meals?: boolean;
  days?: unknown[];
  basis?: string;
  items?: { text: string; category: string }[];
  /** What undo calls it once it's done. */
  label?: string;
}

export interface AssistantEffect {
  dayNumber: number;
  date: string;
  before: AssistantDayNumbers;
  after: AssistantDayNumbers;
  /** New problems it brings, and old ones it solves. */
  brings: string[];
  solves: string[];
  /** The day as it will be, in order. Missing in offers from before January 2027's v0.5.2. */
  plan?: { time: string; name: string }[];
}

export interface AssistantDayNumbers {
  verdict: string;
  stops: number;
  driveMinutes: number;
  /** HH:mm; empty when there is nothing on the day. */
  ends: string;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: Date;
  /** What it was asked about: a place or a day. */
  about?: string;
  placeIds?: string[];
  offer?: AssistantOffer;
  /** Questions to ask next. */
  next?: string[];
}

/** One person's own talk with the assistant, about one trip or (no trip) Trippin itself. */
export interface IAssistantChatDocument extends Document {
  userId: mongoose.Types.ObjectId;
  /** Trip id, or "" for everywhere else. */
  tripId: string;
  messages: AssistantMessage[];
  updatedAt: Date;
}

const AssistantChatSchema = new Schema<IAssistantChatDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tripId: { type: String, default: "" },
    messages: { type: [Schema.Types.Mixed], default: [] } as never,
  },
  { timestamps: true, minimize: false },
);
AssistantChatSchema.index({ userId: 1, tripId: 1 }, { unique: true });
AssistantChatSchema.index({ tripId: 1 });

export const AssistantChat: Model<IAssistantChatDocument> =
  mongoose.models.AssistantChat ?? mongoose.model<IAssistantChatDocument>("AssistantChat", AssistantChatSchema);

/** How many questions someone asked on a day. Kept apart from the chat, which they can clear. */
export interface IAssistantUseDocument extends Document {
  userId: mongoose.Types.ObjectId;
  day: string;
  asked: number;
  at: Date;
}
const AssistantUseSchema = new Schema<IAssistantUseDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  day: { type: String, required: true },
  asked: { type: Number, default: 0 },
  at: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 3 },
});
AssistantUseSchema.index({ userId: 1, day: 1 }, { unique: true });

export const AssistantUse: Model<IAssistantUseDocument> =
  mongoose.models.AssistantUse ?? mongoose.model<IAssistantUseDocument>("AssistantUse", AssistantUseSchema);
