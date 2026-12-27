import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CricketMatch } from "../api/types";
import { onAirMatch, RESULT_HOLD_MS } from "./onAir";

// Which of a tournament's matches its stream shows (the same as the API's
// cricket-tournament-stream.test.ts).

const NOW = Date.parse("2026-12-26T12:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
type Candidate = Pick<CricketMatch, "id" | "status" | "scheduledAt" | "createdAt" | "completedAt">;

const match = (id: number, status: CricketMatch["status"], extra: Partial<Candidate> = {}): Candidate => ({
  id,
  status,
  scheduledAt: null,
  createdAt: at(-24 * 60 + id),
  completedAt: null,
  ...extra,
});
const onAir = (matches: Candidate[], pinned: number | null = null) => onAirMatch(matches, pinned, NOW)?.id ?? null;

describe("the match on a tournament's stream", () => {
  it("is the live one, the first in fixture order when two are", () => {
    const matches = [
      match(1, "completed", { completedAt: at(-5) }),
      match(2, "live", { scheduledAt: at(-30) }),
      match(3, "live", { scheduledAt: at(-60) }),
      match(4, "scheduled", { scheduledAt: at(30) }),
    ];
    assert.equal(onAir(matches), 3);
  });

  it("keeps a result up for a while, then moves to the next fixture", () => {
    const done = (minutes: number) => [
      match(1, "completed", { completedAt: at(-minutes), scheduledAt: at(-200) }),
      match(2, "scheduled", { scheduledAt: at(20) }),
      match(3, "scheduled", { scheduledAt: at(140) }),
    ];
    assert.equal(onAir(done(3)), 1);
    assert.equal(onAir(done(RESULT_HOLD_MS / 60_000 + 1)), 2);
  });

  it("skips a fixture long overdue, and takes untimed ones in the order made", () => {
    assert.equal(
      onAir([
        match(1, "scheduled", { scheduledAt: at(-20 * 60) }),
        match(2, "scheduled", { scheduledAt: at(-30) }),
        match(3, "scheduled"),
      ]),
      2,
    );
    assert.equal(onAir([match(5, "scheduled"), match(4, "scheduled")]), 4);
  });

  it("stays on the last result once nothing's left to play", () => {
    assert.equal(
      onAir([match(1, "completed", { completedAt: at(-300) }), match(2, "abandoned", { completedAt: at(-90) })]),
      2,
    );
    assert.equal(onAir([match(1, "scheduled", { scheduledAt: at(-48 * 60) })]), 1);
    assert.equal(onAir([]), null);
  });

  it("is the one an organiser put on, whatever else is live", () => {
    const matches = [match(1, "live"), match(2, "completed", { completedAt: at(-120) })];
    assert.equal(onAir(matches, 2), 2);
    assert.equal(onAir(matches, 9), 1);
  });
});
