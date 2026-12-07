import { useState } from "react";
import type { CricketMatch } from "../../../api/types";
import type { NameOf } from "../stats";
import { Commentary } from "./Commentary";
import { EmptyState } from "../../components/EmptyState";

// The "Commentary" tab: every ball of the match, newest first, or only the
// innings one side batted in, picked from a row of chips (the same as the
// matches list's status filter).
export function MatchCommentary({ match, nameOf }: { match: CricketMatch; nameOf: NameOf }) {
  const [team, setTeam] = useState<number | null>(null);
  const hasBalls = match.innings.some((innings) => (team === null || innings.battingTeam === team) && innings.balls.length > 0);
  const chips: { side: number | null; label: string }[] = [
    { side: null, label: "Full" },
    ...[0, 1].map((side) => ({ side, label: match.teams[side].name })),
  ];

  return (
    <div className="cricket-match-commentary">
      <div className="cricket-status-chips" role="tablist" aria-label="Commentary">
        {chips.map(({ side, label }) => (
          <button
            key={label + side}
            type="button"
            role="tab"
            aria-selected={team === side}
            className={`cricket-status-chip is-team-${side ?? "all"}${team === side ? " active" : ""}`}
            onClick={() => setTeam(side)}
          >
            {side !== null && <span className="cricket-status-chip-dot" aria-hidden="true" />}
            {label}
          </button>
        ))}
      </div>
      {hasBalls ? (
        <Commentary match={match} nameOf={nameOf} legalBalls={Infinity} battingTeam={team} />
      ) : (
        <EmptyState
          icon="fa-microphone"
          tone="info"
          title={team === null ? "No commentary yet" : `${match.teams[team].name} haven't batted yet`}
        >
          {team === null
            ? "Commentary appears once the first ball is bowled."
            : "Their ball-by-ball commentary shows here once they bat."}
        </EmptyState>
      )}
    </div>
  );
}
