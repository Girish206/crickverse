import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { ballsPerOverOf, type CricketInnings, type CricketMatch } from "../api/types";
import { partnershipsOf, winProbability } from "../admin/cricket/analytics";
import { BallBurst } from "../admin/cricket/matches/BallBurst";
import { BallCalls } from "../admin/cricket/matches/BallCalls";
import { heroFiguresText } from "../admin/cricket/matches/MatchAwards";
import { matchStageLabel, matchStateLine, roleMarkOf, withoutRoleMark } from "../admin/cricket/matches/matchUtils";
import {
  ballChipClass,
  ballLabel,
  battingCard,
  bowlingCard,
  chaseInfo,
  dismissalText,
  fallOfWickets,
  inningsSummary,
  isFreeHitNext,
  matchAwards,
  oversOf,
  oversText,
  rate,
  strikeRate,
  type NameOf,
} from "../admin/cricket/stats";
import type { OverlayOptions } from "./overlayOptions";
import { inningsLabel, overlayShown } from "./overlayShown";
import "../admin/cricket/cricket.css";
import "./overlay.css";

// "Appu Premier League · Semi-final · Rajajinagar Ground": what the title
// strip over the bar says; a standalone match names its teams instead.
function titleLine(match: CricketMatch, tournamentName: string | null) {
  const stage = matchStageLabel(match);
  return [
    tournamentName ?? `${match.teams[0].name} vs ${match.teams[1].name}`,
    tournamentName && stage !== "Match" ? stage : null,
    match.venue,
  ]
    .filter(Boolean)
    .join(" · ");
}

// "Marnus Labuschagne" → "M Labuschagne", to fit the bar. A short last word
// ("Girish S") is an initial itself: such a name stays whole.
function shortName(full: string) {
  const words = full.trim().split(/\s+/);
  if (words.length < 2 || words[words.length - 1].length < 3) return full;
  return `${words[0][0]} ${words.slice(1).join(" ")}`;
}

function scoreOf(innings: CricketInnings, perOver: number) {
  const summary = inningsSummary(innings, perOver);
  return { ...summary, text: `${summary.runs}/${summary.wickets}` };
}

export interface OverlayScreenProps {
  match: CricketMatch;
  nameOf: NameOf;
  tournamentName: string | null;
  options: OverlayOptions;
  // Drawn small inside the Go live sheet: the stage sizes to its box, over a
  // stand-in for the camera, without the bursts (they cover the whole page).
  preview?: boolean;
}

export function OverlayScreen({ match, nameOf, tournamentName, options, preview = false }: OverlayScreenProps) {
  const stageRef = useRef<HTMLDivElement>(null);

  // The overlay is laid out in hundredths of its width (--ov-u): the window's
  // on the stream page, the box's in the preview.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!preview || !stage) return;
    const fit = () => stage.style.setProperty("--ov-u", `${stage.clientWidth / 100}px`);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [preview]);

  // Names without the app's "(c)" marks: the teams screen adds its own.
  const name = useMemo<NameOf>(() => (playerId) => withoutRoleMark(nameOf(playerId)), [nameOf]);
  const shown = overlayShown(match, options);
  const props = { match, name, tournamentName, options };

  let screen: ReactNode;
  switch (shown.kind) {
    case "soon":
      screen = <SoonBar {...props} />;
      break;
    case "bar":
      screen = <ScoreBar {...props} />;
      break;
    case "teams":
      screen = <TeamsPanel {...props} />;
      break;
    case "card":
      screen = <CardPanel {...props} index={shown.index} />;
      break;
    case "summary":
      screen = <SummaryPanel {...props} />;
      break;
  }

  return (
    <div
      ref={stageRef}
      className={`cv-ov-stage ${preview ? "is-preview" : ""}`.trim()}
      style={{ "--ov-accent": `#${options.accent}` } as CSSProperties}
    >
      {/* Keyed by what's shown, so a change of screen slides the new one in. */}
      <div key={shown.kind === "card" ? `card-${shown.index}` : shown.kind} className="cv-ov-screen">
        {screen}
      </div>
      {!preview && options.bursts && <BallBurst match={match} nameOf={name} />}
      {!preview && options.banners && <BallCalls match={match} nameOf={name} />}
    </div>
  );
}

interface ScreenProps {
  match: CricketMatch;
  name: NameOf;
  tournamentName: string | null;
  options: OverlayOptions;
}

// The bar's frame: along the bottom (or top), with tabs on the side away
// from the edge: the title strip on the left, `aside` (the partnership) on
// the right, where they don't take room from the bar.
function BarFrame({
  match,
  tournamentName,
  options,
  aside,
  children,
}: ScreenProps & { aside?: ReactNode; children: ReactNode }) {
  const classes = ["cv-overlay", options.top && "is-top", options.title && "has-title", aside && "has-aside"];
  return (
    <div className={classes.filter(Boolean).join(" ")}>
      {(options.title || aside) && (
        <div className="cv-overlay-tabs">
          {options.title ? <div className="cv-overlay-title">{titleLine(match, tournamentName)}</div> : <span />}
          {aside}
        </div>
      )}
      {children}
    </div>
  );
}

function SoonBar(props: ScreenProps) {
  const { match } = props;
  const finished = match.status === "completed" || match.status === "abandoned";
  return (
    <BarFrame {...props}>
      <div className="cv-overlay-bar is-simple">
        <strong>
          {match.teams[0].name} <span>vs</span> {match.teams[1].name}
        </strong>
        <span>{finished ? (match.resultText ?? "Match over") : "Starting soon"}</span>
      </div>
    </BarFrame>
  );
}

function ScoreBar(props: ScreenProps) {
  const { match, name, options } = props;
  const innings = match.innings[match.innings.length - 1];
  const perOver = ballsPerOverOf(match);
  const summary = inningsSummary(innings, perOver);
  const chase = innings === match.innings[1] ? chaseInfo(match) : null;
  const batting = battingCard(innings);
  const bowler = bowlingCard(innings, perOver).find((r) => r.playerId === innings.bowlerId);
  const thisOver = oversOf(innings, perOver).at(-1);
  const odds = winProbability(match);
  const over = match.status !== "live";
  const team = match.teams[innings.battingTeam];
  const other = match.teams[1 - innings.battingTeam];
  const stand = partnershipsOf(innings).at(-1);
  const freeHit = isFreeHitNext(match, innings);

  return (
    <BarFrame
      {...props}
      aside={
        options.stand && stand?.unbroken && !over ? (
          <div className="cv-overlay-tab">
            Partnership <b>{stand.runs}</b> <small>({stand.balls})</small>
          </div>
        ) : undefined
      }
    >
      <div className="cv-overlay-bar">
        <div className="cv-overlay-score">
          <span className="cv-overlay-team">{team.name}</span>
          <strong>
            {summary.runs}-{summary.wickets}
          </strong>
          <small>{summary.overs} ov</small>
          {match.innings.length === 1 && <span className="cv-overlay-vs">v {other.name}</span>}
        </div>

        {over ? (
          <div className="cv-overlay-result">{match.resultText ?? "Match over"}</div>
        ) : (
          <>
            {options.players && (
              <div className="cv-overlay-batters">
                {[innings.strikerId, innings.nonStrikerId].map((playerId, i) => {
                  if (playerId === null) return null;
                  const row = batting.find((r) => r.playerId === playerId);
                  return (
                    <span key={playerId} className={i === 0 ? "is-striker" : undefined}>
                      <span className="cv-overlay-name">
                        {shortName(name(playerId))}
                        {i === 0 ? "*" : ""}
                      </span>
                      <b>{row?.runs ?? 0}</b>
                      <small>({row?.balls ?? 0})</small>
                    </span>
                  );
                })}
              </div>
            )}
            {options.players && innings.bowlerId !== null && (
              <div className="cv-overlay-bowler">
                <span>{shortName(name(innings.bowlerId))}</span>
                <b>
                  {bowler?.wickets ?? 0}-{bowler?.runs ?? 0}
                </b>
                <small>{oversText(bowler?.legalBalls ?? 0, perOver)}</small>
              </div>
            )}
            {!options.players && <div className="cv-overlay-spacer" />}
            {options.over && (thisOver?.balls.length ?? 0) > 0 && (
              <div className="cv-overlay-over" aria-label="This over">
                {thisOver!.balls.map((ball, i) => (
                  <span key={i} className={ballChipClass(ball)}>
                    {ballLabel(ball)}
                  </span>
                ))}
              </div>
            )}
            {(options.rate || freeHit) && (
              <div className="cv-overlay-status">
                {freeHit ? (
                  <span className="cv-overlay-freehit">FREE HIT</span>
                ) : chase ? (
                  <span>
                    Need <b>{Math.max(chase.need, 0)}</b> off <b>{chase.ballsLeft}</b>
                    {chase.ballsLeft > 0 && <small> · RRR {chase.requiredRate}</small>}
                  </span>
                ) : (
                  <span>CRR {rate(summary.runs, summary.legalBalls, perOver)}</span>
                )}
              </div>
            )}
          </>
        )}
      </div>
      {options.odds && odds && !over && (
        <div className="cv-overlay-odds">
          <span style={{ width: `${odds.percent}%` }}>
            {match.teams[odds.chasing].name} {odds.percent}%
          </span>
          <span style={{ width: `${100 - odds.percent}%` }}>
            {100 - odds.percent}% {match.teams[1 - odds.chasing].name}
          </span>
        </div>
      )}
    </BarFrame>
  );
}

// The middle-of-the-screen card the other screens share.
function Panel({
  kicker,
  title,
  aside,
  foot,
  className = "",
  children,
}: {
  kicker: ReactNode;
  title: ReactNode;
  aside?: ReactNode;
  foot?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`cv-ov-panel ${className}`.trim()}>
      <header className="cv-ov-panel-head">
        <div>
          <span className="cv-ov-kicker">{kicker}</span>
          <strong className="cv-ov-panel-title">{title}</strong>
        </div>
        {aside && <div className="cv-ov-panel-aside">{aside}</div>}
      </header>
      <div className="cv-ov-panel-body">{children}</div>
      {foot && <footer className="cv-ov-panel-foot">{foot}</footer>}
    </div>
  );
}

// Where the match stands, under a scorecard or the summary.
function stateText(match: CricketMatch) {
  if (match.status === "completed" || match.status === "abandoned") return match.resultText ?? "Match over";
  return matchStateLine(match);
}

function CardPanel({ match, name, tournamentName, index }: ScreenProps & { index: number }) {
  const innings = match.innings[index];
  const perOver = ballsPerOverOf(match);
  const score = scoreOf(innings, perOver);
  const batting = battingCard(innings);
  const bowling = bowlingCard(innings, perOver);
  const fow = fallOfWickets(innings, perOver);
  const live = match.status === "live" && !innings.closed && index === match.innings.length - 1;
  const others = match.innings
    .map((inn, i) => ({ inn, i }))
    .filter(({ inn, i }) => i !== index && inn.balls.length > 0);
  const { extras } = score;

  return (
    <Panel
      className="cv-ov-card"
      kicker={[tournamentName, inningsLabel(index)].filter(Boolean).join(" · ")}
      title={match.teams[innings.battingTeam].name}
      aside={
        <>
          <strong>{score.text}</strong>
          <small>
            {score.overs} ov · RR {rate(score.runs, score.legalBalls, perOver)}
          </small>
        </>
      }
      foot={
        <>
          <span className="cv-ov-foot-others">
            {others.map(({ inn, i }) => {
              const s = scoreOf(inn, perOver);
              return (
                <span key={i}>
                  {match.teams[inn.battingTeam].name} <b>{s.text}</b> <small>({s.overs})</small>
                </span>
              );
            })}
          </span>
          <span className="cv-ov-foot-state">{stateText(match)}</span>
        </>
      }
    >
      <div className="cv-ov-card-cols">
        <div>
          <table className="cv-ov-table">
            <thead>
              <tr>
                <th>Batter</th>
                <th></th>
                <th>R</th>
                <th>B</th>
                <th>4s</th>
                <th>6s</th>
                <th>SR</th>
              </tr>
            </thead>
            <tbody>
              {batting.map((row) => {
                const atCrease = live && row.outBall === null;
                const onStrike = atCrease && row.playerId === innings.strikerId;
                return (
                  <tr key={row.playerId} className={atCrease ? "is-in" : undefined}>
                    <td className="cv-ov-name">
                      {name(row.playerId)}
                      {onStrike ? "*" : ""}
                    </td>
                    <td className="cv-ov-how">{row.outBall ? dismissalText(row.outBall, name) : atCrease ? "batting" : "not out"}</td>
                    <td className="cv-ov-num is-main">{row.runs}</td>
                    <td className="cv-ov-num">{row.balls}</td>
                    <td className="cv-ov-num">{row.fours}</td>
                    <td className="cv-ov-num">{row.sixes}</td>
                    <td className="cv-ov-num">{strikeRate(row.runs, row.balls)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="cv-ov-line">
            <span>Extras</span> <b>{extras.total}</b>{" "}
            <small>
              (wd {extras.wides}, nb {extras.noBalls}, b {extras.byes}, lb {extras.legByes}
              {extras.penalty > 0 && `, pen ${extras.penalty}`})
            </small>
          </p>
          {fow.length > 0 && (
            <p className="cv-ov-line">
              <span>Fall of wickets</span>{" "}
              <small>{fow.map((w) => `${w.score}-${w.wicket} (${name(w.playerId)}, ${w.overs})`).join(", ")}</small>
            </p>
          )}
        </div>
        <div>
          <table className="cv-ov-table">
            <thead>
              <tr>
                <th>Bowler</th>
                <th>O</th>
                <th>M</th>
                <th>R</th>
                <th>W</th>
                <th>Econ</th>
              </tr>
            </thead>
            <tbody>
              {bowling.map((row) => (
                <tr key={row.playerId} className={live && row.playerId === innings.bowlerId ? "is-in" : undefined}>
                  <td className="cv-ov-name">{name(row.playerId)}</td>
                  <td className="cv-ov-num">{oversText(row.legalBalls, perOver)}</td>
                  <td className="cv-ov-num">{row.maidens}</td>
                  <td className="cv-ov-num">{row.runs}</td>
                  <td className="cv-ov-num is-main">{row.wickets}</td>
                  <td className="cv-ov-num">{rate(row.runs, row.legalBalls, perOver)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Panel>
  );
}

function TeamsPanel({ match, name, tournamentName }: ScreenProps) {
  const toss =
    match.tossWinner !== null && match.tossDecision
      ? `${match.teams[match.tossWinner].name} won the toss and chose to ${match.tossDecision}`
      : null;
  return (
    <Panel
      className="cv-ov-teams"
      kicker={[tournamentName, matchStageLabel(match) !== "Match" ? matchStageLabel(match) : null, "Playing XI"]
        .filter(Boolean)
        .join(" · ")}
      title={
        <>
          {match.teams[0].name} <span className="cv-ov-vs">vs</span> {match.teams[1].name}
        </>
      }
      foot={
        toss || match.venue ? (
          <>
            <span>{toss}</span>
            <span className="cv-ov-foot-state">{match.venue}</span>
          </>
        ) : undefined
      }
    >
      <div className="cv-ov-teams-cols">
        {match.teams.map((team, side) => (
          <section key={side}>
            <h3>{team.name}</h3>
            <ol className={team.playerIds.length > 12 ? "is-two" : undefined}>
              {team.playerIds.map((playerId) => (
                <li key={playerId}>
                  {name(playerId)}
                  <small>{roleMarkOf(match, playerId)}</small>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </Panel>
  );
}

function SummaryPanel({ match, name, tournamentName }: ScreenProps) {
  const perOver = ballsPerOverOf(match);
  const played = match.innings.map((inn, i) => ({ inn, i })).filter(({ inn }) => inn.balls.length > 0);
  const awards = match.status === "completed" ? matchAwards(match) : null;
  const potm = awards?.playerOfMatch;
  return (
    <Panel
      className="cv-ov-summary"
      kicker={[tournamentName, matchStageLabel(match) !== "Match" ? matchStageLabel(match) : null, "Match summary"]
        .filter(Boolean)
        .join(" · ")}
      title={stateText(match) ?? `${match.teams[0].name} vs ${match.teams[1].name}`}
      foot={
        potm ? (
          <span className="cv-ov-potm">
            <i className="fa-solid fa-medal" aria-hidden="true"></i> Player of the match <b>{name(potm.playerId)}</b>
            <small>{heroFiguresText(potm, perOver).join(" · ")}</small>
          </span>
        ) : undefined
      }
    >
      <div className="cv-ov-summary-cols">
        {played.map(({ inn, i }) => {
          const score = scoreOf(inn, perOver);
          const batters = battingCard(inn)
            .filter((row) => row.balls > 0 || row.runs > 0)
            .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
            .slice(0, 3);
          const bowlers = bowlingCard(inn, perOver)
            .filter((row) => row.legalBalls > 0)
            .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
            .slice(0, 3);
          return (
            <section key={i}>
              <div className="cv-ov-summary-head">
                <span>
                  {match.teams[inn.battingTeam].name}
                  {played.length > 2 && <small> · {inningsLabel(i)}</small>}
                </span>
                <span>
                  <b>{score.text}</b> <small>({score.overs})</small>
                </span>
              </div>
              <div className="cv-ov-summary-lists">
                <ul>
                  {batters.map((row) => (
                    <li key={row.playerId}>
                      <span>{name(row.playerId)}</span>
                      <b>
                        {row.runs}
                        {row.outBall === null ? "*" : ""}
                      </b>
                      <small>({row.balls})</small>
                    </li>
                  ))}
                </ul>
                <ul>
                  {bowlers.map((row) => (
                    <li key={row.playerId}>
                      <span>{name(row.playerId)}</span>
                      <b>
                        {row.wickets}-{row.runs}
                      </b>
                      <small>({oversText(row.legalBalls, perOver)})</small>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          );
        })}
      </div>
    </Panel>
  );
}
