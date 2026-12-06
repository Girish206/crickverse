import { useState } from "react";
import type { CricketMatch } from "../../../api/types";
import { useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { PlayerAvatar } from "../players/PlayerAvatar";
import { PlayerLink } from "../players/PlayerProfileSheet";
import { impactLine, matchAwards, points, type NameOf } from "../stats";
import { PillSelect } from "../PillSelect";
import { MvpBreakdownSheet } from "./MvpBreakdown";
import { MvpPointsHelp } from "./MvpPointsGuide";
import { EmptyState } from "../../components/EmptyState";

// The "MVP" tab: everyone who took part, ranked by MVP points, with where
// their points came from.
export function MatchMvp({ match, nameOf }: { match: CricketMatch; nameOf: NameOf }) {
  const [team, setTeam] = useState<number | null>(null);
  // Whose points are being explained: tapping anywhere on a row opens them.
  const [explaining, setExplaining] = useState<number | null>(null);
  const { data: players } = useCricketPlayers();
  const photoOf = (playerId: number) => players?.find((player) => player.id === playerId)?.photoUrl;
  const awards = matchAwards(match);
  if (awards.rows.length === 0) {
    return (
      <EmptyState icon="fa-ranking-star" tone="warning" title="No MVP ranking yet">
        The MVP ranking appears once the first ball is bowled.
      </EmptyState>
    );
  }
  const rows = awards.rows.filter((row) => team === null || row.team === team);
  const potmId = awards.playerOfMatch?.playerId ?? null;
  const explained = awards.rows.find((row) => row.playerId === explaining);

  return (
    <div className="cricket-mvp">
      <div className="cricket-mvp-head">
        <PillSelect
          label="Team"
          value={team === null ? "both" : String(team)}
          options={[
            { value: "both", label: "Both teams" },
            ...[0, 1].map((slot) => ({ value: String(slot), label: match.teams[slot].name })),
          ]}
          onChange={(value) => setTeam(value === "both" ? null : Number(value))}
        />
        <MvpPointsHelp />
      </div>

      <ol className="cricket-mvp-list">
        {rows.map((row) => {
          const name = nameOf(row.playerId);
          const rank = awards.rows.indexOf(row) + 1;
          const parts = [
            row.batting ? `Bat ${points(row.batting)}` : null,
            row.bowling ? `Bowl ${points(row.bowling)}` : null,
            row.fielding ? `Field ${points(row.fielding)}` : null,
          ].filter(Boolean);
          return (
            <li
              key={row.playerId}
              className={`cricket-mvp-row ${rank === 1 ? "is-top" : ""}`}
              onClick={() => setExplaining(row.playerId)}
            >
              <span className="cricket-mvp-rank">{rank}</span>
              <PlayerAvatar name={name} photoUrl={photoOf(row.playerId)} className="cricket-mvp-avatar" />
              <span className="cricket-mvp-body">
                <strong>
                  <PlayerLink playerId={row.playerId}>{name}</PlayerLink>
                  {row.playerId === potmId && (
                    <i className="fa-solid fa-medal" title="Player of the match" aria-label="Player of the match"></i>
                  )}
                </strong>
                <small>
                  {match.teams[row.team].name} · {impactLine(row) || "Did not score"}
                </small>
                {parts.length > 0 && <small className="cricket-mvp-split">{parts.join(" · ")}</small>}
              </span>
              <button
                type="button"
                className="cricket-mvp-points-btn cricket-mvp-total"
                aria-label={`See where ${name}'s points came from`}
                title="See where these points came from"
              >
                {points(row.total)}
                <small>
                  pts <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                </small>
              </button>
            </li>
          );
        })}
      </ol>
      {explained && (
        <MvpBreakdownSheet row={explained} name={nameOf(explained.playerId)} onClose={() => setExplaining(null)} />
      )}
    </div>
  );
}
