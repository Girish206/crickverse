import type { CricketBall, CricketMatch } from "../../types";

// Lists of matches, without downloading every ball of every match each time.
// The API sends a list as refs: each match's id, and `v`, when it last
// changed. The matches already here are used as they are, and only the new or
// changed ones are asked for (the API's cricket-match-sync.ts).

export interface MatchRef {
  id: number;
  v: number;
}

// An API from before refs sends whole matches instead.
export type ListedMatch = MatchRef | CricketMatch;

export interface MatchBatch {
  matches: CricketMatch[];
  // Didn't fit in this reply: ask for these again.
  rest: number[];
}

const BATCH = 1000;

// A ball's empty fields aren't sent.
const EMPTY_BALL: Partial<CricketBall> = {
  extraType: null,
  wicketType: null,
  dismissedId: null,
  fielderId: null,
  secondFielderId: null,
  noDelivery: null,
  shotX: null,
  shotY: null,
  shotZone: null,
  shotType: null,
  pitchLine: null,
  pitchLength: null,
  at: null,
  byeType: null,
  outEnd: null,
  boundary: null,
  shortRuns: null,
  excellentCatch: null,
  lapseType: null,
  lapseFielderId: null,
};

const withEmptyFields = (match: CricketMatch): CricketMatch => ({
  ...match,
  innings: match.innings.map((innings) => ({
    ...innings,
    balls: innings.balls.map((ball) => ({ ...EMPTY_BALL, ...ball })),
  })),
});

const isWhole = (item: ListedMatch): item is CricketMatch => "teams" in item;

const versionOf = (match: CricketMatch) => (match.updatedAt ? Date.parse(match.updatedAt) : 0);

export function createMatchStore() {
  let held = new Map<number, CricketMatch>();
  // One load at a time, so lists asked for together (Home's) don't each
  // fetch the matches they share.
  let last: Promise<unknown> = Promise.resolve();

  async function fetchMissing(refs: MatchRef[], into: typeof held, ask: (ids: number[]) => Promise<MatchBatch>) {
    const missing = new Set<number>();
    for (const { id, v } of refs) {
      const match = into.get(id);
      if (!match || versionOf(match) !== v) missing.add(id);
    }
    let ids = [...missing];
    while (ids.length) {
      const asked = ids.slice(0, BATCH);
      const { matches, rest } = await ask(asked);
      // Gone, or no longer theirs to see: not left showing an old copy.
      const left = new Set(rest);
      for (const id of asked) if (!left.has(id)) into.delete(id);
      for (const match of matches) into.set(match.id, withEmptyFields(match));
      if (rest.length >= asked.length) throw new Error("The matches didn't load");
      ids = [...rest, ...ids.slice(BATCH)];
    }
  }

  return {
    // The whole matches behind each list, in the list's order.
    async load(lists: ListedMatch[][], ask: (ids: number[]) => Promise<MatchBatch>): Promise<CricketMatch[][]> {
      // Signing out meanwhile leaves this load its own copy to finish with.
      const into = held;
      const refs = lists.flat().filter((item): item is MatchRef => !isWhole(item));
      if (refs.length) {
        const turn = last.then(() => fetchMissing(refs, into, ask));
        last = turn.catch(() => undefined);
        await turn;
      }
      return lists.map((list) =>
        list.flatMap((item) => (isWhole(item) ? [item] : (into.get(item.id) ?? []))),
      );
    },
    // A match that came some other way (a ball just saved), so the next list
    // needn't fetch it again.
    put(match: CricketMatch) {
      held.set(match.id, match);
    },
    clear() {
      held = new Map();
    },
  };
}
