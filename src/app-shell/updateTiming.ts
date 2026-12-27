import { createElement } from "react";
import { toast } from "sonner";

// When to switch into a new build, shared by the website (webUpdate.ts) and
// the Android app (liveUpdate.ts). Once the app is open it never switches on
// its own: the reload would lose whatever was being typed or done. A new
// build is offered instead ("Update available"), and switched to when they
// tap Update. Otherwise the next time the app is opened starts on it.

// Set just before switching, so the new build can say it updated.
const UPDATED_KEY = "rm-updated-at";

// Scoring a match: a reload mid-over would interrupt the scorer, so updates
// wait until they leave the screen.
const SCORING = /^\/matches\/[^/]+\/score\/?$/;
// Signing in or up (AdminLoginPage): its steps (the number, name, password,
// the code) live only on the page, so a reload would start them over at the
// first. The first reply from the API (after Next) is often what finds the
// update in the app, so it waits until they're in; updating then reloads
// into the app, still signed in.
const SIGNING_IN = /^\/login\/?$/;

// Mid-task: scoring, signing in, typing, or a sheet/dialog open (it could
// hold unsaved input). Popping something up then would get in the way.
export function isBusy(): boolean {
  if (SCORING.test(window.location.pathname) || SIGNING_IN.test(window.location.pathname)) return true;
  if (document.activeElement?.matches("input, textarea, select, [contenteditable='true']")) return true;
  return document.querySelector('[aria-modal="true"], .swal2-container') !== null;
}

// "Later", or swiping it away, asks again after this long.
const ASK_AGAIN_MS = 10 * 60_000;
const TOAST_ID = "rm-update-ready";

// Switches into the newest build found (a later check's newer one replaces it).
let switchToNew: (() => Promise<void> | void) | null = null;
let shown = false;
let waiting = 0;
let askAgainAt = 0;

// A newer build is ready, and `apply` switches into it (the page reloads).
// Offered once nobody is mid-task, and it stays until they tap Update or
// Later: nothing reloads until they choose to.
export function offerUpdate(apply: () => Promise<void> | void) {
  switchToNew = apply;
  if (shown || waiting || Date.now() < askAgainAt) return;
  show();
}

function show() {
  waiting = 0;
  if (isBusy()) {
    waiting = window.setTimeout(show, 3_000);
    return;
  }
  shown = true;
  const later = () => {
    shown = false;
    askAgainAt = Date.now() + ASK_AGAIN_MS;
  };
  toast("Update available", {
    id: TOAST_ID,
    description: "A new version of RunMitra is ready.",
    icon: createElement("i", { className: "fa-solid fa-circle-arrow-up", "aria-hidden": true }),
    duration: Infinity,
    action: { label: "Update", onClick: () => void update() },
    cancel: { label: "Later", onClick: later },
    onDismiss: later,
  });
}

async function update() {
  shown = false;
  markJustUpdated();
  try {
    await switchToNew?.();
  } catch {
    markJustUpdated(false);
    toast.error("Couldn't update just now. Try again in a moment.");
  }
}

// Just before switching into a new build, so it can say it updated; with
// false, when the switch didn't happen after all.
export function markJustUpdated(on = true) {
  try {
    if (on) localStorage.setItem(UPDATED_KEY, String(Date.now()));
    else localStorage.removeItem(UPDATED_KEY);
  } catch {
    // Only for the "updated" note.
  }
}

// After switching into a new build: a short note that it happened.
export function sayIfJustUpdated() {
  try {
    const at = Number(localStorage.getItem(UPDATED_KEY) || 0);
    if (!at) return;
    localStorage.removeItem(UPDATED_KEY);
    if (Date.now() - at < 60_000) {
      window.setTimeout(() => toast.success("RunMitra updated to the latest version"), 600);
    }
  } catch {
    // No storage: no note.
  }
}
