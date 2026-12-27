import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useCricketTournaments } from "../../../api/hooks/cricket/useCricketTournaments";
import { tournamentPlayerIds, type CricketMatch, type CricketTournament } from "../../../api/types";
import { BallTypeBadge } from "../CricketChoices";
import { CATEGORIES, labelOf, MATCH_TYPES, PITCH_TYPES } from "../cricketOptions";
import { OrganiserCard } from "../OrganiserCard";
import { usePlayerNames, usePlayerPhotos } from "../matches/matchUtils";
import { PlayerAvatar } from "../players/PlayerAvatar";
import { PlayerLink } from "../players/PlayerProfileSheet";
import { seasonOf, seriesPath } from "./TournamentCard";

export const dateText = (value: string) =>
  new Date(value)
    .toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
    .replace(/ /g, "-");

// Who scores (or co-organises) the tournament, each a link to their
// profile, where the creator can send one not on RunMitra an invite code.
function ScorerChips({ playerIds, none = "Match captains" }: { playerIds: number[]; none?: string }) {
  const nameOf = usePlayerNames();
  const photoOf = usePlayerPhotos();
  if (playerIds.length === 0) return <>{none}</>;
  return (
    <span className="cricket-scorer-chips">
      {playerIds.map((playerId) => (
        <span key={playerId} className="cricket-scorer-chip">
          <PlayerAvatar name={nameOf(playerId)} photoUrl={photoOf(playerId)} className="cricket-scorer-chip-avatar" />
          <PlayerLink playerId={playerId}>{nameOf(playerId)}</PlayerLink>
        </span>
      ))}
    </span>
  );
}

// The Profile tab of a tournament, under its banner (TournamentBanner): the
// details card, then who organised it. The banner and the PageHeader already
// show its name, season, status, dates, overs and venue, so those aren't
// repeated.
export function TournamentInfo({ tournament: t, matches }: { tournament: CricketTournament; matches: CricketMatch[] }) {
  const completed = matches.filter((m) => m.status === "completed").length;
  const players = tournamentPlayerIds(t).length;
  // A season of a tournament (APL): which one, with a link to all of them.
  const { data: tournaments } = useCricketTournaments();
  const asSeason = seasonOf(t, tournaments ?? []);
  const rows: [string, ReactNode][] = [
    ...(asSeason
      ? ([
          [
            "Seasons",
            <Link key="series" to={seriesPath(asSeason.tournament)} className="cricket-info-link">
              See every season
            </Link>,
          ],
        ] as [string, ReactNode][])
      : []),
    ["Category", labelOf(CATEGORIES, t.category) ?? "Not set"],
    ["Match type", labelOf(MATCH_TYPES, t.matchType) ?? "Not set"],
    ["Ball type", t.ballType ? <BallTypeBadge key="ball" value={t.ballType} /> : "Not set"],
    ["Pitch type", labelOf(PITCH_TYPES, t.pitchType) ?? "Not set"],
    // A count: the Teams tab lists them.
    ["Teams", t.teams.length ? `${t.teams.length} team${t.teams.length === 1 ? "" : "s"}` : "Not picked yet"],
    ["Scorers", <ScorerChips key="scorers" playerIds={t.scorerIds} />],
    ...((t.organiserIds ?? []).length
      ? ([["Co-organisers", <ScorerChips key="organisers" playerIds={t.organiserIds ?? []} none="None" />]] as [string, ReactNode][])
      : []),
    // On its teams: anyone only in the squad isn't in it yet.
    ["Players", `${players} player${players === 1 ? "" : "s"}`],
    ["Matches", matches.length ? `${matches.length} (${completed} completed)` : "None yet"],
    ["Tournament ID", t.id],
  ];
  return (
    <div className="cricket-info">
      <dl className="cricket-info-card">
        {rows.map(([label, value]) => (
          <div key={label} className="cricket-info-row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {(t.organiserName || t.organiserMobile || t.organiserEmail) && (
        <OrganiserCard name={t.organiserName} mobile={t.organiserMobile} email={t.organiserEmail} />
      )}
    </div>
  );
}
