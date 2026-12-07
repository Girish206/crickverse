import { Capacitor, registerPlugin } from "@capacitor/core";

// Running inside the Android app (Capacitor) rather than a browser. The app
// loads this same build from the phone (https://localhost), so anything
// that relies on the page's own address being app.runmitra.in is switched here.
export const isNativeApp = Capacitor.isNativePlatform();

// The API. The website calls it on its own address (/api, which Vercel and
// the dev server forward); the app has no such forwarding, so it calls the
// API directly: VITE_API_URL from .env.production (api.runmitra.in) or, for a
// dev build, .env.development (dev-api.runmitra.in).
export const API_BASE = isNativeApp
  ? import.meta.env.VITE_API_URL || "https://api.runmitra.in/api"
  : "/api";

// Where links people share or scan (match pages, team joins, player QR
// codes) should open: the web app, app.runmitra.in (runmitra.in itself is
// the website, which sends old links on here). In a browser that's the
// page's own address, so a test deploy shares its own links.
const SITE_URL = import.meta.env.VITE_SITE_URL || "https://app.runmitra.in";
export const siteOrigin = () => (isNativeApp ? SITE_URL : window.location.origin);

// The API names the newest web app build on every reply (X-App-Build). In
// the app, api/client passes it on as this event and app-shell/liveUpdate
// fetches the update when it's newer than the running copy.
export const LATEST_BUILD_EVENT = "runmitra:latest-build";

export function noticeLatestBuild(headers: unknown) {
  if (!isNativeApp || !headers || typeof headers !== "object") return;
  const version = (headers as Record<string, unknown>)["x-app-build"];
  if (typeof version === "string") window.dispatchEvent(new CustomEvent(LATEST_BUILD_EVENT, { detail: version }));
}

// Uploaded pictures come back as "/api/files/<id>", which the website
// serves on its own address. In the app that address is the phone, so they
// are pointed at the API. Walks the whole response; only in the app.
const FILE_PATH = /^\/api\/files\//;

export function withAbsoluteFileUrls<T>(data: T): T {
  if (!isNativeApp) return data;
  const walk = (value: unknown): unknown => {
    if (typeof value === "string") return FILE_PATH.test(value) ? new URL(value, API_BASE).toString() : value;
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)]));
    }
    return value;
  };
  return walk(data) as T;
}

// In the app: saves a picture to the phone's Pictures/RunMitra (the gallery),
// through the app's own plugin (AppWindowPlugin.java). Rejects on an older
// APK without it, or on Android 9 and below; callers then share it instead.
const ImageSaver = registerPlugin<{
  saveImage(options: { data: string; fileName: string; mimeType: string }): Promise<{ uri: string }>;
}>("AppWindow");

export async function saveImageToPhone(blob: Blob, fileName: string) {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  await ImageSaver.saveImage({ data, fileName, mimeType: blob.type || "image/png" });
}
