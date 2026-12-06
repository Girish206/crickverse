import { useState, type ReactNode } from "react";

// The hero card's picture for a player with no photo: a silhouette in the
// award's own pose (public/heroes/<pose>.webp), backlit on the award's colour.
// Should a picture fail to load, a simpler drawing of the same pose stands
// in: drawn on a 200×200 box standing on its bottom edge, its limbs
// round-capped strokes, so the CSS sets fill and stroke together.
type Pose = "mvp" | "fighter" | "batting" | "bowling" | "fielding";

const POSES: Record<Pose, ReactNode> = {
  mvp: (
    <>
      <circle cx="100" cy="84" r="18" /><path d="M81 80C81 60 90 52 100 52S119 60 119 80Z" /><path d="M117 76q14 0 22 6q-10 4-22 2Z" /><path d="M60 200L63 134Q66 114 88 110H112Q134 114 137 134L140 200Z" /><rect x="92" y="98" width="16" height="16" /><path d="M70 126 L64 84 L86 46" fill="none" strokeWidth="16" /><path d="M130 126 L136 84 L114 46" fill="none" strokeWidth="16" /><path d="M82 6h36v8q0 22-18 26q-18-4-18-26Z" /><path d="M82 12q-12 0-10 10q2 8 12 9M118 12q12 0 10 10q-2 8-12 9" fill="none" strokeWidth="4" /><rect x="96" y="38" width="8" height="8" /><rect x="88" y="44" width="24" height="6" rx="2" />
    </>
  ),
  fighter: (
    <>
      <path d="M77 80C77 54 88 42 100 42S123 54 123 80Z" /><rect x="73" y="76" width="54" height="7" rx="3.5" /><ellipse cx="100" cy="92" rx="16" ry="18" /><path d="M80 82v12q0 12 20 14q20-2 20-14v-12" fill="none" strokeWidth="3.5" /><path d="M60 200L63 134Q66 114 88 110H112Q134 114 137 134L140 200Z" /><rect x="92" y="98" width="16" height="16" /><path d="M72 126 L52 152 L56 112" fill="none" strokeWidth="17" /><circle cx="56" cy="104" r="11" /><path d="M128 126 L146 98 L150 74" fill="none" strokeWidth="17" /><circle cx="150" cy="72" r="11" /><rect x="146" y="44" width="8" height="28" rx="3" /><rect x="139" y="0" width="22" height="48" rx="6" />
    </>
  ),
  batting: (
    <>
      <path d="M77 80C77 54 88 42 100 42S123 54 123 80Z" /><rect x="73" y="76" width="54" height="7" rx="3.5" /><ellipse cx="100" cy="92" rx="16" ry="18" /><path d="M80 82v12q0 12 20 14q20-2 20-14v-12" fill="none" strokeWidth="3.5" /><path d="M60 200L63 134Q66 114 88 110H112Q134 114 137 134L140 200Z" /><rect x="92" y="98" width="16" height="16" /><path d="M72 126 L58 168 L60 108" fill="none" strokeWidth="17" /><circle cx="61" cy="100" r="11" /><g transform="rotate(-5 152 150)"><rect x="143" y="18" width="20" height="124" rx="5" /><rect x="149" y="138" width="8" height="34" rx="3" /></g><path d="M128 126 L142 170 L152 154" fill="none" strokeWidth="17" /><circle cx="153" cy="152" r="11" />
    </>
  ),
  bowling: (
    <>
      <circle cx="113" cy="26" r="13" /><path d="M94 44Q112 38 130 46L130 102L101 102Z" /><path d="M100 50 L82 44 L76 26" fill="none" strokeWidth="13" /><circle cx="76" cy="23" r="7" /><path d="M126 50 L138 40 L124 22" fill="none" strokeWidth="13" /><circle cx="123" cy="20" r="7" /><path d="M108 98 L100 148 L94 188" fill="none" strokeWidth="20" /><path d="M123 98 L126 148 L114 192" fill="none" strokeWidth="20" /><ellipse cx="94" cy="194" rx="11" ry="5" /><ellipse cx="114" cy="196" rx="11" ry="5" /><rect x="52" y="132" width="6" height="66" rx="2" /><rect x="62" y="132" width="6" height="66" rx="2" /><rect x="72" y="132" width="6" height="66" rx="2" /><rect x="51" y="126" width="28" height="4" rx="2" />
    </>
  ),
  fielding: (
    <>
      <g transform="translate(100 130) scale(1.3) translate(-100 -130)"><ellipse cx="100" cy="176" rx="64" ry="3.5" opacity="0.6" /><path d="M86 134 L58 140 L30 150" fill="none" strokeWidth="17" /><path d="M86 138 L60 152 L36 164" fill="none" strokeWidth="17" /><ellipse cx="26" cy="152" rx="6" ry="9" /><ellipse cx="32" cy="167" rx="6" ry="9" /><path d="M84 137 L120 118" fill="none" strokeWidth="30" /><circle cx="134" cy="110" r="12" /><path d="M123 106q4-15 19-11q6 3 6 8Z" /><path d="M118 116 L152 100" fill="none" strokeWidth="11" /><path d="M116 124 L154 112" fill="none" strokeWidth="11" /><circle cx="155" cy="98" r="6.5" /><circle cx="157" cy="110" r="6.5" /><circle cx="174" cy="88" r="5.5" /></g>
    </>
  ),
};

// AwardCard's tone (see AWARD_TONES) → pose; anything else (player of the
// match or tournament) lifts the trophy.
const POSE_OF: Record<string, Pose> = {
  mvp: "mvp",
  fighter: "fighter",
  batting: "batting",
  sixes: "batting",
  fours: "batting",
  strike: "batting",
  bowling: "bowling",
  economy: "bowling",
  fielding: "fielding",
};

export function DefaultPlayer({ tone }: { tone?: string }) {
  const pose = POSE_OF[tone ?? ""] ?? "mvp";
  const [broken, setBroken] = useState(false);
  if (!broken) {
    return (
      <img
        className={`cricket-award-default is-${pose}`}
        src={`/heroes/${pose}.webp`}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <svg className="cricket-award-default" viewBox="0 0 200 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      {POSES[pose]}
    </svg>
  );
}
