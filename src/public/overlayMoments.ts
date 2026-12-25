import { ballsPerOverOf, type CricketBall, type CricketInnings, type CricketMatch } from "../api/types";
import {
  battingCard,
  bowlingCard,
  chaseInfo,
  inningsSummary,
  isFour,
  isLegal,
  isSix,
  isWicket,
  oversOf,
  oversText,
  rate,
} from "../admin/cricket/stats";

// What the live-stream overlay's score bar plays as a ball comes in, as the
// graphics do on TV: FOUR or SIX with the batter's score, WICKET with how and
// for how many, and at the end of an over its balls, runs and the bowler's
// figures. Each is worked out as of its own ball (several can arrive at
// once), so what it says doesn't move on under it while it waits its turn.

interface BatterLine {
  playerId: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
}

export type OverlayMoment =
  | ({ kind: "four"; key: string } & BatterLine)
  | ({ kind: "six"; key: string } & BatterLine)
  | ({
      kind: "wicket";
      key: string;
      ball: CricketBall;
      // The side's score as it fell: "87/3", and its overs.
      score: string;
      overs: string;
    } & BatterLine)
  | {
      kind: "over";
      key: string;
      // 1-based: the over just finished.
      number: number;
      balls: CricketBall[];
      runs: number;
      wickets: number;
      bowlerId: number;
      // "2-0-14-1", or null if someone else finished the over.
      figures: string | null;
      score: string;
      // "CRR 7.43", or the chase: "Need 45 off 30".
      state: string;
    };

// How long each one holds the bar (ms).
export const MOMENT_MS: Record<OverlayMoment["kind"], number> = {
  four: 4500,
  six: 5000,
  wicket: 7000,
  over: 6500,
};

// The innings, and the match, as they stood just after one of its balls.
function asOf(match: CricketMatch, inningsIndex: number, ballIndex: number) {
  const full = match.innings[inningsIndex];
  const innings: CricketInnings = { ...full, balls: full.balls.slice(0, ballIndex + 1) };
  const then: CricketMatch = {
    ...match,
    innings: [...match.innings.slice(0, inningsIndex), innings],
  };
  return { innings, then };
}

function batterLine(innings: CricketInnings, playerId: number): BatterLine {
  const row = battingCard(innings).find((r) => r.playerId === playerId);
  return {
    playerId,
    runs: row?.runs ?? 0,
    balls: row?.balls ?? 0,
    fours: row?.fours ?? 0,
    sixes: row?.sixes ?? 0,
  };
}

// The moments one ball brings: a four, six or wicket, then the end of the
// over if it was the over's last ball (and the innings goes on).
export function ballMoments(match: CricketMatch, inningsIndex: number, ballIndex: number): OverlayMoment[] {
  const ball = match.innings[inningsIndex]?.balls[ballIndex];
  if (!ball) return [];
  const perOver = ballsPerOverOf(match);
  const { innings, then } = asOf(match, inningsIndex, ballIndex);
  const summary = inningsSummary(innings, perOver);
  const key = (kind: string) => `${inningsIndex}:${ballIndex}:${kind}`;
  const moments: OverlayMoment[] = [];

  if (isWicket(ball) && ball.dismissedId !== null) {
    moments.push({
      kind: "wicket",
      key: key("wicket"),
      ball,
      score: `${summary.runs}/${summary.wickets}`,
      overs: summary.overs,
      ...batterLine(innings, ball.dismissedId),
    });
  } else if (isSix(ball) || isFour(ball)) {
    moments.push({ kind: isSix(ball) ? "six" : "four", key: key("boundary"), ...batterLine(innings, ball.batterId) });
  }

  const over = oversOf(innings, perOver).at(-1);
  const ended = isLegal(ball) && over !== undefined && over.balls.filter(isLegal).length === perOver;
  const full = match.innings[inningsIndex];
  // The last over of an innings is the innings' end, which the overlay
  // shows its own way (the scorecard): no over summary for it.
  const goesOn =
    match.status === "live" &&
    !full.closed &&
    inningsIndex === match.innings.length - 1 &&
    !inningsDone(then, innings, summary);
  if (ended && goesOn) {
    const bowler = bowlingCard(innings, perOver).find((r) => r.playerId === over.bowlerId);
    const finishedBySame = over.balls.every((b) => b.noDelivery || b.bowlerId === over.bowlerId);
    const chase = inningsIndex === 1 ? chaseInfo(then) : null;
    moments.push({
      kind: "over",
      key: key("over"),
      number: over.number + 1,
      balls: over.balls,
      runs: over.runs,
      wickets: over.balls.filter(isWicket).length,
      bowlerId: over.bowlerId,
      figures:
        bowler && finishedBySame
          ? `${oversText(bowler.legalBalls, perOver)}-${bowler.maidens}-${bowler.runs}-${bowler.wickets}`
          : null,
      score: `${summary.runs}/${summary.wickets}`,
      state: chase
        ? `Need ${Math.max(chase.need, 0)} off ${chase.ballsLeft}`
        : `CRR ${rate(summary.runs, summary.legalBalls, perOver)}`,
    });
  }
  return moments;
}

// The innings is over on this ball: its overs are up, the side's all out,
// or the chase is won.
function inningsDone(then: CricketMatch, innings: CricketInnings, summary: ReturnType<typeof inningsSummary>) {
  const perOver = ballsPerOverOf(then);
  const limit = innings.oversLimit ?? then.overs;
  if (limit && summary.legalBalls >= limit * perOver) return true;
  const side = then.teams[innings.battingTeam]?.playerIds.length ?? 11;
  if (summary.wickets >= side - (then.lastManStands ? 0 : 1)) return true;
  const chase = then.innings.length === 2 ? chaseInfo(then) : null;
  return chase !== null && chase.need <= 0;
}

// The balls added since the overlay last looked: the moments of each, in
// order. Only balls added to the innings already on, or to the one that
// started since; an undo (fewer balls) brings none.
export function newMoments(match: CricketMatch, before: { innings: number; balls: number } | null): OverlayMoment[] {
  if (!before) return [];
  const moments: OverlayMoment[] = [];
  for (let i = before.innings; i < match.innings.length; i += 1) {
    const from = i === before.innings ? before.balls : 0;
    const balls = match.innings[i]?.balls.length ?? 0;
    for (let b = from; b < balls; b += 1) moments.push(...ballMoments(match, i, b));
  }
  return moments;
}

// Where the match stands, for newMoments next time.
export function ballMark(match: CricketMatch) {
  const innings = Math.max(match.innings.length - 1, 0);
  return { innings, balls: match.innings[innings]?.balls.length ?? 0 };
}

// One of each, from where the match stands, for the Go live sheet's preview
// to play on a tap: the striker's four or six, the striker caught, or the
// last over. Null when there's nothing to make it from.
export function sampleMoment(match: CricketMatch, kind: OverlayMoment["kind"]): OverlayMoment | null {
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  if (!innings) return null;
  const perOver = ballsPerOverOf(match);
  const key = `sample:${kind}:${Date.now()}`;
  const last = innings.balls.at(-1);
  const striker = innings.strikerId ?? last?.batterId ?? null;
  const bowlerId = innings.bowlerId ?? last?.bowlerId ?? null;
  if (kind === "four" || kind === "six") {
    return striker === null ? null : { kind, key, ...batterLine(innings, striker) };
  }
  if (kind === "wicket") {
    if (striker === null || bowlerId === null) return null;
    const fielding = match.teams[1 - innings.battingTeam]?.playerIds ?? [];
    const summary = inningsSummary(innings, perOver);
    return {
      kind,
      key,
      ball: {
        batterId: striker,
        nonStrikerId: innings.nonStrikerId ?? striker,
        bowlerId,
        runs: 0,
        extraType: null,
        extras: 0,
        wicketType: "caught",
        dismissedId: striker,
        fielderId: fielding.find((id) => id !== bowlerId) ?? bowlerId,
      },
      score: `${summary.runs}/${summary.wickets + 1}`,
      overs: summary.overs,
      ...batterLine(innings, striker),
    };
  }
  const over = oversOf(innings, perOver).at(-1);
  if (!over) return null;
  const summary = inningsSummary(innings, perOver);
  const bowler = bowlingCard(innings, perOver).find((r) => r.playerId === over.bowlerId);
  const chase = index === 1 ? chaseInfo(match) : null;
  return {
    kind,
    key,
    number: over.number + 1,
    balls: over.balls,
    runs: over.runs,
    wickets: over.balls.filter(isWicket).length,
    bowlerId: over.bowlerId,
    figures: bowler ? `${oversText(bowler.legalBalls, perOver)}-${bowler.maidens}-${bowler.runs}-${bowler.wickets}` : null,
    score: `${summary.runs}/${summary.wickets}`,
    state: chase ? `Need ${Math.max(chase.need, 0)} off ${chase.ballsLeft}` : `CRR ${rate(summary.runs, summary.legalBalls, perOver)}`,
  };
}
