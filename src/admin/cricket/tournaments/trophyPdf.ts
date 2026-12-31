import {
  CAPTION_ROOM,
  PAGE_MARGIN,
  pageFor,
  SHEET_FOOTER,
  type Paper,
  type Plate,
  type Point,
  type SheetPage,
} from "./trophyShape";

// PDFs of trophy plates' labels at their true size on A4 or A3: each picture (a
// JPEG) cut to its plate's shape, a thin grey line round it to cut along,
// and a line or two of text. One plate on its page with its sizes under it
// (trophyPdf), or a print sheet of several to a page (plateSheetPdf). They
// ask to be printed at actual size (PrintScaling /None). Written by hand:
// pictures and a few lines of text need no PDF library.

const PT_PER_MM = 72 / 25.4;
const CAPTION_PT = 9;

// Helvetica's widths (thousandths of the size), to centre the caption.
const WIDTHS: Record<string, number> = {
  " ": 278, ".": 278, ",": 278, ":": 278, "(": 333, ")": 333, "-": 333, "%": 889, "/": 278,
  i: 222, j: 222, l: 222, f: 278, t: 278, r: 333, c: 500, k: 500, s: 500, v: 500, x: 500, y: 500, z: 500, m: 833, w: 722,
  I: 278, J: 500, F: 611, T: 611, Z: 611, L: 556, C: 722, D: 722, H: 722, N: 722, R: 722, U: 722, G: 778, O: 778, Q: 778, M: 833, W: 944,
};
const widthOf = (text: string, size: number) =>
  ([...text].reduce((sum, ch) => sum + (WIDTHS[ch] ?? (/[A-Z]/.test(ch) ? 667 : 556)), 0) * size) / 1000;

// A PDF number: at most two decimals, never in exponent form.
const num = (value: number) => (Math.round(value * 100) / 100).toFixed(2).replace(/\.?0+$/, "") || "0";

// A PDF string: ASCII only, with its brackets and backslashes escaped.
const pdfString = (text: string) => `(${text.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, (ch) => `\\${ch}`)})`;

export interface PdfImage {
  jpeg: Uint8Array;
  // In pixels.
  width: number;
  height: number;
}

interface PdfPage {
  // In mm.
  width: number;
  height: number;
  // Each picture (by its place in the images) cut to its plate, the plate's
  // box with its top left at left, top (mm from the page's top left).
  plates: { image: number; plate: Plate; left: number; top: number }[];
  // Centred across, `y` mm down to the baseline.
  lines: { text: string; y: number }[];
}

function contentOf(page: PdfPage) {
  const pageH = page.height * PT_PER_MM;
  const out: string[] = [];
  for (const { image, plate, left, top } of page.plates) {
    const at = ([x, y]: Point) => `${num((left + x) * PT_PER_MM)} ${num(pageH - (top + y) * PT_PER_MM)}`;
    const outline = [...plate.corners.map((corner, i) => `${at(corner)} ${i === 0 ? "m" : "l"}`), "h"].join("\n");
    out.push(
      // The picture, cut to the plate's shape.
      "q",
      outline,
      "W n",
      `${num(plate.width * PT_PER_MM)} 0 0 ${num(plate.height * PT_PER_MM)} ${at([0, plate.height])} cm`,
      `/Im${image + 1} Do`,
      "Q",
      // The line to cut along.
      "q",
      "0.55 0.55 0.55 RG",
      "0.5 w",
      outline,
      "S",
      "Q",
    );
  }
  for (const { text, y } of page.lines) {
    const x = (page.width * PT_PER_MM - widthOf(text, CAPTION_PT)) / 2;
    out.push(`BT /F1 ${CAPTION_PT} Tf 0.3 0.3 0.3 rg ${num(x)} ${num(pageH - y * PT_PER_MM)} Td ${pdfString(text)} Tj ET`);
  }
  return out.join("\n");
}

function writePdf(images: PdfImage[], pages: PdfPage[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  // 1 the catalog, 2 the page list, 3 the font, then the pictures, then each
  // page and its content.
  const firstImage = 4;
  const firstPage = firstImage + images.length;
  const pageRef = (i: number) => `${firstPage + i * 2} 0 R`;
  const xObjects = images.map((_, i) => `/Im${i + 1} ${firstImage + i} 0 R`).join(" ");
  const objects: (string | Uint8Array)[][] = [
    ["<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>"],
    [`<< /Type /Pages /Kids [${pages.map((_, i) => pageRef(i)).join(" ")}] /Count ${pages.length} >>`],
    ["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"],
    ...images.map(({ jpeg, width, height }) => [
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB ` +
        `/BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      "\nendstream",
    ]),
    ...pages.flatMap((page, i) => {
      const content = contentOf(page);
      return [
        [
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(page.width * PT_PER_MM)} ${num(page.height * PT_PER_MM)}] ` +
            `/Resources << /XObject << ${xObjects} >> /Font << /F1 3 0 R >> >> /Contents ${firstPage + i * 2 + 1} 0 R >>`,
        ],
        [`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}\nendstream`],
      ];
    }),
  ];

  const chunks: Uint8Array[] = [];
  let length = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  // The header, then a comment of high bytes so it's read as binary.
  add("%PDF-1.4\n");
  add(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const offsets: number[] = [];
  objects.forEach((parts, i) => {
    offsets.push(length);
    add(`${i + 1} 0 obj\n`);
    parts.forEach(add);
    add("\nendobj\n");
  });
  const xref = length;
  add(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  offsets.forEach((offset) => add(`${String(offset).padStart(10, "0")} 00000 n \n`));
  add(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

// One plate on its own page, with the caption's lines under it.
export function trophyPdf(
  jpeg: Uint8Array,
  image: { width: number; height: number },
  plate: Plate,
  caption: string[],
  paper: Paper = "A4",
) {
  const page = pageFor(plate, paper);
  if (!page) throw new Error(`The plate is too big for ${paper}`);
  // Centred across, and down the room above the caption.
  const left = (page.width - plate.width) / 2;
  const top = PAGE_MARGIN + (page.height - PAGE_MARGIN * 2 - CAPTION_ROOM - plate.height) / 2;
  const captionTop = top + plate.height + 8;
  return writePdf(
    [{ jpeg, ...image }],
    [{ ...page, plates: [{ image: 0, plate, left, top }], lines: caption.map((text, i) => ({ text, y: captionTop + i * 5 })) }],
  );
}

// A print sheet: the pages packPlates made of `plates`, each of which says
// which picture goes in it, with the footer's line at the foot of each page.
export function plateSheetPdf(
  images: PdfImage[],
  plates: { image: number; plate: Plate }[],
  pages: SheetPage[],
  footer: (page: number, of: number) => string,
) {
  return writePdf(
    images,
    pages.map((page, i) => ({
      width: page.width,
      height: page.height,
      plates: page.spots.map(({ index, left, top }) => ({ ...plates[index], left, top })),
      lines: [{ text: footer(i + 1, pages.length), y: page.height - PAGE_MARGIN - SHEET_FOOTER / 2 + 1.5 }],
    })),
  );
}
