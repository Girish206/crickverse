import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { CricketBall, CricketMatch } from "../../../api/types";
import { EmptyState } from "../../components/EmptyState";
import { PITCH_LENGTHS, PITCH_LINES, pitchGrid } from "../analytics";
import { InsightCard, stagger } from "../players/InsightCard";
import "../matches/analysis.css";

// The pieces the Batting and Bowling tabs of My Performance are built from.

export const when = (m: CricketMatch) => new Date(m.scheduledAt ?? m.createdAt).getTime();
export const dateText = (m: CricketMatch) =>
  new Date(when(m)).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "2-digit" });
export const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");
export const oversFrom = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;
export const fixed = (n: number | null, digits = 1) => (n === null || !Number.isFinite(n) ? "–" : n.toFixed(digits));
const SHOWN = 10;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function NoData({ icon, title, children }: { icon: string; title: string; children: ReactNode }) {
  return (
    <EmptyState icon={icon} tone="info" title={title}>
      {children}
    </EmptyState>
  );
}

// A list that shows the first ten and the rest on asking.
export function MoreList<T>({ items, render, className }: { items: T[]; render: (item: T, i: number) => ReactNode; className: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <>
      <ul className={className}>{shown.map(render)}</ul>
      {items.length > SHOWN && (
        <button type="button" className="cv-perf-more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </>
  );
}

// Counts up from 0 to `to` when first shown.
function useCountUp(to: number, ms = 900) {
  const [value, setValue] = useState(() => (reducedMotion() ? to : 0));
  useEffect(() => {
    if (reducedMotion()) {
      setValue(to);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setValue(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, ms]);
  return value;
}

// ---------- The headline ----------

// The top of a tab: the big total counting up, three figures beside it,
// how the latest few compare with the rest, and the milestones as pills.
export function PerfHero({
  icon,
  total,
  totalLabel,
  caption,
  tiles,
  trend,
  pills,
}: {
  icon: string;
  total: number;
  totalLabel: string;
  caption: string;
  tiles: [string, ReactNode][];
  trend?: { text: ReactNode; tone: "up" | "down" | "" } | null;
  pills: [string, ReactNode][];
}) {
  const shown = useCountUp(total);
  return (
    <section className="cv-perf-hero">
      <i className={`fa-solid ${icon} cv-perf-hero-art`} aria-hidden="true"></i>
      <div className="cv-perf-hero-top">
        <div className="cv-perf-hero-total">
          <strong>{shown}</strong>
          <span>{totalLabel}</span>
          <small>{caption}</small>
        </div>
        <dl className="cv-perf-hero-tiles">
          {tiles.map(([label, value]) => (
            <div key={label}>
              <dd>{value}</dd>
              <dt>{label}</dt>
            </div>
          ))}
        </dl>
      </div>
      {trend && (
        <p className={`cv-perf-hero-trend ${trend.tone ? `is-${trend.tone}` : ""}`.trim()}>
          <i
            className={`fa-solid ${trend.tone === "up" ? "fa-arrow-trend-up" : trend.tone === "down" ? "fa-arrow-trend-down" : "fa-minus"}`}
            aria-hidden="true"
          ></i>
          <span>{trend.text}</span>
        </p>
      )}
      {pills.length > 0 && (
        <ul className="cv-perf-hero-pills">
          {pills.map(([label, value], i) => (
            <li key={label} style={stagger(i)}>
              {label} <strong>{value}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------- Bars ----------

export interface BarRow {
  label: string;
  value: number;
  // What's printed (defaults to the value).
  shown?: ReactNode;
  note?: ReactNode;
  tone?: "good" | "big" | "bad" | "";
}

// Labelled bars across the card, each as long as its share of the longest.
export function Bars({ rows, max }: { rows: BarRow[]; max?: number }) {
  const top = Math.max(1, max ?? 0, ...rows.map((r) => r.value));
  return (
    <ul className="cv-perf-bars">
      {rows.map((row, i) => (
        <li key={row.label} className={row.tone ? `is-${row.tone}` : ""} style={stagger(i)}>
          <span className="cv-perf-bars-label">
            {row.label}
            {row.note && <small>{row.note}</small>}
          </span>
          <span className="cv-perf-bars-track" aria-hidden="true">
            <span style={{ width: `${row.value > 0 ? Math.max(3, (row.value / top) * 100) : 0}%` }}></span>
          </span>
          <strong>{row.shown ?? row.value}</strong>
        </li>
      ))}
    </ul>
  );
}

// ---------- Phases ----------

export interface PhaseTile {
  label: string;
  value: ReactNode;
  valueLabel: string;
  sub: ReactNode;
  fill: number;
  bits: [string, ReactNode][];
  empty?: boolean;
}

// The powerplay, middle and death overs side by side.
export function PhaseTiles({ items }: { items: PhaseTile[] }) {
  return (
    <div className="cv-perf-phases">
      {items.map((item, i) => (
        <div key={item.label} className={`cv-perf-phase ${item.empty ? "is-empty" : ""}`.trim()} style={stagger(i)}>
          <small className="cv-perf-phase-name">{item.label}</small>
          <strong>{item.empty ? "–" : item.value}</strong>
          <small>{item.valueLabel}</small>
          <span className="cv-perf-phase-meter" aria-hidden="true">
            <span style={{ "--fill": item.empty ? 0 : Math.max(0, Math.min(1, item.fill)) } as CSSProperties}></span>
          </span>
          <p>{item.empty ? "Not yet" : item.sub}</p>
          {!item.empty && (
            <dl>
              {item.bits.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ))}
    </div>
  );
}

// ---------- A table of splits ----------

// A grid rather than a <table>: the admin's global table styles (borders,
// padding, capitals, all !important) don't reach it, and every column fits a
// phone. The first column is the row's name; the rest are figures.
export function SplitTable({ heads, rows }: { heads: string[]; rows: ReactNode[][] }) {
  return (
    <div className="cv-perf-split" role="table" style={{ "--cols": heads.length - 1 } as CSSProperties}>
      <div role="row" className="cv-perf-split-row is-head">
        {heads.map((head, i) => (
          <span key={i} role="columnheader">
            {head}
          </span>
        ))}
      </div>
      {rows.map(([first, ...rest], i) => (
        <div key={i} role="row" className="cv-perf-split-row" style={stagger(i)}>
          <span role="rowheader">{first}</span>
          {rest.map((cell, j) => (
            <span key={j} role="cell">
              {cell}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

// ---------- Pitch map ----------

// Where the balls pitched, line by length, shaded by how many landed there.
export function PitchGrid({ balls, caption }: { balls: CricketBall[]; caption: string }) {
  const { cells, marked } = pitchGrid(balls);
  if (marked === 0) return null;
  const most = Math.max(1, ...cells.flat().map((c) => c.balls));
  return (
    <>
      <div className="cricket-pitchmap" role="table" aria-label="Balls by line and length">
        <div role="row" className="cricket-pitchmap-row is-head">
          <span role="columnheader"></span>
          {PITCH_LINES.map((line) => (
            <span role="columnheader" key={line.value}>
              {line.label}
            </span>
          ))}
        </div>
        {PITCH_LENGTHS.map((length, r) => (
          <div role="row" key={length.value} className="cricket-pitchmap-row">
            <span role="rowheader">{length.label}</span>
            {PITCH_LINES.map((line, c) => {
              const cell = cells[r][c];
              return (
                <span
                  role="cell"
                  key={line.value}
                  className="cricket-pitchmap-cell"
                  style={{ "--heat": cell.balls / most } as CSSProperties}
                  title={`${length.label}, ${line.label}: ${cell.balls} balls, ${cell.runs} runs, ${cell.wickets} wkts`}
                >
                  {cell.balls > 0 && (
                    <>
                      <strong>{cell.balls}</strong>
                      <small>
                        {cell.runs}r{cell.wickets > 0 && <b> · {cell.wickets}W</b>}
                      </small>
                    </>
                  )}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p className="cv-perf-hint">
        {marked} ball{marked === 1 ? "" : "s"} marked. {caption}
      </p>
    </>
  );
}

// ---------- Recent form ----------

export const FORM = 10;

export interface FormBar {
  match: CricketMatch;
  value: number;
  label: string;
  tone: string;
  title: string;
}

// The latest innings or spells as columns, oldest on the left, each one
// opening its match; a dashed line marks the average.
export function FormChart({
  index,
  title,
  sub,
  bars: newestFirst,
  average,
  averageLabel,
}: {
  index: number;
  title: string;
  sub: string;
  bars: FormBar[];
  average: number | null;
  averageLabel: string;
}) {
  const bars = [...newestFirst].reverse();
  const top = Math.max(1, average ?? 0, ...bars.map((b) => b.value));
  const height = (n: number) => `${Math.max(4, (n / top) * 100)}%`;
  return (
    <InsightCard icon="fa-chart-column" title={title} sub={sub} index={index}>
      <div className="cv-perf-form" role="list">
        {average !== null && average > 0 && (
          <span className="cv-perf-form-avg" style={{ bottom: `${(average / top) * 100}%` }} aria-hidden="true">
            <small>
              {averageLabel} {average.toFixed(1)}
            </small>
          </span>
        )}
        {bars.map((b, i) => (
          <Link
            key={`${b.match.id}-${i}`}
            role="listitem"
            to={`/matches/${b.match.id}`}
            className={`cv-perf-form-col ${b.tone}`.trim()}
            title={b.title}
            aria-label={b.title}
            style={stagger(i)}
          >
            <span className="cv-perf-form-bar" style={{ height: height(b.value) }}>
              <small>{b.label}</small>
            </span>
          </Link>
        ))}
      </div>
      <p className="cv-perf-form-axis" aria-hidden="true">
        <span>Older</span>
        <span>Latest</span>
      </p>
    </InsightCard>
  );
}
