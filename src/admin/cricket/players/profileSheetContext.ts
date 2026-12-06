import { createContext, useContext } from "react";

// Closes the player profile sheet around what's inside it (null outside
// one): a link in it to another page closes the sheet first, or it would
// stay open over that page.
export const CloseProfileSheetContext = createContext<(() => void) | null>(null);

export const useCloseProfileSheet = () => useContext(CloseProfileSheetContext);
