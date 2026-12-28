// A trophy plate's own shape, from its four sides as measured. The top and
// bottom run parallel and the left and right may slant, each its own way,
// so the four lengths fix the shape: a rectangle, or a trapezoid wider at
// the bottom (or the top). Printed at true size on A4 (trophyPdf.ts).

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
// left (x right, y down): top left, top right, bottom right, bottom left.
export interface Plate {
  width: number;
  height: number;
  corners: Point[];
}

// The page: A4, either way up, with a margin all round and room under the
// plate for the two lines saying its sizes and how to print it.
export const PAGE_MARGIN = 10;
export const CAPTION_ROOM = 22;
const A4 = { short: 210, long: 297 };

export function pageFor(plate: Plate): { width: number; height: number } | null {
  const fits = (width: number, height: number) =>
    plate.width <= width - PAGE_MARGIN * 2 + 1e-6 && plate.height <= height - PAGE_MARGIN * 2 - CAPTION_ROOM + 1e-6;
  if (fits(A4.short, A4.long)) return { width: A4.short, height: A4.long };
  if (fits(A4.long, A4.short)) return { width: A4.long, height: A4.short };
  return null;
}

// "6", "6.5", "2.75": at most two decimals.
export const formatLength = (value: number) => String(Math.round(value * 100) / 100);

const MIN_SIDE_MM = 10;
// Top and bottom closer than this are the same length (and so left and right).
const SAME_MM = 0.5;

export function plateOf(sides: PlateSides, unit: LengthUnit): { plate: Plate } | { error: string } {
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
  if (!pageFor(plate)) {
    const size = (mm: number) => formatLength(mm / MM_PER[unit]);
    const portrait = `${size(A4.short - PAGE_MARGIN * 2)} × ${size(A4.long - PAGE_MARGIN * 2 - CAPTION_ROOM)}`;
    const landscape = `${size(A4.long - PAGE_MARGIN * 2)} × ${size(A4.short - PAGE_MARGIN * 2 - CAPTION_ROOM)}`;
    return { error: `Too big for an A4 page: up to ${portrait} ${unit} upright, or ${landscape} ${unit} sideways.` };
  }
  return { plate };
}
