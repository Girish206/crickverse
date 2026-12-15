import { App } from "@capacitor/app";
import { Clipboard } from "@capacitor/clipboard";
import { registerPlugin, SystemBars, SystemBarsStyle, SystemBarType } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { PushNotifications } from "@capacitor/push-notifications";
import { Share } from "@capacitor/share";
import { toast } from "sonner";
import { getAdminToken } from "../api/client";
import { renewPhonePush } from "../api/hooks/cricket/useCricketPush";
import { router } from "../routes/router";
import { hasNativePush } from "./nativePush";
import { NOTIFICATION_EVENT } from "./notificationEvent";
import { siteOrigin } from "./platform";

// What the Android app adds on top of the website. Loaded only in the app
// (main.tsx), so the website never downloads it. The pages keep using the
// browser's own share / clipboard calls: those are filled in here with the
// phone's, which the app's web view lacks.

// android/app/src/main/java/in/runmitra/app/AppWindowPlugin.java
const AppWindow = registerPlugin<{
  setBackgroundColor(options: { color: string }): Promise<void>;
  // Added in a later APK: older ones reject it (followThemeColor).
  setBarColors(options: { top: string; bottom: string }): Promise<void>;
  setKeepAwake(options: { on: boolean }): Promise<void>;
}>("AppWindow");

// Light text needed on it? (#rrggbb; anything else counts as dark.)
function isDarkColor(color: string) {
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim())?.[1];
  if (!hex) return true;
  const n = parseInt(hex, 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 140;
}

const styleFor = (color: string) => (isDarkColor(color) ? SystemBarsStyle.Dark : SystemBarsStyle.Light);

// Every page sits between the status bar and the navigation buttons
// (MainActivity.java). The strip behind the status bar takes the page's
// theme-color, as Chrome's own bar does on the website, and the one behind
// the navigation buttons its navigation-bar-color (index.html), so each runs
// into the bar it touches; each with icons that read on it. They follow the
// colours as the theme changes (useAdminTheme sets them).
function followThemeColor() {
  const top = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!top) return;
  const bottom = document.querySelector<HTMLMetaElement>('meta[name="navigation-bar-color"]') ?? top;
  // An older APK can't split them: both strips then take the bottom bar's
  // colour, as they did before.
  let split = true;
  const apply = () => {
    const topColor = split ? top.content : bottom.content;
    if (split) {
      AppWindow.setBarColors({ top: topColor, bottom: bottom.content }).catch(() => {
        split = false;
        apply();
      });
    } else {
      void AppWindow.setBackgroundColor({ color: bottom.content });
    }
    void SystemBars.setStyle({ style: styleFor(topColor), bar: SystemBarType.StatusBar });
    void SystemBars.setStyle({ style: styleFor(bottom.content), bar: SystemBarType.NavigationBar });
  };
  apply();
  const observer = new MutationObserver(apply);
  for (const meta of new Set([top, bottom])) observer.observe(meta, { attributes: true, attributeFilter: ["content"] });
}

// The bottom bar's tabs (BottomNav), players' and super admins'. My Profile
// isn't one: it opens as its own screen, with a back arrow.
const MAIN_PAGES = new Set(["/", "/my-matches", "/my-tournaments", "/my-teams", "/dashboard", "/tournaments", "/matches", "/players"]);
// How long a second press has to leave the app.
const EXIT_WINDOW_MS = 2000;
const EXIT_TOAST = "exit-app";

// Android's back button: closes an open sheet, picture or dialog first (as
// Escape does on a computer), then goes back a page. On a main page (or the
// first page) it asks for a second press, within two seconds, to leave the app.
function handleBackButton() {
  let armedAt = 0;
  void App.addListener("backButton", ({ canGoBack }) => {
    if (document.querySelector('[aria-modal="true"], .swal2-container')) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return;
    }
    const path = router.state.location.pathname.replace(/\/+$/, "") || "/";
    if (canGoBack && !MAIN_PAGES.has(path)) {
      window.history.back();
      return;
    }
    if (Date.now() - armedAt < EXIT_WINDOW_MS) {
      toast.dismiss(EXIT_TOAST);
      void App.exitApp();
      return;
    }
    armedAt = Date.now();
    toast("Press back again to exit", { id: EXIT_TOAST, duration: EXIT_WINDOW_MS });
  });
}

// A shared RunMitra link tapped on the phone (AndroidManifest.xml says
// which): opens its page here. The plugin keeps the link that started the app
// until this is listening.
function openLinks() {
  void App.addListener("appUrlOpen", ({ url }) => {
    if (!url.startsWith(`${siteOrigin()}/`)) return;
    void router.navigate(url.slice(siteOrigin().length));
  });
}

// Match notifications (nativePush.ts): tapping one opens its match. While the
// app is on screen Android doesn't show them, so they're a popup here.
function handlePush() {
  if (!hasNativePush()) return;
  const open = (data: unknown) => {
    const url = (data as { url?: string } | undefined)?.url;
    if (url?.startsWith("/")) void router.navigate(url);
  };
  void PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => open(notification.data));
  void PushNotifications.addListener("pushNotificationReceived", ({ title, body, data }) => {
    window.dispatchEvent(new Event(NOTIFICATION_EVENT));
    toast(title ?? "RunMitra", { description: body, duration: 8000, action: { label: "View", onClick: () => open(data) } });
  });
  if (getAdminToken()) renewPhonePush().catch((err) => console.warn("Couldn't renew match notifications", err));
}

function base64Of(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// navigator.share through the phone's share sheet. A file (a share card) is
// saved to the app's cache first, since the sheet shares files by path.
async function share(data: ShareData = {}) {
  const files = await Promise.all(
    (data.files ?? []).map(async (file) => {
      const saved = await Filesystem.writeFile({
        path: `share/${file.name.replace(/[^\w.-]+/g, "-")}`,
        data: await base64Of(file),
        directory: Directory.Cache,
        recursive: true,
      });
      return saved.uri;
    }),
  );
  try {
    await Share.share({
      title: data.title,
      text: data.text,
      url: data.url,
      files: files.length ? files : undefined,
      dialogTitle: data.title,
    });
  } catch (err) {
    // Closing the sheet without picking an app isn't a failure; the pages
    // already ignore the browser's AbortError for that.
    if (/cancel/i.test(err instanceof Error ? err.message : String(err))) {
      throw new DOMException("Share canceled", "AbortError");
    }
    throw err;
  }
}

function fillInShare() {
  Object.defineProperty(navigator, "share", { value: share, configurable: true });
  Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
}

// "Copy link" / "Copy as text": the phone's clipboard, which works without
// the web view's clipboard permission.
function fillInClipboard() {
  const writeText = async (text: string) => {
    await Clipboard.write({ string: text });
  };
  if (navigator.clipboard) Object.defineProperty(navigator.clipboard, "writeText", { value: writeText, configurable: true });
  else Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

// navigator.wakeLock through the window's keep-screen-on flag, which Android
// only honours while the app is showing, so it survives going to the
// background and needs no taking again.
function fillInWakeLock() {
  const request = async () => {
    await AppWindow.setKeepAwake({ on: true });
    const lock = {
      released: false,
      release: async () => {
        lock.released = true;
        await AppWindow.setKeepAwake({ on: false });
      },
    };
    return lock as unknown as WakeLockSentinel;
  };
  Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
}

export function installNativeShell() {
  followThemeColor();
  handleBackButton();
  openLinks();
  handlePush();
  fillInShare();
  fillInClipboard();
  fillInWakeLock();
}
