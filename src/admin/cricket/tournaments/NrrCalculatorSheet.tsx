import { useState, useMemo } from "react";
import type { CricketMatch, CricketTournament } from "../../../api/types";
import { pointsTable, runsPerOver, type PointsRow } from "../stats";
import { BottomSheet } from "../BottomSheet";
import InputComp from "../../dms/components/InputComp";
import { PillSelect } from "../PillSelect";
import { useSwipeTabs } from "../../useSwipeTabs";
import { SwipePanels } from "../../SwipePanels";

// Cricket overs to decimal overs (e.g. 18.2 overs = 18 + 2/6 = 18.333)
export function parseOversToDecimal(oversVal: number | string): number {
  const str = String(oversVal).trim();
  if (!str) return 0;
  const parts = str.split(".");
  const completed = parseInt(parts[0], 10) || 0;
  const balls = parts.length > 1 ? parseInt(parts[1], 10) || 0 : 0;
  return completed + Math.min(balls, 5) / 6;
}

const signed = (n: number) => (n >= 0 ? `+${n.toFixed(3)}` : n.toFixed(3));
const oversFromBalls = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;
const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

// ===== Scenario solver =====

type Goal = { kind: "top"; n: number } | { kind: "above"; team: number };

function parseGoal(value: string): Goal {
  const [kind, num] = value.split(":");
  return kind === "above" ? { kind: "above", team: Number(num) } : { kind: "top", n: Number(num) || 1 };
}

interface Outcome {
  meWins: boolean;
  meRuns: number;
  meBalls: number;
  oppRuns: number;
  oppBalls: number;
}

interface Checked {
  ok: boolean;
  position: number;
  nrr: number;
}

// The table with one more result in it, ranked as the points table ranks:
// points, then NRR, then wins.
function rankWith(rows: PointsRow[], me: number, opp: number, o: Outcome) {
  return rows.map((row) => {
    if (row.teamIndex !== me && row.teamIndex !== opp) return row;
    const isMe = row.teamIndex === me;
    const won = isMe === o.meWins;
    const runsFor = row.runsFor + (isMe ? o.meRuns : o.oppRuns);
    const ballsFor = row.ballsFor + (isMe ? o.meBalls : o.oppBalls);
    const runsAgainst = row.runsAgainst + (isMe ? o.oppRuns : o.meRuns);
    const ballsAgainst = row.ballsAgainst + (isMe ? o.oppBalls : o.meBalls);
    return {
      ...row,
      played: row.played + 1,
      won: row.won + (won ? 1 : 0),
      lost: row.lost + (won ? 0 : 1),
      points: row.points + (won ? 2 : 0),
      runsFor,
      ballsFor,
      runsAgainst,
      ballsAgainst,
      nrr: runsPerOver(runsFor, ballsFor) - runsPerOver(runsAgainst, ballsAgainst),
    };
  });
}

// Whether `other` finishes ahead of `mine`. Dead level counts as ahead:
// the answer should be safe, not a coin toss on the last tie-breaker.
const EPS = 1e-9;
const isAhead = (other: PointsRow, mine: PointsRow) =>
  other.points !== mine.points
    ? other.points > mine.points
    : Math.abs(other.nrr - mine.nrr) > EPS
      ? other.nrr > mine.nrr
      : other.won >= mine.won;

function check(rows: PointsRow[], me: number, opp: number, goal: Goal, o: Outcome): Checked {
  const table = rankWith(rows, me, opp, o);
  const mine = table.find((r) => r.teamIndex === me)!;
  const ahead = table.filter((r) => r.teamIndex !== me && isAhead(r, mine));
  const ok =
    goal.kind === "top" ? ahead.length < goal.n : !ahead.some((r) => r.teamIndex === goal.team) && goal.team !== me;
  return { ok, position: ahead.length + 1, nrr: mine.nrr };
}

export interface ScenarioSide {
  // Every result of this kind meets the goal / none does / it depends.
  verdict: "always" | "never" | "line";
  // The line: the slowest chase / most runs conceded (win), or the quickest
  // the opponent may chase / fewest you may make (loss). Runs or balls.
  limit: number;
  at: Checked;
}

function sideOf(results: { value: number; c: Checked }[]): ScenarioSide {
  // `results` runs from the best result for you to the worst.
  const passing = results.filter((r) => r.c.ok);
  if (passing.length === 0) return { verdict: "never", limit: 0, at: results[0].c };
  // The worst result that still meets the goal.
  const last = passing.at(-1)!;
  return { verdict: passing.length === results.length ? "always" : "line", limit: last.value, at: last.c };
}

function solveScenario(
  rows: PointsRow[],
  p: { me: number; opp: number; goal: Goal; meBatsFirst: boolean; firstScore: number; fullBalls: number },
) {
  const { me, opp, goal, meBatsFirst, firstScore: s, fullBalls: f } = p;
  const run = (o: Outcome) => check(rows, me, opp, goal, o);
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (meBatsFirst) {
    // Win: they're held to y (< s), off the full overs (all out counts as full).
    const win = sideOf(
      range(0, s - 1).map((y) => ({ value: y, c: run({ meWins: true, meRuns: s, meBalls: f, oppRuns: y, oppBalls: f }) })),
    );
    // Loss: they reach s + 1 in b balls; the later, the better for you.
    const loss = sideOf(
      range(1, f)
        .reverse()
        .map((b) => ({ value: b, c: run({ meWins: false, meRuns: s, meBalls: f, oppRuns: s + 1, oppBalls: b }) })),
    );
    return { meBatsFirst, firstScore: s, fullBalls: f, win, loss };
  }
  // Win: you reach s + 1 in b balls; the sooner, the better.
  const win = sideOf(
    range(1, f).map((b) => ({ value: b, c: run({ meWins: true, meRuns: s + 1, meBalls: b, oppRuns: s, oppBalls: f }) })),
  );
  // Loss: you make y (< s) off the full overs; the more, the better.
  const loss = sideOf(
    range(0, s - 1)
      .reverse()
      .map((y) => ({ value: y, c: run({ meWins: false, meRuns: y, meBalls: f, oppRuns: s, oppBalls: f }) })),
  );
  return { meBatsFirst, firstScore: s, fullBalls: f, win, loss };
}

// The answer card under each calculator: one big figure, what it means, and
// the numbers behind it.
function NrrResult({
  good,
  kicker,
  chip,
  label,
  value,
  unit,
  sub,
  stats,
}: {
  good: boolean;
  kicker?: string;
  chip?: string;
  label: string;
  value: string;
  unit?: string;
  sub: string;
  stats: [string, string][];
}) {
  return (
    <section className={`cricket-nrr-result ${good ? "is-good" : "is-warn"}`} aria-live="polite">
      {(kicker || chip) && (
        <header className="cricket-nrr-result-head">
          {kicker && (
            <span className="cricket-nrr-result-kicker">
              <i className={`fa-solid ${good ? "fa-arrow-trend-up" : "fa-circle-exclamation"}`} aria-hidden="true"></i>
              {kicker}
            </span>
          )}
          {chip && <span className="cricket-nrr-result-chip">{chip}</span>}
        </header>
      )}
      <div className="cricket-nrr-result-hero">
        <span className="cricket-nrr-result-label">{label}</span>
        <strong className="cricket-nrr-result-value">
          {value}
          {unit && <small> {unit}</small>}
        </strong>
        <span className="cricket-nrr-result-sub">{sub}</span>
      </div>
      <dl className="cricket-nrr-result-stats">
        {stats.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function NrrCalculatorSheet({
  tournament,
  matches = [],
  onClose,
}: {
  tournament?: CricketTournament;
  matches?: CricketMatch[];
  onClose: () => void;
}) {
  const standings: PointsRow[] = useMemo(() => {
    if (!tournament) return [];
    return pointsTable(tournament, matches);
  }, [tournament, matches]);

  const hasTournament = tournament && tournament.teams.length >= 2;
  const [tab, setTab] = useState<"tournament" | "custom">(hasTournament ? "tournament" : "custom");
  const swipeRef = useSwipeTabs(hasTournament ? (["tournament", "custom"] as const) : (["custom"] as const), tab, setTab);

  // Tournament simulator state
  const teamCount = tournament?.teams.length ?? 0;
  const [teamAIdx, setTeamAIdx] = useState<number>(() => standings[0]?.teamIndex ?? 0);
  const [teamBIdx, setTeamBIdx] = useState<number>(() => standings.at(-1)?.teamIndex ?? 1);
  const [goal, setGoal] = useState<string>(() => {
    const qualify = tournament?.format?.phases.find((p) => p.kind === "round-robin" && p.qualify > 0)?.qualify ?? 2;
    return `top:${Math.max(1, Math.min(qualify, teamCount - 1))}`;
  });
  const [scenarioOvers, setScenarioOvers] = useState<string>(String(tournament?.overs ?? 20));
  const [targetScore, setTargetScore] = useState<string>("150");
  const [mode, setMode] = useState<"chasing" | "defending">("chasing");

  // Custom standalone calculator state
  const [customRunsFor, setCustomRunsFor] = useState<string>("180");
  const [customOversFor, setCustomOversFor] = useState<string>("20");
  const [customRunsAgainst, setCustomRunsAgainst] = useState<string>("150");
  const [customOversAgainst, setCustomOversAgainst] = useState<string>("20");

  // Calculate standalone NRR
  const customNrr = useMemo(() => {
    const rf = parseFloat(customRunsFor) || 0;
    const ofDec = parseOversToDecimal(customOversFor);
    const ra = parseFloat(customRunsAgainst) || 0;
    const oaDec = parseOversToDecimal(customOversAgainst);

    const forRate = ofDec > 0 ? rf / ofDec : 0;
    const againstRate = oaDec > 0 ? ra / oaDec : 0;
    const nrr = forRate - againstRate;

    return {
      forRate,
      againstRate,
      nrr,
    };
  }, [customRunsFor, customOversFor, customRunsAgainst, customOversAgainst]);

  const teamARow = standings.find((r) => r.teamIndex === teamAIdx);
  const oppIdx = teamBIdx === teamAIdx ? (standings.find((r) => r.teamIndex !== teamAIdx)?.teamIndex ?? -1) : teamBIdx;
  const teamName = (idx: number) => tournament?.teams[idx]?.name ?? "Team";

  // Scenario simulator: plays out every result of the match against the
  // opponent, wins and losses, re-ranks the whole table each time and finds
  // the line between the results that meet the goal and those that don't.
  const simulation = useMemo(() => {
    if (!teamARow || oppIdx < 0) return null;
    const firstScore = Math.floor(parseFloat(targetScore) || 0);
    const fullBalls = Math.round(parseOversToDecimal(scenarioOvers) * 6);
    if (firstScore <= 0 || fullBalls <= 0) return null;
    return solveScenario(standings, {
      me: teamAIdx,
      opp: oppIdx,
      goal: parseGoal(goal),
      meBatsFirst: mode === "defending",
      firstScore,
      fullBalls,
    });
  }, [standings, teamARow, teamAIdx, oppIdx, goal, scenarioOvers, targetScore, mode]);

  const goalText = (() => {
    const g = parseGoal(goal);
    return g.kind === "top" ? (g.n === 1 ? "finish top" : `stay in the top ${g.n}`) : `finish above ${teamName(g.team)}`;
  })();

  const teamLabel = (idx: number) => {
    const at = standings.findIndex((r) => r.teamIndex === idx);
    const row = standings[at];
    return `${teamName(idx)} (${ordinal(at + 1)}, NRR ${signed(row?.nrr ?? 0)})`;
  };

  // One answer card: what a win (or a loss) has to look like.
  const sideCard = (kind: "win" | "loss", sim: NonNullable<typeof simulation>) => {
    const side = kind === "win" ? sim.win : sim.loss;
    const s = sim.firstScore;
    const me = teamName(teamAIdx);
    const opp = teamName(oppIdx);
    const never = side.verdict === "never";
    const always = side.verdict === "always";
    let body: { label: string; value: string; unit?: string; sub: string };
    if (kind === "win") {
      if (never)
        body = {
          label: `Beating ${opp}`,
          value: "Not enough",
          sub: sim.meBatsFirst
            ? `Even bowling ${opp} out for 0 doesn't let ${me} ${goalText}.`
            : `Even chasing it off the first ball doesn't let ${me} ${goalText}.`,
        };
      else if (always) body = { label: `Beating ${opp}`, value: "Any win", sub: `Any win lets ${me} ${goalText}.` };
      else if (sim.meBatsFirst)
        body = {
          label: `Defending ${s}, hold ${opp} to`,
          value: String(side.limit),
          unit: "runs",
          sub: `Win by ${s - side.limit} runs or more`,
        };
      else
        body = {
          label: `Chase ${s + 1} within`,
          value: oversFromBalls(side.limit),
          unit: "ov",
          sub: `${side.limit} balls or fewer`,
        };
    } else {
      if (never) body = { label: `Losing to ${opp}`, value: "Out", sub: `Any loss stops ${me} from being able to ${goalText}.` };
      else if (always) body = { label: `Losing to ${opp}`, value: "Still safe", sub: `${me} can ${goalText} whatever the margin.` };
      else if (sim.meBatsFirst)
        body = {
          label: `If ${opp} chase ${s + 1}, make it take at least`,
          value: oversFromBalls(side.limit),
          unit: "ov",
          sub: `${side.limit} balls or more`,
        };
      else
        body = {
          label: `If you fall short of ${s + 1}, make at least`,
          value: String(side.limit),
          unit: "runs",
          sub: `Lose by ${s - side.limit} runs or fewer`,
        };
    }
    const nowAt = standings.findIndex((r) => r.teamIndex === teamAIdx) + 1;
    return {
      good: !never,
      kicker: kind === "win" ? "If you win" : "If you lose",
      chip: goalText.charAt(0).toUpperCase() + goalText.slice(1),
      ...body,
      stats: [
        ["Now", `${ordinal(nowAt)} · ${signed(teamARow?.nrr ?? 0)}`],
        [never ? "Best case place" : always ? "Worst case place" : "Place at the line", ordinal(side.at.position)],
        [never ? "Best case NRR" : always ? "Worst case NRR" : "NRR at the line", signed(side.at.nrr)],
      ] as [string, string][],
    };
  };

  return (
    <BottomSheet title="Net Run Rate (NRR) Calculator" icon="fa-solid fa-calculator" onClose={onClose} wide>
      <div className="cricket-squad-toolbar mb-3">
        <div ref={swipeRef} className="admin-segmented cricket-tabs is-justified" role="tablist">
          {hasTournament && (
            <button
              type="button"
              className={tab === "tournament" ? "active" : ""}
              onClick={() => setTab("tournament")}
            >
              Tournament Simulator
            </button>
          )}
          <button type="button" className={tab === "custom" ? "active" : ""} onClick={() => setTab("custom")}>
            Custom Calculator
          </button>
        </div>
      </div>

      <SwipePanels swipe={swipeRef} values={hasTournament ? (["tournament", "custom"] as const) : (["custom"] as const)} current={tab}>
        {(tab) => (
          <>
            {tab === "tournament" && hasTournament && (
              <div className="cricket-nrr-simulator d-flex flex-column gap-3">
                <div className="row g-2">
                  <div className="col-12 col-sm-6">
                    <label className="cricket-sheet-label mb-1">Your Team</label>
                    <PillSelect
                      label="Your Team"
                      value={String(teamAIdx)}
                      options={tournament.teams.map((_, idx) => ({ value: String(idx), label: teamLabel(idx) }))}
                      onChange={(val) => {
                        const idx = Number(val);
                        setTeamAIdx(idx);
                        if (goal === `above:${idx}`) setGoal("top:1");
                      }}
                      className="w-100"
                    />
                  </div>
                  <div className="col-12 col-sm-6">
                    <label className="cricket-sheet-label mb-1">Playing Against</label>
                    <PillSelect
                      label="Playing Against"
                      value={String(oppIdx)}
                      options={tournament.teams
                        .map((_, idx) => idx)
                        .filter((idx) => idx !== teamAIdx)
                        .map((idx) => ({ value: String(idx), label: teamLabel(idx) }))}
                      onChange={(val) => setTeamBIdx(Number(val))}
                      className="w-100"
                    />
                  </div>
                  <div className="col-12">
                    <label className="cricket-sheet-label mb-1">Goal</label>
                    <PillSelect
                      label="Goal"
                      value={goal}
                      options={[
                        ...Array.from({ length: teamCount - 1 }, (_, i) => ({
                          value: `top:${i + 1}`,
                          label: i === 0 ? "Finish top" : `Finish in the top ${i + 1}`,
                        })),
                        ...tournament.teams
                          .map((_, idx) => idx)
                          .filter((idx) => idx !== teamAIdx)
                          .map((idx) => ({ value: `above:${idx}`, label: `Finish above ${teamName(idx)}` })),
                      ]}
                      onChange={setGoal}
                      className="w-100"
                    />
                  </div>
                </div>

                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className={`cricket-nrr-mode-btn flex-fill ${mode === "chasing" ? "is-active" : ""}`}
                    onClick={() => setMode("chasing")}
                  >
                    <i className="fa-solid fa-baseball-bat-ball" aria-hidden="true"></i> Chasing Target
                  </button>
                  <button
                    type="button"
                    className={`cricket-nrr-mode-btn flex-fill ${mode === "defending" ? "is-active" : ""}`}
                    onClick={() => setMode("defending")}
                  >
                    <i className="fa-solid fa-shield-halved" aria-hidden="true"></i> Defending Total
                  </button>
                </div>

                <div className="row g-2">
                  <div className="col-6">
                    <InputComp
                      label={mode === "chasing" ? "Opponent Score" : "Your 1st Innings Total"}
                      type="number"
                      value={targetScore}
                      onChange={(e) => setTargetScore(e.target.value)}
                    />
                  </div>
                  <div className="col-6">
                    <InputComp
                      label="Match Overs"
                      type="number"
                      value={scenarioOvers}
                      onChange={(e) => setScenarioOvers(e.target.value)}
                    />
                  </div>
                </div>

                {simulation && (
                  <>
                    <NrrResult {...sideCard("win", simulation)} />
                    <NrrResult {...sideCard("loss", simulation)} />
                    <small className="text-muted">
                      Takes the table as it stands with only this match added. A losing chase is counted as reached
                      with the next run; ties and no results aren't covered.
                    </small>
                  </>
                )}
              </div>
            )}

            {tab === "custom" && (
              <div className="cricket-custom-nrr d-flex flex-column gap-3">
                <div className="row g-2">
                  <div className="col-12 col-sm-6 border rounded-3 p-3">
                    <h5 className="fs-6 fw-bold text-success mb-2">Batting (Runs For)</h5>
                    <div className="row g-2">
                      <div className="col-6">
                        <InputComp
                          label="Total Runs"
                          type="number"
                          value={customRunsFor}
                          onChange={(e) => setCustomRunsFor(e.target.value)}
                        />
                      </div>
                      <div className="col-6">
                        <InputComp
                          label="Overs (e.g. 20 or 18.3)"
                          type="text"
                          value={customOversFor}
                          onChange={(e) => setCustomOversFor(e.target.value)}
                        />
                      </div>
                    </div>
                    <small className="text-muted d-block mt-2">
                      Run Rate: <strong>{customNrr.forRate.toFixed(3)}</strong>
                    </small>
                  </div>

                  <div className="col-12 col-sm-6 border rounded-3 p-3">
                    <h5 className="fs-6 fw-bold text-danger mb-2">Bowling (Runs Against)</h5>
                    <div className="row g-2">
                      <div className="col-6">
                        <InputComp
                          label="Runs Conceded"
                          type="number"
                          value={customRunsAgainst}
                          onChange={(e) => setCustomRunsAgainst(e.target.value)}
                        />
                      </div>
                      <div className="col-6">
                        <InputComp
                          label="Overs Bowled"
                          type="text"
                          value={customOversAgainst}
                          onChange={(e) => setCustomOversAgainst(e.target.value)}
                        />
                      </div>
                    </div>
                    <small className="text-muted d-block mt-2">
                      Against Rate: <strong>{customNrr.againstRate.toFixed(3)}</strong>
                    </small>
                  </div>
                </div>

                <NrrResult
                  good={customNrr.nrr >= 0}
                  label="Net run rate"
                  value={signed(customNrr.nrr)}
                  sub="Batting run rate minus bowling run rate"
                  stats={[
                    ["Batting RR", customNrr.forRate.toFixed(3)],
                    ["Bowling RR", customNrr.againstRate.toFixed(3)],
                  ]}
                />
              </div>
            )}
          </>
        )}
      </SwipePanels>
    </BottomSheet>
  );
}
