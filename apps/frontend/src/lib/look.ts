import { create } from "zustand";

/** How the app looks. The same three as on the phone; each person picks their own. */
export type Look = "pop" | "night" | "clean";

export const LOOKS: { id: Look; name: string; text: string }[] = [
  { id: "pop", name: "Pop", text: "Bright and bouncy" },
  { id: "night", name: "Night", text: "Dark and quiet" },
  { id: "clean", name: "Clean", text: "White and crisp" },
];

/** Also read by the script in index.html, which sets the look before the first paint. */
const KEY = "trippin.look";
/** The browser's own bars take the look's page colour. */
const BAR: Record<Look, string> = { pop: "#F1FAF6", night: "#0C1519", clean: "#FFFFFF" };

function saved(): Look {
  try {
    const v = localStorage.getItem(KEY);
    return LOOKS.some((l) => l.id === v) ? (v as Look) : "pop";
  } catch {
    return "pop";
  }
}

function apply(look: Look) {
  document.documentElement.dataset.look = look;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[look]);
}

interface LookState {
  look: Look;
  setLook: (look: Look) => void;
}

export const useLook = create<LookState>((set) => ({
  look: saved(),
  setLook: (look) => {
    apply(look);
    try {
      localStorage.setItem(KEY, look);
    } catch {
      // storage unavailable: the look just isn't remembered
    }
    set({ look });
  },
}));

apply(useLook.getState().look);
