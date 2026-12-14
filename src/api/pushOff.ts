import { API_BASE, isNativeApp } from "../app-shell/platform";
import { stopNativePush } from "../app-shell/nativePush";

// This browser's subscription, or the Android app's on this phone, stopped
// here. Returns what the server knows it by; null = there was none.
async function stopHere() {
  if (isNativeApp) return stopNativePush();
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return null;
  await subscription.unsubscribe();
  return subscription.endpoint;
}

// Signed out on this browser (or phone): its match notifications stop too. `token` is
// the session that just ended; with it the server forgets this browser as
// well (without, it drops the address once a push to it fails). A plain
// fetch, so a refusal can't sign out whoever has signed in since.
export async function stopPushHere(token: string | null) {
  try {
    const endpoint = await stopHere();
    if (!endpoint || !token) return;
    await fetch(`${API_BASE}/admin/cricket/push`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ endpoint }),
      keepalive: true,
    });
  } catch {
    // Offline, or no push here: nothing more to do.
  }
}
