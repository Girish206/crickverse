import type { CricketBadge } from "../../../api/types";

// How each badge looks and reads. Which badges a player has, and the
// milestones of each career ladder, come from the server (cricket-badges.ts
// there), which holds the rules; the "rule" text here says the same in words.

export interface FeatInfo {
  name: string;
  icon: string;
  rule: string;
  // What its best figure counts ("runs", "sixes"...), if it keeps one.
  unit?: string;
}

// Badges for a feat in one match.
export const FEATS: Record<string, FeatInfo> = {
  thirty: { name: "Thirty Club", icon: "fa-baseball-bat-ball", rule: "30 to 49 runs in an innings", unit: "runs" },
  fifty: { name: "Half Ton", icon: "fa-fire", rule: "50 to 99 runs in an innings", unit: "runs" },
  hundred: { name: "Three Figures", icon: "fa-crown", rule: "100 or more runs in an innings", unit: "runs" },
  quickfire: { name: "Rapid Fire", icon: "fa-bolt", rule: "30 or more runs at a strike rate of 200 or more", unit: "runs" },
  finisher: { name: "Chase Closer", icon: "fa-flag-checkered", rule: "Not out at the end of a winning chase", unit: "runs" },
  "boundary-rush": { name: "Boundary Blitz", icon: "fa-bullseye", rule: "5 or more fours in an innings", unit: "fours" },
  "six-hitter": { name: "Six Shooter", icon: "fa-meteor", rule: "3 to 5 sixes in an innings", unit: "sixes" },
  "six-machine": { name: "Six Fest", icon: "fa-rocket", rule: "6 or more sixes in an innings", unit: "sixes" },
  "six-in-a-row": { name: "Triple Max", icon: "fa-burst", rule: "3 sixes off 3 balls in a row" },
  "three-wickets": { name: "Triple Strike", icon: "fa-baseball", rule: "3 wickets in a match", unit: "wickets" },
  "four-wickets": { name: "Four Scalps", icon: "fa-bowling-ball", rule: "4 wickets in a match", unit: "wickets" },
  "five-wickets": { name: "Fifer", icon: "fa-explosion", rule: "5 or more wickets in a match", unit: "wickets" },
  "hat-trick": { name: "Hat-trick Hero", icon: "fa-hat-wizard", rule: "3 wickets off 3 balls in a row" },
  maiden: { name: "Dot Wall", icon: "fa-shield", rule: "A full over with no runs given away", unit: "maidens" },
  "wicket-maiden": { name: "Silent Assassin", icon: "fa-shield-halved", rule: "A maiden over that took a wicket", unit: "maidens" },
  "tight-spell": { name: "Run Miser", icon: "fa-lock", rule: "2 or more overs at an economy of 4 or less" },
  "safe-hands": { name: "Catch Trio", icon: "fa-hand", rule: "3 or more catches in a match", unit: "catches" },
  gloves: { name: "Lightning Gloves", icon: "fa-mitten", rule: "A stumping", unit: "stumpings" },
  "all-rounder": { name: "Two-way Star", icon: "fa-scale-balanced", rule: "30 or more runs and 2 or more wickets in a match" },
  "player-of-match": { name: "Star Performer", icon: "fa-star", rule: "Named Player of the Match" },
  champion: { name: "Champions", icon: "fa-trophy", rule: "Won a tournament final" },
  "runner-up": { name: "Finalist", icon: "fa-medal", rule: "Played in a final and finished second" },
};

// A career ladder: each milestone its own badge, with its own name (one per
// step of the server's ladder, in order).
export interface LadderInfo {
  label: string;
  // "Hit 150 sixes", "Play 25 matches": the verb and what's counted.
  verb: string;
  unit: string;
  names: string[];
}

export const LADDERS: Record<string, LadderInfo> = {
  "career-runs": {
    label: "Career runs",
    verb: "Score",
    unit: "runs",
    names: [
      "Opening Account",
      "Century Club",
      "Crease Keeper",
      "Run Collector",
      "Steady Accumulator",
      "Thousand Club",
      "Run Mountain",
      "Double Grand",
      "Scoreboard Mover",
      "Run Emperor",
      "Willow Master",
      "Batting Immortal",
    ],
  },
  "career-fours": {
    label: "Career fours",
    verb: "Hit",
    unit: "fours",
    names: [
      "Gap Finder",
      "Rope Kisser",
      "Cover Driver",
      "Boundary Hunter",
      "Fence Rattler",
      "Four Factory",
      "Carpet Rider",
      "Boundary Baron",
      "Rope Ruler",
    ],
  },
  "career-sixes": {
    label: "Career sixes",
    verb: "Hit",
    unit: "sixes",
    names: [
      "Lift Off",
      "Sky Seeker",
      "Cloud Breaker",
      "Roof Raiser",
      "Maximum Man",
      "Orbit Launcher",
      "Stadium Clearer",
      "Moon Shot",
      "Galaxy Hitter",
      "Sky King",
    ],
  },
  "career-wickets": {
    label: "Career wickets",
    verb: "Take",
    unit: "wickets",
    names: [
      "First Strike",
      "Stump Rattler",
      "Wicket Hunter",
      "Spell Binder",
      "Seam Sorcerer",
      "Century of Scalps",
      "Batting Wrecker",
      "Bail Breaker",
      "Wicket Warlord",
      "Bowling Legend",
    ],
  },
  "career-catches": {
    label: "Career catches",
    verb: "Take",
    unit: "catches",
    names: ["Safe Pair", "Catch Collector", "Ring Guard", "Boundary Rider", "Fielding Ace", "Catch Legend"],
  },
  "career-matches": {
    label: "Matches played",
    verb: "Play",
    unit: "matches",
    names: [
      "Fresh Whites",
      "Team Regular",
      "Seasoned Pro",
      "Fifty Not Out",
      "Dressing Room Elder",
      "Century of Matches",
      "Club Stalwart",
      "Iron Player",
      "Evergreen",
      "Living Legend",
    ],
  },
  "career-wins": {
    label: "Matches won",
    verb: "Win",
    unit: "matches",
    names: [
      "Winning Start",
      "Victory Lap",
      "Serial Winner",
      "Winning Machine",
      "Unstoppable",
      "Century of Wins",
      "Dynasty Builder",
      "Winning Legend",
    ],
  },
  "career-captain-wins": {
    label: "Wins as captain",
    verb: "Win",
    unit: "matches as captain",
    names: ["Skipper's First", "Field Setter", "Tactician", "Inspiring Leader", "Master Skipper", "Captain Courage", "Captain Supreme"],
  },
  "career-potm": {
    label: "Player of the Match awards",
    verb: "Win",
    unit: "Player of the Match awards",
    names: ["Star of the Day", "Crowd Favourite", "Game Changer", "Match Hero", "Big Stage Player", "Superstar", "Hall of Famer"],
  },
};

// The profile's badge cards: each groups a theme's ladders and feats, and
// gives its medals their colours (the theme's CSS class in badges.css).
export interface BadgeCategory {
  key: string;
  title: string;
  icon: string;
  ladders: string[];
  feats: string[];
}

export const CATEGORIES: BadgeCategory[] = [
  { key: "runs", title: "Runs", icon: "fa-baseball-bat-ball", ladders: ["career-runs"], feats: ["thirty", "fifty", "hundred", "quickfire", "finisher"] },
  { key: "fours", title: "Fours", icon: "fa-bullseye", ladders: ["career-fours"], feats: ["boundary-rush"] },
  { key: "sixes", title: "Sixes", icon: "fa-rocket", ladders: ["career-sixes"], feats: ["six-hitter", "six-machine", "six-in-a-row"] },
  {
    key: "wickets",
    title: "Wickets",
    icon: "fa-baseball",
    ladders: ["career-wickets"],
    feats: ["three-wickets", "four-wickets", "five-wickets", "hat-trick", "maiden", "wicket-maiden", "tight-spell"],
  },
  { key: "fielding", title: "Fielding", icon: "fa-hand", ladders: ["career-catches"], feats: ["safe-hands", "gloves"] },
  { key: "matches", title: "Matches & Wins", icon: "fa-calendar-check", ladders: ["career-matches", "career-wins"], feats: ["all-rounder"] },
  {
    key: "honours",
    title: "Honours",
    icon: "fa-trophy",
    ladders: ["career-potm", "career-captain-wins"],
    feats: ["player-of-match", "champion", "runner-up"],
  },
];

// The silhouette on each badge's medal (BadgeFigure's poses), so it shows what
// the badge is for: a fifty raises the bat, a stumping is the keeper, matches
// played walk out to bat. A badge not listed takes its category's.
const POSES: Record<string, string> = {
  "career-runs": "runs",
  thirty: "runs",
  fifty: "raise",
  hundred: "hundred",
  quickfire: "sixes",
  finisher: "run",
  "career-fours": "fours",
  "boundary-rush": "fours",
  "career-sixes": "sixes",
  "career-wickets": "wickets",
  "five-wickets": "ball-up",
  "hat-trick": "bowled",
  "career-catches": "fielding",
  "safe-hands": "catch",
  gloves: "keeper",
  "career-matches": "walkout",
  "career-wins": "celebrate",
  "all-rounder": "allrounder",
  "career-captain-wins": "captain",
  "career-potm": "star",
  "player-of-match": "star",
  champion: "trophy",
  "runner-up": "medal",
};
const poseOf = (key: string, category: BadgeCategory) => POSES[key] ?? category.key;

// A milestone's metal, by how far up its ladder it is: the first fifth
// bronze, then silver, gold, platinum and diamond.
export const METALS = ["bronze", "silver", "gold", "platinum", "diamond"] as const;
export const metalOf = (step: number, steps: number) => METALS[Math.min(4, Math.floor((step * 5) / Math.max(1, steps)))];

// A milestone's figure on its medal: 1500 as "1.5K".
export const markText = (mark: number) =>
  mark >= 1000 ? `${Number.isInteger(mark / 1000) ? mark / 1000 : (mark / 1000).toFixed(1)}K` : String(mark);

// ---------- Every badge as one item ----------

// One badge to draw and open: a milestone of a career ladder, or a feat.
export interface Item {
  id: string;
  category: BadgeCategory;
  // The silhouette on its medal (see POSES).
  pose: string;
  name: string;
  figure?: string;
  icon?: string;
  metal: string;
  unlocked: boolean;
  // What it takes: "Hit 150 sixes", "3 sixes off 3 balls in a row".
  rule: string;
  // When and where it was (last) unlocked.
  at: string | null;
  matchId: number | null;
  // Milestones: the total so far and the one it needs.
  current?: number;
  target?: number;
  // What's counted ("runs", "matches as captain").
  unit?: string;
  // Feats: times earned and the best figure.
  count?: number;
  best?: string | null;
  // Milestones: their ladder (to step along in the viewer) and place on it.
  ladder?: Item[];
  step?: number;
  // Match badges: the category's others, in the order its card shows them (to
  // swipe along in the viewer).
  row?: Item[];
}

export function ladderItems(category: BadgeCategory, key: string, badge: CricketBadge): Item[] {
  const info = LADDERS[key];
  const marks = badge.marks ?? [];
  const tier = badge.tier ?? 0;
  const items = marks.map((mark, i): Item => ({
    id: `${key}:${mark}`,
    category,
    pose: poseOf(key, category),
    name: info.names[i] ?? `${markText(mark)} ${info.unit}`,
    figure: markText(mark),
    metal: metalOf(i, marks.length),
    unlocked: i < tier,
    rule: `${info.verb} ${mark} ${info.unit}`,
    at: badge.reached?.[i]?.at ?? null,
    matchId: badge.reached?.[i]?.matchId ?? null,
    current: badge.count,
    target: mark,
    unit: info.unit,
    step: i,
  }));
  for (const item of items) item.ladder = items;
  return items;
}

export function featItem(category: BadgeCategory, key: string, badge: CricketBadge | undefined): Item {
  const info = FEATS[key];
  const count = badge?.count ?? 0;
  return {
    id: key,
    category,
    pose: poseOf(key, category),
    name: info.name,
    icon: info.icon,
    metal: count >= 10 ? "gold" : count >= 3 ? "silver" : "bronze",
    unlocked: count > 0,
    rule: info.rule,
    at: badge?.at ?? null,
    matchId: badge?.matchId ?? null,
    count,
    best: badge?.best != null && info.unit ? `${badge.best} ${info.unit}` : null,
  };
}

export function itemsOf(byKey: Map<string, CricketBadge>) {
  return CATEGORIES.map((category) => {
    const ladders = category.ladders.flatMap((key) => {
      const badge = byKey.get(key);
      return badge?.marks ? [{ key, items: ladderItems(category, key, badge), badge }] : [];
    });
    // The ones they've earned first (most often first), then the rest.
    const made = category.feats.map((key) => featItem(category, key, byKey.get(key)));
    const feats = [...made.filter((f) => f.unlocked).sort((a, b) => (b.count ?? 0) - (a.count ?? 0)), ...made.filter((f) => !f.unlocked)];
    for (const feat of feats) feat.row = feats;
    const all = [...ladders.flatMap((l) => l.items), ...feats];
    return { category, ladders, feats, all, unlocked: all.filter((i) => i.unlocked).length };
  });
}

// Every badge of a player as items, flat: each ladder's milestones and the feats.
export const badgeItems = (badges: CricketBadge[]) => itemsOf(new Map(badges.map((b) => [b.key, b]))).flatMap((g) => g.all);
