import assert from "node:assert/strict";
import { mock, test } from "node:test";

// Just enough of a page for updateTiming: where it is, nothing focused, no
// sheet open, and somewhere for sonner (the toasts) to put its styles. Its
// timers are node's, which the tests move on by hand.
const page = { pathname: "/login" };
const element = () => ({ appendChild: () => {} });
Object.assign(globalThis, {
  window: { location: page, setTimeout: (run: () => void, ms: number) => setTimeout(run, ms) },
  document: {
    activeElement: null,
    querySelector: () => null,
    head: element(),
    createElement: element,
    createTextNode: () => ({}),
  },
});
mock.timers.enable({ apis: ["setTimeout"] });

// A fresh copy of the module each time: what a reload into a new build does.
let copies = 0;
const freshTiming = (): Promise<typeof import("./updateTiming")> =>
  import(new URL(`./updateTiming.ts?copy=${++copies}`, import.meta.url).href);

test("on the sign-in page before anything's typed, a new build is switched to at once", async () => {
  const { offerUpdate, trackSignIn } = await freshTiming();
  page.pathname = "/login";
  trackSignIn(false);
  let switched = 0;
  offerUpdate(() => void switched++);
  assert.equal(switched, 1);
});

test("once they've started signing in, it waits, then switches as soon as they're in the app", async () => {
  const { offerUpdate, trackSignIn } = await freshTiming();
  page.pathname = "/login";
  trackSignIn(true);
  let switched = 0;
  offerUpdate(() => void switched++);
  mock.timers.tick(5_000);
  assert.equal(switched, 0, "their steps aren't started over");

  // Signed in: the app's home, nothing mid-way.
  page.pathname = "/";
  mock.timers.tick(1_000);
  assert.equal(switched, 1);
});

test("back at an empty first step, it switches then", async () => {
  const { offerUpdate, trackSignIn } = await freshTiming();
  page.pathname = "/login";
  trackSignIn(true);
  let switched = 0;
  offerUpdate(() => void switched++);
  mock.timers.tick(2_000);
  assert.equal(switched, 0);
  trackSignIn(false);
  mock.timers.tick(1_000);
  assert.equal(switched, 1);
});

test("anywhere else in the app, a new build waits for them to tap Update", async () => {
  const { offerUpdate } = await freshTiming();
  page.pathname = "/";
  let switched = 0;
  offerUpdate(() => void switched++);
  mock.timers.tick(60_000);
  assert.equal(switched, 0);
});
