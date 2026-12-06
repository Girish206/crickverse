import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import "./EmptyState.css";

// The colour of the icon and its rings. brand is the app's red; the rest
// match the status colours used across the cricket pages.
export type EmptyTone = "brand" | "live" | "info" | "success" | "warning" | "neutral";

// What a page or section shows when it has nothing yet: an icon on soft
// rings, a title, a line on what fills it, and at most one way forward.
// compact is for sheets, pickers and small panels.
export function EmptyState({
  icon,
  title,
  children,
  action,
  tone = "brand",
  compact = false,
  className = "",
}: {
  // A Font Awesome solid icon name, e.g. "fa-trophy".
  icon: string;
  title: ReactNode;
  // The hint under the title.
  children?: ReactNode;
  // Usually an <EmptyAction>.
  action?: ReactNode;
  tone?: EmptyTone;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={`app-empty is-${tone}${compact ? " is-compact" : ""} ${className}`.trim()}>
      <EmptyArt icon={icon} />
      <h3 className="app-empty-title">{title}</h3>
      {children && <div className="app-empty-hint">{children}</div>}
      {action && <div className="app-empty-actions">{action}</div>}
    </div>
  );
}

// The picture: a cricket ground with the pitch running away from you, a
// set of stumps, a bat leant against them and a ball flying in. The ground,
// the bat's grip and the sparkles take the tone; the status icon sits in a
// badge at the top left so each empty state still says what it's about.
function EmptyArt({ icon }: { icon: string }) {
  return (
    <div className="app-empty-art" aria-hidden="true">
      <svg viewBox="0 0 220 130" role="presentation" focusable="false">
        {/* ground and pitch */}
        <ellipse className="ae-ground" cx="110" cy="112" rx="100" ry="14" />
        <ellipse className="ae-ground-in" cx="110" cy="112" rx="62" ry="8" />
        <polygon className="ae-pitch" points="94,121 126,121 118,76 102,76" />
        <path className="ae-crease" d="M96 114h28M102.5 82h15" />

        {/* sparkles */}
        <circle className="ae-spark" cx="196" cy="40" r="2.2" />
        <circle className="ae-spark" cx="30" cy="86" r="1.8" />
        <circle className="ae-spark" cx="146" cy="30" r="1.6" />
        <path className="ae-spark" d="M184 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />

        {/* stumps and bails */}
        <ellipse className="ae-shadow" cx="111" cy="114" rx="16" ry="2.6" />
        <rect className="ae-wood" x="102" y="66" width="4.2" height="48" rx="1.6" />
        <rect className="ae-wood" x="108.9" y="66" width="4.2" height="48" rx="1.6" />
        <rect className="ae-wood" x="115.8" y="66" width="4.2" height="48" rx="1.6" />
        <rect className="ae-wood-dark" x="101.5" y="62.5" width="9.4" height="3" rx="1.5" />
        <rect className="ae-wood-dark" x="111.1" y="62.5" width="9.4" height="3" rx="1.5" />

        {/* bat, leant on the stumps */}
        <g transform="translate(-7 0) rotate(16 72 114)">
          <ellipse className="ae-shadow" cx="72" cy="115" rx="9" ry="2" />
          <rect className="ae-wood" x="64" y="62" width="16" height="52" rx="5" />
          <path className="ae-wood-dark" d="M72 66v44" strokeWidth="2" />
          <rect className="ae-grip" x="69.3" y="36" width="5.4" height="28" rx="2.4" />
          <path className="ae-grip-line" d="M69.5 42h5M69.5 48h5M69.5 54h5" />
        </g>

        {/* ball in flight */}
        <path className="ae-trail" d="M176 64h18M178 71h22M176 78h12" />
        <ellipse className="ae-shadow ae-ball-shadow" cx="162" cy="117" rx="9" ry="2" />
        <g className="ae-ball">
          <circle className="ae-ball-body" cx="162" cy="71" r="10" />
          <path className="ae-seam" d="M155.5 63.5c5 4 8.5 9.5 9.5 17M158.5 61.5c5 4 8.5 9.5 9.5 17" />
          <circle className="ae-ball-shine" cx="158.5" cy="67" r="2.4" />
        </g>
      </svg>
      <span className="app-empty-badge">
        <i className={`fa-solid ${icon}`}></i>
      </span>
    </div>
  );
}

// The empty state's button: a red outlined pill, a link when given `to`.
// `count` shows in a small badge after the label.
export function EmptyAction({
  children,
  to,
  onClick,
  icon = "fa-arrow-right",
  count,
  countLabel,
}: {
  children: ReactNode;
  to?: string;
  onClick?: () => void;
  // Shown after the label; "" for none. Defaults to an arrow.
  icon?: string;
  count?: number;
  // What screen readers hear for the count, e.g. "12 tournaments".
  countLabel?: string;
}) {
  const inner = (
    <>
      {children}
      {count !== undefined && (
        <span className="app-empty-count" aria-label={countLabel}>
          {count}
        </span>
      )}
      {icon && <i className={`fa-solid ${icon}`} aria-hidden="true"></i>}
    </>
  );
  return to ? (
    <Link to={to} className="app-empty-action">
      {inner}
    </Link>
  ) : (
    <button type="button" className="app-empty-action" onClick={onClick}>
      {inner}
    </button>
  );
}
