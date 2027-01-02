/** Where the trip page's panels are: how much of each side they cover. */
export interface AskSpot {
  left: number;
  right: number;
  /** Choosing places: there the places matter more than the map. */
  choosing: boolean;
}

const W = 430;
/** Between the chat and a panel, and between the page's edge and what lies on the map. */
const EDGE = 14;
const SIDE = 24;

/** Where the chat goes. The days are never covered: that is where things are dropped. While planning
 * the map stays in view too, so without room for both the chat lies exactly over the places. */
export function askPlace(width: number, { left, right, choosing }: AskSpot): { right: number; w: number; /** How much more of the map is covered. */ map: number } {
  const gap = width - left - right - EDGE * 2;
  if (gap >= W + 380) return { right: right + EDGE, w: W, map: W + EDGE };
  if (!choosing) return { right: SIDE, w: right - SIDE, map: 0 };
  if (gap >= 344) return { right: right + EDGE, w: Math.min(W, gap), map: 0 };
  return { right: Math.max(SIDE, width - left - EDGE - 360), w: 360, map: 0 };
}
