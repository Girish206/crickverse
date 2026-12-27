import type { ReactNode } from "react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { useCricketMe, useCricketPlayerCareer, useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { ListCard } from "../../components/ListCard";
import { Loader } from "../../components/Loader";
import { PageHeader } from "../../components/PageHeader";
import { SwipePanels } from "../../SwipePanels";
import { useSwipeTabs } from "../../useSwipeTabs";
import { MatchesBoard } from "../matches/CricketMatchesList";
import { playsInTournament, type CricketMatch, type CricketPlayer, type CricketTournament } from "../../../api/types";
import { playerLineParts } from "../stats";
import { TeamFootnote, TournamentCard, TournamentsBoard } from "../tournaments/TournamentCard";
import { BadgeShelf } from "./BadgeShelf";
import { CricketPlayerProfile, PlayerHero } from "./CricketPlayerProfile";
import { PlayerInsights } from "./PlayerInsights";
import { PlayerConnections } from "./PlayerConnections";
import { PlayerDetails } from "./PlayerDetails";
import { PlayerTeams } from "./PlayerTeams";
import { PlayerTrophies } from "./PlayerTrophies";
import "../cricket.css";
import { EmptyState } from "../../components/EmptyState";

type Tab =
  | "matches"
  | "stats"
  | "trophies"
  | "badges"
  | "teams"
  | "connections"
  | "tournaments"
  | "insights"
  | "profile";

const TABS: { value: Tab; label: string }[] = [
  { value: "matches", label: "Matches" },
  { value: "stats", label: "Stats" },
  { value: "trophies", label: "Trophies" },
  { value: "badges", label: "Badges" },
  { value: "teams", label: "Teams" },
  { value: "connections", label: "Connections" },
  { value: "tournaments", label: "Tournaments" },
  { value: "insights", label: "Insights" },
  { value: "profile", label: "Profile" },
];

// /players/:id — a player's whole profile on its own page: who they are on
// top, then a tab each for their matches, stats, trophies, badges, teams,
// connections, tournaments, insights and profile details (the tab is in
// the link, ?tab=insights, so it can be shared).
export function PlayerProfilePage() {
  const id = Number(useParams().id);
  const { data: players, isLoading: loadingPlayers } = useCricketPlayers();
  const { data: career, isLoading: loadingCareer } = useCricketPlayerCareer(id);
  const player = players?.find((p) => p.id === id);

  if (loadingPlayers || (player && loadingCareer)) {
    return (
      <>
        <PageHeader title="Player" />
        <Loader page />
      </>
    );
  }
  if (!player) {
    return (
      <>
        <PageHeader title="Player" />
        <ListCard title="">
          <EmptyState icon="fa-user-slash" tone="neutral" title="Player not found">
            They may have been removed, or the link is wrong.
          </EmptyState>
        </ListCard>
      </>
    );
  }

  return (
    <PlayerProfileView
      player={player}
      matches={career?.matches ?? []}
      tournaments={career?.tournaments ?? []}
      header={<PageHeader title={player.name} subtitle="Player profile" />}
    />
  );
}

// The profile itself, under the given page header: who they are, then a tab
// each (also My Profile, for the signed-in player's own).
export function PlayerProfileView({
  player,
  matches,
  tournaments: allTournaments,
  header,
}: {
  player: CricketPlayer;
  matches: CricketMatch[];
  tournaments: CricketTournament[];
  header: ReactNode;
}) {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab") as Tab | null;
  const tab: Tab = requested && TABS.some((t) => t.value === requested) ? requested : "matches";
  const setTab = (value: Tab) => setParams({ tab: value }, { replace: true, state: location.state });
  const swipeRef = useSwipeTabs(TABS.map((t) => t.value), tab, setTab);
  // Match cards carry only the viewer's own figures: on my own profile.
  const { data: me } = useCricketMe();
  const isMe = me?.player?.id === player.id;
  const tournaments = allTournaments.filter((t) => playsInTournament(t, player.id));
  const tournamentNames = new Map(tournaments.map((t) => [t.id, t.name]));

  return (
    <div className="cricket-page cv-me">
      {header}
      <PlayerHero player={player} matches={matches} tournaments={allTournaments} />

      <div className="cricket-th-sticky">
        <div ref={swipeRef} className="cricket-match-tabs" role="tablist" aria-label="Profile sections">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              className={tab === t.value ? "active" : ""}
              onClick={() => setTab(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <SwipePanels swipe={swipeRef} values={TABS.map((t) => t.value)} current={tab}>
        {(tab) => (
          <div className="cv-profile-panel">
            {tab === "stats" && (
              <CricketPlayerProfile
                player={player}
                matches={matches}
                tournaments={allTournaments}
                cards
                hero={false}
                badges={false}
              />
            )}
            {tab === "matches" &&
              (matches.length === 0 ? (
                <EmptyState icon="fa-baseball-bat-ball" title="No matches yet">
                  Matches this player plays in show up here.
                </EmptyState>
              ) : (
                <MatchesBoard
                  matches={matches}
                  tournamentNames={tournamentNames}
                  footnote={(match) => {
                    const stats = isMe ? playerLineParts(match, player.id) : [];
                    return stats.length ? { stats } : null;
                  }}
                />
              ))}
            {tab === "tournaments" && (
              <TournamentsBoard
                matches={matches}
                tournaments={tournaments}
                empty="Not in a tournament yet."
                renderCard={(tournament) => (
                  <TournamentCard
                    key={tournament.id}
                    tournament={tournament}
                    matchCount={matches.filter((m) => m.tournamentId === tournament.id).length}
                    matches={matches}
                    footnote={<TeamFootnote team={tournament.teams.find((team) => team.playerIds.includes(player.id)) ?? null} />}
                  />
                )}
              />
            )}
            {tab === "insights" && <PlayerInsights player={player} matches={matches} />}
            {tab === "badges" && <BadgeShelf playerId={player.id} />}
            {tab === "trophies" && <PlayerTrophies player={player} tournaments={tournaments} matches={matches} />}
            {tab === "teams" && <PlayerTeams player={player} tournaments={allTournaments} matches={matches} />}
            {tab === "connections" && <PlayerConnections player={player} />}
            {tab === "profile" && <PlayerDetails player={player} matches={matches} />}
          </div>
        )}
      </SwipePanels>
    </div>
  );
}
