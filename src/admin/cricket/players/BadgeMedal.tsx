import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { BadgeFigure } from "./BadgeFigure";

// RunMitra's badge medal, drawn as one SVG: a coin-edged rim in its metal
// (bronze up to diamond), a graphite band carrying "RUNMITRA" over the top
// and the badge's category under it, and a face in the category's colour
// with light rays and the badge's player (a Heroes picture) under the number. The
// biggest (the viewer's) hangs on red and gold ribbon tails too.

export type MedalSize = "xs" | "sm" | "md" | "lg" | "xl";
const SIZE: Record<MedalSize, number> = {
  xs: 40,
  sm: 58,
  md: 68,
  lg: 104,
  xl: 148,
};

// The metal's rim: light and dark bands, so it catches the light.
const METAL_STOPS: Record<string, string[]> = {
  bronze: ["#6e3b17", "#e6a46a", "#8b5a2b", "#f5c79a", "#6e3b17"],
  silver: ["#7d8792", "#f3f6f9", "#98a2ad", "#ffffff", "#7d8792"],
  gold: ["#94630c", "#ffe08a", "#b8860b", "#fff3c4", "#94630c"],
  platinum: ["#357080", "#dff6fa", "#69aebd", "#ffffff", "#357080"],
  diamond: ["#4433bb", "#e6e0ff", "#8a78f5", "#ffffff", "#4433bb"],
  locked: ["#a9b0b8", "#e3e7eb", "#b4bbc3", "#eef1f4", "#a9b0b8"],
};

// Each category's face: its light and deep colour, the figure's colour, and
// the player picture's: its body in a dark shade of the face and its fine
// lines in a pale tint (gold with dark lines on the graphite one).
export const THEMES: Record<string, { light: string; deep: string; ink: string; body: string; line: string }> = {
  runs: { light: "#e8453d", deep: "#8e1414", ink: "#ffffff", body: "#4a0808", line: "#ffd9d4" },
  fours: { light: "#3a8ef0", deep: "#163f86", ink: "#ffffff", body: "#0a2250", line: "#d8e9ff" },
  sixes: { light: "#a057d0", deep: "#45195f", ink: "#ffffff", body: "#260b38", line: "#efdcff" },
  wickets: { light: "#25b06f", deep: "#0b5233", ink: "#ffffff", body: "#04301c", line: "#d4f6e4" },
  fielding: { light: "#17b2b4", deep: "#065857", ink: "#ffffff", body: "#023432", line: "#d0f7f6" },
  matches: { light: "#f39233", deep: "#9a4508", ink: "#ffffff", body: "#522402", line: "#ffe6cc" },
  // The app's own colours: graphite with gold.
  honours: { light: "#3a3b42", deep: "#101114", ink: "#f3c75f", body: "#f3c75f", line: "#3a2a05" },
};

// An SVG filter recolouring a Heroes picture (black body, white lines) to
// `body` and `line`: each channel mapped straight from black to white.
function ToneFilter({ id, body, line }: { id: string; body: string; line: string }) {
  const channel = (hex: string, at: number) => (parseInt(hex.slice(1 + at * 2, 3 + at * 2), 16) / 255).toFixed(3);
  const table = (at: number) => `${channel(body, at)} ${channel(line, at)}`;
  return (
    <filter id={id} colorInterpolationFilters="sRGB">
      <feComponentTransfer>
        <feFuncR type="table" tableValues={table(0)} />
        <feFuncG type="table" tableValues={table(1)} />
        <feFuncB type="table" tableValues={table(2)} />
      </feComponentTransfer>
    </filter>
  );
}

// The player on the face: one of the Heroes cards' pictures
// (public/heroes/<picture>.webp), by the badge's pose (badges.ts POSES) or
// its category's: a black silhouette with fine white lines, backlit.
type HeroPicture = "batting" | "fighter" | "bowling" | "fielding" | "mvp";
const HERO_OF: Record<string, HeroPicture> = {
  // Categories.
  runs: "batting",
  fours: "batting",
  sixes: "fighter",
  wickets: "bowling",
  fielding: "fielding",
  matches: "batting",
  honours: "mvp",
  // Badges' own poses.
  run: "batting",
  walkout: "batting",
  quickfire: "fighter",
  "ball-up": "bowling",
  bowled: "bowling",
  catch: "fielding",
  keeper: "fielding",
  raise: "mvp",
  hundred: "mvp",
  celebrate: "mvp",
  allrounder: "mvp",
  captain: "mvp",
  star: "mvp",
  trophy: "mvp",
  medal: "mvp",
};
// Where each picture sits in the 100-unit face (r 33 round 50,50): standing
// on the face's bottom edge, the dive centred as it spans the frame.
const HERO_BOX: Record<HeroPicture, { x: number; y: number; w: number; h: number; align: string }> = {
  batting: { x: 22, y: 28, w: 56, h: 58, align: "xMidYMax meet" },
  fighter: { x: 20, y: 28, w: 60, h: 58, align: "xMidYMax meet" },
  bowling: { x: 22, y: 26, w: 56, h: 60, align: "xMidYMax meet" },
  fielding: { x: 17, y: 36, w: 66, h: 44, align: "xMidYMid meet" },
  mvp: { x: 18, y: 34, w: 64, h: 52, align: "xMidYMax meet" },
};

// The picture in its place, scaled from the face's middle line by `scale`
// and lowered by `drop` (under a number or icon); the drawn figure
// (BadgeFigure) should the picture not load.
function HeroOnFace({
  pose,
  scale,
  drop,
  ink,
  detail,
  filter,
}: {
  pose: string;
  scale: number;
  drop: number;
  ink: string;
  detail: string;
  // The ToneFilter's id, to colour it like its face.
  filter: string;
}) {
  const [broken, setBroken] = useState(false);
  const picture = HERO_OF[pose] ?? "batting";
  const box = HERO_BOX[picture];
  const transform = `translate(50 ${50 + drop}) scale(${scale}) translate(-50 -50)`;
  if (broken) {
    return (
      <g fill={ink} color={ink} transform={transform}>
        <BadgeFigure pose={pose} detail={detail} />
      </g>
    );
  }
  return (
    <image
      href={`/heroes/${picture}.webp`}
      x={box.x}
      y={box.y}
      width={box.w}
      height={box.h}
      preserveAspectRatio={box.align}
      filter={`url(#${filter})`}
      transform={transform}
      onError={() => setBroken(true)}
    />
  );
}

// A coin edge: points round the circle, in and out.
function edgePath(cx: number, cy: number, outer: number, inner: number, teeth: number) {
  const points: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI * i) / teeth - Math.PI / 2;
    points.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${points.join("L")}Z`;
}
const EDGE = edgePath(50, 50, 49.5, 46.5, 36);

// Rough widths of capitals, in ems, to space the band's letters by.
const glyphWidth = (ch: string) => (ch === " " ? 0.32 : ch === "I" ? 0.32 : "MW".includes(ch) ? 0.88 : "&".includes(ch) ? 0.8 : 0.68);

// A word round the band (r 39), centred over the top or, reading left to right,
// under the bottom: each letter its own <text>, turned to stand on the circle
// (outward over the top, inward under the bottom). `stars` adds a drawn star
// at each end, that many letter-gaps out.
function bandGlyphs(text: string, size: number, spacing: number, bottom: boolean, stars: number) {
  const r = 39;
  const widths = [...text].map((ch) => glyphWidth(ch) * size + spacing);
  const starW = stars ? size * 0.9 + spacing * stars : 0;
  const total = widths.reduce((a, w) => a + w, 0) + starW * 2;
  // Angles in degrees, the top at -90 and the bottom at 90; over the top the
  // word runs clockwise, under the bottom anticlockwise.
  const dir = bottom ? -1 : 1;
  const mid = bottom ? 90 : -90;
  let at = -total / 2;
  const place = (w: number) => {
    const angle = mid + dir * ((at + w / 2) / r) * (180 / Math.PI);
    at += w;
    const rad = (angle * Math.PI) / 180;
    return { x: 50 + r * Math.cos(rad), y: 50 + r * Math.sin(rad), turn: angle + (bottom ? -90 : 90) };
  };
  const star = (key: string) => {
    const { x, y, turn } = place(starW);
    return <path key={key} d={STAR} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn.toFixed(1)}) scale(${size / 7})`} />;
  };
  const out = [];
  if (stars) out.push(star("s0"));
  [...text].forEach((ch, i) => {
    const { x, y, turn } = place(widths[i]);
    if (ch === " ") return;
    out.push(
      // dy, not dominant-baseline (which WebViews place unevenly), drops the
      // letter's middle onto the circle.
      <text key={i} fontSize={size} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn.toFixed(1)})`} dy={size * 0.36}>
        {ch}
      </text>,
    );
  });
  if (stars) out.push(star("s1"));
  return out;
}

// A small five-pointed star, about 7 across, centred on 0 0.
const STAR = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    const k = i % 2 === 0 ? 3.3 : 1.4;
    pts.push(`${(k * Math.cos(a)).toFixed(2)} ${(k * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
})();

export function BadgeMedal({
  theme,
  pose,
  metal,
  locked,
  size = "md",
  figure,
  icon,
  label,
  className = "",
  progress,
  children,
}: {
  theme: string;
  // The silhouette (BadgeFigure's poses): the badge's own, else the category's.
  pose?: string;
  metal: string;
  locked: boolean;
  size?: MedalSize;
  // A milestone's figure ("150", "1.5K"), or a feat's icon (a Font Awesome class).
  figure?: string;
  icon?: string;
  // The category, round the bottom of the band (big medals only).
  label: string;
  className?: string;
  // The lock, a count chip...: laid over the medal.
  // How far towards it (0 to 1): drawn round the medal's own edge, in colour
  // even while it's locked.
  progress?: number;
  children?: ReactNode;
}) {
  const id = useId().replace(/:/g, "");
  const px = SIZE[size];
  const big = px >= 100;
  const ribbon = size === "xl";
  const t = THEMES[theme] ?? THEMES.runs;
  const stops = METAL_STOPS[locked ? "locked" : metal] ?? METAL_STOPS.bronze;
  // A figure or icon sits in the top of the face, the cricket figure under it.
  // Too small for both (the pills, the summary): just the figure or icon, in the middle.
  const tiny = px < 50;
  const topped = Boolean(figure || icon) && !tiny;
  // Sized by its length: big alone on a tiny medal, smaller over the player.
  const sizes = tiny ? [25, 21, 17] : [17, 15, 13];
  const figureSize = !figure ? 0 : sizes[Math.min(2, Math.max(0, figure.length - 2))];
  const height = ribbon ? px * 1.2 : px;

  return (
    <span
      className={`cv-medal is-${size} ${locked ? "is-locked" : `is-${metal}`} ${progress !== undefined ? "has-progress" : ""} ${className}`.trim()}
      // How far towards it, for the colour coming back into a locked medal.
      style={
        { width: px, height, ...(progress !== undefined ? { "--p": Math.max(0, Math.min(1, progress)).toFixed(2) } : {}) } as CSSProperties
      }
      aria-hidden="true"
    >
      <svg viewBox={`0 0 100 ${ribbon ? 120 : 100}`} width={px} height={height}>
        <defs>
          <linearGradient id={`m${id}`} x1="0" y1="0" x2="1" y2="1">
            {stops.map((c, i) => (
              <stop key={i} offset={i / (stops.length - 1)} stopColor={c} />
            ))}
          </linearGradient>
          <radialGradient id={`f${id}`} cx="35%" cy="28%" r="80%">
            <stop offset="0" stopColor={t.light} />
            <stop offset="1" stopColor={t.deep} />
          </radialGradient>
          <linearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2c2d33" />
            <stop offset="1" stopColor="#111216" />
          </linearGradient>
          <clipPath id={`c${id}`}>
            <circle cx="50" cy="50" r="33" />
          </clipPath>
          <ToneFilter id={`h${id}`} body={t.body} line={t.line} />
          {/* The light behind the player, as on the Heroes cards. */}
          <radialGradient id={`l${id}`} cx="50%" cy="58%" r="50%">
            <stop offset="0" stopColor="#fff3dc" stopOpacity="0.7" />
            <stop offset="1" stopColor="#fff3dc" stopOpacity="0" />
          </radialGradient>
        </defs>

        {ribbon && (
          // Red and graphite-and-gold tails behind the medal.
          <g>
            <path d="M30 70 L18 118 L29 111 L37 119 L46 76 Z" fill="#c62828" />
            <path d="M30 70 L18 118 L29 111 L37 119 L46 76 Z" fill="none" stroke="#7f1414" strokeWidth="1" />
            <path d="M70 70 L82 118 L71 111 L63 119 L54 76 Z" fill="#1c1d22" />
            <path d="M62 77 L72 115" stroke="#d9a531" strokeWidth="2.4" />
          </g>
        )}

        {/* The rim, and a fine line inside it. */}
        <path d={EDGE} fill={`url(#m${id})`} />
        <circle cx="50" cy="50" r="44.5" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="0.8" />

        {/* The graphite band. */}
        <circle cx="50" cy="50" r="43.5" fill={`url(#b${id})`} />
        <circle cx="50" cy="50" r="34.6" fill="none" stroke={`url(#m${id})`} strokeWidth="1.6" />
        {big ? (
          // Each letter placed and turned on its own round the band's middle
          // (r 39), not along a textPath: WebViews apply a textPath's
          // startOffset and text-anchor unevenly, which threw the words off
          // the band. The stars are drawn, not typed, so no font's ★ can
          // widen them.
          <g fontFamily="inherit" fontWeight="800" textAnchor="middle">
            <g fill={locked ? "#c9ced4" : "#f3c75f"}>
              {bandGlyphs("RUNMITRA", 6.6, 2.4, false, 2)}
            </g>
            <g fill={locked ? "#c9ced4" : "#ffffff"}>{bandGlyphs(label.toUpperCase(), 5.4, 1.6, true, 0)}</g>
          </g>
        ) : (
          // Too small for words: gold studs round the band.
          <g fill={locked ? "#c9ced4" : "#f3c75f"}>
            {Array.from({ length: 8 }, (_, i) => {
              const a = (Math.PI * 2 * i) / 8 - Math.PI / 2;
              return <circle key={i} cx={50 + 39 * Math.cos(a)} cy={50 + 39 * Math.sin(a)} r="1.7" />;
            })}
          </g>
        )}

        {/* The face: its colour, rays, and the comet ball faint behind. */}
        <circle cx="50" cy="50" r="33" fill={`url(#f${id})`} />
        <g clipPath={`url(#c${id})`}>
          <g fill="#ffffff" opacity="0.07">
            {Array.from({ length: 12 }, (_, i) => (
              <path key={i} d="M50 50 L46 0 L54 0 Z" transform={`rotate(${i * 30} 50 50)`} />
            ))}
          </g>
          {/* The badge's player, backlit (under the figure or icon, when there is one). */}
          {!(tiny && (figure || icon)) && (
            <>
              <circle cx="50" cy={topped ? 62 : 54} r="30" fill={`url(#l${id})`} />
              <HeroOnFace pose={pose ?? theme} scale={topped ? 0.82 : 1} drop={topped ? 8 : 0} ink={t.ink} detail={t.deep} filter={`h${id}`} />
            </>
          )}
          <ellipse cx="38" cy="30" rx="22" ry="12" fill="#ffffff" opacity="0.18" />
        </g>
        <circle cx="50" cy="50" r="33" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="0.8" />

        {figure && (
          <text
            x="50"
            y={tiny ? 50 : 27}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="inherit"
            fontWeight="800"
            fontSize={figureSize}
            letterSpacing="-0.8"
            fill={t.ink}
            stroke="rgba(0,0,0,0.25)"
            strokeWidth="0.6"
            paintOrder="stroke"
          >
            {figure}
          </text>
        )}
        {icon && (
          <foreignObject {...(tiny ? { x: 30, y: 30, width: 40, height: 40 } : { x: 37, y: 16, width: 26, height: 22 })}>
            <div className={`cv-medal-icon ${tiny ? "is-tiny" : ""}`.trim()} style={{ color: t.ink }}>
              <i className={`fa-solid ${icon}`}></i>
            </div>
          </foreignObject>
        )}
      </svg>
      {progress !== undefined && (
        // The edge again, over the greyed medal: faint all round, and filled
        // clockwise from the top as far as they've got.
        <svg className="cv-medal-progress" viewBox={`0 0 100 ${ribbon ? 120 : 100}`} width={px} height={height}>
          <path className="cv-medal-progress-track" d={EDGE} pathLength={100} />
          <path
            className="cv-medal-progress-fill"
            d={EDGE}
            pathLength={100}
            style={{ "--fill": Math.round(Math.max(0, Math.min(1, progress)) * 100) } as CSSProperties}
          />
        </svg>
      )}
      {/* The glint that sweeps across (when animated). */}
      <span className="cv-medal-glint" style={{ width: px, height: px }}></span>
      {children}
    </span>
  );
}

// A category's crest, for its card's header and the viewer's: a rounded tile in
// its colours with soft rays, a gloss and a fine inner rim, and its player in
// silhouette, as on its medals.
export function CategoryCrest({ theme, size = 48, className = "" }: { theme: string; size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const t = THEMES[theme] ?? THEMES.runs;
  return (
    <span className={`cv-crest ${className}`.trim()} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <defs>
          <radialGradient id={`g${id}`} cx="30%" cy="22%" r="95%">
            <stop offset="0" stopColor={t.light} />
            <stop offset="1" stopColor={t.deep} />
          </radialGradient>
          <clipPath id={`k${id}`}>
            <rect x="0" y="0" width="100" height="100" rx="28" />
          </clipPath>
        </defs>
        <rect x="0" y="0" width="100" height="100" rx="28" fill={`url(#g${id})`} />
        <g clipPath={`url(#k${id})`}>
          <g fill="#ffffff" opacity="0.09">
            {Array.from({ length: 12 }, (_, i) => (
              <path key={i} d="M50 58 L45 -20 L55 -20 Z" transform={`rotate(${i * 30} 50 58)`} />
            ))}
          </g>
          {/* The ground they stand on, a shade lighter. */}
          <ellipse cx="50" cy="104" rx="62" ry="18" fill="#ffffff" opacity="0.12" />
          <radialGradient id={`l${id}`} cx="50%" cy="60%" r="50%">
            <stop offset="0" stopColor="#fff3dc" stopOpacity="0.7" />
            <stop offset="1" stopColor="#fff3dc" stopOpacity="0" />
          </radialGradient>
          <ToneFilter id={`h${id}`} body={t.body} line={t.line} />
          <circle cx="50" cy="60" r="46" fill={`url(#l${id})`} />
          <HeroOnFace pose={theme} scale={1.3} drop={8} ink={t.ink} detail={t.deep} filter={`h${id}`} />
          <ellipse cx="34" cy="16" rx="40" ry="20" fill="#ffffff" opacity="0.16" />
        </g>
        <rect x="4" y="4" width="92" height="92" rx="24" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="2" />
      </svg>
    </span>
  );
}
