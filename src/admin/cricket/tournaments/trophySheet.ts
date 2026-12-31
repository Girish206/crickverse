import { FONT } from "./shareCard";
import { drawPlateForSheet, type TrophyLabel } from "./trophyLabel";
import { plateSheetPdf } from "./trophyPdf";
import { packPlates, PAGE_MARGIN, pageFor, type Paper, type Plate, type SheetPage } from "./trophyShape";

// A print sheet: trophy plates' labels, each at its own plate's size, as
// many to a page (A4 or A3) as fit (packPlates), the rest on the pages
// after, as one PDF. Shown first as its pages side by side.

export interface SheetItem {
  // The same label at the same size: added again, it's one more copy.
  key: string;
  // With the winner's name, or none.
  label: TrophyLabel;
  plate: Plate;
  // "6–9 × 5 cm", for the list.
  size: string;
  copies: number;
}

export const MAX_COPIES = 99;

export const sheetKey = (label: TrophyLabel, plate: Plate) =>
  JSON.stringify([label, plate.corners.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)])]);

export const labelCount = (items: SheetItem[]) => items.reduce((sum, item) => sum + item.copies, 0);

// Every plate on the sheet, each item's copies one after another, with the
// item it is.
const platesOf = (items: SheetItem[]) =>
  items.flatMap((item, image) => Array.from({ length: item.copies }, () => ({ image, plate: item.plate })));

// The pages, or which labels are too big for the paper.
export function sheetPages(items: SheetItem[], paper: Paper): { pages: SheetPage[] } | { tooBig: SheetItem[] } {
  const tooBig = items.filter((item) => !pageFor(item.plate, paper));
  if (tooBig.length) return { tooBig };
  return {
    pages: packPlates(
      platesOf(items).map(({ plate }) => plate),
      paper,
    ),
  };
}

// The preview: the pages two to a row (one alone), on nothing, with room
// round them for their shadows. In mm.
const PREVIEW_PAD = 6;
const PREVIEW_GAP = 8;
// The labels' small copies, in pixels a millimetre.
const THUMB_PER_MM = 4;

function previewGrid(pages: SheetPage[]) {
  const cols = pages.length > 1 ? 2 : 1;
  const rows = Math.ceil(pages.length / cols);
  const cellW = Math.max(...pages.map((p) => p.width));
  const cellH = Math.max(...pages.map((p) => p.height));
  return {
    cols,
    cellW,
    cellH,
    width: PREVIEW_PAD * 2 + cols * cellW + (cols - 1) * PREVIEW_GAP,
    height: PREVIEW_PAD * 2 + rows * cellH + (rows - 1) * PREVIEW_GAP,
  };
}

// The preview's shape, for its box before it's drawn.
export function previewSize(pages: SheetPage[]) {
  const { width, height } = previewGrid(pages);
  return { width, height };
}

type Drawn = NonNullable<Awaited<ReturnType<typeof drawPlateForSheet>>>;
// Each label drawn once, however often the copies or the other labels change.
export type SheetCache = Map<string, Promise<Drawn | null>>;

function drawPreview(pages: SheetPage[], plates: { image: number; plate: Plate }[], drawn: Drawn[]) {
  const grid = previewGrid(pages);
  // Sharper with one page, smaller with many.
  const s = pages.length === 1 ? 4 : pages.length <= 6 ? 2.5 : 1.5;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(grid.width * s);
  canvas.height = Math.round(grid.height * s);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";

  pages.forEach((page, i) => {
    const x0 = (PREVIEW_PAD + (i % grid.cols) * (grid.cellW + PREVIEW_GAP) + (grid.cellW - page.width) / 2) * s;
    const y0 = (PREVIEW_PAD + Math.floor(i / grid.cols) * (grid.cellH + PREVIEW_GAP) + (grid.cellH - page.height) / 2) * s;
    // The paper.
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.2)";
    ctx.shadowBlur = 3 * s;
    ctx.shadowOffsetY = 0.8 * s;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0, y0, page.width * s, page.height * s);
    ctx.restore();

    for (const { index, left, top } of page.spots) {
      const { image, plate } = plates[index];
      const px = x0 + left * s;
      const py = y0 + top * s;
      ctx.beginPath();
      plate.corners.forEach(([x, y], k) => (k ? ctx.lineTo(px + x * s, py + y * s) : ctx.moveTo(px + x * s, py + y * s)));
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.drawImage(drawn[image].thumb, px, py, plate.width * s, plate.height * s);
      ctx.restore();
      // The cut line (the path outlives the restore).
      ctx.strokeStyle = "#8c8c8c";
      ctx.lineWidth = Math.max(1, 0.25 * s);
      ctx.stroke();
    }

    // Its number, in the footer's place, big enough to read here.
    ctx.fillStyle = "#9aa0a6";
    ctx.font = `700 ${7 * s}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${i + 1} / ${pages.length}`, x0 + (page.width / 2) * s, y0 + (page.height - PAGE_MARGIN) * s);
  });
  return canvas;
}

const pngOf = (canvas: HTMLCanvasElement) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));

// The sheet's preview and its PDF, `pages` being sheetPages(items, paper).
export async function drawSheet(items: SheetItem[], pages: SheetPage[], paper: Paper, cache: SheetCache) {
  const drawn: Drawn[] = [];
  // One at a time, so a phone isn't holding several big canvases at once.
  for (const item of items) {
    let pending = cache.get(item.key);
    if (!pending) {
      pending = drawPlateForSheet(item.label, item.plate, THUMB_PER_MM).catch(() => null);
      cache.set(item.key, pending);
    }
    const one = await pending;
    if (!one) {
      // Tried again next time.
      cache.delete(item.key);
      return null;
    }
    drawn.push(one);
  }
  // Labels taken off the sheet are let go.
  const keys = new Set(items.map((item) => item.key));
  for (const key of [...cache.keys()]) if (!keys.has(key)) cache.delete(key);

  const plates = platesOf(items);
  const preview = await pngOf(drawPreview(pages, plates, drawn));
  if (!preview) return null;
  const pdf = plateSheetPdf(
    drawn.map(({ jpeg, width, height }) => ({ jpeg, width, height })),
    plates,
    pages,
    (page, of) => `Print on ${paper} at 100% (Actual size), then cut along the grey lines.     Page ${page} of ${of}`,
  );
  return { preview, file: new Blob([pdf], { type: "application/pdf" }) };
}
