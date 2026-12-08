import { useSyncExternalStore } from "react";

// Whether the connection is keeping up. Every request (apiClient's
// interceptors call track / settle) that is still out after SLOW_MS marks it
// slow until the last such one is back, so the app can say "please wait"
// instead of looking stuck. The live follow's long wait and uploads are
// meant to take a while: client.ts leaves them out.

const SLOW_MS = 3_000;

let slowCount = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

// Starts watching one request; returns what to call when it's back.
export function trackRequest() {
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    slowCount += 1;
    if (slowCount === 1) notify();
  }, SLOW_MS);
  // Safe to call more than once (a request sent again after a refresh).
  return () => {
    clearTimeout(timer);
    if (!slow) return;
    slow = false;
    slowCount -= 1;
    if (slowCount === 0) notify();
  };
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
}

export type NetworkState = "ok" | "slow" | "offline";

const current = (): NetworkState => (!navigator.onLine ? "offline" : slowCount > 0 ? "slow" : "ok");

export function useNetworkState() {
  return useSyncExternalStore(subscribe, current, () => "ok" as NetworkState);
}
