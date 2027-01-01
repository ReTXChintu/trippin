import { AlertDialog, AlertDialogBody, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogOverlay, Button } from "@chakra-ui/react";
import { useRef } from "react";
import { Disc } from "./kit";

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isLoading?: boolean;
  isDestructive?: boolean;
}

/** Asks before something that can’t be undone. */
export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Yes",
  cancelLabel = "Cancel",
  isLoading = false,
  isDestructive = false,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog isOpen={isOpen} leastDestructiveRef={cancelRef} onClose={onClose} isCentered>
      <AlertDialogOverlay>
        <AlertDialogContent mx={4} maxW="400px">
          <AlertDialogHeader display="flex" alignItems="center" gap={3} fontSize="20px">
            <Disc icon={isDestructive ? "warn" : "chat"} size={44} bg={isDestructive ? "critSoft" : "acSoft"} color={isDestructive ? "crit" : "ac"} />
            {title}
          </AlertDialogHeader>
          <AlertDialogBody fontSize="15px" lineHeight="22px" color="tx2">
            {description}
          </AlertDialogBody>
          <AlertDialogFooter>
            <Button ref={cancelRef} onClick={onClose} variant="ghost" size="lg">
              {cancelLabel}
            </Button>
            <Button variant={isDestructive ? "danger" : "primary"} onClick={onConfirm} isLoading={isLoading} size="lg">
              {confirmLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialogOverlay>
    </AlertDialog>
  );
}
