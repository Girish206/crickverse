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

// A five-pointed star centred on (x, y), r its points' radius.
function starPath(x: number, y: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    const k = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(x + k * Math.cos(a)).toFixed(2)} ${(y + k * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

// `pose` is the badge's own (badges.ts POSES: a fifty raises the bat, a
// stumping is the keeper...), or its category's when it has none.
export function BadgeFigure({ pose, detail }: { pose: string; detail: string }) {
  switch (pose) {
    case "hundred": // Helmet off and held up, the bat raised with it.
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
          <circle cx="49" cy="26" r="6.6" />
          <Limb d="M43 40L35 31L32 22" w={6.8} />
          <Helmet at={[29, 13]} dir={-1} detail={detail} />
          <Glove at={[32, 21]} />
          <Limb d="M56 39L64 29L67 20" w={6.8} />
          <Bat from={[67, 21]} to={[76, 1]} detail={detail} />
          <Glove at={[67, 20]} />
        </g>
      );
    case "run": // Sprinting for the crease, the bat stretched out to ground it.
      return (
        <g>
          <Ground />
          <Stumps x={86} top={70} />
          <Limb d="M43 61L33 72" w={10.5} />
          <Pad from={[32, 73]} to={[20, 80]} detail={detail} />
          <Shoe at={[15, 81]} dir={-1} tilt={-25} />
          <Limb d="M49 61L60 69" w={10.5} />
          <Pad from={[61, 70]} to={[62, 86]} detail={detail} />
          <Shoe at={[64, 90]} />
          <Torso hip={[46, 61]} lean={7} />
          <Limb d="M50 41L43 50L37 57" w={6.8} />
          <Helmet at={[58, 28]} detail={detail} />
          <Limb d="M61 40L68 50L72 58" w={6.8} />
          <Bat from={[72, 59]} to={[84, 88]} detail={detail} />
          <Glove at={[72, 59]} />
          <path d="M14 60h-8M18 52h-9M16 68h-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeOpacity=".8" />
        </g>
      );
    case "ball-up": // The ball held up to the crowd after a five-for.
      return (
        <g>
          <Ground />
          <Stumps x={82} />
          <Limb d="M45 61L42 76L41 89" w={10} />
          <Shoe at={[39, 91]} dir={-1} />
          <Limb d="M52 61L55 76L57 89" w={10} />
          <Shoe at={[59, 91]} />
          <Torso hip={[48, 61]} />
          <Limb d="M43 40L36 50L42 58" w={6.8} />
          <Cap at={[50, 27]} />
          <Limb d="M56 39L63 27L64 15" w={6.8} />
          <Ball at={[64, 10]} r={3.6} />
        </g>
      );
    case "bowled": // The stumps sent flying, bails in the air.
      return (
        <g>
          <Ground />
          <path d="M40 92L36 46M50 92L54 44M60 92L68 49" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          <path d="M36 32l8 -3M58 26l8 3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M43 38q2-4 6-5M57 35q3-3 6-2" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeOpacity=".75" />
          <Ball at={[24, 82]} r={4} />
          <path d="M18 82h-10M18 76h-7M18 88h-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeOpacity=".8" />
          <g fill="currentColor" opacity=".75">
            <circle cx="74" cy="20" r="1.4" />
            <circle cx="28" cy="22" r="1.4" />
            <circle cx="80" cy="38" r="1.1" />
          </g>
        </g>
      );
    case "catch": // A high catch, both hands up together round the ball.
      return (
        <g>
          <Ground />
          <Limb d="M45 61L41 76L39 89" w={10} />
          <Shoe at={[37, 91]} dir={-1} />
          <Limb d="M52 61L57 76L60 89" w={10} />
          <Shoe at={[62, 91]} />
          <Torso hip={[48, 61]} lean={-2} />
          <Cap at={[48, 27]} />
          <Limb d="M43 40L35 28L45 14" w={6.8} />
          <Limb d="M55 39L63 27L53 14" w={6.8} />
          <Glove at={[48.5, 14]} />
          <Ball at={[48.5, 8]} r={3} />
        </g>
      );
    case "keeper": // The keeper behind the stumps, gloves whipping the bails off.
      return (
        <g>
          <Ground />
          <Stumps x={76} top={68} />
          <path d="M80 59l5-3M86 63l5-1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <Limb d="M38 70L50 76" w={11} />
          <Pad from={[51, 77]} to={[48, 88]} detail={detail} />
          <Shoe at={[50, 91]} />
          <Limb d="M33 72L30 80" w={11} />
          <Pad from={[30, 80]} to={[26, 88]} detail={detail} />
          <Shoe at={[24, 91]} dir={-1} />
          <Torso hip={[37, 72]} lean={9} />
          <Limb d="M44 52L57 59L68 63" w={6.8} />
          <Helmet at={[50, 39]} detail={detail} />
          <Limb d="M52 50L62 58L70 66" w={6.8} />
          <circle cx="70" cy="63" r="5.2" />
          <circle cx="72" cy="67" r="5.2" />
        </g>
      );
    case "walkout": // Walking out to bat, the bat over the shoulder.
      return (
        <g>
          <Ground />
          <Bat from={[61, 40]} to={[33, 11]} detail={detail} />
          <Limb d="M45 60L40 76" w={11} />
          <Pad from={[40, 77]} to={[35, 88]} detail={detail} />
          <Shoe at={[34, 91]} dir={-1} />
          <Limb d="M51 60L58 76" w={11} />
          <Pad from={[58, 77]} to={[62, 88]} detail={detail} />
          <Shoe at={[64, 91]} />
          <Torso hip={[48, 60]} />
          <Limb d="M43 40L39 52L42 62" w={6.8} />
          <Glove at={[42, 63]} />
          <Helmet at={[51, 26]} detail={detail} />
          <Limb d="M56 39L64 46L61 40" w={6.8} />
          <Glove at={[61, 40]} />
        </g>
      );
    case "celebrate": // A leap off the ground, both fists up.
      return (
        <g>
          <ellipse cx="50" cy="93" rx="18" ry="2.2" opacity=".55" />
          <Limb d="M45 58L37 69L42 80" w={10} />
          <Shoe at={[42, 83]} dir={-1} tilt={-20} />
          <Limb d="M52 58L61 67L58 79" w={10} />
          <Shoe at={[59, 82]} tilt={15} />
          <Torso hip={[48, 58]} />
          <Cap at={[50, 23]} />
          <Limb d="M43 37L34 28L31 16" w={6.8} />
          <Glove at={[31, 14]} />
          <Limb d="M56 36L65 27L69 15" w={6.8} />
          <Glove at={[69, 13]} />
        </g>
      );
    case "captain": // The skipper setting the field: one arm out, pointing.
      return (
        <g>
          <Ground />
          <Limb d="M45 61L42 76L40 89" w={10} />
          <Shoe at={[38, 91]} dir={-1} />
          <Limb d="M52 61L55 76L57 89" w={10} />
          <Shoe at={[59, 91]} />
          <Torso hip={[48, 61]} />
          <Limb d="M43 40L36 50L42 58" w={6.8} />
          <Cap at={[50, 27]} />
          <Limb d="M55 39L69 36L82 32" w={6.8} />
          <path d="M83 31.5L89 30" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <g fill="currentColor" opacity=".75">
            <circle cx="88" cy="52" r="2" />
            <circle cx="80" cy="66" r="2" />
            <circle cx="90" cy="78" r="2" />
          </g>
        </g>
      );
    case "star": // Arms up in a V under a star.
      return (
        <g>
          <Ground />
          <Limb d="M45 61L40 76L37 89" w={10} />
          <Shoe at={[35, 91]} dir={-1} />
          <Limb d="M52 61L57 76L61 89" w={10} />
          <Shoe at={[63, 91]} />
          <Torso hip={[48, 61]} />
          <Cap at={[50, 27]} />
          <Limb d="M43 40L33 29L27 18" w={6.8} />
          <Glove at={[26, 16]} />
          <Limb d="M56 39L66 29L73 18" w={6.8} />
          <Glove at={[74, 16]} />
          <path d={starPath(50, 9, 9)} />
        </g>
      );
    case "allrounder": // Bat in one hand, ball held up in the other.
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
          <Limb d="M43 40L35 50L30 58" w={6.8} />
          <Bat from={[30, 58]} to={[22, 90]} detail={detail} />
          <Glove at={[30, 58]} />
          <Cap at={[50, 26]} />
          <Limb d="M56 39L64 29L67 19" w={6.8} />
          <Ball at={[67, 14]} r={3.6} />
        </g>
      );
    case "medal": // Standing tall, a medal on the chest.
      return (
        <g>
          <Ground />
          <Limb d="M45 61L43 76L42 89" w={10} />
          <Shoe at={[40, 91]} dir={-1} />
          <Limb d="M52 61L54 76L55 89" w={10} />
          <Shoe at={[57, 91]} />
          <Torso hip={[48, 61]} />
          <Limb d="M43 40L39 53L39 64" w={6.8} />
          <Limb d="M56 39L60 52L60 63" w={6.8} />
          <Cap at={[50, 27]} />
          <path d="M45 36L50 47L55 36" fill="none" stroke={detail} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="50" cy="51" r="4.6" fill={detail} />
          <path d={starPath(50, 51, 2.6)} />
        </g>
      );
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
    case "raise": // The bat raised to the crowd, a fist up with it.
    case "matches":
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
    default: // Honours, "trophy": a trophy lifted high over the head.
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
