export type TravelStyle = "Relaxed" | "Balanced" | "Fast Paced";

export type TransportationMode =
  | "Walking"
  | "Cab"
  | "Self Drive"
  | "Bike"
  | "Public Transport";

export type TripStatus = "draft" | "active" | "archived" | "completed";

/** How notifications talk. "mix" picks the voice that suits each one. */
export const NOTIFICATION_VOICES = ["mix", "cheeky", "hinglish", "coach"] as const;
export type NotificationVoice = (typeof NOTIFICATION_VOICES)[number];

export interface UserPreferences {
  defaultTravelStyle?: TravelStyle;
  defaultTransportation?: TransportationMode;
  interests?: string[];
  voice?: NotificationVoice;
  /** False: news from the crew stays in the app and isn't pushed to phones. */
  crewPush?: boolean;
}

export interface IUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  preferences?: UserPreferences;
}

export interface Coordinates {
  lat: number;
  lng: number;
}
