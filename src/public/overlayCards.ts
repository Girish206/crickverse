import type { CricketInnings, CricketMatch } from "../api/types";
import { isLegal, isWicket } from "../admin/cricket/stats";

// Who gets a player card on the live-stream overlay (OverlayScreen): a batter
// at the crease who has faced fewer than FRESH_BALLS balls in the innings on,
// and the bowler while they've bowled fewer than FRESH_BALLS legal balls in
// it. One card a player an innings (the overlay keeps count), so the openers'
// cards, held back while the scorecard is up at the break, still show over
// the first ball or two. A card that has waited past STALE_BALLS is dropped.
export const FRESH_BALLS = 3;
const STALE_BALLS = 6;

export interface OverlayCard {
  kind: "batter" | "bowler";
  playerId: number;
  // Index into match.innings.
  innings: number;
}

export const overlayCardKey = (card: OverlayCard) => `${card.innings}:${card.kind}:${card.playerId}`;

// The innings being played, if one is.
function inningsOn(match: CricketMatch) {
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  if (match.status !== "live" || !innings || innings.closed) return null;
  return { innings, index };
}

const facedBy = (innings: CricketInnings, playerId: number) =>
  innings.balls.filter((ball) => ball.batterId === playerId && ball.extraType !== "wide" && !ball.noDelivery).length;
const bowledBy = (innings: CricketInnings, playerId: number) =>
  innings.balls.filter((ball) => ball.bowlerId === playerId && isLegal(ball)).length;

// The players just in, batters (striker first) before the bowler.
export function freshCards(match: CricketMatch): OverlayCard[] {
  const on = inningsOn(match);
  if (!on) return [];
  const { innings, index } = on;
  const cards: OverlayCard[] = [];
  for (const playerId of [innings.strikerId, innings.nonStrikerId]) {
    if (playerId !== null && facedBy(innings, playerId) < FRESH_BALLS) cards.push({ kind: "batter", playerId, innings: index });
  }
  if (innings.bowlerId !== null && bowledBy(innings, innings.bowlerId) < FRESH_BALLS) {
    cards.push({ kind: "bowler", playerId: innings.bowlerId, innings: index });
  }
  return cards;
}

// Still worth showing when its turn comes: the batter still in, the bowler
// still on, and neither long past their start.
export function cardStillDue(match: CricketMatch, card: OverlayCard) {
  const on = inningsOn(match);
  if (!on || on.index !== card.innings) return false;
  const { innings } = on;
  if (card.kind === "batter") {
    const atCrease = innings.strikerId === card.playerId || innings.nonStrikerId === card.playerId;
    return atCrease && facedBy(innings, card.playerId) < STALE_BALLS;
  }
  return innings.bowlerId === card.playerId && bowledBy(innings, card.playerId) < STALE_BALLS;
}

// The card's top line: an opener, or someone coming in later.
export function cardKicker(match: CricketMatch, card: OverlayCard) {
  const innings = match.innings[card.innings];
  if (card.kind === "batter") return innings?.balls.some(isWicket) ? "New batter" : "Opening the batting";
  const before = innings?.balls.filter((ball) => isLegal(ball) && ball.bowlerId !== card.playerId).length ?? 0;
  return before === 0 ? "Opening the bowling" : "Into the attack";
}
