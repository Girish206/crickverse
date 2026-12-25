import type { CricketMatch } from "../api/types";
import type { OverlayOptions } from "./overlayOptions";

// What the overlay is showing right now (see OverlayView): "soon" is the plain
// bar before there's a score, or for a result with no balls behind it.
export type OverlayShown =
  | { kind: "soon" }
  | { kind: "bar" }
  | { kind: "teams" }
  | { kind: "card"; index: number }
  | { kind: "summary" };

// A screen as a string, for telling when it changes ("bar", "card-1"), and
// back.
export const overlayShownKey = (shown: OverlayShown) => (shown.kind === "card" ? `card-${shown.index}` : shown.kind);
export function overlayShownOfKey(key: string): OverlayShown {
  if (key.startsWith("card-")) return { kind: "card", index: Number(key.slice(5)) };
  return { kind: key as Exclude<OverlayShown["kind"], "card"> };
}

const hasPlayers = (match: CricketMatch) => match.teams.every((team) => team.playerIds.length > 0);

// The innings to show on the scorecard: the one on, or at a break the one
// just finished (the next one opens with no balls, or not at all yet).
function cardInnings(match: CricketMatch) {
  for (let i = match.innings.length - 1; i >= 0; i--) {
    if (match.innings[i].balls.length > 0) return i;
  }
  return null;
}

// Between innings: the last one closed (the next not opened), or the next
// one opened with no ball bowled in it yet.
function atInningsBreak(match: CricketMatch) {
  const last = match.innings.at(-1);
  if (!last || match.status !== "live") return false;
  return last.closed || (last.balls.length === 0 && match.innings.length > 1);
}

export function overlayShown(match: CricketMatch, options: OverlayOptions): OverlayShown {
  const played = cardInnings(match);
  const finished = match.status === "completed" || match.status === "abandoned";
  const started = match.status !== "scheduled" && match.innings.length > 0;
  const teams: OverlayShown = hasPlayers(match) ? { kind: "teams" } : { kind: "soon" };
  switch (options.view) {
    case "teams":
      return teams;
    case "card":
      return played === null ? teams : { kind: "card", index: played };
    case "summary":
      return played === null ? teams : { kind: "summary" };
    case "bar":
      return started ? { kind: "bar" } : { kind: "soon" };
    case "auto":
      if (finished) return played === null ? { kind: "soon" } : { kind: "summary" };
      if (played === null) return teams;
      if (atInningsBreak(match)) return { kind: "card", index: played };
      return { kind: "bar" };
  }
}

const ORDINALS = ["1st", "2nd", "3rd", "4th"];
export const inningsLabel = (index: number) => `${ORDINALS[index] ?? `${index + 1}th`} innings`;

// What the overlay has up right now, in words (the Go live sheet's preview).
export function overlayShownLabel(match: CricketMatch, options: OverlayOptions) {
  const shown = overlayShown(match, options);
  switch (shown.kind) {
    case "soon":
      return "the plain score bar";
    case "bar":
      return "the score bar";
    case "teams":
      return "the playing XIs";
    case "card":
      return `the ${inningsLabel(shown.index)} scorecard`;
    case "summary":
      return "the match summary";
  }
}
