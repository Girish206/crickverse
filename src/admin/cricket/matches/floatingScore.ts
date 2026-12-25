// The pinned score outside the app (Android): while a score is pinned,
// leaving the app shrinks it into a small window that floats over other apps
// (picture-in-picture: android/app/src/main/java/in/runmitra/app/ScoreWindowPlugin.java),
// and the page shows only the score card in it. Closing that window with its
// ✕ unpins the score, as the card's own ✕ does.

import { useSyncExternalStore } from "react";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { setPinnedMatch } from "./pinnedMatch";

const ScoreWindow = registerPlugin<{
  setFloating(options: { on: boolean }): Promise<void>;
  addListener(
    event: "change",
    listener: (event: { floating: boolean; closed: boolean }) => void,
  ): Promise<PluginListenerHandle>;
}>("ScoreWindow");

// An app from before the plugin (the web part updates on its own, the APK
// doesn't) reports it missing: there the score stays in the app.
export const canFloatScore = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("ScoreWindow");

let floating = false;
const listeners = new Set<() => void>();

if (canFloatScore()) {
  void ScoreWindow.addListener("change", (event) => {
    if (event.closed) setPinnedMatch(null);
    if (event.floating === floating) return;
    floating = event.floating;
    listeners.forEach((fn) => fn());
  });
}

// Whether leaving the app now floats the score: on while a pinned match's
// card is up (PinnedScore.tsx).
export function setScoreFloats(on: boolean) {
  if (canFloatScore()) void ScoreWindow.setFloating({ on }).catch(() => undefined);
}

// Whether the app is in that window now.
export function useFloatingScore() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => floating,
    () => false,
  );
}
