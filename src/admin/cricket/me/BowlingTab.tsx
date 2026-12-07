import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { CricketMatch } from "../../../api/types";
import { usePlayerNames } from "../matches/matchUtils";
import { InsightCard, Lead, Rest, Share, stagger } from "../players/InsightCard";
import { parts } from "../players/PlayerInsights";
import { conceded, creditsBowler, isFour, isLegal, isSix, rate } from "../stats";
import { bowlingSpells, bowlTotals, byOpponent, mostOf, PHASES, type Spell } from "./perfData";
import { Bars, dateText, fixed, FORM, FormChart, MoreList, NoData, oversFrom, pct, PerfHero, PhaseTiles, PitchGrid, SplitTable } from "./PerfParts";

// My Performance's Bowling tab: the headline, then a card a question —
// how am I going lately, how many a spell, what batters get off me, when in
// the innings, over by over, how and whom I get out, where I pitch it, when
// it counts, against whom — and every spell.

const spellTone = (s: Spell) => (s.wickets >= 3 ? "is-big" : s.wickets > 0 ? "is-good" : "");

export function BowlingTab({ playerId, matches }: { playerId: number; matches: CricketMatch[] }) {
  const nameOf = usePlayerNames();
  const spells = useMemo(() => bowlingSpells(matches, playerId), [matches, playerId]);
  if (spells.length === 0) {
    return (
      <NoData icon="fa-baseball" title="No bowling yet">
        Your spells show up here once you've bowled in a match.
      </NoData>
    );
  }

  const all = bowlTotals(spells);
  const { balls, runs, wickets } = all;
  const maidens = spells.reduce((n, s) => n + s.maidens, 0);
  const dots = spells.reduce((n, s) => n + s.dots, 0);
  const wides = spells.reduce((n, s) => n + s.wides, 0);
  const noBalls = spells.reduce((n, s) => n + s.noBalls, 0);
  const hauls = spells.filter((s) => s.wickets >= 3).length;
  const wicketSpells = spells.filter((s) => s.wickets > 0).length;
  let card = 0;

  // ---- Lately: economy of the last five against the rest ----
  const recent = bowlTotals(spells.slice(0, 5));
  const trend =
    spells.length >= 6 && recent.economy !== null && all.economy !== null
      ? {
          // Fewer runs an over is better.
          tone: (recent.economy < all.economy * 0.92 ? "up" : recent.economy > all.economy * 1.08 ? "down" : "") as "up" | "down" | "",
          text: (
            <>
              Last 5 spells: economy <strong>{recent.economy.toFixed(2)}</strong> and {recent.wickets} wkts, against {all.economy.toFixed(2)} over all
            </>
          ),
        }
      : null;

  // ---- Wickets a spell ----
  const perSpell = [0, 1, 2, 3, 4, 5].map((n) => {
    const count = spells.filter((s) => (n === 5 ? s.wickets >= 5 : s.wickets === n)).length;
    return {
      label: n === 5 ? "5+ wickets" : n === 1 ? "1 wicket" : `${n} wickets`,
      value: count,
      note: pct(count, spells.length),
      tone: (n >= 3 ? "big" : n > 0 ? "good" : "") as "big" | "good" | "",
    };
  });

  // ---- What batters get off them ----
  const bowled = spells.flatMap((s) => s.bowled);
  const legal = bowled.filter((b) => isLegal(b.ball));
  const fours = bowled.filter((b) => isFour(b.ball)).length;
  const sixes = bowled.filter((b) => isSix(b.ball)).length;
  const kind = (test: (n: number) => boolean) =>
    bowled.filter((b) => isLegal(b.ball) && !isFour(b.ball) && !isSix(b.ball) && test(conceded(b.ball))).length;
  const extraRuns = bowled.filter((b) => b.ball.extraType === "wide" || b.ball.extraType === "no-ball").reduce((n, b) => n + b.ball.extras, 0);
  const boundaryRuns = fours * 4 + sixes * 6;

  // ---- When in the innings ----
  const phases = PHASES.map((phase) => {
    const inPhase = bowled.filter((b) => b.phase === phase.value);
    const lb = inPhase.filter((b) => isLegal(b.ball)).length;
    return {
      phase,
      balls: lb,
      runs: inPhase.reduce((n, b) => n + conceded(b.ball), 0),
      wickets: inPhase.filter((b) => creditsBowler(b.ball)).length,
      dots: inPhase.filter((b) => isLegal(b.ball) && conceded(b.ball) === 0).length,
      boundaries: inPhase.filter((b) => isFour(b.ball) || isSix(b.ball)).length,
    };
  });
  const phaseKnown = phases.some((p) => p.balls > 0);
  const phaseBalls = Math.max(1, phases.reduce((n, p) => n + p.balls, 0));

  // ---- Over by over ----
  const overs = spells.flatMap((s) => s.overs);
  const fullOvers = overs.filter((o) => o.full);
  const overBands = [
    { label: "0–3 runs", from: 0, to: 3, tone: "big" as const },
    { label: "4–6 runs", from: 4, to: 6, tone: "good" as const },
    { label: "7–9 runs", from: 7, to: 9 },
    { label: "10–12 runs", from: 10, to: 12, tone: "bad" as const },
    { label: "13+ runs", from: 13, to: Infinity, tone: "bad" as const },
  ].map((band) => {
    const n = fullOvers.filter((o) => o.runs >= band.from && o.runs <= band.to).length;
    return { label: band.label, value: n, note: pct(n, fullOvers.length), tone: band.tone };
  });
  const bestOver = [...overs].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const worstOver = fullOvers.length ? Math.max(...fullOvers.map((o) => o.runs)) : null;
  const wicketOvers = overs.filter((o) => o.wickets > 0).length;

  // ---- How and whom ----
  const taken = bowled.filter((b) => creditsBowler(b.ball));
  const byPosition = [
    { label: "Top order (1–3)", test: (p: number) => p <= 3, color: "var(--primary-fill)" },
    { label: "Middle (4–7)", test: (p: number) => p >= 4 && p <= 7, color: "rgb(var(--brand-amber-rgb))" },
    { label: "Tail (8+)", test: (p: number) => p >= 8, color: "var(--series-slate)" },
  ].map((band) => ({ label: band.label, color: band.color, value: taken.filter((b) => b.victimPosition !== null && band.test(b.victimPosition)).length }));
  const victims = mostOf(taken.map((b) => b.ball.dismissedId!).filter((id) => id !== null));
  const hitStumps = taken.filter((b) => b.ball.wicketType === "bowled" || b.ball.wicketType === "lbw").length;
  const pitched = bowled.map((b) => b.ball).filter((b) => b.pitchLength && b.pitchLine);

  // ---- When it counts ----
  const splitRow = (label: string, list: Spell[]) => {
    const t = bowlTotals(list);
    return [label, t.spells, oversFrom(t.balls), t.wickets, fixed(t.economy, 2), fixed(t.average)];
  };
  const splits = (
    [
      ["Bowling first", spells.filter((s) => s.first)],
      ["Defending", spells.filter((s) => !s.first)],
      ["In wins", spells.filter((s) => s.result === "won")],
      ["In losses", spells.filter((s) => s.result === "lost")],
    ] as const
  ).filter(([, list]) => list.length > 0);
  const decided = spells.filter((s) => s.result !== "other");
  const wicketDecided = decided.filter((s) => s.wickets > 0);

  const opponents = byOpponent(spells);
  const best = [...spells].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs || b.legalBalls - a.legalBalls).slice(0, 5);

  return (
    <div className="cv-insights">
      <PerfHero
        icon="fa-baseball"
        total={wickets}
        totalLabel={wickets === 1 ? "wicket" : "wickets"}
        caption={`${spells.length} innings · ${oversFrom(balls)} overs`}
        tiles={[
          ["Economy", fixed(all.economy, 2)],
          ["Average", fixed(all.average, 1)],
          ["Best", all.best],
        ]}
        trend={trend}
        pills={(
          [
            ["Maidens", maidens],
            ["3+ hauls", hauls],
            ["Strike rate", fixed(all.strikeRate)],
            ["Dot balls", pct(dots, balls)],
          ] as [string, number | string][]
        ).filter(([, v]) => v !== 0 && v !== "–")}
      />

      <FormChart
        index={card++}
        title="Recent form"
        sub={`Your last ${Math.min(FORM, spells.length)} spells · wickets`}
        average={wickets / spells.length}
        averageLabel="avg"
        bars={spells.slice(0, FORM).map((s) => ({
          match: s.match,
          value: s.wickets,
          label: `${s.wickets}/${s.runs}`,
          tone: s.wickets >= 3 ? "is-big" : s.wickets > 0 ? "is-good" : "",
          title: `${s.wickets}/${s.runs} in ${oversFrom(s.legalBalls)} overs vs ${s.opponent}, ${dateText(s.match)}`,
        }))}
      />

      <InsightCard
        icon="fa-layer-group"
        title="Wickets a spell"
        index={card++}
        sub={`${(wickets / spells.length).toFixed(2)} wickets an innings`}
        ring={{ share: wicketSpells / spells.length, label: "with a wkt" }}
      >
        <Lead
          items={[
            ["With a wicket", pct(wicketSpells, spells.length)],
            ["3+ hauls", hauls],
            ["Best", all.best],
          ]}
        />
        <Bars rows={perSpell.filter((r, i) => r.value > 0 || i <= 3)} />
      </InsightCard>

      <InsightCard
        icon="fa-coins"
        title="What batters get off you"
        index={card++}
        sub={
          <>
            <strong>{runs}</strong> runs off {balls} balls
          </>
        }
        ring={balls ? { share: dots / balls, label: "dots" } : undefined}
      >
        <Lead
          items={[
            ["Economy", fixed(all.economy, 2)],
            ["Boundary balls", pct(fours + sixes, legal.length)],
            ["Balls a boundary", fours + sixes ? (legal.length / (fours + sixes)).toFixed(1) : "–"],
          ]}
        />
        <Share
          title="Every ball you bowled"
          summary={`${bowled.length} balls`}
          parts={[
            { label: "Dots", value: kind((n) => n === 0), color: "var(--adm-line-strong)" },
            { label: "Singles", value: kind((n) => n === 1), color: "var(--series-slate)" },
            { label: "2s & 3s", value: kind((n) => n >= 2), color: "rgba(var(--primary-rgb), 0.45)" },
            { label: "Fours", value: fours, color: "var(--primary-fill)" },
            { label: "Sixes", value: sixes, color: "rgb(var(--brand-amber-rgb))" },
            { label: "Wides", value: wides, color: "var(--adm-text-2)" },
            { label: "No-balls", value: noBalls, color: "var(--danger, #dc3545)" },
          ]}
        />
        <Rest
          items={[
            ["Fours / sixes", `${fours} / ${sixes}`],
            ["Runs in boundaries", pct(boundaryRuns, runs)],
            ["Wides / no-balls", `${wides} / ${noBalls}`],
            ["Runs in extras", extraRuns],
            ["Balls an extra", wides + noBalls ? ((balls + wides + noBalls) / (wides + noBalls)).toFixed(1) : "–"],
            ["Dot balls", dots],
          ]}
        />
      </InsightCard>

      {phaseKnown && (
        <InsightCard icon="fa-hourglass-half" title="When in the innings" index={card++} sub="Your economy in each part of the innings">
          <PhaseTiles
            items={phases.map((p) => ({
              label: p.phase.label,
              value: rate(p.runs, p.balls),
              valueLabel: "economy",
              sub: `${oversFrom(p.balls)} ov · ${p.runs} runs`,
              fill: p.balls / phaseBalls,
              empty: p.balls === 0,
              bits: [
                ["Wickets", p.wickets],
                ["Dots", pct(p.dots, p.balls)],
                ["Of your balls", pct(p.balls, phaseBalls)],
              ],
            }))}
          />
        </InsightCard>
      )}

      {overs.length > 0 && (
        <InsightCard icon="fa-bars-staggered" title="Over by over" index={card++} sub={`${overs.length} overs bowled`}>
          <Lead
            items={[
              ["Maidens", maidens],
              ["Runs an over", fixed(all.economy, 1)],
              ["Overs with a wicket", wicketOvers],
            ]}
          />
          {fullOvers.length > 0 && (
            <>
              <h3 className="cv-ins-label">
                <i className="fa-solid fa-chart-bar" aria-hidden="true"></i>
                Runs in each full over
              </h3>
              <Bars rows={overBands} />
            </>
          )}
          <Rest
            items={[
              ["Best over", bestOver ? `${bestOver.runs} runs${bestOver.wickets ? `, ${bestOver.wickets} wkt${bestOver.wickets > 1 ? "s" : ""}` : ""}` : "–"],
              ["Most expensive", worstOver === null ? "–" : `${worstOver} runs`],
              ["Wicket maidens", overs.filter((o) => o.maiden && o.wickets > 0).length],
              ["Two-wicket overs", overs.filter((o) => o.wickets >= 2).length],
            ]}
          />
        </InsightCard>
      )}

      <InsightCard
        icon="fa-bullseye"
        title="How you take wickets"
        index={card++}
        sub={
          <>
            <strong>{wickets}</strong> wickets · one every {fixed(all.strikeRate)} balls
          </>
        }
        ring={taken.length ? { share: hitStumps / taken.length, label: "bowled/lbw" } : undefined}
      >
        {taken.length > 0 ? (
          <>
            <Share title="How they went" summary={`${taken.length} wickets`} parts={parts(taken.map((b) => b.ball.wicketType!))} />
            <Share title="Who you got out" summary="by batting position" parts={byPosition} />
            {victims.length > 0 && (
              <Rest items={victims.map(([id, n], i): [string, string] => [i === 0 ? "Your favourite wicket" : "Then", `${nameOf(id)} · ${n}×`])} />
            )}
          </>
        ) : (
          <p className="cv-perf-hint">Your first wicket will show up here.</p>
        )}
      </InsightCard>

      {pitched.length > 0 && (
        <InsightCard icon="fa-table-cells" title="Where you pitch it" index={card++} sub="Line and length, shaded by balls bowled">
          <PitchGrid balls={pitched} caption="The batter's end is at the top; lines are for a right-hander." />
        </InsightCard>
      )}

      {splits.length > 0 && (
        <InsightCard
          icon="fa-scale-unbalanced"
          title="When it counts"
          index={card++}
          sub={wicketDecided.length ? `Your side won ${pct(wicketDecided.filter((s) => s.result === "won").length, wicketDecided.length)} of the times you took a wicket` : "Bowling first, defending, and in results"}
          ring={decided.length ? { share: decided.filter((s) => s.result === "won").length / decided.length, label: "won" } : undefined}
        >
          <SplitTable heads={["", "Inns", "Overs", "Wkts", "Econ", "Avg"]} rows={splits.map(([label, list]) => splitRow(label, list))} />
        </InsightCard>
      )}

      {opponents.length > 0 && (
        <InsightCard icon="fa-people-group" title="Against each team" index={card++} sub={`${opponents.length} ${opponents.length === 1 ? "team" : "teams"} bowled at`}>
          <SplitTable heads={["Team", "Inns", "Overs", "Wkts", "Econ", "Avg"]} rows={opponents.slice(0, 10).map((g) => splitRow(g.name, g.items))} />
        </InsightCard>
      )}

      <InsightCard icon="fa-medal" title="Your best spells" index={card++} sub="Most wickets, fewest runs">
        <ul className="cv-perf-log">
          {best.map((s, i) => (
            <li key={`${s.match.id}-${i}`} style={stagger(i)}>
              <Link to={`/matches/${s.match.id}`}>
                <span className="cv-perf-rank">{i + 1}</span>
                <span className={`cv-perf-score ${spellTone(s)}`.trim()}>
                  {s.wickets}/{s.runs}
                </span>
                <span className="cv-perf-log-text">
                  <strong>vs {s.opponent}</strong>
                  <small>
                    {dateText(s.match)} · {oversFrom(s.legalBalls)} ov · Econ {rate(s.runs, s.legalBalls)}
                    {s.result === "won" ? " · won" : s.result === "lost" ? " · lost" : ""}
                  </small>
                </span>
                <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </Link>
            </li>
          ))}
        </ul>
      </InsightCard>

      <InsightCard icon="fa-clock-rotate-left" title="Spell by spell" index={card++} sub="Newest first · overs–maidens–runs–wickets">
        <MoreList
          className="cv-perf-log"
          items={spells}
          render={(s, i) => (
            <li key={`${s.match.id}-${i}`} style={stagger(i)}>
              <Link to={`/matches/${s.match.id}`}>
                <span className={`cv-perf-score ${spellTone(s)}`.trim()}>
                  {s.wickets}/{s.runs}
                </span>
                <span className="cv-perf-log-text">
                  <strong>vs {s.opponent}</strong>
                  <small>
                    {dateText(s.match)} · {oversFrom(s.legalBalls)}–{s.maidens}–{s.runs}–{s.wickets} · Econ {rate(s.runs, s.legalBalls)}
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
