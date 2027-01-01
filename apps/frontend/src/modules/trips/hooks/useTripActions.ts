import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { useSay } from "@/components/ui/say";
import { getApiErrorMessage } from "@/lib/api";
import { useArchiveTrip, useDeleteTrip, useDuplicateTrip, useLeaveTrip, useShareTrip, useUnshareTrip } from "@/modules/trips/hooks/useTrips";
import type { Trip } from "@/modules/trips/types/trip.types";

export type TripDeed = "link" | "unshare" | "duplicate" | "archive" | "leave" | "delete";

export const publicLink = (slug: string): string => `${window.location.origin}/share/${slug}`;

/** What you can do to a trip as a whole, from its own page or from the list of trips. */
export function useTripActions(trip: Pick<Trip, "id" | "title" | "isPublic" | "publicSlug">) {
  const say = useSay();
  const navigate = useNavigate();
  const [doing, setDoing] = useState<TripDeed | null>(null);
  const share = useShareTrip(trip.id);
  const unshare = useUnshareTrip(trip.id);
  const duplicate = useDuplicateTrip();
  const archive = useArchiveTrip();
  const leave = useLeaveTrip();
  const remove = useDeleteTrip();

  const run = async (deed: TripDeed, work: () => Promise<string>) => {
    setDoing(deed);
    try {
      say(await work());
      return true;
    } catch (err) {
      say(getApiErrorMessage(err), { tone: "bad" });
      return false;
    } finally {
      setDoing(null);
    }
  };

  return {
    doing,
    copyLink: () =>
      run("link", async () => {
        const slug = trip.isPublic && trip.publicSlug ? trip.publicSlug : (await share.mutateAsync()).trip.publicSlug;
        if (!slug) throw new Error("Couldn’t make a link. Try again");
        try {
          await navigator.clipboard.writeText(publicLink(slug));
          return "Link copied. Anyone with it can see the plan";
        } catch {
          return `Anyone can see the plan at ${publicLink(slug)}`;
        }
      }),
    stopSharing: () =>
      run("unshare", async () => {
        await unshare.mutateAsync();
        return "The link is off";
      }),
    duplicate: () =>
      run("duplicate", async () => {
        const { trip: copy } = await duplicate.mutateAsync(trip.id);
        navigate(`/trips/${copy.id}`);
        return "Here’s your copy";
      }),
    archive: () =>
      run("archive", async () => {
        await archive.mutateAsync(trip.id);
        return `${trip.title} is put away`;
      }),
    leave: () =>
      run("leave", async () => {
        await leave.mutateAsync(trip.id);
        navigate("/trips");
        return `You left ${trip.title}`;
      }),
    remove: () =>
      run("delete", async () => {
        await remove.mutateAsync(trip.id);
        navigate("/trips");
        return `${trip.title} is deleted`;
      }),
  };
}
