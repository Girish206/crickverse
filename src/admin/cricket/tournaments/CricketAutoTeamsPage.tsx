import { useMemo, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { useCricketMatches } from "../../../api/hooks/cricket/useCricketMatches";
import { useCricketMe, useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import {
  useCricketTournament,
  useGenerateCricketTeams,
  useSetCricketMatchSets,
  useTournamentPlayerMobiles,
} from "../../../api/hooks/cricket/useCricketTournaments";
import { isGeneratedTeam, type CricketPlayer } from "../../../api/types";
import { useAdminAuth } from "../../../context/AdminAuthContext";
import { canManageTournament } from "../canManage";
import { FINISHED_NOTE, tournamentFinished, tournamentStarted } from "./tournamentLifecycle";
import { roleOf } from "../playerRoles";
import { ListCard } from "../../components/ListCard";
import { LoadProblem } from "../LoadProblem";
import { PageHeader } from "../../components/PageHeader";
import { Button } from "../../components/Button";
import { confirmAction } from "../../components/confirmDelete";
import { Loader } from "../../components/Loader";
import { CricketSquadPicker } from "./CricketSquadPicker";
import { BottomSheet } from "../BottomSheet";
import { AutoTeamCount, defaultTeamNames } from "./CricketTeamTools";
import "../../dms/css/adminDisplays.css";
import "../../admin.css";
import "../cricket.css";
import { EmptyAction, EmptyState } from "../../components/EmptyState";

function PlayerLabel({ player }: { player: CricketPlayer | undefined }) {
  const role = roleOf(player?.role ?? null);
  return (
    <>
      <span className="cricket-player-name">{player?.name ?? "Removed player"}</span>
      {role && <small className="cricket-role-label">{role.label}</small>}
    </>
  );
}

// One step of the builder: its number (a tick once done), title, a line on
// what to do, and where it stands ("8 players").
function BuildStep({
  step,
  title,
  hint,
  status,
  done,
  children,
}: {
  step: number;
  title: string;
  hint: string;
  status: string;
  done: boolean;
  children: ReactNode;
}) {
  return (
    <section className="card cricket-build-step" aria-label={`Step ${step}: ${title}`}>
      <div className="admin-card-body">
        <header className="cricket-build-step-head">
          <span className={`cricket-build-step-num ${done ? "is-done" : ""}`.trim()} aria-hidden="true">
            {done ? <i className="fa-solid fa-check"></i> : step}
          </span>
          <div className="cricket-build-step-title">
            <h2>{title}</h2>
            <p>{hint}</p>
          </div>
          <span className="cricket-build-step-chip">{status}</span>
        </header>
        {children}
      </div>
    </section>
  );
}

// "Create automatically", on its own page: how many teams, then the squad,
// matched sets of equal strength, and generating — each set is dealt out so
// every team gets one of each. Opened from the tournament's Teams tab.
export function CricketAutoTeamsPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { data: tournament, isLoading, error, refetch } = useCricketTournament(id);
  const { data: players } = useCricketPlayers();
  const { data: matches, isLoading: loadingMatches } = useCricketMatches(id);
  const setMatchSets = useSetCricketMatchSets();
  const generateTeams = useGenerateCricketTeams();
  const [picked, setPicked] = useState<number[]>([]);
  // How many teams the organiser picked; they're only made on Generate.
  const [chosenCount, setChosenCount] = useState<number | null>(null);
  // A dealt line-up being looked over before it's saved.
  const [preview, setPreview] = useState<number[][] | null>(null);
  const [search, setSearch] = useState("");
  const { admin } = useAdminAuth();
  const { data: me } = useCricketMe();
  const canManage = canManageTournament(admin, tournament, me?.player?.id);
  const { data: mobiles } = useTournamentPlayerMobiles(id, canManage);
  const playerById = useMemo(() => new Map((players ?? []).map((player) => [player.id, player])), [players]);
  const backTo = `/tournaments/${id}?tab=teams`;

  // Generating reshuffles every team, so it's closed once a match starts
  // (and while the tournament is marked finished).
  const finished = tournamentFinished(tournament);
  const started = tournamentStarted(matches);
  if (isLoading || loadingMatches || !tournament || !canManage || started || finished) {
    return (
      <>
        <PageHeader title="Create Teams" back={backTo} backLabel="Back to teams" />
        {isLoading || loadingMatches ? (
          <Loader page />
        ) : (
          <ListCard title="Create Teams">
            {!tournament ? (
              <LoadProblem what="tournament" error={error} onRetry={() => void refetch()} />
            ) : (
              <p>
                {!canManage
                  ? "Only the tournament's organiser can create its teams."
                  : finished
                    ? FINISHED_NOTE
                    : "The tournament's matches have started, so the teams can't be generated again. Open a team to move or swap its players."}
              </p>
            )}
          </ListCard>
        )}
      </>
    );
  }

  // Only the generated teams are filled from matched sets; hand-built ones
  // keep their players, who aren't matched.
  const generatedTeams = tournament.teams.filter(isGeneratedTeam);
  const manualTeams = tournament.teams.filter((team) => !isGeneratedTeam(team));
  const onManualTeam = new Set(manualTeams.flatMap((team) => team.playerIds));
  const sets = tournament.matchSets.map((set) => set.playerIds);
  // Teams already generated stay, and a matched set needs a team per player.
  const minimumCount = Math.max(2, generatedTeams.length, ...sets.map((set) => set.length));
  const teamCount = Math.max(minimumCount, chosenCount ?? 0);
  // Generate creates these first, then deals the sets out over every one.
  const newTeamNames = defaultTeamNames(tournament, teamCount - generatedTeams.length);
  const matched = new Set(sets.flat());
  // Only the squad can be matched.
  const squad = (players ?? []).filter(
    (player) => tournament.playerIds.includes(player.id) && !onManualTeam.has(player.id),
  );
  const unmatched = squad.filter((player) => !matched.has(player.id));
  // By name, or by mobile number (digits only).
  const term = search.trim().toLowerCase();
  const digits = term.replace(/\D/g, "");
  const byNumber = digits.length >= 3 && /^[\d\s+()-]+$/.test(term);
  const available = unmatched.filter((player) =>
    !term
      ? true
      : byNumber
        ? (mobiles?.get(player.id) ?? player.mobile ?? "").replace(/\D/g, "").includes(digits)
        : player.name.toLowerCase().includes(term),
  );
  const hasRosters = generatedTeams.some((team) => team.playerIds.length > 0);
  const busy = setMatchSets.isPending || generateTeams.isPending;

  function saveSets(next: number[][]) {
    setMatchSets.mutate({ id: tournament!.id, sets: next, teamCount });
  }

  // Picking the last player a set needs files it straight away.
  function togglePick(playerId: number) {
    if (picked.includes(playerId)) {
      setPicked(picked.filter((other) => other !== playerId));
      return;
    }
    const next = [...picked, playerId];
    if (next.length === teamCount) {
      saveSets([...sets, next]);
      setPicked([]);
    } else {
      setPicked(next);
    }
  }

  // The sets as they'll be dealt: players on a hand-built team stay out.
  const dealSets = sets.map((set) => set.filter((playerId) => !onManualTeam.has(playerId)));
  // Teams in the order the server fills them: generated ones, then new.
  const previewNames = [...generatedTeams.map((team) => team.name), ...newTeamNames];

  // Nothing is saved yet: shows a dealt line-up to look over first.
  function openPreview() {
    setPreview(dealOut(dealSets, teamCount));
  }

  // Saves exactly the line-up shown (creating any new teams first).
  async function savePreview() {
    if (!preview) return;
    const regenerating = tournament!.generatedAt !== null || hasRosters;
    try {
      await generateTeams.mutateAsync({ id: tournament!.id, newTeams: newTeamNames, rosters: preview });
      setPreview(null);
      // Done here: straight to the teams just made.
      toast.success(regenerating ? "Teams updated" : `${preview.length} teams created`);
      navigate(backTo);
    } catch {
      // Shown as a toast (e.g. the sets changed meanwhile: shuffle again).
    }
  }

  // Where the organiser is: each step ticks off as it's done.
  const matchedCount = sets.flat().length;
  const steps = [
    { label: "Teams", done: true },
    { label: "Squad", done: squad.length >= teamCount },
    { label: "Match", done: sets.length > 0 && unmatched.length === 0 },
    { label: "Create", done: tournament.generatedAt !== null && !busy },
  ];
  const current = steps.findIndex((step) => !step.done);

  return (
    <div className="cricket-page has-action-bar">
      <PageHeader title="Create Teams" subtitle={tournament.name} back={backTo} backLabel="Back to teams" />

      <ol className="cricket-build-progress" aria-label="Steps">
        {steps.map((step, index) => (
          <li
            key={step.label}
            className={step.done ? "is-done" : index === current ? "is-current" : ""}
            aria-current={index === current ? "step" : undefined}
          >
            <span className="cricket-build-progress-dot">
              {step.done ? <i className="fa-solid fa-check" aria-hidden="true"></i> : index + 1}
            </span>
            <span className="cricket-build-progress-label">{step.label}</span>
          </li>
        ))}
      </ol>

      {tournament.generatedAt && (
        <div className="card cricket-build-done">
          <div className="admin-card-body">
            <EmptyState
              icon="fa-circle-check"
              tone="success"
              title="Teams created"
              compact
              action={<EmptyAction to={backTo}>Open the Teams tab</EmptyAction>}
            >
              Move or swap players there, or change the sets below and regenerate.
            </EmptyState>
          </div>
        </div>
      )}

      <BuildStep
        step={1}
        title="How many teams?"
        hint="They're created at the end, when you tap Create."
        status={`${teamCount} teams`}
        done={steps[0].done}
      >
        <AutoTeamCount tournament={tournament} count={teamCount} minimum={minimumCount} onChange={setChosenCount} />
        {manualTeams.length > 0 && (
          <p className="admin-hint mt-2 mb-0">
            <i className="fa-solid fa-hand-pointer" aria-hidden="true"></i> Kept as they are:{" "}
            <strong>{manualTeams.map((team) => team.name).join(", ")}</strong> (built by hand).
          </p>
        )}
      </BuildStep>

      <BuildStep
        step={2}
        title="Squad"
        hint="Add the players taking part by mobile number."
        status={`${tournament.playerIds.length} player${tournament.playerIds.length === 1 ? "" : "s"}`}
        done={steps[1].done}
      >
        <CricketSquadPicker tournament={tournament} busy={busy} />
      </BuildStep>

      <BuildStep
        step={3}
        title="Match players"
        hint={`Pick ${teamCount} players of equal strength — each one goes to a different team.`}
        status={`${sets.length} set${sets.length === 1 ? "" : "s"}`}
        done={steps[2].done}
      >
            <div className="cricket-match-layout">
              <section className="cricket-panel">
                <div className="cricket-panel-head">
                  <h2>Unmatched ({unmatched.length})</h2>
                </div>
                <input
                  type="search"
                  className="form-control shadow-none mb-2"
                  placeholder="Search by name or mobile"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {picked.length > 0 && (
                  <div className="cricket-picked-bar">
                    <span>
                      Picked {picked.length}/{teamCount}:{" "}
                      <strong>{picked.map((playerId) => playerById.get(playerId)?.name).join(", ")}</strong>
                    </span>
                    <div className="d-flex gap-2">
                      <button
                        type="button"
                        className="admin-link-btn"
                        disabled={busy}
                        title="For leftover players when the count doesn't divide evenly"
                        onClick={() => {
                          saveSets([...sets, picked]);
                          setPicked([]);
                        }}
                      >
                        Save as short set
                      </button>
                      <button type="button" className="admin-link-btn" onClick={() => setPicked([])}>
                        Clear
                      </button>
                    </div>
                  </div>
                )}
                <div className="cricket-pick-list">
                  {available.length === 0 ? (
                    squad.length ? (
                      <EmptyState icon="fa-circle-check" tone="success" title="Everyone's matched" compact>
                        Everyone in the squad is in a set.
                      </EmptyState>
                    ) : (
                      <EmptyState icon="fa-users" title="No squad yet" compact>
                        Pick the squad above first.
                      </EmptyState>
                    )
                  ) : (
                    available.map((player) => (
                      <button
                        type="button"
                        key={player.id}
                        className={`cricket-pick ${picked.includes(player.id) ? "is-picked" : ""}`}
                        aria-pressed={picked.includes(player.id)}
                        disabled={busy}
                        onClick={() => togglePick(player.id)}
                      >
                        <i
                          className={`fa-${picked.includes(player.id) ? "solid fa-circle-check" : "regular fa-circle"}`}
                          aria-hidden="true"
                        ></i>
                        <PlayerLabel player={player} />
                      </button>
                    ))
                  )}
                </div>
              </section>

              <section className="cricket-panel">
                <div className="cricket-panel-head">
                  <h2>Matched Sets ({sets.length})</h2>
                  {sets.length > 0 && (
                    <button
                      type="button"
                      className="admin-link-btn text-danger"
                      disabled={busy}
                      onClick={async () => {
                        if (await confirmAction("Clear all matched sets?", "Every player goes back to Available.", "Clear all")) {
                          saveSets([]);
                        }
                      }}
                    >
                      Clear all
                    </button>
                  )}
                </div>
                {sets.length === 0 ? (
                  <EmptyState icon="fa-layer-group" tone="neutral" title="No sets yet" compact>
                    Match players above to build sets.
                  </EmptyState>
                ) : (
                  <ol className="cricket-set-list">
                    {sets.map((set, index) => (
                      <li key={set.join("-")} className={set.length < teamCount ? "is-short" : ""}>
                        <span className="cricket-set-number">{index + 1}</span>
                        <div className="cricket-set-players">
                          {set.map((playerId, i) => (
                            <span key={playerId} className="cricket-set-player">
                              {i > 0 && <span className="cricket-vs">vs</span>}
                              <PlayerLabel player={playerById.get(playerId)} />
                            </span>
                          ))}
                          {set.length < teamCount && <small className="text-muted">short set</small>}
                        </div>
                        <button
                          type="button"
                          className="cricket-icon-btn"
                          title="Unmatch this set"
                          aria-label="Unmatch this set"
                          disabled={busy}
                          onClick={() => saveSets(sets.filter((_, i) => i !== index))}
                        >
                          <i className="fa-solid fa-xmark" aria-hidden="true"></i>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
      </BuildStep>

      {/* Step 4, always in reach: creates the teams and deals the sets out. */}
      <div className="cricket-action-bar cricket-build-bar">
        <span className="cricket-build-bar-summary">
          {sets.length === 0 ? (
            "Match players to create teams"
          ) : (
            <>
              <strong>
                {sets.length} set{sets.length === 1 ? "" : "s"}
              </strong>{" "}
              · {matchedCount} player{matchedCount === 1 ? "" : "s"} → {teamCount} teams
            </>
          )}
        </span>
        <Button variant="primary" disabled={busy || sets.length === 0} onClick={openPreview}>
          <i className="fa-solid fa-eye" aria-hidden="true"></i>{" "}
          {tournament.generatedAt ? "Regenerate" : `Preview ${teamCount} teams`}
        </Button>
      </div>

      {preview && (
        <BottomSheet
          title="Preview teams"
          icon="fa-solid fa-eye"
          onClose={() => setPreview(null)}
          fullScreen
          footer={
            <div className="cricket-preview-actions">
              <Button variant="outline" disabled={generateTeams.isPending} onClick={openPreview}>
                <i className="fa-solid fa-shuffle" aria-hidden="true"></i> Shuffle again
              </Button>
              <button
                type="button"
                className="cricket-sheet-submit"
                disabled={generateTeams.isPending}
                onClick={savePreview}
              >
                <i className="fa-solid fa-check" aria-hidden="true"></i>{" "}
                {tournament.generatedAt || hasRosters ? "Use these teams" : `Create ${teamCount} teams`}
              </button>
            </div>
          }
        >
          <p className="admin-hint">
            Not saved yet. Shuffle again for a new mix — each set's players still go to different teams.
            {hasRosters && " Saving replaces the current players and any swaps you made."}
            {manualTeams.length > 0 && " Hand-built teams stay as they are."}
          </p>
          <div className="cricket-preview-teams">
            {preview.map((roster, index) => (
              <section key={previewNames[index]} className="cricket-preview-team">
                <header>
                  <strong>{previewNames[index]}</strong>
                  {index >= generatedTeams.length && <span className="cricket-preview-new">New</span>}
                  <small>
                    {roster.length} player{roster.length === 1 ? "" : "s"}
                  </small>
                </header>
                <ol>
                  {roster.map((playerId) => (
                    <li key={playerId}>
                      <PlayerLabel player={playerById.get(playerId)} />
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        </BottomSheet>
      )}
    </div>
  );
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Deals every set out as the server would: its players shuffled, each to a
// different team, the teams with fewest players first (ties at random).
function dealOut(sets: number[][], teamCount: number): number[][] {
  const rosters = Array.from({ length: teamCount }, () => [] as number[]);
  const teams = Array.from({ length: teamCount }, (_, index) => index);
  for (const set of sets) {
    const targets = shuffle(teams)
      .sort((a, b) => rosters[a].length - rosters[b].length)
      .slice(0, set.length);
    shuffle(set).forEach((playerId, index) => rosters[targets[index]].push(playerId));
  }
  return rosters;
}
