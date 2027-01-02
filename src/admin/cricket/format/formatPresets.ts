import type {
  CricketBracketSlot,
  CricketFormat,
  CricketMatchStage,
  CricketPhase,
  CricketTeamSource,
} from "../../../api/types";

// How a tournament is played, as two choices the organiser combines: the
// first round (a league, groups, groups then a super league, a straight
// knockout, a series) and the knockouts after it (none, a final, an
// eliminator, IPL playoffs, semi-finals, quarter-finals...). Any first round
// with a table can end in any of the knockouts its teams fit. The options
// tune it (legs, groups, who goes through).

export type OpeningId = "league" | "groups" | "groups-super" | "knockout" | "series" | "tri-series";
export type FinishId = "none" | "final" | "eliminator" | "ipl" | "semis" | "quarters" | "r16";

// What's stored as the format's preset: one of the original fixed formats'
// names when the choices come to one of them (so formats saved before keep
// working as they were), else "<first round>+<knockouts>".
export type PresetId = string;

export interface PresetOptions {
  // Times each pair meets in the league / groups.
  legs: number;
  // Instead: each team plays just this many league / group matches.
  matchesPerTeam: number | null;
  // Or no set number: teams play as many as the organiser adds, until they
  // end the league / groups (matches added by hand only).
  flexible: boolean;
  groupCount: number;
  // Groups + super league: how many go through from each group. (Elsewhere
  // it follows from the knockouts: see throughPerGroup.)
  qualify: number;
  seriesLength: number;
  // Semi-final formats: the losing semi-finalists play for 3rd.
  thirdPlace: boolean;
  // The knockouts after the first round.
  finish: FinishId;
}

export interface Opening {
  id: OpeningId;
  name: string;
  note: string;
  icon: string;
  // Why it doesn't fit this many teams (null = it does).
  unfit: (teamCount: number) => string | null;
  // Whether the first phase is groups the organiser fills (vs one league).
  usesGroups: boolean;
  // Whether knockouts can follow it (a table to take the teams from).
  hasFinish: boolean;
  defaults: (teamCount: number) => PresetOptions;
}

export interface Finish {
  id: FinishId;
  name: string;
  note: string;
  icon: string;
  // How many teams it takes.
  seeds: number;
}

const base: PresetOptions = {
  legs: 1,
  matchesPerTeam: null,
  flexible: false,
  groupCount: 1,
  qualify: 0,
  seriesLength: 3,
  thirdPlace: false,
  finish: "none",
};

const atLeast = (min: number) => (teamCount: number) => (teamCount < min ? `Needs at least ${min} teams` : null);

export const FINISHES: Finish[] = [
  { id: "none", name: "No knockouts", note: "The table decides it", icon: "fa-table-list", seeds: 0 },
  { id: "final", name: "Final", note: "The top two meet in the Final", icon: "fa-trophy", seeds: 2 },
  {
    id: "eliminator",
    name: "Eliminator + Final",
    note: "2nd v 3rd in the Eliminator; the winner meets the top team in the Final",
    icon: "fa-stairs",
    seeds: 3,
  },
  {
    id: "ipl",
    name: "IPL playoffs",
    note: "Qualifier 1, Eliminator, Qualifier 2 and the Final for the top four",
    icon: "fa-flag-checkered",
    seeds: 4,
  },
  { id: "semis", name: "Semi-finals + Final", note: "1st v 4th and 2nd v 3rd, then the Final", icon: "fa-medal", seeds: 4 },
  { id: "quarters", name: "Quarter-finals onwards", note: "The top eight: quarter-finals, semi-finals and the Final", icon: "fa-sitemap", seeds: 8 },
  { id: "r16", name: "Round of 16 onwards", note: "The top sixteen: round of 16, quarter-finals, semi-finals and the Final", icon: "fa-sitemap", seeds: 16 },
];

export const finishOf = (id: string) => FINISHES.find((finish) => finish.id === id);

export const OPENINGS: Opening[] = [
  {
    id: "league",
    name: "League",
    note: "Everyone in one table, then the knockouts you choose",
    icon: "fa-list-ol",
    unfit: atLeast(3),
    usesGroups: false,
    hasFinish: true,
    defaults: (teamCount) => ({ ...base, finish: teamCount >= 4 ? "ipl" : "final" }),
  },
  {
    id: "groups",
    name: "Groups",
    note: "Teams split into groups, then the knockouts you choose, with the group toppers crossing over",
    icon: "fa-layer-group",
    unfit: atLeast(4),
    usesGroups: true,
    hasFinish: true,
    defaults: (teamCount) =>
      teamCount >= 12 ? { ...base, groupCount: 4, finish: "quarters" } : { ...base, groupCount: 2, finish: "semis" },
  },
  {
    id: "groups-super",
    name: "Groups + super league",
    note: "Groups, then the qualifiers play a super league (Super 4 / 6 / 8), then the knockouts you choose",
    icon: "fa-star",
    unfit: atLeast(6),
    usesGroups: true,
    hasFinish: true,
    defaults: (teamCount) => ({ ...base, groupCount: 2, qualify: teamCount >= 8 ? 3 : 2, finish: "semis" }),
  },
  {
    id: "knockout",
    name: "Straight knockout",
    note: "Lose and you're out — any number of teams; the top seeds get a bye when it doesn't divide evenly",
    icon: "fa-sitemap",
    unfit: atLeast(2),
    usesGroups: false,
    hasFinish: false,
    defaults: () => base,
  },
  {
    id: "series",
    name: "Bilateral series",
    note: "Two teams play a best-of series",
    icon: "fa-right-left",
    unfit: (teamCount) => (teamCount === 2 ? null : "Needs exactly 2 teams"),
    usesGroups: false,
    hasFinish: false,
    defaults: () => base,
  },
  {
    id: "tri-series",
    name: "Tri-series",
    note: "Three teams play each other twice, then the knockouts you choose",
    icon: "fa-circle-nodes",
    unfit: (teamCount) => (teamCount === 3 ? null : "Needs exactly 3 teams"),
    usesGroups: false,
    hasFinish: true,
    defaults: () => ({ ...base, legs: 2, finish: "final" }),
  },
];

export const openingOf = (id: string) => OPENINGS.find((opening) => opening.id === id);

// The original fixed formats, as a first round and knockouts.
const LEGACY: Record<string, { opening: OpeningId; finish: FinishId }> = {
  ipl: { opening: "league", finish: "ipl" },
  "league-semis": { opening: "league", finish: "semis" },
  "league-final": { opening: "league", finish: "final" },
  "league-eliminator": { opening: "league", finish: "eliminator" },
  "groups-knockout": { opening: "groups", finish: "semis" },
  "groups-super": { opening: "groups-super", finish: "semis" },
  knockout: { opening: "knockout", finish: "none" },
  series: { opening: "series", finish: "none" },
  "tri-series": { opening: "tri-series", finish: "final" },
};

// The first round and knockouts a stored preset stands for. An old groups +
// knockouts format's bracket followed from who went through, so its
// knockouts come from the format itself (see optionsOf).
export function parsePreset(preset: string | null | undefined): { opening: OpeningId; finish: FinishId } | null {
  if (!preset) return null;
  if (LEGACY[preset]) return LEGACY[preset];
  const [opening, finish] = preset.split("+");
  return openingOf(opening) && finishOf(finish) ? { opening: opening as OpeningId, finish: finish as FinishId } : null;
}

// The preset to store for these choices: the original name where they come
// to one of the original formats.
export function presetIdOf(opening: OpeningId, options: PresetOptions): PresetId {
  const { finish } = options;
  if (opening === "knockout" || opening === "series") return opening;
  if (opening === "league") {
    const names: Partial<Record<FinishId, string>> = {
      ipl: "ipl",
      semis: "league-semis",
      final: "league-final",
      eliminator: "league-eliminator",
    };
    if (names[finish]) return names[finish]!;
  }
  if (opening === "tri-series" && finish === "final") return "tri-series";
  if (opening === "groups" && ["final", "semis", "quarters"].includes(finish) && throughPerGroup(opening, options) <= 2) {
    return "groups-knockout";
  }
  if (opening === "groups-super" && finish === "semis") return "groups-super";
  return `${opening}+${finish}`;
}

// How many go through from each group (or the league) to the next round:
// the super league's choice, or what the knockouts take, split evenly
// across the groups.
export function throughPerGroup(opening: OpeningId, options: PresetOptions) {
  if (opening === "groups-super") return options.qualify;
  const seeds = finishOf(options.finish)?.seeds ?? 0;
  return opening === "groups" ? seeds / Math.max(1, options.groupCount) : seeds;
}

// Why these knockouts can't follow this first round (null = they can):
// the teams they take have to be there to take.
export function finishProblem(opening: OpeningId, finish: FinishId, options: PresetOptions, groupSizes: number[]): string | null {
  const seeds = finishOf(finish)?.seeds ?? 0;
  if (seeds === 0) return null;
  const teamCount = groupSizes.reduce((sum, size) => sum + size, 0);
  if (opening === "groups") {
    const groups = groupSizes.length;
    if (seeds % groups !== 0) return `Takes ${seeds} teams, which don't split evenly across ${groups} groups`;
    const each = seeds / groups;
    if (Math.min(...groupSizes) <= each) return `Takes the top ${each} of each group, so every group needs more than ${each} teams`;
    return null;
  }
  if (opening === "groups-super") {
    const superCount = options.qualify * groupSizes.length;
    return seeds > superCount ? `Takes ${seeds} teams; the super league has ${superCount}` : null;
  }
  return seeds > teamCount ? `Needs at least ${seeds} teams` : null;
}

export const GROUP_NAMES = ["A", "B", "C", "D", "E", "F", "G", "H"];

const rank = (phaseId: string, group: string | null, place: number): CricketTeamSource => ({
  from: "rank",
  phaseId,
  group,
  rank: place,
});
const winner = (slot: string): CricketTeamSource => ({ from: "winner", slot });
const loser = (slot: string): CricketTeamSource => ({ from: "loser", slot });

const slot = (
  code: string,
  label: string,
  stage: CricketMatchStage,
  home: CricketTeamSource,
  away: CricketTeamSource,
): CricketBracketSlot => ({ code, label, stage, home, away });

function roundRobin(id: string, name: string, groups: number[][], legs: number, qualify: number): CricketPhase {
  return {
    id,
    name,
    kind: "round-robin",
    groups: groups.map((teamIndexes, index) => ({ name: GROUP_NAMES[index], teamIndexes, seeds: [] })),
    legs,
    qualify,
    carryPoints: false,
    slots: [],
  };
}

const knockout = (id: string, name: string, slots: CricketBracketSlot[]): CricketPhase => ({
  id,
  name,
  kind: "knockout",
  groups: [],
  legs: 1,
  qualify: 0,
  carryPoints: false,
  slots,
});

// Semis from four places (1v4, 2v3), the optional 3rd-place match and the Final.
function semisAndFinal(places: CricketTeamSource[], thirdPlace: boolean) {
  const [first, second, third, fourth] = places;
  return [
    slot("SF1", "Semi-final 1", "semi-final", first, fourth),
    slot("SF2", "Semi-final 2", "semi-final", second, third),
    ...(thirdPlace ? [slot("3P", "3rd Place", "third-place", loser("SF1"), loser("SF2"))] : []),
    slot("F", "Final", "final", winner("SF1"), winner("SF2")),
  ];
}

// Bracket order for n seeds (a power of two) so 1 and 2 can only meet in the
// final: 1v8, 4v5, 2v7, 3v6 for eight.
function bracketOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const next = order.length * 2 + 1;
    order = order.flatMap((seed) => [seed, next - seed]);
  }
  return order;
}

const ROUNDS: { stage: CricketMatchStage; prefix: string; label: string }[] = [
  { stage: "final", prefix: "F", label: "Final" },
  { stage: "semi-final", prefix: "SF", label: "Semi-final" },
  { stage: "quarter-final", prefix: "QF", label: "Quarter-final" },
  { stage: "round-of-16", prefix: "R", label: "Round of 16" },
];

// A bracket over the seeds, in seed order, round by round. With a team
// count that isn't a power of two the bracket is drawn for the next one up
// and the missing places are byes: the top seeds go straight into the
// second round (their source is the seed itself), so the first round has
// only the teams that need to play.
function bracket(seeds: CricketTeamSource[], thirdPlace: boolean): CricketBracketSlot[] {
  const size = 2 ** Math.ceil(Math.log2(seeds.length));
  const rounds = Math.log2(size);
  const order = bracketOrder(size);
  const slots: CricketBracketSlot[] = [];
  // Who fills each place of the round being drawn: a seed (or null for a
  // bye) in the first round, then the winner of the place pair before.
  let places: (CricketTeamSource | null)[] = order.map((seed) => seeds[seed - 1] ?? null);
  // The round before's matches, for the 3rd-place match (only when both
  // semi-finals are played — a bye leaves no loser).
  let previousWinners: string[] = [];
  for (let round = rounds - 1; round >= 0; round -= 1) {
    const { stage, prefix, label } = ROUNDS[round];
    const pairs = Array.from({ length: places.length / 2 }, (_, i) => [places[i * 2], places[i * 2 + 1]] as const);
    const played = pairs.filter(([home, away]) => home && away).length;
    let number = 0;
    const next: (CricketTeamSource | null)[] = [];
    const winners: string[] = [];
    for (const [home, away] of pairs) {
      if (!home || !away) {
        // A bye: whoever is there goes through without playing.
        next.push(home ?? away);
        continue;
      }
      number += 1;
      const code = played === 1 ? (round === 0 ? prefix : `${prefix}1`) : `${prefix}${number}`;
      if (round === 0 && thirdPlace && previousWinners.length === 2) {
        slots.push(slot("3P", "3rd Place", "third-place", loser(previousWinners[0]), loser(previousWinners[1])));
      }
      slots.push(slot(code, played === 1 ? label : `${label} ${number}`, stage, home, away));
      next.push(winner(code));
      winners.push(code);
    }
    previousWinners = pairs.length === 2 && winners.length === 2 ? winners : [];
    places = next;
  }
  return slots;
}

// The draw (team indexes in seed order) a knockout phase was built from:
// the same bracket drawn over seed numbers, matched slot by slot.
export function knockoutDraw(phase: CricketPhase): number[] {
  const teams = phase.slots.flatMap((s) => [s.home, s.away]).filter((source) => source.from === "team");
  if (teams.length < 2) return [];
  const numbered = Array.from({ length: teams.length }, (_, i): CricketTeamSource => ({ from: "team", teamIndex: i }));
  const plan = teams.length === 2 ? [slot("F", "Final", "final", numbered[0], numbered[1])] : bracket(numbered, false);
  const draw: number[] = [];
  const real = phase.slots.filter((s) => s.stage !== "third-place");
  plan.forEach((planned, i) => {
    const actual = real[i];
    if (!actual) return;
    for (const side of ["home", "away"] as const) {
      const seed = planned[side];
      const team = actual[side];
      if (seed.from === "team" && team.from === "team") draw[seed.teamIndex] = team.teamIndex;
    }
  });
  return draw.length === teams.length && draw.every((teamIndex) => teamIndex !== undefined) ? draw : teams.map((s) => (s as { teamIndex: number }).teamIndex);
}

// Crossover from groups, in bracket seed order: the group winners first,
// then each runner-up placed to meet the winner of the paired group (A1 v
// B2, B1 v A2, C1 v D2, D1 v C2), so two from one group meet in the final
// at the earliest; further places follow the same way, turn and turn about.
function crossover(groupCount: number, qualify: number, phaseId: string): CricketTeamSource[] {
  const names = GROUP_NAMES.slice(0, groupCount);
  // An odd number of groups has no pairs to cross.
  const partner = (i: number) => (groupCount % 2 === 0 ? i ^ 1 : i);
  return Array.from({ length: qualify }, (_, place) =>
    place % 2 === 0
      ? names.map((name) => rank(phaseId, name, place + 1))
      : names.map((_, j) => rank(phaseId, names[partner(groupCount - 1 - j)], place + 1)),
  ).flat();
}

// The knockouts' matches, over the teams they take in seed order.
function finishSlots(finish: FinishId, seeds: CricketTeamSource[], thirdPlace: boolean): CricketBracketSlot[] {
  const [first, second, third, fourth] = seeds;
  switch (finish) {
    case "final":
      return [slot("F", "Final", "final", first, second)];
    case "eliminator":
      return [slot("E", "Eliminator", "eliminator", second, third), slot("F", "Final", "final", first, winner("E"))];
    case "ipl":
      return [
        slot("Q1", "Qualifier 1", "qualifier-1", first, second),
        slot("E", "Eliminator", "eliminator", third, fourth),
        slot("Q2", "Qualifier 2", "qualifier-2", loser("Q1"), winner("E")),
        slot("F", "Final", "final", winner("Q1"), winner("Q2")),
      ];
    case "semis":
      return semisAndFinal(seeds, thirdPlace);
    case "quarters":
    case "r16":
      return bracket(seeds, thirdPlace);
    default:
      return [];
  }
}

// The phases for a first round and its knockouts. `groups` is the first
// phase's teams (one list for a league or series, one per group, or the
// knockout draw order).
export function buildFormat(opening: OpeningId, options: PresetOptions, groups: number[][]): CricketFormat {
  const { legs, thirdPlace } = options;
  const finish = (openingOf(opening)?.hasFinish && finishOf(options.finish)) || FINISHES[0];
  const top = (phaseId: string) => Array.from({ length: finish.seeds }, (_, i) => rank(phaseId, null, i + 1));
  const name = opening === "groups" ? "Knockouts" : finish.id === "final" ? "Final" : "Playoffs";
  // The knockouts, when there are any, as the phase after the table.
  const ending = (id: string, seeds: CricketTeamSource[]) =>
    finish.seeds === 0 ? [] : [knockout(id, name, finishSlots(finish.id, seeds, thirdPlace))];
  let phases: CricketPhase[];
  switch (opening) {
    case "league":
    case "tri-series":
      phases = [roundRobin("p1", opening === "tri-series" ? "Tri-series" : "League", groups, legs, finish.seeds), ...ending("p2", top("p1"))];
      break;
    case "groups": {
      // The knockouts take the same number from each group.
      const each = Math.floor(finish.seeds / Math.max(1, groups.length));
      phases = [roundRobin("p1", "Group Stage", groups, legs, each), ...ending("p2", crossover(groups.length, each, "p1"))];
      break;
    }
    case "groups-super": {
      const { qualify } = options;
      const names = GROUP_NAMES.slice(0, groups.length);
      const seeds = Array.from({ length: qualify }, (_, place) => names.map((group) => rank("p1", group, place + 1))).flat();
      phases = [
        roundRobin("p1", "Group Stage", groups, legs, qualify),
        {
          ...roundRobin("p2", `Super ${seeds.length}`, [[]], 1, finish.seeds),
          groups: [{ name: "A", teamIndexes: [], seeds }],
          carryPoints: true,
        },
        ...ending("p3", top("p2")),
      ];
      break;
    }
    case "knockout": {
      const draw = groups.flat().map((teamIndex): CricketTeamSource => ({ from: "team", teamIndex }));
      phases = [knockout("p1", "Knockout", draw.length === 2 ? [slot("F", "Final", "final", draw[0], draw[1])] : bracket(draw, thirdPlace))];
      break;
    }
    case "series":
      phases = [{ ...roundRobin("p1", `${options.seriesLength}-match series`, groups, options.seriesLength, 1), kind: "series" }];
      break;
  }
  // A set number of matches per team (or none at all) applies to the
  // opening league / groups.
  if (options.flexible && phases[0].kind === "round-robin") {
    phases[0] = { ...phases[0], legs: 1, flexible: true };
  } else if (options.matchesPerTeam && phases[0].kind === "round-robin") {
    phases[0] = { ...phases[0], legs: 1, matchesPerTeam: options.matchesPerTeam };
  }
  return { preset: presetIdOf(opening, options), phases };
}

// The knockouts an old groups + knockouts format had: as many as went
// through from its groups.
const FINISH_BY_SEEDS: Record<number, FinishId> = { 2: "final", 4: "semis", 8: "quarters", 16: "r16" };

// The first round a saved format was built with (league when it's not known).
export const openingOfFormat = (format: CricketFormat): OpeningId => parsePreset(format.preset)?.opening ?? "league";

// The options a saved format was built with, so reopening it starts there.
export function optionsOf(format: CricketFormat, teamCount: number): PresetOptions {
  const first = format.phases[0];
  const parsed = parsePreset(format.preset);
  const defaults = openingOf(parsed?.opening ?? "league")!.defaults(teamCount);
  const finish =
    format.preset === "groups-knockout"
      ? (FINISH_BY_SEEDS[first.groups.length * first.qualify] ?? "semis")
      : (parsed?.finish ?? defaults.finish);
  return {
    ...defaults,
    legs: first.kind === "round-robin" ? first.legs : defaults.legs,
    matchesPerTeam: first.matchesPerTeam ?? null,
    flexible: Boolean(first.flexible),
    groupCount: Math.max(1, first.groups.length),
    qualify: parsed?.opening === "groups-super" ? first.qualify : defaults.qualify,
    seriesLength: first.kind === "series" ? first.legs : defaults.seriesLength,
    thirdPlace: format.phases.some((phase) => phase.slots.some((s) => s.stage === "third-place")),
    finish,
  };
}

// The first phase's teams split into groups, in turn (snake order keeps
// the seeding even: A B B A A B ...).
export function snakeGroups(teamIndexes: number[], groupCount: number): number[][] {
  const groups: number[][] = Array.from({ length: groupCount }, () => []);
  teamIndexes.forEach((teamIndex, i) => {
    const lap = Math.floor(i / groupCount);
    const pos = i % groupCount;
    groups[lap % 2 === 0 ? pos : groupCount - 1 - pos].push(teamIndex);
  });
  return groups;
}
