import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { isNativeApp } from "./platform";

// Match notifications in the Android app, through Firebase (its web view has
// no Web Push). This is the phone's half: its permission and its token. The
// API keeps the token beside the browsers' subscriptions, as "fcm:<token>"
// (runmitra-api: cricket-push.ts).

// Set while notifications are on for this phone: the token the API has.
const TOKEN_KEY = "runmitra_push_token";
// Set once they're switched off by hand, so opening the app doesn't turn them
// back on.
const OFF_KEY = "runmitra_push_off";

// Installs from before this don't have the plugin.
export const hasNativePush = () => isNativeApp && Capacitor.isPluginAvailable("PushNotifications");

export const nativePushToken = () => (hasNativePush() ? localStorage.getItem(TOKEN_KEY) : null);
export const nativePushSwitchedOff = () => localStorage.getItem(OFF_KEY) !== null;
export const setNativePushSwitchedOff = (off: boolean) =>
  off ? localStorage.setItem(OFF_KEY, "1") : localStorage.removeItem(OFF_KEY);
export const rememberNativePushToken = (token: string) => localStorage.setItem(TOKEN_KEY, token);

export const nativePushPermission = async () => (await PushNotifications.checkPermissions()).receive;
export const askNativePushPermission = async () => (await PushNotifications.requestPermissions()).receive;

const REGISTER_TIMEOUT_MS = 20_000;

// The phone's token from Firebase. Rejects if it can't give one (no
// connection, no Google Play services).
export async function getNativePushToken(): Promise<string> {
  // The channel the API names.
  await PushNotifications.createChannel({ id: "matches", name: "Match notifications", importance: 4 });
  let settle: { resolve: (token: string) => void; reject: (error: Error) => void };
  const token = new Promise<string>((resolve, reject) => {
    settle = { resolve, reject };
  });
  const timer = setTimeout(() => settle.reject(new Error("Firebase didn't answer")), REGISTER_TIMEOUT_MS);
  const handles = await Promise.all([
    PushNotifications.addListener("registration", ({ value }) => settle.resolve(value)),
    PushNotifications.addListener("registrationError", ({ error }) => settle.reject(new Error(error))),
  ]);
  try {
    const [value] = await Promise.all([token, PushNotifications.register()]);
    return value;
  } finally {
    clearTimeout(timer);
    for (const handle of handles) void handle.remove();
  }
}

// Firebase drops this phone's token: nothing more arrives on it.
export const dropNativePushToken = () => PushNotifications.unregister().catch(() => undefined);

// Off for this phone. Returns the endpoint the API knows it by, or null if
// they weren't on. Firebase drops the token, so even if the API can't be
// told nothing more arrives.
export async function stopNativePush(): Promise<string | null> {
  const token = nativePushToken();
  if (!token) return null;
  localStorage.removeItem(TOKEN_KEY);
  await dropNativePushToken();
  return `fcm:${token}`;
}
