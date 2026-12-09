import { useNavigate } from "react-router-dom";
import type { CricketMatch, CricketMatchStatus } from "../../../api/types";
import type { PlayerLinePart } from "../stats";
import { BALL_TYPES } from "../cricketOptions";
import { battingOrder, matchStageLabel, matchStateLine, stageTone, teamInitials, teamScore } from "./matchUtils";
import { TeamMark } from "../teams/TeamMark";
import { useAppText } from "../appText";

const STATUS_LABELS: Record<CricketMatchStatus, string> = {
  scheduled: "Upcoming",
  live: "Live",
  completed: "Completed",
  abandoned: "Abandoned",
};

export function MatchStatusBadge({ status }: { status: CricketMatchStatus }) {
  const tr = useAppText();
  return (
    <span className={`cricket-match-status is-${status}`}>
      {status === "live" && <span className="cricket-match-status-dot" aria-hidden="true"></span>}
      {tr(STATUS_LABELS[status])}
    </span>
  );
}

// Why a card is shown to this viewer (home page): a ribbon across the top,
// and "mine" cards are tinted so they stand out from followed ones.
export interface MatchTag {
  // "live": the ribbon MatchCard gives a live match shown for no other reason.
  tone: "mine" | "organising" | "following" | "live";
  icon: string;
  label: string;
  // Right end of the ribbon, e.g. when an upcoming match starts.
  aside?: string;
}

// The ticket's date stub down the card's left edge: the stage (Final,
// League…) on top, then weekday, day, month and the start time, or TBD when
// no date is set.
function MatchCardStub({ match }: { match: CricketMatch }) {
  const stage = <span className={`cricket-match-card-stage${stageTone(match)}`}>{matchStageLabel(match)}</span>;
  if (!match.scheduledAt) {
    return (
      <div className="cricket-match-card-stub" aria-label="Date not set">
        {stage}
        <strong className="cricket-match-card-stub-day is-tbd">TBD</strong>
        <small>No date</small>
      </div>
    );
  }
  const at = new Date(match.scheduledAt);
  return (
    <div className="cricket-match-card-stub">
      {stage}
      <small>{at.toLocaleDateString(undefined, { weekday: "short" })}</small>
      <strong className="cricket-match-card-stub-day">{at.getDate()}</strong>
      <small>{at.toLocaleDateString(undefined, { month: "short" })}</small>
      {at.getFullYear() !== new Date().getFullYear() && <small className="cricket-match-card-stub-year">{at.getFullYear()}</small>}
      <span className="cricket-match-card-stub-time">
        {at.toLocaleTimeString(undefined, { hour: "numeric", hour12: true, minute: "2-digit" })}
      </span>
    </div>
  );
}

// The viewer's own figures for the tear-off strip, each with its detail
// ("48*" · "(17)"). Only ever the signed-in player's, on a match they played.
export interface MatchNote {
  stats: PlayerLinePart[];
}

// The ticket's tear-off strip under the card: a dashed tear line with a
// notch at each end, then my figures.
function MatchCardTearOff({ note }: { note: MatchNote }) {
  return (
    <div className="cricket-match-card-tearoff">
      <span className="cricket-match-card-tearoff-line" aria-hidden="true"></span>
      <div className="cricket-match-card-tearoff-body">
        <span className="cricket-match-card-tearoff-mark" aria-hidden="true">
          YOU
        </span>
        <span className="cricket-match-card-tearoff-stats">
          {note.stats.map((part, i) => (
            <span key={i}>
              <i
                className={`fa-solid ${part.kind === "bat" ? "fa-baseball-bat-ball" : "fa-baseball"} cricket-match-card-tearoff-kind`}
                title={part.kind === "bat" ? "Batting" : "Bowling"}
                aria-label={part.kind === "bat" ? "Batting" : "Bowling"}
              ></i>
              <strong>{part.main}</strong> <small>{part.sub}</small>
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

// The one match card, for every status and on every match list (live,
// upcoming and completed share its look); opens the match centre. Laid out
// as a ticket: the date stub on the left, a dashed tear line, then the
// teams one per row; a player's figures tear off along the bottom.
export function MatchCard(props: {
  match: CricketMatch;
  tournamentName?: string;
  // The tear-off strip at the bottom, e.g. the viewer's own figures.
  footnote?: MatchNote | null;
  tag?: MatchTag;
}) {
  const navigate = useNavigate();
  const { match, tournamentName, footnote } = props;
  // A live card with no reason of its own (match lists) still gets a red
  // "Live now" ribbon, naming who's batting, so it stands out.
  const battingNow = match.teams[match.innings[match.innings.length - 1]?.battingTeam ?? -1];
  const tag: MatchTag | undefined =
    props.tag ??
    (match.status === "live"
      ? {
          tone: "live",
          icon: "fa-solid fa-tower-broadcast",
          label: "Live now",
          aside: battingNow ? `${battingNow.name} batting` : "Yet to start",
        }
      : undefined);
  const open = () => {
    try {
      sessionStorage.removeItem(`view_match_${match.id}`);
    } catch {
      // ignore
    }
    navigate(`/matches/${match.id}`);
  };
  const decided = match.status === "completed" && match.winner !== null;
  // Where a live game stands: the chase, the break, or the run rate.
  const liveLine = matchStateLine(match);
  const ballType = BALL_TYPES.find((type) => type.value === match.ballType);
  const ballColor = ballType?.color;
  const ballLabel = ballType?.label;
  return (
    <div
      className={`cricket-match-card is-${match.status}${tag ? ` has-tag is-${tag.tone}` : ""}`}
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => e.key === "Enter" && open()}
    >
      {tag && (
        <div className="cricket-match-card-tag">
          <i className={tag.icon} aria-hidden="true"></i>
          <span>{tag.label}</span>
          {tag.aside && <span className="cricket-match-card-tag-aside">{tag.aside}</span>}
        </div>
      )}
      <div className="cricket-match-card-ticket">
        <MatchCardStub match={match} />
        <div className="cricket-match-card-body">
          <div className="cricket-match-card-top">
            <span className="cricket-match-card-meta">
              {tournamentName && (
                <span className="cricket-match-card-context" title={tournamentName}>
                  {tournamentName}
                </span>
              )}
            </span>
            <MatchStatusBadge status={match.status} />
          </div>

          {/* One row per team, in batting order: badge, name, score on the right. */}
          <div className="cricket-match-card-teams">
            {battingOrder(match).map((slot) => {
              const team = match.teams[slot];
              const score = teamScore(match, slot);
              const state = decided ? (match.winner === slot ? "is-winner" : "is-loser") : "";
              const isBattingNow = match.status === "live" && match.innings[match.innings.length - 1]?.battingTeam === slot;
              return (
                <div key={slot} className={`cricket-match-card-team ${state} ${isBattingNow ? "is-batting-now" : ""}`.trim()}>
                  <TeamMark className="cricket-match-card-badge" name={team.name} logoUrl={team.logoUrl} text={teamInitials(team.name)} />
                  <span className="cricket-match-card-name" title={team.name}>
                    <span className="cricket-match-card-name-text">{team.name}</span>
                    {match.winner === slot && decided && (
                      <i className="fa-solid fa-trophy cricket-match-card-trophy" aria-label="Winner"></i>
                    )}
                    {isBattingNow && (
                      <i className="fa-solid fa-baseball-bat-ball cricket-match-card-batting-icon" title="Batting now" aria-label="Batting now"></i>
                    )}
                  </span>
                  {score ? (
                    <span className={`cricket-match-card-score ${isBattingNow ? "is-current-score" : ""}`.trim()}>
                      {score.runs} <small>({score.overs})</small>
                    </span>
                  ) : (
                    match.status === "live" && <span className="cricket-match-card-yet">Yet to bat</span>
                  )}
                </div>
              );
            })}
          </div>

          {match.resultText ? (
            <div className="cricket-match-card-result">{match.resultText}</div>
          ) : (
            liveLine && <div className="cricket-match-card-live-line">{liveLine}</div>
          )}
          <div className="cricket-match-card-when">
            {(match.venue || match.city) && (
              <span className="cricket-match-card-place" title={[match.venue, match.city].filter(Boolean).join(", ")}>
                <i className="fa-solid fa-location-dot" aria-hidden="true"></i>
                {[match.venue, match.city].filter(Boolean).join(", ")}
              </span>
            )}
            <span className="cricket-match-card-overs">
              {/* The ball in its type's colour (tennis green, leather red…). */}
              <i
                className="fa-solid fa-baseball"
                style={ballColor ? { color: ballColor } : undefined}
                title={ballLabel ? `${ballLabel} ball` : undefined}
                aria-hidden="true"
              ></i>
              {match.overs} {match.overs === 1 ? "over" : "overs"}
            </span>
          </div>
        </div>
      </div>
      {footnote && <MatchCardTearOff note={footnote} />}
    </div>
  );
}
