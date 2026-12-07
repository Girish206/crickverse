import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { CricketMatch, CricketPlayer } from "../../../api/types";
import { ShotGround, ShotLegend, type Shot } from "../matches/ShotMap";
import { usePlayerNames } from "../matches/matchUtils";
import { InsightCard, Lead, Rest, Share, stagger } from "../players/InsightCard";
import { PALETTE, parts } from "../players/PlayerInsights";
import { dismissalText, isFour, isSix, isWicket, strikeRate } from "../stats";
import { batTotals, battingInnings, byOpponent, mostOf, PHASES, type BatInnings } from "./perfData";
import { Bars, dateText, fixed, FORM, FormChart, MoreList, NoData, pct, PerfHero, PhaseTiles, PitchGrid, SplitTable } from "./PerfParts";

// My Performance's Batting tab: the headline, then a card a question —
// how am I going lately, how big do I go, how do I score, when in the
// innings, how quickly I get going, how I get out, where I hit it, when it
// counts, against whom — and every innings.

const scoreTone = (b: BatInnings) => (b.runs >= 50 ? "is-big" : b.runs >= 30 ? "is-good" : "");
const scoreText = (b: BatInnings) => `${b.runs}${b.out ? "" : "*"}`;

export function BattingTab({ player, matches }: { player: CricketPlayer; matches: CricketMatch[] }) {
  const nameOf = usePlayerNames();
  const innings = useMemo(() => battingInnings(matches, player.id), [matches, player.id]);
  if (innings.length === 0) {
    return (
      <NoData icon="fa-baseball-bat-ball" title="No batting yet">
        Your innings show up here once you've batted in a match.
      </NoData>
    );
  }

  const all = batTotals(innings);
  const { runs, balls, outs } = all;
  const fours = innings.reduce((n, b) => n + b.fours, 0);
  const sixes = innings.reduce((n, b) => n + b.sixes, 0);
  const dots = innings.reduce((n, b) => n + b.dots, 0);
  const notOuts = innings.length - outs;
  const thirties = innings.filter((b) => b.runs >= 30 && b.runs < 50).length;
  const fifties = innings.filter((b) => b.runs >= 50 && b.runs < 100).length;
  const hundreds = innings.filter((b) => b.runs >= 100).length;
  const ducks = innings.filter((b) => b.runs === 0 && b.out).length;
  const boundaryRuns = fours * 4 + sixes * 6;
  let card = 0;

  // ---- Lately: the last five against the rest, in runs an innings ----
  const recent = innings.slice(0, 5);
  const recentPer = recent.reduce((n, b) => n + b.runs, 0) / recent.length;
  const overallPer = runs / innings.length;
  const trend =
    innings.length >= 6
      ? {
          tone: (recentPer > overallPer * 1.1 ? "up" : recentPer < overallPer * 0.9 ? "down" : "") as "up" | "down" | "",
          text: (
            <>
              Last 5 innings: <strong>{recentPer.toFixed(1)}</strong> runs an innings, against {overallPer.toFixed(1)} over all
            </>
          ),
        }
      : null;

  // ---- How big ----
  const bands = [
    { label: "Ducks", test: (b: BatInnings) => b.runs === 0 && b.out, tone: "bad" as const },
    { label: "0–9", test: (b: BatInnings) => b.runs < 10 && !(b.runs === 0 && b.out) },
    { label: "10–19", test: (b: BatInnings) => b.runs >= 10 && b.runs < 20 },
    { label: "20–29", test: (b: BatInnings) => b.runs >= 20 && b.runs < 30 },
    { label: "30–49", test: (b: BatInnings) => b.runs >= 30 && b.runs < 50, tone: "good" as const },
    { label: "50–99", test: (b: BatInnings) => b.runs >= 50 && b.runs < 100, tone: "big" as const },
    { label: "100+", test: (b: BatInnings) => b.runs >= 100, tone: "big" as const },
  ].map((band) => {
    const n = innings.filter(band.test).length;
    return { label: band.label, value: n, note: pct(n, innings.length), tone: band.tone };
  });
  const doubleFigures = innings.filter((b) => b.runs >= 10).length;
  const thirtyPlus = thirties + fifties + hundreds;

  // ---- How they score: every ball faced ----
  const faced = innings.flatMap((b) => b.faced);
  const legalFaced = faced.filter((f) => f.ball.extraType !== "wide");
  const count = (test: (r: number, f: (typeof faced)[number]) => boolean) => legalFaced.filter((f) => test(f.ball.runs, f)).length;
  const ones = count((r) => r === 1);
  const twos = count((r) => r === 2);
  const threes = count((r) => r === 3);
  const running = runs - boundaryRuns;

  // ---- When in the innings ----
  const phaseTiles = PHASES.map((phase) => {
    const inPhase = legalFaced.filter((f) => f.phase === phase.value);
    const r = inPhase.reduce((n, f) => n + f.ball.runs, 0);
    const out = innings.filter((b) => b.outPhase === phase.value).length;
    const boundaries = inPhase.filter((f) => isFour(f.ball) || isSix(f.ball)).length;
    return { phase, balls: inPhase.length, runs: r, out, boundaries, dots: inPhase.filter((f) => f.ball.runs === 0).length };
  });
  const phaseKnown = phaseTiles.some((p) => p.balls > 0);
  const bestSr = Math.max(1, ...phaseTiles.map((p) => (p.balls ? (p.runs * 100) / p.balls : 0)));

  // ---- Getting going: balls into the innings ----
  const stages = [
    { label: "Balls 1–10", from: 1, to: 10 },
    { label: "Balls 11–20", from: 11, to: 20 },
    { label: "Balls 21–30", from: 21, to: 30 },
    { label: "Ball 31 on", from: 31, to: Infinity },
  ].map((stage) => {
    const inStage = legalFaced.filter((f) => f.nth >= stage.from && f.nth <= stage.to);
    const r = inStage.reduce((n, f) => n + f.ball.runs, 0);
    const out = innings.filter((b) => b.out && Math.max(1, b.balls) >= stage.from && Math.max(1, b.balls) <= stage.to).length;
    return { ...stage, balls: inStage.length, runs: r, out };
  });
  const earlyOuts = stages[0].out;
  const settled = stages.slice(2).reduce((acc, s) => ({ runs: acc.runs + s.runs, balls: acc.balls + s.balls }), { runs: 0, balls: 0 });

  // ---- How they get out ----
  const outBalls = innings.filter((b) => b.out && b.outBall).map((b) => b.outBall!);
  const bowlerOuts = mostOf(outBalls.filter((b) => b.wicketType !== "run-out").map((b) => b.bowlerId));
  const catchers = mostOf(outBalls.filter((b) => (b.wicketType === "caught" || b.wicketType === "caught-behind") && b.fielderId !== null).map((b) => b.fielderId!), 1);

  // ---- Where they hit it ----
  const shots: Shot[] = faced
    .filter((f) => f.ball.shotX != null && f.ball.shotY != null)
    .map((f) => ({ x: f.ball.shotX!, y: f.ball.shotY!, runs: f.ball.runs, boundary: f.ball.boundary, wicket: f.ball.dismissedId === player.id && isWicket(f.ball) }));
  const shotTypes = new Map<string, { runs: number; balls: number }>();
  for (const f of faced) {
    if (!f.ball.shotType) continue;
    const row = shotTypes.get(f.ball.shotType) ?? { runs: 0, balls: 0 };
    row.runs += f.ball.runs;
    row.balls += 1;
    shotTypes.set(f.ball.shotType, row);
  }
  const topShots = [...shotTypes.entries()].sort((a, b) => b[1].runs - a[1].runs || b[1].balls - a[1].balls);
  const pitched = faced.map((f) => f.ball).filter((b) => b.pitchLength && b.pitchLine);

  // ---- When it counts ----
  const splitRow = (label: string, list: BatInnings[]) => {
    const t = batTotals(list);
    return [label, t.innings, t.runs, fixed(t.average), fixed(t.strikeRate), t.high];
  };
  const splits = [
    ["Batting first", innings.filter((b) => b.first)],
    ["Chasing", innings.filter((b) => !b.first)],
    ["In wins", innings.filter((b) => b.result === "won")],
    ["In losses", innings.filter((b) => b.result === "lost")],
  ] as const;
  const shownSplits = splits.filter(([, list]) => list.length > 0);
  const bigKnocks = innings.filter((b) => b.runs >= 30 && b.result !== "other");
  const decided = innings.filter((b) => b.result !== "other");

  // ---- Position ----
  const positions = [
    { label: "Opening (1–2)", test: (p: number) => p <= 2 },
    { label: "Top order (3–4)", test: (p: number) => p >= 3 && p <= 4 },
    { label: "Middle (5–7)", test: (p: number) => p >= 5 && p <= 7 },
    { label: "Lower (8+)", test: (p: number) => p >= 8 },
  ]
    .map((band) => ({ label: band.label, list: innings.filter((b) => band.test(b.position)) }))
    .filter((band) => band.list.length > 0);

  const opponents = byOpponent(innings);
  const best = [...innings].sort((a, b) => b.runs - a.runs || Number(a.out) - Number(b.out) || a.balls - b.balls).slice(0, 5);

  return (
    <div className="cv-insights">
      <PerfHero
        icon="fa-baseball-bat-ball"
        total={runs}
        totalLabel="runs"
        caption={`${innings.length} innings · ${balls} balls`}
        tiles={[
          ["Average", fixed(all.average, 2)],
          ["Strike rate", fixed(all.strikeRate)],
          ["Highest", all.high],
        ]}
        trend={trend}
        pills={(
          [
            ["Not outs", notOuts],
            ["30s", thirties],
            ["50s", fifties],
            ["100s", hundreds],
            ["4s", fours],
            ["6s", sixes],
          ] as [string, number][]
        ).filter(([label, n]) => n > 0 || label === "50s")}
      />

      <FormChart
        index={card++}
        title="Recent form"
        sub={`Your last ${Math.min(FORM, innings.length)} innings · runs`}
        average={outs ? runs / outs : null}
        averageLabel="avg"
        bars={innings.slice(0, FORM).map((b) => ({
          match: b.match,
          value: b.runs,
          label: scoreText(b),
          tone: b.runs >= 50 ? "is-big" : b.runs >= 30 ? "is-good" : b.out ? "" : "is-notout",
          title: `${scoreText(b)} (${b.balls}) vs ${b.opponent}, ${dateText(b.match)}`,
        }))}
      />

      <InsightCard
        icon="fa-layer-group"
        title="How big you go"
        index={card++}
        sub="Your innings by score"
        ring={{ share: doubleFigures / innings.length, label: "10 or more" }}
      >
        <Lead
          items={[
            ["30 or more", pct(thirtyPlus, innings.length)],
            ["30s made 50s", thirtyPlus ? pct(fifties + hundreds, thirtyPlus) : "–"],
            ["Ducks", ducks],
          ]}
        />
        <Bars rows={bands} />
      </InsightCard>

      <InsightCard
        icon="fa-coins"
        title="How you score"
        index={card++}
        sub={
          <>
            <strong>{runs}</strong> runs off {legalFaced.length} balls
          </>
        }
        ring={runs ? { share: boundaryRuns / runs, label: "in 4s & 6s" } : undefined}
      >
        <Lead
          items={[
            ["Dot balls", pct(dots, balls)],
            ["Boundary balls", pct(fours + sixes, balls)],
            ["Balls a boundary", fours + sixes ? (balls / (fours + sixes)).toFixed(1) : "–"],
          ]}
        />
        <Share
          title="Where the runs come from"
          summary={`${runs} runs`}
          parts={[
            { label: "Running", value: running, color: "var(--series-slate)" },
            { label: "Fours", value: fours * 4, color: "var(--primary-fill)" },
            { label: "Sixes", value: sixes * 6, color: "rgb(var(--brand-amber-rgb))" },
          ]}
        />
        <Share
          title="Every ball you faced"
          summary={`${legalFaced.length} balls`}
          parts={[
            { label: "Dots", value: count((r) => r === 0), color: "var(--adm-line-strong)" },
            { label: "Singles", value: ones, color: "var(--series-slate)" },
            { label: "2s & 3s", value: twos + threes, color: "rgba(var(--primary-rgb), 0.45)" },
            { label: "Fours", value: fours, color: "var(--primary-fill)" },
            { label: "Sixes", value: sixes, color: "rgb(var(--brand-amber-rgb))" },
          ]}
        />
        <Rest
          items={[
            ["Singles", ones],
            ["Twos / threes", `${twos} / ${threes}`],
            ["Fours / sixes", `${fours} / ${sixes}`],
            ["Runs a boundary", fours + sixes ? (boundaryRuns / (fours + sixes)).toFixed(1) : "–"],
            ["Strike rate without boundaries", fixed(legalFaced.length - fours - sixes ? (running * 100) / (legalFaced.length - fours - sixes) : null)],
            ["Most in an innings: 4s / 6s", `${Math.max(...innings.map((b) => b.fours))} / ${Math.max(...innings.map((b) => b.sixes))}`],
          ]}
        />
      </InsightCard>

      {phaseKnown && (
        <InsightCard icon="fa-hourglass-half" title="When in the innings" index={card++} sub="Strike rate in each part of the innings">
          <PhaseTiles
            items={phaseTiles.map((p) => {
              const sr = p.balls ? (p.runs * 100) / p.balls : 0;
              return {
                label: p.phase.label,
                value: sr.toFixed(0),
                valueLabel: "strike rate",
                sub: `${p.runs} off ${p.balls}`,
                fill: sr / bestSr,
                empty: p.balls === 0,
                bits: [
                  ["Outs", p.out],
                  ["Dots", pct(p.dots, p.balls)],
                  ["4s & 6s", p.boundaries],
                ],
              };
            })}
          />
        </InsightCard>
      )}

      <InsightCard icon="fa-gauge-high" title="Getting going" index={card++} sub="How you bat as your innings goes on">
        <Lead
          items={[
            ["Balls an innings", (balls / innings.length).toFixed(1)],
            ["Out inside 10 balls", outs ? `${earlyOuts} of ${outs}` : "–"],
            ["SR once set (20+)", settled.balls ? strikeRate(settled.runs, settled.balls) : "–"],
          ]}
        />
        <h3 className="cv-ins-label">
          <i className="fa-solid fa-chart-bar" aria-hidden="true"></i>
          Strike rate as you go
        </h3>
        <Bars
          rows={stages
            .filter((s) => s.balls > 0)
            .map((s) => ({
              label: s.label,
              value: s.balls ? (s.runs * 100) / s.balls : 0,
              shown: strikeRate(s.runs, s.balls),
              note: `${s.runs} off ${s.balls}${s.out ? ` · out ${s.out}×` : ""}`,
              tone: s.balls && (s.runs * 100) / s.balls >= 130 ? "big" : "",
            }))}
        />
      </InsightCard>

      <InsightCard
        icon="fa-person-walking-arrow-right"
        title="How you get out"
        index={card++}
        sub={
          <>
            <strong>{outs}</strong> out in {innings.length} innings
          </>
        }
        ring={{ share: notOuts / innings.length, label: "not out" }}
      >
        <Lead
          items={[
            ["Not outs", notOuts],
            ["Balls an out", outs ? (balls / outs).toFixed(1) : "–"],
            ["Ducks", ducks],
          ]}
        />
        {outBalls.length > 0 && <Share title="Dismissals" summary={`${outBalls.length} out`} parts={parts(outBalls.map((b) => b.wicketType!))} />}
        {(bowlerOuts.length > 0 || catchers.length > 0) && (
          <Rest
            items={[
              ...bowlerOuts.map(([id, n], i): [string, string] => [i === 0 ? "Got you out most" : "Then", `${nameOf(id)} · ${n}×`]),
              ...catchers.map(([id, n]): [string, string] => ["Caught you most", `${nameOf(id)} · ${n}×`]),
            ]}
          />
        )}
      </InsightCard>

      {(shots.length > 0 || topShots.length > 0) && (
        <InsightCard
          icon="fa-location-crosshairs"
          title="Where you hit it"
          index={card++}
          sub={shots.length ? `${shots.length} shots marked by the scorer` : "Shots the scorer marked"}
        >
          {shots.length > 0 && (
            <div className="cv-ins-ground">
              <ShotGround shots={shots} leftHanded={player.battingStyle === "left-hand"} label="Your shots" />
              <ShotLegend />
            </div>
          )}
          {topShots.length > 0 && (
            <Share
              title="Runs by shot"
              summary={`${topShots.length} shots`}
              parts={topShots.slice(0, 8).map(([type, row], i) => ({
                label: type,
                value: row.runs,
                shown: `${row.runs} (${row.balls})`,
                color: PALETTE[i % PALETTE.length],
              }))}
            />
          )}
        </InsightCard>
      )}

      {pitched.length > 0 && (
        <InsightCard icon="fa-table-cells" title="Where they bowl to you" index={card++} sub="Line and length of the balls you faced">
          <PitchGrid balls={pitched} caption="Your end is at the top; lines are for a right-hander." />
        </InsightCard>
      )}

      {shownSplits.length > 0 && (
        <InsightCard
          icon="fa-scale-unbalanced"
          title="When it counts"
          index={card++}
          sub={bigKnocks.length ? `Your side won ${pct(bigKnocks.filter((b) => b.result === "won").length, bigKnocks.length)} of the times you made 30+` : "Setting a total, chasing, and in results"}
          ring={decided.length ? { share: decided.filter((b) => b.result === "won").length / decided.length, label: "won" } : undefined}
        >
          <SplitTable heads={["", "Inns", "Runs", "Avg", "SR", "HS"]} rows={shownSplits.map(([label, list]) => splitRow(label, list))} />
        </InsightCard>
      )}

      {positions.length > 0 && (
        <InsightCard icon="fa-list-ol" title="By batting position" index={card++} sub="Where you came in">
          <SplitTable heads={["Position", "Inns", "Runs", "Avg", "SR"]} rows={positions.map((p) => splitRow(p.label, p.list).slice(0, 5))} />
        </InsightCard>
      )}

      {opponents.length > 0 && (
        <InsightCard icon="fa-people-group" title="Against each team" index={card++} sub={`${opponents.length} ${opponents.length === 1 ? "team" : "teams"} faced`}>
          <SplitTable heads={["Team", "Inns", "Runs", "Avg", "SR", "HS"]} rows={opponents.slice(0, 10).map((g) => splitRow(g.name, g.items))} />
        </InsightCard>
      )}

      <InsightCard icon="fa-medal" title="Your best innings" index={card++} sub="Most runs first">
        <ul className="cv-perf-log">
          {best.map((b, i) => (
            <li key={`${b.match.id}-${i}`} style={stagger(i)}>
              <Link to={`/matches/${b.match.id}`}>
                <span className="cv-perf-rank">{i + 1}</span>
                <span className={`cv-perf-score ${scoreTone(b)}`.trim()}>
                  {scoreText(b)}
                  <small>({b.balls})</small>
                </span>
                <span className="cv-perf-log-text">
                  <strong>vs {b.opponent}</strong>
                  <small>
                    {dateText(b.match)} · SR {strikeRate(b.runs, b.balls)} · {b.fours}×4 {b.sixes}×6
                    {b.result === "won" ? " · won" : b.result === "lost" ? " · lost" : ""}
                  </small>
                </span>
                <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </Link>
            </li>
          ))}
        </ul>
      </InsightCard>

      <InsightCard icon="fa-clock-rotate-left" title="Innings by innings" index={card++} sub="Newest first">
        <MoreList
          className="cv-perf-log"
          items={innings}
          render={(b, i) => (
            <li key={`${b.match.id}-${i}`} style={stagger(i)}>
              <Link to={`/matches/${b.match.id}`}>
                <span className={`cv-perf-score ${scoreTone(b)}`.trim()}>
                  {scoreText(b)}
                  <small>({b.balls})</small>
                </span>
                <span className="cv-perf-log-text">
                  <strong>vs {b.opponent}</strong>
                  <small>
                    {dateText(b.match)} · #{b.position} · SR {strikeRate(b.runs, b.balls)}
                    {b.out && b.outBall ? ` · ${dismissalText(b.outBall, nameOf)}` : " · not out"}
                  </small>
                </span>
                <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </Link>
            </li>
          )}
        />
      </InsightCard>
    </div>
  );
}
