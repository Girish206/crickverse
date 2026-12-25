import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CricketBall, CricketInnings, CricketMatch } from "../api/types";
import { cardKicker, cardStillDue, freshCards } from "./overlayCards";
import { ballMark, ballMoments, newMoments } from "./overlayMoments";
import {
  OVERLAY_DEFAULTS,
  accentStyle,
  overlayOptionsOf,
  overlayQuery,
  readOverlayOptions,
  type OverlayOptions,
} from "./overlayOptions";
import { overlayShown, overlayShownKey, overlayShownOfKey, type OverlayShown } from "./overlayShown";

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
      style: "corner",
      top: true,
      title: false,
      stand: true,
      bursts: false,
      transitions: false,
      replay: 15,
      accent: "38bdf8",
    };
    assert.deepEqual(read(overlayQuery(options).slice(1)), options);
  });

  it("marks replays of 20 seconds, with the logo transition, unless the link says otherwise", () => {
    assert.equal(read("").replay, 20);
    assert.equal(read("").transitions, true);
    assert.equal(read("replay=0").replay, 0);
    assert.equal(read("replay=35").replay, 35);
    assert.equal(read("wipe=0").transitions, false);
    assert.equal(overlayQuery({ ...OVERLAY_DEFAULTS, replay: 0, transitions: false }), "?wipe=0&replay=0");
    for (const bad of ["replay=-5", "replay=1.5", "replay=abc", "replay=500", "replay="]) {
      assert.equal(read(bad).replay, 20, bad);
    }
  });

  it("follows the match's settings from Go live, and the link's own only on a match never set up there", () => {
    const link = new URLSearchParams("style=corner&pos=top");
    assert.equal(overlayOptionsOf(null, link).style, "corner");
    assert.equal(overlayOptionsOf(undefined, link).top, true);
    assert.deepEqual(overlayOptionsOf("view=card&wipe=0", link), { ...OVERLAY_DEFAULTS, view: "card", transitions: false });
    // Set back to the defaults there: those, whatever the link says.
    assert.deepEqual(overlayOptionsOf("", link), OVERLAY_DEFAULTS);
    // What the sheet sends is the link's query, read back the same.
    const options: OverlayOptions = { ...OVERLAY_DEFAULTS, style: "broadcast", replay: 30, accent: "1565c0" };
    assert.deepEqual(overlayOptionsOf(overlayQuery(options).slice(1), link), options);
  });

  it("shows the ticker unless the link names another bar", () => {
    assert.equal(read("").style, "ticker");
    assert.equal(read("style=broadcast").style, "broadcast");
    assert.equal(overlayQuery({ ...OVERLAY_DEFAULTS, style: "broadcast" }), "?style=broadcast");
  });

  it("still reads the first overlay links' pos and burst", () => {
    const options = read("pos=top&burst=0");
    assert.equal(options.top, true);
    assert.equal(options.bursts, false);
    assert.equal(options.view, "auto");
  });

  it("ignores what it doesn't know", () => {
    assert.deepEqual(read("view=nope&style=fancy&accent=red&odds=maybe&wipe=yes"), OVERLAY_DEFAULTS);
  });

  it("is the app's red with white on it by default, and dark text on a light colour", () => {
    assert.equal(OVERLAY_DEFAULTS.accent, "c62828");
    assert.equal(accentStyle("c62828")["--ov-on-accent"], "#fff");
    assert.equal(accentStyle("d9a531")["--ov-on-accent"], "#111");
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

  it("names each screen, for the transition between them, and reads the name back", () => {
    const screens: OverlayShown[] = [
      { kind: "soon" },
      { kind: "bar" },
      { kind: "teams" },
      { kind: "card", index: 0 },
      { kind: "card", index: 1 },
      { kind: "summary" },
    ];
    const keys = screens.map(overlayShownKey);
    assert.equal(new Set(keys).size, screens.length);
    assert.deepEqual(keys.map(overlayShownOfKey), screens);
  });
});

// Six legal balls from the striker (1) off bowler 10, then `last`.
const overOf = (last: Partial<CricketBall>) => [ball(), ball(), ball(), ball(), ball(), ball(last)];
const kinds = (m: CricketMatch, i: number, b: number) => ballMoments(m, i, b).map((moment) => moment.kind);

describe("the score bar's moments", () => {
  it("plays a four, a six and a wicket", () => {
    const m = match({
      innings: [
        innings([
          ball({ runs: 4 }),
          ball({ runs: 6 }),
          ball({ runs: 4, boundary: false }),
          ball({ runs: 0, wicketType: "bowled", dismissedId: 1 }),
          ball({ runs: 0, wicketType: "retired-hurt", dismissedId: 2 }),
        ]),
      ],
    });
    assert.deepEqual(kinds(m, 0, 0), ["four"]);
    assert.deepEqual(kinds(m, 0, 1), ["six"]);
    assert.deepEqual(kinds(m, 0, 2), [], "an all-run four is no boundary");
    assert.deepEqual(kinds(m, 0, 3), ["wicket"]);
    assert.deepEqual(kinds(m, 0, 4), [], "retired hurt isn't out");
  });

  it("gives the batter's score as of the ball", () => {
    const m = match({ innings: [innings([ball({ runs: 4 }), ball({ runs: 6 }), ball({ runs: 2 })])] });
    const [four] = ballMoments(m, 0, 0);
    assert.equal(four.kind, "four");
    assert.ok(four.kind === "four" && four.runs === 4 && four.balls === 1 && four.fours === 1 && four.sixes === 0);
  });

  it("gives a wicket's batter, score and fall", () => {
    const m = match({ innings: [innings([ball({ runs: 4 }), ball({ runs: 0, wicketType: "caught", dismissedId: 1, fielderId: 11 })])] });
    const [out] = ballMoments(m, 0, 1);
    assert.ok(out.kind === "wicket");
    assert.equal(out.playerId, 1);
    assert.equal(out.runs, 4);
    assert.equal(out.balls, 2);
    assert.equal(out.score, "4/1");
    assert.equal(out.overs, "0.2");
  });

  it("sums up the over on its last legal ball, after any wicket on it", () => {
    const m = match({ innings: [innings([...overOf({ runs: 0, wicketType: "bowled", dismissedId: 1 }), ball()])] });
    assert.deepEqual(kinds(m, 0, 4), []);
    assert.deepEqual(kinds(m, 0, 5), ["wicket", "over"]);
    const over = ballMoments(m, 0, 5)[1];
    assert.ok(over.kind === "over");
    assert.equal(over.number, 1);
    assert.equal(over.runs, 5);
    assert.equal(over.wickets, 1);
    assert.equal(over.figures, "1.0-0-5-1");
    assert.equal(over.score, "5/1");
    assert.equal(over.state, "CRR 5.00");
  });

  it("waits for a legal ball to end the over", () => {
    const m = match({ innings: [innings([ball(), ball(), ball(), ball(), ball(), ball({ runs: 0, extraType: "wide", extras: 1 }), ball()])] });
    assert.deepEqual(kinds(m, 0, 5), []);
    assert.deepEqual(kinds(m, 0, 6), ["over"]);
  });

  it("gives the chase at the end of an over in the second innings", () => {
    const first = innings([ball({ runs: 6 }), ball({ runs: 6 }), ball({ runs: 6 })], { closed: true });
    const m = match({ innings: [first, innings(overOf({}), { battingTeam: 1 })] });
    const over = ballMoments(m, 1, 5).at(-1)!;
    assert.ok(over.kind === "over");
    assert.equal(over.state, "Need 13 off 114");
  });

  it("leaves out the over summary when it ends the innings", () => {
    const m = match({ overs: 1, innings: [innings(overOf({}))] });
    assert.deepEqual(kinds(m, 0, 5), []);
    assert.deepEqual(kinds(match({ status: "completed", innings: [innings(overOf({}))] }), 0, 5), []);
  });

  it("plays the balls added since it last looked, not those there on load or after an undo", () => {
    const before = match({ innings: [innings([ball()])] });
    const after = match({ innings: [innings([ball(), ball({ runs: 4 }), ball({ runs: 6 })])] });
    assert.deepEqual(newMoments(after, null), []);
    assert.deepEqual(
      newMoments(after, ballMark(before)).map((moment) => moment.kind),
      ["four", "six"],
    );
    assert.deepEqual(newMoments(before, ballMark(after)), []);
  });

  it("follows into the next innings", () => {
    const first = innings([ball(), ball({ runs: 4 })]);
    const before = match({ innings: [first] });
    const after = match({ innings: [{ ...first, closed: true }, innings([ball({ runs: 6, batterId: 10, bowlerId: 1 })], { battingTeam: 1 })] });
    assert.deepEqual(newMoments(after, ballMark(before)).map((moment) => moment.kind), ["six"]);
  });
});

describe("the player cards", () => {
  it("are for the batters just in and the bowler just on, striker first", () => {
    const m = match({ innings: [innings([ball(), ball()])] });
    assert.deepEqual(
      freshCards(m).map((card) => `${card.kind}:${card.playerId}`),
      ["batter:1", "batter:2", "bowler:10"],
    );
  });

  it("are over once the player has had a few balls", () => {
    const m = match({ innings: [innings([ball(), ball(), ball(), ball()])] });
    assert.deepEqual(freshCards(m).map((card) => `${card.kind}:${card.playerId}`), ["batter:2"]);
  });

  it("drop one whose player has gone by its turn", () => {
    const m = match({ innings: [innings([ball()], { strikerId: 3 })] });
    assert.equal(cardStillDue(m, { kind: "batter", playerId: 1, innings: 0 }), false);
    assert.equal(cardStillDue(m, { kind: "batter", playerId: 3, innings: 0 }), true);
    assert.equal(cardStillDue(match({ status: "completed", innings: m.innings }), { kind: "batter", playerId: 3, innings: 0 }), false);
  });

  it("say who's opening and who's new", () => {
    const m = match({ innings: [innings([ball(), ball({ wicketType: "bowled", dismissedId: 1 })], { strikerId: 3, bowlerId: 11 })] });
    assert.equal(cardKicker(m, { kind: "batter", playerId: 3, innings: 0 }), "New batter");
    assert.equal(cardKicker(match({ innings: [innings([])] }), { kind: "batter", playerId: 1, innings: 0 }), "Opening the batting");
    assert.equal(cardKicker(m, { kind: "bowler", playerId: 11, innings: 0 }), "Into the attack");
    assert.equal(cardKicker(m, { kind: "bowler", playerId: 10, innings: 0 }), "Opening the bowling");
  });
});
