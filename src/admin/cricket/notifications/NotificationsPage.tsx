import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useNotifications, useReadNotifications } from "../../../api/hooks/cricket/useNotifications";
import type { AppNotification } from "../../../api/types";
import { EmptyState } from "../../components/EmptyState";
import { Loader } from "../../components/Loader";
import { PageHeader } from "../../components/PageHeader";
import "../../dms/css/adminDisplays.css";
import "../../admin.css";
import "../cricket.css";
import "./notifications.css";

const ICONS: Record<AppNotification["kind"], string> = {
  started: "fa-tower-broadcast",
  result: "fa-trophy",
  milestone: "fa-star",
  award: "fa-medal",
  team: "fa-users",
  fixture: "fa-calendar-days",
  role: "fa-user-gear",
  follower: "fa-user-plus",
  unfinished: "fa-hourglass-half",
};

function ago(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : days < 7 ? `${days} days ago` : new Date(iso).toLocaleDateString();
}

// /notifications — opened by the bell: what's been told to this account (its
// player's and followed players' matches and milestones; teams, fixtures,
// roles and followers of its own), each opening its page. Opening the page marks them
// read. Alerts on this phone or browser are switched on in Account's ⚙.
export function NotificationsPage() {
  const { data: items, isError, refetch } = useNotifications();
  const { mutate: markRead } = useReadNotifications();

  const newestUnread = items?.find((item) => !item.isRead)?.id;
  const marked = useRef(0);
  useEffect(() => {
    if (!newestUnread || newestUnread <= marked.current) return;
    marked.current = newestUnread;
    markRead(newestUnread);
  }, [newestUnread, markRead]);

  return (
    <div className="cricket-page cv-notifications">
      <PageHeader title="Notifications" />
      {items ? (
        items.length > 0 ? (
          <ul className="cv-notification-list">
            {items.map((item) => (
              <li key={item.id}>
                <Link to={item.url} className={`cv-notification ${item.isRead ? "" : "is-new"}`.trim()}>
                  <span className={`cv-notification-icon is-${item.kind}`}>
                    <i className={`fa-solid ${ICONS[item.kind] ?? "fa-bell"}`} aria-hidden="true"></i>
                  </span>
                  <span className="cv-notification-text">
                    <strong>{item.title}</strong>
                    <span>{item.body}</span>
                    <small>{ago(item.createdAt)}</small>
                  </span>
                  {!item.isRead && <span className="cv-notification-dot" role="img" aria-label="New"></span>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon="fa-bell" title="No notifications yet">
            Your matches, teams and new followers show up here, and what the players you follow are up to.
          </EmptyState>
        )
      ) : isError ? (
        <div role="alert">
          <p>Couldn't load your notifications. Check your connection and try again.</p>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      ) : (
        <Loader label="Loading notifications" page />
      )}
    </div>
  );
}
