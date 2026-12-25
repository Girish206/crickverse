import { useEffect, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { AppUpdate, AppUpdateAvailability } from "@capawesome/capacitor-app-update";
import { BottomSheet } from "../admin/cricket/BottomSheet";
import { Button } from "../admin/components/Button";
import { siteOrigin } from "./platform";
import { isBusy } from "./updateTiming";

// "Update available" for the Android app: a new release on the Play Store.
// Live updates bring new web code on their own, but a change to the app
// itself (a new native feature) only arrives through the Play Store, so this
// asks people to update there.
//
// From the release after 1.2 (3) the app has Google Play's in-app updates (the AppUpdate plugin):
// Play itself says whether there's a newer release, and Update opens Play's
// own update screen over the app. Installs from before that, and ones
// Play doesn't know (a test build), go by public/app-release.json on the
// website instead, and Update opens RunMitra's Play Store page. Raise that
// file's versionCode (and versionName, notes) only once the release is live
// on the Play Store, so nobody is sent to an update they can't get yet. Its
// notes are shown for Play's update too, when the version codes match.

interface Release {
  versionCode: number;
  versionName?: string;
  notes?: string[];
  // Play's update screen can be used (otherwise the store page opens).
  inApp?: boolean;
}

const STORE_URL = "https://play.google.com/store/apps/details?id=in.runmitra.app";
// "Later" hides it (per release) until the app is next opened: session storage
// lasts through a live update's reload and a trip to the background, and is
// gone once the app is closed.
const snoozeKey = (code: number) => `runmitra.storeUpdate.snoozed.${code}`;

function isSnoozed(code: number) {
  try {
    return sessionStorage.getItem(snoozeKey(code)) !== null;
  } catch {
    return false;
  }
}

function snooze(code: number) {
  try {
    sessionStorage.setItem(snoozeKey(code), "1");
  } catch {
    // Without storage it just asks again next time.
  }
}

const hasInAppUpdates = () => Capacitor.isPluginAvailable("AppUpdate");

async function listedRelease(): Promise<Release | null> {
  const response = await fetch(`${siteOrigin()}/app-release.json`, { cache: "no-store" });
  return response.ok ? ((await response.json()) as Release) : null;
}

// What Play says. Null when there's nothing newer; throws when Play can't
// tell (an install that didn't come from the Play Store).
async function releaseFromPlay(): Promise<Release | null> {
  const info = await AppUpdate.getAppUpdateInfo();
  if (info.updateAvailability !== AppUpdateAvailability.UPDATE_AVAILABLE) return null;
  const versionCode = Number(info.availableVersionCode) || 0;
  const listed = await listedRelease().catch(() => null);
  const release = listed?.versionCode === versionCode ? listed : { versionCode };
  return { ...release, inApp: info.immediateUpdateAllowed === true };
}

async function releaseFromSite(): Promise<Release | null> {
  const [info, release] = await Promise.all([App.getInfo(), listedRelease()]);
  const installed = Number(info.build) || 0;
  if (!release?.versionCode || release.versionCode <= installed) return null;
  return release;
}

async function newerRelease(): Promise<Release | null> {
  let release: Release | null;
  if (hasInAppUpdates()) {
    try {
      release = await releaseFromPlay();
    } catch {
      release = await releaseFromSite();
    }
  } else {
    release = await releaseFromSite();
  }
  return release && !isSnoozed(release.versionCode) ? release : null;
}

function openStorePage() {
  if (hasInAppUpdates()) {
    void AppUpdate.openAppStore().catch(() => {
      window.location.href = STORE_URL;
    });
    return;
  }
  // Not this app's address, so the app hands it to Android: the Play Store
  // opens on RunMitra's page.
  window.location.href = STORE_URL;
}

export function StoreUpdatePrompt() {
  const [release, setRelease] = useState<Release | null>(null);

  useEffect(() => {
    let cancelled = false;
    let wait = 0;
    const check = () => {
      void newerRelease()
        .then((found) => {
          if (cancelled || !found) return;
          // Not while scoring or over an open form; once they're done.
          const show = () => {
            if (cancelled) return;
            if (isBusy()) wait = window.setTimeout(show, 3_000);
            else setRelease(found);
          };
          show();
        })
        .catch(() => {
          // Offline or the site unreachable: ask next time.
        });
    };
    check();
    // Coming back to the app (say, days later) checks again.
    const listener = App.addListener("appStateChange", ({ isActive }) => {
      if (isActive) check();
    });
    return () => {
      cancelled = true;
      window.clearTimeout(wait);
      void listener.then((l) => l.remove());
    };
  }, []);

  if (!release) return null;

  const later = () => {
    snooze(release.versionCode);
    setRelease(null);
  };
  const update = () => {
    snooze(release.versionCode);
    setRelease(null);
    // Play's update screen: it downloads and installs, then restarts the
    // app. Backing out of it is the same as Later.
    if (release.inApp) {
      void AppUpdate.performImmediateUpdate().catch(() => openStorePage());
      return;
    }
    openStorePage();
  };

  return (
    <BottomSheet
      title="Update available"
      icon="fa-brands fa-google-play"
      onClose={later}
      footer={
        <div className="d-flex gap-2">
          <Button variant="outline" className="flex-fill" onClick={later}>
            Later
          </Button>
          <Button className="flex-fill" onClick={update}>
            <i className="fa-solid fa-download" aria-hidden="true"></i> Update
          </Button>
        </div>
      }
    >
      <p className="cricket-sheet-context">
        {release.versionName ? `RunMitra ${release.versionName} is on the Play Store` : "A new RunMitra is on the Play Store"}
      </p>
      {release.notes?.length ? (
        <>
          <p className="mb-2">What's new:</p>
          <ul className="mb-0 ps-3">
            {release.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mb-0">Update RunMitra from the Play Store to get the latest features and fixes.</p>
      )}
    </BottomSheet>
  );
}
