import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { stepsBackOutOf } from "../../app-shell/screenTrail";
import "./PageHeader.css";
import { useAppNode } from "../cricket/appText";

export interface PageHeaderProps {
  title: ReactNode;
  // A smaller line above the title (the tournament, "Step 1 of 2"…).
  subtitle?: ReactNode;
  // Something small right after the title (a match's status).
  titleAside?: ReactNode;
  // The back button returns to the screen this one was opened from. A path
  // here is where it goes when there isn't one (opened straight from a
  // link; home by default); a handler takes over, for in-page steps.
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
  const { pathname, state } = useLocation();
  // Set by `state: { from }` (e.g. from My Teams): stands in for the usual
  // parent when there's no screen behind.
  const from = (state as { from?: string } | null)?.from;

  function goBack() {
    if (typeof back === "function") return back();
    // Back through the history, never on to a new copy of the parent: that
    // one's own back button would lead here again, round and round.
    const steps = stepsBackOutOf(pathname.replace(/\/+$/, ""));
    if (steps !== null) navigate(steps);
    else navigate(from ?? back ?? "/", { replace: true });
  }

  return (
    <header className="cv-page-header">
      <button type="button" className="cv-page-header-back" onClick={goBack} aria-label={backLabel} title={backLabel}>
        <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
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
