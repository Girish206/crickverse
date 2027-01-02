import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { useCricketMatches } from "../../../api/hooks/cricket/useCricketMatches";
import { useCricketMe } from "../../../api/hooks/cricket/useCricketPlayers";
import { useClearCricketFormat, useCricketTournament, useSetCricketFormat } from "../../../api/hooks/cricket/useCricketTournaments";
import type { CricketMatch, CricketTournament } from "../../../api/types";
import { useAdminAuth } from "../../../context/AdminAuthContext";
import { canManageTournament } from "../canManage";
import { FINISHED_NOTE } from "../tournaments/tournamentLifecycle";
import { ListCard } from "../../components/ListCard";
import { LoadProblem } from "../LoadProblem";
import { PageHeader } from "../../components/PageHeader";
import { Button } from "../../components/Button";
import { Loader } from "../../components/Loader";
import { confirmAction } from "../../components/confirmDelete";
import { BottomSheet } from "../BottomSheet";
import { BracketChart } from "./BracketChart";
import {
  formatMatchCount,
  laterRoundDays,
  lockedChange,
  makeResolver,
  matchesPerTeamChoices,
  openingFixtures,
  planSchedule,
  type ScheduleOptions,
} from "./formatEngine";
import {
  buildFormat,
  finishOf,
  finishProblem,
  FINISHES,
  GROUP_NAMES,
  knockoutDraw,
  OPENINGS,
  openingOf,
  optionsOf,
  parsePreset,
  snakeGroups,
  throughPerGroup,
  type FinishId,
  type OpeningId,
  type PresetOptions,
} from "./formatPresets";
import { defaultSchedule, prefsOf, ScheduleFields } from "./ScheduleFields";
import "./format.css";
import "../../dms/css/adminDisplays.css";
import "../../admin.css";
import "../cricket.css";

// Most times teams can play each other (the API allows up to 7).
const MAX_LEGS = 7;

// "Single round robin", "Double round robin"... for how many times teams
// play each other.
const ROUND_ROBIN_NAMES = ["Single", "Double", "Triple", "Quadruple"];
function roundRobinName(legs: number): string {
  return `${ROUND_ROBIN_NAMES[legs - 1] ?? `${legs}×`} round robin`;
}

// Opening fixtures listed before "Show all".
const FIXTURES_SHOWN = 5;

const fixtureDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", hour12: true, minute: "2-digit" })
    : "Date to be set";

function shuffled<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// The first phase's line-up for a first round: one league, groups split in
// snake order, or the knockout draw in team order.
function lineUpFor(id: OpeningId, options: PresetOptions, teamIndexes: number[]) {
  return openingOf(id)?.usesGroups ? snakeGroups(teamIndexes, options.groupCount) : [teamIndexes];
}

// Knockouts tried, in turn, when the chosen ones no longer have their teams.
const FINISH_ORDER: FinishId[] = ["semis", "quarters", "ipl", "final", "eliminator", "r16", "none"];

// The options with knockouts that fit the line-up: the chosen ones if they
// do, else the first of FINISH_ORDER that does.
function fitFinish(id: OpeningId, options: PresetOptions, lineUp: number[][]): PresetOptions {
  if (!openingOf(id)?.hasFinish) return options;
  const sizes = lineUp.map((group) => group.length);
  if (!finishProblem(id, options.finish, options, sizes)) return options;
  return { ...options, finish: FINISH_ORDER.find((finish) => !finishProblem(id, finish, options, sizes)) ?? "none" };
}

// One setting as a row: its name on the left, the choice on the right and
// an arrow; a tap opens a sheet of the choices, each with a line about it.
function PickerRow<T extends string | number | boolean>({
  label,
  icon,
  options,
  value,
  onChange,
  valueNote,
}: {
  label: string;
  icon: string;
  // A short line under the choice, e.g. the matches it comes to.
  valueNote?: string;
  options: { value: T; label: string; note?: string; icon?: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const picked = options.find((option) => option.value === value);
  return (
    <>
      <button type="button" className="cricket-app-row" onClick={() => setOpen(true)}>
        <span className="cricket-app-row-label">
          <i className={`fa-solid ${icon}`} aria-hidden="true"></i> {label}
        </span>
        <span className={`cricket-app-row-value ${valueNote ? "has-note" : ""}`.trim()}>
          {picked?.label}
          {valueNote && <small>{valueNote}</small>}
        </span>
        <i className="fa-solid fa-chevron-right cricket-app-row-chevron" aria-hidden="true"></i>
      </button>
      {open && (
        <BottomSheet title={label} icon={`fa-solid ${icon}`} onClose={() => setOpen(false)} fullScreen={options.some((option) => option.note)}>
          <ul className="cricket-picker-list" role="radiogroup" aria-label={label}>
            {options.map((option) => (
              <li key={String(option.value)}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={option.value === value}
                  disabled={option.disabled}
                  className={`cricket-picker-item ${option.value === value ? "is-selected" : ""}`}
                  onClick={() => {
                    if (option.value !== value) onChange(option.value);
                    setOpen(false);
                  }}
                >
                  {option.icon && (
                    <span className="cricket-picker-avatar cricket-stage-icon">
                      <i className={`fa-solid ${option.icon}`} aria-hidden="true"></i>
                    </span>
                  )}
                  <span className="cricket-picker-text">
                    <strong>{option.label}</strong>
                    {option.note && <small>{option.note}</small>}
                  </span>
                  {option.value === value && <i className="fa-solid fa-circle-check cricket-picker-check" aria-hidden="true"></i>}
                </button>
              </li>
            ))}
          </ul>
        </BottomSheet>
      )}
    </>
  );
}

// Picks how the tournament is played — a first round (league, groups,
// groups + super league, knockout, series...) and the knockouts after it
// (none, a final, IPL playoffs, semis, quarters...), in any combination that
// fits, their options, the groups or the draw — and when the opening
// matches are, then makes them (or leaves them to be added by hand). Opened from
// the Points Table tab. Once its matches have begun, only what's still to
// come can change (see lockedChange), so only those choices are offered.
export function CricketFormatPage() {
  const id = Number(useParams().id);
  const { data: tournament, isLoading, error, refetch } = useCricketTournament(id);
  const { data: matches, isLoading: loadingMatches } = useCricketMatches(id);
  const { admin } = useAdminAuth();
  const { data: me } = useCricketMe();
  const canManage = canManageTournament(admin, tournament, me?.player?.id);
  const backTo = `/tournaments/${id}?tab=points`;

  const problem = !tournament
    ? "Tournament not found."
    : !canManage
      ? "Only the tournament's organiser can set its format."
      : tournament.finishedAt
        ? FINISHED_NOTE
        : tournament.teams.length < 2
          ? "Add at least two teams on the Teams tab first."
          : null;

  if (isLoading || loadingMatches || problem) {
    return (
      <>
        <PageHeader title="Tournament Format" back={backTo} />
        {isLoading || loadingMatches ? (
          <Loader page />
        ) : (
          <ListCard title="Tournament Format">
            {tournament ? <p>{problem}</p> : <LoadProblem what="tournament" error={error} onRetry={() => void refetch()} />}
          </ListCard>
        )}
      </>
    );
  }
  return <FormatBuilder tournament={tournament!} matches={matches ?? []} backTo={backTo} />;
}

function FormatBuilder({ tournament, matches, backTo }: { tournament: CricketTournament; matches: CricketMatch[]; backTo: string }) {
  const navigate = useNavigate();
  const setFormat = useSetCricketFormat();
  const clearFormat = useClearCricketFormat();
  const teamCount = tournament.teams.length;
  const teamIndexes = useMemo(() => tournament.teams.map((_, index) => index), [tournament.teams]);
  const teamName = (index: number) => tournament.teams[index]?.name ?? "Removed team";

  const current = tournament.format;
  const saved = current ? parsePreset(current.preset) : null;
  // Format matches played: the opening phase (at least) is fixed, so only
  // the rounds still to come can change.
  const locked = Boolean(saved) && matches.some((match) => match.phaseId && match.status !== "scheduled");
  const firstFit = locked
    ? openingOf(saved!.opening)!
    : (OPENINGS.find((o) => o.id === saved?.opening && !o.unfit(teamCount)) ?? OPENINGS.find((o) => !o.unfit(teamCount)))!;
  const [openingId, setOpeningId] = useState<OpeningId>(firstFit.id);
  // An existing format's first phase keeps its line-up when it's reopened.
  const [lineUp, setLineUp] = useState<number[][]>(() => {
    const existing = saved?.opening === firstFit.id ? current!.phases[0] : null;
    if (locked && existing) {
      // As it's being played, whatever the teams are now.
      return existing.kind === "knockout" ? [knockoutDraw(existing)] : existing.groups.map((g) => g.teamIndexes);
    }
    if (existing?.kind === "knockout") {
      // Back in seed order (byes included), as long as it's still every team.
      const draw = knockoutDraw(existing);
      if (draw.length === teamCount && teamIndexes.every((index) => draw.includes(index))) return [draw];
      return [teamIndexes];
    }
    if (existing && existing.groups.every((g) => g.teamIndexes.length > 0)) return existing.groups.map((g) => g.teamIndexes);
    return lineUpFor(firstFit.id, firstFit.defaults(teamCount), teamIndexes);
  });
  // Reopened, it starts from the options it was saved with.
  const [options, setOptions] = useState<PresetOptions>(() =>
    saved?.opening === firstFit.id ? optionsOf(current!, teamCount) : fitFinish(firstFit.id, firstFit.defaults(teamCount), lineUp),
  );
  const [when, setWhen] = useState<ScheduleOptions>(() => defaultSchedule(tournament));
  // The organiser adds the matches: the format is saved without any. A new
  // format starts that way; a saved one keeps its choice.
  const [byHand, setByHand] = useState(current ? Boolean(current.manualMatches) : true);
  const [reserveEdited, setReserveEdited] = useState(false);
  const [allFixtures, setAllFixtures] = useState(false);
  const opening = openingOf(openingId)!;

  // Under way, another first round keeps the opening phase as it's being
  // played: the same line-up and how it's played; the rest follows it.
  function lockedOptions(id: OpeningId): PresetOptions {
    const defaults = openingOf(id)!.defaults(teamCount);
    return fitFinish(
      id,
      {
        ...defaults,
        legs: options.legs,
        matchesPerTeam: options.matchesPerTeam,
        groupCount: options.groupCount,
        seriesLength: options.seriesLength,
        thirdPlace: options.thirdPlace,
        qualify: id === openingId ? options.qualify : defaults.qualify,
        finish: id === openingId ? options.finish : defaults.finish,
      },
      lineUp,
    );
  }
  // Whether these choices are still possible (always, before any match).
  const allows = (id: OpeningId, next: PresetOptions) =>
    !locked || lockedChange(current!, buildFormat(id, next, lineUp), matches) === null;

  function pickOpening(next: OpeningId) {
    if (locked) {
      setOpeningId(next);
      setOptions(lockedOptions(next));
      return;
    }
    const defaults = openingOf(next)!.defaults(teamCount);
    const nextLineUp = lineUpFor(next, defaults, teamIndexes);
    setOpeningId(next);
    setOptions(fitFinish(next, defaults, nextLineUp));
    setLineUp(nextLineUp);
  }

  function setOption<K extends keyof PresetOptions>(key: K, value: PresetOptions[K]) {
    const next = { ...options, [key]: value };
    // New groups (or fewer going through) can leave the knockouts without
    // their teams: they move to ones that fit.
    const nextLineUp = key === "groupCount" ? lineUpFor(openingId, next, teamIndexes) : lineUp;
    setOptions(key === "finish" ? next : fitFinish(openingId, next, nextLineUp));
    if (key === "groupCount") setLineUp(nextLineUp);
  }

  // New fixtures from the same settings: who plays whom (and when) follows
  // each group's team order, so reshuffle it; nobody changes group.
  function regenerate() {
    setLineUp((groups) => groups.map((group) => shuffled(group)));
  }

  function moveTeam(teamIndex: number, toGroup: number) {
    setLineUp((groups) =>
      groups.map((group, g) => (g === toGroup ? [...group.filter((t) => t !== teamIndex), teamIndex] : group.filter((t) => t !== teamIndex))),
    );
  }

  // What's wrong with the line-up or the knockouts, if anything.
  const smallest = Math.min(...lineUp.map((group) => group.length));
  const lineUpError = opening.usesGroups
    ? smallest < 2
      ? "Every group needs at least 2 teams."
      : openingId === "groups-super" && smallest <= options.qualify
        ? `Every group needs more than ${options.qualify} teams, as ${options.qualify} go through.`
        : null
    : null;
  const groupSizes = lineUp.map((group) => group.length);
  const finishError = opening.hasFinish && !lineUpError ? finishProblem(openingId, options.finish, options, groupSizes) : null;

  // How the league / groups are played: everyone once or twice, or each team
  // a set number of matches (the counts this line-up allows).
  const roundRobinFirst = openingId !== "series" && openingId !== "knockout";
  const perTeamChoices = roundRobinFirst ? matchesPerTeamChoices(lineUp) : [];
  const oddGroup = lineUp.some((group) => group.length % 2 === 1);
  // Everyone meets everyone `legs` times (up to MAX_LEGS), or each team a
  // set count that, if it no longer fits the line-up, drops to the nearest
  // one below.
  const play = locked
    ? { legs: options.legs, matchesPerTeam: options.matchesPerTeam }
    : {
        legs: options.legs,
        matchesPerTeam:
          options.matchesPerTeam === null ? null : ([...perTeamChoices].reverse().find((count) => count <= options.matchesPerTeam!) ?? null),
      };
  const format = buildFormat(openingId, { ...options, ...play }, lineUp);
  const totalMatches = formatMatchCount(format);

  function choosePlay(next: Pick<PresetOptions, "legs" | "matchesPerTeam">) {
    setOptions({ ...options, ...next, flexible: false });
  }
  // No set number of matches: only added by hand.
  function chooseFlexible() {
    setOptions({ ...options, legs: 1, matchesPerTeam: null, flexible: true });
    setByHand(true);
  }
  const flexible = roundRobinFirst && options.flexible;

  // Days kept free for the later rounds follow the format until the
  // organiser sets them.
  const laterDays = laterRoundDays(format, 0);
  const schedule = reserveEdited ? when : { ...when, reserveDays: laterDays };
  // Under way, its opening matches are already made; added by hand, none are.
  const plan = planSchedule(lineUpError || finishError || locked || byHand ? [] : openingFixtures(format, tournament), schedule);
  const fixtures = plan.fixtures;
  const previewMatches = locked ? matches : [];
  const resolve = makeResolver(tournament, format, previewMatches);
  const lockError = locked ? lockedChange(current!, format, matches) : null;

  function changeSchedule(next: ScheduleOptions) {
    if (next.reserveDays !== schedule.reserveDays) setReserveEdited(true);
    setWhen(next);
  }

  // Which options this first round takes.
  const perGroup = Math.floor(teamCount / options.groupCount);
  const groupCounts = [2, 3, 4].filter((g) => teamCount / g >= (openingId === "groups-super" ? 3 : 2));
  const hasSemis = format.phases.some((phase) => phase.slots.some((slot) => slot.stage === "semi-final"));
  // Who the knockouts take, under their name: "Top 2 of each group".
  const seeds = finishOf(options.finish)?.seeds ?? 0;
  const throughNote =
    seeds === 0 || finishError
      ? undefined
      : openingId === "groups"
        ? `Top ${throughPerGroup(openingId, options)} of each group`
        : openingId === "groups-super"
          ? `Top ${seeds} of the super league`
          : `Top ${seeds}`;
  // Under way: only the first rounds, knockouts, cut lines and 3rd-place
  // choices still possible.
  const openingChoices = OPENINGS.filter(
    (o) => !locked || o.id === openingId || (!o.unfit(teamCount) && o.usesGroups === firstFit.usesGroups && allows(o.id, lockedOptions(o.id))),
  );
  const finishChoices = opening.hasFinish
    ? FINISHES.map((finish) => ({ finish, problem: finishProblem(openingId, finish.id, options, groupSizes) })).filter(
        ({ finish, problem }) => !locked || finish.id === options.finish || (!problem && allows(openingId, { ...options, finish: finish.id })),
      )
    : [];
  const qualifyChoices =
    openingId === "groups-super"
      ? [2, 3].filter((q) => q < perGroup).filter((q) => q === options.qualify || allows(openingId, { ...options, qualify: q }))
      : [];
  const thirdPlaceChoices = [false, true].filter((v) => v === options.thirdPlace || allows(openingId, { ...options, thirdPlace: v }));
  const nothingToChange =
    locked &&
    openingChoices.length <= 1 &&
    finishChoices.length <= 1 &&
    qualifyChoices.length <= 1 &&
    (!hasSemis || thirdPlaceChoices.length <= 1);

  async function save() {
    if (locked) {
      const ok = await confirmAction(
        "Update the format?",
        "Matches already made stay as they are; the rounds still to come follow the new format.",
        "Update",
      );
      if (!ok) return;
      try {
        await setFormat.mutateAsync({
          id: tournament.id,
          format: {
            ...format,
            // An ended league stays ended (it's reopened from the Points Table).
            phases: format.phases.map((phase) =>
              current!.phases.find((p) => p.id === phase.id)?.closed ? { ...phase, closed: true } : phase,
            ),
            schedule: current!.schedule,
            ...(current!.manualMatches && { manualMatches: true }),
          },
          fixtures: [],
        });
      } catch {
        return; // Shown as a toast.
      }
      toast.success("Format updated");
      navigate(backTo, { replace: true });
      return;
    }
    if (tournament.format) {
      // Added by hand, nothing is deleted; otherwise the new fixtures
      // replace the unplayed ones.
      const unplayed = matches.filter((match) => match.phaseId && match.status === "scheduled").length;
      const ok = await confirmAction(
        "Replace the format?",
        byHand
          ? "Matches already added keep their place where their teams still fit; the rest stay as ordinary matches."
          : unplayed
            ? `The ${unplayed} format match${unplayed === 1 ? "" : "es"} not yet played will be deleted and the new fixtures made.`
            : "The new fixtures will be made.",
        "Replace",
      );
      if (!ok) return;
    }
    try {
      await setFormat.mutateAsync({
        id: tournament.id,
        format: byHand
          ? { ...format, schedule: current?.schedule, manualMatches: true }
          : { ...format, schedule: prefsOf(schedule) },
        fixtures,
      });
    } catch {
      return; // Shown as a toast.
    }
    toast.success(
      byHand
        ? "Format saved — add its matches from the Matches tab"
        : fixtures.length
          ? `Format saved — ${fixtures.length} matches scheduled`
          : "Format saved",
    );
    navigate(backTo, { replace: true });
  }

  async function remove() {
    const ok = await confirmAction(
      "Remove the format?",
      current?.manualMatches
        ? "Its matches stay, as ordinary matches."
        : "Its matches not yet played are deleted. Played ones, and any outside the format, stay.",
      "Remove",
    );
    if (!ok) return;
    try {
      await clearFormat.mutateAsync(tournament.id);
    } catch {
      return;
    }
    navigate(backTo, { replace: true });
  }

  if (nothingToChange) {
    return (
      <div className="cricket-page cricket-format-page">
        <PageHeader title="Tournament Format" subtitle={tournament.name} back={backTo} />
        <ListCard title="Tournament Format">
          <p>Matches have been played, and nothing about this format can change now: the rounds still to come depend on how it's being played.</p>
        </ListCard>
        <div className="cricket-format-actions">
          <Button variant="danger-text" disabled={clearFormat.isPending} onClick={remove}>
            Remove format
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="cricket-page cricket-format-page has-action-bar">
      <PageHeader title="Tournament Format" subtitle={tournament.name} back={backTo} />

      {locked && (
        <div className="admin-banner mb-3">
          Matches have been played, so only the rounds still to come can change. Just the choices still possible are shown.
        </div>
      )}

      {/* Plain: the settings list is a card of its own, so no card around it. */}
      <ListCard plain>
        {/* One list of settings: what each is on the left, the choice on the
            right; a tap opens its choices. */}
        {/* The total, and how it adds up stage by stage. */}
        <div className={`cricket-app-group ${locked || byHand ? "" : "is-joined"}`.trim()}>
          <PickerRow
            label="First round"
            icon={opening.icon}
            valueNote={
              flexible
                ? totalMatches
                  ? `${totalMatches} knockout match${totalMatches === 1 ? "" : "es"} + the ones you add`
                  : "As many matches as you add"
                : `${totalMatches} match${totalMatches === 1 ? "" : "es"} in all`
            }
            value={openingId}
            options={openingChoices.map((o) => ({
              value: o.id,
              label: o.name,
              note: o.unfit(teamCount) ?? o.note,
              icon: o.icon,
              disabled: o.unfit(teamCount) !== null,
            }))}
            onChange={pickOpening}
          />
          {!locked && openingId === "series" && (
            <PickerRow
              label="Matches in the series"
              icon="fa-hashtag"
              value={options.seriesLength}
              options={[1, 2, 3, 4, 5, 7].map((n) => ({ value: n, label: String(n) }))}
              onChange={(n) => setOption("seriesLength", n)}
            />
          )}
          {!locked && roundRobinFirst && (
            <PickerRow
              label={opening.usesGroups ? "Group fixtures" : "League fixtures"}
              icon="fa-repeat"
              value={flexible ? 2 : play.matchesPerTeam ? 0 : 1}
              options={[
                { value: 1, label: "Round robin", note: "Every team plays every other team, once or more" },
                ...(perTeamChoices.length > 0
                  ? [{ value: 0, label: "Fixed matches per team", note: "Each team plays the same number of matches, never the same opponent twice" }]
                  : []),
                {
                  value: 2,
                  label: "Flexible fixtures",
                  note: "Teams play as many matches as you add: one may play two, another one. You end it when it's done",
                },
              ]}
              onChange={(n) =>
                n === 2
                  ? chooseFlexible()
                  : choosePlay(
                      n ? { legs: options.legs, matchesPerTeam: null } : { legs: 1, matchesPerTeam: perTeamChoices[perTeamChoices.length - 1] },
                    )
              }
            />
          )}
          {!locked && roundRobinFirst && !flexible && !play.matchesPerTeam && (
            <div className="cricket-app-row">
              <span className="cricket-app-row-label">
                <i className="fa-solid fa-arrows-rotate" aria-hidden="true"></i> {roundRobinName(play.legs)}
              </span>
              <span className="cricket-app-stepper">
                <button
                  type="button"
                  aria-label="Fewer round robins"
                  disabled={play.legs <= 1}
                  onClick={() => choosePlay({ legs: play.legs - 1, matchesPerTeam: null })}
                >
                  <i className="fa-solid fa-minus" aria-hidden="true"></i>
                </button>
                <input type="number" aria-label="Round robins" value={play.legs} readOnly />
                <button
                  type="button"
                  aria-label="More round robins"
                  disabled={play.legs >= MAX_LEGS}
                  onClick={() => choosePlay({ legs: play.legs + 1, matchesPerTeam: null })}
                >
                  <i className="fa-solid fa-plus" aria-hidden="true"></i>
                </button>
              </span>
            </div>
          )}
          {!locked && roundRobinFirst && !flexible && play.matchesPerTeam && (
            <PickerRow
              label="Matches per team"
              icon="fa-list-ol"
              value={play.matchesPerTeam}
              options={perTeamChoices.map((count) => ({ value: count, label: String(count) }))}
              onChange={(count) => choosePlay({ legs: 1, matchesPerTeam: count })}
            />
          )}
          {opening.usesGroups && !locked && (
            <PickerRow
              label="Groups"
              icon="fa-layer-group"
              value={options.groupCount}
              options={groupCounts.map((g) => ({ value: g, label: `${g} groups` }))}
              onChange={(g) => setOption("groupCount", g)}
            />
          )}
          {openingId === "groups-super" && (!locked || qualifyChoices.length > 1) && (
            <PickerRow
              label="Into the super league"
              icon="fa-arrow-right-to-bracket"
              valueNote="From each group"
              value={options.qualify}
              options={qualifyChoices.map((q) => ({ value: q, label: `Top ${q}` }))}
              onChange={(q) => setOption("qualify", q)}
            />
          )}
          {/* Any knockouts the first round's teams fit; with groups, the
              same number go through from each. */}
          {opening.hasFinish && (!locked || finishChoices.length > 1) && (
            <PickerRow
              label="Knockouts"
              icon={finishOf(options.finish)?.icon ?? "fa-trophy"}
              valueNote={throughNote}
              value={options.finish}
              options={finishChoices.map(({ finish, problem }) => ({
                value: finish.id,
                label: finish.name,
                note: problem ?? finish.note,
                icon: finish.icon,
                disabled: problem !== null,
              }))}
              onChange={(finish) => setOption("finish", finish)}
            />
          )}
          {hasSemis && (!locked || thirdPlaceChoices.length > 1) && (
            <PickerRow
              label="3rd place play-off"
              icon="fa-medal"
              value={options.thirdPlace}
              options={thirdPlaceChoices.map((v) => ({ value: v, label: v ? "Yes" : "No" }))}
              onChange={(v) => setOption("thirdPlace", v)}
            />
          )}
          {!locked && (
            <PickerRow
              label="Matches"
              icon="fa-calendar-plus"
              value={byHand}
              options={[
                {
                  value: true,
                  label: "I'll add them myself",
                  note: "Save just the format. Each match you add goes into its group or the bracket and counts in the tables",
                  icon: "fa-hand-pointer",
                },
                {
                  value: false,
                  label: "Make them for me",
                  note: flexible
                    ? "Not with flexible fixtures: there's no fixture list to make"
                    : "The opening fixtures are made now, with their dates and times",
                  icon: "fa-wand-magic-sparkles",
                  disabled: flexible,
                },
              ]}
              onChange={setByHand}
            />
          )}
        </div>
        {!locked && !byHand && (
          <div className="cricket-format-schedule">
            <ScheduleFields value={schedule} onChange={changeSchedule} plan={plan} laterRounds={format.phases.length > 1} />
          </div>
        )}
        {flexible && (
          <p className="admin-hint mt-2 mb-0 mx-1">
            With flexible fixtures, teams can play different numbers of matches, so the table goes by points, then net run rate. When it&apos;s
            done, end it from the Points Table{format.phases.length > 1 ? " and the knockouts take the top teams" : ""}.
          </p>
        )}
        {!flexible && play.matchesPerTeam && (
          <p className="admin-hint mt-2 mb-0 mx-1">
            No team meets the same opponent twice.
            {oddGroup && " With an odd number of teams, only even numbers let every team play the same."}
          </p>
        )}
        {finishError && <div className="admin-banner admin-banner-error mt-2">{finishError}</div>}
        {lockError && <div className="admin-banner admin-banner-error mt-2">{lockError}</div>}
      </ListCard>

      {opening.usesGroups && !locked && (
        <ListCard
          title="Groups"
          action={
            <Button variant="outline" onClick={() => setLineUp(snakeGroups(shuffled(teamIndexes), options.groupCount))}>
              <i className="fa-solid fa-shuffle" aria-hidden="true"></i> Shuffle
            </Button>
          }
        >
          <ul className="cricket-group-assign">
            {teamIndexes.map((teamIndex) => {
              const at = lineUp.findIndex((group) => group.includes(teamIndex));
              return (
                <li key={teamIndex}>
                  <span className="cricket-standings-name">{teamName(teamIndex)}</span>
                  <div className="admin-segmented" role="radiogroup" aria-label={`${teamName(teamIndex)}'s group`}>
                    {lineUp.map((_, g) => (
                      <button
                        key={g}
                        type="button"
                        role="radio"
                        aria-checked={at === g}
                        className={at === g ? "active" : ""}
                        onClick={() => moveTeam(teamIndex, g)}
                      >
                        {GROUP_NAMES[g]}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          {lineUpError && <div className="admin-banner admin-banner-error mt-2">{lineUpError}</div>}
        </ListCard>
      )}

      {openingId === "knockout" && !locked && (
        <ListCard
          title="Draw"
          subtitle={
            Number.isInteger(Math.log2(teamCount))
              ? "Seed 1 and seed 2 can only meet in the final"
              : `Seed 1 and seed 2 can only meet in the final. The top ${2 ** Math.ceil(Math.log2(teamCount)) - teamCount} seed${2 ** Math.ceil(Math.log2(teamCount)) - teamCount === 1 ? "" : "s"} get a bye into the next round.`
          }
          action={
            <Button variant="outline" onClick={() => setLineUp([shuffled(teamIndexes)])}>
              <i className="fa-solid fa-shuffle" aria-hidden="true"></i> Random draw
            </Button>
          }
        >
          <ol className="cricket-draw-list">
            {lineUp[0].map((teamIndex, seed) => (
              <li key={teamIndex}>
                <span className="cricket-draw-seed">{seed + 1}</span>
                <span className="cricket-standings-name">{teamName(teamIndex)}</span>
                {seed > 0 && (
                  <button
                    type="button"
                    className="cricket-draw-up"
                    aria-label={`Move ${teamName(teamIndex)} up`}
                    onClick={() =>
                      setLineUp(([draw]) => {
                        const next = [...draw];
                        [next[seed - 1], next[seed]] = [next[seed], next[seed - 1]];
                        return [next];
                      })
                    }
                  >
                    <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
                  </button>
                )}
              </li>
            ))}
          </ol>
        </ListCard>
      )}

      <ListCard title="Preview">
        <ol className="cricket-phase-steps" aria-label="Phases">
          {format.phases.map((phase, index) => (
            <li key={phase.id}>
              <span className="cricket-phase-dot" aria-hidden="true">
                {index + 1}
              </span>
              <span className="cricket-phase-name">{phase.name}</span>
            </li>
          ))}
        </ol>
        {format.phases
          .filter((phase) => phase.kind === "knockout")
          .map((phase) => (
            <section key={phase.id} className="cricket-format-phase">
              <header className="cricket-format-phase-head">
                <h3>{phase.name}</h3>
              </header>
              <BracketChart format={format} phase={phase} matches={previewMatches} resolve={resolve} teamName={teamName} />
            </section>
          ))}
        {!locked && byHand && (
          <p className="admin-hint mt-3 mb-0">
            No matches are made now. Add them from the Matches tab: each one goes into its group or the bracket, and the
            tables and the next rounds follow its result.
          </p>
        )}
        {!locked && !byHand && (
          <section className="cricket-format-phase">
            <header className="cricket-format-phase-head">
              <h3>Opening fixtures</h3>
              <span className="cricket-fixture-head-end">
                {roundRobinFirst && fixtures.length > 1 && (
                  <button
                    type="button"
                    className="cricket-fixture-regenerate"
                    title="New pairings and match order, same settings. Nothing is saved until you save."
                    onClick={regenerate}
                  >
                    <i className="fa-solid fa-rotate" aria-hidden="true"></i> Regenerate
                  </button>
                )}
                <span className="cricket-phase-state">{fixtures.length} matches</span>
              </span>
            </header>
            <ol className="cricket-fixture-preview">
              {(allFixtures ? fixtures : fixtures.slice(0, FIXTURES_SHOWN)).map((fixture, i) => (
                <li key={i}>
                  <span className="cricket-fixture-no">Match {i + 1}</span>
                  <span className="cricket-fixture-when">{fixtureDate(fixture.scheduledAt)}</span>
                  <span className="cricket-fixture-teams">
                    {teamName(fixture.teamAIndex)} <small>v</small> {teamName(fixture.teamBIndex)}
                  </span>
                  {format.phases[0].groups.length > 1 && fixture.group && <span className="cricket-role-tag">{fixture.group}</span>}
                </li>
              ))}
            </ol>
            {fixtures.length > FIXTURES_SHOWN && (
              <button type="button" className="cricket-fixture-more" onClick={() => setAllFixtures(!allFixtures)}>
                {allFixtures ? "Show fewer" : `Show all ${fixtures.length}`}
                <i className={`fa-solid fa-chevron-${allFixtures ? "up" : "down"}`} aria-hidden="true"></i>
              </button>
            )}
          </section>
        )}
      </ListCard>

      {tournament.format && (
        <div className="cricket-format-actions">
          <Button variant="danger-text" disabled={clearFormat.isPending} onClick={remove}>
            Remove format
          </Button>
        </div>
      )}

      {/* Always in reach: the total and Save, without scrolling to the end. */}
      <div className="cricket-action-bar cricket-format-bar">
        <span className="cricket-format-bar-total">
          <span>
            <strong>{totalMatches}</strong> match{totalMatches === 1 ? "" : "es"}
          </span>
          <small>
            {flexible
              ? "+ the ones you add"
              : !locked && fixtures.length && fixtures.length < totalMatches
                ? `${fixtures.length} now · ${totalMatches - fixtures.length} later`
                : "in all"}
          </small>
        </span>
        <Button
          variant="primary"
          disabled={Boolean(lineUpError || finishError || lockError || (!locked && !byHand && plan.problem)) || setFormat.isPending}
          onClick={save}
        >
          <i className="fa-solid fa-check" aria-hidden="true"></i>{" "}
          {locked ? "Update format" : fixtures.length ? `Save & create ${fixtures.length} matches` : "Save format"}
        </Button>
      </div>
    </div>
  );
}
