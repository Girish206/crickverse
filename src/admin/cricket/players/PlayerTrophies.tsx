import { Link } from "react-router-dom";
import { useTournamentsMatches } from "../../../api/hooks/cricket/useCricketMatches";
import type { CricketMatch, CricketPlayer, CricketTournament } from "../../../api/types";
import { EmptyState } from "../../components/EmptyState";
import { ListCard } from "../../components/ListCard";
import { Loader } from "../../components/Loader";
import { BOARDS, TOURNAMENT_HEROES } from "../leaderboard/CricketLeaderboard";
import { BannerCount, SummaryBanner } from "../me/SummaryBanner";
import { matchHeroes, playerStats, type ImpactRow } from "../stats";
import { finalistsOf } from "../tournaments/AwardBannersSheet";
import { tournamentTitle } from "../tournaments/TournamentCard";
import { TournamentLogo } from "../tournaments/TournamentLogo";
import "../me/me.css";

type Heroes = ReturnType<typeof matchHeroes>;

// The match Heroes awards, as on a match's Heroes tab.
const MATCH_HEROES: { key: keyof Heroes; title: string; icon: string }[] = [
  { key: "playerOfMatch", title: "Player of the match", icon: "fa-medal" },
  { key: "mvp", title: "MVP", icon: "fa-star" },
  { key: "bestBatter", title: "Best batter", icon: "fa-baseball-bat-ball" },
  { key: "bestBowler", title: "Best bowler", icon: "fa-baseball" },
  { key: "bestFielder", title: "Best fielder", icon: "fa-hands" },
  { key: "fighterOfMatch", title: "Fighter of the match", icon: "fa-shield-halved" },
  { key: "mostRuns", title: "Most runs", icon: "fa-arrow-trend-up" },
  { key: "bestFigures", title: "Best bowling", icon: "fa-bullseye" },
  { key: "mostCatches", title: "Most catches", icon: "fa-hand" },
  { key: "mostSixes", title: "Most sixes", icon: "fa-6" },
  { key: "mostFours", title: "Most fours", icon: "fa-4" },
  { key: "bestStrikeRate", title: "Best strike rate", icon: "fa-bolt" },
  { key: "bestEconomy", title: "Best economy", icon: "fa-gauge-high" },
];

interface TournamentAward {
  key: string;
  title: string;
  icon: string;
  figure: string;
  tournament: CricketTournament;
}

const when = (t: CricketTournament) => t.endDate ?? t.startDate ?? t.createdAt;

// The tournament Heroes the player topped, once the tournament is over
// (decided, or marked finished), as on its Heroes tab.
function tournamentAwards(t: CricketTournament, matches: CricketMatch[], playerId: number): TournamentAward[] {
  const own = matches.filter((m) => m.tournamentId === t.id);
  if (!t.finishedAt && !finalistsOf(t, own)) return [];
  const rows = [...playerStats(own).values()];
  return TOURNAMENT_HEROES.flatMap((hero) => {
    const board = BOARDS.find((b) => b.title === hero.board);
    const top = board?.rank(rows)[0];
    if (!board || top?.playerId !== playerId) return [];
    return [{ key: `${t.id}-${hero.board}`, title: hero.title, icon: board.icon, figure: board.detail(top), tournament: t }];
  });
}

// How many times the player won each match Heroes award, most first.
function matchAwardCounts(matches: CricketMatch[], playerId: number) {
  const counts = new Map<string, number>();
  for (const match of matches) {
    if (match.status !== "completed") continue;
    const heroes = matchHeroes(match);
    for (const hero of MATCH_HEROES) {
      const row = heroes[hero.key] as ImpactRow | null;
      if (row?.playerId === playerId) counts.set(hero.key, (counts.get(hero.key) ?? 0) + 1);
    }
  }
  return MATCH_HEROES.flatMap((hero) => {
    const count = counts.get(hero.key);
    return count ? [{ ...hero, count }] : [];
  }).sort((a, b) => b.count - a.count);
}

// The profile's Trophies tab: only the Heroes awards the player won — the
// tournament ones, newest first, then the match ones with how many times.
export function PlayerTrophies({
  player,
  tournaments,
  matches,
}: {
  player: CricketPlayer;
  tournaments: CricketTournament[];
  matches: CricketMatch[];
}) {
  const results = useTournamentsMatches(tournaments.map((t) => t.id));
  if (results.some((r) => r.isLoading)) return <Loader />;
  const all = results.flatMap((r) => r.data ?? []);
  const fromTournaments = [...tournaments]
    .sort((a, b) => when(b).localeCompare(when(a)))
    .flatMap((t) => tournamentAwards(t, all, player.id));
  const fromMatches = matchAwardCounts(matches, player.id);
  const matchTotal = fromMatches.reduce((n, hero) => n + hero.count, 0);

  if (fromTournaments.length === 0 && matchTotal === 0) {
    return (
      <EmptyState icon="fa-trophy" tone="info" title="No trophies yet">
        Heroes awards {player.name.split(" ")[0]} wins in matches and tournaments show up here.
      </EmptyState>
    );
  }

  return (
    <>
      <SummaryBanner
        art="my-tournaments"
        lead={<BannerCount value={fromTournaments.length + matchTotal} label="Awards" />}
        stats={[
          { label: "Tournament", value: fromTournaments.length },
          { label: "Match", value: matchTotal },
          { label: "POTM", value: fromMatches.find((h) => h.key === "playerOfMatch")?.count ?? 0, title: "Player of the match" },
        ]}
      />
      {fromTournaments.length > 0 && (
        <ListCard title="Tournament heroes">
          <ul className="cv-sheet-list">
            {fromTournaments.map((award) => {
              const { name, season } = tournamentTitle(award.tournament);
              return (
                <li key={award.key}>
                  <Link to={`/tournaments/${award.tournament.id}?tab=heroes`} className="cv-sheet-row">
                    <span className="cv-sheet-badge cv-trophy-medal is-gold" aria-hidden="true">
                      <i className={`fa-solid ${award.icon}`}></i>
                    </span>
                    <span className="cv-sheet-row-text">
                      <strong>{award.title}</strong>
                      <small>{[award.figure, season ? `${name} · ${season}` : name].filter(Boolean).join(" · ")}</small>
                    </span>
                    <TournamentLogo tournament={award.tournament} className="cv-trophy-logo" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </ListCard>
      )}
      {fromMatches.length > 0 && (
        <ListCard title="Match heroes">
          <ul className="cv-sheet-list">
            {fromMatches.map((hero) => (
              <li key={hero.key} className="cv-sheet-row">
                <span className="cv-sheet-badge cv-trophy-medal is-gold" aria-hidden="true">
                  <i className={`fa-solid ${hero.icon}`}></i>
                </span>
                <span className="cv-sheet-row-text">
                  <strong>{hero.title}</strong>
                </span>
                <span className="cv-trophy-count">×{hero.count}</span>
              </li>
            ))}
          </ul>
        </ListCard>
      )}
    </>
  );
}
