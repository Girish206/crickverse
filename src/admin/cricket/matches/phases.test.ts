import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { phaseWinner, phasesOf } from "./phases";

const span = (overs: number) => phasesOf(overs).map((p) => `${p.from}-${p.to}`);

describe("phasesOf", () => {
  it("cuts longer matches into four", () => {
    assert.deepEqual(span(18), ["1-5", "6-9", "10-14", "15-18"]);
    assert.deepEqual(span(20), ["1-5", "6-10", "11-15", "16-20"]);
    assert.deepEqual(span(12), ["1-3", "4-6", "7-9", "10-12"]);
  });
  it("cuts shorter matches into three or two", () => {
    assert.deepEqual(span(7), ["1-2", "3-5", "6-7"]);
    assert.deepEqual(span(10), ["1-3", "4-7", "8-10"]);
    assert.deepEqual(span(5), ["1-3", "4-5"]);
    assert.deepEqual(span(2), ["1-1", "2-2"]);
  });
  it("has none for a one-over match", () => {
    assert.deepEqual(phasesOf(1), []);
    assert.deepEqual(phasesOf(0), []);
  });
});

describe("phaseWinner", () => {
  const side = (runs: number, wickets: number, more: Partial<{ batted: boolean; done: boolean }> = {}) => ({
    runs,
    wickets,
    batted: true,
    done: true,
    ...more,
  });
  it("goes to more runs, then fewer wickets", () => {
    assert.equal(phaseWinner(side(51, 0), side(20, 1)), 0);
    assert.equal(phaseWinner(side(20, 1), side(51, 0)), 1);
    assert.equal(phaseWinner(side(30, 2), side(30, 1)), 1);
  });
  it("is shared on the same runs and wickets", () => {
    assert.equal(phaseWinner(side(30, 1), side(30, 1)), "shared");
  });
  it("is undecided until both sides are done, or when one didn't bat", () => {
    assert.equal(phaseWinner(side(40, 0), side(10, 0, { done: false })), null);
    assert.equal(phaseWinner(side(40, 0), side(0, 0, { batted: false })), null);
  });
});
