import { Box, Flex, Modal, ModalContent, ModalOverlay } from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconBtn } from "@/components/ui/kit";

/** A place's photos in a row; press one to see it big. */
export function PhotoRow({ photos, name }: { photos: string[]; name: string }) {
  const [at, setAt] = useState<number | null>(null);
  if (photos.length === 0) return null;
  return (
    <>
      <Flex gap="8px" overflowX="auto" mx="-16px" px="16px" sx={{ scrollbarWidth: "none" }}>
        {photos.map((src, i) => (
          <Box key={src} as="button" type="button" aria-label={`Photo ${i + 1} of ${photos.length} of ${name}`} onClick={() => setAt(i)} flexShrink={0} w="132px" h="96px" borderRadius="14px" overflow="hidden" bg="sunk" _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "2px" }}>
            <Box as="img" src={src} alt="" loading="lazy" w="full" h="full" objectFit="cover" />
          </Box>
        ))}
      </Flex>
      {at !== null && <BigPhotos photos={photos} name={name} at={at} onAt={setAt} onClose={() => setAt(null)} />}
    </>
  );
}

function BigPhotos({ photos, name, at, onAt, onClose }: { photos: string[]; name: string; at: number; onAt: (i: number) => void; onClose: () => void }) {
  const from = useRef<number | null>(null);
  const go = useCallback((by: number) => onAt((at + by + photos.length) % photos.length), [at, photos.length, onAt]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go]);
  const light = { color: "#fff", bg: "rgba(0,0,0,.5)", _hover: { bg: "rgba(0,0,0,.75)" } };
  return (
    <Modal isOpen onClose={onClose} size="full" motionPreset="none">
      <ModalOverlay bg="rgba(0,0,0,.92)" />
      <ModalContent
        bg="transparent"
        borderRadius={0}
        boxShadow="none"
        aria-label={`Photos of ${name}`}
        onPointerDown={(e) => (from.current = e.clientX)}
        onPointerUp={(e) => {
          const moved = from.current === null ? 0 : e.clientX - from.current;
          from.current = null;
          if (Math.abs(moved) > 50) go(moved < 0 ? 1 : -1);
        }}
      >
        <Box as="img" src={photos[at]} alt={`${name}, photo ${at + 1}`} draggable={false} position="absolute" inset={0} m="auto" maxW="100%" maxH="100dvh" objectFit="contain" />
        <IconBtn icon="close" label="Close photos" onClick={onClose} position="absolute" top="16px" right="16px" {...light} />
        {photos.length > 1 && (
          <>
            <IconBtn icon="back" label="Photo before" onClick={() => go(-1)} position="absolute" left="12px" top="50%" {...light} />
            <IconBtn icon="next" label="Next photo" onClick={() => go(1)} position="absolute" right="12px" top="50%" {...light} />
            <Box position="absolute" bottom="20px" left={0} right={0} textAlign="center" color="#fff" fontWeight={700} className="num" aria-live="polite">
              {at + 1} of {photos.length}
            </Box>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
