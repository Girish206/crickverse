import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./PageHeader.css";
import { useAppNode } from "../cricket/appText";

export interface PageHeaderProps {
  title: ReactNode;
  // A smaller line above the title (the tournament, "Step 1 of 2"…).
  subtitle?: ReactNode;
  // Something small right after the title (a match's status).
  titleAside?: ReactNode;
  // Where the back button goes: a path, or a handler for in-page steps.
  // Defaults to the previous screen (home when there isn't one).
  back?: string | (() => void);
  backLabel?: string;
  // A picture before the title (a player's photo on their own screens).
  avatar?: ReactNode;
  // Icon buttons on the right (PageHeaderAction).
  actions?: ReactNode;
}

// The header every screen outside the main menu uses (a tournament, team,
// match, setup, profile): fixed to the top with a back button, the title and
// the screen's own actions. Layout leaves the navbar out on these screens
// and pads the page for it.
export function PageHeader({ title, subtitle, titleAside, back, backLabel = "Back", avatar, actions }: PageHeaderProps) {
  // Titles in the chosen language, where they're the app's own words.
  const tr = useAppNode();
  const navigate = useNavigate();
  // A screen opened with `state: { from }` (e.g. from My Teams) goes back
  // there rather than to its usual parent; in-page steps still win.
  const from = (useLocation().state as { from?: string } | null)?.from;

  function goBack() {
    if (typeof back === "function") back();
    else if (from) {
      if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
      else navigate(from);
    }
    else if (back) navigate(back);
    // history.state.idx is react-router's position in this tab's history.
    else if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate("/");
  }

  return (
    <header className="cv-page-header">
      <button type="button" className="cv-page-header-btn" onClick={goBack} aria-label={backLabel} title={backLabel}>
        <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
      </button>
      {avatar && <div className="cv-page-header-avatar">{avatar}</div>}
      <div className="cv-page-header-title">
        {subtitle && <small>{tr(subtitle)}</small>}
        <div className="cv-page-header-title-row">
          <h1>{tr(title)}</h1>
          {titleAside}
        </div>
      </div>
      {actions && <div className="cv-page-header-actions">{actions}</div>}
    </header>
  );
}

// A round icon button for PageHeader's actions.
export function PageHeaderAction({
  icon,
  label,
  onClick,
  danger,
  active,
  disabled,
  tour,
}: {
  icon: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
  // Highlighted, for a toggle that's on (following).
  active?: boolean;
  disabled?: boolean;
  // What the tips point at (TipsTour).
  tour?: string;
}) {
  return (
    <button
      type="button"
      className={`cv-page-header-btn ${danger ? "is-danger" : ""} ${active ? "is-active" : ""}`.trim()}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      data-tour={tour}
      aria-label={label}
      title={label}
    >
      <i className={icon} aria-hidden="true"></i>
    </button>
  );
}
