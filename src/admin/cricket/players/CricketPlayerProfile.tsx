import { useCricketPlayerCareer } from "../../../api/hooks/cricket/useCricketPlayers";
import { BadgeSummary } from "./BadgeShelf";
import { playsInTournament, type CricketMatch, type CricketPlayer, type CricketTournament } from "../../../api/types";
import { roleOf } from "../playerRoles";
import { PlayerAvatar } from "./PlayerAvatar";
import { FollowButton } from "../follow/FollowButton";
import { battingAverage, bestBowling, impactPerMatch, playerStats, points, rate, strikeRate } from "../stats";
import { Loader } from "../../components/Loader";
import { Scoreline } from "../me/SummaryBanner";
import { StatSectionCard, type StatSection } from "../me/StatSectionCard";
import { ProfileCounts } from "./ProfileCounts";
import { EmptyState } from "../../components/EmptyState";

// Anyone viewing a player's profile (loads that player's matches).
export function CricketPlayerProfileLoader({ player }: { player: CricketPlayer }) {
  const { data, isLoading } = useCricketPlayerCareer(player.id);
  if (isLoading) return <Loader />;
  return <CricketPlayerProfile player={player} matches={data?.matches ?? []} tournaments={data?.tournaments ?? []} />;
}

// Career stats over the given matches (all of the player's). `cards` lays
// it out straight on the page (My Profile) — the header and each section as
// its own card, like the match lists — rather than inside a sheet or card.
// `hero` and `badges` off: the full profile page shows those itself.
export function CricketPlayerProfile({
  player,
  matches,
  tournaments,
  cards,
  hero = true,
  badges = true,
}: {
  player: CricketPlayer;
  matches: CricketMatch[];
  tournaments: CricketTournament[];
  cards?: boolean;
  hero?: boolean;
  badges?: boolean;
}) {
  const s = playerStats(matches).get(player.id);

  const rows = (items: [string, string | number][]) => (
    <dl className="cricket-profile-stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );

  // On My Profile each section is a card led by its main figures (see
  // StatSectionCard); in a sheet, a plain heading over every figure.
  const section = (part: StatSection, index: number) =>
    cards ? (
      <StatSectionCard key={part.title} section={part} index={index} />
    ) : (
      <div key={part.title}>
        <h4 className="cricket-section-title">{part.title}</h4>
        {rows(part.items)}
      </div>
    );

  return (
    <div className={`cricket-profile ${cards ? "is-cards" : ""}`.trim()}>
      {hero && <PlayerHero player={player} matches={matches} tournaments={tournaments} />}
      {/* Their badges in short; all of them on the full profile. */}
      {badges && <BadgeSummary playerId={player.id} />}

      {!s || s.matches === 0 ? (
        <EmptyState icon="fa-chart-line" tone="info" title="No matches played yet">
          Batting, bowling and fielding stats appear after the first match.
        </EmptyState>
      ) : (
        <>
          <div className={cards ? "cv-stat-cards" : undefined}>
            {section({
              title: "Batting",
              icon: "fa-baseball-bat-ball",
              sub: (
                <>
                  <strong>{s.runs}</strong> runs in {s.innings} innings
                </>
              ),
              ring: s.runs ? { share: (s.fours * 4 + s.sixes * 6) / s.runs, label: "in 4s & 6s" } : undefined,
              lead: ["Runs", "Average", "Strike rate"],
              items: [
                ["Innings", s.innings],
                ["Runs", s.runs],
                ["Highest", `${s.highest}${s.highestNotOut ? "*" : ""}`],
                ["Average", battingAverage(s)],
                ["Strike rate", strikeRate(s.runs, s.ballsFaced)],
                ["Balls faced", s.ballsFaced],
                ["Not outs", s.notOuts],
                ["50s / 100s", `${s.fifties} / ${s.hundreds}`],
                ["4s / 6s", `${s.fours} / ${s.sixes}`],
                ["Ducks", s.ducks],
              ],
              share: {
                title: "Runs in boundaries",
                summary: s.runs ? `${Math.round(((s.fours * 4 + s.sixes * 6) / s.runs) * 100)}%` : "–",
                parts: [
                  { label: "Fours", value: s.fours * 4, color: "var(--primary-fill)" },
                  { label: "Sixes", value: s.sixes * 6, color: "rgb(var(--brand-amber-rgb))" },
                  { label: "Running", value: s.runs - s.fours * 4 - s.sixes * 6, color: "var(--series-slate)" },
                ],
              },
            }, 0)}
            {section({
              title: "Bowling",
              icon: "fa-baseball",
              sub: (
                <>
                  <strong>{s.wickets}</strong> wickets in {s.bowlingInnings} innings
                </>
              ),
              lead: ["Wickets", "Economy", "Best"],
              items: [
                ["Innings", s.bowlingInnings],
                ["Overs", `${Math.floor(s.ballsBowled / 6)}.${s.ballsBowled % 6}`],
                ["Wickets", s.wickets],
                ["Best", bestBowling(s)],
                ["Economy", rate(s.runsConceded, s.ballsBowled)],
                ["Average", s.wickets ? (s.runsConceded / s.wickets).toFixed(2) : "–"],
                ["Maidens", s.maidens],
                ["3+ wicket hauls", s.threeWickets],
              ],
            }, 1)}
            {section({
              title: "Fielding",
              icon: "fa-hand",
              sub: (
                <>
                  <strong>{s.catches + s.stumpings + s.runOuts}</strong> dismissals in the field
                </>
              ),
              lead: ["Catches", "Stumpings", "Run-outs"],
              items: [
                ["Catches", s.catches],
                ["Stumpings", s.stumpings],
                ["Run-outs", s.runOuts],
              ],
            }, 2)}
            {section({
              title: "MVP points",
              icon: "fa-bolt",
              sub: (
                <>
                  <strong>{points(s.impact)}</strong> points over {s.matches} matches
                </>
              ),
              lead: ["Total (MVP)", "Per match"],
              items: [
                ["Total (MVP)", points(s.impact)],
                ["Per match", impactPerMatch(s)],
                ["Batting", points(s.battingImpact)],
                ["Bowling", points(s.bowlingImpact)],
                ["Fielding", points(s.fieldingImpact)],
              ],
              share: {
                title: "Where the points come from",
                summary: `${points(s.impact)} pts`,
                parts: [
                  { label: "Batting", value: s.battingImpact, color: "var(--primary-fill)", shown: points(s.battingImpact) },
                  { label: "Bowling", value: s.bowlingImpact, color: "rgb(var(--brand-amber-rgb))", shown: points(s.bowlingImpact) },
                  { label: "Fielding", value: s.fieldingImpact, color: "var(--series-slate)", shown: points(s.fieldingImpact) },
                ],
              },
            }, 3)}
          </div>
        </>
      )}
    </div>
  );
}

// The compact hero: who they are, their career in four numbers, and their
// tournaments, friendlies and follows as the last line.
export function PlayerHero({
  player,
  matches,
  tournaments,
}: {
  player: CricketPlayer;
  matches: CricketMatch[];
  tournaments: CricketTournament[];
}) {
  const s = playerStats(matches).get(player.id);
  const role = roleOf(player.role);
  const inTournaments = tournaments.filter((t) => playsInTournament(t, player.id));
  // The whole career: every tournament and friendly match, not one of them.
  const friendlies = matches.filter((m) => m.tournamentId === null);
  return (
    <section className="cricket-home-hero hero-art-career cricket-profile-hero cv-hero-compact">
      <div className="cricket-home-hero-top">
        <PlayerAvatar
          name={player.name}
          photoUrl={player.photoUrl}
          className="cricket-player-avatar cricket-home-hero-avatar"
        />
        <div className="cricket-home-hero-name">
          <small>{role ? role.label : "Role not set"}</small>
          <h2>{player.name}</h2>
        </div>
        <FollowButton target={{ kind: "player", targetId: player.id, teamIndex: null }} />
      </div>
      <Scoreline
        stats={[
          { label: "Matches", value: s?.matches ?? 0 },
          { label: "Runs", value: s?.runs ?? 0 },
          { label: "Wickets", value: s?.wickets ?? 0 },
          { label: "POTM", value: s?.playerOfMatch ?? 0, title: "Player of the Match" },
        ]}
      />
      <ProfileCounts player={player} tournaments={inTournaments} friendlies={friendlies} />
    </section>
  );
}
