// Shapes returned by the shared API (portfolio-server) for /admin/cricket.
import type { MvpLock } from "../admin/cricket/stats";
export type CricketPlayerRole = "batter" | "bowler" | "all-rounder" | "wicket-keeper";
export type CricketBattingStyle = "right-hand" | "left-hand";
export type CricketBowlingStyle =
  | "right-arm-fast"
  | "right-arm-medium"
  | "right-arm-spin"
  | "left-arm-fast"
  | "left-arm-medium"
  | "left-arm-spin";

export interface CricketPlayer {
  id: number;
  name: string;
  role: CricketPlayerRole | null;
  battingStyle?: CricketBattingStyle | null;
  bowlingStyle?: CricketBowlingStyle | null;
  // Profile photo (/api/files/<id>); null = show their initial.
  photoUrl: string | null;
  // Super admins only: digits only, unique; null on players added before
  // numbers were required. Players see neither field for anyone.
  mobile?: string | null;
  // Whether they can sign in to see their own stats (an account with the
  // same mobile and cricket access). Sent to everyone, not just super admins.
  hasLogin?: boolean;
  // Super admins only: their sign-in is an organiser's (not deactivated from
  // Players), or is deactivated (Players → Deactivated).
  organiser?: boolean;
  deactivated?: boolean;
  // Super admins only: how they came to be on RunMitra (see the API's
  // cricket-joined.ts) and when.
  joined?: { via: CricketPlayerJoinedVia; at: string; hasEmail: boolean; addedBy: string | null };
  createdAt?: string;
}

export type CricketPlayerJoinedVia = "signed-up" | "invited" | "login-given" | "not-joined";

// Super admins (Players → Deactivated): a player's sign-in that can't be
// used, deactivated or with its app login turned off. Reactivating lets them
// back in; deleting frees the number to sign up again.
export interface DeactivatedAccount {
  id: number;
  name: string | null;
  mobile: string | null;
  email: string | null;
  // Deactivated; otherwise only its app login is off.
  deactivated: boolean;
  // Had a password: reactivated, they sign in with it. Without one
  // (deactivated before signing up) they're back to not signed up.
  signedUp: boolean;
  createdAt: string;
  // The player with the same number, who stays when it's deleted. With none
  // (the player was deleted) it can't be reactivated, only deleted.
  player: { id: number; name: string } | null;
}

// The signed-in user's cricket identity (GET /admin/cricket/me).
export interface CricketMe {
  // The player whose mobile matches the account's; null if none does.
  player: CricketPlayer | null;
  accountMobile: string | null;
  tournaments: CricketTournament[];
  matches: CricketMatch[];
  // Tournaments they follow (or follow a team in), those tournaments'
  // matches (a followed team's only) and the matches of players they
  // follow, leaving out ones they play in.
  followedTournaments: CricketTournament[];
  followedMatches: CricketMatch[];
  followedPlayerMatches: CricketMatch[];
  // The ones they created (and so organise).
  createdTournaments: CricketTournament[];
  createdMatches: CricketMatch[];
  // The ones they were made a scorer of (a tournament's scorers score all
  // its matches).
  scoringTournaments: CricketTournament[];
  scoringMatches: CricketMatch[];
  // Teams made outside a tournament that they created or play for.
  savedTeams: CricketSavedTeam[];
}

// A team made outside any tournament ("Create team"). One-off matches that
// pick it carry its teamKey ("f:<uuid>") on their side.
export interface CricketSavedTeam {
  id: number;
  teamKey: string;
  name: string;
  playerIds: number[];
  captainId: number | null;
  viceCaptainId: number | null;
  keeperId: number | null;
  // Its uploaded logo, or the stock one it was given (/assets/team/...).
  logoUrl: string | null;
  createdById: number;
  createdAt: string;
}

// One player to add to a team: a mobile number (with a name when it's a new
// one), or a known player by the signed token in their scanned QR code.
export type NewTeamPlayer = { mobile: string; name?: string } | { playerQr: string };

// A team's join link, as its page shows it (GET /join/:code): which team,
// and whether the viewer already plays for it. teamKey picks it as a side
// of a one-off match.
interface CricketTeamInviteBase {
  code: string;
  name: string;
  playerIds: number[];
  captainId: number | null;
  viceCaptainId: number | null;
  keeperId: number | null;
  joined: boolean;
  teamKey: string;
  logoUrl: string | null;
}

export type CricketTeamInvite =
  | (CricketTeamInviteBase & { kind: "saved"; savedTeamId: number })
  | (CricketTeamInviteBase & {
      kind: "tournament";
      tournamentId: number;
      tournamentName: string;
      teamIndex: number;
      // The tournament team they already play for, if another one.
      otherTeam: string | null;
    });

export type CricketFollowKind = "player" | "team" | "tournament";

// What's followed: a player or tournament by id, or a team by its
// tournament's id plus its index (teamIndex is null for the other kinds).
export interface CricketFollowTarget {
  kind: CricketFollowKind;
  targetId: number;
  teamIndex: number | null;
}

export interface CricketFollow extends CricketFollowTarget {
  id: number;
  followerId: number;
  createdAt: string;
}

// The signed-in player's follows; playerId is null when the account has no
// player (and so can't follow anything).
export interface CricketMyFollows {
  playerId: number | null;
  follows: CricketFollow[];
}

// GET /follows/lists: who follows the target and, for a player, what they
// follow, newest first.
export interface CricketFollowLists {
  followers: CricketFollow[];
  following: CricketFollow[];
}

export interface CricketFollowCounts {
  followers: number;
  // Players only: how many they follow.
  following: number | null;
}

// A side's captain, vice-captain and wicket-keeper (null = not picked).
export interface CricketTeamRoles {
  captainId: number | null;
  viceCaptainId: number | null;
  keeperId: number | null;
}

// A side's squad and leaders, picked while its match is being created.
export interface CricketMatchSquad extends CricketTeamRoles {
  playerIds: number[];
}

// Who last captained and kept wicket for a side (null = never named).
export type CricketLastLeaders = Pick<CricketTeamRoles, "captainId" | "keeperId">;

export interface CricketTeam {
  name: string;
  playerIds: number[];
  // Leadership, each one of playerIds; null / missing = not picked.
  captainId?: number | null;
  viceCaptainId?: number | null;
  keeperId?: number | null;
  // Built by hand or copied from another tournament; missing = generated
  // from matched sets. Generating only refills the generated teams.
  manual?: boolean;
  // Its uploaded logo, or the stock one it was given (/assets/team/...; no
  // two teams in a tournament share one).
  logoUrl?: string | null;
}

// Teams generated from matched sets (the ones generating refills).
export const isGeneratedTeam = (team: CricketTeam) => !team.manual;

// A tournament's players: those on its teams. Its squad (playerIds) is the
// pool the teams are made from (Create Teams, the auction); someone only in
// it isn't in the tournament until they're on a team.
export const tournamentPlayerIds = (tournament: { teams: CricketTeam[] }) => [
  ...new Set(tournament.teams.flatMap((team) => team.playerIds)),
];
export const playsInTournament = (tournament: { teams: CricketTeam[] }, playerId: number) =>
  tournament.teams.some((team) => team.playerIds.includes(playerId));

// Players judged equal in strength — generating teams sends each one to a
// different team. Holds at most one player per team.
export interface CricketMatchSet {
  playerIds: number[];
}

// A stoppage that cut an innings' overs or ended it (see dls.ts).
export interface CricketInterruption {
  innings: number;
  balls: number;
  wickets: number;
  ballsLeftBefore: number;
  ballsLeftAfter: number;
  at: string;
}

export interface CricketTournament {
  id: number;
  name: string;
  // A recurring tournament's seasons share a series name; each has its own
  // season label (see seriesOf). Null on tournaments made before these.
  seriesName?: string | null;
  season?: string | null;
  // The squad picked from the shared player list; only they can be matched.
  playerIds: number[];
  // One per team; players are empty until teams are generated.
  teams: CricketTeam[];
  matchSets: CricketMatchSet[];
  generatedAt: string | null;
  // Details (all null on tournaments made before they existed). Images are
  // /api/files/<id> paths.
  logoUrl: string | null;
  bannerUrl: string | null;
  city: string | null;
  ground: string | null;
  organiserName: string | null;
  organiserMobile: string | null;
  organiserEmail: string | null;
  startDate: string | null;
  endDate: string | null;
  category: CricketCategory | null;
  ballType: CricketBallType | null;
  pitchType: CricketPitchType | null;
  matchType: CricketMatchType | null;
  // Default overs per innings for its matches.
  overs: number | null;
  // Default playing conditions for its matches (see CricketMatch); each
  // match starts with these and can change its own.
  ballsPerOver?: number | null;
  bowlerOverLimit?: number | null;
  lastManStands?: boolean | null;
  impactPlayer?: boolean | null;
  freeHit?: boolean | null;
  powerplayOvers?: number | null;
  // How it's played (league, groups, playoffs, series...); null = not set
  // up, and every match counts towards one points table. See format/.
  format?: CricketFormat | null;
  // A player auction for its teams (null = never run); see AuctionPanel.
  auction?: CricketAuction | null;
  // Players who may score (and edit) its matches / it; see canManage.ts.
  scorerIds: number[];
  // Co-organisers (players) who manage it like its creator; see canManage.ts.
  organiserIds?: number[];
  // When the organiser marked it finished; null/missing = still on (or
  // decided by its dates).
  finishedAt?: string | null;
  // Anyone with the link can see it without signing in.
  isPublic?: boolean | null;
  // The live stream of the whole tournament (Go live in its settings, the
  // overlay at /overlay/tournament/:id): its settings, as the overlay link's
  // query, which a match streams with until it's given its own
  // (CricketMatch.overlay); and the match an organiser put on the stream
  // (null: whichever is on, see onAir.ts).
  overlay?: string | null;
  overlayMatchId?: number | null;
  // The account that created it (null on older ones); see canManage.ts.
  createdById: number | null;
  createdAt: string;
}

// ===== Tournament format =====
// The phases a tournament is played in, in order: a league or groups
// (round-robin), a knockout bracket, or a series between two teams.

export type CricketPhaseKind = "round-robin" | "knockout" | "series";

// Where a bracket (or super-league) team comes from: a team picked
// outright, a finishing place in an earlier phase (group null = its only
// group), or the winner / loser of a knockout match.
export type CricketTeamSource =
  | { from: "team"; teamIndex: number }
  | { from: "rank"; phaseId: string; group: string | null; rank: number }
  | { from: "winner" | "loser"; slot: string };

export interface CricketPhaseGroup {
  name: string;
  // Filled in when the phase starts (straight away for the first one).
  teamIndexes: number[];
  // A later phase's teams: where they come from.
  seeds: CricketTeamSource[];
}

// One knockout match: "Q1", "SF2", "F".
export interface CricketBracketSlot {
  code: string;
  label: string;
  stage: CricketMatchStage;
  home: CricketTeamSource;
  away: CricketTeamSource;
}

export interface CricketPhase {
  id: string;
  name: string;
  kind: CricketPhaseKind;
  groups: CricketPhaseGroup[];
  // Round-robin: times each pair meets; series: its matches.
  legs: number;
  // Round-robin: each team plays just this many (fewer than everyone once,
  // legs 1), no opponent twice. Missing / null = everyone, `legs` times.
  matchesPerTeam?: number | null;
  // Round-robin: how many from each group go through.
  qualify: number;
  // Super league: results between its teams in the earlier phase count.
  carryPoints: boolean;
  // Round-robin with no set number of matches: teams play as many as the
  // organiser adds, and it's over once the organiser ends it (closed).
  flexible?: boolean;
  closed?: boolean;
  slots: CricketBracketSlot[];
}

export interface CricketFormat {
  // Which preset it was built from (formatPresets.ts).
  preset: string;
  phases: CricketPhase[];
  // How its matches are scheduled, so later rounds follow suit.
  schedule?: CricketSchedulePrefs;
  // The organiser adds its matches by hand (each one placed in a group or
  // the bracket): none are made with it, none are deleted when it changes,
  // and a group is only done once it has played them all.
  manualMatches?: boolean;
}

export interface CricketSchedulePrefs {
  // Every match on one day, back to back.
  oneDay: boolean;
  // Weekdays played on (0 = Sunday ... 6 = Saturday).
  days: number[];
  // Matches a day when the end date isn't fixed.
  perDay: number;
  // Or each weekday its own number (index 0 = Sunday); missing / null =
  // perDay every playing day.
  dayCounts?: number[] | null;
  // "HH:MM", the day's first match.
  time: string;
  minutesBetween: number;
  // Matches at the same time, on different pitches.
  pitches: number;
}

export type CricketCategory =
  | "open"
  | "corporate"
  | "community"
  | "school"
  | "other"
  | "series"
  | "college"
  | "university";
export type CricketBallType = "tennis" | "leather" | "other";
export type CricketPitchType = "rough" | "cement" | "turf" | "astroturf" | "matting";
export type CricketMatchType = "limited-overs" | "box" | "pair" | "test" | "hundred";

// "penalty": runs awarded to the batting side (5 for a fielding offence),
// between deliveries.
export type CricketExtraType = "wide" | "no-ball" | "bye" | "leg-bye" | "penalty";

// How a batter left. "retired-hurt" and "retired" aren't wickets (the
// batter can come back); "absent-hurt" isn't either, but they can't bat.
export type CricketWicketType =
  | "bowled"
  | "caught"
  | "caught-behind"
  | "lbw"
  | "run-out"
  | "stumped"
  | "hit-wicket"
  | "hit-ball-twice"
  | "obstructing-field"
  | "retired-out"
  | "timed-out"
  | "retired-hurt"
  | "retired"
  | "absent-hurt";

export type CricketFieldingLapse = "dropped-catch" | "misfield";

export interface CricketBall {
  // Who was in place when it was bowled.
  batterId: number;
  nonStrikerId: number;
  bowlerId: number;
  // Runs off the bat.
  runs: number;
  extraType: CricketExtraType | null;
  // A wide/no-ball counts its 1-run penalty plus anything run.
  extras: number;
  wicketType: CricketWicketType | null;
  dismissedId: number | null;
  fielderId: number | null;
  // A run-out's second fielder (the one who broke the stumps), when two
  // were involved. Missing on older balls.
  secondFielderId?: number | null;
  // A catch the scorer marked as excellent (extra MVP points).
  excellentCatch?: boolean | null;
  // A fielding mistake on this ball, and who made it (costs MVP points).
  lapseType?: CricketFieldingLapse | null;
  lapseFielderId?: number | null;
  // An event between deliveries (a retirement, a Mankad, a timed out): no
  // ball bowled, so it counts for no batter, bowler or over.
  noDelivery?: boolean | null;
  // Where the shot went (the scorer's shot map; see ShotMap.tsx): -1..1
  // with the pitch at the centre, bowler's end up, off side right. Null or
  // missing = not marked.
  shotX?: number | null;
  shotY?: number | null;
  shotZone?: string | null;
  // The shot played (SHOT_TYPES in ShotMap.tsx). Null or missing = not marked.
  shotType?: string | null;
  // Where it pitched (the scorer's pitch map; PITCH_LINES / PITCH_LENGTHS in
  // analytics.ts). Null or missing = not marked.
  pitchLine?: string | null;
  pitchLength?: string | null;
  // When it was recorded. Missing on older balls.
  at?: string | null;
  // Runs the batters ran off a no-ball that weren't hit: byes or leg-byes
  // (extras, not the batter's). Missing/null = off the bat.
  byeType?: "bye" | "leg-bye" | null;
  // Where a run-out happened (the survivor is at the other end). Missing on
  // older balls.
  outEnd?: "striker" | "non-striker" | null;
  // A 4 or 6 that reached the boundary (false = all run). Missing/null on
  // older balls: 4s and 6s count as boundaries then.
  boundary?: boolean | null;
  // Runs the batters ran but didn't complete (a short run): not in `runs`,
  // but they still decide who's on strike. Missing/null = none.
  shortRuns?: number | null;
  // Whether this no-ball awards a free hit (false = free hit turned off).
  freeHit?: boolean | null;
}

export interface CricketInnings {
  // 0 or 1: index into the match's teams.
  battingTeam: number;
  strikerId: number | null;
  nonStrikerId: number | null;
  bowlerId: number | null;
  closed: boolean;
  // When it was closed; it started with its first ball's `at`. Missing
  // on older innings.
  closedAt?: string | null;
  // The match's overs when it closed. Null while in progress and on older
  // innings: read it through inningsPlan.
  oversLimit?: number | null;
  balls: CricketBall[];
}

// Who has a match open: right now, the most at once, and everyone who ever has.
export interface CricketMatchViewers {
  watching: number;
  peak: number;
  unique: number;
  // Missing from an older API.
  fans?: CricketFans;
}

export type CricketReaction = "clap" | "fire" | "wow" | "heart" | "sad";

// Fans' picks of the winner (side 0, side 1), this viewer's own, and reactions.
export interface CricketFans {
  votes: [number, number];
  myVote: number | null;
  reactions: Record<CricketReaction, number>;
}

export type CricketMatchEventKind =
  | "scorer-change"
  | "strike-swap"
  | "batter-change"
  | "bowler-change"
  | "ball-corrected"
  | "squad-change"
  | "squad-move"
  | "impact-sub"
  | "rain"
  | "reopened"
  // Logged each time the match finishes (again, after a reopen).
  | "finished";

// A line in a match's log: something done by hand while scoring, which the
// balls don't show.
export interface CricketMatchEvent {
  kind: CricketMatchEventKind;
  at: string;
  // Who did it (left out on a public link).
  by: string | null;
  // The innings (0 or 1) and the legal balls bowled in it at the time.
  innings: number | null;
  balls: number | null;
  // Players: the one going and the one coming in.
  fromId: number | null;
  toId: number | null;
  // Scorers, by name.
  fromName: string | null;
  toName: string | null;
  // Rain: the overs left to the side (null = no more play).
  overs: number | null;
}

export interface CricketMatchTeam {
  // Index into the tournament's teams.
  teamIndex: number;
  name: string;
  // Playing XI (the team's roster until the match starts).
  playerIds: number[];
  // This match's leaders (copied from the tournament team; set at the start).
  captainId?: number | null;
  viceCaptainId?: number | null;
  keeperId?: number | null;
  // Which team a one-off side is ("t:<tournamentId>:<index>" or "f:<uuid>");
  // missing on tournament matches and older one-offs. Read it through
  // teamKeyOf.
  teamKey?: string | null;
  // The team's logo, copied onto the match like its name.
  logoUrl?: string | null;
  // Its Impact Player swap, once made: who came in, and who went out (and
  // takes no further part; their balls are still theirs).
  impactInId?: number | null;
  impactOutId?: number | null;
}

export type CricketMatchStatus = "scheduled" | "live" | "completed" | "abandoned";

export type CricketMatchStage =
  | "league"
  | "group"
  | "super-league"
  | "round-of-16"
  | "quarter-final"
  | "eliminator"
  | "qualifier-1"
  | "qualifier-2"
  | "semi-final"
  | "third-place"
  | "final"
  | "friendly";

// Every ground and city already used on a match or tournament.
export interface CricketPlaces {
  grounds: string[];
  cities: string[];
}

export interface CricketMatch {
  id: number;
  // Null for a standalone match.
  tournamentId: number | null;
  teams: CricketMatchTeam[];
  overs: number;
  scheduledAt: string | null;
  venue: string | null;
  stage: CricketMatchStage | null;
  // Its place in the tournament's format: phase id, group ("A") and
  // knockout / series slot ("Q1", "M2"). Missing on matches made by hand.
  phaseId?: string | null;
  group?: string | null;
  slot?: string | null;
  city: string | null;
  matchType: CricketMatchType | null;
  ballType: CricketBallType | null;
  pitchType: CricketPitchType | null;
  status: CricketMatchStatus;
  tossWinner: number | null;
  tossDecision: "bat" | "bowl" | null;
  innings: CricketInnings[];
  // 0 or 1; null for a tie or no result.
  winner: number | null;
  resultText: string | null;
  // When it finished (completed or abandoned); null while it's on. Missing
  // on matches finished before it was recorded.
  completedAt?: string | null;
  // How a result entered by hand was decided (null/missing = played out).
  resultMethod?: CricketResultMethod | null;
  // The chase's target after a rain cut (null = first innings + 1).
  revisedTarget?: number | null;
  // Rain stoppages the scorer recorded (they set revisedTarget by DLS), and
  // the overs per side before the first one.
  interruptions?: CricketInterruption[] | null;
  scheduledOvers?: number | null;
  // Balls an over (null = 6; The Hundred plays 5).
  ballsPerOver?: number | null;
  // Most overs one bowler may bowl (null = no limit).
  bowlerOverLimit?: number | null;
  // The last batter bats on alone.
  lastManStands?: boolean | null;
  // The Impact Player rule: each side may swap one player for a substitute
  // once during the match (CricketMatchTeam.impactInId).
  impactPlayer?: boolean | null;
  // A no-ball gives a free hit (null = yes, false = off).
  freeHit?: boolean | null;
  // Overs of powerplay at the start of each innings (null = no powerplay).
  powerplayOvers?: number | null;
  // What was done by hand while scoring, oldest first.
  events?: CricketMatchEvent[];
  // Anyone with the link can watch it without signing in.
  isPublic?: boolean | null;
  // The live-stream overlay's settings from the Go live sheet, as the overlay
  // link's query ("" = all the defaults; null = never set: its tournament's
  // stream settings, or else each link's own, stand in). A running overlay
  // follows them (overlayOptionsOf).
  overlay?: string | null;
  // Bumped on every score change (the API refuses writes from older copies).
  version?: number | null;
  playerOfMatchId: number | null;
  // Its MVP points and awards, saved once it finished (see buildMvpLock).
  mvpLock?: MvpLock | null;
  // Players who may score (and edit) its matches / it; see canManage.ts.
  scorerIds: number[];
  // Who's scoring it right now (one person at a time; see useScoringSeat):
  // their account and name.
  scoringById?: number | null;
  scoringByName?: string | null;
  // Everyone who has recorded a ball in it. Empty on older matches.
  scoredByNames?: string[];
  // The account that created it (null on older ones); see canManage.ts.
  createdById: number | null;
  createdAt: string;
  // Changes on every write; the live check sends it back to hear "nothing
  // new" cheaply (null on a match not written since it was added).
  updatedAt?: string | null;
  // When the scorer tapped "Bowling" for the ball to come; cleared once it's
  // scored. Live pages show the bowler running in (BowlingNow).
  bowlingAt?: string | null;
}

export type CricketResultMethod = "super-over" | "walkover" | "forfeit" | "concede" | "dls" | "bowl-out" | "other";

// Balls in one of this match's overs.
export const ballsPerOverOf = (match: { ballsPerOver?: number | null }) => match.ballsPerOver ?? 6;

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiEnvelope<T> {
  data: T;
}

// One of a player's badges, as the server works them out (cricket-badges.ts
// there): a feat in a match with how many times it was earned, or a career
// badge with the tier reached (0 = not yet) and the total the next one needs.
export interface CricketBadge {
  key: string;
  tier: number | null;
  count: number;
  best: number | null;
  next: number | null;
  matchId: number | null;
  at: string | null;
  // Career badges: where each milestone reached so far was reached, in order.
  reached: { matchId: number; at: string }[];
  // Career badges: every milestone of the ladder (null on feats).
  marks: number[] | null;
}

// RunMitra's "What's new" notes (src/releaseNotes).
export type ReleaseNoteKind = "new" | "improved" | "fixed";

export interface ReleaseNoteItem {
  kind: ReleaseNoteKind;
  // Short and bold, e.g. "Pinned score".
  title: string;
  // One short line after it; may be "".
  text: string;
  // A picture shown under it (/api/files/<id>).
  imageUrl?: string;
}

// One line of the notifications list (the bell).
export interface AppNotification {
  id: number;
  kind: "started" | "result" | "milestone" | "award" | "team" | "fixture" | "role" | "follower" | "unfinished";
  title: string;
  body: string;
  // The page it opens.
  url: string;
  isRead: boolean;
  createdAt: string;
}

export interface ReleaseNote {
  id: number;
  // "YYYY-MM-DD".
  date: string;
  // e.g. "1.3"; null for a live update.
  version: string | null;
  items: ReleaseNoteItem[];
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ReleaseNoteInput = Pick<ReleaseNote, "date" | "version" | "items" | "isPublished">;

// GET /admin/cricket/db-stats (super admins): the shared MongoDB database.
// Sizes are bytes. A part the database user may not read comes back null.
export interface DbCollectionStats {
  name: string;
  count: number;
  size: number | null;
  avgObjSize: number | null;
  storageSize: number | null;
  indexes: number | null;
  indexSize: number | null;
}

export interface DbStats {
  database: string | null;
  version: string | null;
  pingMs: number;
  totals: {
    collections: number;
    views: number;
    objects: number;
    avgObjSize: number;
    dataSize: number;
    storageSize: number;
    indexes: number;
    indexSize: number;
    totalSize: number;
    fsUsedSize: number | null;
    fsTotalSize: number | null;
  } | null;
  server: {
    uptimeSeconds: number;
    connections: { current: number; available: number } | null;
  } | null;
  collections: DbCollectionStats[];
  checkedAt: string;
}

// A tournament's player auction (the API's cricket-auction.ts): each team's
// purse, the player under the hammer, and who went where for how much.
export interface CricketAuctionSale {
  playerId: number;
  teamIndex: number;
  price: number;
}

export interface CricketAuction {
  purse: number;
  basePrice: number;
  increment: number;
  maxPlayers: number | null;
  status: "open" | "done";
  current: { playerId: number; bid: number; teamIndex: number | null } | null;
  sold: CricketAuctionSale[];
  unsold: number[];
}
