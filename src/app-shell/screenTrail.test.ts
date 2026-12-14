import assert from "node:assert/strict";
import { test } from "node:test";
import { stepsBackOutOf } from "./screenTrail";

// Where the header's back button goes from the last screen of a trail.
const back = (own: string, ...trail: (string | null)[]) => {
  const steps = stepsBackOutOf(own, trail, trail.length - 1);
  return steps === null ? null : trail[trail.length - 1 + steps];
};

test("goes to the screen it was opened from", () => {
  assert.equal(back("/performance", "/me", "/performance"), "/me");
  assert.equal(back("/tournaments/5", "/explore", "/tournaments/5"), "/explore");
  assert.equal(back("/tournaments/5/teams/1", "/tournaments/5", "/tournaments/5/teams/1"), "/tournaments/5");
});

test("leaves a screen past its own sub-screens", () => {
  assert.equal(back("/matches/7", "/my-matches", "/matches/7", "/matches/7/setup", "/matches/7"), "/my-matches");
  assert.equal(back("/tournaments/5", "/", "/tournaments/5/format", "/tournaments/5"), "/");
});

test("doesn't take a similar address for its own", () => {
  assert.equal(back("/matches/7", "/matches/70", "/matches/7"), "/matches/70");
});

test("has nowhere to go on a page opened from a link", () => {
  assert.equal(back("/matches/7", "/matches/7"), null);
  assert.equal(back("/matches/7", null, "/matches/7"), null);
});
