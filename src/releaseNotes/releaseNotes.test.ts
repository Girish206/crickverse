import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { ReleaseNote } from "../api/types";
import { parsePastedList } from "./pasteList";
import { initReleaseNotes, markReleaseNotesSeen, unseenReleaseNotes } from "./releaseNotes";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  },
});

const note = (id: number): ReleaseNote => ({
  id,
  date: "2026-12-02",
  version: null,
  items: [],
  isPublished: true,
  createdAt: "",
  updatedAt: "",
});
const ids = (notes: ReleaseNote[]) => notes.map((n) => n.id);

describe("which release notes are new to this device", () => {
  beforeEach(() => store.clear());

  it("skips what already exists on a fresh install, then shows the next one", () => {
    initReleaseNotes(false);
    assert.deepEqual(ids(unseenReleaseNotes([note(2), note(1)])), []);
    assert.deepEqual(ids(unseenReleaseNotes([note(3), note(2), note(1)])), [3]);
  });

  it("shows the first note ever to a fresh install that found none", () => {
    initReleaseNotes(false);
    assert.deepEqual(ids(unseenReleaseNotes([])), []);
    assert.deepEqual(ids(unseenReleaseNotes([note(1)])), [1]);
  });

  it("shows only the latest to someone already signed in", () => {
    initReleaseNotes(true);
    assert.deepEqual(ids(unseenReleaseNotes([note(2), note(1)])), [2]);
  });

  it("shows a draft published after a newer note", () => {
    markReleaseNotesSeen([note(3), note(1)]);
    assert.deepEqual(ids(unseenReleaseNotes([note(3), note(2), note(1)])), [2]);
  });
});

describe("pasting a list of changes", () => {
  it("reads headings, bullets, tags and descriptions", () => {
    assert.deepEqual(parsePastedList("New\n- Pinned score: On every screen\n## Bug fixes\n1. No flicker\n[improved] Faster scoring - Saves offline"), [
      { kind: "new", title: "Pinned score", text: "On every screen" },
      { kind: "fixed", title: "No flicker", text: "" },
      { kind: "improved", title: "Faster scoring", text: "Saves offline" },
    ]);
  });
});
