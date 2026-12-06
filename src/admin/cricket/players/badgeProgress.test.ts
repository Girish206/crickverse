import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CricketBadge, CricketBall, CricketMatch } from "../../../api/types";
import { homeBadgeNews, liveBadgeNews, unitText } from "./badgeProgress";

// Badge news: Home's "just unlocked / nearly there", and a live match's
// badge watch.

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-05T12:00:00Z").getTime();
const daysAgo = (n: number) => new Date(NOW - n * DAY).toISOString();

const ladder = (key: string, count: number, marks: number[], reachedAt: string[] = []): CricketBadge => {
  const tier = marks.filter((m) => count >= m).length;
  return {
    key,
    tier,
    count,
    best: null,
    next: marks[tier] ?? null,
    matchId: null,
    at: reachedAt[reachedAt.length - 1] ?? null,
    reached: reachedAt.map((at, i) => ({ matchId: i + 1, at })),
    marks,
  };
};
const feat = (key: string, count: number, at: string): CricketBadge => ({
  key,
  tier: null,
  count,
  best: null,
  next: null,
  matchId: 1,
  at,
  reached: [],
  marks: null,
});

const RUNS = [50, 100, 250, 500, 750, 1000];
const MATCHES = [5, 10, 25];

describe("unitText", () => {
  it("reads one of a thing in the singular", () => {
    assert.equal(unitText(1, "runs"), "run");
    assert.equal(unitText(1, "sixes"), "six");
    assert.equal(unitText(1, "matches as captain"), "match as captain");
    assert.equal(unitText(1, "Player of the Match awards"), "Player of the Match award");
    assert.equal(unitText(3, "sixes"), "sixes");
  });
});

describe("homeBadgeNews", () => {
  it("lists badges unlocked lately, newest first, and leaves out old ones", () => {
    const news = homeBadgeNews(
      {
        "1": [ladder("career-runs", 120, RUNS, [daysAgo(30), daysAgo(2)]), feat("fifty", 1, daysAgo(5))],
      },
      NOW,
    );
    assert.deepEqual(
      news.map((n) => [n.item.name, n.kind, n.text]),
      [
        ["Century Club", "earned", "Unlocked 2 days ago"],
        ["Half Ton", "earned", "Earned 5 days ago"],
      ],
    );
  });

  it("lists the next milestone once it's a fifth of the way there", () => {
    const news = homeBadgeNews({ "2": [ladder("career-runs", 960, RUNS, RUNS.slice(0, 5).map(() => daysAgo(60)))] }, NOW);
    assert.equal(news.length, 1);
    assert.equal(news[0].kind, "near");
    assert.equal(news[0].item.name, "Thousand Club");
    assert.equal(news[0].text, "40 runs to go");
    assert.equal(news[0].progress, 0.96);
  });

  it("leaves out a next milestone under a fifth of the way there", () => {
    const at = (count: number) => homeBadgeNews({ "5": [ladder("career-runs", count, RUNS, [daysAgo(60), daysAgo(50)])] }, NOW);
    // 130 of 250 is 52%; 2 of 10 sixes is 20%, 1 of 10 is 10%.
    assert.equal(at(130)[0]?.text, "120 runs to go");
    assert.equal(homeBadgeNews({ "6": [ladder("career-sixes", 2, [10, 25])] }, NOW).length, 1);
    assert.equal(homeBadgeNews({ "7": [ladder("career-sixes", 1, [10, 25])] }, NOW).length, 0);
  });

  it("keeps it to two a player", () => {
    const news = homeBadgeNews(
      {
        "3": [
          feat("fifty", 1, daysAgo(1)),
          feat("thirty", 2, daysAgo(2)),
          feat("maiden", 1, daysAgo(3)),
          ladder("career-matches", 9, MATCHES, [daysAgo(40)]),
        ],
        "4": [feat("hundred", 1, daysAgo(10))],
      },
      NOW,
    );
    assert.equal(news.filter((n) => n.playerId === 3).length, 2);
    assert.ok(news.some((n) => n.playerId === 4));
  });
});

const ball = (over: Partial<CricketBall> = {}): CricketBall => ({
  batterId: 1,
  nonStrikerId: 2,
  bowlerId: 10,
  runs: 0,
  extraType: null,
  extras: 0,
  wicketType: null,
  dismissedId: null,
  fielderId: null,
  ...over,
});

const liveMatch = (balls: CricketBall[], crease: { strikerId?: number; nonStrikerId?: number; bowlerId?: number } = {}) =>
  ({
    status: "live",
    teams: [
      { name: "A", playerIds: [1, 2, 3] },
      { name: "B", playerIds: [10, 11] },
    ],
    innings: [{ battingTeam: 0, strikerId: 1, nonStrikerId: 2, bowlerId: 10, closed: false, balls, ...crease }],
  }) as unknown as CricketMatch;

describe("liveBadgeNews", () => {
  it("says when a batter at the crease is close to a fifty", () => {
    const balls = [...Array(7)].map(() => ball({ runs: 6 }));
    const news = liveBadgeNews(liveMatch(balls), { "1": [ladder("career-runs", 0, RUNS)] });
    const fifty = news.find((n) => n.item.id === "fifty");
    assert.equal(fifty?.text, "8 runs away");
  });

  it("marks a career milestone passed in this match as unlocked", () => {
    const balls = [ball({ runs: 6 }), ball({ runs: 6 })];
    const news = liveBadgeNews(liveMatch(balls), { "1": [ladder("career-runs", 95, RUNS)] });
    const century = news.find((n) => n.item.id === "career-runs:100");
    assert.equal(century?.kind, "earned");
    assert.equal(century?.item.unlocked, true);
    assert.equal(century?.text, "Unlocked in this match");
  });

  it("leaves out batting milestones for a batter who is out", () => {
    const balls = [ball({ runs: 4 }), ball({ wicketType: "bowled", dismissedId: 1 })];
    const news = liveBadgeNews(liveMatch(balls, { strikerId: 3 }), { "1": [ladder("career-runs", 990, RUNS)] });
    assert.equal(news.length, 0);
  });

  it("spots a bowler on a hat-trick", () => {
    const balls = [
      ball({ wicketType: "bowled", dismissedId: 1 }),
      ball({ batterId: 3, wicketType: "lbw", dismissedId: 3 }),
    ];
    const news = liveBadgeNews(liveMatch(balls, { strikerId: 4, nonStrikerId: 2 }), { "10": [ladder("career-wickets", 0, [5, 10])] });
    assert.ok(news.some((n) => n.item.id === "hat-trick" && n.text === "On a hat-trick!"));
  });

  it("says a matches milestone comes with the end of the match", () => {
    const news = liveBadgeNews(liveMatch([ball()]), { "11": [ladder("career-matches", 9, MATCHES)] });
    assert.equal(news[0]?.text, "Unlocks when this match ends");
  });
});
