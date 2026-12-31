import { AWARD_ARTS, type AwardArt } from "./awardBadges";

// Awards a tournament gives beyond the built-in ones (third place,
// exceptional performer...), named by the organiser, with the picture they
// go with and whoever wins one; and the built-in memento's message and who
// it's for. Kept on this phone, for each tournament, so they're there when
// its labels are printed again.

export interface CustomAward {
  id: string;
  name: string;
  art: AwardArt;
  // As typed: a player or team, or "" for none yet.
  winner: string;
  // A line under the winner, e.g. "For outstanding performance".
  message: string;
}

// Starting points: a name and the picture that suits it.
export const CUSTOM_PRESETS: { name: string; art: AwardArt }[] = [
  { name: "3rd Place", art: "bronze" },
  { name: "Exceptional Performer", art: "mvp" },
  { name: "Chief Guest", art: "memento" },
  { name: "Best All-rounder", art: "mvp" },
  { name: "Best Wicket-keeper", art: "fielder" },
  { name: "Emerging Player", art: "batter" },
  { name: "Best Catch", art: "fielder" },
  { name: "Fair Play", art: "memento" },
];

// Messages a memento (or an award with its picture) often carries.
export const MESSAGE_PRESETS = [
  "In appreciation of your participation",
  "In appreciation of your valuable support",
  "In recognition of your valuable contribution",
  "With best compliments",
];

export const NAME_MAX = 40;
// Room for a few lines of thanks: it wraps on the label and the banner.
export const MESSAGE_MAX = 150;

// The words in lines of up to `width` characters, filled in turn (a longer
// word gets a line to itself).
function wrapAt(words: string[], width: number) {
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.length - 1;
    if (last >= 0 && lines[last].length + 1 + word.length <= width) lines[last] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
}

// A message in lines of up to `perLine` characters: as few as that takes,
// evened out so a long line doesn't sit over a short one, and a new line
// wherever one was typed.
export function messageLines(message: string, perLine: number): string[] {
  return message.split(/\r?\n/).flatMap((typed) => {
    const words = typed.split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const count = wrapAt(words, perLine).length;
    let width = Math.max(...words.map((word) => word.length));
    while (wrapAt(words, width).length > count) width++;
    return wrapAt(words, width);
  });
}

// The name on its label and banner, until one is typed.
export const UNNAMED = "Custom award";

const NEW_ART: AwardArt = "mvp";

export const newCustomAward = (): CustomAward => ({
  id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  name: "",
  art: NEW_ART,
  winner: "",
  message: "",
});

// Nothing put in it yet, as "+ New custom award" made it.
export const isBlank = (award: CustomAward) => !award.name.trim() && !award.winner.trim() && !award.message.trim() && award.art === NEW_ART;

// Labels for a list, no two alike (whatever their case): one that's
// repeated gets its detail after it ("3rd Place · Thunder XI"), and failing
// that a number ("Custom award (2)").
export function distinctLabels(items: { label: string; detail?: string | null }[]): string[] {
  const times = new Map<string, number>();
  for (const { label } of items) times.set(label.toLowerCase(), (times.get(label.toLowerCase()) ?? 0) + 1);
  const used = new Set<string>();
  return items.map(({ label, detail }) => {
    const base = (times.get(label.toLowerCase()) ?? 0) > 1 && detail ? `${label} · ${detail}` : label;
    let text = base;
    for (let n = 2; used.has(text.toLowerCase()); n++) text = `${base} (${n})`;
    used.add(text.toLowerCase());
    return text;
  });
}

const keyOf = (tournamentId: number) => `cv-custom-awards-${tournamentId}`;
const ARTS = new Set(AWARD_ARTS.map((a) => a.value));

export function loadCustomAwards(tournamentId: number): CustomAward[] {
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(tournamentId)) ?? "[]") as unknown;
    if (!Array.isArray(saved)) return [];
    // One left blank (a "+ New custom award" never filled in) isn't kept.
    return saved
      .filter(
        (a): a is CustomAward =>
          typeof a?.id === "string" &&
          typeof a.name === "string" &&
          ARTS.has(a.art) &&
          typeof a.winner === "string" &&
          typeof a.message === "string",
      )
      .filter((a) => !isBlank(a));
  } catch {
    // None kept, or unreadable.
    return [];
  }
}

export function saveCustomAwards(tournamentId: number, awards: CustomAward[]) {
  try {
    if (awards.length) localStorage.setItem(keyOf(tournamentId), JSON.stringify(awards));
    else localStorage.removeItem(keyOf(tournamentId));
  } catch {
    // Not kept; they still work while the sheet is open.
  }
}

// The tournament's memento: the tournament's logo and name, the message,
// and who it's given to ("" for one for anyone).
export interface Memento {
  recipient: string;
  message: string;
}

const FIRST_MEMENTO: Memento = { recipient: "", message: MESSAGE_PRESETS[0] };
const mementoKeyOf = (tournamentId: number) => `cv-memento-${tournamentId}`;

export function loadMemento(tournamentId: number): Memento {
  try {
    const saved = JSON.parse(localStorage.getItem(mementoKeyOf(tournamentId)) ?? "null") as Partial<Memento> | null;
    if (saved && typeof saved.recipient === "string" && typeof saved.message === "string") {
      return { recipient: saved.recipient, message: saved.message };
    }
  } catch {
    // None kept, or unreadable: start from the first.
  }
  return FIRST_MEMENTO;
}

export function saveMemento(tournamentId: number, memento: Memento) {
  try {
    localStorage.setItem(mementoKeyOf(tournamentId), JSON.stringify(memento));
  } catch {
    // Not kept; it still works while the sheet is open.
  }
}
