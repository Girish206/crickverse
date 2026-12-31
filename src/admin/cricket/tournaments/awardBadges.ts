// What's drawn for an award on its banner and trophy label, from the
// pictures in public/assets/awards. The gold badges are drawn on a player
// award's when there's no photo of the player to show; each says its award
// on a ribbon, so the banner's own award ribbon is left out. The trophies,
// gold for the champions, silver for the runners-up and bronze (the gold
// one, recoloured) for third place, go with the team's logo at a corner. A
// memento has the tournament's logo in the wreath; anything else the
// winner's photo, or their initials.
export type AwardArt = "batter" | "bowler" | "fielder" | "mvp" | "motm" | "gold" | "silver" | "bronze" | "memento" | "photo";

// For a custom award to pick from.
export const AWARD_ARTS: { value: AwardArt; label: string }[] = [
  { value: "batter", label: "Batter badge" },
  { value: "bowler", label: "Bowler badge" },
  { value: "fielder", label: "Fielder badge" },
  { value: "mvp", label: "MVP badge" },
  { value: "motm", label: "Man of the Match badge" },
  { value: "gold", label: "Gold trophy (winners)" },
  { value: "silver", label: "Silver trophy (runners-up)" },
  { value: "bronze", label: "Bronze trophy (3rd place)" },
  { value: "memento", label: "Memento (tournament logo)" },
  { value: "photo", label: "Winner's photo / initials" },
];

// The built-in awards' own, by name.
const BY_NAME: Record<string, AwardArt> = {
  mvp: "mvp",
  "best batter": "batter",
  "best bowler": "bowler",
  "best fielder": "fielder",
  "man of the match": "motm",
  champions: "gold",
  "runners-up": "silver",
};

export const artOf = (award: string): AwardArt => BY_NAME[award.trim().toLowerCase()] ?? "photo";

const BADGES: Partial<Record<AwardArt, string>> = { batter: "batter", bowler: "bowler", fielder: "fielder", mvp: "mvp", motm: "motm" };

export function badgeUrlOf(art: AwardArt): string | null {
  const badge = BADGES[art];
  return badge ? `/assets/awards/${badge}.webp` : null;
}

// The bronze one is the gold one, recoloured where it's drawn.
const TROPHIES: Partial<Record<AwardArt, string>> = { gold: "champions", silver: "runners-up", bronze: "champions" };

export function trophyUrlOf(art: AwardArt): string | null {
  const trophy = TROPHIES[art];
  return trophy ? `/assets/awards/${trophy}.webp` : null;
}
