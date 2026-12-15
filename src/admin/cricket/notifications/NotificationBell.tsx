import { Link } from "react-router-dom";
import { useUnreadNotifications } from "../../../api/hooks/cricket/useNotifications";

// The top bar's bell, with how many notifications are new. Opens the list.
export function NotificationBell() {
  const unread = useUnreadNotifications();
  const label = unread > 0 ? `Notifications, ${unread} new` : "Notifications";
  return (
    <Link to="/notifications" className="navbar-theme-btn navbar-bell" title="Notifications" aria-label={label}>
      <i className="fa-solid fa-bell" aria-hidden="true"></i>
      {unread > 0 && (
        <span className="navbar-bell-count" aria-hidden="true">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
