import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { todayYmd } from "@/utils/words";

export interface PassportStamp {
  stopId: string;
  placeId: string;
  name: string;
  category?: string;
  date: string;
  dayNumber: number;
  /** False while the place is still to come. */
  stamped: boolean;
}

export interface Passport {
  /** Places stamped so far. */
  places: number;
  walkedKm: number;
  mealsOut: number;
  pages: { tripId: string; title: string; city: string; startDate: string; endDate: string; stamps: PassportStamp[] }[];
}

/** Every place you've been to on your trips. Stamps come from ticking stops off on Today. */
export function usePassportQuery() {
  const today = todayYmd();
  return useQuery({
    queryKey: ["passport", today],
    queryFn: async (): Promise<Passport> => (await api.get("/passport", { params: { today } })).data.data.passport,
  });
}
