import { ballsPerOverOf, type CricketBall, type CricketMatch } from "../../../api/types";
import { battingCard, bowlingCard, conceded, creditsBowler, inningsPlan, isLegal, isWicket, onSide, oversOf } from "../stats";

// The signed-in player's innings and spells for My Performance, ball by
// ball: which part of the innings each ball came in, how far into their
// innings they were, who they got out, and how the match went.

export type Phase = "powerplay" | "middle" | "death";
export type Result = "won" | "lost" | "other";

export const PHASES: { value: Phase; label: string }[] = [
  { value: "powerplay", label: "Powerplay" },
  { value: "middle", label: "Middle overs" },
  { value: "death", label: "Death overs" },
];

export interface FacedBall {
  ball: CricketBall;
  // Their how-manyth ball faced (wides don't count).
  nth: number;
  phase: Phase | null;
}

export interface BatInnings {
  match: CricketMatch;
  position: number;
  runs: number;
  balls: number;
  dots: number;
  fours: number;
  sixes: number;
  out: boolean;
  outBall: CricketBall | null;
  // The part of the innings they got out in.
  outPhase: Phase | null;
  opponent: string;
  // Their side batted first.
  first: boolean;
  result: Result;
  faced: FacedBall[];
}

export interface BowledBall {
  ball: CricketBall;
  phase: Phase | null;
  // Where the batter they got out came in.
  victimPosition: number | null;
}

export interface OverLine {
  runs: number;
  wickets: number;
  legal: number;
  // All its balls bowled (an over cut short by the innings ending isn't).
  full: boolean;
  maiden: boolean;
}

export interface Spell {
  match: CricketMatch;
  legalBalls: number;
  runs: number;
  wickets: number;
  maidens: number;
  dots: number;
  wides: number;
  noBalls: number;
  opponent: string;
  // Their side bowled first.
  first: boolean;
  result: Result;
  bowled: BowledBall[];
  overs: OverLine[];
}

// The part of the innings each ball was bowled in (null: a Test, with no
// overs to divide), the way inningsPhases divides them.
function phasesOf(match: CricketMatch, index: number): (Phase | null)[] {
  const innings = match.innings[index];
  const plan = inningsPlan(match, index);
  if (!plan) return innings.balls.map(() => null);
  const perOver = ballsPerOverOf(match);
  const powerplay = plan.powerplay * perOver;
  const middle = plan.middleEnd * perOver;
  const last = plan.limit * perOver - 1;
  let legal = 0;
  return innings.balls.map((ball) => {
    const at = Math.min(legal, last);
    if (isLegal(ball)) legal += 1;
    return at < powerplay ? "powerplay" : at < middle ? "middle" : "death";
  });
}

function resultFor(match: CricketMatch, playerId: number): Result {
  const side = match.teams.findIndex((team) => onSide(team, playerId));
  if (side === -1 || match.status !== "completed" || match.winner === null) return "other";
  return match.winner === side ? "won" : "lost";
}

export function battingInnings(matches: CricketMatch[], playerId: number): BatInnings[] {
  return matches.flatMap((match) =>
    match.innings.flatMap((innings, index) => {
      const card = battingCard(innings);
      const at = card.findIndex((r) => r.playerId === playerId);
      if (at === -1) return [];
      const row = card[at];
      const phases = phasesOf(match, index);
      const faced: FacedBall[] = [];
      let nth = 0;
      innings.balls.forEach((ball, i) => {
        if (ball.batterId !== playerId || ball.noDelivery || ball.extraType === "penalty") return;
        if (ball.extraType !== "wide") nth += 1;
        faced.push({ ball, nth: Math.max(1, nth), phase: phases[i] });
      });
      const out = row.outBall !== null && isWicket(row.outBall);
      const outIndex = out ? innings.balls.indexOf(row.outBall!) : -1;
      return [
        {
          match,
          position: at + 1,
          runs: row.runs,
          balls: row.balls,
          dots: row.dots,
          fours: row.fours,
          sixes: row.sixes,
          out,
          outBall: row.outBall,
          outPhase: outIndex === -1 ? null : phases[outIndex],
          opponent: match.teams[1 - innings.battingTeam]?.name ?? "",
          first: innings.battingTeam === match.innings[0].battingTeam,
          result: resultFor(match, playerId),
          faced,
        },
      ];
    }),
  );
}

export function bowlingSpells(matches: CricketMatch[], playerId: number): Spell[] {
  return matches.flatMap((match) =>
    match.innings.flatMap((innings, index) => {
      const perOver = ballsPerOverOf(match);
      const row = bowlingCard(innings, perOver).find((r) => r.playerId === playerId);
      if (!row || row.legalBalls + row.wides + row.noBalls === 0) return [];
      const phases = phasesOf(match, index);
      const order = battingCard(innings).map((r) => r.playerId);
      const bowled: BowledBall[] = [];
      innings.balls.forEach((ball, i) => {
        if (ball.bowlerId !== playerId || ball.noDelivery || ball.extraType === "penalty") return;
        const victim = creditsBowler(ball) && ball.dismissedId !== null ? order.indexOf(ball.dismissedId) : -1;
        bowled.push({ ball, phase: phases[i], victimPosition: victim === -1 ? null : victim + 1 });
      });
      const overs = oversOf(innings, perOver)
        .filter((over) => over.bowlerId === playerId)
        .map((over) => {
          const mine = over.balls.filter((b) => b.bowlerId === playerId && !b.noDelivery && b.extraType !== "penalty");
          const runs = mine.reduce((n, b) => n + conceded(b), 0);
          const legal = mine.filter(isLegal).length;
          return { runs, legal, wickets: mine.filter(creditsBowler).length, full: legal >= perOver, maiden: legal === perOver && runs === 0 };
        })
        .filter((over) => over.legal > 0);
      return [
        {
          match,
          ...row,
          opponent: match.teams[innings.battingTeam]?.name ?? "",
          first: innings.battingTeam === match.innings[0].battingTeam,
          result: resultFor(match, playerId),
          bowled,
          overs,
        },
      ];
    }),
  );
}

// ---------- Totals of a group ----------

export function batTotals(list: BatInnings[]) {
  const runs = list.reduce((n, b) => n + b.runs, 0);
  const balls = list.reduce((n, b) => n + b.balls, 0);
  const outs = list.filter((b) => b.out).length;
  const high = list.reduce<BatInnings | null>((top, b) => (!top || b.runs > top.runs || (b.runs === top.runs && !b.out) ? b : top), null);
  return {
    innings: list.length,
    runs,
    balls,
    outs,
    average: outs ? runs / outs : null,
    strikeRate: balls ? (runs * 100) / balls : null,
    high: high ? `${high.runs}${high.out ? "" : "*"}` : "–",
  };
}

export function bowlTotals(list: Spell[]) {
  const balls = list.reduce((n, s) => n + s.legalBalls, 0);
  const runs = list.reduce((n, s) => n + s.runs, 0);
  const wickets = list.reduce((n, s) => n + s.wickets, 0);
  const best = list.reduce<Spell | null>(
    (top, s) => (!top || s.wickets > top.wickets || (s.wickets === top.wickets && s.runs < top.runs) ? s : top),
    null,
  );
  return {
    spells: list.length,
    balls,
    runs,
    wickets,
    economy: balls ? (runs * 6) / balls : null,
    average: wickets ? runs / wickets : null,
    strikeRate: wickets ? balls / wickets : null,
    best: best ? `${best.wickets}/${best.runs}` : "–",
  };
}

// Groups by opposing team (names compared loosely), most played first.
export function byOpponent<T extends { opponent: string }>(list: T[]) {
  const groups = new Map<string, { name: string; items: T[] }>();
  for (const item of list) {
    const key = item.opponent.trim().toLowerCase();
    const group = groups.get(key) ?? { name: item.opponent, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.items.length - a.items.length);
}

// The most common values, with how often: [value, count][], biggest first.
export function mostOf<T>(values: T[], top = 3): [T, number][] {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, top);
}
