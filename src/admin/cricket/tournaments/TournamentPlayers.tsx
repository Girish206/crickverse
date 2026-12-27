import { useMemo, useState } from "react";
import { useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { useSetCricketSquad, useTournamentPlayerMobiles } from "../../../api/hooks/cricket/useCricketTournaments";
import {
  tournamentPlayerIds,
  type CricketMatch,
  type CricketPlayer,
  type CricketPlayerJoinedVia,
  type CricketTournament,
} from "../../../api/types";
import { useAdminAuth } from "../../../context/AdminAuthContext";
import { confirmAction } from "../../components/confirmDelete";
import { Loader } from "../../components/Loader";
import { formatMobile } from "../mobile";
import { onSide } from "../stats";
import { RosterPlayer } from "./CricketTeamPage";
import { NO_ROLES, roleTagsFor } from "./TeamRoleChips";
import { dateText } from "./TournamentInfo";
import { SearchField } from "../SearchField";
import { EmptyState } from "../../components/EmptyState";

const JOINED_LABELS: Record<CricketPlayerJoinedVia, string> = {
  "signed-up": "Signed up themselves",
  invited: "Joined with an organiser's invite code",
  "login-given": "Login set by an admin",
  "not-joined": "No login yet",
};

// The line under a player's name. Super admins' lists carry how they
// registered; organisers and captains get just the number they may see.
function playerDetail(player: CricketPlayer | undefined, mobile: string | undefined) {
  if (!player?.joined) return mobile ? formatMobile(mobile) : undefined;
  const { via, at, hasEmail, addedBy } = player.joined;
  return [
    JOINED_LABELS[via],
    ...(addedBy ? [`Added by ${addedBy}`] : []),
    dateText(at),
    player.mobile ? formatMobile(player.mobile) : "No mobile number",
    ...(via === "not-joined" ? [] : [hasEmail ? "Has email" : "No email"]),
  ].join(" · ");
}

// Whether a player has played one of the tournament's matches: been on a
// side of one that got under way. A fixture not yet started lists its teams'
// whole rosters, so it doesn't count.
function hasPlayed(matches: CricketMatch[], playerId: number) {
  return matches.some((match) => match.status !== "scheduled" && match.teams.some((side) => onSide(side, playerId)));
}

// The Players tab of a tournament: everyone on its teams, team by team.
// Tapping a player opens their profile. Organisers also see the squad's
// players not on a team (in Create Teams or the auction's pool, not in the
// tournament yet), and can take out anyone who hasn't played a match.
export function TournamentPlayers({
  tournament,
  matches = [],
  canEdit = false,
}: {
  tournament: CricketTournament;
  matches?: CricketMatch[];
  // An organiser's, while it isn't finished.
  canEdit?: boolean;
}) {
  const { data: players, isLoading } = useCricketPlayers();
  const { data: mobiles } = useTournamentPlayerMobiles(tournament.id);
  const setSquad = useSetCricketSquad();
  const { admin } = useAdminAuth();
  const [search, setSearch] = useState("");
  const playerById = useMemo(() => new Map((players ?? []).map((player) => [player.id, player])), [players]);

  if (isLoading) return <Loader />;

  const onTeam = tournamentPlayerIds(tournament);
  const onTeamSet = new Set(onTeam);
  const squadOnly = tournament.playerIds.filter((playerId) => !onTeamSet.has(playerId));
  const groups = [
    ...tournament.teams.map((team) => ({ name: team.name, note: null, playerIds: team.playerIds, roles: team })),
    ...(canEdit
      ? [
          {
            name: "In the squad, not on a team",
            note: "Not in the tournament until they're on a team. Only organisers see them.",
            playerIds: squadOnly,
            roles: NO_ROLES,
          },
        ]
      : []),
  ];
  const total = onTeam.length;

  if (total === 0 && !(canEdit && squadOnly.length > 0)) {
    return (
      <EmptyState icon="fa-users" title="No players yet">
        Players show up here once they're on a team.
      </EmptyState>
    );
  }

  // Off their team and out of the squad (the server takes anyone out of the
  // squad off their team too, and out of fixtures not yet started). Everyone
  // else on a team is sent too, so they stay on theirs.
  async function remove(playerId: number) {
    const name = playerById.get(playerId)?.name ?? "this player";
    const team = tournament.teams.find((t) => t.playerIds.includes(playerId));
    const confirmed = await confirmAction(
      `Remove ${name}?`,
      team
        ? `They leave ${team.name} and the ${tournament.name} tournament.`
        : `They leave the ${tournament.name} squad.`,
      "Yes, remove",
    );
    if (!confirmed) return;
    const squad = [...new Set([...tournament.playerIds, ...onTeam])].filter((id) => id !== playerId);
    setSquad.mutate({ id: tournament.id, playerIds: squad });
  }

  const term = search.trim().toLowerCase();
  const shown = groups
    .map((group) => ({
      ...group,
      playerIds: group.playerIds.filter((playerId) => playerById.get(playerId)?.name.toLowerCase().includes(term) ?? !term),
    }))
    .filter((group) => group.playerIds.length > 0);

  return (
    <>
      <p className="admin-hint">
        {total} player{total === 1 ? "" : "s"} in this tournament
        {canEdit && " · anyone yet to play a match can be removed"}
      </p>
      {total + (canEdit ? squadOnly.length : 0) > 6 && (
        <SearchField label="Search players" value={search} onChange={setSearch} />
      )}
      {shown.length === 0 ? (
        <EmptyState icon="fa-magnifying-glass" tone="neutral" title="Nothing found" compact>
          No one matches "{search}".
        </EmptyState>
      ) : (
        shown.map((group, index) => (
          <section key={index} className="cricket-move-team">
            <header>
              <strong>{group.name}</strong>
              <small className="text-muted">{group.playerIds.length}</small>
            </header>
            {group.note && <p className="admin-hint mb-1">{group.note}</p>}
            <ul className="cricket-roster">
              {group.playerIds.map((playerId) => {
                const name = playerById.get(playerId)?.name ?? "player";
                return (
                  <li key={playerId}>
                    <RosterPlayer
                      player={playerById.get(playerId)}
                      tags={roleTagsFor(group.roles, playerId)}
                      detail={playerDetail(playerById.get(playerId), mobiles?.get(playerId))}
                      roleOnRight
                      // Whoever may see a player's number (super admins, the
                      // organisers, their team's captain) sees if they're on the app.
                      showLogin={Boolean(admin?.isSuperAdmin) || Boolean(mobiles?.has(playerId))}
                    />
                    {canEdit && !hasPlayed(matches, playerId) && (
                      <button
                        type="button"
                        className="cricket-roster-more"
                        disabled={setSquad.isPending}
                        onClick={() => void remove(playerId)}
                        title="Remove from the tournament"
                        aria-label={`Remove ${name} from the tournament`}
                      >
                        <i className="fa-solid fa-user-minus" aria-hidden="true"></i>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
