import { createContext, useContext } from "react";

/** True inside a side panel: pages there stay one column wide, however wide the screen is. */
export const NarrowContext = createContext(false);
export const useNarrow = (): boolean => useContext(NarrowContext);
