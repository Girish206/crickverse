import { useState } from "react";
import { ballsPerOverOf, type CricketMatch } from "../../../api/types";
import { monogram } from "../../../utils/format";
import { oversText, rate } from "../stats";
import { TeamMark } from "../teams/TeamMark";
import { matchTeamColors } from "./matchUtils";
import { phaseStats, phaseWinner, phasesOf, type PhaseStats } from "./phases";
import "./analysis.css";

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part * 100) / whole) : 0);

// The rows under the scores. `better` says which way wins (none for extras,
// which say as much about the bowling).
const ROWS: { label: string; value: (s: PhaseStats) => number; show: (s: PhaseStats, perOver: number) => string; better?: "more" | "less" }[] = [
  { label: "Run rate", value: (s) => s.runs / Math.max(1, s.legal), show: (s, perOver) => rate(s.runs, s.legal, perOver), better: "more" },
  { label: "Boundaries", value: (s) => s.fours + s.sixes, show: (s) => `${s.fours}×4 · ${s.sixes}×6`, better: "more" },
  { label: "Dot balls", value: (s) => s.dots, show: (s) => `${s.dots} (${pct(s.dots, s.faced)}%)`, better: "less" },
  { label: "Extras", value: (s) => s.extras, show: (s) => String(s.extras) },
  { label: "Best over", value: (s) => s.best?.runs ?? 0, show: (s) => (s.best ? `${s.best.runs} (ov ${s.best.number + 1})` : "–"), better: "more" },
];

type Tag = { text: string; kind: "won" | "shared" | "batting" | "idle" };

// The "Insights" tab's first card: the two sides compared, for the whole
// match or a few overs at a time (phasesOf). On top a graphite scoreboard
// band, as on the match card: the title, the overs picked, and each side's
// logo, score in those overs and who won them. Under it the rows, each
// side's figure drawn out from the middle; once decided the better figure
// stays bold. The match view ends with the phases, each marked in the
// colour of the side that won it (a tap opens it).
export function MatchGlance({ match }: { match: CricketMatch }) {
  // 0 is the whole match, 1… the phases.
  const [picked, setPicked] = useState(0);
  const innings = match.innings.slice(0, 2).filter((inn) => inn.balls.length > 0);
  if (innings.length === 0) return null;
  const perOver = ballsPerOverOf(match);
  const pair = innings.length === 2;
  const phases = match.matchType === "test" ? [] : phasesOf(match.overs);
  const phase = phases[picked - 1] ?? null;
  const sides = innings.map((inn, index) => ({
    index,
    team: inn.battingTeam,
    name: match.teams[inn.battingTeam].name,
    stats: phaseStats(inn, perOver, phase),
  }));
  const colors = matchTeamColors(match);

  // Who won what's shown: the phase by phaseWinner, the match by its result.
  const finished = match.status === "completed";
  const phaseWon = pair && phase ? phaseWinner(sides[0].stats, sides[1].stats) : null;
  const winners = phase
    ? phaseWon === null
      ? []
      : phaseWon === "shared"
        ? [0, 1]
        : [phaseWon]
    : finished
      ? match.winner === null
        ? [0, 1]
        : sides.filter((side) => side.team === match.winner).map((side) => side.index)
      : [];
  const decided = pair && winners.length > 0;
  const tagOf = (side: (typeof sides)[number]): Tag | null => {
    if (winners.length === 2) return { text: phase ? "Shared" : "Tied", kind: "shared" };
    if (winners.includes(side.index)) return { text: "Won", kind: "won" };
    if (!side.stats.batted) return { text: side.stats.done ? "Didn't bat" : "Yet to bat", kind: "idle" };
    if (!side.stats.done) return { text: "Batting", kind: "batting" };
    return null;
  };

  // Each phase's result, for the match view's markers.
  const results = pair && !phase ? phases.map((p) => ({ phase: p, won: phaseWinner(phaseStats(innings[0], perOver, p), phaseStats(innings[1], perOver, p)) })) : [];
  const phaseLabel = (p: { from: number; to: number }) => (p.from === p.to ? `Over ${p.from}` : `${p.from}–${p.to} ov`);

  return (
    <section className={`cricket-awards cricket-glance-card cricket-glance${pair ? " is-pair" : ""}${decided ? " is-decided" : ""}`}>
      <div className="cricket-glance-band">
        <h2 className="cricket-section-title">
          <i className="fa-solid fa-scale-balanced" aria-hidden="true"></i>
          <span className="cricket-insight-heading">
            At a glance
            <small>{pair ? (phases.length ? "The two sides compared, phase by phase" : "The two sides compared") : "This innings so far"}</small>
          </span>
        </h2>

        {phases.length > 0 && (
          <div className="cricket-glance-tabs" role="tablist" aria-label="Overs">
            {[null, ...phases].map((p, i) => (
              <button key={i} type="button" role="tab" aria-selected={i === picked} className={i === picked ? "active" : ""} onClick={() => setPicked(i)}>
                {p ? phaseLabel(p) : "Match"}
              </button>
            ))}
          </div>
        )}

        <div className="cricket-glance-board">
          {/* Each side a centred column: logo, name (with a dash of the
              side's colour, the colour of its bars below), score, overs. */}
          {sides.map((side) => {
            const tag = tagOf(side);
            const team = match.teams[side.team];
            return (
              <div key={side.index} className={`cricket-glance-side is-inn-${side.index}${winners.includes(side.index) ? " is-winner" : ""}`}>
                <TeamMark className="cricket-glance-badge" name={team.name} logoUrl={team.logoUrl} color={colors[side.team]} text={monogram(team.name)} />
                <span className="cricket-glance-team">{side.name}</span>
                <strong className="cricket-glance-score">{side.stats.batted ? `${side.stats.runs}/${side.stats.wickets}` : "–"}</strong>
                <span className="cricket-glance-meta">
                  {side.stats.batted && <span>{oversText(side.stats.legal, perOver)} ov</span>}
                  {tag && <span className={`cricket-glance-tag is-${tag.kind}`}>{tag.text}</span>}
                </span>
              </div>
            );
          })}
          {pair && (
            <span className="cricket-glance-vs" aria-hidden="true">
              vs
            </span>
          )}
        </div>
      </div>

      <div className="cricket-glance-body">
        <dl className="cricket-glance-rows">
          {ROWS.map((row) => {
            const values = sides.map((side) => row.value(side.stats));
            const top = Math.max(...values);
            const best = row.better === "less" ? Math.min(...values) : top;
            const isBetter = (i: number) => row.better !== undefined && values[i] === best;
            return (
              <div key={row.label} className="cricket-glance-row">
                <dt>{row.label}</dt>
                {sides.map((side, i) => (
                  <dd key={side.index} className={`is-inn-${side.index}${!row.better || isBetter(i) ? " is-better" : ""}`}>
                    {side.stats.batted ? row.show(side.stats, perOver) : "–"}
                  </dd>
                ))}
                {pair && (
                  <div className="cricket-glance-meter" aria-hidden="true">
                    {sides.map((side, i) => (
                      <span key={side.index} className={`is-inn-${side.index}${!row.better || isBetter(i) ? " is-better" : ""}`}>
                        <i style={{ width: `${top > 0 ? (values[i] / top) * 100 : 0}%` }}></i>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </dl>

        {results.some((r) => r.won !== null) && (
          <div className="cricket-glance-phases">
            <span className="cricket-glance-phases-title">Phases won</span>
            <div className="cricket-glance-pips">
              {results.map((r, i) => {
                const label = phaseLabel(r.phase);
                const outcome =
                  r.won === null
                    ? match.status === "live"
                      ? "still to play"
                      : "not batted by both sides"
                    : r.won === "shared"
                      ? "shared"
                      : `won by ${sides[r.won].name}`;
                return (
                  <button
                    key={i}
                    type="button"
                    className={`cricket-glance-pip is-${r.won === null ? "open" : r.won === "shared" ? "shared" : `inn-${r.won}`}`}
                    aria-label={`${label}: ${outcome}`}
                    title={`${label}: ${outcome}`}
                    onClick={() => setPicked(i + 1)}
                  >
                    <span className="cricket-glance-pip-dot" aria-hidden="true"></span>
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
