import { avatarColorFor } from "../avatarColor";
import { drawCover, loadCardFonts } from "./brandedCard";
import { ellipsize, fitFont, FONT, loadImage } from "./shareCard";
import { artOf, badgeUrlOf, trophyUrlOf, type AwardArt } from "./awardBadges";

// A tournament's award banner (MVP, best batter, champions...): the winner's
// photo fills the card, the tournament small at the top, and over a dark fade
// at the bottom the award on a ribbon, the name large, their figures and a
// small RunMitra logo. Without a photo, initials in a ringed circle on the
// rayed backdrop. Drawn at the shape the viewer picks.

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
  // Runners-up are in silver, third place in bronze, everyone else in gold.
  medal: "gold" | "silver" | "bronze";
  // A custom award's picture (else the award's own, by its name). A badge
  // says its own award, which isn't a custom one's, so a custom award's
  // banner goes without it.
  art?: AwardArt;
}

export interface BannerTournament {
  name: string;
  logoUrl: string;
  // Season or place, under the name.
  line: string | null;
}

export const GOLD = { main: "#ffc400", soft: "#ffe08a", glow: "rgba(255, 196, 0, 0.32)" };
export const SILVER = { main: "#d9dee6", soft: "#f1f4f8", glow: "rgba(217, 222, 230, 0.26)" };
export const BRONZE = { main: "#d98c4a", soft: "#f3c9a0", glow: "rgba(217, 140, 74, 0.3)" };
const MEDALS = { gold: GOLD, silver: SILVER, bronze: BRONZE };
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

// The gold trophy in bronze: its colour swapped for bronze's, keeping its
// light and shade, then a little darker.
const bronzes = new Map<HTMLImageElement, HTMLCanvasElement>();
function bronzeOf(gold: HTMLImageElement) {
  let bronze = bronzes.get(gold);
  if (bronze) return bronze;
  bronze = document.createElement("canvas");
  bronze.width = gold.naturalWidth || gold.width;
  bronze.height = gold.naturalHeight || gold.height;
  const ctx = bronze.getContext("2d")!;
  const { width: w, height: h } = bronze;
  ctx.drawImage(gold, 0, 0, w, h);
  ctx.globalCompositeOperation = "color";
  ctx.fillStyle = "#b5652a";
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "#e0b89a";
  ctx.fillRect(0, 0, w, h);
  // Only where the trophy is.
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(gold, 0, 0, w, h);
  bronzes.set(gold, bronze);
  return bronze;
}

// The award's trophy, if it has one (awardBadges.ts).
export async function trophyFor(art: AwardArt): Promise<HTMLImageElement | HTMLCanvasElement | null> {
  const url = trophyUrlOf(art);
  const trophy = url ? await cachedImage(url) : null;
  return trophy && art === "bronze" ? bronzeOf(trophy) : trophy;
}

// The same scatter of confetti every time for the same banner.
export function seeded(text: string) {
  let seed = 0;
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

// The deep red-to-graphite backdrop, rays from behind the picture, a glow and
// confetti.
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

// An award's badge or trophy (awardBadges.ts) as large as fits w × h round
// (cx, cy), glowing in the medal's colour.
function drawBadge(ctx: Ctx, badge: HTMLImageElement | HTMLCanvasElement, cx: number, cy: number, w: number, h: number, medal: Medal) {
  const scale = Math.min(w / badge.width, h / badge.height);
  const bw = badge.width * scale;
  const bh = badge.height * scale;
  ctx.save();
  ctx.shadowColor = medal.glow;
  ctx.shadowBlur = bh * 0.12;
  ctx.drawImage(badge, cx - bw / 2, cy - bh / 2, bw, bh);
  ctx.restore();
}

// The trophy as large as fits w × h round (cx, cy), with the team's logo, if
// it has one, in a ring over its lower right corner (the trophy moved left
// to make room).
function drawTrophyAndLogo(
  ctx: Ctx,
  trophy: HTMLImageElement | HTMLCanvasElement,
  logo: HTMLImageElement | null,
  name: string,
  cx: number,
  cy: number,
  w: number,
  h: number,
  medal: Medal,
) {
  if (!logo) return drawBadge(ctx, trophy, cx, cy, w, h, medal);
  // The two together are about 0.7 times as wide as the trophy is tall.
  const th = Math.min(h * 0.96, w / 0.72);
  const tw = (th * trophy.width) / trophy.height;
  const x = cx - tw * 0.2;
  drawBadge(ctx, trophy, x, cy, tw, th, medal);
  const r = th * 0.17;
  drawHero(ctx, logo, name, x + tw * 0.5, cy + th / 2 - r * 1.05, r, medal);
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

// Text with letter spacing, the way canvas doesn't do it everywhere. Trophy
// labels use it too.
export function spaced(ctx: Ctx, text: string, x: number, y: number, spacing: number, align: "left" | "center") {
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

// A deeper shade of the medal, for the ribbon's folds and the badge's star.
const deepOf = (medal: Medal) => (medal === SILVER ? "#8d96a3" : medal === BRONZE ? "#7c461c" : "#a87400");

// A ribbon's height, with its tails, for each pixel of its font size.
const RIBBON_H = 1.5 * 1.24;

// The award, the banner's headline: dark capitals on a medal-coloured ribbon
// with notched tails tucked behind it. Returns the ribbon's height.
function drawAward(ctx: Ctx, award: string, col: Column, y: number, size: number, medal: Medal) {
  const text = award.toUpperCase();
  const spacing = size * 0.08;
  const fitted = fitFont(ctx, text, 800, size, Math.round(size * 0.5), col.width * 0.7);
  const chars = [...text];
  const textW = chars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0) + spacing * (chars.length - 1);
  const bandH = fitted * 1.5;
  const bandW = textW + fitted * 1.3;
  const tailW = fitted * 0.9;
  const drop = bandH * 0.24;
  const tails = col.align === "center" ? 2 : 1;
  // Left-aligned ribbons start at the column, with one tail on the right.
  const x0 = col.align === "center" ? col.x - bandW / 2 : col.x;
  const x1 = x0 + bandW;
  const top = y - bandH / 2;
  const deep = deepOf(medal);

  ctx.save();
  // Tails, behind the band: a notch cut in the outer end, a dark fold where they tuck in.
  const tail = (inner: number, dir: 1 | -1) => {
    const outer = inner + dir * tailW;
    const tTop = top + drop;
    const tBot = top + bandH + drop;
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.moveTo(inner, tTop);
    ctx.lineTo(outer, tTop);
    ctx.lineTo(outer - dir * tailW * 0.32, (tTop + tBot) / 2);
    ctx.lineTo(outer, tBot);
    ctx.lineTo(inner, tBot);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.moveTo(inner, top + bandH);
    ctx.lineTo(inner + dir * tailW * 0.32, top + bandH);
    ctx.lineTo(inner + dir * tailW * 0.32, tBot);
    ctx.closePath();
    ctx.fill();
  };
  if (tails === 2) tail(x0 + tailW * 0.32, -1);
  tail(x1 - tailW * 0.32, 1);

  // The band, with a glow and a bright edge along the top.
  ctx.shadowColor = medal.glow;
  ctx.shadowBlur = fitted * 0.8;
  const band = ctx.createLinearGradient(0, top, 0, top + bandH);
  band.addColorStop(0, medal.soft);
  band.addColorStop(0.55, medal.main);
  band.addColorStop(1, deep);
  ctx.fillStyle = band;
  ctx.fillRect(x0, top, bandW, bandH);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.fillRect(x0, top + bandH * 0.06, bandW, Math.max(1, bandH * 0.035));
  ctx.restore();

  ctx.textBaseline = "middle";
  ctx.fillStyle = "#1b1c20";
  ctx.font = `800 ${fitted}px ${FONT}`;
  spaced(ctx, text, x0 + bandW / 2, y + fitted * 0.04, spacing, "center");
  return bandH + drop;
}

// Around the banner's picture: a thin outer ring, and a medal badge with a
// star sitting on the bottom of the circle.
function drawHeroRing(ctx: Ctx, cx: number, cy: number, r: number, medal: Medal) {
  ctx.save();
  ctx.strokeStyle = medal.main;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = Math.max(2, r * 0.018);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.2;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawStarBadge(ctx: Ctx, cx: number, cy: number, r: number, medal: Medal) {
  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rim.addColorStop(0, medal.soft);
  rim.addColorStop(0.5, medal.main);
  rim.addColorStop(1, deepOf(medal));
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
  ctx.shadowBlur = r * 0.5;
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
  ctx.stroke();
  // Five-pointed star.
  ctx.fillStyle = "#1b1c20";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r * 0.56 : r * 0.23;
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr + r * 0.03;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// Sizes in drawDetails, shared with detailsHeight. The name's largest size
// (nameMax) depends on the shape: the square keeps it smaller so the picture
// can stay big.
const NAME_GAP = 18;
const UNDERLINE = 10;
const UNDERLINE_GAP = 26;

// The name large with a short medal-coloured bar under it, then the
// subtitle, the stat pill and the lines, from `y` down; returns where it
// ended.
function drawDetails(ctx: Ctx, content: AwardBannerContent, col: Column, y: number, u: number, medal: Medal, nameMax: number) {
  ctx.textBaseline = "middle";
  ctx.textAlign = col.align;
  const name = content.name.toUpperCase();
  const nameSize = fitFont(ctx, name, 800, nameMax * u, 52 * u, col.width);
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 24 * u;
  ctx.shadowOffsetY = 6 * u;
  // Centred in the room kept for the largest size.
  ctx.fillText(ellipsize(ctx, name, col.width), col.x, y + (nameMax * u) / 2);
  ctx.restore();
  y += nameMax * u + NAME_GAP * u - (nameMax * u - nameSize) / 2;

  const barW = 140 * u;
  const bar = ctx.createLinearGradient(col.x - barW / 2, 0, col.x + barW / 2, 0);
  bar.addColorStop(0, medal.soft);
  bar.addColorStop(1, medal.main);
  ctx.fillStyle = bar;
  ctx.beginPath();
  ctx.roundRect(col.align === "center" ? col.x - barW / 2 : col.x, y, barW, UNDERLINE * u, (UNDERLINE * u) / 2);
  ctx.fill();
  y += UNDERLINE * u + UNDERLINE_GAP * u + (nameMax * u - nameSize) / 2;

  if (content.subtitle) {
    ctx.fillStyle = medal.soft;
    fitFont(ctx, content.subtitle, 600, 36 * u, 24 * u, col.width);
    ctx.fillText(ellipsize(ctx, content.subtitle, col.width), col.x, y + 18 * u);
    y += 36 * u + 22 * u;
  }

  if (content.stat) {
    const valueFont = `800 ${Math.round(42 * u)}px ${FONT}`;
    const labelFont = `700 ${Math.round(24 * u)}px ${FONT}`;
    ctx.font = valueFont;
    const valueW = ctx.measureText(content.stat.value).width;
    ctx.font = labelFont;
    const labelW = ctx.measureText(content.stat.label.toUpperCase()).width;
    const gap = 14 * u;
    const pillH = 66 * u;
    const pillW = valueW + gap + labelW + 52 * u;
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
    ctx.fillText(content.stat.value, pillX + 26 * u, y + pillH / 2 + 2 * u);
    ctx.font = labelFont;
    ctx.fillText(content.stat.label.toUpperCase(), pillX + 26 * u + valueW + gap, y + pillH / 2 + 2 * u);
    ctx.textAlign = col.align;
    y += pillH + 20 * u;
  }

  ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
  for (const line of content.lines) {
    fitFont(ctx, line, 500, 28 * u, 20 * u, col.width);
    ctx.fillText(ellipsize(ctx, line, col.width), col.x, y + 14 * u);
    y += 28 * u + 12 * u;
  }
  return y;
}

// Height drawDetails takes, to centre the block.
function detailsHeight(content: AwardBannerContent, u: number, nameMax: number) {
  return (
    (nameMax + NAME_GAP + UNDERLINE + UNDERLINE_GAP) * u +
    (content.subtitle ? 58 * u : 0) +
    (content.stat ? 86 * u : 0) +
    content.lines.length * 40 * u
  );
}

// The tournament kept small so the winner stands out: its logo in a white
// ring beside its name and line, on one row.
function drawTournamentHead(ctx: Ctx, t: BannerTournament, logo: HTMLImageElement | null, col: Column, y: number, u: number, logoR: number) {
  const gap = 20 * u;
  const textW = col.width - logoR * 2 - gap;
  const title = t.name.toUpperCase();
  const titleSize = fitFont(ctx, title, 800, 34 * u, 22 * u, textW);
  const titleText = ellipsize(ctx, title, textW);
  const titleW = ctx.measureText(titleText).width;
  let lineText = "";
  let lineW = 0;
  if (t.line) {
    fitFont(ctx, t.line, 500, 24 * u, 18 * u, textW);
    lineText = ellipsize(ctx, t.line, textW);
    lineW = ctx.measureText(lineText).width;
  }
  const rowW = logoR * 2 + gap + Math.max(titleW, lineW);
  const left = col.align === "center" ? col.x - rowW / 2 : col.x;
  const cy = y + logoR;

  // A shadow under the logo's white ring and the text, so neither melts into
  // a light photo behind them.
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
  ctx.shadowBlur = 14 * u;
  ctx.shadowOffsetY = 2 * u;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(left + logoR, cy, logoR + 4 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(left + logoR, cy, logoR, 0, Math.PI * 2);
    ctx.clip();
    drawCover(ctx, logo, left, y, logoR * 2, logoR * 2);
    ctx.restore();
  }

  const textX = left + logoR * 2 + gap;
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
  ctx.shadowBlur = 10 * u;
  ctx.shadowOffsetY = 2 * u;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${titleSize}px ${FONT}`;
  ctx.fillText(titleText, textX, lineText ? cy - 15 * u : cy);
  if (lineText) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    fitFont(ctx, t.line!, 500, 24 * u, 18 * u, textW);
    ctx.fillText(lineText, textX, cy + 19 * u);
  }
  ctx.restore();
  return y + logoR * 2 + 4 * u;
}

// The small RunMitra logo (its name is part of it) centred at the foot.
function drawBrand(ctx: Ctx, brand: HTMLImageElement | null, cx: number, bottom: number, u: number) {
  const h = 40 * u;
  const w = h * BRAND_RATIO;
  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  ctx.fillRect(cx - w / 2, bottom - h - 24 * u, w, Math.max(1, 2 * u));
  if (brand) {
    ctx.drawImage(brand, cx - w / 2, bottom - h, w, h);
    return;
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${Math.round(32 * u)}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("RunMitra", cx, bottom - h / 2);
}

// The deep red-graphite the text sits on, at a given strength.
const shade = (alpha: number) => `rgba(16, 7, 9, ${alpha})`;

// A thin medal-coloured frame just inside the edge.
function drawFrame(ctx: Ctx, w: number, h: number, u: number, medal: Medal) {
  const inset = 22 * u;
  ctx.save();
  ctx.strokeStyle = medal.main;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = Math.max(2, 4 * u);
  ctx.beginPath();
  ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, 18 * u);
  ctx.stroke();
  ctx.restore();
}

export async function drawAwardBanner(t: BannerTournament, content: AwardBannerContent, ratio: BannerRatio) {
  await loadCardFonts();
  const [logo, brand, picture] = await Promise.all([
    cachedImage(t.logoUrl),
    cachedImage("/logo.svg"),
    content.pictureUrl ? cachedImage(content.pictureUrl) : null,
  ]);
  // Without a photo, the award's badge if it has one, which says the award
  // itself: then the award's ribbon is left out. The champions, runners-up
  // and third place get their trophy, under the ribbon, and the picture (the
  // team's logo) goes at its corner instead of filling the banner. A
  // memento has the tournament's logo in the ring instead.
  const art = content.art ?? artOf(content.award);
  const memento = art === "memento";
  const badgeUrl = picture || memento || content.art ? null : badgeUrlOf(art);
  const badge = badgeUrl ? await cachedImage(badgeUrl) : null;
  const trophy = badge || memento ? null : await trophyFor(art);
  const teamLogo = trophy ? picture : null;
  const cover = trophy || memento ? null : picture;
  const ringed = memento ? logo : null;
  const { canvas, ctx, w, h } = bannerCanvas(ratio);
  const medal = MEDALS[content.medal];
  const seed = `${content.award}|${content.name}`;
  // Sizes are for a 1080-wide square; taller shapes have room to go bigger.
  const tall = h / w;
  const u = (Math.min(w, h) / 1080) * (1 + Math.min(0.2, Math.max(0, (tall - 1) * 0.27)));
  const compact = tall < 1.12;
  const pad = (compact ? 60 : 76) * u;
  const footH = (compact ? 84 : 104) * u;
  const logoR = (compact ? 30 : 36) * u;
  const nameMax = w > h ? 112 : compact ? 104 : 132;
  const awardSize = (w > h ? 60 : compact ? 58 : 68) * u;
  const awardH = awardSize * RIBBON_H;
  const awardRoom = (gap: number) => (badge ? 0 : awardH + gap * u);

  if (w > h) {
    // The picture fills the left part and fades into the dark right, where
    // the text goes.
    const split = w * 0.58;
    ctx.fillStyle = shade(1);
    ctx.fillRect(0, 0, w, h);
    if (cover) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, split, h);
      ctx.clip();
      drawCover(ctx, cover, 0, 0, split, h, 0.25);
      ctx.restore();
      const fade = ctx.createLinearGradient(split * 0.62, 0, split, 0);
      fade.addColorStop(0, shade(0));
      fade.addColorStop(1, shade(1));
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, split + 1, h);
      const foot = ctx.createLinearGradient(0, h * 0.7, 0, h);
      foot.addColorStop(0, shade(0));
      foot.addColorStop(1, shade(0.7));
      ctx.fillStyle = foot;
      ctx.fillRect(0, 0, split, h);
    } else {
      const heroR = Math.min(h * 0.3, w * 0.17);
      drawBackdrop(ctx, w, h, w * 0.27, h / 2, heroR, medal, seed);
      if (trophy) drawTrophyAndLogo(ctx, trophy, teamLogo, content.name, w * 0.27, h / 2, w * 0.46, h * 0.82, medal);
      else if (badge) drawBadge(ctx, badge, w * 0.27, h / 2, w * 0.46, h * 0.82, medal);
      else {
        drawHeroRing(ctx, w * 0.27, h / 2, heroR, medal);
        drawHero(ctx, ringed, content.name, w * 0.27, h / 2, heroR, medal);
      }
    }
    drawFrame(ctx, w, h, u, medal);
    const col: Column = { x: w * 0.54, align: "left", width: w * 0.46 - pad };
    drawTournamentHead(ctx, t, logo, col, pad, u, logoR);
    const top = pad + logoR * 2 + 40 * u;
    const block = awardRoom(30) + detailsHeight(content, u, nameMax);
    let y = top + Math.max(0, (h - footH - pad - top - block) / 2);
    if (!badge) drawAward(ctx, content.award, col, y + (awardSize * 1.5) / 2, awardSize, medal);
    y += awardRoom(30);
    drawDetails(ctx, content, col, y, u, medal, nameMax);
    drawBrand(ctx, brand, col.x + 120 * u, h - pad * 0.8, u);
    return bannerBlob(canvas);
  }

  // Stacked: the picture fills the card; the tournament at the top; the
  // award, the name and the figures over a dark fade at the bottom.
  const col: Column = { x: w / 2, align: "center", width: w - pad * 2 };
  const detailsH = detailsHeight(content, u, nameMax);
  const blockH = awardRoom(24) + detailsH;
  const blockTop = h - pad - footH - blockH;
  const headBottom = pad + logoR * 2 + 4 * u;

  if (cover) {
    ctx.fillStyle = shade(1);
    ctx.fillRect(0, 0, w, h);
    // The picture fills down to just under the text, faces near the top.
    const picH = Math.max(h * 0.55, blockTop + awardH);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, picH);
    ctx.clip();
    drawCover(ctx, cover, 0, 0, w, picH, 0.2);
    ctx.restore();
    // Dark enough by the award that the name always reads.
    const fadeEnd = blockTop + awardH;
    const fade = ctx.createLinearGradient(0, blockTop - h * 0.2, 0, fadeEnd);
    fade.addColorStop(0, shade(0));
    fade.addColorStop(0.5, shade(0.6));
    fade.addColorStop(0.85, shade(0.9));
    fade.addColorStop(1, shade(0.96));
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, fadeEnd);
    ctx.fillStyle = shade(0.96);
    ctx.fillRect(0, fadeEnd - 1, w, h);
    // A dark band at the top so the tournament name reads on any photo: dark
    // all the way down the logo row, then fading out under it.
    const headEnd = headBottom + 140 * u;
    const head = ctx.createLinearGradient(0, 0, 0, headEnd);
    head.addColorStop(0, "rgba(0, 0, 0, 0.82)");
    head.addColorStop(headBottom / headEnd, "rgba(0, 0, 0, 0.62)");
    head.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = head;
    ctx.fillRect(0, 0, w, headEnd);
    // A soft medal glow rising behind the text.
    const glowY = blockTop + blockH * 0.45;
    const glow = ctx.createRadialGradient(w / 2, glowY, 0, w / 2, glowY, w * 0.6);
    glow.addColorStop(0, medal.glow);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else {
    // No picture filling the card: the backdrop with the award's trophy (and
    // the team's logo) or badge, else initials in a ringed circle, filling
    // the space between the tournament and the text.
    const room = blockTop - headBottom;
    const heroR = Math.max(80 * u, Math.min(room / 2.6, w * 0.34));
    const heroY = headBottom + room / 2;
    drawBackdrop(ctx, w, h, w / 2, heroY, heroR, medal, seed);
    if (trophy) drawTrophyAndLogo(ctx, trophy, teamLogo, content.name, w / 2, heroY, w * 0.8, room * 0.96, medal);
    else if (badge) drawBadge(ctx, badge, w / 2, heroY, w * 0.8, room * 0.96, medal);
    else {
      drawHeroRing(ctx, w / 2, heroY, heroR, medal);
      drawHero(ctx, ringed, content.name, w / 2, heroY, heroR, medal);
      drawStarBadge(ctx, w / 2, heroY + heroR * 1.07, heroR * 0.15, medal);
    }
  }

  drawFrame(ctx, w, h, u, medal);
  drawTournamentHead(ctx, t, logo, col, pad, u, logoR);
  if (!badge) drawAward(ctx, content.award, col, blockTop + (awardSize * 1.5) / 2, awardSize, medal);
  drawDetails(ctx, content, col, blockTop + awardRoom(24), u, medal, nameMax);
  drawBrand(ctx, brand, w / 2, h - pad, u);
  return bannerBlob(canvas);
}
