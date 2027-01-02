import { create } from "zustand";

/** What a question is about, when it is asked from a place or a day. */
export interface AskAbout {
  name: string;
  placeId?: string;
  day?: number;
}

interface AskState {
  open: boolean;
  about: AskAbout | null;
  /** Half-typed questions stay when the chat closes or moves. */
  draft: string;
  /** The open side sheet: the chat goes inside it, or the sheet would keep the keyboard to itself. */
  sheet: { el: HTMLElement; width: number } | null;
  show: (about?: AskAbout | null) => void;
  hide: () => void;
  setAbout: (about: AskAbout | null) => void;
  setDraft: (draft: string) => void;
  setSheet: (sheet: AskState["sheet"]) => void;
}

export const useAsk = create<AskState>((set) => ({
  open: false,
  about: null,
  draft: "",
  sheet: null,
  show: (about) => set((s) => ({ open: true, about: about === undefined ? s.about : about })),
  hide: () => set({ open: false }),
  setAbout: (about) => set({ about }),
  setDraft: (draft) => set({ draft }),
  setSheet: (sheet) => set({ sheet }),
}));
