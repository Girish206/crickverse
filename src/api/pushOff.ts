import { API_BASE, isNativeApp } from "../app-shell/platform";

// Signed out on this browser: its match notifications stop too. `token` is
// the session that just ended; with it the server forgets this browser as
// well (without, it drops the address once a push to it fails). A plain
// fetch, so a refusal can't sign out whoever has signed in since.
export async function stopPushHere(token: string | null) {
  if (isNativeApp || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    if (!token) return;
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
