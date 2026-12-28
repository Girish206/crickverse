// The pictures in public/assets/awards. The gold badges are drawn on a
// player award's banner and trophy label when there's no photo of the player
// to show; each says its award on a ribbon, so the banner's own award ribbon
// is left out. The trophies go on the champions' and runners-up's.
const BADGES: Record<string, string> = {
  mvp: "mvp",
  "best batter": "batter",
  "best bowler": "bowler",
  "best fielder": "fielder",
  "man of the match": "motm",
};

export function awardBadgeUrl(award: string): string | null {
  const badge = BADGES[award.trim().toLowerCase()];
  return badge ? `/assets/awards/${badge}.webp` : null;
}

// The trophy, gold for the champions and silver for the runners-up: on their
// banner and trophy label, with the team's logo at its corner if it has one.
const TROPHIES: Record<string, string> = {
  champions: "champions",
  "runners-up": "runners-up",
};

export function awardTrophyUrl(award: string): string | null {
  const trophy = TROPHIES[award.trim().toLowerCase()];
  return trophy ? `/assets/awards/${trophy}.webp` : null;
}
