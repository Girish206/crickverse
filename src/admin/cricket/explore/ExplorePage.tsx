import { Link } from "react-router-dom";
import { useMyFollows } from "../../../api/hooks/cricket/useCricketFollows";
import { useCricketMatches } from "../../../api/hooks/cricket/useCricketMatches";
import { useCricketMe, useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { useCricketTournaments } from "../../../api/hooks/cricket/useCricketTournaments";
import type { CricketMatch, CricketPlayer } from "../../../api/types";
import { ListCard } from "../../components/ListCard";
import { Loader } from "../../components/Loader";
import { FollowButton } from "../follow/FollowButton";
import { GlobalSearch } from "../GlobalSearch";
import { HomeRail, HomeSection } from "../HomeSection";
import { BOARDS } from "../leaderboard/CricketLeaderboard";
import { AwardCard } from "../matches/AwardCard";
import { usePlayerNames, usePlayerPhotos } from "../matches/matchUtils";
import { roleOf } from "../playerRoles";
import { PlayerAvatar } from "../players/PlayerAvatar";
import { onSide, playerStats, type PlayerStats } from "../stats";
import { TournamentCard, tournamentPhase } from "../tournaments/TournamentCard";
import "../cricket.css";
import "../me/me.css";
import "./explore.css";

// The leaderboards whose top three show under Top performers.
const TOP_BOARDS = ["MVP", "Most Runs", "Most Wickets"];

// The all-time bests under Records: the leader of each board.
const RECORDS = [
  { board: "Highest Score", title: "Highest score", label: "Runs" },
  { board: "Best Bowling", title: "Best bowling", label: "Figures" },
  { board: "Most Sixes", title: "Most sixes", label: "6s" },
  { board: "Most Fours", title: "Most fours", label: "4s" },
  { board: "Best Strike Rate", title: "Best strike rate", label: "SR" },
  { board: "Best Economy", title: "Best economy", label: "Econ" },
];

const MAX_SUGGESTIONS = 8;

// Explore (in the menu): cricket beyond the player's own, so nothing here
// repeats Home — search, tournaments they're not in or following, the top
// performers, players to follow and the all-time records.
export function ExplorePage() {
  const { data: me } = useCricketMe();
  const { data: follows } = useMyFollows();
  const { data: tournaments } = useCricketTournaments();
  const { data: players } = useCricketPlayers();
  const { data: matches, isLoading } = useCricketMatches();

  const myId = me?.player?.id ?? null;
  const followed = (kind: string) =>
    new Set((follows?.follows ?? []).filter((f) => f.kind === kind).map((f) => f.targetId));
  const followedTournaments = followed("tournament");
  const followedPlayers = followed("player");
  const all = matches ?? [];
  const rows = [...playerStats(all).values()];

  // Ongoing first, then upcoming; not theirs, not followed, not over.
  const mine = new Set((me?.tournaments ?? []).map((t) => t.id));
  const discover = (tournaments ?? [])
    .map((t) => ({ t, phase: tournamentPhase(t, all) }))
    .filter(({ t, phase }) => !mine.has(t.id) && !followedTournaments.has(t.id) && (phase === "ongoing" || phase === "upcoming"))
    .sort((a, b) => (a.phase === b.phase ? 0 : a.phase === "ongoing" ? -1 : 1))
    .slice(0, 8)
    .map(({ t }) => t);

  return (
    <ListCard
      title="Explore"
      icon="fa-solid fa-compass"
      subtitle="Tournaments, players and records beyond your own"
      plain
      page
      className="cv-me cv-explore"
    >
      <GlobalSearch field />

      {discover.length > 0 && (
        <HomeSection title="Discover tournaments" icon="fa-solid fa-trophy" tone="tournaments">
          <HomeRail>
            {discover.map((t) => (
              <TournamentCard
                key={t.id}
                tournament={t}
                matches={all}
                matchCount={all.filter((m) => m.tournamentId === t.id).length}
              />
            ))}
          </HomeRail>
        </HomeSection>
      )}

      {isLoading ? (
        <Loader />
      ) : (
        <>
          <TopPerformers rows={rows} />
          <PlayersToFollow
            players={players ?? []}
            rows={rows}
            myMatches={me?.matches ?? []}
            myId={myId}
            followedIds={followedPlayers}
          />
          <Records rows={rows} />
        </>
      )}
    </ListCard>
  );
}

// The top three of MVP, runs and wickets, each a small board; the full
// leaderboard is a tap away.
function TopPerformers({ rows }: { rows: PlayerStats[] }) {
  const nameOf = usePlayerNames();
  const photoOf = usePlayerPhotos();
  const boards = TOP_BOARDS.flatMap((title) => {
    const board = BOARDS.find((b) => b.title === title);
    const top = board ? board.rank(rows).slice(0, 3) : [];
    return board && top.length ? [{ board, top }] : [];
  });
  if (boards.length === 0) return null;
  return (
    <HomeSection title="Top performers" icon="fa-solid fa-ranking-star" tone="next" link={{ to: "/leaderboard", label: "Leaderboard" }}>
      <div className="cv-explore-boards">
        {boards.map(({ board, top }) => (
          <section key={board.title} className="cv-explore-board">
            <h3>
              <i className={`fa-solid ${board.icon}`} aria-hidden="true"></i> {board.title}
            </h3>
            <ol>
              {top.map((row, i) => (
                <li key={row.playerId}>
                  <Link to={`/players/${row.playerId}`} className="cv-explore-board-row">
                    <span className={`cv-explore-rank is-${i + 1}`}>{i + 1}</span>
                    <PlayerAvatar name={nameOf(row.playerId)} photoUrl={photoOf(row.playerId)} className="cv-sheet-badge" viewable={false} />
                    <span className="cv-sheet-row-text">
                      <strong>{nameOf(row.playerId)}</strong>
                      <small>{board.detail(row)}</small>
                    </span>
                    <b>{board.value(row)}</b>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </HomeSection>
  );
}

// Players they don't follow yet: the ones they've played with or against
// most, then the top MVPs, each with a Follow button.
function PlayersToFollow({
  players,
  rows,
  myMatches,
  myId,
  followedIds,
}: {
  players: CricketPlayer[];
  rows: PlayerStats[];
  myMatches: CricketMatch[];
  myId: number | null;
  followedIds: Set<number>;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const skip = (id: number) => id === myId || followedIds.has(id) || !byId.has(id);
  const met = new Map<number, number>();
  for (const match of myMatches) {
    if (myId === null || !match.teams.some((team) => onSide(team, myId))) continue;
    for (const team of match.teams) {
      for (const id of team.playerIds) if (!skip(id)) met.set(id, (met.get(id) ?? 0) + 1);
    }
  }
  const picks: { player: CricketPlayer; why: string }[] = [...met.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SUGGESTIONS)
    .map(([id, count]) => ({ player: byId.get(id)!, why: `${count} ${count === 1 ? "match" : "matches"} with you` }));
  const mvp = BOARDS.find((b) => b.title === "MVP");
  for (const row of mvp ? mvp.rank(rows) : []) {
    if (picks.length >= MAX_SUGGESTIONS) break;
    if (skip(row.playerId) || picks.some((p) => p.player.id === row.playerId)) continue;
    picks.push({ player: byId.get(row.playerId)!, why: `In form · ${mvp!.value(row)} MVP points` });
  }
  if (picks.length === 0) return null;
  return (
    <HomeSection title="Players to follow" icon="fa-solid fa-user-plus" tone="following">
      <ListCard>
        <ul className="cv-sheet-list">
          {picks.map(({ player, why }) => (
            <li key={player.id} className="cv-explore-person">
              <Link to={`/players/${player.id}`} className="cv-sheet-row">
                <PlayerAvatar name={player.name} photoUrl={player.photoUrl} className="cv-sheet-badge" viewable={false} />
                <span className="cv-sheet-row-text">
                  <strong>{player.name}</strong>
                  <small>
                    {roleOf(player.role)?.label ?? "Player"} · {why}
                  </small>
                </span>
              </Link>
              <FollowButton target={{ kind: "player", targetId: player.id, teamIndex: null }} />
            </li>
          ))}
        </ul>
      </ListCard>
    </HomeSection>
  );
}

// The all-time bests, as award cards (like a tournament's Heroes).
function Records({ rows }: { rows: PlayerStats[] }) {
  const nameOf = usePlayerNames();
  const photoOf = usePlayerPhotos();
  const records = RECORDS.flatMap((record) => {
    const board = BOARDS.find((b) => b.title === record.board);
    const top = board?.rank(rows)[0];
    return board && top ? [{ ...record, board, top }] : [];
  });
  if (records.length === 0) return null;
  return (
    <HomeSection title="Records" icon="fa-solid fa-award" tone="badges">
      <div className="cricket-award-grid cricket-heroes-grid">
        {records.map((r) => (
          <AwardCard
            key={r.title}
            title={r.title}
            icon={r.board.icon}
            playerId={r.top.playerId}
            name={nameOf(r.top.playerId)}
            photoUrl={photoOf(r.top.playerId)}
            line={r.board.detail(r.top)}
            pointsLabel={r.label}
            points={r.board.value(r.top)}
            compact
          />
        ))}
      </div>
    </HomeSection>
  );
}
