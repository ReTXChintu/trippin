import type { DndContextProps } from "@dnd-kit/core";

/** What a screen reader hears while something is dragged: names, never ids. */
export function dragWords(nameOf: (id: string) => string | undefined): NonNullable<DndContextProps["accessibility"]> {
  const name = (id: string | number) => nameOf(String(id)) ?? "It";
  const near = (id: string | number | undefined) => (id === undefined ? undefined : nameOf(String(id)));
  return {
    screenReaderInstructions: { draggable: "Press space to pick it up, the arrow keys to move it, space again to drop it, and escape to leave it where it was." },
    announcements: {
      onDragStart: ({ active }) => `Picked up ${name(active.id)}.`,
      onDragOver: ({ active, over }) => {
        const by = near(over?.id);
        return by && over?.id !== active.id ? `${name(active.id)} is by ${by}.` : undefined;
      },
      onDragEnd: ({ active }) => `Dropped ${name(active.id)}.`,
      onDragCancel: ({ active }) => `${name(active.id)} stays where it was.`,
    },
  };
}
