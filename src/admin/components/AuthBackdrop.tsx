import type { CSSProperties } from "react";
import "./AuthBackdrop.css";

// Behind the sign-in and sign-up forms: a stadium seen from above, with the
// crowd in the stands and shots running out to the boundary, and cricket kit
// around the form. Only decoration, so it's hidden from screen readers. All
// the movement is in the CSS.

type ShotKind = "six" | "four" | "run";

// Clockwise from straight up the pitch; 380 is the boundary.
const SHOTS: { angle: number; reach: number; kind: ShotKind }[] = [
  { angle: 18, reach: 380, kind: "six" },
  { angle: 205, reach: 210, kind: "run" },
  { angle: 72, reach: 380, kind: "four" },
  { angle: 322, reach: 380, kind: "four" },
  { angle: 128, reach: 250, kind: "run" },
  { angle: 262, reach: 380, kind: "six" },
  { angle: 165, reach: 380, kind: "four" },
  { angle: 296, reach: 180, kind: "run" },
];

// Standing round the ground, as [angle, distance].
const FIELDERS = [
  [40, 330],
  [95, 175],
  [140, 335],
  [190, 160],
  [235, 340],
  [285, 170],
  [335, 300],
  [5, 170],
];

function pointAt(angle: number, distance: number) {
  const radians = (angle * Math.PI) / 180;
  return { x: Math.round(Math.sin(radians) * distance), y: Math.round(-Math.cos(radians) * distance) };
}

// A stagger for the CSS animations. Shots are given negative delays so the
// ground is already part-played on arrival, rather than empty.
const delayed = (seconds: number) => ({ "--delay": `${seconds}s` }) as CSSProperties;

// A six's flight bends a little in the air; everything else runs straight
// along the ground.
function shotPath(angle: number, reach: number, kind: ShotKind) {
  const end = pointAt(angle, reach);
  if (kind !== "six") return { end, d: `M0 0L${end.x} ${end.y}` };
  const bend = pointAt(angle + 12, reach * 0.56);
  return { end, d: `M0 0Q${bend.x} ${bend.y} ${end.x} ${end.y}` };
}

function Ground() {
  return (
    <svg className="auth-bg-ground" viewBox="-400 -400 800 800">
      <defs>
        {/* Mowing stripes, one centred on the pitch. */}
        <pattern id="auth-bg-mow" width="76" height="76" patternUnits="userSpaceOnUse" patternTransform="translate(-19 0)">
          <rect className="auth-bg-mow" width="38" height="76" />
        </pattern>
        {/* Floodlight on the middle; the edge in the stands' shade. */}
        <radialGradient id="auth-bg-light" r="0.5">
          <stop offset="0" className="auth-bg-light-mid" />
          <stop offset="0.62" className="auth-bg-light-clear" />
          <stop offset="1" className="auth-bg-light-edge" />
        </radialGradient>
        {/* The ground's shadow on the stands, just outside the boards. */}
        <radialGradient id="auth-bg-halo" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="440">
          <stop offset="0.86" className="auth-bg-halo-clear" />
          <stop offset="0.905" className="auth-bg-halo-dark" />
          <stop offset="1" className="auth-bg-halo-clear" />
        </radialGradient>
      </defs>

      <circle r="440" fill="url(#auth-bg-halo)" />
      {/* Advertising boards: a framed ring of panels, red and white by turns. */}
      <circle className="auth-bg-boards" r="392" />
      <circle className="auth-bg-boards-ads" r="392" pathLength={64} />
      <circle className="auth-bg-boards-edge" r="385.5" />
      <circle className="auth-bg-boards-edge" r="398.5" />

      <circle className="auth-bg-turf" r="385" />
      <circle r="385" fill="url(#auth-bg-mow)" />
      <circle r="385" fill="url(#auth-bg-light)" />

      {/* The rope, raised off the grass by its shadow. */}
      <circle className="auth-bg-rope-shadow" r="372" />
      <circle className="auth-bg-rope" r="370" />

      {/* The fielding circle, marked out with white discs. */}
      <circle className="auth-bg-infield" r="190" />
      <circle className="auth-bg-circle-marks" r="190" pathLength={60} />

      {/* The square, and the pitch on it with its creases. */}
      <rect className="auth-bg-square" x="-48" y="-78" width="96" height="156" rx="8" />
      <rect className="auth-bg-pitch" x="-15" y="-66" width="30" height="132" rx="2" />
      <path className="auth-bg-crease" d="M-22 -50H22M-22 50H22M-11 -60H11M-11 60H11" />

      {FIELDERS.map(([angle, distance], i) => {
        const { x, y } = pointAt(angle, distance);
        return (
          <g key={i} className="auth-bg-fielder" style={delayed(i * -0.6)}>
            <circle className="auth-bg-fielder-shadow" cx={x + 1.5} cy={y + 2.5} r="6.5" />
            <circle className="auth-bg-fielder-cap" cx={x} cy={y} r="6.5" />
          </g>
        );
      })}

      {SHOTS.map(({ angle, reach, kind }, i) => {
        const { end, d } = shotPath(angle, reach, kind);
        return (
          <g key={i} className={`auth-bg-shot auth-bg-shot-${kind}`} style={delayed(i * -1.75)}>
            <path className="auth-bg-shot-line" d={d} pathLength={100} />
            <path className="auth-bg-shot-ball" d={d} pathLength={100} />
            {kind !== "run" && <circle className="auth-bg-shot-land" cx={end.x} cy={end.y} r="12" />}
          </g>
        );
      })}
    </svg>
  );
}

function Stumps() {
  return (
    <svg className="auth-art auth-art-stumps" viewBox="0 0 120 140" style={delayed(-1)}>
      <path className="art-shadow-line" d="M16 136H104" />
      {[30, 55, 80].map((x) => (
        <rect key={x} className="art-wood" x={x} y="36" width="11" height="100" rx="3" />
      ))}
      <rect className="art-wood-dark art-bail-left" x="28" y="27" width="31" height="7" rx="3" />
      <rect className="art-wood-dark art-bail-right" x="62" y="27" width="31" height="7" rx="3" />
    </svg>
  );
}

function Bats() {
  return (
    <svg className="auth-art auth-art-bats" viewBox="0 0 140 150" style={delayed(-4)}>
      {[32, -32].map((angle) => (
        <g key={angle} transform={`rotate(${angle} 70 76)`}>
          <rect className="art-grip" x="64" y="4" width="12" height="46" rx="5" />
          <path className="art-wood art-bat-outlined" d="M62 48h16l7 12v73q0 8-8 8H63q-8 0-8-8V60z" />
        </g>
      ))}
      <circle className="art-ball" cx="70" cy="26" r="15" />
    </svg>
  );
}

function Helmet() {
  return (
    <svg className="auth-art auth-art-helmet" viewBox="0 0 140 120" style={delayed(-2.5)}>
      <path className="art-helmet" d="M8 76C8 34 34 8 70 8c33 0 58 24 62 60l-44 10-8 6z" />
      <path className="art-helmet-band" d="M12 58c20-6 44-8 70-4" />
      <path className="art-grille-thick" d="M86 72v36M104 70v36M122 68v32M78 92h54M84 110c14 4 32 2 46-8" />
    </svg>
  );
}

function Trophy() {
  return (
    <svg className="auth-art auth-art-trophy" viewBox="0 0 120 140" style={delayed(-5.5)}>
      <path className="art-trophy-handle" d="M34 22H14c0 26 10 38 28 42M86 22h20c0 26-10 38-28 42" />
      <path className="art-gold" d="M32 10h56v38c0 22-13 36-28 36S32 70 32 48z" />
      <rect className="art-gold" x="54" y="82" width="12" height="22" />
      <rect className="art-gold" x="38" y="102" width="44" height="12" rx="3" />
      <rect className="art-grip" x="28" y="114" width="64" height="16" rx="3" />
    </svg>
  );
}

function SpinningBall() {
  return (
    <svg className="auth-art auth-art-spin" viewBox="0 0 80 80">
      <circle className="art-ball" cx="40" cy="40" r="36" />
      <path className="art-seam" d="M16 13c15 17 33 36 49 55M10 20c15 17 33 36 49 55" />
      <path className="art-stitch" d="M18 7l-11 15M28 18l-11 15M38 29l-11 15M48 40l-11 15M58 51l-11 15M68 62l-11 15" />
    </svg>
  );
}

export function AuthBackdrop({ quiet }: { quiet: boolean }) {
  return (
    <div className={`auth-bg ${quiet ? "auth-bg-quiet" : ""}`.trim()} aria-hidden="true">
      <div className="auth-bg-crowd" />
      <Ground />
      <Bats />
      <Trophy />
      <Stumps />
      <Helmet />
      <SpinningBall />
    </div>
  );
}
