import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { fetchTeamInvite } from "../../../api/hooks/cricket/useCricketTeamInvites";
import { messageFor } from "../../../api/mutationErrors";
import {
  useAddCricketTeams,
  useCricketTournaments,
  useSetCricketTeamLogo,
  useUpdateCricketTeam,
} from "../../../api/hooks/cricket/useCricketTournaments";
import { isGeneratedTeam, type CricketTournament } from "../../../api/types";
import { Button } from "../../components/Button";
import { ModalForm } from "../../components/ModalForm";
import { SubmitButton } from "../../components/SubmitButton";
import InputComp from "../../dms/components/InputComp";
import { AddPlayerByMobile } from "../players/AddPlayerByMobile";
import { PlayerCard } from "../players/PlayerCard";
import { QrScannerSheet, type ScanReply } from "../qr/QrScannerSheet";
import type { QrTarget } from "../qr/qrLinks";
import { TeamLogoField } from "../teams/TeamLogoField";
import { useImagePick } from "./CricketTournamentForm";
import { usePreviousSeasonPlayers } from "./previousSeason";
import { NO_ROLES, rolesOf, rolesWithout, TeamRoleChips, type TeamRoles } from "./TeamRoleChips";
import { EmptyState } from "../../components/EmptyState";

export const MAX_TEAMS = 16;

const nameKey = (name: string) => name.trim().toLowerCase();

// "Team A", "Team B", ... skipping names the tournament already has.
export function defaultTeamNames(tournament: CricketTournament, count: number) {
  const taken = new Set(tournament.teams.map((team) => nameKey(team.name)));
  const names: string[] = [];
  for (let i = 0; names.length < count; i++) {
    const name = `Team ${i < 26 ? String.fromCharCode(65 + i) : i + 1}`;
    if (!taken.has(nameKey(name))) names.push(name);
  }
  return names;
}

// Which team each player of this tournament is on.
const teamOfPlayer = (tournament: CricketTournament) =>
  new Map(tournament.teams.flatMap((team, index) => team.playerIds.map((id) => [id, index] as const)));

// "Automatically": pick how many generated teams, then the squad / matched
// sets / generate steps fill them. Nothing is created here: the teams are
// made at the end, by Generate. Hand-built teams count towards the limit
// but aren't touched. `minimum`: teams already generated, or the biggest
// matched set — fewer couldn't take them.
export function AutoTeamCount({
  tournament,
  count,
  minimum,
  onChange,
}: {
  tournament: CricketTournament;
  count: number;
  minimum: number;
  onChange: (count: number) => void;
}) {
  const generated = tournament.teams.filter(isGeneratedTeam);
  const room = MAX_TEAMS - (tournament.teams.length - generated.length);
  // The teams it will end up with: those already made, then the new ones.
  const names = [
    ...generated.map((team) => team.name),
    ...defaultTeamNames(tournament, Math.max(0, count - generated.length)),
  ];

  return (
    <div className="cricket-count-picker">
      <div className="cricket-count-stepper" role="group" aria-label="Number of teams">
        <button
          type="button"
          aria-label="Fewer teams"
          disabled={count <= minimum}
          onClick={() => onChange(count - 1)}
        >
          <i className="fa-solid fa-minus" aria-hidden="true"></i>
        </button>
        <output className="cricket-count-stepper-value" aria-live="polite">
          <strong>{count}</strong>
          <small>teams</small>
        </output>
        <button type="button" aria-label="More teams" disabled={count >= room} onClick={() => onChange(count + 1)}>
          <i className="fa-solid fa-plus" aria-hidden="true"></i>
        </button>
      </div>
      <ul className="cricket-count-names" aria-label="Teams to be created">
        {names.map((name, index) => (
          <li key={name} className={index >= generated.length ? "is-new" : ""}>
            {name}
          </li>
        ))}
      </ul>
    </div>
  );
}

// "Manually": a new team (or an existing one being edited) — its name and
// players picked from the shared list.
export function TeamForm({
  tournament,
  index,
  onSaved,
}: {
  tournament: CricketTournament;
  index?: number;
  onSaved: () => void;
}) {
  const { data: players } = useCricketPlayers();
  const addTeams = useAddCricketTeams();
  const updateTeam = useUpdateCricketTeam();
  const setLogo = useSetCricketTeamLogo();
  const existing = index === undefined ? undefined : tournament.teams[index];
  const logo = useImagePick(existing?.logoUrl);
  const [name, setName] = useState(existing?.name ?? defaultTeamNames(tournament, 1)[0]);
  const [picked, setPicked] = useState<number[]>(existing?.playerIds ?? []);
  const [roles, setRoles] = useState<TeamRoles>(existing ? rolesOf(existing) : NO_ROLES);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  // A new season: last season's players not on a team here, listed on demand.
  const previous = usePreviousSeasonPlayers(tournament);
  const [showPrevious, setShowPrevious] = useState(false);
  const previousIds = previous?.playerIds ?? [];
  const fromPrevious = new Set(showPrevious ? previousIds : []);

  const onTeam = teamOfPlayer(tournament);
  // A player plays for one team in a tournament: anyone on another team is
  // left out of the list.
  const onOtherTeam = (playerId: number) => {
    const otherTeam = onTeam.get(playerId);
    return otherTeam !== undefined && otherTeam !== index;
  };
  // The tournament's squad plus anyone picked (e.g. added by mobile number);
  // the whole player list is too long to show. Saving puts picks in the squad.
  const listedIds = [...new Set([...tournament.playerIds, ...picked, ...fromPrevious])].filter((id) => !onOtherTeam(id));
  const hiddenCount = new Set([...tournament.playerIds, ...picked]).size - listedIds.length;
  const visible = (players ?? []).filter(
    (player) => listedIds.includes(player.id) && player.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const saving = addTeams.isPending || updateTeam.isPending || setLogo.isPending;

  function toggle(playerId: number) {
    if (picked.includes(playerId)) {
      setPicked(picked.filter((id) => id !== playerId));
      setRoles(rolesWithout(roles, playerId));
    } else {
      setPicked([...picked, playerId]);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError("Give the team a name.");
    if (tournament.teams.some((team, i) => i !== index && nameKey(team.name) === nameKey(trimmed))) {
      return setError(`There's already a team called "${trimmed}".`);
    }
    const team = { name: trimmed, playerIds: picked, ...roles };
    const saved =
      index === undefined
        ? await addTeams.mutateAsync({ id: tournament.id, teams: [{ ...team, manual: true }] })
        : await updateTeam.mutateAsync({ id: tournament.id, index, ...team });
    // undefined = untouched; null = removed (only if there was one). A new
    // team is the last one.
    if (logo.file || (logo.file === null && existing?.logoUrl)) {
      await setLogo.mutateAsync({ id: tournament.id, index: index ?? saved.teams.length - 1, logo: logo.file });
    }
    onSaved();
  }

  return (
    <ModalForm onSubmit={onSubmit}>
      <TeamLogoField pick={logo} />
      <InputComp
        label="Team Name"
        required
        maxLength={60}
        value={name}
        error={error ?? undefined}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          setName(e.target.value);
          setError(null);
        }}
      />
      <div className="d-flex justify-content-between align-items-center mb-2">
        <label className="form-label m-0">
          Players ({picked.length})
          {picked.length > 0 && <small className="text-muted fw-normal"> · tap C, VC or WK to pick leaders</small>}
        </label>
        {picked.length > 0 && (
          <button
            type="button"
            className="admin-link-btn"
            onClick={() => {
              setPicked([]);
              setRoles(NO_ROLES);
            }}
          >
            Clear
          </button>
        )}
      </div>
      <AddPlayerByMobile
        blockedReason={(playerId) => {
          if (picked.includes(playerId)) return "Already in this team";
          const otherTeam = onTeam.get(playerId);
          return otherTeam !== undefined && otherTeam !== index ? `Already on ${tournament.teams[otherTeam].name}` : null;
        }}
        onAdded={(player) => setPicked((current) => [...current, player.id])}
      />
      {previous && previousIds.length > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
          <Button variant="outline" size="sm" onClick={() => setShowPrevious((shown) => !shown)}>
            <i className="fa-solid fa-clock-rotate-left" aria-hidden="true"></i>{" "}
            {showPrevious ? `Hide ${previous.label} players` : `Show ${previous.label} players (${previousIds.length})`}
          </Button>
          {showPrevious && (
            <button
              type="button"
              className="admin-link-btn"
              onClick={() => setPicked((current) => [...new Set([...current, ...previousIds])])}
            >
              Select all {previousIds.length}
            </button>
          )}
        </div>
      )}
      <input
        type="search"
        className="form-control shadow-none my-2"
        placeholder="Search players"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {hiddenCount > 0 && (
        <small className="admin-hint d-block mb-2">
          {hiddenCount} player{hiddenCount === 1 ? " is" : "s are"} already on other teams, so not listed.
        </small>
      )}
      <div className="cricket-player-card-list cricket-team-pick-list">
        {visible.length === 0 ? (
          listedIds.length ? (
            <EmptyState icon="fa-magnifying-glass" tone="neutral" title="Nothing found" compact>
              No players match.
            </EmptyState>
          ) : hiddenCount ? (
            <EmptyState icon="fa-circle-check" tone="success" title="Everyone's on a team" compact>
              Add more players by mobile number above.
            </EmptyState>
          ) : (
            <EmptyState icon="fa-user-plus" title="No players yet" compact>
              Add them by mobile number above.
            </EmptyState>
          )
        ) : (
          visible.map((player) => {
            const isPicked = picked.includes(player.id);
            return (
              <PlayerCard
                key={player.id}
                player={player}
                selected={isPicked}
                // Not in this season yet: from last season's list.
                tag={fromPrevious.has(player.id) && !tournament.playerIds.includes(player.id) ? previous?.label : undefined}
                onClick={() => toggle(player.id)}
              >
                <TeamRoleChips roles={roles} playerId={player.id} playerName={player.name} onChange={setRoles} />
              </PlayerCard>
            );
          })
        )}
      </div>
      <SubmitButton loading={saving}>{index === undefined ? "Add Team" : "Save"}</SubmitButton>
    </ModalForm>
  );
}

// Scan a team's invite QR code (its page → Players → Invite link) to copy
// it in: its name, players and leaders — any team, even one from someone
// else's tournament or a saved team you don't follow (the code is their
// say-so). Players already on a team here are left out. Closes once added.
export function ScanTeamSheet({
  tournament,
  onClose,
  onAdded = onClose,
}: {
  tournament: CricketTournament;
  onClose: () => void;
  onAdded?: () => void;
}) {
  const addTeams = useAddCricketTeams();

  async function onScan(target: QrTarget): Promise<ScanReply> {
    if (target.kind !== "team") return;
    if (tournament.teams.length >= MAX_TEAMS) return { tone: "error", text: `This tournament already has ${MAX_TEAMS} teams` };
    try {
      const team = await fetchTeamInvite(target.code);
      if (team.kind === "tournament" && team.tournamentId === tournament.id) {
        return { tone: "info", text: `${team.name} is already in this tournament` };
      }
      if (tournament.teams.some((t) => nameKey(t.name) === nameKey(team.name))) {
        return { tone: "error", text: `There's already a team called "${team.name}" here` };
      }
      const onTeam = teamOfPlayer(tournament);
      const playerIds = team.playerIds.filter((id) => !onTeam.has(id));
      await addTeams.mutateAsync({
        id: tournament.id,
        teams: [
          {
            name: team.name,
            playerIds,
            captainId: team.captainId,
            viceCaptainId: team.viceCaptainId,
            keeperId: team.keeperId,
            manual: true,
          },
        ],
      });
      const left = team.playerIds.length - playerIds.length;
      toast.success(
        `${team.name} added with ${playerIds.length} player${playerIds.length === 1 ? "" : "s"}` +
          (left ? ` (${left} already on a team here, left out)` : ""),
      );
      onAdded();
    } catch (err) {
      return { tone: "error", text: messageFor(err) };
    }
  }

  return (
    <QrScannerSheet
      title="Scan Team QR"
      hint="Point the camera at the team's invite QR code (its page → Players → Invite link)"
      accept={["team"]}
      onScan={onScan}
      onClose={onClose}
    />
  );
}

// "Choose from existing teams": every team in every other tournament,
// copied in (name and players). Players already on a team here are left out.
// Or scan a team's QR code to bring in one that isn't listed.
export function ExistingTeamPicker({ tournament, onSaved }: { tournament: CricketTournament; onSaved: () => void }) {
  const { data: tournaments } = useCricketTournaments();
  const addTeams = useAddCricketTeams();
  const [search, setSearch] = useState("");
  const [scanning, setScanning] = useState(false);

  // The same team (name + players) in several tournaments shows once, from
  // its newest one (the list comes newest first).
  const options = useMemo(() => {
    const seen = new Set<string>();
    return (tournaments ?? [])
      .filter((t) => t.id !== tournament.id)
      .flatMap((t) => t.teams.map((team) => ({ ...team, from: t.name })))
      .filter((team) => {
        const key = `${nameKey(team.name)}|${[...team.playerIds].sort((a, b) => a - b).join(",")}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [tournaments, tournament.id]);

  const onTeam = teamOfPlayer(tournament);
  const names = new Set(tournament.teams.map((team) => nameKey(team.name)));
  const full = tournament.teams.length >= MAX_TEAMS;
  const query = search.trim().toLowerCase();
  const visible = options.filter(
    (team) => team.name.toLowerCase().includes(query) || team.from.toLowerCase().includes(query),
  );

  async function add(team: (typeof options)[number]) {
    const playerIds = team.playerIds.filter((id) => !onTeam.has(id));
    await addTeams.mutateAsync({ id: tournament.id, teams: [{ name: team.name, playerIds, manual: true }] });
    onSaved();
  }

  return (
    <div>
      <button type="button" className="cricket-qr-scan-btn" disabled={full} onClick={() => setScanning(true)}>
        <i className="fa-solid fa-qrcode" aria-hidden="true"></i> Scan a team's QR code
      </button>
      {scanning && <ScanTeamSheet tournament={tournament} onClose={() => setScanning(false)} onAdded={onSaved} />}
      <input
        type="search"
        className="form-control shadow-none mb-2"
        placeholder="Search teams or tournaments"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {full && <div className="admin-banner admin-banner-error mb-2">This tournament already has {MAX_TEAMS} teams.</div>}
      <div className="cricket-player-card-list cricket-team-pick-list">
        {visible.length === 0 ? (
          options.length ? (
            <EmptyState icon="fa-magnifying-glass" tone="neutral" title="Nothing found" compact>
              No teams match.
            </EmptyState>
          ) : (
            <EmptyState icon="fa-people-group" tone="neutral" title="No other teams yet" compact>
              Teams from your other tournaments show up here.
            </EmptyState>
          )
        ) : (
          visible.map((team, i) => {
            const added = names.has(nameKey(team.name));
            const busy = team.playerIds.filter((id) => onTeam.has(id)).length;
            return (
              <div key={i} className="cricket-existing-team">
                <span className="cricket-existing-team-body">
                  <span className="cricket-player-name">{team.name}</span>
                  <small className="text-muted">
                    {team.from} · {team.playerIds.length} player{team.playerIds.length === 1 ? "" : "s"}
                    {busy > 0 && !added && ` · ${busy} already on a team here (left out)`}
                  </small>
                </span>
                <Button
                  variant="outline"
                  disabled={added || full || addTeams.isPending}
                  title={added ? "A team with this name is already in the tournament" : undefined}
                  onClick={() => add(team)}
                >
                  {added ? "Added" : "Add"}
                </Button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
