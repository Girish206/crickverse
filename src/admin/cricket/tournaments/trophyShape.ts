// A trophy plate's own shape, from its four sides as measured. The top and
// bottom run parallel and the left and right may slant, each its own way,
// so the four lengths fix the shape: a rectangle, or a trapezoid wider at
// the bottom (or the top). Or a circle, for a round insert, from its
// diameter or radius. Printed at true size on A4 or A3 (trophyPdf.ts).

export type LengthUnit = "cm" | "in";
export const MM_PER: Record<LengthUnit, number> = { cm: 10, in: 25.4 };

// As typed, in the unit.
export interface PlateSides {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export type Point = [number, number];

// In millimetres: the box round it, and its corners clockwise from the top
// left (x right, y down): top left, top right, bottom right, bottom left. A
// circle's are many, clockwise from its top, close enough together that
// cutting along them is cutting round it.
export interface Plate {
  width: number;
  height: number;
  corners: Point[];
}

// The paper: A4, or A3 for a plate too big for it.
export type Paper = "A4" | "A3";
export const PAPERS: Record<Paper, { short: number; long: number }> = {
  A4: { short: 210, long: 297 },
  A3: { short: 297, long: 420 },
};

// The page: the paper either way up, with a margin all round and room under
// the plate for the two lines saying its sizes and how to print it.
export const PAGE_MARGIN = 10;
export const CAPTION_ROOM = 22;

export function pageFor(plate: Plate, paper: Paper = "A4"): { width: number; height: number } | null {
  const { short, long } = PAPERS[paper];
  const fits = (width: number, height: number) =>
    plate.width <= width - PAGE_MARGIN * 2 + 1e-6 && plate.height <= height - PAGE_MARGIN * 2 - CAPTION_ROOM + 1e-6;
  if (fits(short, long)) return { width: short, height: long };
  if (fits(long, short)) return { width: long, height: short };
  return null;
}

// A print sheet: several plates on as few pages as they fit. They go in
// rows, the tallest first, with a gap round each to cut it out, and a line
// at the foot of the page saying how to print it. Each page is upright or
// sideways, whichever takes more of the plates still to place.
export const SHEET_GAP = 4;
export const SHEET_FOOTER = 8;

// A plate's box on its page, in mm from the page's top left.
export interface SheetSpot {
  // Which of the sizes packed.
  index: number;
  left: number;
  top: number;
}

export interface SheetPage {
  width: number;
  height: number;
  spots: SheetSpot[];
}

type Size = { width: number; height: number };

// As many of `order` as fit on one page of this size, in rows: each in the
// first row with room for it, else a new row under the last.
function fillPage(width: number, height: number, sizes: Size[], order: number[]): SheetPage {
  const roomW = width - PAGE_MARGIN * 2;
  const roomH = height - PAGE_MARGIN * 2 - SHEET_FOOTER;
  const rows: { top: number; height: number; used: number; spots: SheetSpot[] }[] = [];
  for (const index of order) {
    const { width: w, height: h } = sizes[index];
    let row = rows.find((r) => h <= r.height + 1e-6 && r.used + SHEET_GAP + w <= roomW + 1e-6);
    if (!row) {
      const last = rows[rows.length - 1];
      const top = last ? last.top + last.height + SHEET_GAP : 0;
      if (w > roomW + 1e-6 || top + h > roomH + 1e-6) continue;
      row = { top, height: h, used: -SHEET_GAP, spots: [] };
      rows.push(row);
    }
    row.spots.push({ index, left: row.used + SHEET_GAP, top: row.top });
    row.used += SHEET_GAP + w;
  }
  // The rows together centred across the page.
  const across = PAGE_MARGIN + (roomW - Math.max(0, ...rows.map((r) => r.used))) / 2;
  const spots = rows.flatMap((r) => r.spots).map((s) => ({ ...s, left: across + s.left, top: PAGE_MARGIN + s.top }));
  return { width, height, spots };
}

// A plate that fits its own page (pageFor) fits a sheet's, whose footer is
// smaller than the caption.
export function packPlates(sizes: Size[], paper: Paper = "A4"): SheetPage[] {
  const { short, long } = PAPERS[paper];
  // Tallest first (in the order given when the same), so each row's first
  // plate sets its height and the rest fill in after it.
  let left = sizes.map((_, i) => i).sort((a, b) => sizes[b].height - sizes[a].height || a - b);
  const pages: SheetPage[] = [];
  while (left.length) {
    const upright = fillPage(short, long, sizes, left);
    const sideways = fillPage(long, short, sizes, left);
    const page = sideways.spots.length > upright.spots.length ? sideways : upright;
    if (!page.spots.length) throw new Error(`A plate is too big for ${paper}`);
    pages.push(page);
    const placed = new Set(page.spots.map((s) => s.index));
    left = left.filter((i) => !placed.has(i));
  }
  return pages;
}

// "6", "6.5", "2.75": at most two decimals.
export const formatLength = (value: number) => String(Math.round(value * 100) / 100);

const MIN_SIDE_MM = 10;
// Top and bottom closer than this are the same length (and so left and right).
const SAME_MM = 0.5;

// "Too big for an A4 page: up to …", and to pick A3 if it'd fit that.
function tooBig(plate: Plate, paper: Paper, room: (short: number, long: number) => string) {
  const { short, long } = PAPERS[paper];
  const bigger = paper === "A4" && pageFor(plate, "A3") ? " Pick A3 paper to print it." : "";
  return { error: `Too big for an ${paper} page: up to ${room(short, long)}.${bigger}` };
}

export type CircleMeasure = "diameter" | "radius";
const CIRCLE_POINTS = 120;

export function circleOf(
  value: number,
  measure: CircleMeasure,
  unit: LengthUnit,
  paper: Paper = "A4",
): { plate: Plate } | { error: string } {
  if (!Number.isFinite(value) || value <= 0) return { error: `Enter the ${measure}.` };
  const d = value * MM_PER[unit] * (measure === "radius" ? 2 : 1);
  if (d < MIN_SIDE_MM - 1e-6) {
    const least = MIN_SIDE_MM / (measure === "radius" ? 2 : 1);
    return { error: `The ${measure} needs to be at least ${formatLength(least / MM_PER[unit])} ${unit}.` };
  }
  const r = d / 2;
  const corners = Array.from({ length: CIRCLE_POINTS }, (_, i): Point => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / CIRCLE_POINTS;
    return [r + r * Math.cos(a), r + r * Math.sin(a)];
  });
  const plate: Plate = { width: d, height: d, corners };
  if (!pageFor(plate, paper)) {
    const per = measure === "radius" ? 2 : 1;
    return tooBig(plate, paper, (short, long) => {
      const most = Math.min(short - PAGE_MARGIN * 2, long - PAGE_MARGIN * 2 - CAPTION_ROOM);
      return `${formatLength(most / per / MM_PER[unit])} ${unit} ${measure}`;
    });
  }
  return { plate };
}

export function plateOf(sides: PlateSides, unit: LengthUnit, paper: Paper = "A4"): { plate: Plate } | { error: string } {
  const typed = [sides.top, sides.bottom, sides.left, sides.right];
  if (typed.some((value) => !Number.isFinite(value) || value <= 0)) return { error: "Enter all four sides." };
  const [top, bottom, left, right] = typed.map((value) => value * MM_PER[unit]);
  if (Math.min(top, bottom, left, right) < MIN_SIDE_MM - 1e-6) {
    return { error: `Each side needs to be at least ${formatLength(MIN_SIDE_MM / MM_PER[unit])} ${unit}.` };
  }

  // With the bottom from (0, 0) to (bottom, 0) and the top `height` above
  // it, from (x, height) to (x + top, height): the left side's length gives
  // x² + height² = left², the right's (x + top - bottom)² + height² = right².
  const diff = bottom - top;
  let x: number;
  let height: number;
  if (Math.abs(diff) < SAME_MM) {
    if (Math.abs(left - right) >= SAME_MM) {
      return { error: "With the top and bottom the same length, the left and right need to be the same too." };
    }
    x = diff / 2;
    height = Math.sqrt(((left + right) / 2) ** 2 - x * x);
  } else {
    // The two sides and the difference make a triangle, so each is shorter
    // than the other two together.
    if (Math.abs(diff) >= left + right) {
      return { error: "Left and right are too short to join a top and bottom that different." };
    }
    if (Math.abs(diff) <= Math.abs(left - right)) {
      return { error: "These sides can't join up: left and right differ by more than top and bottom do." };
    }
    x = (left * left - right * right + diff * diff) / (2 * diff);
    height = Math.sqrt(left * left - x * x);
  }

  const minX = Math.min(0, x);
  const maxX = Math.max(bottom, x + top);
  const plate: Plate = {
    width: maxX - minX,
    height,
    corners: [
      [x - minX, 0],
      [x + top - minX, 0],
      [bottom - minX, height],
      [-minX, height],
    ],
  };
  if (!pageFor(plate, paper)) {
    const size = (mm: number) => formatLength(mm / MM_PER[unit]);
    return tooBig(plate, paper, (short, long) => {
      const portrait = `${size(short - PAGE_MARGIN * 2)} × ${size(long - PAGE_MARGIN * 2 - CAPTION_ROOM)}`;
      const landscape = `${size(long - PAGE_MARGIN * 2)} × ${size(short - PAGE_MARGIN * 2 - CAPTION_ROOM)}`;
      return `${portrait} ${unit} upright, or ${landscape} ${unit} sideways`;
    });
  }
  return { plate };
}
