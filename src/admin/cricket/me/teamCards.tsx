import { useNavigate } from "react-router-dom";
import type { CricketMatch, CricketMe, CricketTournament } from "../../../api/types";
import { teamKeyOf } from "../matches/matchUtils";
import { onSide } from "../stats";
import { TeamMark } from "../teams/TeamMark";

// A player's teams as cards: on My Teams (mine) and on any player's
// profile (their Teams tab).

export interface MyTeam {
  key: string;
  name: string;
  // The tournament it plays in; null for friendly (one-off) match sides.
  tournamentName: string | null;
  // A team made outside any tournament (CricketSavedTeam).
  saved?: boolean;
  logoUrl: string | null;
  role: string;
  playerCount: number;
  matches: CricketMatch[];
  // The team's profile page.
  link: string | null;
}

function roleIn(team: { captainId?: number | null; viceCaptainId?: number | null; keeperId?: number | null }, id: number) {
  if (team.captainId === id) return "Captain";
  if (team.viceCaptainId === id) return "Vice-captain";
  if (team.keeperId === id) return "Wicket-keeper";
  return "Player";
}

// Every team I've played for or am on, once each by teamKeyOf: tournament
// teams (their rosters, plus sides I played tournament matches for), then
// friendly sides. A one-off side picked from a tournament team counts as
// that team.
export function myTeams(
  me: Pick<CricketMe, "savedTeams" | "tournaments" | "matches">,
  playerId: number,
  tournamentsById: Map<number, CricketTournament>,
): MyTeam[] {
  const teams = new Map<string, MyTeam>();
  // Off the roster (e.g. a substitute), the newest match's side gives the
  // name, role and squad size.
  const tournamentTeam = (tournamentId: number, index: number, side?: CricketMatch["teams"][number]): MyTeam => {
    const tournament = tournamentsById.get(tournamentId);
    const team = tournament?.teams[index];
    const source = team?.playerIds.includes(playerId) || !side ? team : side;
    return {
      key: `t:${tournamentId}:${index}`,
      name: team?.name ?? side?.name ?? "Team",
      tournamentName: tournament?.name ?? "Tournament",
      logoUrl: team?.logoUrl ?? side?.logoUrl ?? null,
      role: source ? roleIn(source, playerId) : "Player",
      playerCount: source?.playerIds.length ?? 0,
      matches: [],
      link: `/tournaments/${tournamentId}/teams/${index}`,
    };
  };
  // Teams I made or play for outside any tournament, even before a match.
  for (const team of me.savedTeams) {
    teams.set(team.teamKey, {
      key: team.teamKey,
      name: team.name,
      tournamentName: null,
      saved: true,
      logoUrl: team.logoUrl,
      role: team.playerIds.includes(playerId) ? roleIn(team, playerId) : "Organiser",
      playerCount: team.playerIds.length,
      matches: [],
      link: `/teams/saved/${team.id}`,
    });
  }
  for (const tournament of me.tournaments) {
    tournament.teams.forEach((team, index) => {
      if (team.playerIds.includes(playerId)) {
        teams.set(`t:${tournament.id}:${index}`, tournamentTeam(tournament.id, index));
      }
    });
  }
  const when = (m: CricketMatch) => m.scheduledAt ?? m.createdAt;
  for (const match of [...me.matches].sort((a, b) => when(b).localeCompare(when(a)))) {
    const slot = match.teams.findIndex((team) => onSide(team, playerId));
    if (slot === -1) continue;
    const side = match.teams[slot];
    const key = teamKeyOf(match, slot);
    let team = teams.get(key);
    if (!team) {
      const fromTournament = /^t:(\d+):(\d+)$/.exec(key);
      team = fromTournament
        ? tournamentTeam(Number(fromTournament[1]), Number(fromTournament[2]), side)
        : {
            key,
            name: side.name,
            tournamentName: null,
            logoUrl: side.logoUrl ?? null,
            // The newest match comes first, so it sets the role and squad size.
            role: roleIn(side, playerId),
            playerCount: side.playerIds.length,
            matches: [],
            link: `/teams/friendly/${encodeURIComponent(side.name.trim())}`,
          };
      teams.set(key, team);
    }
    team.matches.push(match);
  }
  const all = [...teams.values()];
  return [...all.filter((t) => t.tournamentName !== null), ...all.filter((t) => t.tournamentName === null)];
}


// A team's completed matches, and how many it won and lost (by teamKeyOf).
export function teamRecord(team: MyTeam) {
  const played = team.matches.filter((m) => m.status === "completed");
  const won = played.filter((m) => m.winner !== null && teamKeyOf(m, m.winner) === team.key).length;
  const lost = played.filter((m) => m.winner !== null && teamKeyOf(m, m.winner) !== team.key).length;
  return { played: played.length, won, lost };
}

const LEAD_ROLES = ["Captain", "Vice-captain", "Wicket-keeper", "Organiser"];

// A team's card: its badge, where it plays and my role in it, then its
// record (players, matches, won, win rate) and a won / lost bar. An
// opponent's shows my head-to-head against it instead.
export function TeamCard({ team, from }: { team: MyTeam; from?: string }) {
  const navigate = useNavigate();
  const { played, won, lost } = teamRecord(team);
  const opponent = team.role === "Opponent";
  // An opponent's figures are mine against it.
  const [mineWon, mineLost] = opponent ? [lost, won] : [won, lost];
  // Back on the team / match page returns here.
  const open = () => team.link && navigate(team.link, from ? { state: { from } } : undefined);
  const stats = [
    { label: "Players", value: team.playerCount },
    { label: opponent ? "Met" : "Matches", value: team.matches.length },
    { label: opponent ? "You won" : "Won", value: mineWon },
    { label: "Win rate", value: played > 0 ? `${Math.round((mineWon / played) * 100)}%` : "–" },
  ];
  return (
    <div
      className="cv-team-card"
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => e.key === "Enter" && open()}
    >
      <div className="cv-team-card-head">
        <TeamMark className="cv-team-card-logo" name={team.name} logoUrl={team.logoUrl} />
        <span className="cv-team-card-name">
          <h3>{team.name}</h3>
          <small>
            <i className={`fa-solid ${team.tournamentName ? "fa-trophy" : "fa-handshake"}`} aria-hidden="true"></i>
            <span>{team.tournamentName ?? (team.saved ? "Your team" : "Friendly matches")}</span>
          </small>
        </span>
        <span
          className={`cv-team-role ${LEAD_ROLES.includes(team.role) ? "is-lead" : team.role === "Player" ? "" : "is-plain"}`.trim()}
        >
          {team.role === "Captain" && <i className="fa-solid fa-star" aria-hidden="true"></i>}
          {team.role}
        </span>
      </div>
      <dl className="cv-team-stats">
        {stats.map((s) => (
          <div key={s.label}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>
      {played > 0 && (
        <>
          {/* Won, tied and lost as rounded pieces of one bar; a piece with
              nothing in it is left out, so no empty gap shows. */}
          <div className="cv-team-bar" role="img" aria-label={`${mineWon} won, ${mineLost} lost of ${played}`}>
            {mineWon > 0 && <span className="is-won" style={{ flexGrow: mineWon }}></span>}
            {played - mineWon - mineLost > 0 && <span className="is-tied" style={{ flexGrow: played - mineWon - mineLost }}></span>}
            {mineLost > 0 && <span className="is-lost" style={{ flexGrow: mineLost }}></span>}
          </div>
          <div className="cv-team-bar-legend">
            <span className="is-won">{mineWon} won</span>
            {played - mineWon - mineLost > 0 && <span className="is-tied">{played - mineWon - mineLost} tied</span>}
            <span className="is-lost">{mineLost} lost</span>
          </div>
        </>
      )}
    </div>
  );
}

