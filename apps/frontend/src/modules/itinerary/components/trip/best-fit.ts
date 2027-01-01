import type { DayFit, IdeaFit } from "@/modules/itinerary/types";

/** The best day a place would go on, if any can take it. */
export const bestFit = (idea: IdeaFit): DayFit | undefined => idea.fits.find((f) => f.verdict !== "no");
