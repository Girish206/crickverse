import type { CSSProperties, ReactNode } from "react";
import "./insights.css";

// The cards of a player's Stats and Insights tabs (and My Profile): a header
// with an icon, title, a line under it and an optional ring; the lead
// figures as tiles; a bar of how a total splits; the rest as a sheet.

// A part of a split bar: its label, its size (negatives count as nothing)
// and colour, and the figure shown in the legend.
export interface SharePart {
  label: string;
  value: number;
  color: string;
  shown?: string | number;
}

// An item's place in its list, for the rise-in stagger (capped).
export const stagger = (i: number) => ({ "--i": Math.min(i, 16) }) as CSSProperties;

// ---------- A topic's card ----------

// The card's header: its icon, the title and a line under it, and
// a ring filled to one share that matters most for the topic.
export function InsightCard({
  icon,
  title,
  sub,
  ring,
  index = 0,
  children,
}: {
  icon: string;
  title: string;
  sub?: ReactNode;
  ring?: { share: number; label: string };
  index?: number;
  children: ReactNode;
}) {
  const share = ring ? Math.max(0, Math.min(1, ring.share)) : 0;
  return (
    <section className="cv-ins-card" style={stagger(index)}>
      <header className="cv-ins-head">
        <span className="cv-ins-icon" aria-hidden="true">
          <i className={`fa-solid ${icon}`}></i>
        </span>
        <span className="cv-ins-title">
          <h2>{title}</h2>
          {sub && <small>{sub}</small>}
        </span>
        {ring && (
          <span
            className="cv-ins-ring"
            style={{ "--share": `${share * 360}deg` } as CSSProperties}
            role="img"
            aria-label={`${Math.round(share * 100)}% ${ring.label}`}
          >
            <span>
              {Math.round(share * 100)}%<small>{ring.label}</small>
            </span>
          </span>
        )}
      </header>
      {children}
    </section>
  );
}

// The figures that lead a card, big in its colour.
export function Lead({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="cv-ins-lead" style={{ "--n": Math.max(1, items.length) } as CSSProperties}>
      {items.map(([label, value]) => (
        <div key={label}>
          <dd>{value}</dd>
          <dt>{label}</dt>
        </div>
      ))}
    </dl>
  );
}

// How a total splits: a bar that fills in, and its legend.
export function Share({ title, summary, parts }: { title: string; summary: string; parts: SharePart[] }) {
  const shown = parts.filter((part) => part.value > 0);
  const total = shown.reduce((n, part) => n + part.value, 0);
  if (total === 0) return null;
  return (
    <div className="cv-ins-share">
      <h3 className="cv-ins-label">
        <i className="fa-solid fa-chart-pie" aria-hidden="true"></i>
        {title}
        <span className="cv-ins-chip">{summary}</span>
      </h3>
      <div className="cv-ins-bar" aria-hidden="true">
        {shown.map((part) => (
          <span key={part.label} style={{ flexGrow: part.value, background: part.color }}></span>
        ))}
      </div>
      <ul className="cv-ins-legend">
        {shown.map((part) => (
          <li key={part.label}>
            <i style={{ background: part.color }} aria-hidden="true"></i>
            {part.label} <strong>{part.shown ?? part.value}</strong>
            <small>{Math.round((part.value / total) * 100)}%</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The rest of a card's figures, as a two-column sheet.
export function Rest({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="cv-ins-list">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

