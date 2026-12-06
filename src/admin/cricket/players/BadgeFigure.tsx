// The player on each badge: a solid silhouette (helmet, pads, gloves, bat)
// caught mid-shot, in one colour with its details cut in a second. Drawn in a
// 100 × 100 box, standing on y = 92; BadgeMedal places and sizes it.

type Pt = [number, number];

// A limb: a thick, round-ended stroke through its joints.
function Limb({ d, w }: { d: string; w: number }) {
  return <path d={d} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
}

// A batting pad down the shin: the knee roll, and its ribs cut in.
function Pad({ from, to, w = 9, detail }: { from: Pt; to: Pt; w?: number; detail: string }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = (-(y2 - y1) / len) * w * 0.22;
  const ny = ((x2 - x1) / len) * w * 0.22;
  const at = (t: number): Pt => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
  const [ax, ay] = at(0.22);
  const [bx, by] = at(0.88);
  return (
    <g>
      <Limb d={`M${x1} ${y1}L${x2} ${y2}`} w={w} />
      <circle cx={x1} cy={y1} r={w * 0.62} />
      <path
        d={`M${ax + nx} ${ay + ny}L${bx + nx} ${by + ny}M${ax - nx} ${ay - ny}L${bx - nx} ${by - ny}`}
        stroke={detail}
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </g>
  );
}

// A shoe, toe pointing the way it faces.
function Shoe({ at: [x, y], dir = 1, tilt = 0 }: { at: Pt; dir?: 1 | -1; tilt?: number }) {
  return <ellipse cx={x + dir * 2} cy={y} rx="5" ry="2.6" transform={`rotate(${tilt} ${x} ${y})`} />;
}

// A helmeted head: the shell and its peak, the grille in front of the face.
function Helmet({ at: [x, y], dir = 1, detail }: { at: Pt; dir?: 1 | -1; detail: string }) {
  const f = (dx: number) => x + dir * dx;
  return (
    <g>
      <circle cx={x} cy={y} r="7" />
      <path d={`M${f(2)} ${y - 2.6}L${f(10.5)} ${y - 1.2}`} stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d={`M${f(3)} ${y - 0.6}H${f(8.6)}V${y + 5.4}Q${f(6)} ${y + 8} ${f(2)} ${y + 6.4}Z`} />
      <path
        d={`M${f(4.8)} ${y + 0.6}V${y + 6}M${f(6.9)} ${y + 0.6}V${y + 5.6}M${f(3.4)} ${y + 2.8}H${f(8.4)}`}
        stroke={detail}
        strokeWidth="0.8"
        strokeLinecap="round"
      />
      <path d={`M${f(-5.6)} ${y + 1}Q${x} ${y - 4} ${f(4.5)} ${y - 1.6}`} fill="none" stroke={detail} strokeWidth="0.8" />
    </g>
  );
}

// A bare head in a cap (bowlers and fielders).
function Cap({ at: [x, y], dir = 1 }: { at: Pt; dir?: 1 | -1 }) {
  return (
    <g>
      <circle cx={x} cy={y} r="6.4" />
      <path d={`M${x + dir * 2} ${y - 3.6}L${x + dir * 9} ${y - 2.6}`} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  );
}

// A bat from the hands (its handle) to its toe, the blade's spine cut in.
function Bat({ from: [x1, y1], to: [x2, y2], detail }: { from: Pt; to: Pt; detail: string }) {
  const hx = x1 + (x2 - x1) * 0.3;
  const hy = y1 + (y2 - y1) * 0.3;
  const sx = x1 + (x2 - x1) * 0.42;
  const sy = y1 + (y2 - y1) * 0.42;
  const ex = x1 + (x2 - x1) * 0.94;
  const ey = y1 + (y2 - y1) * 0.94;
  return (
    <g>
      <Limb d={`M${x1} ${y1}L${hx} ${hy}`} w={2.6} />
      <Limb d={`M${hx} ${hy}L${x2} ${y2}`} w={6} />
      <path d={`M${sx} ${sy}L${ex} ${ey}`} stroke={detail} strokeWidth="0.9" strokeLinecap="round" />
    </g>
  );
}

const Glove = ({ at: [x, y] }: { at: Pt }) => <circle cx={x} cy={y} r="3.7" />;
const Ball = ({ at: [x, y], r = 2.7 }: { at: Pt; r?: number }) => <circle cx={x} cy={y} r={r} />;

// The stumps, bails on.
function Stumps({ x, top = 66 }: { x: number; top?: number }) {
  return (
    <g>
      <path d={`M${x} ${top}V92M${x + 3.6} ${top}V92M${x + 7.2} ${top}V92`} stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      <path d={`M${x - 0.6} ${top - 1.6}h8.4`} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
}

const Ground = () => <path d="M4 93.5H96" stroke="currentColor" strokeWidth="1.4" strokeOpacity=".7" />;

// A player's body from hip to shoulders, facing right: a rounded back and
// seat, the shoulders, the chest, and the neck up to the head. `lean` tips
// the shoulders forward (or back, when negative).
function Torso({ hip: [x, y], lean: t = 0 }: { hip: Pt; lean?: number }) {
  return (
    <g>
      <Limb d={`M${x + 1 + t} ${y - 22}L${x + 2 + t * 1.2} ${y - 29}`} w={5} />
      <path
        d={`M${x - 7} ${y + 3}C${x - 11} ${y - 6} ${x - 12 + t} ${y - 16} ${x - 6 + t} ${y - 22}Q${x + 1 + t} ${y - 27} ${x + 8 + t} ${y - 23}C${x + 12 + t} ${y - 18} ${x + 9} ${y - 8} ${x + 7} ${y + 1}Q${x} ${y + 5} ${x - 7} ${y + 3}Z`}
      />
    </g>
  );
}

export function BadgeFigure({ theme, detail }: { theme: string; detail: string }) {
  switch (theme) {
    case "runs": // A cover drive: down on the back knee, bat coming through, the ball away.
      return (
        <g>
          <Ground />
          <Stumps x={7} />
          <Limb d="M44 60L37 78" w={11} />
          <Pad from={[36, 80]} to={[21, 86]} detail={detail} />
          <Shoe at={[14, 87]} dir={-1} tilt={-12} />
          <Limb d="M50 60L64 66" w={11} />
          <Pad from={[65, 68]} to={[66, 86]} detail={detail} />
          <Shoe at={[67, 90]} />
          <Torso hip={[47, 60]} lean={2} />
          <Limb d="M44 41L54 50L68 51" w={6.8} />
          <Helmet at={[51, 26]} detail={detail} />
          <Limb d="M55 38L63 45L69 49" w={6.8} />
          <Bat from={[68, 47]} to={[90, 73]} detail={detail} />
          <Glove at={[70, 50]} />
          <Ball at={[92, 52]} />
        </g>
      );
    case "fours": // A square cut: weight back, arms out, the bat flat across.
      return (
        <g>
          <Ground />
          <Stumps x={9} />
          <Limb d="M45 60L41 76" w={11} />
          <Pad from={[41, 77]} to={[39, 88]} detail={detail} />
          <Shoe at={[39, 91]} dir={1} />
          <Limb d="M51 60L61 72" w={11} />
          <Pad from={[61, 74]} to={[65, 87]} detail={detail} />
          <Shoe at={[67, 90]} />
          <Torso hip={[47, 60]} lean={-1} />
          <Limb d="M44 41L58 45L74 43" w={6.8} />
          <Helmet at={[48, 25]} detail={detail} />
          <Limb d="M54 38L66 40L75 41" w={6.8} />
          <Bat from={[74, 42]} to={[96, 37]} detail={detail} />
          <Glove at={[76, 42]} />
          <Ball at={[92, 50]} />
          <path d="M80 54h-8M83 50h-6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeOpacity=".8" />
        </g>
      );
    case "sixes": // A lofted hit: high follow-through, the ball gone into the sky.
      return (
        <g>
          <Ground />
          <Limb d="M46 61L38 75" w={11} />
          <Pad from={[38, 77]} to={[32, 88]} detail={detail} />
          <Shoe at={[31, 91]} dir={-1} />
          <Limb d="M52 61L60 75" w={11} />
          <Pad from={[60, 77]} to={[63, 88]} detail={detail} />
          <Shoe at={[65, 91]} />
          <Torso hip={[48, 61]} />
          <Bat from={[40, 14]} to={[20, 30]} detail={detail} />
          <Limb d="M44 40L37 28L40 16" w={6.8} />
          <Limb d="M55 39L49 27L41 15" w={6.8} />
          <Glove at={[40, 14]} />
          <Helmet at={[52, 26]} detail={detail} />
          <Ball at={[88, 10]} />
          <g fill="currentColor" opacity=".75">
            <circle cx="80" cy="16" r="1.1" />
            <circle cx="73" cy="23" r="1.1" />
            <circle cx="67" cy="31" r="1.1" />
          </g>
        </g>
      );
    case "wickets": // A bowler in the delivery stride, arm high, the ball leaving the hand.
      return (
        <g>
          <Ground />
          <Stumps x={82} />
          <Limb d="M44 59L32 70L20 66" w={10} />
          <Shoe at={[16, 64]} dir={-1} tilt={-30} />
          <Limb d="M49 60L62 74L65 89" w={10} />
          <Shoe at={[67, 91]} />
          <Torso hip={[47, 60]} lean={5} />
          <Limb d="M48 38L40 45L35 55" w={6.8} />
          <Cap at={[54, 26]} />
          <Limb d="M57 35L62 21L63 9" w={6.8} />
          <Ball at={[64, 5]} r={3} />
        </g>
      );
    case "fielding": // A full-length dive, both hands out, the ball taken.
      return (
        <g>
          <path d="M6 86Q50 80 94 86" stroke="currentColor" strokeWidth="1.4" fill="none" strokeOpacity=".7" />
          <Limb d="M56 60L70 57L86 61" w={10} />
          <Limb d="M54 63L67 68L80 74" w={10} />
          <Shoe at={[90, 61]} />
          <Shoe at={[85, 75]} tilt={25} />
          <path d="M31 47Q46 48 58 55L55 66Q42 64 28 58Z" />
          <Limb d="M32 54L21 45L14 36" w={6} />
          <Cap at={[25, 55]} dir={-1} />
          <Limb d="M30 49L19 40L12 32" w={6} />
          <Glove at={[12, 32]} />
          <Ball at={[9, 27]} r={3} />
        </g>
      );
    case "matches": // The bat raised to the crowd, a fist up with it.
      return (
        <g>
          <Ground />
          <Limb d="M45 60L42 76" w={11} />
          <Pad from={[42, 77]} to={[40, 88]} detail={detail} />
          <Shoe at={[38, 91]} dir={-1} />
          <Limb d="M52 60L56 76" w={11} />
          <Pad from={[56, 77]} to={[58, 88]} detail={detail} />
          <Shoe at={[61, 91]} />
          <Torso hip={[48, 60]} />
          <Limb d="M43 40L35 30L33 20" w={6.8} />
          <Glove at={[33, 18]} />
          <Helmet at={[49, 26]} detail={detail} />
          <Limb d="M56 39L64 29L67 20" w={6.8} />
          <Bat from={[67, 21]} to={[76, 1]} detail={detail} />
          <Glove at={[67, 20]} />
        </g>
      );
    default: // Honours: a trophy lifted high over the head.
      return (
        <g>
          <Ground />
          <Limb d="M45 61L42 76L41 89" w={10} />
          <Shoe at={[39, 91]} dir={-1} />
          <Limb d="M52 61L55 76L57 89" w={10} />
          <Shoe at={[59, 91]} />
          <Torso hip={[48, 61]} />
          <Limb d="M43 40L38 28L44 18" w={6.8} />
          <Limb d="M56 39L61 28L56 18" w={6.8} />
          <Cap at={[50, 27]} />
          <path d="M40 1H60V7Q60 15 50 16Q40 15 40 7Z" />
          <path d="M40 3Q33 3 35 9Q37 12 41 12M60 3Q67 3 65 9Q63 12 59 12" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M48 16h4v3h-4z" />
          <path d="M50 4.4l1.2 2.6 2.8.3-2.1 1.8.6 2.8-2.5-1.5-2.5 1.5.6-2.8-2.1-1.8 2.8-.3z" fill={detail} />
        </g>
      );
  }
}
