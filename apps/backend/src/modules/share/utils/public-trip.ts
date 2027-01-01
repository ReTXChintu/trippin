import type { Itinerary, ItineraryDay, ItineraryStop } from "@/modules/itinerary/types";
import type { Trip } from "@/modules/trips/types/trip.types";

/**
 * A trip as anyone holding its public link may see it: where, when and how, and the names of the stays.
 * Everything else belongs to the people on the trip (who they are, booking numbers, prices, notes, the
 * packing list), so fields are named here one by one: a new one on Trip stays private until added.
 */
export function toPublicTrip(trip: Trip): Trip {
  return {
    id: trip.id,
    userId: "",
    memberIds: [],
    viewerIds: [],
    placeVotes: {},
    title: trip.title,
    destinationCity: trip.destinationCity,
    destinationState: trip.destinationState,
    destinationCountry: trip.destinationCountry,
    startDate: trip.startDate,
    endDate: trip.endDate,
    arrivalTime: trip.arrivalTime,
    departureTime: trip.departureTime,
    hotelName: trip.hotelName,
    hotelAddress: trip.hotelAddress,
    hotelCoordinates: trip.hotelCoordinates,
    legs: trip.legs.map((leg) => ({
      ...leg,
      stays: leg.stays?.map((stay) => ({
        id: stay.id,
        name: stay.name,
        address: stay.address,
        coordinates: stay.coordinates,
        googlePlaceId: stay.googlePlaceId,
        checkInDate: stay.checkInDate,
        checkOutDate: stay.checkOutDate,
        checkInTime: stay.checkInTime,
        checkOutTime: stay.checkOutTime,
        rating: stay.rating,
      })),
    })),
    transfers: trip.transfers,
    dailyStartTime: trip.dailyStartTime,
    dailyEndTime: trip.dailyEndTime,
    useFlexibleSchedule: trip.useFlexibleSchedule,
    transportationMode: trip.transportationMode,
    travelStyle: trip.travelStyle,
    currency: trip.currency,
    bookings: [],
    checklist: [],
    interests: trip.interests,
    mustVisitPlaces: [],
    excludedPlaces: [],
    discoveryPoolIds: [],
    foodPoolIds: [],
    marketPoolIds: [],
    destinationBrief: trip.destinationBrief,
    vehicleRentalSuggestions: [],
    status: trip.status,
    isPublic: trip.isPublic,
    publicSlug: trip.publicSlug,
    links: {},
    createdAt: trip.createdAt,
    updatedAt: trip.updatedAt,
  };
}

const publicStop = ({ notes: _notes, cost: _cost, status: _status, ...stop }: ItineraryStop): ItineraryStop => stop;
const publicDay = (day: ItineraryDay): ItineraryDay => ({ ...day, stops: day.stops.map(publicStop) });

/** The plan for the public page: the days, without the crew's notes, costs and progress, or plans still being weighed. */
export function toPublicItinerary(itinerary: Itinerary): Itinerary {
  return {
    id: itinerary.id,
    tripId: itinerary.tripId,
    userId: "",
    days: itinerary.days.map(publicDay),
    optionalPlaces: [],
    aiCandidates: [],
    summary: itinerary.summary,
    summaryGeneratedAt: itinerary.summaryGeneratedAt,
    generatedAt: itinerary.generatedAt,
    updatedAt: itinerary.updatedAt,
    historyCount: 0,
  };
}
