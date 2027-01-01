export type TravelStyle = "Relaxed" | "Balanced" | "Fast Paced";

export type TransportationMode =
  | "Walking"
  | "Cab"
  | "Self Drive"
  | "Bike"
  | "Public Transport";

export type TripStatus = "draft" | "active" | "archived" | "completed";

export interface UserPreferences {
  defaultTravelStyle?: TravelStyle;
  defaultTransportation?: TransportationMode;
  interests?: string[];
  /** How Trippin talks in notifications. */
  voice?: Voice;
  /** News from the crew as notifications on the phone; on unless switched off. */
  crewPush?: boolean;
}

export type Voice = "mix" | "cheeky" | "hinglish" | "coach";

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
