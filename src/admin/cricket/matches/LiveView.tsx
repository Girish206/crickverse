import { ballsPerOverOf, type CricketMatch } from "../../../api/types";
import { LiveBadgeWatch } from "../players/BadgeNews";
import { PlayerLink } from "../players/PlayerProfileSheet";
import {
  battingCard,
  bowlingCard,
  chaseInfo,
  inningsSummary,
  isFreeHitNext,
  oversText,
  projectedScore,
  rate,
  strikeRate,
  type NameOf,
} from "../stats";
import { Commentary } from "./Commentary";
import { MatchAwards } from "./MatchAwards";
import { OversHistory } from "./OversHistory";
import { BowlingNow } from "./BowlingNow";
import { ResultBanner } from "./result/ResultNote";
import { ScoreHead } from "./ScoreHead";
import { extrasDetail } from "./matchUtils";
import { minutesIn } from "./matchTiming";
import { WinProbability } from "./WinProbability";
import { FanFeed } from "./FanZone";
import { EmptyState } from "../../components/EmptyState";

// The read-only "Live" tab for players: the score, the ball history, who's in, then
// commentary on the last two overs (the Overs tab has them all). The awards (top performers) wait
// until it's over, with the result.
// `watching`: how many have the match open now, for the score card.
export function LiveView({
  match,
  nameOf,
  isPublic = false,
  watching,
}: {
  match: CricketMatch;
  nameOf: NameOf;
  isPublic?: boolean;
  watching?: number;
}) {
  const innings = match.innings[match.innings.length - 1];
  if (match.status === "scheduled" || !innings) {
    return (
      <EmptyState icon="fa-hourglass-half" tone="info" title="The match hasn't started yet">
        Live scoring shows here once the first ball is bowled.
      </EmptyState>
    );
  }
  if (match.status !== "live") {
    return (
      <>
        <ResultBanner match={match} />
        <MatchAwards match={match} nameOf={nameOf} />
      </>
    );
  }

  const perOver = ballsPerOverOf(match);
  const summary = inningsSummary(innings, perOver);
  const chase = innings === match.innings[1] ? chaseInfo(match) : null;
  const batting = battingCard(innings);
  const freeHit = isFreeHitNext(match, innings);
  const bowlerRow = bowlingCard(innings, perOver).find((row) => row.playerId === innings.bowlerId);

  return (
    <div className="cricket-scorer">
      <ScoreHead
        data={{
          team: match.teams[innings.battingTeam].name,
          logoUrl: match.teams[innings.battingTeam].logoUrl,
          inningsTag: match.innings.length === 2 ? "2nd Inn" : "1st Inn",
          score: `${summary.runs}/${summary.wickets}`,
          overs: summary.overs,
          maxOvers: match.overs,
          crr: rate(summary.runs, summary.legalBalls, perOver),
          progress: match.overs > 0 ? summary.legalBalls / (match.overs * perOver) : undefined,
          extras: { total: summary.extras.total, detail: extrasDetail(summary.extras) },
          projected: projectedScore(match),
          chase,
          // Before the chase's first ball, the banner below says what's needed.
          need: chase && innings.balls.length > 0 ? { runs: chase.need, balls: chase.ballsLeft } : null,
          watching,
        }}
      />
      <WinProbability match={match} />
      <OversHistory match={match} innings={innings} />
      <BowlingNow match={match} nameOf={nameOf} />
      {/* The next ball can't get the batter out (bar a run-out): a no-ball
          was just bowled. */}
      {freeHit && (
        <div className="cricket-free-hit" role="status">
          <i className="fa-solid fa-bolt" aria-hidden="true"></i> FREE HIT
        </div>
      )}
      {chase && innings.balls.length === 0 && (
        <div className="admin-banner admin-banner-success">
          Innings break — {match.teams[innings.battingTeam].name} need {chase.target} to win{chase.revised && (match.interruptions?.length ? " (DLS)" : " (revised target)")}.
        </div>
      )}

      {/* Who's in, Cricbuzz style: Batter R B 4s 6s SR 0s Mins, then Bowler
          O M R W ECO 0s NB WD, on the same columns, so each of the bowler's
          figures sits under one of the batters' (the dots under the dots) and
          WD ends the row. Too wide for the screen, the batting and the bowling
          each scroll sideways on their own; the names stay put. */}
      <section className="cricket-crease is-table">
        <div className="cricket-crease-scroll">
          <div className="cricket-crease-head">
            <span>Batter</span>
            <span>R</span>
            <span>B</span>
            <span>4s</span>
            <span>6s</span>
            <span>SR</span>
            <span>0s</span>
            <span title="Minutes at the crease">Mins</span>
          </div>
          {[innings.strikerId, innings.nonStrikerId].map((playerId, i) => {
            if (playerId === null) return null;
            const row = batting.find((r) => r.playerId === playerId);
            return (
              <div key={playerId} className="cricket-crease-row">
                <span className="cricket-crease-name">
                  <PlayerLink playerId={playerId}>{nameOf(playerId)}</PlayerLink>
                  {i === 0 && <span className="cricket-crease-strike" title="On strike" aria-label="On strike"> *</span>}
                </span>
                <span className="cricket-crease-main">{row?.runs ?? 0}</span>
                <span>{row?.balls ?? 0}</span>
                <span>{row?.fours ?? 0}</span>
                <span>{row?.sixes ?? 0}</span>
                <span>{strikeRate(row?.runs ?? 0, row?.balls ?? 0)}</span>
                <span>{row?.dots ?? 0}</span>
                <span>{minutesIn(match, innings, playerId) ?? "–"}</span>
              </div>
            );
          })}
        </div>
        {innings.bowlerId !== null && (
          <div className="cricket-crease-scroll">
            <div className="cricket-crease-head">
              <span>Bowler</span>
              <span>O</span>
              <span>M</span>
              <span>R</span>
              <span>W</span>
              <span>ECO</span>
              <span>0s</span>
              <span>NB</span>
              <span>WD</span>
            </div>
            <div className="cricket-crease-row">
              <span className="cricket-crease-name">
                <PlayerLink playerId={innings.bowlerId}>{nameOf(innings.bowlerId)}</PlayerLink>
              </span>
              <span>{oversText(bowlerRow?.legalBalls ?? 0, perOver)}</span>
              <span>{bowlerRow?.maidens ?? 0}</span>
              <span>{bowlerRow?.runs ?? 0}</span>
              <span className="cricket-crease-main">{bowlerRow?.wickets ?? 0}</span>
              <span>{rate(bowlerRow?.runs ?? 0, bowlerRow?.legalBalls ?? 0, perOver)}</span>
              <span>{bowlerRow?.dots ?? 0}</span>
              <span>{bowlerRow?.noBalls ?? 0}</span>
              <span>{bowlerRow?.wides ?? 0}</span>
            </div>
          </div>
        )}
      </section>

      <LiveBadgeWatch match={match} nameOf={nameOf} />

      <Commentary match={match} nameOf={nameOf} top={<FanFeed match={match} isPublic={isPublic} />} />
    </div>
  );
}
