import { drawCover, loadCardFonts } from "./brandedCard";
import { bannerBlob, bannerCanvas, cachedImage, drawBackdrop, drawHero, GOLD, SILVER, type BannerRatio, type Medal } from "./awardBanner";
import { ellipsize, fitFont, FONT } from "./shareCard";

// A label to print and stick on a trophy: the tournament's logo and name,
// the award, and (if wanted) the winner's photo or logo and name, with a
// small RunMitra mark. Drawn on the banners' backdrop, at the same shapes
// (BANNER_RATIOS).

export interface TrophyLabel {
  tournament: string;
  logoUrl: string;
  // "MVP", "Champions".
  award: string;
  winner: string | null;
  // The winner's photo (a player) or logo (a team), drawn large under the
  // award when `withPicture`; their initials when there's none.
  pictureUrl: string | null;
  withPicture: boolean;
  // Season or year.
  line: string | null;
  // Runners-up are in silver, everyone else in gold.
  medal: "gold" | "silver";
}

interface Palette {
  gold: string;
  goldLight: string;
  text: string;
  muted: string;
}

const paletteOf = (medal: Medal): Palette => ({
  gold: medal.main,
  goldLight: medal.soft,
  text: "#ffffff",
  muted: "rgba(255, 255, 255, 0.7)",
});

type Ctx = CanvasRenderingContext2D;

function goldStroke(ctx: Ctx, p: Palette, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, p.goldLight);
  g.addColorStop(0.5, p.gold);
  g.addColorStop(1, p.goldLight);
  return g;
}

function drawLogo(ctx: Ctx, logo: HTMLImageElement | null, cx: number, cy: number, r: number, p: Palette) {
  ctx.fillStyle = goldStroke(ctx, p, cx - r, cy - r, cx + r, cy + r);
  ctx.beginPath();
  ctx.arc(cx, cy, r + r * 0.08, 0, Math.PI * 2);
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

// A short gold rule with a diamond in the middle.
function drawRule(ctx: Ctx, cx: number, y: number, width: number, p: Palette, scale: number) {
  ctx.fillStyle = p.gold;
  const d = 12 * scale;
  ctx.fillRect(cx - width / 2, y - 2 * scale, width / 2 - d * 1.6, 4 * scale);
  ctx.fillRect(cx + d * 1.6, y - 2 * scale, width / 2 - d * 1.6, 4 * scale);
  ctx.beginPath();
  ctx.moveTo(cx, y - d);
  ctx.lineTo(cx + d, y);
  ctx.lineTo(cx, y + d);
  ctx.lineTo(cx - d, y);
  ctx.closePath();
  ctx.fill();
}

// The small RunMitra mark and name, centred on (cx, cy).
function drawBrand(ctx: Ctx, mark: HTMLImageElement | null, cx: number, cy: number, size: number, p: Palette) {
  ctx.font = `800 ${Math.round(size * 0.78)}px ${FONT}`;
  const textW = ctx.measureText("RunMitra").width;
  const gap = size * 0.3;
  let x = cx - ((mark ? size + gap : 0) + textW) / 2;
  if (mark) {
    ctx.drawImage(mark, x, cy - size / 2, size, size);
    x += size + gap;
  }
  ctx.fillStyle = p.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("RunMitra", x, cy + size * 0.04);
}

// The heights of the label's lines, top to bottom, at scale `u`: logo,
// tournament, season, rule, award, picture, winner, RunMitra. The
// tournament's logo and name and the award lead; the winner comes smaller.
function stackHeights(label: TrophyLabel, picture: boolean, u: number) {
  const logoR = 150 * u;
  const heroR = 140 * u;
  return {
    logoR,
    heroR,
    heights: [
      logoR * 2 + 44 * u,
      104 * u,
      label.line ? 58 * u : 0,
      70 * u,
      196 * u,
      picture ? heroR * 2 + 44 * u : 0,
      label.winner ? 92 * u : 0,
      84 * u,
    ],
  };
}

function drawRect(
  ctx: Ctx,
  label: TrophyLabel,
  images: { logo: HTMLImageElement | null; mark: HTMLImageElement | null; picture: HTMLImageElement | null },
  w: number,
  h: number,
) {
  const medal = label.medal === "silver" ? SILVER : GOLD;
  const p = paletteOf(medal);
  const withPicture = label.withPicture && label.winner !== null;
  // The frame scales with the label; the stack inside it grows to fill
  // about two thirds of its height, as far as its width allows.
  const f = Math.min(w, h) / 1500;
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const natural = sum(stackHeights(label, withPicture, 1).heights);
  const u = Math.min((h * (withPicture ? 0.84 : 0.72)) / natural, (w / 1080) * 1.5);
  const { logoR, heroR, heights } = stackHeights(label, withPicture, u);
  const stackPx = sum(heights);
  let y = (h - stackPx) / 2;
  const cx = w / 2;
  const heroY = y + sum(heights.slice(0, 5)) + heroR + 12 * u;

  // The banners' backdrop: its rays and glow from the picture, else from the
  // middle of the text (confetti kept off it).
  const seed = `${label.award}|${label.tournament}`;
  if (withPicture) drawBackdrop(ctx, w, h, cx, heroY, heroR, medal, seed);
  else drawBackdrop(ctx, w, h, cx, h / 2, Math.min(w * 0.3, stackPx * 0.38), medal, seed);

  // A double frame with diamonds at the corners.
  ctx.strokeStyle = goldStroke(ctx, p, 0, 0, w, h);
  ctx.lineWidth = 18 * f;
  ctx.strokeRect(30 * f, 30 * f, w - 60 * f, h - 60 * f);
  ctx.lineWidth = 4 * f;
  const inset = 70 * f;
  ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  ctx.fillStyle = p.gold;
  for (const [x, cornerY] of [
    [inset, inset],
    [w - inset, inset],
    [inset, h - inset],
    [w - inset, h - inset],
  ]) {
    const d = 18 * f;
    ctx.beginPath();
    ctx.moveTo(x, cornerY - d);
    ctx.lineTo(x + d, cornerY);
    ctx.lineTo(x, cornerY + d);
    ctx.lineTo(x - d, cornerY);
    ctx.closePath();
    ctx.fill();
  }

  const width = w - inset * 2 - 120 * f;
  drawLogo(ctx, images.logo, cx, y + logoR, logoR, p);
  y += heights[0];

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = p.text;
  const title = label.tournament.toUpperCase();
  fitFont(ctx, title, 800, 100 * u, 44 * u, width);
  ctx.fillText(ellipsize(ctx, title, width), cx, y + 50 * u);
  y += heights[1];
  if (label.line) {
    ctx.fillStyle = p.goldLight;
    fitFont(ctx, label.line.toUpperCase(), 700, 44 * u, 28 * u, width);
    ctx.fillText(ellipsize(ctx, label.line.toUpperCase(), width), cx, y + 28 * u);
  }
  y += heights[2];
  drawRule(ctx, cx, y + 35 * u, Math.min(width, 700 * u), p, u);
  y += heights[3];

  ctx.fillStyle = p.gold;
  const award = label.award.toUpperCase();
  fitFont(ctx, award, 800, 190 * u, 56 * u, width);
  ctx.fillText(ellipsize(ctx, award, width), cx, y + 98 * u);
  y += heights[4];
  if (withPicture) {
    drawHero(ctx, images.picture, label.winner ?? "", cx, heroY, heroR, medal);
    y += heights[5];
  }
  if (label.winner) {
    ctx.fillStyle = p.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitFont(ctx, label.winner, 700, 68 * u, 30 * u, width);
    ctx.fillText(ellipsize(ctx, label.winner, width), cx, y + 46 * u);
    y += heights[6];
  }
  drawBrand(ctx, images.mark, cx, y + 48 * u, 48 * u, p);
}

export async function drawTrophyLabel(label: TrophyLabel, ratio: BannerRatio) {
  await loadCardFonts();
  const showPicture = label.withPicture && label.winner !== null && label.pictureUrl;
  const [logo, mark, picture] = await Promise.all([
    cachedImage(label.logoUrl),
    cachedImage("/logo-mark.svg"),
    showPicture ? cachedImage(label.pictureUrl!) : null,
  ]);
  const { canvas, ctx, w, h } = bannerCanvas(ratio);
  drawRect(ctx, label, { logo, mark, picture }, w, h);
  return bannerBlob(canvas);
}
