import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CricketFormat, CricketMatch, CricketTournament } from "../../../api/types";
import { allMatchups, expectedMatches, formatPlaces, isGroupDone, lockedChange, makeResolver, nextRounds } from "./formatEngine";
import { buildFormat, finishProblem, openingOf, snakeGroups, type FinishId, type OpeningId } from "./formatPresets";

// A format whose matches the organiser adds by hand: where each new match
// goes, and when a group is finished.

const tournament = (teamCount: number) =>
  ({ id: 1, teams: Array.from({ length: teamCount }, (_, i) => ({ name: `Team ${i + 1}`, playerIds: [] })) }) as unknown as CricketTournament;

const formatOf = (opening: OpeningId, teamCount: number, manualMatches: boolean, finish?: FinishId): CricketFormat => {
  const options = { ...openingOf(opening)!.defaults(teamCount), ...(finish && { finish }) };
  const teams = Array.from({ length: teamCount }, (_, i) => i);
  const lineUp = openingOf(opening)!.usesGroups ? snakeGroups(teams, options.groupCount) : [teams];
  return { ...buildFormat(opening, options, lineUp), ...(manualMatches && { manualMatches: true }) };
};

let nextId = 1;
const match = (format: CricketFormat, a: number, b: number, status: CricketMatch["status"], slot: string | null = null) =>
  ({
    id: nextId++,
    phaseId: format.phases[0].id,
    group: slot ? null : format.phases[0].groups[0]?.name ?? null,
    slot,
    status,
    winner: status === "completed" ? 0 : null,
    teams: [{ teamIndex: a }, { teamIndex: b }],
    innings: [],
  }) as unknown as CricketMatch;

describe("a league whose matches are added by hand", () => {
  it("isn't done while matches are still to be added", () => {
    const format = formatOf("league", 4, true);
    const [league] = format.phases;
    const played = [match(format, 0, 1, "completed")];
    assert.equal(isGroupDone(format, league, league.groups[0], played), false);
  });

  it("is done once all its matches are played", () => {
    const format = formatOf("league", 4, true);
    const [league] = format.phases;
    const pairs = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
    const played = pairs.map(([a, b]) => match(format, a, b, "completed"));
    assert.equal(isGroupDone(format, league, league.groups[0], played), true);
  });

  it("made for you, is done once every match it has is played", () => {
    const format = formatOf("league", 4, false);
    const [league] = format.phases;
    assert.equal(isGroupDone(format, league, league.groups[0], [match(format, 0, 1, "completed")]), true);
  });
});

describe("where a new match goes", () => {
  it("suggests the league for two teams yet to meet", () => {
    const format = formatOf("league", 4, true);
    const places = formatPlaces(tournament(4), format, [], 0, 1);
    const suggested = places.find((p) => p.fits);
    assert.equal(suggested?.phaseId, format.phases[0].id);
    assert.equal(suggested?.stage, "league");
    assert.equal(suggested?.slot, null);
  });

  it("suggests nothing once they've met as often as the league says", () => {
    const format = formatOf("league", 4, true);
    const places = formatPlaces(tournament(4), format, [match(format, 1, 0, "scheduled")], 0, 1);
    const league = places.find((p) => p.phaseId === format.phases[0].id);
    assert.equal(league?.fits, false);
    assert.equal(places.some((p) => p.fits), false);
    // The playoffs are still offered, not suggested.
    assert.ok(places.some((p) => p.slot !== null));
  });

  it("suggests the bracket match that's waiting for these two", () => {
    const format = formatOf("knockout", 4, true);
    const slot = format.phases[0].slots.find((s) => s.home.from === "team" && s.away.from === "team")!;
    const [a, b] = [slot.home, slot.away].map((s) => (s.from === "team" ? s.teamIndex : -1));
    const suggested = formatPlaces(tournament(4), format, [], b, a).find((p) => p.fits);
    assert.equal(suggested?.slot, slot.code);
    assert.equal(suggested?.stage, slot.stage);
  });

  it("leaves out a bracket match already scheduled", () => {
    const format = formatOf("knockout", 4, true);
    const slot = format.phases[0].slots[0];
    const places = formatPlaces(tournament(4), format, [match(format, 0, 3, "scheduled", slot.code)], 0, 3);
    assert.equal(places.some((p) => p.slot === slot.code), false);
  });
});

describe("the next rounds", () => {
  it("don't propose an opening knockout added by hand", () => {
    const manual = formatOf("knockout", 4, true);
    assert.equal(nextRounds(manual, [], makeResolver(tournament(4), manual, [])).length, 0);
    const made = formatOf("knockout", 4, false);
    assert.ok(nextRounds(made, [], makeResolver(tournament(4), made, [])).length > 0);
  });
});

describe("every matchup", () => {
  it("without a format, is every pairing of the teams", () => {
    const sections = allMatchups(tournament(4), null, []);
    const all = sections.flatMap((section) => section.matchups);
    assert.equal(all.length, 6);
    assert.ok(all.every((m) => m.open && m.place === null && m.teams !== null));
  });

  it("in a league, is its pairings, with the ones already added closed", () => {
    const format = formatOf("league", 4, true);
    const [league] = allMatchups(tournament(4), format, [match(format, 1, 0, "scheduled")]);
    assert.equal(league.matchups.length, 6);
    const added = league.matchups.find((m) => m.teams?.includes(0) && m.teams?.includes(1));
    assert.equal(added?.open, false);
    assert.equal(league.matchups.filter((m) => m.open).length, 5);
    assert.ok(league.matchups.every((m) => m.place?.phaseId === format.phases[0].id));
  });

  it("with groups, is each group's pairings, the bracket, and the rest outside the format", () => {
    const format = formatOf("groups", 8, true);
    const sections = allMatchups(tournament(8), format, []);
    const groups = sections.filter((section) => section.matchups.some((m) => m.place?.group));
    assert.equal(groups.length, 2);
    assert.ok(groups.every((section) => section.matchups.length === 6));
    const others = sections.at(-1)!;
    assert.equal(others.matchups.length, 16);
    assert.ok(others.matchups.every((m) => m.place === null && m.open));
    // The bracket's matches, teams not known yet but open to pick.
    const bracket = sections.find((section) => section.matchups.some((m) => m.place?.slot));
    assert.ok(bracket && bracket.matchups.every((m) => m.teams === null && m.open));
  });
});

describe("any first round with any knockouts", () => {
  const rankOf = (source: { from: string; group?: string | null; rank?: number }) => `${source.group ?? ""}${source.rank}`;

  it("keeps the original formats' names, so saved ones open as they were", () => {
    assert.equal(formatOf("league", 6, false, "ipl").preset, "ipl");
    assert.equal(formatOf("league", 6, false, "semis").preset, "league-semis");
    assert.equal(formatOf("groups", 8, false, "semis").preset, "groups-knockout");
    assert.equal(formatOf("groups", 8, false, "ipl").preset, "groups+ipl");
    assert.equal(formatOf("league", 6, false, "none").preset, "league+none");
  });

  it("groups into IPL playoffs: group winners in Qualifier 1, runners-up in the Eliminator", () => {
    const format = formatOf("groups", 8, false, "ipl");
    assert.equal(format.phases[0].qualify, 2);
    const slots = format.phases[1].slots;
    assert.deepEqual(slots.map((s) => s.code), ["Q1", "E", "Q2", "F"]);
    assert.deepEqual([rankOf(slots[0].home as never), rankOf(slots[0].away as never)], ["A1", "B1"]);
    assert.deepEqual([rankOf(slots[1].home as never), rankOf(slots[1].away as never)], ["A2", "B2"]);
  });

  it("two groups into quarter-finals: the top four of each, never two of a group", () => {
    const format = formatOf("groups", 10, false, "quarters");
    assert.equal(format.phases[0].qualify, 4);
    const quarters = format.phases[1].slots.filter((s) => s.stage === "quarter-final");
    assert.equal(quarters.length, 4);
    for (const s of quarters) assert.notEqual((s.home as { group: string }).group, (s.away as { group: string }).group);
  });

  it("a league or groups with no knockouts is just the table", () => {
    assert.equal(formatOf("league", 6, false, "none").phases.length, 1);
    assert.equal(formatOf("groups", 8, false, "none").phases.length, 1);
    assert.equal(formatOf("groups", 8, false, "none").phases[0].qualify, 0);
  });

  it("knockouts have to find their teams", () => {
    const options = openingOf("groups")!.defaults(8);
    assert.match(finishProblem("groups", "semis", options, [3, 3, 2]) ?? "", /split evenly/);
    assert.match(finishProblem("groups", "semis", options, [2, 2]) ?? "", /more than 2/);
    assert.equal(finishProblem("groups", "semis", options, [4, 4]), null);
    assert.match(finishProblem("league", "quarters", options, [6]) ?? "", /at least 8/);
    assert.equal(finishProblem("league", "none", options, [3]), null);
  });
});

describe("a league with flexible fixtures", () => {
  const flexibleLeague = () => {
    const options = { ...openingOf("league")!.defaults(4), flexible: true };
    return { ...buildFormat("league", options, [[0, 1, 2, 3]]), manualMatches: true };
  };
  const ended = (format: CricketFormat): CricketFormat => ({
    ...format,
    phases: format.phases.map((phase, i) => (i === 0 ? { ...phase, closed: true } : phase)),
  });

  it("plans no number of matches", () => {
    const format = flexibleLeague();
    assert.equal(format.phases[0].flexible, true);
    assert.equal(expectedMatches(format.phases[0], format.phases[0].groups[0]), 0);
  });

  it("isn't over, however many are played, until it's ended", () => {
    const format = flexibleLeague();
    const played = [match(format, 0, 1, "completed"), match(format, 0, 1, "completed"), match(format, 2, 3, "completed")];
    assert.equal(isGroupDone(format, format.phases[0], format.phases[0].groups[0], played), false);
    const over = ended(format);
    assert.equal(isGroupDone(over, over.phases[0], over.phases[0].groups[0], played), true);
  });

  it("lets two teams meet again, and takes no more once ended", () => {
    const format = flexibleLeague();
    const played = [match(format, 0, 1, "completed")];
    const again = formatPlaces(tournament(4), format, played, 0, 1).find((p) => p.fits);
    assert.equal(again?.phaseId, format.phases[0].id);
    const over = ended(format);
    assert.equal(formatPlaces(tournament(4), over, played, 0, 1).some((p) => p.phaseId === over.phases[0].id), false);
  });

  it("ends only once its matches are played, and reopens only until the next round starts", () => {
    const format = flexibleLeague();
    const waiting = [match(format, 0, 1, "completed"), match(format, 2, 3, "scheduled")];
    assert.match(lockedChange(format, ended(format), waiting) ?? "", /remaining matches/);
    const played = [match(format, 0, 1, "completed"), match(format, 2, 3, "completed")];
    assert.equal(lockedChange(format, ended(format), played), null);
    const playoff = { ...match(format, 0, 1, "scheduled", "Q1"), phaseId: format.phases[1].id } as CricketMatch;
    assert.match(lockedChange(ended(format), format, [...played, playoff]) ?? "", /stays ended/);
  });
});
