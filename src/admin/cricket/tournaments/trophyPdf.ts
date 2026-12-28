import { CAPTION_ROOM, PAGE_MARGIN, pageFor, type Plate, type Point } from "./trophyShape";

// A one-page PDF with a trophy plate's label at its true size on A4: the
// picture (a JPEG) cut to the plate's shape, a thin grey line round it to
// cut along, and a caption under it. It asks to be printed at actual size
// (PrintScaling /None). Written by hand: one picture and two lines of text
// need no PDF library.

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

export function trophyPdf(jpeg: Uint8Array, image: { width: number; height: number }, plate: Plate, caption: string[]): Uint8Array<ArrayBuffer> {
  const page = pageFor(plate);
  if (!page) throw new Error("The plate is too big for A4");
  const pageH = page.height * PT_PER_MM;
  // The plate's top left on the page, in mm: centred across, and down the
  // room above the caption.
  const left = (page.width - plate.width) / 2;
  const top = PAGE_MARGIN + (page.height - PAGE_MARGIN * 2 - CAPTION_ROOM - plate.height) / 2;
  const at = ([x, y]: Point) => `${num((left + x) * PT_PER_MM)} ${num(pageH - (top + y) * PT_PER_MM)}`;
  const outline = [...plate.corners.map((corner, i) => `${at(corner)} ${i === 0 ? "m" : "l"}`), "h"].join("\n");

  const captionTop = top + plate.height + 8;
  const content = [
    // The picture, cut to the plate's shape.
    "q",
    outline,
    "W n",
    `${num(plate.width * PT_PER_MM)} 0 0 ${num(plate.height * PT_PER_MM)} ${at([0, plate.height])} cm`,
    "/Im1 Do",
    "Q",
    // The line to cut along.
    "q",
    "0.55 0.55 0.55 RG",
    "0.5 w",
    outline,
    "S",
    "Q",
    ...caption.map((line, i) => {
      const x = (page.width * PT_PER_MM - widthOf(line, CAPTION_PT)) / 2;
      const y = pageH - (captionTop + i * 5) * PT_PER_MM;
      return `BT /F1 ${CAPTION_PT} Tf 0.3 0.3 0.3 rg ${num(x)} ${num(y)} Td ${pdfString(line)} Tj ET`;
    }),
  ].join("\n");

  const encoder = new TextEncoder();
  const objects: (string | Uint8Array)[][] = [
    ["<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>"],
    ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],
    [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(page.width * PT_PER_MM)} ${num(pageH)}] ` +
        "/Resources << /XObject << /Im1 4 0 R >> /Font << /F1 6 0 R >> >> /Contents 5 0 R >>",
    ],
    [
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB ` +
        `/BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      "\nendstream",
    ],
    [`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}\nendstream`],
    ["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"],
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
