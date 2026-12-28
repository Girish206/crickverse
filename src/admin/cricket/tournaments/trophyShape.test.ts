import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pageFor, plateOf, type Plate, type PlateSides } from "./trophyShape";
import { trophyPdf } from "./trophyPdf";

const plate = (sides: PlateSides, unit: "cm" | "in" = "cm") => {
  const out = plateOf(sides, unit);
  assert.ok("plate" in out, "error" in out ? out.error : "");
  return out.plate;
};
const errorOf = (sides: PlateSides, unit: "cm" | "in" = "cm") => {
  const out = plateOf(sides, unit);
  assert.ok("error" in out, "expected an error");
  return out.error;
};
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual} ≈ ${expected}`);
const distance = ([x0, y0]: number[], [x1, y1]: number[]) => Math.hypot(x1 - x0, y1 - y0);

// Each side measured back off the corners: top, right, bottom, left.
function measured(p: Plate) {
  const [tl, tr, br, bl] = p.corners;
  return { top: distance(tl, tr), right: distance(tr, br), bottom: distance(br, bl), left: distance(bl, tl) };
}

describe("trophy plate shape", () => {
  it("makes a trapezoid wider at the bottom with its four sides as typed", () => {
    const p = plate({ top: 6, bottom: 9, left: 5, right: 5 });
    const sides = measured(p);
    near(sides.top, 60);
    near(sides.bottom, 90);
    near(sides.left, 50);
    near(sides.right, 50);
    near(p.width, 90);
    near(p.height, Math.sqrt(50 ** 2 - 15 ** 2));
    // Top and bottom run parallel, the top centred over the bottom.
    assert.equal(p.corners[0][1], p.corners[1][1]);
    assert.equal(p.corners[2][1], p.corners[3][1]);
    near(p.corners[0][0], 15);
  });

  it("slants each side its own way when left and right differ", () => {
    const p = plate({ top: 5, bottom: 10, left: 4, right: 5 });
    const sides = measured(p);
    near(sides.top, 50);
    near(sides.bottom, 100);
    near(sides.left, 40);
    near(sides.right, 50);
    assert.ok(p.corners.every(([x, y]) => x >= -1e-9 && y >= -1e-9 && x <= p.width + 1e-9 && y <= p.height + 1e-9));
  });

  it("turns over when the top is the wider", () => {
    const p = plate({ top: 9, bottom: 6, left: 5, right: 5 });
    near(measured(p).top, 90);
    near(p.corners[3][0], 15);
    near(p.width, 90);
  });

  it("makes a rectangle from equal top and bottom, and equal sides", () => {
    const p = plate({ top: 8, bottom: 8, left: 5, right: 5 });
    near(p.width, 80);
    near(p.height, 50);
  });

  it("takes inches", () => {
    const p = plate({ top: 3, bottom: 3, left: 2, right: 2 }, "in");
    near(p.width, 76.2);
    near(p.height, 50.8);
  });

  it("says why sides can't make a plate", () => {
    assert.match(errorOf({ top: 6, bottom: Number.NaN, left: 5, right: 5 }), /all four/);
    assert.match(errorOf({ top: 0.5, bottom: 6, left: 5, right: 5 }), /at least 1 cm/);
    assert.match(errorOf({ top: 8, bottom: 8, left: 5, right: 6 }), /same too/);
    assert.match(errorOf({ top: 2, bottom: 20, left: 4, right: 4 }), /too short/);
    assert.match(errorOf({ top: 6, bottom: 9, left: 5, right: 9 }), /can't join up/);
    assert.match(errorOf({ top: 30, bottom: 30, left: 10, right: 10 }), /Too big for an A4 page/);
  });

  it("goes on A4 upright, or sideways when it's wide", () => {
    assert.deepEqual(pageFor(plate({ top: 6, bottom: 9, left: 5, right: 5 })), { width: 210, height: 297 });
    assert.deepEqual(pageFor(plate({ top: 24, bottom: 24, left: 10, right: 10 })), { width: 297, height: 210 });
  });
});

describe("trophy plate PDF", () => {
  const text = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

  it("is one A4 page with each object where its table says", () => {
    const p = plate({ top: 6, bottom: 9, left: 5, right: 5 });
    const pdf = trophyPdf(jpeg, { width: 1063, height: 563 }, p, ["Top 6 cm", "Print at 100% (Actual size)"]);
    const body = text(pdf);
    assert.ok(body.startsWith("%PDF-1.4\n"));
    assert.ok(body.endsWith("%%EOF\n"));
    assert.match(body, /\/MediaBox \[0 0 595\.28 841\.89\]/);
    assert.match(body, /\/PrintScaling \/None/);
    assert.match(body, /\/Width 1063 \/Height 563/);
    // Brackets in the caption are escaped.
    assert.match(body, /\(Print at 100% \\\(Actual size\\\)\) Tj/);

    const startxref = Number(/startxref\n(\d+)\n/.exec(body)![1]);
    assert.ok(body.startsWith("xref\n", startxref));
    const offsets = [...body.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    assert.equal(offsets.length, 6);
    offsets.forEach((offset, i) => assert.ok(body.startsWith(`${i + 1} 0 obj\n`, offset), `object ${i + 1}`));
  });

  it("puts the plate at its true size", () => {
    const p = plate({ top: 8, bottom: 8, left: 5, right: 5 });
    const body = text(trophyPdf(jpeg, { width: 945, height: 591 }, p, []));
    // 80 × 50 mm in points, scaling the picture.
    assert.match(body, /226\.77 0 0 141\.73 [\d.]+ [\d.]+ cm/);
  });
});
