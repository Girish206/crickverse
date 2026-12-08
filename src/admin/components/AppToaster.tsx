import "./AppToaster.css";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { useIsAdminDark } from "../useAdminTheme";
import { NetworkNotice } from "./NetworkNotice";

// Mounted once in main.tsx. Toasts look and behave like a phone's own
// snackbars (AppToaster.css): centred at the top, full width on a phone
// clear of the status bar, swiped away up or sideways, a few seconds each,
// and a short buzz when something went wrong. With it, the slow / no
// connection strip.
export function AppToaster() {
  const isDark = useIsAdminDark();
  useBuzzOnErrors();
  return (
    <>
      <Toaster
        position="top-center"
        theme={isDark ? "dark" : "light"}
        duration={3500}
        visibleToasts={3}
        gap={8}
        swipeDirections={["top", "left", "right"]}
        offset={{ top: 16 }}
        mobileOffset={{ top: "calc(env(safe-area-inset-top) + 10px)", left: 12, right: 12 }}
      />
      <NetworkNotice />
    </>
  );
}

// A short buzz as an error toast appears (phones that can), as native apps
// do: Sonner has no hook for it, so watch for one being added.
function useBuzzOnErrors() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.vibrate) return;
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLElement && node.matches('[data-sonner-toast][data-type="error"]')) {
            navigator.vibrate(40);
            return;
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
}
