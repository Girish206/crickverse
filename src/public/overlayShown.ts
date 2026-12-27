import type { CricketMatch } from "../api/types";
import type { OverlayOptions } from "./overlayOptions";

// What the overlay is showing right now (see OverlayView): "soon" is the plain
// bar before there's a score, or for a result with no balls behind it.
export type OverlayShown =
  | { kind: "soon" }
  | { kind: "bar" }
  | { kind: "teams" }
  | { kind: "card"; index: number }
  | { kind: "summary" }
  | { kind: "table" }
  | { kind: "leaders" }
  | { kind: "bracket" };

type TournamentKind = "table" | "leaders" | "bracket";

// Beyond the match: what its tournament has to show (a points table, a
// leaderboard, knockouts), and, once it's over, how many turns Auto has
// taken between the result and those.
export interface OverlayShownContext {
  table?: boolean;
  leaders?: boolean;
  bracket?: boolean;
  turn?: number;
}

// How long each of the result and the tournament's screens stays up in Auto,
// in turn, once a tournament match is over.
export const AUTO_TURN_MS = 30_000;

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

const isFinished = (match: CricketMatch) => match.status === "completed" || match.status === "abandoned";

// The tournament's screens Auto takes turns with after the result: those
// switched on that it has.
function autoExtras(options: OverlayOptions, context: OverlayShownContext): TournamentKind[] {
  return [
    options.autoTable && context.table && ("table" as const),
    options.autoLeaders && context.leaders && ("leaders" as const),
    options.autoBracket && context.bracket && ("bracket" as const),
  ].filter((kind): kind is TournamentKind => Boolean(kind));
}

export function overlayShown(match: CricketMatch, options: OverlayOptions, context: OverlayShownContext = {}): OverlayShown {
  const { turn = 0 } = context;
  const played = cardInnings(match);
  const started = match.status !== "scheduled" && match.innings.length > 0;
  const teams: OverlayShown = hasPlayers(match) ? { kind: "teams" } : { kind: "soon" };
  // A tournament screen asked for that there's nothing on yet: the match's
  // own summary (or its XIs).
  const instead: OverlayShown = played === null ? teams : { kind: "summary" };
  switch (options.view) {
    case "teams":
      return teams;
    case "card":
      return played === null ? teams : { kind: "card", index: played };
    case "summary":
      return instead;
    case "table":
    case "leaders":
    case "bracket":
      return context[options.view] ? { kind: options.view } : instead;
    case "bar":
      return started ? { kind: "bar" } : { kind: "soon" };
    case "auto":
      if (isFinished(match)) {
        const result: OverlayShown = played === null ? { kind: "soon" } : { kind: "summary" };
        const turns = [result, ...autoExtras(options, context).map((kind) => ({ kind }))];
        return turns[turn % turns.length];
      }
      if (played === null) return teams;
      if (atInningsBreak(match)) return { kind: "card", index: played };
      return { kind: "bar" };
  }
}

const ORDINALS = ["1st", "2nd", "3rd", "4th"];
export const inningsLabel = (index: number) => `${ORDINALS[index] ?? `${index + 1}th`} innings`;

// Auto takes turns between the result and the tournament's screens.
export const autoTakesTurns = (match: CricketMatch, options: OverlayOptions, context: OverlayShownContext) =>
  options.view === "auto" && isFinished(match) && autoExtras(options, context).length > 0;

const SCREEN_WORDS: Record<TournamentKind, string> = {
  table: "points table",
  leaders: "leaderboard",
  bracket: "knockouts",
};

// "a, b and c"
const listed = (words: string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

// What the overlay has up right now, in words (the Go live sheet's preview).
export function overlayShownLabel(match: CricketMatch, options: OverlayOptions, context: OverlayShownContext = {}) {
  if (autoTakesTurns(match, options, context)) {
    const result = cardInnings(match) === null ? "result" : "match summary";
    return `the ${listed([result, ...autoExtras(options, context).map((kind) => SCREEN_WORDS[kind])])} in turn`;
  }
  const shown = overlayShown(match, options, context);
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
    case "table":
      return "the points table";
    case "leaders":
      return "the leaderboard";
    case "bracket":
      return "the knockouts";
  }
}
