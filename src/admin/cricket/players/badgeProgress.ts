import type { CricketBadge, CricketMatch } from "../../../api/types";
import { battingCard, bowlingCard, creditsBowler, isCatch, isWicket } from "../stats";
import { badgeItems, type Item } from "./badges";

// Badge news: what a player has just unlocked and what they're close to,
// for Home (from their stored badges) and a live match (stored badges plus
// what they've done in it so far).

export interface BadgeNews {
  playerId: number;
  item: Item;
  // earned: unlocked (lately, or in this match); near: close to it.
  kind: "earned" | "near";
  text: string;
  // How far towards it (0 to 1), for the medal's ring.
  progress?: number;
  // Higher first.
  score: number;
}

const DAY = 24 * 60 * 60 * 1000;
// What Home counts as "lately", and how close a milestone has to be.
const RECENT_DAYS = 14;
const NEAR_SHARE = 0.2;

// "1 runs" reads "1 run", "1 sixes" "1 six".
export const unitText = (n: number, unit: string) =>
  n === 1 ? unit.replace(/\b(run|four|wicket|award)s\b/, "$1").replace(/\b(six|catch|match)es\b/, "$1") : unit;

export const agoText = (at: string, now = Date.now()) => {
  const days = Math.floor((now - new Date(at).getTime()) / DAY);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
};

// Each player's best few, then the best of all: no one player fills it.
function pick(news: BadgeNews[], perPlayer: number, total: number) {
  const taken = new Map<number, number>();
  const seen = new Set<string>();
  const out: BadgeNews[] = [];
  for (const n of [...news].sort((a, b) => b.score - a.score)) {
    const key = `${n.playerId}:${n.item.id}`;
    if (seen.has(key) || (taken.get(n.playerId) ?? 0) >= perPlayer) continue;
    seen.add(key);
    taken.set(n.playerId, (taken.get(n.playerId) ?? 0) + 1);
    out.push(n);
    if (out.length === total) break;
  }
  return out;
}

// ---------- Home ----------

// Badges unlocked in the last two weeks (newest first), then the next
// milestones a fifth of the way there or more (closest first).
export function homeBadgeNews(byPlayer: Record<string, CricketBadge[]>, now = Date.now(), total = 8): BadgeNews[] {
  const news: BadgeNews[] = [];
  for (const [id, badges] of Object.entries(byPlayer)) {
    const playerId = Number(id);
    const items = badgeItems(badges);
    for (const item of items) {
      if (item.unlocked && item.at) {
        const age = now - new Date(item.at).getTime();
        if (age < 0 || age > RECENT_DAYS * DAY) continue;
        const verb = item.ladder ? "Unlocked" : (item.count ?? 0) > 1 ? "Earned again" : "Earned";
        news.push({
          playerId,
          item,
          kind: "earned",
          text: `${verb} ${agoText(item.at, now)}`,
          score: 2 + 1 - age / (RECENT_DAYS * DAY),
        });
      }
      // The next milestone up its ladder only.
      const next = item.ladder?.find((i) => !i.unlocked);
      if (next === item && item.target && item.current) {
        const share = item.current / item.target;
        if (share < NEAR_SHARE) continue;
        const left = item.target - item.current;
        news.push({
          playerId,
          item,
          kind: "near",
          text: `${left} ${unitText(left, item.unit ?? "")} to go`,
          progress: share,
          score: share,
        });
      }
    }
  }
  return pick(news, 2, total);
}

// ---------- A live match ----------

// The career ladders a match adds to as it goes, and how close counts as
// close in one (runs to go, sixes to go...).
const LIVE_LADDERS = {
  "career-runs": 20,
  "career-fours": 3,
  "career-sixes": 2,
  "career-wickets": 2,
  "career-catches": 1,
} as const;
type LiveLadder = keyof typeof LIVE_LADDERS;

// Feats in a match: [key, the figure it takes, close from]. Within a group
// only the highest reached counts (a fifty isn't also a thirty).
const LIVE_FEATS: Record<"runs" | "sixes" | "fours" | "wickets" | "catches", [string, number, number][]> = {
  runs: [
    ["hundred", 100, 85],
    ["fifty", 50, 40],
    ["thirty", 30, 22],
  ],
  sixes: [
    ["six-machine", 6, 5],
    ["six-hitter", 3, 2],
  ],
  fours: [["boundary-rush", 5, 4]],
  wickets: [
    ["five-wickets", 5, 4],
    ["four-wickets", 4, 3],
    ["three-wickets", 3, 2],
  ],
  catches: [["safe-hands", 3, 2]],
};

// Each player's line in the match so far.
function liveLines(match: CricketMatch) {
  const lines = new Map<number, { runs: number; fours: number; sixes: number; wickets: number; catches: number }>();
  const lineOf = (id: number) => {
    const line = lines.get(id) ?? { runs: 0, fours: 0, sixes: 0, wickets: 0, catches: 0 };
    lines.set(id, line);
    return line;
  };
  for (const innings of match.innings) {
    for (const row of battingCard(innings)) {
      const line = lineOf(row.playerId);
      line.runs += row.runs;
      line.fours += row.fours;
      line.sixes += row.sixes;
    }
    for (const row of bowlingCard(innings)) lineOf(row.playerId).wickets += row.wickets;
    for (const ball of innings.balls) if (isCatch(ball) && ball.fielderId !== null) lineOf(ball.fielderId).catches += 1;
  }
  return lines;
}

// The bowler's last two balls that count towards a hat-trick (wides and
// no-balls that took no wicket don't break one) both took wickets, and the
// third hasn't come yet.
function onHatTrick(match: CricketMatch, bowlerId: number) {
  const innings = match.innings[match.innings.length - 1];
  const counted = innings.balls.filter(
    (ball) =>
      ball.bowlerId === bowlerId &&
      ball.extraType !== "penalty" &&
      !ball.noDelivery &&
      (isWicket(ball) || (ball.extraType !== "wide" && ball.extraType !== "no-ball")),
  );
  const [a, b, c] = counted.slice(-3).reverse();
  return !!a && !!b && creditsBowler(a) && creditsBowler(b) && !(c && creditsBowler(c));
}

// A live match's badge watch: career milestones passed in it first (and a
// hat-trick ball), then the badges its players are closest to (at the crease
// for batting ones, in the field for the rest), then feats earned in it.
export function liveBadgeNews(match: CricketMatch, byPlayer: Record<string, CricketBadge[]>, total = 6): BadgeNews[] {
  return pick(allLiveBadgeNews(match, byPlayer), 3, total);
}

// Every piece of live news, before liveBadgeNews keeps the best few: what the
// unlock pop-ups (useBadgeUnlockToasts) look through, so none is missed.
export function allLiveBadgeNews(match: CricketMatch, byPlayer: Record<string, CricketBadge[]>): BadgeNews[] {
  const innings = match.innings[match.innings.length - 1];
  if (!innings) return [];
  const lines = liveLines(match);
  const batting = new Set([innings.strikerId, innings.nonStrikerId].filter((id): id is number => id !== null));
  const fielding = new Set(bowlingCard(innings).map((row) => row.playerId));
  if (innings.bowlerId !== null) fielding.add(innings.bowlerId);
  const news: BadgeNews[] = [];

  for (const [id, badges] of Object.entries(byPlayer)) {
    const playerId = Number(id);
    const items = badgeItems(badges);
    const byId = new Map(items.map((i) => [i.id, i]));
    const line = lines.get(playerId) ?? { runs: 0, fours: 0, sixes: 0, wickets: 0, catches: 0 };
    const live: Record<LiveLadder, number> = {
      "career-runs": line.runs,
      "career-fours": line.fours,
      "career-sixes": line.sixes,
      "career-wickets": line.wickets,
      "career-catches": line.catches,
    };
    const active: Record<LiveLadder, boolean> = {
      "career-runs": batting.has(playerId),
      "career-fours": batting.has(playerId),
      "career-sixes": batting.has(playerId),
      "career-wickets": fielding.has(playerId),
      "career-catches": fielding.has(playerId),
    };

    // Career milestones: passed in this match, or the next one close.
    for (const key of Object.keys(LIVE_LADDERS) as LiveLadder[]) {
      const badge = badges.find((b) => b.key === key);
      if (!badge?.marks) continue;
      const sum = badge.count + live[key];
      for (const mark of badge.marks) {
        const item = byId.get(`${key}:${mark}`);
        if (!item) continue;
        if (badge.count < mark && sum >= mark) {
          news.push({ playerId, item: { ...item, unlocked: true }, kind: "earned", text: "Unlocked in this match", score: 3.2 + mark / 1e6 });
        }
      }
      const next = badge.marks.find((mark) => mark > sum);
      const item = next !== undefined ? byId.get(`${key}:${next}`) : undefined;
      if (next !== undefined && item && active[key] && next - sum <= LIVE_LADDERS[key]) {
        const left = next - sum;
        news.push({
          playerId,
          item,
          kind: "near",
          text: `${left} ${unitText(left, item.unit ?? "")} away`,
          progress: sum / next,
          score: 2 + 1 - left / (LIVE_LADDERS[key] + 1),
        });
      }
    }

    // Matches played: the next one comes with this match's end.
    const matches = badges.find((b) => b.key === "career-matches");
    if (matches?.next != null && matches.count + 1 >= matches.next) {
      const item = byId.get(`career-matches:${matches.next}`);
      if (item) news.push({ playerId, item, kind: "near", text: "Unlocks when this match ends", progress: matches.count / matches.next, score: 2 });
    }

    // Feats in this match.
    const figures = { runs: line.runs, sixes: line.sixes, fours: line.fours, wickets: line.wickets, catches: line.catches };
    for (const group of Object.keys(LIVE_FEATS) as (keyof typeof LIVE_FEATS)[]) {
      const value = figures[group];
      const canAdd = group === "wickets" || group === "catches" ? fielding.has(playerId) : batting.has(playerId);
      const reached = LIVE_FEATS[group].find(([, needs]) => value >= needs);
      if (reached) {
        const item = byId.get(reached[0]);
        if (item) news.push({ playerId, item: { ...item, unlocked: true }, kind: "earned", text: "Earned in this match", score: 1.5 + reached[1] / 1e4 });
      }
      // The next one up in the group, if it's close.
      const next = [...LIVE_FEATS[group]].reverse().find(([, needs]) => value < needs);
      if (next && canAdd && value >= next[2]) {
        const item = byId.get(next[0]);
        const left = next[1] - value;
        const unit = group === "catches" ? "catches" : group;
        if (item) {
          news.push({
            playerId,
            item,
            kind: "near",
            text: `${left} ${unitText(left, unit)} away`,
            progress: value / next[1],
            score: 2.5 + value / next[1] / 2,
          });
        }
      }
    }

    if (fielding.has(playerId) && onHatTrick(match, playerId)) {
      const item = byId.get("hat-trick");
      if (item) news.push({ playerId, item, kind: "near", text: "On a hat-trick!", progress: 2 / 3, score: 4 });
    }
  }
  return news;
}
