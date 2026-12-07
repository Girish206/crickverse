import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ballsPerOverOf, type CricketBall, type CricketMatch, type CricketPlayer } from "../../../api/types";
import { ShotGround, ShotLegend, type Shot } from "../matches/ShotMap";
import { battingCard, bowlingCard, isFour, isSix, isWicket, onSide } from "../stats";
import "./badges.css";
import { InsightCard, Lead, Rest, Share, stagger, type SharePart } from "./InsightCard";
import { EmptyState } from "../../components/EmptyState";

// A player's career looked at closely (the full profile's Insights tab), in
// the Badges tab's layout: a dark showcase up top with the headline figures
// and recent form, then a card a topic, in neutrals with the app's two colours.

const BOWLER_OUTS = ["bowled", "caught", "caught-behind", "lbw", "stumped", "hit-wicket"];
const OUT_LABELS: Record<string, string> = {
  bowled: "Bowled",
  caught: "Caught",
  "caught-behind": "Caught behind",
  lbw: "LBW",
  "run-out": "Run out",
  stumped: "Stumped",
  "hit-wicket": "Hit wicket",
};
export const outLabel = (type: string) => OUT_LABELS[type] ?? type.charAt(0).toUpperCase() + type.slice(1).replace(/-/g, " ");
// Colours for the pieces of a share bar, in order: the accent, then quieter shades.
export const PALETTE = [
  "var(--primary-fill)",
  "rgb(var(--brand-amber-rgb))",
  "var(--series-slate)",
  "rgba(var(--primary-rgb), 0.45)",
  "var(--adm-text-2)",
  "var(--adm-line-strong)",
  "rgba(var(--primary-rgb), 0.2)",
  "var(--adm-line)",
];

const when = (m: CricketMatch) => new Date(m.scheduledAt ?? m.createdAt).getTime();
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Counts of each kind, biggest first, as share-bar pieces.
export function parts(kinds: string[]): SharePart[] {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([kind, value], i) => ({ label: outLabel(kind), value, color: PALETTE[i % PALETTE.length] }));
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

// True a frame after mounting, so rings and bars animate from empty.
function useFilled() {
  const [filled, setFilled] = useState(reducedMotion());
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return filled;
}

// ---------- The showcase ----------

interface Innings {
  match: CricketMatch;
  runs: number;
  balls: number;
  out: boolean;
}
interface Spell {
  match: CricketMatch;
  wickets: number;
  runs: number;
}

// The top of the tab: career runs counting up in a ring filled to the win
// rate, the headline figures as pills, then the last ten innings and spells.
function Showcase({ batting, bowling, wickets, winShare }: { batting: Innings[]; bowling: Spell[]; wickets: number; winShare: number | null }) {
  const runs = batting.reduce((s, b) => s + b.runs, 0);
  const balls = batting.reduce((s, b) => s + b.balls, 0);
  const outs = batting.filter((b) => b.out).length;
  const best = batting.reduce<Innings | null>((top, b) => (!top || b.runs > top.runs || (b.runs === top.runs && !b.out) ? b : top), null);
  const fifties = batting.filter((b) => b.runs >= 50).length;
  const thirties = batting.filter((b) => b.runs >= 30 && b.runs < 50).length;
  const bestSpell = bowling.reduce<Spell | null>(
    (top, b) => (!top || b.wickets > top.wickets || (b.wickets === top.wickets && b.runs < top.runs) ? b : top),
    null,
  );
  const shown = useCountUp(batting.length ? runs : wickets);
  const filled = useFilled();

  const recentBatting = batting.slice(-10);
  const recentBowling = bowling.slice(-10);
  const most = Math.max(30, ...recentBatting.map((b) => b.runs));

  const pills: [string, string][] = [];
  if (batting.length) {
    pills.push(["Avg", outs ? (runs / outs).toFixed(1) : "–"]);
    pills.push(["SR", balls ? ((runs / balls) * 100).toFixed(0) : "–"]);
    if (best) pills.push(["Best", `${best.runs}${best.out ? "" : "*"}`]);
    if (fifties) pills.push(["50s", String(fifties)]);
    if (thirties) pills.push(["30s", String(thirties)]);
  }
  if (bowling.length) {
    if (batting.length) pills.push(["Wkts", String(wickets)]);
    if (bestSpell && bestSpell.wickets > 0) pills.push(["Best spell", `${bestSpell.wickets}/${bestSpell.runs}`]);
  }

  return (
    <section className="cv-showcase cv-ins-showcase">
      <div className="cv-showcase-top">
        <div
          className="cv-showcase-ring"
          style={{ "--share": `${(filled ? (winShare ?? 0) : 0) * 360}deg` } as CSSProperties}
          role="img"
          aria-label={winShare === null ? undefined : `Won ${Math.round(winShare * 100)}% of matches`}
        >
          <span>
            <strong>{shown}</strong>
            <small>{batting.length ? "runs" : "wickets"}</small>
          </span>
        </div>
        <div className="cv-showcase-text">
          <span className="cv-showcase-brand">
            Run<b>Mitra</b> insights
          </span>
          <h2>{winShare === null ? `${batting.length + bowling.length} outings` : `${Math.round(winShare * 100)}% matches won`}</h2>
          <ul className="cv-ins-pills">
            {pills.map(([label, value]) => (
              <li key={label}>
                {label} <strong>{value}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {recentBatting.length > 0 && (
        <div className="cv-showcase-row">
          <h3>Last {recentBatting.length} innings</h3>
          <div className="cv-ins-form" role="list">
            {recentBatting.map((b, i) => (
              <Link
                key={`${b.match.id}-${i}`}
                to={`/matches/${b.match.id}`}
                role="listitem"
                className={`cv-ins-form-bar ${b.runs >= 50 ? "is-fifty" : b.runs >= 30 ? "is-thirty" : ""}`.trim()}
                style={stagger(i)}
                title={`${b.runs}${b.out ? "" : "*"} (${b.balls}) — ${new Date(when(b.match)).toLocaleDateString()}`}
              >
                <strong>
                  {b.runs}
                  {b.out ? "" : "*"}
                </strong>
                <span style={{ height: `${Math.max(4, (b.runs / most) * 100)}%` }}></span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {recentBowling.length > 0 && (
        <div className="cv-showcase-row">
          <h3>Last {recentBowling.length} spells</h3>
          <ul className="cv-ins-spells">
            {recentBowling.map((b, i) => (
              <li key={`${b.match.id}-${i}`} className={b.wickets >= 3 ? "is-haul" : b.wickets > 0 ? "is-wicket" : ""} style={stagger(i)}>
                <Link to={`/matches/${b.match.id}`}>
                  {b.wickets}/{b.runs}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// ---------- The Insights tab ----------

export function PlayerInsights({ player, matches }: { player: CricketPlayer; matches: CricketMatch[] }) {
  const id = player.id;
  const played = matches.filter((m) => m.status !== "scheduled").sort((a, b) => when(a) - when(b));
  const sideOf = (m: CricketMatch) => m.teams.findIndex((team) => onSide(team, id));

  const batting: Innings[] = played.flatMap((match) =>
    match.innings.flatMap((innings) => {
      const row = battingCard(innings).find((r) => r.playerId === id);
      return row ? [{ match, runs: row.runs, balls: row.balls, out: row.outBall !== null }] : [];
    }),
  );
  const bowling: Spell[] = played.flatMap((match) =>
    match.innings.flatMap((innings) => {
      const row = bowlingCard(innings, ballsPerOverOf(match)).find((r) => r.playerId === id);
      return row && row.legalBalls + row.wides + row.noBalls > 0 ? [{ match, wickets: row.wickets, runs: row.runs }] : [];
    }),
  );
  const allBalls = played.flatMap((m) => m.innings.flatMap((inn) => inn.balls));
  const faced = allBalls.filter((b) => b.batterId === id && b.extraType !== "wide" && !b.noDelivery);
  const outs = allBalls.filter((b) => b.dismissedId === id && isWicket(b));
  const taken = allBalls.filter((b) => b.bowlerId === id && b.wicketType !== null && BOWLER_OUTS.includes(b.wicketType));

  if (batting.length === 0 && bowling.length === 0) {
    return (
      <EmptyState icon="fa-lightbulb" tone="info" title="No insights yet">
        Insights show up once they've batted or bowled in a match.
      </EmptyState>
    );
  }

  // ---- Scoring ----
  const count = (test: (b: CricketBall) => boolean) => faced.filter(test).length;
  const dots = count((b) => b.runs === 0);
  const fours = count(isFour);
  const sixes = count(isSix);
  const runsOf = (n: number) => count((b) => b.runs === n && !isFour(b) && !isSix(b)) * n;
  const totalRuns = faced.reduce((sum, b) => sum + b.runs, 0);
  const running = runsOf(1) + runsOf(2) + runsOf(3);
  const boundaryRuns = fours * 4 + sixes * 6;

  // ---- Results ----
  const completed = played.filter((m) => m.status === "completed" && sideOf(m) !== -1);
  const won = completed.filter((m) => m.winner !== null && m.winner === sideOf(m));
  const bigScoreMatches = completed.filter((m) => batting.some((b) => b.match.id === m.id && b.runs >= 30));
  const bigScoreWins = bigScoreMatches.filter((m) => m.winner === sideOf(m));
  const wicketMatches = completed.filter((m) => bowling.some((b) => b.match.id === m.id && b.wickets > 0));
  const wicketWins = wicketMatches.filter((m) => m.winner === sideOf(m));

  // ---- Opponents ----
  const opponents = new Map<string, { name: string; matches: number; runs: number; wickets: number; won: number; done: number }>();
  for (const match of played) {
    const side = sideOf(match);
    if (side === -1) continue;
    const name = match.teams[1 - side].name;
    const key = name.trim().toLowerCase();
    const row = opponents.get(key) ?? { name, matches: 0, runs: 0, wickets: 0, won: 0, done: 0 };
    row.matches += 1;
    row.runs += batting.filter((b) => b.match.id === match.id).reduce((s, b) => s + b.runs, 0);
    row.wickets += bowling.filter((b) => b.match.id === match.id).reduce((s, b) => s + b.wickets, 0);
    if (match.status === "completed") row.done += 1;
    if (match.status === "completed" && match.winner === side) row.won += 1;
    opponents.set(key, row);
  }
  const opponentRows = [...opponents.values()].sort((a, b) => b.matches - a.matches || b.runs - a.runs).slice(0, 8);

  // ---- Shots ----
  const shots: Shot[] = faced
    .filter((b) => b.shotX !== null && b.shotX !== undefined && b.shotY !== null && b.shotY !== undefined)
    .map((b) => ({ x: b.shotX!, y: b.shotY!, runs: b.runs, boundary: b.boundary, wicket: b.dismissedId === id && isWicket(b) }));
  const shotFours = shots.filter((s) => s.boundary && s.runs === 4).length;
  const shotSixes = shots.filter((s) => s.boundary && s.runs === 6).length;

  const notOuts = batting.filter((b) => !b.out).length;
  const wicketSpells = bowling.filter((b) => b.wickets > 0).length;
  let card = 0;

  return (
    <div className="cv-insights">
      <Showcase batting={batting} bowling={bowling} wickets={taken.length} winShare={completed.length ? won.length / completed.length : null} />

      {faced.length > 0 && (
        <InsightCard
          icon="fa-baseball-bat-ball"
          index={card++}
          title="How they score"
          sub={
            <>
              <strong>{totalRuns}</strong> runs off {faced.length} balls
            </>
          }
          ring={totalRuns ? { share: boundaryRuns / totalRuns, label: "in 4s & 6s" } : undefined}
        >
          <Lead
            items={[
              ["Dot balls", pct(dots, faced.length)],
              ["Boundary balls", pct(fours + sixes, faced.length)],
              ["Balls a boundary", fours + sixes ? (faced.length / (fours + sixes)).toFixed(1) : "–"],
            ]}
          />
          <Share
            title="Where the runs come from"
            summary={`${totalRuns} runs`}
            parts={[
              { label: "Running", value: running, color: "var(--series-slate)" },
              { label: "Fours", value: fours * 4, color: "var(--primary-fill)" },
              { label: "Sixes", value: sixes * 6, color: "rgb(var(--brand-amber-rgb))" },
              { label: "Other", value: totalRuns - running - boundaryRuns, color: "var(--adm-line-strong)" },
            ]}
          />
          <Rest
            items={[
              ["Singles", count((b) => b.runs === 1)],
              ["Twos / threes", `${count((b) => b.runs === 2)} / ${count((b) => b.runs === 3)}`],
              ["Fours / sixes", `${fours} / ${sixes}`],
              ["Dot balls", dots],
            ]}
          />
        </InsightCard>
      )}

      {batting.length > 0 && (
        <InsightCard
          icon="fa-person-walking-arrow-right"
          index={card++}
          title="How they get out"
          sub={
            <>
              <strong>{outs.length}</strong> out in {batting.length} innings
            </>
          }
          ring={{ share: notOuts / batting.length, label: "not out" }}
        >
          <Lead
            items={[
              ["Innings", batting.length],
              ["Not outs", notOuts],
              ["Balls an out", outs.length ? (faced.length / outs.length).toFixed(1) : "–"],
            ]}
          />
          {outs.length > 0 && <Share title="Dismissals" summary={`${outs.length} out`} parts={parts(outs.map((b) => b.wicketType!))} />}
        </InsightCard>
      )}

      {bowling.length > 0 && (
        <InsightCard
          icon="fa-baseball"
          index={card++}
          title="Wickets they take"
          sub={
            <>
              <strong>{taken.length}</strong> wickets in {bowling.length} spells
            </>
          }
          ring={{ share: wicketSpells / bowling.length, label: "with a wkt" }}
        >
          <Lead
            items={[
              ["Wickets", taken.length],
              ["Spells", bowling.length],
              ["3+ hauls", bowling.filter((b) => b.wickets >= 3).length],
            ]}
          />
          {taken.length > 0 && (
            <Share title="How they got them" summary={`${taken.length} wickets`} parts={parts(taken.map((b) => b.wicketType!))} />
          )}
        </InsightCard>
      )}

      {completed.length > 0 && (
        <InsightCard
          icon="fa-trophy"
          index={card++}
          title="Results"
          sub={
            <>
              Won <strong>{won.length}</strong> of {completed.length} finished matches
            </>
          }
          ring={{ share: won.length / completed.length, label: "won" }}
        >
          <Lead
            items={[
              ["Won", won.length],
              ["Lost or tied", completed.length - won.length],
              ["Win rate", pct(won.length, completed.length)],
            ]}
          />
          <Rest
            items={[
              ["Wins when they make 30+", bigScoreMatches.length ? `${pct(bigScoreWins.length, bigScoreMatches.length)} of ${bigScoreMatches.length}` : "–"],
              ["Wins when they take a wicket", wicketMatches.length ? `${pct(wicketWins.length, wicketMatches.length)} of ${wicketMatches.length}` : "–"],
            ]}
          />
        </InsightCard>
      )}

      {shots.length > 0 && (
        <InsightCard
          icon="fa-location-crosshairs"
          index={card++}
          title="Shot map"
          sub={
            <>
              <strong>{shots.length}</strong> shots marked · {shotFours} fours, {shotSixes} sixes
            </>
          }
        >
          <div className="cv-ins-ground">
            <ShotGround shots={shots} leftHanded={player.battingStyle === "left-hand"} label={`${player.name}'s shots`} />
            <ShotLegend />
          </div>
        </InsightCard>
      )}

      {opponentRows.length > 0 && (
        <InsightCard
          icon="fa-people-arrows"
          index={card++}
          title="Against each team"
          sub={
            <>
              <strong>{opponents.size}</strong> {opponents.size === 1 ? "team" : "teams"} played
            </>
          }
        >
          <ul className="cv-ins-teams">
            {opponentRows.map((row, i) => (
              <li key={row.name} style={stagger(i)}>
                <span className="cv-ins-team-name">
                  <strong>{row.name}</strong>
                  <small>
                    {row.matches} played · {row.won} won
                  </small>
                  <span className="cv-ins-track" aria-hidden="true">
                    <span style={{ width: `${row.done ? Math.round((row.won / row.done) * 100) : 0}%` }}></span>
                  </span>
                </span>
                <span className="cv-ins-team-fig">
                  {row.runs}
                  <small>runs</small>
                </span>
                <span className="cv-ins-team-fig">
                  {row.wickets}
                  <small>wkts</small>
                </span>
              </li>
            ))}
          </ul>
        </InsightCard>
      )}
    </div>
  );
}
