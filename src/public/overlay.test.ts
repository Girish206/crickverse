import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CricketBall, CricketInnings, CricketMatch } from "../api/types";
import { OVERLAY_DEFAULTS, overlayQuery, readOverlayOptions, type OverlayOptions } from "./overlayOptions";
import { overlayShown } from "./overlayShown";

// The live-stream overlay's link options, and which screen Auto puts up as
// the match goes.

const read = (query: string) => readOverlayOptions(new URLSearchParams(query));

describe("the overlay link", () => {
  it("is plain for the defaults", () => {
    assert.equal(overlayQuery(OVERLAY_DEFAULTS), "");
  });

  it("reads back what it writes", () => {
    const options: OverlayOptions = {
      ...OVERLAY_DEFAULTS,
      view: "card",
      top: true,
      title: false,
      stand: true,
      bursts: false,
      accent: "38bdf8",
    };
    assert.deepEqual(read(overlayQuery(options).slice(1)), options);
  });

  it("still reads the first overlay links' pos and burst", () => {
    const options = read("pos=top&burst=0");
    assert.equal(options.top, true);
    assert.equal(options.bursts, false);
    assert.equal(options.view, "auto");
  });

  it("ignores what it doesn't know", () => {
    assert.deepEqual(read("view=nope&accent=red&odds=maybe"), OVERLAY_DEFAULTS);
  });
});

const ball = (over: Partial<CricketBall> = {}): CricketBall => ({
  batterId: 1,
  nonStrikerId: 2,
  bowlerId: 10,
  runs: 1,
  extraType: null,
  extras: 0,
  wicketType: null,
  dismissedId: null,
  fielderId: null,
  ...over,
});

const innings = (balls: CricketBall[], crease: Partial<CricketInnings> = {}): CricketInnings => ({
  battingTeam: 0,
  strikerId: 1,
  nonStrikerId: 2,
  bowlerId: 10,
  closed: false,
  balls,
  ...crease,
});

const match = (over: Partial<CricketMatch> = {}): CricketMatch =>
  ({
    id: 1,
    tournamentId: null,
    teams: [
      { teamIndex: 0, name: "Lions", playerIds: [1, 2, 3] },
      { teamIndex: 1, name: "Tigers", playerIds: [10, 11, 12] },
    ],
    overs: 20,
    scheduledAt: null,
    venue: null,
    stage: null,
    city: null,
    matchType: "limited-overs",
    ballType: null,
    pitchType: null,
    status: "live",
    tossWinner: null,
    tossDecision: null,
    innings: [],
    winner: null,
    resultText: null,
    ...over,
  }) as CricketMatch;

const auto = (m: CricketMatch) => overlayShown(m, OVERLAY_DEFAULTS).kind;

describe("the overlay's Auto screen", () => {
  it("shows the playing XIs before the first ball", () => {
    assert.equal(auto(match({ status: "scheduled" })), "teams");
    assert.equal(auto(match({ innings: [innings([])] })), "teams");
  });

  it("falls back to the plain bar when a side has no players yet", () => {
    const m = match({ status: "scheduled" });
    m.teams[1].playerIds = [];
    assert.equal(auto(m), "soon");
  });

  it("shows the score bar in play", () => {
    assert.equal(auto(match({ innings: [innings([ball()])] })), "bar");
    assert.equal(auto(match({ innings: [innings([ball()], { closed: true }), innings([ball()], { battingTeam: 1 })] })), "bar");
  });

  it("shows the innings just finished at the break", () => {
    const closed = innings([ball()], { closed: true });
    assert.deepEqual(overlayShown(match({ innings: [closed] }), OVERLAY_DEFAULTS), { kind: "card", index: 0 });
    assert.deepEqual(overlayShown(match({ innings: [closed, innings([], { battingTeam: 1 })] }), OVERLAY_DEFAULTS), {
      kind: "card",
      index: 0,
    });
  });

  it("shows the summary once it's over", () => {
    const done = match({ status: "completed", resultText: "Lions won by 4 runs", innings: [innings([ball()], { closed: true })] });
    assert.equal(auto(done), "summary");
    assert.equal(auto(match({ status: "abandoned", resultText: "No result" })), "soon");
  });

  it("keeps a chosen screen, with the teams until there's a score to show", () => {
    const card = { ...OVERLAY_DEFAULTS, view: "card" as const };
    assert.equal(overlayShown(match({ status: "scheduled" }), card).kind, "teams");
    assert.deepEqual(overlayShown(match({ innings: [innings([ball()])] }), card), { kind: "card", index: 0 });
    assert.equal(overlayShown(match({ innings: [innings([ball()])] }), { ...OVERLAY_DEFAULTS, view: "bar" }).kind, "bar");
  });
});
