/** Directions in Google Maps, in a new tab. */
export function mapsUrl(at: { lat: number; lng: number }, _name?: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${at.lat},${at.lng}`;
}
