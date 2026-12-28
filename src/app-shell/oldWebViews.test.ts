import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

// Older Android phones run the app in the WebView they came with (Chrome 90
// on some Android 11 phones). index.html adds the newer methods the app uses
// that such a WebView lacks, before the app's code runs. These tests run that
// script where the methods are missing, as on such a phone, and keep the app
// from using others the phones lack without adding them there too.

const root = new URL("../../", import.meta.url);
const html = readFileSync(new URL("index.html", root), "utf8");
const polyfill = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((match) => match[1])
  .find((code) => code.includes("findLastIndex"));

const ADDED = [
  ["Array", "at"],
  ["String", "at"],
  ["Array", "findLast"],
  ["Array", "findLastIndex"],
] as const;

// A fresh realm without the methods, with the script run in it.
function oldWebView({ withPolyfill = true } = {}) {
  const context = createContext({});
  for (const [type, name] of ADDED) runInContext(`delete ${type}.prototype.${name}`, context);
  if (withPolyfill) runInContext(polyfill!, context);
  return (code: string) => runInContext(code, context) as unknown;
}

describe("the old-WebView script in index.html", () => {
  it("is there", () => assert.ok(polyfill));

  it("is what's missing without it", () => {
    const run = oldWebView({ withPolyfill: false });
    for (const [type, name] of ADDED) assert.equal(run(`typeof ${type}.prototype.${name}`), "undefined");
  });

  it("adds .at, findLast and findLastIndex, answering as the built-in ones do", () => {
    const run = oldWebView();
    // The same code where they're built in.
    const builtIn = (code: string) => runInContext(code, createContext({})) as unknown;
    const lists = ["[]", "[1, 2, 3]", "[10, , 30]", "['a', 'b', 'c', 'b']"];
    const indexes = ["0", "1", "-1", "-3", "-4", "3", "1.7", "-1.2", "NaN", "Infinity", "-Infinity", "undefined", "'1'"];
    for (const list of lists) {
      for (const index of indexes) {
        const code = `${list}.at(${index})`;
        assert.equal(run(code), builtIn(code), code);
      }
      for (const test of ["x => x > 1", "x => x === 'b'", "() => false", "(x, i) => i === 0", "x => x === undefined"]) {
        for (const method of ["findLast", "findLastIndex"]) {
          const code = `${list}.${method}(${test})`;
          assert.equal(run(code), builtIn(code), code);
        }
      }
    }
    for (const index of ["0", "-1", "5", "-6", "2.5"]) {
      const code = `'over'.at(${index})`;
      assert.equal(run(code), builtIn(code), code);
    }
  });

  // Values from the other realm are compared as JSON (their arrays have
  // that realm's prototype).
  it("passes findLast's callback the index, the array and thisArg", () => {
    const run = oldWebView();
    const seen = run(
      "var seen = []; [5, 6].findLast(function (x, i, a) { seen.push([x, i, a.length, this.tag]); }, { tag: 't' }); JSON.stringify(seen)",
    );
    assert.deepEqual(JSON.parse(seen as string), [
      [6, 1, 2, "t"],
      [5, 0, 2, "t"],
    ]);
  });

  it("adds them as the built-ins are: not listed by for...in", () => {
    const run = oldWebView();
    assert.equal(run("var keys = []; for (var k in [1]) keys.push(k); keys.join()"), "0");
  });

  it("leaves a browser's own methods alone", () => {
    const context = createContext({});
    const methods = "[Array.prototype.at, String.prototype.at, Array.prototype.findLast, Array.prototype.findLastIndex]";
    runInContext(`var before = ${methods};`, context);
    runInContext(polyfill!, context);
    const same = runInContext(`var after = ${methods}; before.every(function (f, i) { return f === after[i]; })`, context);
    assert.equal(same, true);
  });
});

// Built-ins newer than those phones' Chrome 90 that the script doesn't add.
// Using one crashes the app there: add it to the script (and its test) first.
const MISSING_ON_OLD_PHONES: [RegExp, string][] = [
  [/\.toSorted\(/, "toSorted (Chrome 110)"],
  [/\.toReversed\(/, "toReversed (Chrome 110)"],
  [/\.toSpliced\(/, "toSpliced (Chrome 110)"],
  [/\bObject\.hasOwn\(/, "Object.hasOwn (Chrome 93)"],
  [/\bstructuredClone\(/, "structuredClone (Chrome 98)"],
  [/\b(?:Object|Map)\.groupBy\(/, "Object/Map.groupBy (Chrome 117)"],
  [/\bPromise\.withResolvers\(/, "Promise.withResolvers (Chrome 119)"],
  [/\bArray\.fromAsync\(/, "Array.fromAsync (Chrome 121)"],
  [/\bAbortSignal\.(?:timeout|any)\(/, "AbortSignal.timeout/any (Chrome 103)"],
  [/\.(?:isWellFormed|toWellFormed)\(/, "String isWellFormed/toWellFormed (Chrome 111)"],
  [/\.(?:isSubsetOf|isSupersetOf|isDisjointFrom|symmetricDifference)\(/, "Set methods (Chrome 122)"],
];

it("the app uses no built-in that older phones lack and index.html doesn't add", () => {
  const src = new URL("src/", root);
  const files = (readdirSync(src, { recursive: true }) as string[]).filter(
    (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
  );
  assert.ok(files.length > 100);
  const found: string[] = [];
  for (const file of files) {
    const code = readFileSync(new URL(file.replaceAll("\\", "/"), src), "utf8");
    for (const [pattern, name] of MISSING_ON_OLD_PHONES) if (pattern.test(code)) found.push(`${file}: ${name}`);
  }
  assert.deepEqual(found, []);
});
