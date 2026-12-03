import assert from "node:assert/strict";
import { test } from "node:test";
import type { CricketMatch } from "../../types";
import { createMatchStore, type MatchBatch } from "./matchStore";

const at = (v: number) => (v ? new Date(v).toISOString() : null);
const matchOf = (id: number, v: number) =>
  ({ id, updatedAt: at(v), teams: [], innings: [{ balls: [{ runs: 1, boundary: false }] }] }) as unknown as CricketMatch;

// A server holding these matches (id to version), noting what's asked for.
function server(versions: Record<number, number>, perReply = 100) {
  const asked: number[][] = [];
  const ask = async (ids: number[]): Promise<MatchBatch> => {
    asked.push(ids);
    const now = ids.slice(0, perReply);
    return { matches: now.filter((id) => id in versions).map((id) => matchOf(id, versions[id])), rest: ids.slice(perReply) };
  };
  return { asked, ask, refs: (...ids: number[]) => ids.map((id) => ({ id, v: versions[id] ?? 5 })) };
}

const idsOf = (lists: CricketMatch[][]) => lists.map((list) => list.map((match) => match.id));

test("fetches only new and changed matches", async () => {
  const versions: Record<number, number> = { 1: 1000, 2: 0 };
  const { asked, ask, refs } = server(versions);
  const store = createMatchStore();
  const [first] = await store.load([refs(2, 1)], ask);
  const [again] = await store.load([refs(2, 1)], ask);
  assert.deepEqual(asked, [[2, 1]]);
  assert.equal(first[0], again[0]);
  versions[1] = 2000;
  const [changed] = await store.load([refs(2, 1)], ask);
  assert.deepEqual(asked, [[2, 1], [1]]);
  assert.equal(changed[1].updatedAt, at(2000));
});

test("puts back a ball's empty fields", async () => {
  const { ask, refs } = server({ 1: 1 });
  const [[match]] = await createMatchStore().load([refs(1)], ask);
  const [ball] = match.innings[0].balls;
  assert.equal(ball.wicketType, null);
  assert.equal(ball.boundary, false);
  assert.equal(ball.runs, 1);
});

test("keeps asking for what didn't fit, and leaves out missing ones", async () => {
  const { asked, ask, refs } = server({ 1: 1, 2: 1, 4: 1 }, 2);
  const lists = await createMatchStore().load([refs(4, 3), refs(1, 2, 4)], ask);
  assert.deepEqual(idsOf(lists), [[4], [1, 2, 4]]);
  assert.equal(asked.length, 2);
});

test("lists loading together share their matches, and one failing doesn't stop the next", async () => {
  const { asked, ask, refs } = server({ 1: 1, 2: 1 });
  const store = createMatchStore();
  const failed = store.load([refs(1)], async () => Promise.reject(new Error("offline")));
  const both = [store.load([refs(1, 2)], ask), store.load([refs(2, 1)], ask)];
  await assert.rejects(failed, /offline/);
  assert.deepEqual((await Promise.all(both)).map(idsOf), [[[1, 2]], [[2, 1]]]);
  assert.deepEqual(asked, [[1, 2]]);
});

test("holds a saved match, and forgets everything when cleared", async () => {
  const { asked, ask, refs } = server({ 1: 7 });
  const store = createMatchStore();
  store.put(matchOf(1, 7));
  await store.load([refs(1)], ask);
  assert.equal(asked.length, 0);
  const loading = store.load([refs(1)], ask);
  store.clear();
  assert.deepEqual(idsOf(await loading), [[1]]);
  await store.load([refs(1)], ask);
  assert.equal(asked.length, 1);
});

test("takes whole matches from an API without refs", async () => {
  const { asked, ask } = server({});
  assert.deepEqual(idsOf(await createMatchStore().load([[matchOf(9, 1)]], ask)), [[9]]);
  assert.equal(asked.length, 0);
});
