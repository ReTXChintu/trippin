import type { ItineraryDay } from "./itinerary.types";

/** What the server thinks of a plan: each day's verdict and numbers, and what's worth fixing. It is
 * worked out fresh with every answer. */
export type DayVerdict = "Easy" | "Comfortable" | "Full" | "Too much" | "Needs a fix";

/** Worst first. */
export type IssueLevel = "bad" | "warn" | "note";

export interface DayIssue {
  stopId?: string;
  level: IssueLevel;
  text: string;
}

/** Free time in a day, and something that would fit in it. */
export interface FreeGap {
  /** "home" for free time before the ride home or the end of the day. */
  beforeStopId: string;
  minutes: number;
  idea?: { placeId: string; name: string; extraMinutes: number };
}

/** The ready-made changes a day can take. */
export type DayChange = "order" | "later" | "drive" | "easy" | "beach" | "cheap";

/** The ride there on the first day, or home on the last: what the day starts or stops for. */
export interface DayJourney {
  title: string;
  type: string;
  /** HH:mm: when it gets in, or leaves. */
  at: string;
  /** HH:mm: when you're ready to go out (arrival). */
  ready?: string;
  /** HH:mm: when you have to set off (home). */
  leaveBy?: string;
}

export interface DayReview {
  dayNumber: number;
  verdict: DayVerdict;
  visits: number;
  driveMinutes: number;
  km: number;
  /** Minutes from midnight. A day that ends after midnight ends past 1440. */
  startMin: number;
  endMin: number;
  sunrise?: string;
  sunset?: string;
  issues: DayIssue[];
  gaps: FreeGap[];
  arrival?: DayJourney;
  home?: DayJourney;
  changes: DayChange[];
}

/** A one-tap fix. Anything but "open" goes back to the server as it came, without its label. */
export interface PlanFix {
  label: string;
  action: string;
  /** With action "open": the tab where only the traveller can fix it. */
  screen?: "stays" | "bookings";
  [key: string]: unknown;
}

export interface PlanCheck {
  id: string;
  level: IssueLevel;
  dayNumber?: number;
  stopId?: string;
  title: string;
  detail: string;
  fix?: PlanFix;
}

export interface PlanReview {
  days: DayReview[];
  checks: PlanCheck[];
}

export type FitVerdict = "yes" | "tight" | "no";

/** One day a place could go on, and what it would do to that day. */
export interface DayFit {
  dayNumber: number;
  date: string;
  index: number;
  addMinutes: number;
  laterMinutes: number;
  arrivalTime?: string;
  verdict: FitVerdict;
  pace: DayVerdict;
  why: string;
}

/** Something that isn't on the plan, with the days it would fit. */
export interface IdeaFit {
  placeId: string;
  stopId?: string;
  name: string;
  category?: string;
  coordinates?: { lat: number; lng: number };
  rating?: number;
  minutes: number;
  reason?: string;
  fits: DayFit[];
}

export interface ChangeNote {
  kind: "removed" | "longer" | "moved" | "swapped" | "start" | string;
  text: string;
}

/** What a change would do to a day, before anything is saved. */
export interface ChangePreview {
  possible: boolean;
  reason?: string;
  notes: ChangeNote[];
  day: ItineraryDay;
  before: DayReview;
  after: DayReview;
}

/** The rest of a day when you set off later, before anything is changed. */
export interface LatePreview {
  lines: { stopId: string; name: string; before: string; after: string; trouble?: string }[];
  /** Leaving this one out saves the sunset, or puts the rest right. */
  skip?: { stopId: string; name: string; saves: "sunset" | "rest" };
  endsAt?: string;
}
