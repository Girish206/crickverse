import { avatarColorFor } from "../avatarColor";
import { drawCover, loadCardFonts } from "./brandedCard";
import { ellipsize, fitFont, FONT, loadImage } from "./shareCard";

// A tournament's award banner (MVP, best batter, champions...): its logo and
// name up top, the award, the winner's photo or logo large, their name and
// figures, and a small RunMitra logo at the foot. Drawn at the shape the
// viewer picks.

export const BANNER_RATIOS = [
  // Tall to square.
  { value: "9:16", label: "9:16 Story / Status", width: 1080, height: 1920 },
  { value: "2:3", label: "2:3 Portrait", width: 1080, height: 1620 },
  { value: "a4-portrait", label: "A4 Portrait (print)", width: 1240, height: 1754 },
  { value: "3:4", label: "3:4 Portrait", width: 1080, height: 1440 },
  { value: "4:5", label: "4:5 Portrait (post)", width: 1080, height: 1350 },
  { value: "1:1", label: "1:1 Square", width: 1080, height: 1080 },
  // Wide.
  { value: "5:4", label: "5:4 Landscape", width: 1350, height: 1080 },
  { value: "4:3", label: "4:3 Landscape", width: 1440, height: 1080 },
  { value: "a4-landscape", label: "A4 Landscape (print)", width: 1754, height: 1240 },
  { value: "3:2", label: "3:2 Landscape", width: 1620, height: 1080 },
  { value: "16:9", label: "16:9 Wide", width: 1920, height: 1080 },
  { value: "1.91:1", label: "1.91:1 Link post", width: 2063, height: 1080 },
  { value: "2:1", label: "2:1 Banner", width: 2160, height: 1080 },
] as const;

export type BannerRatio = (typeof BANNER_RATIOS)[number]["value"];

// Pictures are drawn at twice the sizes above (2160 px on the short side),
// sharp enough to print or zoom into. Layout is in proportions, so only the
// pixel count changes.
export const OUTPUT_SCALE = 2;

// Saved as a high-quality JPEG: these pictures have no transparency, and
// at this quality it looks the same as a PNG at about a fifth of the size.
export const BANNER_TYPE = "image/jpeg";
export const BANNER_EXT = "jpg";
export const bannerBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, BANNER_TYPE, 0.92));

// A canvas of the ratio's size at OUTPUT_SCALE, set to scale pictures in at
// the best quality.
export function bannerCanvas(ratio: BannerRatio) {
  const { width, height } = ratioSize(ratio);
  const canvas = document.createElement("canvas");
  canvas.width = width * OUTPUT_SCALE;
  canvas.height = height * OUTPUT_SCALE;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx, w: canvas.width, h: canvas.height };
}

export const ratioSize = (ratio: BannerRatio) => BANNER_RATIOS.find((r) => r.value === ratio)!;
// For file names: "4x5", "a4-portrait".
export const ratioSlug = (ratio: BannerRatio) => ratio.replace(":", "x");

export interface AwardBannerContent {
  // "MVP", "Best Batter", "Champions".
  award: string;
  // The player or team.
  name: string;
  // Under the name: the player's team, the match.
  subtitle: string | null;
  // The headline figure in a pill, e.g. 312 RUNS.
  stat: { value: string; label: string } | null;
  // Smaller lines under it (figures, the result).
  lines: string[];
  pictureUrl: string | null;
  // Runners-up are in silver, everyone else in gold.
  medal: "gold" | "silver";
}

export interface BannerTournament {
  name: string;
  logoUrl: string;
  // Season or place, under the name.
  line: string | null;
}

export const GOLD = { main: "#ffc400", soft: "#ffe08a", glow: "rgba(255, 196, 0, 0.32)" };
export const SILVER = { main: "#d9dee6", soft: "#f1f4f8", glow: "rgba(217, 222, 230, 0.26)" };
const BRAND_RATIO = 268.5 / 64;

type Ctx = CanvasRenderingContext2D;
export type Medal = typeof GOLD;

// Each picture loaded once while the page is open, so switching award or
// shape redraws straight away.
const pictures = new Map<string, Promise<HTMLImageElement | null>>();
export function cachedImage(url: string) {
  let picture = pictures.get(url);
  if (!picture) {
    picture = loadImage(url).then((image) => {
      if (!image) pictures.delete(url);
      return image;
    });
    pictures.set(url, picture);
  }
  return picture;
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

// The same scatter of confetti every time for the same banner.
function seeded(text: string) {
  let seed = 0;
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

// The deep red-to-graphite backdrop, rays from behind the picture, a glow and
// confetti. Trophy labels (trophyLabel.ts) use it too.
export function drawBackdrop(ctx: Ctx, w: number, h: number, cx: number, cy: number, r: number, medal: Medal, seed: string) {
  const base = ctx.createLinearGradient(0, 0, w * 0.3, h);
  base.addColorStop(0, "#5a0f12");
  base.addColorStop(0.45, "#25090b");
  base.addColorStop(1, "#0e0f12");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Rays.
  const reach = Math.hypot(w, h);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
  const rays = 24;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, reach, a, a + Math.PI / rays);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Glow behind the picture.
  const glow = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2.4);
  glow.addColorStop(0, medal.glow);
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Confetti, kept off the middle.
  const random = seeded(seed);
  const colors = [medal.main, "#ffffff", "#e53935", medal.soft];
  const unit = Math.min(w, h) / 1080;
  for (let i = 0; i < 70; i++) {
    const x = random() * w;
    const y = random() * h;
    const size = (6 + random() * 12) * unit;
    const spin = random() * Math.PI;
    const color = colors[Math.floor(random() * colors.length)];
    if (Math.hypot(x - cx, y - cy) < r * 1.35) continue;
    ctx.save();
    ctx.globalAlpha = 0.18 + random() * 0.3;
    ctx.translate(x, y);
    ctx.rotate(spin);
    ctx.fillStyle = color;
    if (random() > 0.5) ctx.fillRect(-size / 2, -size / 5, size, size / 2.5);
    else {
      ctx.beginPath();
      ctx.arc(0, 0, size / 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Darker edges so the text stays clear.
  const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, reach * 0.62);
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.45)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

// The round picture with a medal-coloured ring; initials on a colour when
// there's no picture. Trophy labels use it too.
export function drawHero(ctx: Ctx, picture: HTMLImageElement | null, name: string, cx: number, cy: number, r: number, medal: Medal) {
  const ring = r * 0.07;
  ctx.save();
  ctx.shadowColor = medal.glow;
  ctx.shadowBlur = r * 0.5;
  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rim.addColorStop(0, medal.soft);
  rim.addColorStop(0.5, medal.main);
  rim.addColorStop(1, medal.soft);
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy, r + ring, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = picture ? "#ffffff" : avatarColorFor(name);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  if (picture) {
    ctx.save();
    ctx.clip();
    // Faces sit in the top part of most photos.
    drawCover(ctx, picture, cx - r, cy - r, r * 2, r * 2, 0.3);
    ctx.restore();
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${Math.round(r * 0.75)}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initialsOf(name) || "?", cx, cy + r * 0.04);
  }
}

// Text with letter spacing, the way canvas doesn't do it everywhere.
function spaced(ctx: Ctx, text: string, x: number, y: number, spacing: number, align: "left" | "center") {
  const chars = [...text];
  const width = chars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0) + spacing * (chars.length - 1);
  let at = align === "center" ? x - width / 2 : x;
  ctx.textAlign = "left";
  for (const ch of chars) {
    ctx.fillText(ch, at, y);
    at += ctx.measureText(ch).width + spacing;
  }
  return width;
}

interface Column {
  // Where the text lines up: its centre, or its left edge.
  x: number;
  align: "left" | "center";
  width: number;
}

// The award between two short rules: ── MVP ──.
function drawAward(ctx: Ctx, award: string, col: Column, y: number, size: number, medal: Medal) {
  const text = award.toUpperCase();
  ctx.fillStyle = medal.main;
  const spacing = size * 0.12;
  fitFont(ctx, text, 800, size, Math.round(size * 0.6), col.width * 0.8);
  const width = spaced(ctx, text, col.x, y, spacing, col.align);
  const ruleW = Math.min(size * 1.6, (col.width - width) / 2 - size * 0.4);
  if (ruleW <= size * 0.15) return;
  const thick = Math.max(2, size * 0.065);
  ctx.fillRect(col.align === "center" ? col.x - width / 2 - size * 0.4 - ruleW : col.x + width + size * 0.4, y - thick / 2, ruleW, thick);
  if (col.align === "center") ctx.fillRect(col.x + width / 2 + size * 0.4, y - thick / 2, ruleW, thick);
}

// The name, the subtitle, the stat pill and the lines, from `y` down;
// returns where it ended.
function drawDetails(ctx: Ctx, content: AwardBannerContent, col: Column, y: number, u: number, medal: Medal) {
  ctx.textBaseline = "middle";
  ctx.textAlign = col.align;
  ctx.fillStyle = "#ffffff";
  const nameSize = fitFont(ctx, content.name, 800, 84 * u, 48 * u, col.width);
  ctx.fillText(ellipsize(ctx, content.name, col.width), col.x, y + nameSize / 2);
  y += nameSize + 14 * u;

  if (content.subtitle) {
    ctx.fillStyle = medal.soft;
    fitFont(ctx, content.subtitle, 600, 34 * u, 24 * u, col.width);
    ctx.fillText(ellipsize(ctx, content.subtitle, col.width), col.x, y + 17 * u);
    y += 34 * u + 22 * u;
  }

  if (content.stat) {
    const valueFont = `800 ${Math.round(46 * u)}px ${FONT}`;
    const labelFont = `700 ${Math.round(26 * u)}px ${FONT}`;
    ctx.font = valueFont;
    const valueW = ctx.measureText(content.stat.value).width;
    ctx.font = labelFont;
    const labelW = ctx.measureText(content.stat.label.toUpperCase()).width;
    const gap = 14 * u;
    const pillH = 72 * u;
    const pillW = valueW + gap + labelW + 56 * u;
    const pillX = col.align === "center" ? col.x - pillW / 2 : col.x;
    const fill = ctx.createLinearGradient(pillX, y, pillX + pillW, y + pillH);
    fill.addColorStop(0, medal.soft);
    fill.addColorStop(1, medal.main);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(pillX, y, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.fillStyle = "#1b1c20";
    ctx.textAlign = "left";
    ctx.font = valueFont;
    ctx.fillText(content.stat.value, pillX + 28 * u, y + pillH / 2 + 2 * u);
    ctx.font = labelFont;
    ctx.fillText(content.stat.label.toUpperCase(), pillX + 28 * u + valueW + gap, y + pillH / 2 + 2 * u);
    ctx.textAlign = col.align;
    y += pillH + 22 * u;
  }

  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  for (const line of content.lines) {
    fitFont(ctx, line, 500, 30 * u, 22 * u, col.width);
    ctx.fillText(ellipsize(ctx, line, col.width), col.x, y + 15 * u);
    y += 30 * u + 12 * u;
  }
  return y;
}

// Height drawDetails takes, to centre the block.
function detailsHeight(content: AwardBannerContent, u: number) {
  return (
    84 * u +
    14 * u +
    (content.subtitle ? 56 * u : 0) +
    (content.stat ? 94 * u : 0) +
    content.lines.length * 42 * u
  );
}

// The tournament's logo in a white ring, its name and its line.
function drawTournamentHead(ctx: Ctx, t: BannerTournament, logo: HTMLImageElement | null, col: Column, y: number, u: number, logoR: number) {
  const logoX = col.align === "center" ? col.x : col.x + logoR;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(logoX, y + logoR, logoR + 5 * u, 0, Math.PI * 2);
  ctx.fill();
  if (logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoX, y + logoR, logoR, 0, Math.PI * 2);
    ctx.clip();
    drawCover(ctx, logo, logoX - logoR, y, logoR * 2, logoR * 2);
    ctx.restore();
  }
  y += logoR * 2 + 26 * u;

  ctx.textBaseline = "middle";
  ctx.textAlign = col.align;
  ctx.fillStyle = "#ffffff";
  const title = t.name.toUpperCase();
  const size = fitFont(ctx, title, 800, 46 * u, 28 * u, col.width);
  ctx.fillText(ellipsize(ctx, title, col.width), col.x, y + size / 2);
  y += size + 10 * u;
  if (t.line) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    fitFont(ctx, t.line, 500, 26 * u, 20 * u, col.width);
    ctx.fillText(ellipsize(ctx, t.line, col.width), col.x, y + 13 * u);
    y += 26 * u;
  }
  return y;
}

// The small RunMitra logo (its name is part of it) centred at the foot.
function drawBrand(ctx: Ctx, brand: HTMLImageElement | null, cx: number, bottom: number, u: number) {
  const h = 44 * u;
  const w = h * BRAND_RATIO;
  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  ctx.fillRect(cx - w / 2, bottom - h - 26 * u, w, Math.max(1, 2 * u));
  if (brand) {
    ctx.drawImage(brand, cx - w / 2, bottom - h, w, h);
    return;
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${Math.round(34 * u)}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("RunMitra", cx, bottom - h / 2);
}

export async function drawAwardBanner(t: BannerTournament, content: AwardBannerContent, ratio: BannerRatio) {
  await loadCardFonts();
  const [logo, brand, picture] = await Promise.all([
    cachedImage(t.logoUrl),
    cachedImage("/logo.svg"),
    content.pictureUrl ? cachedImage(content.pictureUrl) : null,
  ]);
  const { canvas, ctx, w, h } = bannerCanvas(ratio);
  const medal = content.medal === "silver" ? SILVER : GOLD;
  const seed = `${content.award}|${content.name}`;
  // Sizes are for a 1080-wide square; taller shapes have room to go bigger.
  const tall = h / w;
  const u = (Math.min(w, h) / 1080) * (1 + Math.min(0.2, Math.max(0, (tall - 1) * 0.27)));
  // The square has the least height: tighter spacing there.
  const compact = tall < 1.12;
  const pad = (compact ? 48 : 64) * u;
  const footH = (compact ? 88 : 110) * u;

  if (w > h) {
    // The picture on the left, everything else on the right.
    const heroR = Math.min(h * 0.3, w * 0.17);
    const heroX = w * 0.27;
    const heroY = h / 2 - 10 * u;
    drawBackdrop(ctx, w, h, heroX, heroY, heroR, medal, seed);
    drawHero(ctx, picture, content.name, heroX, heroY, heroR, medal);
    const col: Column = { x: w * 0.5, align: "left", width: w * 0.5 - pad * 1.5 };
    let y = drawTournamentHead(ctx, t, logo, col, pad, u, 44 * u) + 56 * u;
    drawAward(ctx, content.award, col, y + 30 * u, 58 * u, medal);
    y += 60 * u + 44 * u;
    // The rest centred in what's left above the foot.
    const room = h - footH - pad - y;
    drawDetails(ctx, content, col, y + Math.max(0, (room - detailsHeight(content, u)) / 2), u, medal);
    drawBrand(ctx, brand, w / 2, h - pad * 0.7, u);
    return bannerBlob(canvas);
  }

  // Stacked: the tournament, the award, the picture, the details, the foot.
  const col: Column = { x: w / 2, align: "center", width: w - pad * 2 };
  const logoR = (compact ? 42 : 52) * u;
  const gap = (compact ? 22 : 40) * u;
  const headH = 2 * logoR + 26 * u + 46 * u + 10 * u + (t.line ? 26 * u : 0);
  const awardH = 70 * u;
  const detailsH = detailsHeight(content, u);
  const free = h - pad * 2 - footH - headH - awardH - detailsH - gap * 4;
  // The picture takes what's left, within reason; spare room goes around it.
  const heroR = Math.max(80 * u, Math.min(free / 2 - 16 * u, w * 0.32));
  const spare = Math.max(0, free - heroR * 2 - 32 * u);
  let y = pad + spare * 0.15;
  const heroY = y + headH + gap + awardH + gap + spare * 0.35 + heroR + 16 * u;
  drawBackdrop(ctx, w, h, w / 2, heroY, heroR, medal, seed);

  y = drawTournamentHead(ctx, t, logo, col, y, u, logoR) + gap;
  drawAward(ctx, content.award, col, y + awardH / 2, 64 * u, medal);
  drawHero(ctx, picture, content.name, w / 2, heroY, heroR, medal);
  y = heroY + heroR + 16 * u + gap + spare * 0.2;
  drawDetails(ctx, content, col, y, u, medal);
  drawBrand(ctx, brand, w / 2, h - pad, u);
  return bannerBlob(canvas);
}
