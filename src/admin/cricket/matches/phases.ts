import type { CricketInnings } from "../../../api/types";
import { ballTotal, isFour, isLegal, isSix, isWicket, oversOf } from "../stats";

export type Phase = { from: number; to: number };

// The match's overs cut into phases (2 to 4 of them, by length), each ending
// at round(i × overs / n): 18 overs → 1–5, 6–9, 10–14, 15–18; 20 → 1–5 …
// 16–20; 7 → 1–2, 3–5, 6–7. Too short a match has none.
export function phasesOf(overs: number): Phase[] {
  const n = overs >= 12 ? 4 : overs >= 6 ? 3 : overs >= 2 ? 2 : 0;
  return Array.from({ length: n }, (_, i) => ({
    from: Math.round((i * overs) / n) + 1,
    to: Math.round(((i + 1) * overs) / n),
  }));
}

// One side's innings within a phase (or the whole of it, with no phase):
// the score, boundaries, dots (of the balls faced, wides aside), extras and
// the best over.
export function phaseStats(innings: CricketInnings, perOver: number, phase: Phase | null) {
  const overs = oversOf(innings, perOver).filter((over) => !phase || (over.number + 1 >= phase.from && over.number + 1 <= phase.to));
  const s = { runs: 0, wickets: 0, legal: 0, faced: 0, fours: 0, sixes: 0, dots: 0, extras: 0, batted: false };
  for (const ball of overs.flatMap((over) => over.balls)) {
    if (!ball.noDelivery) s.batted = true;
    s.runs += ballTotal(ball);
    s.extras += ball.extras;
    if (isWicket(ball)) s.wickets += 1;
    if (isLegal(ball)) s.legal += 1;
    if (ball.extraType === "wide") continue;
    s.faced += 1;
    // An all-run four is four run, not a boundary (as in "How the runs came").
    if (isFour(ball)) s.fours += 1;
    else if (isSix(ball)) s.sixes += 1;
    else if (ball.runs === 0 && ball.extras === 0 && isLegal(ball)) s.dots += 1;
  }
  const best = overs.reduce<{ number: number; runs: number } | null>((top, over) => (!top || over.runs > top.runs ? over : top), null);
  // Done with the phase: the innings is over, or has bowled past it.
  const done = innings.closed || (phase !== null && innings.balls.filter(isLegal).length >= phase.to * perOver);
  return { ...s, best: best && { number: best.number, runs: best.runs }, done };
}

export type PhaseStats = ReturnType<typeof phaseStats>;

// Who won a phase: more runs, then fewer wickets, else shared. Undecided
// (null) until both sides are done with it, and not a contest when one
// didn't bat in it (a chase won before it, say).
export function phaseWinner(
  a: Pick<PhaseStats, "runs" | "wickets" | "batted" | "done">,
  b: Pick<PhaseStats, "runs" | "wickets" | "batted" | "done">,
): 0 | 1 | "shared" | null {
  if (!a.done || !b.done || !a.batted || !b.batted) return null;
  if (a.runs !== b.runs) return a.runs > b.runs ? 0 : 1;
  if (a.wickets !== b.wickets) return a.wickets < b.wickets ? 0 : 1;
  return "shared";
}
