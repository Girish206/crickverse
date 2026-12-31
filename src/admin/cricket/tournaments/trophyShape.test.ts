import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { circleOf, packPlates, PAGE_MARGIN, pageFor, plateOf, SHEET_FOOTER, SHEET_GAP, type Plate, type PlateSides } from "./trophyShape";
import { artOf, badgeUrlOf, trophyUrlOf } from "./awardBadges";
import { distinctLabels, isBlank, MESSAGE_MAX, messageLines, newCustomAward } from "./customAwards";
import { plateSheetPdf, trophyPdf } from "./trophyPdf";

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

  it("takes a plate too big for A4 on A3, and says so on A4", () => {
    const sides = { top: 10, bottom: 10, left: 8, right: 8 };
    assert.match(errorOf(sides, "in"), /Too big for an A4 page.*Pick A3 paper/);
    const out = plateOf(sides, "in", "A3");
    assert.ok("plate" in out);
    assert.deepEqual(pageFor(out.plate, "A3"), { width: 297, height: 420 });
    assert.doesNotMatch(errorOf({ top: 50, bottom: 50, left: 30, right: 30 }), /Pick A3/);
  });
});

describe("round insert", () => {
  it("is a circle of the diameter, or twice the radius, its edge all the same distance from its centre", () => {
    for (const out of [circleOf(5, "diameter", "cm"), circleOf(2.5, "radius", "cm")]) {
      assert.ok("plate" in out);
      const p = out.plate;
      near(p.width, 50);
      near(p.height, 50);
      for (const [x, y] of p.corners) near(Math.hypot(x - 25, y - 25), 25);
      // From the top, clockwise.
      near(p.corners[0][0], 25);
      near(p.corners[0][1], 0);
    }
    const inches = circleOf(2, "diameter", "in");
    assert.ok("plate" in inches);
    near(inches.plate.width, 50.8);
  });

  it("says why a circle can't be printed", () => {
    const error = (out: ReturnType<typeof circleOf>) => ("error" in out ? out.error : "");
    assert.match(error(circleOf(Number.NaN, "radius", "cm")), /Enter the radius/);
    assert.match(error(circleOf(0.4, "radius", "cm")), /at least 0\.5 cm/);
    assert.match(error(circleOf(25, "diameter", "cm")), /up to 19 cm diameter\. Pick A3/);
    assert.ok("plate" in circleOf(25, "diameter", "cm", "A3"));
    assert.match(error(circleOf(30, "diameter", "cm", "A3")), /up to 27\.7 cm diameter\.$/);
  });
});

describe("award pictures", () => {
  it("knows the built-in awards by name, and anything else goes with a photo", () => {
    assert.equal(artOf("Best Batter"), "batter");
    assert.equal(artOf(" runners-up "), "silver");
    assert.equal(artOf("Exceptional Performer"), "photo");
    assert.equal(badgeUrlOf("fielder"), "/assets/awards/fielder.webp");
    assert.equal(badgeUrlOf("bronze"), null);
    // Bronze is the gold trophy, recoloured.
    assert.equal(trophyUrlOf("bronze"), trophyUrlOf("gold"));
    assert.equal(trophyUrlOf("memento"), null);
  });
});

describe("print sheet", () => {
  const box = (width: number, height: number) => ({ width, height });
  const within = (page: { width: number; height: number }, sizes: { width: number; height: number }[]) => {
    const spots = packPlates(sizes)[0].spots;
    for (const { index, left, top } of spots) {
      assert.ok(left >= PAGE_MARGIN - 1e-6 && top >= PAGE_MARGIN - 1e-6);
      assert.ok(left + sizes[index].width <= page.width - PAGE_MARGIN + 1e-6);
      assert.ok(top + sizes[index].height <= page.height - PAGE_MARGIN - SHEET_FOOTER + 1e-6);
    }
    return spots;
  };
  const overlaps = (a: { left: number; top: number }, aw: number, ah: number, b: { left: number; top: number }, bw: number, bh: number) =>
    a.left < b.left + bw + SHEET_GAP - 1e-6 &&
    b.left < a.left + aw + SHEET_GAP - 1e-6 &&
    a.top < b.top + bh + SHEET_GAP - 1e-6 &&
    b.top < a.top + ah + SHEET_GAP - 1e-6;

  it("fits as many as there's room for on a page, the rest on the next", () => {
    // 90 × 50 mm: two across an upright A4 page, five down: ten.
    const sizes = Array.from({ length: 13 }, () => box(90, 50));
    const pages = packPlates(sizes);
    assert.equal(pages.length, 2);
    assert.equal(pages[0].spots.length, 10);
    assert.equal(pages[1].spots.length, 3);
    assert.deepEqual(new Set(pages.flatMap((p) => p.spots.map((s) => s.index))), new Set(sizes.keys()));
    const spots = within(pages[0], sizes);
    spots.forEach((a, i) =>
      spots.slice(i + 1).forEach((b) => assert.ok(!overlaps(a, 90, 50, b, 90, 50), `${a.index} and ${b.index} apart`)),
    );
  });

  it("turns the page sideways when more fit that way", () => {
    // 130 wide: one across upright, two sideways.
    const pages = packPlates(Array.from({ length: 4 }, () => box(130, 80)));
    assert.equal(pages.length, 1);
    assert.deepEqual([pages[0].width, pages[0].height], [297, 210]);
  });

  it("mixes sizes, the small ones filling in beside the big", () => {
    const sizes = [box(120, 120), box(60, 40), box(60, 40), box(60, 40)];
    const pages = packPlates(sizes);
    assert.equal(pages.length, 1);
    const spots = within(pages[0], sizes);
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const [a, b] = [spots[i], spots[j]];
        assert.ok(!overlaps(a, sizes[a.index].width, sizes[a.index].height, b, sizes[b.index].width, sizes[b.index].height));
      }
    }
  });

  it("packs onto A3", () => {
    const pages = packPlates(
      Array.from({ length: 13 }, () => box(90, 50)),
      "A3",
    );
    assert.equal(pages.length, 1);
    assert.equal(Math.max(pages[0].width, pages[0].height), 420);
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

  it("puts a sheet's pages and pictures each where its table says, one picture for every copy", () => {
    const p = plate({ top: 8, bottom: 8, left: 5, right: 5 });
    const plates = Array.from({ length: 12 }, (_, i) => ({ image: i % 2, plate: p }));
    const pages = packPlates(plates.map(() => p));
    assert.equal(pages.length, 2);
    const body = text(
      plateSheetPdf(
        [
          { jpeg, width: 945, height: 591 },
          { jpeg, width: 945, height: 591 },
        ],
        plates,
        pages,
        (n, of) => `Page ${n} of ${of}`,
      ),
    );
    assert.match(body, /\/Count 2 >>/);
    assert.equal(body.match(/\/Subtype \/Image/g)?.length, 2);
    assert.equal(body.match(/\/Im[12] Do/g)?.length, 12);
    assert.match(body, /\(Page 2 of 2\) Tj/);
    const startxref = Number(/startxref\n(\d+)\n/.exec(body)![1]);
    const offsets = [...body.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    // Catalog, page list, font, two pictures, and a page and its content each.
    assert.equal(offsets.length, 9);
    offsets.forEach((offset, i) => assert.ok(body.startsWith(`${i + 1} 0 obj\n`, offset), `object ${i + 1}`));
  });

  it("puts the plate at its true size", () => {
    const p = plate({ top: 8, bottom: 8, left: 5, right: 5 });
    const body = text(trophyPdf(jpeg, { width: 945, height: 591 }, p, []));
    // 80 × 50 mm in points, scaling the picture.
    assert.match(body, /226\.77 0 0 141\.73 [\d.]+ [\d.]+ cm/);
  });
});

describe("a message's lines", () => {
  it("keeps a short one on one line", () => {
    assert.deepEqual(messageLines("With best compliments", 30), ["With best compliments"]);
  });

  it("evens out two lines rather than filling the first", () => {
    assert.deepEqual(messageLines("In appreciation of your participation", 30), ["In appreciation of", "your participation"]);
  });

  it("wraps a long one into as few lines as fit, each within the length", () => {
    const long =
      "In appreciation of your valuable support and contribution towards the grand success of the Sunday Premier League, Season 3, held in Bengaluru";
    assert.ok(long.length <= MESSAGE_MAX);
    const lines = messageLines(long, 38);
    assert.equal(lines.length, 4);
    lines.forEach((line) => assert.ok(line.length <= 38, line));
    assert.equal(lines.join(" "), long);
    // Evened out: no line much shorter than the longest.
    const lengths = lines.map((line) => line.length);
    assert.ok(Math.max(...lengths) - Math.min(...lengths) <= 12, lengths.join(", "));
  });

  it("starts a new line wherever one was typed, and skips blank ones", () => {
    assert.deepEqual(messageLines("Thank you\n\n  for everything  ", 30), ["Thank you", "for everything"]);
    assert.deepEqual(messageLines("Thank you\r\nfor everything", 30), ["Thank you", "for everything"]);
  });

  it("gives a word too long for a line a line of its own", () => {
    assert.deepEqual(messageLines("Congratulations, supercalifragilisticexpialidocious team", 12), [
      "Congratulations,",
      "supercalifragilisticexpialidocious",
      "team",
    ]);
  });

  it("has no lines for nothing", () => {
    assert.deepEqual(messageLines("   ", 30), []);
  });
});

describe("the award dropdown's entries", () => {
  it("leaves labels that are already different alone", () => {
    assert.deepEqual(distinctLabels([{ label: "MVP" }, { label: "3rd Place", detail: "Thunder XI" }]), ["MVP", "3rd Place"]);
  });

  it("tells apart a repeated name by its winner", () => {
    assert.deepEqual(
      distinctLabels([
        { label: "3rd Place", detail: "Thunder XI" },
        { label: "3rd place", detail: "Royal Strikers" },
      ]),
      ["3rd Place · Thunder XI", "3rd place · Royal Strikers"],
    );
  });

  it("keeps a built-in award's name and moves a custom one with it aside", () => {
    assert.deepEqual(distinctLabels([{ label: "Memento" }, { label: "Memento", detail: "Dr. Suresh Patil" }]), [
      "Memento",
      "Memento · Dr. Suresh Patil",
    ]);
    assert.deepEqual(distinctLabels([{ label: "Memento" }, { label: "Memento" }]), ["Memento", "Memento (2)"]);
  });

  it("numbers repeats with nothing else to tell them apart", () => {
    assert.deepEqual(distinctLabels([{ label: "Custom award" }, { label: "Custom award" }, { label: "Custom award" }]), [
      "Custom award",
      "Custom award (2)",
      "Custom award (3)",
    ]);
    assert.deepEqual(
      distinctLabels([
        { label: "A vs B", detail: "12 Dec" },
        { label: "A vs B", detail: "12 Dec" },
      ]),
      ["A vs B · 12 Dec", "A vs B · 12 Dec (2)"],
    );
  });

  it("knows a new custom award left blank", () => {
    const blank = newCustomAward();
    assert.ok(isBlank(blank));
    assert.ok(isBlank({ ...blank, name: "  " }));
    assert.ok(!isBlank({ ...blank, name: "3rd Place" }));
    assert.ok(!isBlank({ ...blank, winner: "Thunder XI" }));
    assert.ok(!isBlank({ ...blank, message: "With best compliments" }));
    assert.ok(!isBlank({ ...blank, art: "bronze" }));
  });
});
