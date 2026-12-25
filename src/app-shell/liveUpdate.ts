import { App } from "@capacitor/app";
import { CapacitorUpdater, type BundleInfo } from "@capgo/capacitor-updater";
import { LATEST_BUILD_EVENT, siteOrigin } from "./platform";
import { markJustUpdated, offerUpdate, sayIfJustUpdated } from "./updateTiming";

// Live updates for the Android app. The app carries its own copy of the
// website, so a deploy wouldn't reach it until a new app release. Instead,
// every website build also publishes that copy as a zip, with
// app-update/latest.json naming the newest one (scripts/pack-app-update.mjs).
// If a new copy fails to start, the plugin goes back to the last one that
// worked.
//
// On opening, the check runs before the app draws anything (main.tsx waits
// on updateBeforeStart), but only while the launch splash (index.html) is
// playing anyway: it never stays up longer for this. A newer copy that's
// ready before the splash ends is switched to straight away, so the app opens
// once, on the new build, instead of opening and then reloading. One that
// takes longer carries on downloading while the app opens on this copy, and
// is then offered ("Update available", as on the website): it's switched to
// only when they tap Update, so nothing they're doing is lost. Otherwise the
// next opening finds it already downloaded and starts on it.
//
// Later, it checks on coming back to the front, and whenever an API reply
// says a newer build is out (the X-App-Build header, see platform.ts). No
// timer: a phone only asks for latest.json when there's something to get.
//
// Only web code changes this way. A change to the app itself (a new plugin,
// Android settings) still needs a new release in the Play Store.

// This build's version (vite.config.ts), "1.0.<seconds since 1970>".
declare const __APP_BUILD__: string;

// An API reply says there's a newer build: check, but not more often than
// this while it's still there (a download that keeps failing would otherwise
// be retried on every reply).
const RETRY_AFTER_MS = 30_000;

// When index.html's splash starts to fade (its cvSplashOut, from the page's
// start; sooner with reduced motion, when it's simply removed).
const SPLASH_FADE_MS = 3_100;
const SPLASH_REDUCED_MS = 1_200;

// How long opening the app can wait for an update: until the splash starts
// to fade, or is tapped away. No splash (it shows once a session), no wait.
function splashGone(): { ms: number; early: Promise<void> } {
  const splash = document.getElementById("cv-splash");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ms = splash ? Math.max(0, (reduced ? SPLASH_REDUCED_MS : SPLASH_FADE_MS) - performance.now()) : 0;
  const early = new Promise<void>((resolve) => splash?.addEventListener("click", () => resolve(), { once: true }));
  return { ms, early };
}

// The number that orders builds: the last part of "1.0.<seconds>".
const buildNumber = (version: string) => Number(version.split(".").pop()) || 0;

type Latest = { version: string; url: string; checksum: string };

let checking: Promise<BundleInfo | null> | null = null;
let applying = false;
let lastNoticeCheck = 0;
// The newest copy offered so far: an API reply naming it again needn't check.
let offeredVersion = "";

// The newest build, if it's newer than this one.
async function findNewer(): Promise<Latest | null> {
  const response = await fetch(`${siteOrigin()}/app-update/latest.json`, { cache: "no-store" });
  if (!response.ok) return null;
  const latest = (await response.json()) as Partial<Latest>;
  // The updater won't download without the zip's SHA-256.
  if (!latest.version || !latest.url || !latest.checksum) return null;
  // Only ever forward, never back to an older build.
  if (buildNumber(latest.version) <= buildNumber(__APP_BUILD__)) return null;
  return latest as Latest;
}

// Checks, and downloads a newer copy (or finds it from an earlier check).
// One at a time: a check already under way is shared.
function fetchNewer(): Promise<BundleInfo | null> {
  if (applying || !navigator.onLine) return Promise.resolve(null);
  checking ??= (async () => {
    try {
      const latest = await findNewer();
      if (!latest) return null;
      const { bundles } = await CapacitorUpdater.list();
      const ready = bundles.find((b) => b.version === latest.version && b.status !== "error");
      if (ready) return ready;
      return await CapacitorUpdater.download({
        url: new URL(latest.url, siteOrigin()).toString(),
        version: latest.version,
        checksum: latest.checksum,
      });
    } catch {
      // Offline, the server mid-deploy, or a failed download: the next check
      // tries again.
      return null;
    } finally {
      checking = null;
    }
  })();
  return checking;
}

// Offers the copy, and switches to it when they tap Update. Not the
// plugin's next(): it switches as soon as the app goes to the background, so
// coming back would land on a reload. If the app is closed first, the next
// start finds this copy already downloaded.
function offerBundle(bundle: BundleInfo | null) {
  if (!bundle || applying) return;
  offeredVersion = bundle.version;
  offerUpdate(async () => {
    applying = true;
    try {
      await CapacitorUpdater.set({ id: bundle.id });
    } catch (error) {
      applying = false;
      throw error;
    }
  });
}

async function checkForUpdate() {
  offerBundle(await fetchNewer());
}

// Before the app first draws: resolves when it should open on this copy. If
// a newer one is ready while the splash still plays it switches to it
// instead (the page reloads into it, so this never resolves).
export async function updateBeforeStart(): Promise<void> {
  // This copy started fine; without this the plugin would go back to the
  // previous one (within capacitor.config's appReadyTimeout).
  await CapacitorUpdater.notifyAppReady().catch(() => {});
  // A test build (npm run android:*:dev, on the dev API) must not swap itself
  // for the live app's build.
  if (import.meta.env.MODE !== "production") return;

  const splash = splashGone();
  const download = fetchNewer();
  const timeUp = new Promise<"late">((resolve) => {
    window.setTimeout(() => resolve("late"), splash.ms);
    void splash.early.then(() => resolve("late"));
  });
  const bundle = await Promise.race([download, timeUp]);
  if (bundle === "late") {
    // Still downloading: the app opens now, and offers it once it's done.
    void download.then(offerBundle);
    return;
  }
  if (!bundle) return;

  applying = true;
  markJustUpdated();
  try {
    await CapacitorUpdater.set({ id: bundle.id });
    // set() reloads into the new copy; should it not, open this one after all.
    await new Promise((resolve) => window.setTimeout(resolve, 1_000));
  } catch {
    // Couldn't switch: open on this copy.
  }
  markJustUpdated(false);
  applying = false;
}

export function setupLiveUpdates() {
  sayIfJustUpdated();
  if (import.meta.env.MODE !== "production") return;
  // Opening already checked (updateBeforeStart).
  void App.addListener("appStateChange", ({ isActive }) => {
    if (isActive) void checkForUpdate();
  });
  window.addEventListener(LATEST_BUILD_EVENT, (event) => {
    const version = (event as CustomEvent<string>).detail;
    if (buildNumber(version) <= buildNumber(__APP_BUILD__)) return;
    if (offeredVersion && buildNumber(version) <= buildNumber(offeredVersion)) return;
    if (Date.now() - lastNoticeCheck < RETRY_AFTER_MS) return;
    lastNoticeCheck = Date.now();
    void checkForUpdate();
  });
}
