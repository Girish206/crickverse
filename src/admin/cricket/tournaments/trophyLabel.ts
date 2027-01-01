import { drawCover, loadCardFonts } from "./brandedCard";
import {
  bannerBlob,
  bannerCanvas,
  cachedImage,
  drawHero,
  GOLD,
  seeded,
  spaced,
  trophyFor,
  type BannerRatio,
  type Medal,
} from "./awardBanner";
import { artOf, badgeUrlOf, type AwardArt } from "./awardBadges";
import { messageLines } from "./customAwards";
import { FONT } from "./shareCard";
import { trophyPdf } from "./trophyPdf";
import type { Paper, Plate, Point } from "./trophyShape";

// A label to print and stick on a trophy: the tournament's logo, name and
// season, then a crest (three stars over a laurel wreath round the winner's
// photo) with the award on a red ribbon, and the winner's name in gold
// capitals over a line, and a message under it if there's one. The
// champions, runners-up and third place get their trophy there, with the
// team's logo at its corner; a player award with no photo to show (no winner
// yet, or none chosen or uploaded) its badge (awardBadges.ts). A memento is
// simpler: "MEMENTO" (or a custom award's name) small at the top, then the
// tournament's logo and name, and the message, smaller on a panel. In gold, the runners-up's
// trophy in silver and third place's in bronze, on a dark night sky in a
// thin frame. No RunMitra mark: it goes on a trophy (the award banners
// carry it). Drawn at the banners' shapes (BANNER_RATIOS), or in a trophy
// plate's own shape or a circle (trophyShape.ts) for printing at its true
// size: tall, squarish and round ones stack it all, wider ones put the crest
// (or a memento's logo) on the left. Or just the tournament's logo, filling
// the shape.

export interface TrophyLabel {
  tournament: string;
  logoUrl: string;
  // "MVP", "Champions".
  award: string;
  winner: string | null;
  // The winner's photo (a player) or logo (a team), drawn in the wreath
  // when `withPicture`; their initials when there's none.
  pictureUrl: string | null;
  withPicture: boolean;
  // Season or year.
  line: string | null;
  // A custom award's picture (else the award's own, by its name).
  art?: AwardArt;
  // A line or two under the winner, e.g. "For outstanding performance".
  message?: string | null;
  // Only the tournament's logo, filling the shape (a round insert).
  logoOnly?: boolean;
}

type Ctx = CanvasRenderingContext2D;
type Img = HTMLImageElement | null;

// The gold: a polished gradient, and the darker and lighter tones for the
// leaves' shade and the small lettering.
interface Metal {
  medal: Medal;
  stops: string[];
  deep: string;
  light: string;
}

const METAL: Metal = {
  medal: GOLD,
  stops: ["#fff4c2", "#ffd659", "#e8a92b", "#b07414", "#f2c457", "#fff0b3"],
  deep: "#7a4f0b",
  light: "#ffe9a6",
};

const RIBBON = { top: "#e03a32", bottom: "#a3141a", back: "#7d1015", fold: "#4a070b" };

// A #rrggbb colour at alpha a.
function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function metal(ctx: Ctx, m: Metal, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  m.stops.forEach((color, i) => g.addColorStop(i / (m.stops.length - 1), color));
  return g;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

// ---------- Shapes ----------

function star(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const at = i % 2 ? r * 0.46 : r;
    ctx.lineTo(cx + Math.cos(a) * at, cy + Math.sin(a) * at);
  }
  ctx.closePath();
}

function leaf(ctx: Ctx, x: number, y: number, len: number, angle: number, fill: string) {
  const wid = len * 0.34;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

// A laurel wreath of radius R round (cx, cy): two branches from the bottom,
// open at the top, the leaves smaller towards their tips.
function laurel(ctx: Ctx, cx: number, cy: number, R: number, leafLen: number, m: Metal) {
  const from = 80;
  const to = -64;
  // Along the branch, clockwise from its foot.
  const along = (th: number) => Math.atan2(-Math.cos(th), Math.sin(th));
  for (const side of [1, -1]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(side, 1);
    ctx.strokeStyle = m.deep;
    ctx.lineWidth = leafLen * 0.08;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, R, rad(from), rad(to), true);
    ctx.stroke();
    const n = 10;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const th = rad(from + (to - from) * t);
      const x = Math.cos(th) * R;
      const y = Math.sin(th) * R;
      const len = leafLen * (1.08 - t * 0.38);
      leaf(ctx, x, y, len, along(th) + 0.6, m.medal.main);
      leaf(ctx, x, y, len * 0.9, along(th) - 0.62, m.deep);
    }
    const tip = rad(to);
    leaf(ctx, Math.cos(tip) * R, Math.sin(tip) * R, leafLen * 0.72, along(tip), m.medal.main);
    ctx.restore();
  }
}

// A ribbon across (cx, cy), its face w × h, with folded tails behind it.
function ribbon(ctx: Ctx, cx: number, cy: number, w: number, h: number, m: Metal) {
  const tail = h * 0.95;
  const drop = h * 0.32;
  const notch = h * 0.32;
  for (const side of [-1, 1]) {
    const end = cx + (side * w) / 2;
    const out = end + side * tail;
    ctx.fillStyle = RIBBON.back;
    ctx.beginPath();
    ctx.moveTo(end - side * drop, cy - h / 2 + drop);
    ctx.lineTo(out, cy - h / 2 + drop);
    ctx.lineTo(out - side * notch, cy + drop);
    ctx.lineTo(out, cy + h / 2 + drop);
    ctx.lineTo(end, cy + h / 2 + drop);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = RIBBON.fold;
    ctx.beginPath();
    ctx.moveTo(end - side * drop, cy + h / 2);
    ctx.lineTo(end, cy + h / 2 + drop);
    ctx.lineTo(end, cy + h / 2);
    ctx.closePath();
    ctx.fill();
  }
  const face = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
  face.addColorStop(0, RIBBON.top);
  face.addColorStop(1, RIBBON.bottom);
  ctx.fillStyle = face;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.fillStyle = metal(ctx, m, cx - w / 2, 0, cx + w / 2, 0);
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h * 0.07);
  ctx.fillRect(cx - w / 2, cy + h / 2 - h * 0.07, w, h * 0.07);
}

// A diamond of half-width d round (x, y), in the metal.
function diamond(ctx: Ctx, x: number, y: number, d: number, m: Metal) {
  ctx.beginPath();
  ctx.moveTo(x, y - d);
  ctx.lineTo(x + d, y);
  ctx.lineTo(x, y + d);
  ctx.lineTo(x - d, y);
  ctx.closePath();
  ctx.fillStyle = metal(ctx, m, x - d, y - d, x + d, y + d);
  ctx.fill();
}

// The tournament's logo in a metal ring.
function drawLogo(ctx: Ctx, logo: Img, cx: number, cy: number, r: number, m: Metal) {
  ctx.fillStyle = metal(ctx, m, cx - r, cy - r, cx + r, cy + r);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  if (!logo) return;
  ctx.save();
  ctx.clip();
  drawCover(ctx, logo, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

// ---------- Text ----------

interface TextStyle {
  weight: number;
  max: number;
  min: number;
  // Letter spacing, as a share of the size.
  spacing?: number;
  // A colour, or a gradient for the size it ends up at.
  fill: string | ((size: number) => CanvasGradient);
  shadow?: boolean;
}

function textWidth(ctx: Ctx, text: string, weight: number, size: number, spacing: number) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (!spacing) return ctx.measureText(text).width;
  const chars = [...text];
  return chars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0) + spacing * (chars.length - 1);
}

// One line centred on (cx, y): as large as fits `width`, from max down to
// min, then cut short with "…" if it still doesn't.
function words(ctx: Ctx, text: string, cx: number, y: number, width: number, style: TextStyle) {
  const share = style.spacing ?? 0;
  const widthAt = (t: string, size: number) => textWidth(ctx, t, style.weight, size, size * share);
  let size = style.max;
  while (size > style.min && widthAt(text, size) > width) size -= 2;
  let shown = text;
  if (widthAt(shown, size) > width) {
    while (shown.length > 1 && widthAt(`${shown}…`, size) > width) shown = shown.slice(0, -1);
    shown = `${shown.trimEnd()}…`;
  }
  ctx.save();
  ctx.font = `${style.weight} ${size}px ${FONT}`;
  ctx.textBaseline = "middle";
  if (style.shadow) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
    ctx.shadowBlur = size * 0.08;
    ctx.shadowOffsetY = size * 0.04;
  }
  ctx.fillStyle = typeof style.fill === "function" ? style.fill(size) : style.fill;
  if (share) spaced(ctx, shown, cx, y, size * share, "center");
  else {
    ctx.textAlign = "center";
    ctx.fillText(shown, cx, y);
  }
  ctx.restore();
}

// ---------- Layout ----------

// One piece of the label: its height (and, if it has one, its least width)
// at scale 1, drawn from its top at scale u in a column `width` wide.
interface Part {
  h: number;
  w?: number;
  draw: (top: number, u: number, cx: number, width: number) => void;
}

interface Placed {
  part: Part;
  top: number;
  u: number;
  cx: number;
  width: number;
}

// The label's outline, its corners clockwise from the top left (y down):
// the canvas's own rectangle, or a trophy plate's shape.
type Outline = Point[];

const rectangle = (w: number, h: number): Outline => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];

// The outline moved in by d all round, its sides kept parallel.
function inset(outline: Outline, d: number): Outline {
  const n = outline.length;
  const sides = outline.map(([x, y], i) => {
    const [nx, ny] = outline[(i + 1) % n];
    const dx = nx - x;
    const dy = ny - y;
    const length = Math.hypot(dx, dy) || 1;
    // Clockwise on the screen, so the inside is on the right: (-dy, dx).
    return { x: x - (dy / length) * d, y: y + (dx / length) * d, dx, dy };
  });
  return sides.map((side, i): Point => {
    // Where the side before meets this one.
    const before = sides[(i + n - 1) % n];
    const cross = before.dx * side.dy - before.dy * side.dx;
    if (Math.abs(cross) < 1e-9) return [side.x, side.y];
    const t = ((side.x - before.x) * side.dy - (side.y - before.y) * side.dx) / cross;
    return [before.x + before.dx * t, before.y + before.dy * t];
  });
}

// The outline's path, its corners rounded by r.
function outlinePath(ctx: Ctx, outline: Outline, r: number) {
  const n = outline.length;
  const [lx, ly] = outline[n - 1];
  const [fx, fy] = outline[0];
  ctx.beginPath();
  ctx.moveTo((lx + fx) / 2, (ly + fy) / 2);
  outline.forEach(([x, y], i) => {
    const [nx, ny] = outline[(i + 1) % n];
    ctx.arcTo(x, y, nx, ny, r);
  });
  ctx.closePath();
}

// The outline's left and right at height y. Within a whisker counts as on
// a corner or a level side: insetting leaves level sides a hair off level.
const WHISKER = 1e-6;

function across(outline: Outline, y: number): [number, number] {
  const ys = outline.map((p) => p[1]);
  const at = Math.min(Math.max(y, Math.min(...ys)), Math.max(...ys));
  let left = Infinity;
  let right = -Infinity;
  outline.forEach(([x0, y0], i) => {
    const [x1, y1] = outline[(i + 1) % outline.length];
    if (at < Math.min(y0, y1) - WHISKER || at > Math.max(y0, y1) + WHISKER) return;
    const xs = Math.abs(y1 - y0) < WHISKER ? [x0, x1] : [x0 + ((at - y0) * (x1 - x0)) / (y1 - y0)];
    for (const x of xs) {
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  });
  return [left, right];
}

// Its height, or its average width if that's less: what the frame and the
// margins go by.
function sizeOf(outline: Outline) {
  const ys = outline.map((p) => p[1]);
  const height = Math.max(...ys) - Math.min(...ys);
  const area = Math.abs(outline.reduce((sum, [x0, y0], i) => {
    const [x1, y1] = outline[(i + 1) % outline.length];
    return sum + x0 * y1 - x1 * y0;
  }, 0)) / 2;
  return Math.min(height, area / height);
}

// Where parts can go: from top to bottom, and for a band of it, the left
// and right it has room between. Everything is centred on one upright line
// (on a plate whose sides slant unevenly, the middle of its middle).
interface Region {
  top: number;
  bottom: number;
  axis: number;
  between: (y0: number, y1: number) => [number, number];
}

function regionOf(outline: Outline): Region {
  const ys = outline.map((p) => p[1]);
  const [midLeft, midRight] = across(outline, (Math.min(...ys) + Math.max(...ys)) / 2);
  return {
    top: Math.min(...ys),
    bottom: Math.max(...ys),
    axis: (midLeft + midRight) / 2,
    // An outline like this is narrowest across a band at its top or bottom.
    between: (y0, y1) => {
      const [l0, r0] = across(outline, y0);
      const [l1, r1] = across(outline, y1);
      return [Math.max(l0, l1), Math.min(r0, r1)];
    },
  };
}

const box = (left: number, top: number, right: number, bottom: number): Region => ({
  top,
  bottom,
  axis: (left + right) / 2,
  between: () => [left, right],
});

// Stacks the parts as large as the region's height allows (up to maxU),
// then smaller until each part with a width fits where it lands (a slanting
// side narrows the label towards one end), centred, with some of any height
// left over between them.
function stack(parts: Part[], region: Region, maxU = Infinity): Placed[] {
  const sumH = parts.reduce((sum, p) => sum + p.h, 0);
  const height = region.bottom - region.top;
  const place = (u: number) => {
    const spare = height - sumH * u;
    const gap = Math.min(spare / (parts.length + 1), 50 * u);
    let top = region.top + (spare - gap * (parts.length - 1)) / 2;
    return parts.map((part) => {
      const [left, right] = region.between(top, top + part.h * u);
      const half = Math.min(region.axis - left, right - region.axis);
      const placed = { part, top, u, cx: region.axis, width: Math.max(0, half * 2) };
      top += part.h * u + gap;
      return placed;
    });
  };
  let u = Math.min(height / sumH, maxU);
  let placed = place(u);
  for (let i = 0; i < 12; i++) {
    const fit = Math.min(1, ...placed.map((p) => (p.part.w ? p.width / (p.part.w * u) : 1)));
    if (fit > 0.999) break;
    u *= Math.max(fit, 0.5);
    placed = place(u);
  }
  return placed;
}

// From this ratio up (the widest box the outline holds all the way down),
// the crest goes on the left and the words on the right.
const WIDE = 1.45;

function layout(outline: Outline, margin: number, all: Part[], crest: Part, side: Part[]) {
  if (outline.length > 8) {
    // A circle: all of it in a box upright in the middle, its corners clear
    // of the frame (its narrow top and bottom would shrink everything).
    const xs = outline.map((p) => p[0]);
    const ys = outline.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const r = (Math.max(...xs) - Math.min(...xs)) / 2;
    return stack(all, box(cx - r * 0.56, cy - r * 0.7, cx + r * 0.56, cy + r * 0.7));
  }
  const whole = regionOf(outline);
  const [l, r] = whole.between(whole.top, whole.bottom);
  const region = regionOf(inset(outline, margin));
  if ((r - l) / (whole.bottom - whole.top) < WIDE) return stack(all, region);
  const [left, right] = region.between(region.top, region.bottom);
  const split = left + (right - left) * 0.44;
  const crestSide = stack([crest], box(left, region.top, split, region.bottom));
  return [...crestSide, ...stack(side, box(split, region.top, right, region.bottom), crestSide[0].u * 1.3)];
}

// ---------- Backdrop ----------

// A box to keep the sparkles off: left, top, right, bottom.
type Clear = [number, number, number, number];

// Deep navy lit from behind the crest, soft gold lights and sparkles kept
// off it (and out of any `clear` box), and a thin double frame following
// the outline, with a diamond in each corner.
function drawBackdrop(ctx: Ctx, outline: Outline, cx: number, cy: number, r: number, m: Metal, seed: string, clear: Clear[] = []) {
  const inClear = (x: number, y: number, size: number) =>
    clear.some(([left, top, right, bottom]) => x > left - size && x < right + size && y > top - size && y < bottom + size);
  const { width: w, height: h } = ctx.canvas;
  const sky = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, Math.hypot(w, h) * 0.7);
  sky.addColorStop(0, "#1f2738");
  sky.addColorStop(0.45, "#0d1119");
  sky.addColorStop(1, "#040507");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 2.2);
  glow.addColorStop(0, m.medal.glow);
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const s = sizeOf(outline);
  const lights = seeded(`${seed}|lights`);
  for (let i = 0; i < 18; i++) {
    const x = lights() * w;
    const y = lights() * h;
    const size = s * (0.015 + lights() * 0.04);
    const alpha = 0.07 + lights() * 0.12;
    if (Math.hypot(x - cx, y - cy) < r * 1.6 || inClear(x, y, size)) continue;
    const light = ctx.createRadialGradient(x, y, 0, x, y, size);
    light.addColorStop(0, rgba(m.light, alpha));
    light.addColorStop(0.65, rgba(m.light, alpha * 0.55));
    light.addColorStop(1, rgba(m.light, 0));
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  const random = seeded(seed);
  for (let i = 0; i < 46; i++) {
    const x = random() * w;
    const y = random() * h;
    const size = (4 + random() * 10) * (s / 1080);
    const alpha = 0.2 + random() * 0.5;
    const white = random() > 0.6;
    if (Math.hypot(x - cx, y - cy) < r * 1.5 || inClear(x, y, size)) continue;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = white ? "#ffffff" : m.light;
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.quadraticCurveTo(x, y, x + size, y);
    ctx.quadraticCurveTo(x, y, x, y + size);
    ctx.quadraticCurveTo(x, y, x - size, y);
    ctx.quadraticCurveTo(x, y, x, y - size);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = metal(ctx, m, 0, 0, w, h);
  outlinePath(ctx, inset(outline, s * 0.035), s * 0.02);
  ctx.lineWidth = s * 0.006;
  ctx.stroke();
  outlinePath(ctx, inset(outline, s * 0.047), s * 0.014);
  ctx.lineWidth = s * 0.0022;
  ctx.globalAlpha = 0.6;
  ctx.stroke();
  ctx.globalAlpha = 1;
  // In each corner; a circle's at the top, bottom and sides.
  const corners = inset(outline, s * 0.041);
  const marks = corners.length > 8 ? [0, 1, 2, 3].map((q) => corners[Math.round((q * corners.length) / 4)]) : corners;
  for (const [x, y] of marks) diamond(ctx, x, y, s * 0.012, m);
}

// ---------- The label ----------

// The trophy's picture from `top`, standing on the ribbon at `bottom`,
// glowing in the medal's colour; with the team's logo, if there's one, in a
// ring over its lower right corner (the trophy moved left to make room).
function drawTrophy(
  ctx: Ctx,
  trophy: HTMLImageElement | HTMLCanvasElement,
  logo: Img,
  name: string,
  cx: number,
  top: number,
  bottom: number,
  m: Metal,
) {
  const h = bottom - top;
  const w = (h * trophy.width) / trophy.height;
  const x = logo ? cx - w * 0.2 : cx;
  ctx.save();
  ctx.shadowColor = m.medal.glow;
  ctx.shadowBlur = h * 0.08;
  ctx.drawImage(trophy, x - w / 2, top, w, h);
  ctx.restore();
  if (logo) {
    const r = h * 0.17;
    drawHero(ctx, logo, name, x + w * 0.5, bottom - r * 1.05, r, m.medal);
  }
}

// The wreath's radius and the picture's in it, at scale 1.
const WREATH_R = 250;
const PICTURE_R = 170;
// A memento's logo, in place of the wreath, in room for one a little larger
// (so the words round it keep their size, with more space round the logo):
// as wide as the larger one it replaced, which the words beside it on a wide
// label are sized by.
const MEMENTO_LOGO_R = 135;
const MEMENTO_LOGO_ROOM = 165;
const MEMENTO_LOGO_ROOM_W = 190;
// The room round a memento's message on its panel.
const MESSAGE_PANEL_PAD = { x: 44, y: 20 };

// A memento's message panel, w × h from (cx, top) down: a faint gold wash in
// a thin gold outline, its corners rounded.
function drawMessagePanel(ctx: Ctx, cx: number, top: number, w: number, h: number, u: number, m: Metal) {
  const left = cx - w / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 18 * u);
  const wash = ctx.createLinearGradient(0, top, 0, top + h);
  wash.addColorStop(0, rgba(m.light, 0.12));
  wash.addColorStop(1, rgba(m.light, 0.05));
  ctx.fillStyle = wash;
  ctx.fill();
  ctx.strokeStyle = metal(ctx, m, left, 0, left + w, 0);
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = Math.max(1, 2.5 * u);
  ctx.stroke();
  ctx.restore();
}

// Where a badge's own name ribbon runs, as shares of its height: the part
// above it shows over the red ribbon, and its foot (the ball's lower half and
// the point, the middle 60% of its width, clear of the ribbon's curled ends)
// below.
const BADGE_TOP = 0.615;
const BADGE_FOOT = 0.835;

// The badge B tall round the red ribbon from ribbonTop, ribbonH tall, which
// hides where its two parts meet; glowing in the medal's colour.
function drawBadgeCrest(ctx: Ctx, badge: HTMLImageElement, cx: number, ribbonTop: number, ribbonH: number, B: number, u: number, m: Metal) {
  const bw = (B * badge.width) / badge.height;
  const topH = BADGE_TOP * B;
  const footH = (1 - BADGE_FOOT) * B;
  const y0 = ribbonTop + 16 * u - topH;
  const footY = ribbonTop + ribbonH - 20 * u;
  // Put together off the page, so one glow goes round both parts.
  const piece = document.createElement("canvas");
  piece.width = Math.ceil(bw);
  piece.height = Math.ceil(footY + footH - y0);
  const p = piece.getContext("2d")!;
  p.imageSmoothingQuality = "high";
  const { width: iw, height: ih } = badge;
  p.drawImage(badge, 0, 0, iw, BADGE_TOP * ih, 0, 0, bw, topH);
  p.drawImage(badge, 0.2 * iw, BADGE_FOOT * ih, 0.6 * iw, (1 - BADGE_FOOT) * ih, 0.2 * bw, footY - y0, 0.6 * bw, footH);
  ctx.save();
  ctx.shadowColor = m.medal.glow;
  ctx.shadowBlur = B * 0.1;
  ctx.drawImage(piece, cx - bw / 2, y0);
  ctx.restore();
}

function drawLabel(ctx: Ctx, label: TrophyLabel, { logo, picture, withPicture, badge, trophy, memento }: Pictures, outline: Outline) {
  const m = METAL;
  const metalText = (y: number) => (size: number) => metal(ctx, m, 0, y - size / 2, 0, y + size / 2);
  const crestCentre = (top: number, u: number) => top + (WREATH_R + 90) * u;

  const crest: Part = {
    // A badge's foot hangs below the ribbon.
    h: WREATH_R * 2 + (badge ? 222 : 190),
    w: WREATH_R * 2 + 360,
    draw: (top, u, cx, width) => {
      const cy = crestCentre(top, u);
      for (const [dx, dy, r] of [
        [-62, -WREATH_R - 34, 22],
        [0, -WREATH_R - 52, 34],
        [62, -WREATH_R - 34, 22],
      ]) {
        star(ctx, cx + dx * u, cy + dy * u, r * u);
        ctx.fillStyle = metal(ctx, m, 0, cy + (dy - r) * u, 0, cy + (dy + r) * u);
        ctx.fill();
      }
      const ribbonH = 120 * u;
      const ribbonY = cy + WREATH_R * 0.92 * u;
      // The wreath over the badge's rim.
      if (badge) drawBadgeCrest(ctx, badge, cx, ribbonY - ribbonH / 2, ribbonH, 620 * u, u, m);
      laurel(ctx, cx, cy, WREATH_R * u, 92 * u, m);
      if (trophy) drawTrophy(ctx, trophy, picture, label.winner ?? "", cx, cy - 245 * u, ribbonY - ribbonH / 2 + 12 * u, m);
      else if (picture) drawHero(ctx, picture, label.winner ?? "", cx, cy, PICTURE_R * u, m.medal);
      // Initials, if the badge or trophy didn't load.
      else if (!badge && withPicture) drawHero(ctx, null, label.winner ?? "", cx, cy, PICTURE_R * u, m.medal);

      // The ribbon: wide enough for the award, within the column, and over
      // a badge's own.
      const award = label.award.toUpperCase();
      const need = textWidth(ctx, award, 800, 84 * u, 84 * u * 0.06) + 110 * u;
      const faceW = Math.min(Math.max(need, 2.3 * WREATH_R * u), width - ribbonH * 2.2);
      ribbon(ctx, cx, ribbonY, faceW, ribbonH, m);
      const textY = ribbonY + 3 * u;
      words(ctx, award, cx, textY, faceW - 80 * u, { weight: 800, max: 84 * u, min: 34 * u, spacing: 0.06, fill: metalText(textY), shadow: true });
    },
  };
  const logoPart = (r: number): Part => ({
    h: r * 2 + 30,
    w: r * 2 + 20,
    draw: (top, u, cx) => drawLogo(ctx, logo, cx, top + (r + 6) * u, r * u, m),
  });
  const tournamentPart = (max: number): Part => ({
    h: max + 16,
    draw: (top, u, cx, width) =>
      words(ctx, label.tournament.toUpperCase(), cx, top + ((max + 16) / 2) * u, width, {
        weight: 800,
        max: max * u,
        min: 32 * u,
        spacing: 0.08,
        fill: "#ffffff",
      }),
  });
  const tournament = tournamentPart(70);
  const season: Part = {
    h: 50,
    draw: (top, u, cx, width) =>
      label.line && words(ctx, label.line.toUpperCase(), cx, top + 25 * u, width, { weight: 600, max: 38 * u, min: 22 * u, spacing: 0.3, fill: m.light }),
  };
  // In gold capitals over a line with a diamond.
  const winner: Part = {
    h: 150,
    draw: (top, u, cx, width) => {
      if (!label.winner) return;
      const y = top + 54 * u;
      words(ctx, label.winner.toUpperCase(), cx, y, width, { weight: 800, max: 92 * u, min: 32 * u, spacing: 0.04, fill: metalText(y), shadow: true });
      const lineY = top + 128 * u;
      const half = Math.min(width / 2, 230 * u);
      for (const side of [-1, 1]) {
        const from = cx + side * 24 * u;
        const to = cx + side * half;
        const fade = ctx.createLinearGradient(from, 0, to, 0);
        fade.addColorStop(0, m.medal.main);
        fade.addColorStop(1, rgba(m.medal.main, 0));
        ctx.fillStyle = fade;
        ctx.fillRect(Math.min(from, to), lineY - 1.5 * u, Math.abs(to - from), 3 * u);
      }
      diamond(ctx, cx, lineY, 11 * u, m);
    },
  };
  // Lines of about 30 characters; longer ones for a long message, so it
  // takes four or so (the label makes room for them).
  const text = label.message?.trim() ?? "";
  const lines = text ? messageLines(text, Math.max(30, Math.ceil(text.length / 4))) : [];
  // Larger with no name over it (a memento for anyone), when it's the words
  // that matter. A memento's is smaller, on a panel of its own.
  const lineH = memento ? (label.winner ? 46 : 50) : label.winner ? 54 : 68;
  const pad = memento ? MESSAGE_PANEL_PAD : { x: 0, y: 0 };
  const message: Part = {
    h: 16 + lines.length * lineH + pad.y * 2,
    draw: (top, u, cx, width) => {
      // One size for every line: the largest the longest fits.
      const room = width - pad.x * 2 * u;
      let size = (lineH - 10) * u;
      while (size > 22 * u && lines.some((line) => textWidth(ctx, line, 500, size, size * 0.02) > room)) size -= 2;
      if (memento) {
        const widest = Math.min(Math.max(...lines.map((line) => textWidth(ctx, line, 500, size, size * 0.02))), room);
        drawMessagePanel(ctx, cx, top + 16 * u, widest + pad.x * 2 * u, (lines.length * lineH + pad.y * 2) * u, u, m);
      }
      lines.forEach((line, i) =>
        words(ctx, line, cx, top + (16 + pad.y + lineH * (i + 0.5)) * u, room, {
          weight: 500,
          max: size,
          min: size,
          spacing: 0.02,
          fill: memento ? "rgba(255, 255, 255, 0.92)" : "rgba(255, 255, 255, 0.88)",
        }),
      );
    },
  };
  // Between the season and the winner, when the crest is beside them.
  const rule: Part = {
    h: 40,
    draw: (top, u, cx) => {
      ctx.fillStyle = metal(ctx, m, cx - 200 * u, 0, cx + 200 * u, 0);
      ctx.fillRect(cx - 200 * u, top + 19 * u, 400 * u, 3 * u);
    },
  };

  // A memento's name, small in spaced gold capitals between two short lines.
  const heading: Part = {
    h: 72,
    draw: (top, u, cx, width) => {
      const text = label.award.toUpperCase();
      const y = top + 36 * u;
      const room = width * 0.62;
      const spacing = 0.32;
      let size = 40 * u;
      while (size > 22 * u && textWidth(ctx, text, 700, size, size * spacing) > room) size -= 2;
      words(ctx, text, cx, y, room, { weight: 700, max: size, min: size, spacing, fill: metalText(y) });
      const half = Math.min(textWidth(ctx, text, 700, size, size * spacing), room) / 2;
      const gap = 22 * u;
      const length = Math.min(110 * u, width / 2 - half - gap);
      if (length < 10 * u) return;
      for (const side of [-1, 1]) {
        const from = cx + side * (half + gap);
        const to = from + side * length;
        const fade = ctx.createLinearGradient(from, 0, to, 0);
        fade.addColorStop(0, m.medal.main);
        fade.addColorStop(1, rgba(m.medal.main, 0));
        ctx.fillStyle = fade;
        ctx.fillRect(Math.min(from, to), y - 1.5 * u, Math.abs(to - from), 3 * u);
      }
    },
  };
  // A memento's logo, glowing, where the wreath would be: in the middle of
  // its room.
  const logoCentre = (top: number, u: number) => top + (MEMENTO_LOGO_ROOM * 1.07 + 16) * u;
  const mementoLogo: Part = {
    h: MEMENTO_LOGO_ROOM * 2.14 + 32,
    w: MEMENTO_LOGO_ROOM_W * 2.14 + 40,
    draw: (top, u, cx) => {
      const cy = logoCentre(top, u);
      const r = MEMENTO_LOGO_R * u;
      ctx.save();
      ctx.shadowColor = m.medal.glow;
      ctx.shadowBlur = r * 0.45;
      ctx.fillStyle = m.medal.main;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawLogo(ctx, logo, cx, cy, r, m);
    },
  };

  const optional = (part: Part, shown: unknown) => (shown ? [part] : []);
  const hero = memento ? mementoLogo : crest;
  const all = memento
    ? [
        heading,
        mementoLogo,
        tournamentPart(88),
        ...optional(season, label.line),
        ...optional(winner, label.winner),
        ...optional(message, lines.length),
      ]
    : [
        logoPart(92),
        tournament,
        ...optional(season, label.line),
        crest,
        ...optional(winner, label.winner),
        ...optional(message, lines.length),
      ];
  // Beside the crest (or a memento's logo), when the label's wide.
  const side = [
    memento ? heading : logoPart(80),
    memento ? tournamentPart(88) : tournament,
    ...optional(season, label.line),
    ...optional(rule, label.winner || lines.length),
    ...optional(winner, label.winner),
    ...optional(message, lines.length),
  ];
  const placed = layout(outline, sizeOf(outline) * 0.085, all, hero, side);

  const at = placed.find((p) => p.part === hero)!;
  const [heroY, heroR] = memento ? [logoCentre(at.top, at.u), MEMENTO_LOGO_R] : [crestCentre(at.top, at.u), WREATH_R];
  // No sparkles on a memento's message panel.
  const clear = placed
    .filter((p) => memento && p.part === message)
    .map((p): Clear => [p.cx - p.width / 2, p.top, p.cx + p.width / 2, p.top + p.part.h * p.u]);
  drawBackdrop(ctx, outline, at.cx, heroY, heroR * at.u, m, `${label.award}|${label.tournament}`, clear);
  for (const p of placed) p.part.draw(p.top, p.u, p.cx, p.width);
}

interface Pictures {
  logo: Img;
  picture: Img;
  withPicture: boolean;
  badge: Img;
  trophy: HTMLImageElement | HTMLCanvasElement | null;
  memento: boolean;
}

async function picturesOf(label: TrophyLabel): Promise<Pictures> {
  await loadCardFonts();
  const art = label.art ?? artOf(label.award);
  const memento = art === "memento";
  const withPicture = label.withPicture && label.winner !== null && !memento;
  const [logo, photo] = await Promise.all([
    cachedImage(label.logoUrl),
    withPicture && label.pictureUrl ? cachedImage(label.pictureUrl) : null,
  ]);
  const badgeUrl = photo || memento ? null : badgeUrlOf(art);
  const badge = badgeUrl ? await cachedImage(badgeUrl) : null;
  const trophy = badge || memento ? null : await trophyFor(art);
  return { logo, picture: photo, withPicture, badge, trophy, memento };
}

// Just the tournament's logo on white: filling a circle (a round logo fits
// it exactly), else as large as fits inside a plate's margins.
function drawLogoOnly(ctx: Ctx, logo: Img, outline: Outline) {
  const { width: w, height: h } = ctx.canvas;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  if (!logo) return;
  let [left, top, right, bottom] = [0, 0, w, h];
  if (outline.length <= 8) {
    const region = regionOf(inset(outline, sizeOf(outline) * 0.08));
    [left, right] = region.between(region.top, region.bottom);
    [top, bottom] = [region.top, region.bottom];
  }
  const scale = Math.min((right - left) / logo.width, (bottom - top) / logo.height);
  const lw = logo.width * scale;
  const lh = logo.height * scale;
  ctx.drawImage(logo, (left + right - lw) / 2, (top + bottom - lh) / 2, lw, lh);
}

// A label at one of the banners' shapes.
export async function drawTrophyLabel(label: TrophyLabel, ratio: BannerRatio) {
  const pictures = await picturesOf(label);
  const { canvas, ctx, w, h } = bannerCanvas(ratio);
  drawLabel(ctx, label, pictures, rectangle(w, h));
  return bannerBlob(canvas);
}

// A plate's label is drawn at 300 dots an inch (fewer for a big one, so the
// picture stays a size phones can draw).
const PLATE_DPI = 300;
const PLATE_MAX_PX = 3600;

const blobOf = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

// The label in a plate's shape (see-through round it), and the same on
// white for the PDF, a JPEG having nothing see-through (the page cuts it to
// the plate's shape anyway).
async function plateCanvases(label: TrophyLabel, plate: Plate) {
  const pictures = label.logoOnly ? null : await picturesOf(label);
  const logo = label.logoOnly ? await cachedImage(label.logoUrl) : null;
  const scale = Math.min(PLATE_DPI / 25.4, PLATE_MAX_PX / Math.max(plate.width, plate.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(plate.width * scale));
  canvas.height = Math.max(1, Math.round(plate.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const outline = plate.corners.map(([x, y]): Point => [x * scale, y * scale]);
  ctx.save();
  outlinePath(ctx, outline, 0);
  ctx.clip();
  if (pictures) drawLabel(ctx, label, pictures, outline);
  else drawLogoOnly(ctx, logo, outline);
  ctx.restore();

  const flat = document.createElement("canvas");
  flat.width = canvas.width;
  flat.height = canvas.height;
  const flatCtx = flat.getContext("2d")!;
  flatCtx.fillStyle = "#ffffff";
  flatCtx.fillRect(0, 0, flat.width, flat.height);
  flatCtx.drawImage(canvas, 0, 0);
  return { canvas, flat };
}

// A label in a trophy plate's own shape: a picture of it to show, and the
// PDF that prints it at its true size.
export async function drawTrophyPlate(label: TrophyLabel, plate: Plate, caption: string[], paper: Paper) {
  const { canvas, flat } = await plateCanvases(label, plate);
  const [preview, jpeg] = await Promise.all([blobOf(canvas, "image/png"), blobOf(flat, "image/jpeg", 0.92)]);
  if (!preview || !jpeg) return null;
  const pdf = trophyPdf(new Uint8Array(await jpeg.arrayBuffer()), { width: flat.width, height: flat.height }, plate, caption, paper);
  return { preview, file: new Blob([pdf], { type: "application/pdf" }) };
}

// A label for a print sheet: the JPEG for its PDF, and a small copy, at
// `thumbPerMm` pixels a millimetre, to show the sheet's pages with.
export async function drawPlateForSheet(label: TrophyLabel, plate: Plate, thumbPerMm: number) {
  const { flat } = await plateCanvases(label, plate);
  const jpeg = await blobOf(flat, "image/jpeg", 0.92);
  if (!jpeg) return null;
  const thumb = document.createElement("canvas");
  thumb.width = Math.max(1, Math.round(plate.width * thumbPerMm));
  thumb.height = Math.max(1, Math.round(plate.height * thumbPerMm));
  const thumbCtx = thumb.getContext("2d")!;
  thumbCtx.imageSmoothingQuality = "high";
  thumbCtx.drawImage(flat, 0, 0, thumb.width, thumb.height);
  return { jpeg: new Uint8Array(await jpeg.arrayBuffer()), width: flat.width, height: flat.height, thumb };
}
