import { useMemo } from "react";
import { useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { ballsPerOverOf, type CricketMatch, type CricketMatchStage } from "../../../api/types";
import { avatarColorFor } from "../avatarColor";
import { chaseInfo, inningsSummary, onSide, rate } from "../stats";

// Every round a match can be played in, in tournament order. `note` and
// `icon` describe it in the stage picker.
export const STAGES: { value: CricketMatchStage; label: string; note: string; icon: string }[] = [
  { value: "league", label: "League", note: "Regular round-robin match", icon: "fa-list-ol" },
  { value: "group", label: "Group Stage", note: "Played within a group", icon: "fa-layer-group" },
  { value: "super-league", label: "Super League", note: "Super 6 / Super 8 round", icon: "fa-star" },
  { value: "round-of-16", label: "Round of 16", note: "First knockout round", icon: "fa-sitemap" },
  { value: "quarter-final", label: "Quarter-final", note: "Last eight", icon: "fa-sitemap" },
  { value: "eliminator", label: "Eliminator", note: "Loser is knocked out", icon: "fa-circle-xmark" },
  { value: "qualifier-1", label: "Qualifier 1", note: "Winner goes to the final", icon: "fa-flag-checkered" },
  { value: "qualifier-2", label: "Qualifier 2", note: "Winner takes the last final spot", icon: "fa-flag-checkered" },
  { value: "semi-final", label: "Semi-final", note: "Last four", icon: "fa-medal" },
  { value: "third-place", label: "3rd Place Play-off", note: "Between the losing semi-finalists", icon: "fa-award" },
  { value: "final", label: "Final", note: "Decides the champion", icon: "fa-trophy" },
  { value: "friendly", label: "Friendly / Practice", note: "Practice or exhibition match", icon: "fa-handshake" },
];

// On the scorecard already: they've batted, bowled or fielded, or are out
// there now. Their balls belong to their side, so they stay on it.
export function hasPlayed(match: CricketMatch, playerId: number) {
  return match.innings.some(
    (innings) =>
      innings.balls.some((ball) =>
        [ball.batterId, ball.nonStrikerId, ball.bowlerId, ball.dismissedId, ball.fielderId, ball.secondFielderId, ball.lapseFielderId].includes(playerId),
      ) || [innings.strikerId, innings.nonStrikerId, innings.bowlerId].includes(playerId),
  );
}

export const stageLabel = (stage: CricketMatchStage | null) => STAGES.find((s) => s.value === stage)?.label ?? "League";

// Knockout rounds stand out on a match card's stage badge: the final in
// gold, the other knockouts in the brand colour (a CSS modifier class, with
// its leading space; "" for league, group and friendly matches).
const KNOCKOUTS = new Set<CricketMatchStage>([
  "round-of-16",
  "quarter-final",
  "eliminator",
  "qualifier-1",
  "qualifier-2",
  "semi-final",
  "third-place",
]);
export function stageTone(match: CricketMatch) {
  if (match.stage === "final") return " is-final";
  return match.stage && KNOCKOUTS.has(match.stage) ? " is-knockout" : "";
}

// A match's stage. Outside a tournament there's no league, so a standalone
// match with no stage (or the old "league" default) is just a "Match".
// A format's group match names its group ("Group A"), and a series match
// its number ("Match 2").
export function matchStageLabel(match: CricketMatch) {
  if (match.tournamentId === null && (match.stage === null || match.stage === "league")) return "Match";
  const series = match.slot?.match(/^M(\d+)$/);
  if (series) return `Match ${series[1]}`;
  if (match.stage === "group" && match.group) return `Group ${match.group}`;
  return stageLabel(match.stage ?? "league");
}

// The stage as a match page's heading: "Semi-final Match". A label that's
// already a match ("Match", a series' "Match 2") stays as it is.
export function matchHeading(match: CricketMatch) {
  const label = matchStageLabel(match);
  return label.startsWith("Match") ? label : `${label} Match`;
}

// The heading and the tournament on one small line, for when the teams' names
// are the title: "Semi-final · Appu Premier League".
export function matchHeadingLine(match: CricketMatch, tournamentName: string | null | undefined) {
  return tournamentName ? `${matchHeading(match)} · ${tournamentName}` : matchHeading(match);
}

// "Test Strikers" → "TS", for the team badge.
export function teamInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

// A finished match's details (ground, date, match type) can still be fixed
// for a day after it ends; the API holds to the same window. Older matches
// go by their last ball.
const EDIT_AFTER_FINISH_MS = 24 * 60 * 60 * 1000;
export function editableAfterFinish(match: CricketMatch, now = Date.now()) {
  if (match.status !== "completed" && match.status !== "abandoned") return false;
  const lastBall = Math.max(0, ...match.innings.flatMap((innings) => innings.balls.map((ball) => (ball.at ? Date.parse(ball.at) : 0))));
  const ended = match.completedAt ? Date.parse(match.completedAt) : lastBall;
  return ended > 0 && now - ended <= EDIT_AFTER_FINISH_MS;
}

export function formatMatchDate(value: string | null) {
  if (!value) return "Date not set";
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    hour12: true,
    minute: "2-digit",
  });
}

// id → name lookup over the shared player list.
export function usePlayerNames() {
  const { data: players } = useCricketPlayers();
  return useMemo(() => {
    const names = new Map((players ?? []).map((player) => [player.id, player.name]));
    return (playerId: number | null) => (playerId === null ? "" : (names.get(playerId) ?? "Unknown"));
  }, [players]);
}

// " (c)", " (wk)" or " (c & wk)" for a side's captain and keeper in this match.
export function roleMarkOf(match: Pick<CricketMatch, "teams"> | undefined, playerId: number | null) {
  if (!match || playerId === null) return "";
  const team = match.teams.find((side) => onSide(side, playerId)) ??
    match.teams.find((side) => side.captainId === playerId || side.keeperId === playerId);
  if (!team) return "";
  const marks = [team.captainId === playerId && "c", team.keeperId === playerId && "wk"].filter(Boolean);
  return marks.length ? ` (${marks.join(" & ")})` : "";
}

// Removes the mark roleMarkOf added (for initials, colours and the like).
export const withoutRoleMark = (name: string) => name.replace(/ \((c|wk|c & wk)\)$/, "");

// Like usePlayerNames, with the match's captains and keepers marked.
export function useMatchPlayerNames(match: Pick<CricketMatch, "teams"> | undefined) {
  const nameOf = usePlayerNames();
  return useMemo(
    () => (playerId: number | null) => (playerId === null ? "" : nameOf(playerId) + roleMarkOf(match, playerId)),
    [nameOf, match],
  );
}

// id → photo URL lookup over the shared player list.
export function usePlayerPhotos() {
  const { data: players } = useCricketPlayers();
  return useMemo(() => {
    const photos = new Map((players ?? []).map((player) => [player.id, player.photoUrl]));
    return (playerId: number) => photos.get(playerId) ?? null;
  }, [players]);
}

// Kept in teamKey.ts (no app imports), so the analysis code can use it under Node.
export { teamKeyOf } from "../teamKey";

// Score of one side so far: "123/4 (15.2)", or nothing before they bat.
export function teamScore(match: CricketMatch, teamSlot: number) {
  const innings = match.innings.find((inn) => inn.battingTeam === teamSlot);
  if (!innings) return null;
  const summary = inningsSummary(innings, ballsPerOverOf(match));
  return { runs: `${summary.runs}/${summary.wickets}`, overs: summary.overs };
}

// Each side's badge colour, nudged apart when both names hash alike.
export function matchTeamColors(match: CricketMatch): [string, string] {
  const first = avatarColorFor(match.teams[0].name);
  let second = avatarColorFor(match.teams[1].name);
  for (let salt = 1; second === first && salt < 12; salt++) second = avatarColorFor(`${match.teams[1].name}#${salt}`);
  return [first, second];
}

// One line saying where a live game is; null before the first innings opens
// and once it's over.
export function matchStateLine(match: CricketMatch) {
  const current = match.innings[match.innings.length - 1];
  if (match.status !== "live" || !current) return null;
  const chase = match.innings.length === 2 ? chaseInfo(match) : null;
  const batting = match.teams[current.battingTeam].name;
  if (chase && current.balls.length === 0) {
    return `Innings break — ${batting} need ${chase.target} to win${chase.revised ? (match.interruptions?.length ? " (DLS)" : " (revised target)") : ""}`;
  }
  if (chase) {
    return `${batting} need ${Math.max(chase.need, 0)} run${chase.need === 1 ? "" : "s"} from ${chase.ballsLeft} ball${chase.ballsLeft === 1 ? "" : "s"}`;
  }
  const perOver = ballsPerOverOf(match);
  const now = inningsSummary(current, perOver);
  return `${batting} batting · CRR ${rate(now.runs, now.legalBalls, perOver)}`;
}

// Team slots in batting order, so the side that batted (or will bat) first
// is listed on top. Falls back to the toss, then to the fixture order.
export function battingOrder(match: CricketMatch): [number, number] {
  let first = match.innings[0]?.battingTeam;
  if (first === undefined && match.tossWinner !== null && match.tossDecision) {
    first = match.tossDecision === "bat" ? match.tossWinner : 1 - match.tossWinner;
  }
  return first === 1 ? [1, 0] : [0, 1];
}

// What the innings' extras are made of, for the score card: "2wd, 1nb".
export function extrasDetail(extras: { wides: number; noBalls: number; byes: number; legByes: number; penalty: number }) {
  const parts: string[] = [];
  if (extras.wides > 0) parts.push(`${extras.wides}wd`);
  if (extras.noBalls > 0) parts.push(`${extras.noBalls}nb`);
  if (extras.byes > 0) parts.push(`${extras.byes}b`);
  if (extras.legByes > 0) parts.push(`${extras.legByes}lb`);
  if (extras.penalty > 0) parts.push(`${extras.penalty}p`);
  return parts.join(", ");
}
