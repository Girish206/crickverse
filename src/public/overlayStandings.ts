import type { PublicPlayer } from "../api/hooks/cricket/useCricketPublic";
import type { CricketBracketSlot, CricketMatch, CricketPhase, CricketTournament } from "../api/types";
import {
  championOf,
  makeResolver,
  shareableStandings,
  type Resolver,
  type ShareableStandings,
} from "../admin/cricket/format/formatEngine";
import { countsForTable, isFinished, playerStats, type PlayerStats } from "../admin/cricket/stats";

// A result as the points table's form guide shows it: won, lost, tied, no
// result.
export type OverlayForm = "W" | "L" | "T" | "N";

// A leaderboard: its top ten.
export interface OverlayBoard {
  key: "runs" | "wickets" | "mvp";
  title: string;
  rows: PlayerStats[];
}

// The tournament's knockout phase: its bracket, who's known so far and,
// the final played, the champion (by team index).
export interface OverlayKnockouts {
  phase: CricketPhase;
  resolve: Resolver;
  champion: number | null;
}

// The stream overlay's tournament screens: the points table (its
// tournament's tables as the app's Points Table and shared pictures work them
// out, shareableStandings) with the teams' logos and recent form by index;
// the leaderboards; the knockouts. With the tournament's matches and players,
// for names and photos of players not in the match on.
export type OverlayStandings = ShareableStandings & {
  logos: (string | null)[];
  form: Map<number, OverlayForm[]>;
  boards: OverlayBoard[];
  knockouts: OverlayKnockouts | null;
  tournament: CricketTournament;
  matches: CricketMatch[];
  players: PublicPlayer[];
};

const BOARD_ROWS = 10;
const FORM_LENGTH = 5;

// Most runs (fewer balls first), most wickets (fewer runs first) and the
// MVP (impact points), as the app's leaderboard ranks them.
function boardsOf(matches: CricketMatch[]): OverlayBoard[] {
  const rows = [...playerStats(matches).values()];
  return [
    {
      key: "runs" as const,
      title: "Most runs",
      rows: rows.filter((s) => s.runs > 0).sort((a, b) => b.runs - a.runs || a.ballsFaced - b.ballsFaced),
    },
    {
      key: "wickets" as const,
      title: "Most wickets",
      rows: rows.filter((s) => s.wickets > 0).sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded),
    },
    {
      key: "mvp" as const,
      title: "MVP",
      rows: rows.filter((s) => s.impact > 0).sort((a, b) => b.impact - a.impact || b.playerOfMatch - a.playerOfMatch),
    },
  ].map((board) => ({ ...board, rows: board.rows.slice(0, BOARD_ROWS) }));
}

// Each team's last five league results, oldest first.
function formOf(matches: CricketMatch[]) {
  const form = new Map<number, OverlayForm[]>();
  const done = matches
    .filter((m) => isFinished(m) && countsForTable(m))
    .sort((a, b) => (a.completedAt ?? a.createdAt).localeCompare(b.completedAt ?? b.createdAt));
  for (const m of done) {
    m.teams.forEach((team, side) => {
      const result: OverlayForm =
        m.status === "abandoned" ? "N" : m.winner === null ? "T" : m.winner === side ? "W" : "L";
      form.set(team.teamIndex, [...(form.get(team.teamIndex) ?? []), result].slice(-FORM_LENGTH));
    });
  }
  return form;
}

// The knockout phase to show: the match on's own, else the last one.
function knockoutsOf(tournament: CricketTournament, matches: CricketMatch[], match: CricketMatch | null) {
  const format = tournament.format;
  if (!format) return null;
  const phases = format.phases.filter((p) => p.kind === "knockout" && p.slots.length > 0);
  const phase = phases.find((p) => p.id === match?.phaseId) ?? phases.at(-1);
  if (!phase) return null;
  const resolve = makeResolver(tournament, format, matches);
  return { phase, resolve, champion: championOf(format, matches, resolve) };
}

// With `match`, followed ball by ball, in place of its copy among `matches`,
// so its result counts the moment it's in.
export function overlayStandings(
  tournament: CricketTournament,
  matches: CricketMatch[],
  match: CricketMatch | null,
  players: PublicPlayer[] = [],
): OverlayStandings {
  const current = !match
    ? matches
    : matches.some((m) => m.id === match.id)
      ? matches.map((m) => (m.id === match.id ? match : m))
      : [...matches, match];
  return {
    ...shareableStandings(tournament, current),
    logos: tournament.teams.map((team) => team.logoUrl ?? null),
    form: formOf(current),
    boards: boardsOf(current),
    knockouts: knockoutsOf(tournament, current, match),
    tournament,
    matches: current,
    players,
  };
}

// What there is to show: a table with teams in it, a leaderboard with
// someone on it, a bracket.
export const hasTable = (standings: OverlayStandings | null | undefined) =>
  Boolean(standings?.tables.some((t) => t.rows.length > 0));
export const hasLeaders = (standings: OverlayStandings | null | undefined) =>
  Boolean(standings?.boards.some((b) => b.rows.length > 0));
export const hasKnockouts = (standings: OverlayStandings | null | undefined) => Boolean(standings?.knockouts);

// The bracket laid out, in the overlay's units (--ov-u): a match a column
// after the matches it takes its teams from, level with them where there's
// room (as the app's BracketChart lays it out).
export const BRACKET_CARD = { w: 21, h: 7.6, colGap: 4.5, rowGap: 1.4, head: 2.4, row: 2.6 };

export function bracketLayout(phase: CricketPhase) {
  const codes = new Set(phase.slots.map((slot) => slot.code));
  const feeders = (slot: CricketBracketSlot) =>
    [slot.home, slot.away].flatMap((source) =>
      source.from !== "rank" && source.from !== "team" && codes.has(source.slot) ? [source] : [],
    );
  const depth = new Map<string, number>();
  const depthOf = (slot: CricketBracketSlot): number => {
    if (!depth.has(slot.code)) {
      const refs = feeders(slot).map((source) => phase.slots.find((s) => s.code === source.slot)!);
      depth.set(slot.code, refs.length ? 1 + Math.max(...refs.map(depthOf)) : 0);
    }
    return depth.get(slot.code)!;
  };
  phase.slots.forEach(depthOf);

  const { w, h, colGap, rowGap } = BRACKET_CARD;
  const top = new Map<string, number>();
  const columns = Math.max(...phase.slots.map((slot) => depth.get(slot.code)!)) + 1;
  for (let column = 0; column < columns; column += 1) {
    const slots = phase.slots.filter((slot) => depth.get(slot.code) === column);
    const wanted = slots.map((slot, i) => {
      const refs = feeders(slot).map((source) => top.get(source.slot)!);
      return { slot, y: refs.length ? refs.reduce((a, b) => a + b, 0) / refs.length : i * (h + rowGap) };
    });
    let next = 0;
    for (const { slot, y } of wanted.sort((a, b) => a.y - b.y)) {
      const placed = Math.max(y, next);
      top.set(slot.code, placed);
      next = placed + h + rowGap;
    }
  }
  const position = (slot: CricketBracketSlot) => ({ x: depth.get(slot.code)! * (w + colGap), y: top.get(slot.code)! });
  return {
    position,
    feeders,
    columns,
    width: columns * (w + colGap) - colGap,
    height: Math.max(...top.values()) + h,
  };
}
