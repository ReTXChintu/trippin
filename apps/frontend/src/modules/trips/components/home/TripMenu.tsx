import { Menu, MenuButton, MenuDivider, MenuItem, MenuList, Portal } from "@chakra-ui/react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { TIcon } from "@/components/ui/icons";
import { IconBtn } from "@/components/ui/kit";
import { publicLink, useTripActions } from "@/modules/trips/hooks/useTripActions";
import type { Trip } from "@/modules/trips/types/trip.types";

/** What you can do to a trip without opening it. */
export function TripMenu({ trip, isOwner }: { trip: Trip; isOwner: boolean }) {
  const act = useTripActions(trip);
  const [sure, setSure] = useState<"leave" | "delete" | null>(null);
  return (
    <>
      <Menu placement="bottom-end" isLazy>
        <MenuButton as={IconBtn} icon="more" label={`More for ${trip.title}`} bg="sf" isLoading={Boolean(act.doing)} />
        <Portal>
          <MenuList zIndex="popover">
            <MenuItem icon={<TIcon name="link" size={18} />} onClick={() => void act.copyLink()}>
              {trip.isPublic ? "Copy the public link" : "Make a public link"}
            </MenuItem>
            {trip.isPublic && trip.publicSlug && (
              <>
                <MenuItem as="a" href={publicLink(trip.publicSlug)} target="_blank" rel="noreferrer" icon={<TIcon name="eye" size={18} />}>
                  See the public page
                </MenuItem>
                <MenuItem icon={<TIcon name="close" size={18} />} onClick={() => void act.stopSharing()}>
                  Turn the link off
                </MenuItem>
              </>
            )}
            <MenuItem icon={<TIcon name="plus" size={18} />} onClick={() => void act.duplicate()}>
              Make a copy
            </MenuItem>
            {trip.status !== "archived" && (
              <MenuItem icon={<TIcon name="save" size={18} />} onClick={() => void act.archive()}>
                Put it away
              </MenuItem>
            )}
            <MenuDivider />
            <MenuItem color="crit" icon={<TIcon name={isOwner ? "trash" : "back"} size={18} />} onClick={() => setSure(isOwner ? "delete" : "leave")}>
              {isOwner ? "Delete the trip" : "Leave the trip"}
            </MenuItem>
          </MenuList>
        </Portal>
      </Menu>
      <ConfirmDialog
        isOpen={sure !== null}
        onClose={() => setSure(null)}
        onConfirm={() => void (sure === "delete" ? act.remove() : act.leave()).then(() => setSure(null))}
        title={sure === "delete" ? `Delete ${trip.title}?` : `Leave ${trip.title}?`}
        description={sure === "delete" ? "The plan, the places and everything booked in it go for everyone. This can’t be undone." : "You won’t see this trip any more. Someone on it can invite you again."}
        confirmLabel={sure === "delete" ? "Delete" : "Leave"}
        cancelLabel="Keep it"
        isDestructive
        isLoading={Boolean(act.doing)}
      />
    </>
  );
}
