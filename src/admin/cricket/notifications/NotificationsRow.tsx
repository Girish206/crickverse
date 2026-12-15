import { toast } from "sonner";
import { PUSH_BLOCKER_TEXT, PushSetupError, useCricketPush } from "../../../api/hooks/cricket/useCricketPush";
import "./notifications.css";

// "Phone alerts": this browser's (or phone's, in the app) push switch. When it can't work
// here (no service worker in dev, no server key, blocked) the line under it
// says why instead.
export function NotificationsRow() {
  const push = useCricketPush();
  const blocked = push.blocker !== null && !push.on;
  const note = blocked
    ? PUSH_BLOCKER_TEXT[push.blocker!]
    : push.onElsewhere
      ? "On for another of your devices — turn it on here too."
      : "Get your notifications on this device, even when RunMitra is closed: your matches and teams, new followers, and the players you follow.";

  function toggle() {
    if (push.busy) return;
    if (push.on) {
      push.disable.mutate(undefined, {
        onSuccess: () => toast.success("Phone alerts off on this device"),
        onError: () => toast.error("Turned off here, but couldn't tell the server. It'll stop sending soon."),
      });
    } else {
      push.enable.mutate(undefined, {
        onSuccess: () => toast.success("Phone alerts on — we've sent you a test one"),
        onError: (error) =>
          toast.error(error instanceof PushSetupError ? error.message : "Couldn't turn phone alerts on. Try again."),
      });
    }
  }

  return (
    <label className={`cv-profile-switch${blocked ? " is-blocked" : ""}`}>
      <i className="fa-solid fa-bell" aria-hidden="true"></i>
      <span className="cv-profile-switch-text">
        <strong>Phone alerts</strong>
        <small>{note}</small>
      </span>
      <span className="form-check form-switch m-0">
        <input
          type="checkbox"
          role="switch"
          className="form-check-input"
          checked={push.on}
          disabled={!push.ready || push.busy || blocked}
          onChange={toggle}
          aria-label="Phone alerts"
        />
      </span>
    </label>
  );
}
