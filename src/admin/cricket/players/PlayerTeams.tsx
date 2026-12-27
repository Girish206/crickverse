import { playsInTournament, type CricketMatch, type CricketPlayer, type CricketTournament } from "../../../api/types";
import { EmptyState } from "../../components/EmptyState";
import { myTeams, TeamCard } from "../me/teamCards";
import "../me/me.css";

// The profile's Teams tab: every team the player is on or has played for,
// as on My Teams — tournament teams first, then friendly sides.
export function PlayerTeams({
  player,
  tournaments,
  matches,
}: {
  player: CricketPlayer;
  tournaments: CricketTournament[];
  matches: CricketMatch[];
}) {
  const byId = new Map(tournaments.map((t) => [t.id, t]));
  const own = tournaments.filter((t) => playsInTournament(t, player.id));
  // Their saved teams aren't loaded for others; the ones they played
  // matches for show as friendly sides.
  const teams = myTeams({ savedTeams: [], tournaments: own, matches }, player.id, byId);
  if (teams.length === 0) {
    return (
      <EmptyState icon="fa-people-group" tone="info" title="No teams yet">
        Teams {player.name.split(" ")[0]} plays for show up here.
      </EmptyState>
    );
  }
  return (
    <div className="cv-team-grid">
      {teams.map((team) => (
        <TeamCard key={team.key} team={team} />
      ))}
    </div>
  );
}
