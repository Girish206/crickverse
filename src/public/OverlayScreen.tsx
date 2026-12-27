import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ballsPerOverOf,
  type CricketBall,
  type CricketInnings,
  type CricketMatch,
  type CricketMatchTeam,
} from "../api/types";
import type { PlayerCardFigures, PlayerCardLine, PublicPlayer } from "../api/hooks/cricket/useCricketPublic";
import { avatarColorFor } from "../admin/cricket/avatarColor";
import { battingStyleOf, bowlingStyleOf, roleOf } from "../admin/cricket/playerRoles";
import { partnershipsOf, winProbability } from "../admin/cricket/analytics";
import { BallBurst } from "../admin/cricket/matches/BallBurst";
import { BallCalls } from "../admin/cricket/matches/BallCalls";
import { heroFiguresText } from "../admin/cricket/matches/MatchAwards";
import {
  matchStageLabel,
  matchStateLine,
  roleMarkOf,
  teamInitials,
  teamScore,
  withoutRoleMark,
} from "../admin/cricket/matches/matchUtils";
import {
  ballChipClass,
  ballLabel,
  battingAverage,
  battingCard,
  bestBowling,
  bowlingCard,
  chaseInfo,
  dismissalText,
  fallOfWickets,
  inningsPlan,
  inningsSummary,
  isFinished,
  isFreeHitNext,
  isLegal,
  matchAwards,
  oversOf,
  oversText,
  points,
  projectedScore,
  rate,
  strikeRate,
  type NameOf,
} from "../admin/cricket/stats";
import { cardKicker, cardStillDue, freshCards, overlayCardKey, type OverlayCard } from "./overlayCards";
import { ballMark, MOMENT_MS, newMoments, type OverlayMoment } from "./overlayMoments";
import { accentStyle, type OverlayOptions } from "./overlayOptions";
import {
  BRACKET_CARD,
  bracketLayout,
  hasKnockouts,
  hasLeaders,
  hasTable,
  type OverlayBoard,
  type OverlayStandings,
} from "./overlayStandings";
import { sourceLabel, slotFixture, slotMatch } from "../admin/cricket/format/formatEngine";
import {
  AUTO_TURN_MS,
  autoTakesTurns,
  inningsLabel,
  overlayShown,
  overlayShownKey,
  overlayShownOfKey,
} from "./overlayShown";
import "../admin/cricket/cricket.css";
// The big four / six / wicket bursts' styles (BallBurst), for when they're on.
import "../admin/cricket/cricket-matches.css";
import "./overlay.css";

// The match's stage, as the bar shows it: "League match", "Semi-final",
// "Final", "Group A", "Match 2"; nothing for a plain standalone match.
function stageName(match: CricketMatch) {
  const label = matchStageLabel(match);
  if (label === "Match") return null;
  return label === "League" ? "League match" : label;
}

// What the title strip over the bar says. In a tournament its name and logo
// are in the corner (TournamentBug), so the strip has the stage and the
// ground ("Semi-final · Rajajinagar Ground"), or just the ground where the
// ticker carries the stage itself. A standalone match names its teams,
// unless it's the ticker, which names both already.
function titleLine(match: CricketMatch, tournamentName: string | null, style: OverlayOptions["style"]) {
  const ticker = style === "ticker";
  const lead = tournamentName
    ? ticker
      ? null
      : stageName(match)
    : ticker
      ? null
      : `${match.teams[0].name} vs ${match.teams[1].name}`;
  return [lead, match.venue].filter(Boolean).join(" · ");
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
  // The tournament's logo, for its badge in the corner.
  tournamentLogo?: string | null;
  options: OverlayOptions;
  // Drawn small inside the Go live sheet: the stage sizes to its box, over a
  // stand-in for the camera, without the bursts (they cover the whole page),
  // and with the striker's card held up as a sample when cards are on.
  preview?: boolean;
  // For the player cards: photos, roles and styles, and their figures.
  players?: PublicPlayer[];
  figures?: Map<number, PlayerCardFigures>;
  // The preview's sample moment, played when the Go live sheet hands one
  // over (a new object each tap).
  demo?: OverlayMoment | null;
  // The preview's sample logo transition, or a short replay with the
  // transition in and out (a new object each tap).
  demoSting?: { kind: "transition" | "replay"; at: number } | null;
  // Which player card the preview holds up: the striker's (the default) or
  // the bowler's, sliding in again on each tap.
  demoCard?: { kind: OverlayCard["kind"]; at: number } | null;
  // A tournament's stream moving on to its next match: set, the logo covers
  // this match and calls it to put the next one up (at once, with
  // transitions off). Kept the same function while it waits.
  leaving?: () => void;
  // Put up by such a move: opens under the logo, which then wipes off.
  entering?: boolean;
  // Its tournament's points table(s), this match counted as it stands, and
  // its teams' logos by index; null outside a tournament (or none yet).
  standings?: OverlayStandings | null;
}


// How long a player card stays up, and its slide out (with a short gap
// after it, before the next).
const CARD_MS = 8000;
const CARD_LEAVE_MS = 450 + 700;

// The player cards waiting to show: a card joins the queue as its player
// comes on (freshCards) and shows while the score bar is up, one at a time,
// unless its moment has passed by its turn (cardStillDue).
function useCardQueue(match: CricketMatch, enabled: boolean, barUp: boolean) {
  const seen = useRef(new Set<string>());
  const [queue, setQueue] = useState<OverlayCard[]>([]);
  const [leavingKey, setLeavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const fresh = freshCards(match).filter((card) => !seen.current.has(overlayCardKey(card)));
    if (fresh.length === 0) return;
    for (const card of fresh) seen.current.add(overlayCardKey(card));
    setQueue((waiting) => [...waiting, ...fresh]);
  }, [match, enabled]);

  const card = enabled && barUp ? queue.find((c) => cardStillDue(match, c)) : undefined;
  const key = card ? overlayCardKey(card) : null;
  const leaving = key !== null && key === leavingKey;

  // Up for CARD_MS, then slides out; then off the queue.
  useEffect(() => {
    if (key === null) return;
    const timer = setTimeout(
      () => (leaving ? setQueue((waiting) => waiting.filter((c) => overlayCardKey(c) !== key)) : setLeavingKey(key)),
      leaving ? CARD_LEAVE_MS : CARD_MS,
    );
    return () => clearTimeout(timer);
  }, [key, leaving]);

  return card ? { card, leaving } : null;
}

// A moment that waited longer than this for its turn (ms) is old news.
const MOMENT_STALE_MS = 15000;
const MOMENT_LEAVE_MS = 400;

// The four / six / wicket / end-of-over graphics waiting to play in the
// score bar: each new ball's (newMoments; not on load, and an undo clears
// them), one at a time while the bar is up. The preview's `demo` plays
// straight away, once.
function useMomentQueue(match: CricketMatch, enabled: boolean, barUp: boolean, demo: OverlayMoment | null) {
  const mark = useRef<ReturnType<typeof ballMark> | null>(null);
  const [queue, setQueue] = useState<{ moment: OverlayMoment; at: number }[]>([]);
  const [leavingKey, setLeavingKey] = useState<string | null>(null);
  const [demoDone, setDemoDone] = useState<string | null>(null);

  useEffect(() => {
    const before = mark.current;
    const now = ballMark(match);
    mark.current = now;
    if (!enabled || !before) return;
    // Fewer balls than before: an undo. What was waiting is no longer true.
    if (now.innings < before.innings || (now.innings === before.innings && now.balls < before.balls)) {
      setQueue([]);
      return;
    }
    const fresh = newMoments(match, before);
    if (fresh.length === 0) return;
    const at = Date.now();
    setQueue((waiting) => [
      ...waiting.filter((item) => at - item.at < MOMENT_STALE_MS),
      ...fresh.map((moment) => ({ moment, at })),
    ]);
  }, [match, enabled]);

  const demoUp = demo && demo.key !== demoDone ? demo : null;
  const item = !demoUp && enabled && barUp ? queue[0] : undefined;
  const moment = demoUp ?? item?.moment ?? null;
  const key = moment?.key ?? null;
  const leaving = key !== null && key === leavingKey;
  const at = item?.at ?? null;

  // Holds for its time (none if it waited too long), wipes off, then goes.
  useEffect(() => {
    if (key === null || !moment) return;
    const stale = at !== null && Date.now() - at > MOMENT_STALE_MS;
    const done = () => {
      if (at === null) setDemoDone(key);
      else setQueue((waiting) => waiting.filter((waiting) => waiting.moment.key !== key));
    };
    const timer = setTimeout(
      () => (leaving || stale ? done() : setLeavingKey(key)),
      leaving ? MOMENT_LEAVE_MS : stale ? 0 : MOMENT_MS[moment.kind],
    );
    return () => clearTimeout(timer);
  }, [key, moment, leaving, at]);

  return moment ? { moment, leaving } : null;
}

// The logo transition's phases, in ms: the bands sweep in (the screen behind
// changes once they cover it), hold with the logo up, and sweep off. A
// replay's comes in quicker, to cover the cut to it, and holds longer; the
// one back to live holds a little too.
type StingKind = "screen" | "replay" | "live";
const STING_MS: Record<StingKind, { in: number; hold: number; out: number }> = {
  screen: { in: 450, hold: 500, out: 450 },
  replay: { in: 380, hold: 1100, out: 500 },
  live: { in: 450, hold: 700, out: 500 },
};
// `resumed`: taken over from the screen before, already covering it.
type StingShown = { id: number; kind: StingKind; phase: "in" | "hold" | "out"; resumed?: boolean };

// OBS starts the replay a moment after it saves it (the instant replay
// script loading the file): the way back is timed to cover its end.
const REPLAY_LOAD_MS = 300;
// The preview's sample replay.
const DEMO_REPLAY_MS = 4000;

// Plays the logo transition: `play(kind, onCover)` runs `onCover` (the
// change) once the bands cover the screen. A new one finishes the one
// before, its change made at once. `resume`: opens with one covering the
// screen (handed on from the screen before), which then wipes off.
function useSting(resume: StingKind | null = null) {
  const [sting, setSting] = useState<StingShown | null>(() =>
    resume ? { id: 0, kind: resume, phase: "hold", resumed: true } : null,
  );
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pending = useRef<(() => void) | null>(null);
  const count = useRef(0);
  const resumed = useRef(resume);

  useEffect(() => {
    const list = timers.current;
    const kind = resumed.current;
    if (kind) {
      const ms = STING_MS[kind];
      list.push(setTimeout(() => setSting((now) => (now?.id === 0 ? { ...now, phase: "out" } : now)), ms.hold));
      list.push(setTimeout(() => setSting((now) => (now?.id === 0 ? null : now)), ms.hold + ms.out));
    }
    return () => list.forEach(clearTimeout);
  }, []);

  const play = useCallback((kind: StingKind, onCover?: () => void) => {
    timers.current.forEach(clearTimeout);
    timers.current.length = 0;
    const before = pending.current;
    pending.current = onCover ?? null;
    before?.();
    const id = ++count.current;
    const ms = STING_MS[kind];
    const at = (delay: number, then: () => void) => timers.current.push(setTimeout(then, delay));
    setSting({ id, kind, phase: "in" });
    at(ms.in, () => {
      const cover = pending.current;
      pending.current = null;
      cover?.();
      setSting({ id, kind, phase: "hold" });
    });
    at(ms.in + ms.hold, () => setSting({ id, kind, phase: "out" }));
    at(ms.in + ms.hold + ms.out, () => setSting(null));
  }, []);

  return { sting, play };
}

// A replay: REPLAY up for its length, from the transition in to the one
// back (or straight on and off, with transitions off). Another replay
// before it ends starts it over.
function useReplay(play: (kind: StingKind, onCover?: () => void) => void, transitions: boolean) {
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wipe = useRef(transitions);
  useEffect(() => {
    wipe.current = transitions;
  }, [transitions]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const start = useCallback(
    (ms: number) => {
      if (timer.current) clearTimeout(timer.current);
      if (wipe.current) play("replay", () => setOn(true));
      else setOn(true);
      const back = ms + REPLAY_LOAD_MS - (wipe.current ? STING_MS.live.in : 0);
      timer.current = setTimeout(() => {
        timer.current = null;
        if (wipe.current) play("live", () => setOn(false));
        else setOn(false);
      }, back);
    },
    [play],
  );

  return { replaying: on, startReplay: start };
}

export function OverlayScreen({
  match,
  nameOf,
  tournamentName,
  tournamentLogo = null,
  options,
  preview = false,
  players,
  figures,
  demo = null,
  demoSting = null,
  demoCard = null,
  leaving,
  entering = false,
  standings = null,
}: OverlayScreenProps) {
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
  const props = { match, name, tournamentName, tournamentLogo, options };
  // What the tournament has to show: a points table, leaderboards, knockouts.
  const table = hasTable(standings);
  const leaders = hasLeaders(standings);
  const bracket = hasKnockouts(standings);
  const context = { table, leaders, bracket };

  // A tournament match over, in Auto: the result and the tournament's
  // screens take turns (overlayShown).
  const turning = autoTakesTurns(match, options, context);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!turning) return;
    const timer = setInterval(() => setTurn((n) => n + 1), AUTO_TURN_MS);
    return () => clearInterval(timer);
  }, [turning]);

  // What's due on screen, and what's up: with transitions on, a change waits
  // for the logo to cover the screen. (A scorecard whose innings an undo
  // took away, or a table no longer there, gives way at once.)
  const due = overlayShown(match, options, { ...context, turn: turning ? turn : 0 });
  const dueKey = overlayShownKey(due);
  const [upKey, setUpKey] = useState(dueKey);
  if (!options.transitions && upKey !== dueKey) setUpKey(dueKey);
  const held = overlayShownOfKey(upKey);
  const gone =
    (held.kind === "card" && !match.innings[held.index]) ||
    (held.kind === "table" && !table) ||
    (held.kind === "leaders" && !leaders) ||
    (held.kind === "bracket" && !bracket);
  const shown = gone ? due : held;
  const { sting, play } = useSting(entering && options.transitions ? "screen" : null);
  const { replaying, startReplay } = useReplay(play, options.transitions);

  // Moving on to the tournament's next match: the logo covers this one first.
  useEffect(() => {
    if (!leaving) return;
    if (!options.transitions) return void leaving();
    const timer = setTimeout(() => play("screen", leaving), 0);
    return () => clearTimeout(timer);
  }, [leaving, options.transitions, play]);

  useEffect(() => {
    if (!options.transitions || dueKey === upKey) return;
    const timer = setTimeout(() => play("screen", () => setUpKey(dueKey)), 0);
    return () => clearTimeout(timer);
  }, [dueKey, upKey, options.transitions, play]);

  // OBS's instant replay: the Browser source hears the replay buffer saved
  // (its page permissions let it read OBS's status).
  useEffect(() => {
    if (preview || options.replay <= 0) return;
    const onSaved = () => startReplay(options.replay * 1000);
    window.addEventListener("obsReplaybufferSaved", onSaved);
    return () => window.removeEventListener("obsReplaybufferSaved", onSaved);
  }, [preview, options.replay, startReplay]);

  // The preview's samples, each once.
  const demoPlayed = useRef<number | null>(null);
  useEffect(() => {
    if (!demoSting || demoPlayed.current === demoSting.at) return;
    const timer = setTimeout(() => {
      demoPlayed.current = demoSting.at;
      if (demoSting.kind === "replay") startReplay(DEMO_REPLAY_MS);
      else play("screen");
    }, 0);
    return () => clearTimeout(timer);
  }, [demoSting, play, startReplay]);

  // The bar's graphics play in the bar; a player card stands over it.
  const moment = useMomentQueue(match, options.moments, shown.kind === "bar", demo);
  const queued = useCardQueue(match, !preview && options.cards, shown.kind === "bar");
  // In the preview, the striker's card as a sample of what's to come, or the
  // bowler's (between overs, the last one's).
  const last = match.innings.at(-1);
  const sampleKind = demoCard?.kind ?? "batter";
  const sampleId =
    sampleKind === "batter" ? (last?.strikerId ?? null) : (last?.bowlerId ?? last?.balls.at(-1)?.bowlerId ?? null);
  const up: { card: OverlayCard; leaving: boolean } | null = preview
    ? options.cards && sampleId !== null
      ? {
          card: {
            kind: sampleKind,
            playerId: sampleId,
            innings: match.innings.length - 1,
          },
          leaving: false,
        }
      : null
    : queued;
  const card = up && (
    <PlayerCard
      key={`${overlayCardKey(up.card)}:${preview ? (demoCard?.at ?? 0) : 0}`}
      match={match}
      card={up.card}
      name={name}
      player={players?.find((p) => p.id === up.card.playerId)}
      figures={figures?.get(up.card.playerId)}
      leaving={up.leaving}
    />
  );

  let screen: ReactNode;
  switch (shown.kind) {
    case "soon":
      screen = <SoonBar {...props} />;
      break;
    case "bar":
      screen = <ScoreBar {...props} card={card} moment={moment} players={players} />;
      break;
    case "teams":
      screen = <TeamsPanel {...props} players={players} />;
      break;
    case "card":
      screen = <CardPanel {...props} index={shown.index} players={players} />;
      break;
    case "summary":
      screen = <SummaryPanel {...props} players={players} />;
      break;
    case "table":
      screen = standings && <TablePanel {...props} standings={standings} />;
      break;
    case "leaders":
      screen = standings && <LeadersPanel {...props} standings={standings} players={players} />;
      break;
    case "bracket":
      screen = standings && <BracketPanel {...props} standings={standings} />;
      break;
  }

  return (
    <div
      ref={stageRef}
      className={`cv-ov-stage ${preview ? "is-preview" : ""}`.trim()}
      style={accentStyle(options.accent) as CSSProperties}
    >
      {/* With the bar (the cards in the middle name the tournament
          themselves); under the screen, so a player card covers it. */}
      {options.title && tournamentName && (shown.kind === "bar" || shown.kind === "soon") && (
        <TournamentBug name={tournamentName} logoUrl={tournamentLogo} bottom={options.top} />
      )}
      <RunMitraBrand bottom={options.top} />
      {replaying && <ReplayTag bottom={options.top} />}
      {/* Keyed by what's shown, so a change of screen slides the new one in. */}
      <div key={overlayShownKey(shown)} className="cv-ov-screen">
        {screen}
      </div>
      {!preview && options.bursts && <BallBurst match={match} nameOf={name} />}
      {!preview && options.banners && <BallCalls match={match} nameOf={name} />}
      {sting && (
        <Sting
          key={sting.id}
          sting={sting}
          match={match}
          tournamentName={tournamentName}
          tournamentLogo={tournamentLogo}
        />
      )}
    </div>
  );
}

interface ScreenProps {
  match: CricketMatch;
  name: NameOf;
  tournamentName: string | null;
  tournamentLogo: string | null;
  options: OverlayOptions;
}

// The bar's frame: along the bottom (or top), with tabs on the side away
// from the edge: the title strip on the left, `aside` (the partnership) on
// the right, where they don't take room from the bar; and past them a
// player `card` when one is up. Its class names the bar's style.
function BarFrame({
  match,
  tournamentName,
  options,
  aside,
  card,
  children,
}: ScreenProps & { aside?: ReactNode; card?: ReactNode; children: ReactNode }) {
  const title = options.title ? titleLine(match, tournamentName, options.style) : "";
  const classes = [
    "cv-overlay",
    `ov-style-${options.style}`,
    options.top && "is-top",
    title && "has-title",
    aside && "has-aside",
  ];
  return (
    <div className={classes.filter(Boolean).join(" ")}>
      {card}
      {(title || aside) && (
        <div className="cv-overlay-tabs">
          {title ? <div className="cv-overlay-title">{title}</div> : <span />}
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

// A ball's chip in the bar: coloured by what it was (ballChipClass), in the
// overlay's own colours; a dot ball is a dot.
function BallChip({ ball, index }: { ball: CricketBall; index?: number }) {
  const label = ballLabel(ball);
  const dot = label === "0";
  const className = ballChipClass(ball).replace("cricket-ball-chip", "cv-ov-ball") + (dot ? " is-dot" : "");
  const style = index === undefined ? undefined : ({ "--i": index } as CSSProperties);
  return (
    <span className={className} style={style} aria-label={dot ? "dot ball" : undefined}>
      {dot ? null : label}
    </span>
  );
}

// "Lions" → "LIO", "Royal Challengers Bengaluru" → "RCB": a side's code in
// the score.
function teamCode(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1)
    return words
      .slice(0, 3)
      .map((word) => word[0])
      .join("")
      .toUpperCase();
  return (words[0] ?? "?").slice(0, 3).toUpperCase();
}

// A side's badge: its logo, or its initials on its colour.
function TeamBadge({
  team,
  className = "cv-overlay-badge",
}: {
  team: Pick<CricketMatchTeam, "name" | "logoUrl">;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (team.logoUrl && !broken) {
    return <img className={className} src={team.logoUrl} alt="" onError={() => setBroken(true)} />;
  }
  return (
    <span className={`${className} is-initials`} style={{ background: avatarColorFor(team.name) }}>
      {teamInitials(team.name)}
    </span>
  );
}

// The tournament's badge in the screen's top-left corner, as a broadcast
// carries its competition's: its logo (or initials) and its name. In the
// bottom corner while the bar runs along the top.
function TournamentBug({ name, logoUrl, bottom }: { name: string; logoUrl: string | null; bottom: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={`cv-ov-bug ${bottom ? "is-bottom" : ""}`.trim()}>
      {logoUrl && !broken ? (
        <img className="cv-ov-bug-logo" src={logoUrl} alt="" onError={() => setBroken(true)} />
      ) : (
        <span className="cv-ov-bug-logo is-initials">{teamInitials(name)}</span>
      )}
      <span className="cv-ov-bug-name">{name}</span>
    </div>
  );
}

// RunMitra's mark, top right on every screen (bottom right while the bar runs
// along the top).
function RunMitraBrand({ bottom }: { bottom: boolean }) {
  return (
    <div className={`cv-ov-brand ${bottom ? "is-bottom" : ""}`.trim()}>
      <img src="/logo-mark.svg" alt="" />
      <span className="cv-ov-brand-name">
        Run<b>Mitra</b>
      </span>
    </div>
  );
}

// While a replay runs, under RunMitra's mark.
function ReplayTag({ bottom }: { bottom: boolean }) {
  return (
    <div className={`cv-ov-replay ${bottom ? "is-bottom" : ""}`.trim()}>
      <span className="cv-ov-replay-play" />
      Replay
    </div>
  );
}

// The logo transition (useSting): the tournament's logo and name, or for a
// match outside one RunMitra's mark and the two sides. Says REPLAY into a
// replay and LIVE out of one.
function Sting({
  sting,
  match,
  tournamentName,
  tournamentLogo,
}: {
  sting: StingShown;
  match: CricketMatch;
  tournamentName: string | null;
  tournamentLogo: string | null;
}) {
  const [broken, setBroken] = useState(false);
  const ms = STING_MS[sting.kind];
  const times = {
    "--sting-in": `${ms.in}ms`,
    "--sting-in-each": `${Math.round(ms.in * 0.8)}ms`,
    "--sting-in-gap": `${Math.round(ms.in * 0.2)}ms`,
    "--sting-out": `${ms.out}ms`,
    "--sting-out-each": `${Math.round(ms.out * 0.8)}ms`,
    "--sting-out-gap": `${Math.round(ms.out * 0.2)}ms`,
  } as CSSProperties;
  const label = sting.kind === "replay" ? "Replay" : sting.kind === "live" ? "Live" : null;
  let logo: ReactNode;
  if (!tournamentName) {
    logo = (
      <span className="cv-ov-sting-logo is-brand">
        <img src="/logo-mark.svg" alt="" />
      </span>
    );
  } else if (tournamentLogo && !broken) {
    logo = (
      <span className="cv-ov-sting-logo">
        <img src={tournamentLogo} alt="" onError={() => setBroken(true)} />
      </span>
    );
  } else {
    logo = <span className="cv-ov-sting-logo is-initials">{teamInitials(tournamentName)}</span>;
  }
  return (
    <div
      className={`cv-ov-sting is-${sting.phase} is-${sting.kind} ${sting.resumed ? "is-resumed" : ""}`.trim()}
      style={times}
      aria-hidden="true"
    >
      <div className="cv-ov-sting-band is-accent" />
      <div className="cv-ov-sting-band is-dark" />
      <div className="cv-ov-sting-mark">
        {logo}
        <span className="cv-ov-sting-name">{tournamentName ?? `${match.teams[0].name} v ${match.teams[1].name}`}</span>
        {label && <span className="cv-ov-sting-label">{label}</span>}
      </div>
    </div>
  );
}

const tossLine = (match: CricketMatch) =>
  match.tossWinner !== null && match.tossDecision
    ? `${match.teams[match.tossWinner].name} won the toss and chose to ${match.tossDecision}`
    : null;

// Everything a score bar shows, worked out once for whichever style draws
// it.
function barState(match: CricketMatch) {
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  const perOver = ballsPerOverOf(match);
  const summary = inningsSummary(innings, perOver);
  const over = match.status !== "live";
  const batting = battingCard(innings);
  const bowlerRow = bowlingCard(innings, perOver).find((r) => r.playerId === innings.bowlerId);
  const plan = inningsPlan(match, index);

  // This over's balls, and a ring for each legal ball still to come. A
  // finished over stays up until the next one's first ball, unless its
  // bowler is already off.
  const lastOver = oversOf(innings, perOver).at(-1);
  const lastDone = lastOver !== undefined && lastOver.balls.filter(isLegal).length >= perOver;
  const overBalls = !lastOver || (lastDone && innings.bowlerId !== lastOver.bowlerId) ? [] : lastOver.balls;

  const fall = fallOfWickets(innings, perOver).at(-1);
  const fallen = fall ? batting.find((r) => r.playerId === fall.playerId) : undefined;
  return {
    innings,
    perOver,
    summary,
    over,
    team: match.teams[innings.battingTeam],
    other: match.teams[1 - innings.battingTeam],
    otherInnings: match.innings.findLast((inn) => inn.battingTeam !== innings.battingTeam && inn.balls.length > 0),
    chase: innings === match.innings[1] ? chaseInfo(match) : null,
    crr: rate(summary.runs, summary.legalBalls, perOver),
    projected: projectedScore(match),
    odds: over ? null : winProbability(match),
    freeHit: !over && isFreeHitNext(match, innings),
    powerplay: !over && plan !== null && plan.powerplay > 0 && summary.legalBalls < plan.powerplay * perOver,
    stand: partnershipsOf(innings).at(-1),
    batters: [innings.strikerId, innings.nonStrikerId].flatMap((playerId, i) => {
      if (playerId === null) return [];
      const row = batting.find((r) => r.playerId === playerId);
      return [
        {
          playerId,
          striker: i === 0,
          runs: row?.runs ?? 0,
          balls: row?.balls ?? 0,
        },
      ];
    }),
    bowler:
      innings.bowlerId === null
        ? null
        : {
            playerId: innings.bowlerId,
            wickets: bowlerRow?.wickets ?? 0,
            runs: bowlerRow?.runs ?? 0,
            overs: oversText(bowlerRow?.legalBalls ?? 0, perOver),
          },
    // The innings' overs: "20", "17.2" once a stoppage has cut it; none in a
    // Test.
    limit:
      plan && plan.limit > 0
        ? Number.isInteger(plan.limit)
          ? String(plan.limit)
          : oversText(Math.round(plan.limit * perOver), perOver)
        : null,
    overNumber: lastOver?.number ?? 0,
    overBalls,
    toCome: Math.max(perOver - overBalls.filter(isLegal).length, 0),
    lastWicket: fall ? { ...fall, runs: fallen?.runs ?? 0, balls: fallen?.balls ?? 0 } : null,
  };
}
type BarState = ReturnType<typeof barState>;

// The two at the crease, the striker first with the mark: name, runs,
// balls.
function BatterRows({ state, name }: { state: BarState; name: NameOf }) {
  return (
    <>
      {state.batters.map((batter) => (
        <span key={batter.playerId} className={`cv-overlay-batter ${batter.striker ? "is-striker" : ""}`.trim()}>
          <span className="cv-overlay-name">{shortName(name(batter.playerId))}</span>
          <b key={batter.runs} className="cv-overlay-tick">
            {batter.runs}
          </b>
          <small>{batter.balls}</small>
        </span>
      ))}
    </>
  );
}

// A red cricket ball, its stitched seam across it: the bowler's mark,
// before their name.
function BallIcon() {
  return (
    <svg className="cv-ov-ball-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#c62828" />
      <circle cx="12" cy="12" r="11" fill="none" stroke="#8e1414" strokeWidth="1.2" />
      <circle cx="8.3" cy="7.6" r="3.6" fill="#fff" opacity="0.22" />
      <g transform="rotate(-32 12 12)" fill="none" strokeLinecap="round">
        <path d="M1.6 10.2 Q12 13.2 22.4 10.2" stroke="#f6e7c8" strokeWidth="1" />
        <path d="M1.6 13.8 Q12 16.8 22.4 13.8" stroke="#f6e7c8" strokeWidth="1" />
        <path d="M2.4 12 Q12 15 21.6 12" stroke="#fff" strokeWidth="1.3" strokeDasharray="0.9 1.3" />
      </g>
    </svg>
  );
}

// The bowler: the ball and their name, wickets-runs, overs.
function BowlerRow({ state, name }: { state: BarState; name: NameOf }) {
  const { bowler } = state;
  if (!bowler) return null;
  return (
    <span key={bowler.playerId} className="cv-overlay-bowler">
      <span className="cv-overlay-name">
        <BallIcon />
        {shortName(name(bowler.playerId))}
      </span>
      <b>
        {bowler.wickets}-{bowler.runs}
      </b>
      <small>{bowler.overs}</small>
    </span>
  );
}

// This over: its balls, then a ring for each to come.
function OverChips({ state }: { state: BarState }) {
  return (
    <span className="cv-overlay-over" aria-label="This over">
      {state.overBalls.map((ball, i) => (
        <BallChip key={`${state.overNumber}-${i}`} ball={ball} />
      ))}
      {Array.from({ length: state.toCome }, (_, i) => (
        <span key={`to-come-${i}`} className="cv-ov-ball is-empty"></span>
      ))}
    </span>
  );
}

// The line under (or beside) the score: the result, FREE HIT, the chase
// ("Need 30 off 70 · RRR 2.57") or the run rate.
function stateLine(match: CricketMatch, state: BarState, options: OverlayOptions) {
  if (state.over) return { kind: "result", text: match.resultText ?? "Match over" } as const;
  if (state.freeHit) return { kind: "freehit", text: "Free hit" } as const;
  if (!options.rate) return null;
  const { chase } = state;
  const text = chase ? (
    <>
      Need <b>{Math.max(chase.need, 0)}</b> off <b>{chase.ballsLeft}</b>
      {chase.ballsLeft > 0 && <> · RRR {chase.requiredRate}</>}
    </>
  ) : (
    <>
      Run rate <b>{state.crr}</b>
    </>
  );
  return { kind: "rate", text } as const;
}

// Win chances, under the bar while a chase is on.
function OddsBar({ match, state, options }: { match: CricketMatch; state: BarState; options: OverlayOptions }) {
  const { odds } = state;
  if (!options.odds || !odds) return null;
  return (
    <div className="cv-overlay-odds">
      <span style={{ width: `${odds.percent}%` }}>
        {match.teams[odds.chasing].name} {odds.percent}%
      </span>
      <span style={{ width: `${100 - odds.percent}%` }}>
        {100 - odds.percent}% {match.teams[1 - odds.chasing].name}
      </span>
    </div>
  );
}

function partnershipTab({ state, options }: { state: BarState; options: OverlayOptions }) {
  const { stand } = state;
  if (!options.stand || !stand?.unbroken || state.over) return undefined;
  return (
    <div className="cv-overlay-tab">
      Partnership <b>{stand.runs}</b> <small>({stand.balls})</small>
    </div>
  );
}

type ShownMoment = { moment: OverlayMoment; leaving: boolean };
type BarProps = ScreenProps & {
  card?: ReactNode;
  moment?: ShownMoment | null;
  players?: PublicPlayer[];
};

// The graphic playing, as a style draws it: a FOUR or SIX across the whole
// bar; a WICKET or the over's summary whole too ("full"), except in the
// broadcast bar, which opens it out of the score pill in two halves.
function momentParts(moment: ShownMoment | null | undefined, name: NameOf, players: PublicPlayer[] | undefined) {
  const wide = moment && (moment.moment.kind === "four" || moment.moment.kind === "six");
  const at = (part: "wide" | "full" | "left" | "right") =>
    moment ? (
      <BarMoment key={`${moment.moment.key}-${part}`} {...moment} part={part} name={name} players={players} />
    ) : null;
  return {
    whole: moment ? at(wide ? "wide" : "full") : null,
    wide: wide ? at("wide") : null,
    left: moment && !wide ? at("left") : null,
    right: moment && !wide ? at("right") : null,
  };
}

// The score bar, in the style picked in Go live.
function ScoreBar(props: BarProps) {
  switch (props.options.style) {
    case "ticker":
      return <TickerBar {...props} />;
    case "corner":
      return <CornerBar {...props} />;
    case "slim":
      return <SlimBar {...props} />;
    default:
      return <BroadcastBar {...props} />;
  }
}

// Broadcast: the batting side's badge and its two batters one below the
// other; in the middle, standing proud, the score pill — "TIG v LIO 24-1 PP
// 1.4" over the run rate or the chase; then the bowler over this over's
// balls and the bowling side's badge. A WICKET or the over's summary opens
// out of the pill to either side, leaving the score in sight.
function BroadcastBar({ card, moment, players, ...props }: BarProps) {
  const { match, name, options } = props;
  const state = barState(match);
  const { summary, team, other, over } = state;
  const line = stateLine(match, state, options);
  const parts = momentParts(moment, name, players);

  return (
    <BarFrame {...props} card={card} aside={partnershipTab({ state, options })}>
      <div className="cv-overlay-bar">
        <div className="cv-overlay-side is-left">
          <TeamBadge team={team} />
          {options.players && !over ? (
            <div className="cv-overlay-batters">
              <BatterRows state={state} name={name} />
            </div>
          ) : (
            <span className="cv-overlay-teamname">{team.name}</span>
          )}
          {parts.left}
        </div>

        <div className="cv-overlay-mid">
          <div className="cv-overlay-mid-top">
            <span className="cv-overlay-vs">{teamCode(other.name)} v</span>
            <span className="cv-overlay-score">
              <span className="cv-overlay-team">{teamCode(team.name)}</span>
              {/* Keyed by the score, so each change plays its bump. */}
              <strong key={`${summary.runs}-${summary.wickets}`} className="cv-overlay-runs">
                {summary.runs}-{summary.wickets}
              </strong>
            </span>
            {state.powerplay && <span className="cv-overlay-pp">PP</span>}
            <span className="cv-overlay-overs">{summary.overs}</span>
          </div>
          {line && <div className={`cv-overlay-mid-line is-${line.kind}`}>{line.text}</div>}
        </div>

        <div className="cv-overlay-side is-right">
          {!over && ((options.players && state.bowler) || options.over) ? (
            <div className="cv-overlay-bowling">
              {options.players && <BowlerRow state={state} name={name} />}
              {options.over && <OverChips state={state} />}
            </div>
          ) : (
            <span className="cv-overlay-teamname">
              {other.name}
              {state.otherInnings && <b> {scoreOf(state.otherInnings, state.perOver).text}</b>}
            </span>
          )}
          <TeamBadge team={other} />
          {parts.right}
        </div>

        {parts.wide}
      </div>
      <OddsBar match={match} state={state} options={options} />
    </BarFrame>
  );
}

// What the ticker runs: the partnership (unless the middle panel has it),
// the last wicket, the extras, the win chances and the toss — as the Go live
// switches allow. Once the match is over (the result is in
// the bar), each innings' score and the toss.
function tickerItems(
  match: CricketMatch,
  state: BarState,
  options: OverlayOptions,
  name: NameOf,
  standShown: boolean,
): ReactNode[] {
  const toss = tossLine(match);
  if (state.over) {
    const scores = match.innings
      .filter((inn) => inn.balls.length > 0)
      .map((inn) => {
        const score = inningsSummary(inn, state.perOver);
        return (
          <>
            {match.teams[inn.battingTeam].name}{" "}
            <b>
              {score.runs}-{score.wickets}
            </b>{" "}
            ({score.overs} ov)
          </>
        );
      });
    return toss ? [...scores, toss] : scores;
  }
  const items: ReactNode[] = [];
  const { stand, lastWicket } = state;
  if (state.freeHit) items.push(<b>Free hit</b>);
  if (options.stand && stand?.unbroken && !standShown) {
    items.push(
      <>
        Partnership <b>{stand.runs}</b> ({stand.balls})
      </>,
    );
  }
  if (options.players && lastWicket) {
    items.push(
      <>
        Last wicket <b>{shortName(name(lastWicket.playerId))}</b> {lastWicket.runs} ({lastWicket.balls}) ·{" "}
        {lastWicket.score}-{lastWicket.wicket} in {lastWicket.overs} ov
      </>,
    );
  }
  items.push(
    <>
      Extras <b>{state.summary.extras.total}</b>
    </>,
  );
  if (options.odds && state.odds) {
    items.push(
      <>
        Win chance {match.teams[state.odds.chasing].name} <b>{state.odds.percent}%</b>
      </>,
    );
  }
  if (toss) items.push(toss);
  return items;
}

// The ticker's middle, between the batters and the bowler: what matters
// most now. In a chase the runs needed off the balls left, over the target
// and the rate needed; before it the projected score, over the partnership
// (the run rate is under the overs). `stand`: the partnership is here, so
// the running line leaves it out.
function keyInfo(state: BarState, options: OverlayOptions) {
  if (state.over) return null;
  const { chase, stand } = state;
  if (chase) {
    if (!options.rate) return null;
    return {
      main: (
        <>
          Need <b>{Math.max(chase.need, 0)}</b> off <b>{chase.ballsLeft}</b>
        </>
      ),
      sub: (
        <>
          Target <b>{chase.target}</b>
          {chase.ballsLeft > 0 && (
            <>
              {" · "}RRR <b>{chase.requiredRate}</b>
            </>
          )}
        </>
      ),
      stand: false,
    };
  }
  const standLine =
    options.stand && stand?.unbroken ? (
      <>
        Partnership <b>{stand.runs}</b> ({stand.balls})
      </>
    ) : null;
  const projected =
    options.rate && state.projected !== null ? (
      <>
        Projected <b>{state.projected}</b>
      </>
    ) : null;
  const main = projected ?? standLine;
  if (!main) return null;
  return { main, sub: projected ? standLine : null, stand: standLine !== null };
}

// Ticker: full width on two levels — the side and score against the other
// side, the batters, the chase or the rate, the bowler and this over; under
// them the match's stage, and a line of details running across. Its
// graphics take the bar beside the score, never the score itself.
function TickerBar({ card, moment, players, ...props }: BarProps) {
  const { match, name, options } = props;
  const state = barState(match);
  const { summary, team, other, over } = state;
  const info = keyInfo(state, options);
  const items = tickerItems(match, state, options, name, info?.stand ?? false);
  const parts = momentParts(moment, name, players);
  const stage = options.title ? stageName(match) : null;

  return (
    <BarFrame {...props} card={card}>
      <div className="cv-overlay-stack">
        <div className={`cv-overlay-bar ${info ? "has-info" : ""}`.trim()}>
          <div className="cv-overlay-score">
            <TeamBadge team={team} />
            <span className="cv-overlay-team">
              <span className="cv-overlay-team-name">{team.name}</span>
              <small>
                <span className="cv-overlay-v">v</span> {other.name}
              </small>
            </span>
            <strong key={`${summary.runs}-${summary.wickets}`} className="cv-overlay-runs">
              {summary.runs}-{summary.wickets}
            </strong>
            <span className="cv-overlay-overs">
              <span>
                {summary.overs}
                <small>{state.limit && `/${state.limit}`} ov</small>
              </span>
              {options.rate && !over && <span className="cv-overlay-crr">CRR {state.crr}</span>}
            </span>
            {state.powerplay && <span className="cv-overlay-pp">PP</span>}
          </div>
          {/* The graphics play here, the score left in sight. */}
          <div className="cv-overlay-rest">
            {over ? (
              <div className="cv-overlay-result">{match.resultText ?? "Match over"}</div>
            ) : (
              <>
                {options.players && (
                  <div className="cv-overlay-batters">
                    <BatterRows state={state} name={name} />
                  </div>
                )}
                {info && (
                  <div className="cv-overlay-keyinfo">
                    <span className="cv-overlay-keyinfo-main">{info.main}</span>
                    {info.sub && <span className="cv-overlay-keyinfo-sub">{info.sub}</span>}
                  </div>
                )}
                {((options.players && state.bowler) || options.over) && (
                  <div className="cv-overlay-bowling">
                    {options.players && <BowlerRow state={state} name={name} />}
                    {options.over && <OverChips state={state} />}
                  </div>
                )}
                {state.freeHit && <div className="cv-overlay-flag">Free hit</div>}
              </>
            )}
            {parts.whole}
          </div>
        </div>
        {items.length > 0 && (
          <div className="cv-overlay-ticker">
            {stage && <span className="cv-overlay-ticker-cap">{stage}</span>}
            <div className="cv-overlay-ticker-window">
              <div
                className="cv-overlay-ticker-track"
                style={
                  {
                    "--ticker-s": `${Math.max(items.length * 7, 24)}s`,
                  } as CSSProperties
                }
              >
                {[0, 1].map((copy) => (
                  <span key={copy} className="cv-overlay-ticker-run" aria-hidden={copy === 1 || undefined}>
                    {items.map((item, i) => (
                      <span key={i}>{item}</span>
                    ))}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </BarFrame>
  );
}

// Corner: a compact box in the corner — the side and its score over the
// batters, the bowler and this over, and the rate or the chase with the
// partnership at its foot.
function CornerBar({ card, moment, players, ...props }: BarProps) {
  const { match, name, options } = props;
  const state = barState(match);
  const { summary, team, other, over, stand } = state;
  const line = stateLine(match, state, options);
  const parts = momentParts(moment, name, players);
  const showStand = options.stand && stand?.unbroken && !over;

  return (
    <BarFrame {...props} card={card}>
      <div className="cv-overlay-bar">
        <div className="cv-overlay-score">
          <TeamBadge team={team} />
          <span className="cv-overlay-team">
            {team.name}
            <small>v {other.name}</small>
          </span>
          <span className="cv-overlay-total">
            <strong key={`${summary.runs}-${summary.wickets}`} className="cv-overlay-runs">
              {summary.runs}-{summary.wickets}
            </strong>
            <small>
              {state.powerplay && <span className="cv-overlay-pp">PP</span>} {summary.overs} ov
            </small>
          </span>
        </div>
        {!over && options.players && state.batters.length > 0 && (
          <div className="cv-overlay-batters">
            <BatterRows state={state} name={name} />
          </div>
        )}
        {!over && ((options.players && state.bowler) || options.over) && (
          <div className="cv-overlay-bowling">
            {options.players && <BowlerRow state={state} name={name} />}
            {options.over && <OverChips state={state} />}
          </div>
        )}
        {(line || showStand) && (
          <div className={`cv-overlay-foot ${line ? `is-${line.kind}` : ""}`.trim()}>
            {line && <span className="cv-overlay-foot-line">{line.text}</span>}
            {showStand && (
              <span>
                Partnership <b>{stand.runs}</b> ({stand.balls})
              </span>
            )}
          </div>
        )}
        {parts.whole}
      </div>
      <OddsBar match={match} state={state} options={options} />
    </BarFrame>
  );
}

// Slim: one light line — the score, the batters side by side, the bowler,
// this over, and the rate or the chase.
function SlimBar({ card, moment, players, ...props }: BarProps) {
  const { match, name, options } = props;
  const state = barState(match);
  const { summary, team, over } = state;
  const line = stateLine(match, state, options);
  const parts = momentParts(moment, name, players);

  return (
    <BarFrame {...props} card={card} aside={partnershipTab({ state, options })}>
      <div className="cv-overlay-bar">
        <div className="cv-overlay-score">
          <span className="cv-overlay-team">{teamCode(team.name)}</span>
          <strong key={`${summary.runs}-${summary.wickets}`} className="cv-overlay-runs">
            {summary.runs}-{summary.wickets}
          </strong>
          <small>{summary.overs}</small>
          {state.powerplay && <span className="cv-overlay-pp">PP</span>}
        </div>
        {!over && options.players && state.batters.length > 0 && (
          <div className="cv-overlay-batters">
            <BatterRows state={state} name={name} />
          </div>
        )}
        {!over && options.players && state.bowler && (
          <div className="cv-overlay-bowling">
            <BowlerRow state={state} name={name} />
          </div>
        )}
        {!over && options.over && <OverChips state={state} />}
        {line && <div className={`cv-overlay-line is-${line.kind}`}>{line.text}</div>}
        {parts.whole}
      </div>
      <OddsBar match={match} state={state} options={options} />
    </BarFrame>
  );
}

// ===== The score bar's graphics =====

// "Kuldeep Yadav" → "KY": a face for someone without a photo.
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("") || "?";

// A player's face in a graphic: their photo, or their initials on their
// colour.
function MomentFace({ player, name }: { player: PublicPlayer | undefined; name: string }) {
  const [broken, setBroken] = useState(false);
  if (player?.photoUrl && !broken) {
    return <img className="cv-ov-moment-face" src={player.photoUrl} alt="" onError={() => setBroken(true)} />;
  }
  return (
    <span className="cv-ov-moment-face is-initials" style={{ background: avatarColorFor(name) }}>
      {initialsOf(name)}
    </span>
  );
}

// WICKET or the over's summary across the bar ("full"), as on TV. WICKET:
// the word flashing in its block, the batter's face, name and how they went,
// their runs large, then their 4s, 6s and strike rate one by one. The over:
// its number in the block, its balls popping in, its runs large (or MAIDEN),
// then the bowler's face, name and figures.
function FullMoment({
  moment,
  name,
  players,
}: {
  moment: OverlayMoment;
  name: NameOf;
  players: PublicPlayer[] | undefined;
}) {
  const playerOf = (id: number) => players?.find((p) => p.id === id);
  if (moment.kind === "four" || moment.kind === "six") return null;
  if (moment.kind === "wicket") {
    return (
      <>
        <span className="cv-ov-moment-shine" aria-hidden="true"></span>
        <strong className="cv-ov-moment-word">WICKET</strong>
        <span className="cv-ov-moment-player">
          <MomentFace player={playerOf(moment.playerId)} name={name(moment.playerId)} />
          <span className="cv-ov-moment-who">
            <span className="cv-ov-moment-name">{name(moment.playerId)}</span>
            <span className="cv-ov-moment-how">{dismissalText(moment.ball, name)}</span>
          </span>
        </span>
        <span className="cv-ov-moment-runs">
          {moment.runs}
          <small>({moment.balls})</small>
        </span>
        <span className="cv-ov-moment-stats">
          <span>
            <small>4s</small>
            <b>{moment.fours}</b>
          </span>
          <span>
            <small>6s</small>
            <b>{moment.sixes}</b>
          </span>
          <span>
            <small>SR</small>
            <b>{strikeRate(moment.runs, moment.balls)}</b>
          </span>
        </span>
      </>
    );
  }
  const maiden = moment.runs === 0 && moment.balls.every((ball) => ball.extras === 0);
  return (
    <>
      <span className="cv-ov-moment-shine" aria-hidden="true"></span>
      <strong className="cv-ov-moment-word">
        <small>End of over</small>
        {moment.number}
      </strong>
      <span className="cv-ov-moment-balls">
        {moment.balls.map((ball, i) => (
          <BallChip key={i} ball={ball} index={i} />
        ))}
      </span>
      <span className="cv-ov-moment-total">
        {maiden ? (
          <b className="is-maiden">Maiden</b>
        ) : (
          <>
            <b>{moment.runs}</b>
            <small>{moment.runs === 1 ? "run" : "runs"}</small>
          </>
        )}
        {moment.wickets > 0 && (
          <em>
            {moment.wickets} {moment.wickets === 1 ? "wkt" : "wkts"}
          </em>
        )}
      </span>
      {moment.figures && (
        <span className="cv-ov-moment-player is-bowler">
          <MomentFace player={playerOf(moment.bowlerId)} name={name(moment.bowlerId)} />
          <span className="cv-ov-moment-who">
            <span className="cv-ov-moment-name">
              <BallIcon />
              {shortName(name(moment.bowlerId))}
            </span>
            <span className="cv-ov-moment-figs">{moment.figures}</span>
          </span>
        </span>
      )}
    </>
  );
}

// What takes over the bar for a moment, as on TV. FOUR or SIX: the word
// alone across the whole bar (`part` "wide"). WICKET and the over's summary:
// across the bar ("full", FullMoment), or opening out of the broadcast bar's
// score pill in two halves ("left", "right"). Wipes in, holds (MOMENT_MS),
// wipes off as `leaving`.
function BarMoment({
  moment,
  leaving,
  part,
  name,
  players,
}: ShownMoment & {
  part: "wide" | "full" | "left" | "right";
  name: NameOf;
  players: PublicPlayer[] | undefined;
}) {
  const classes = `cv-ov-moment is-${moment.kind} is-${part} ${leaving ? "is-leaving" : ""}`.trim();
  const status = part === "right" ? {} : ({ role: "status", "aria-live": "polite" } as const);

  if (moment.kind === "four" || moment.kind === "six") {
    return (
      <div className={classes} {...status}>
        <span className="cv-ov-moment-stripes" aria-hidden="true"></span>
        <span className="cv-ov-moment-shine" aria-hidden="true"></span>
        <strong className="cv-ov-moment-word">{moment.kind === "six" ? "SIX" : "FOUR"}</strong>
      </div>
    );
  }
  if (part === "full") {
    return (
      <div className={classes} {...status}>
        <FullMoment moment={moment} name={name} players={players} />
      </div>
    );
  }

  let left: ReactNode;
  let right: ReactNode;
  if (moment.kind === "wicket") {
    left = (
      <>
        <strong className="cv-ov-moment-word">WICKET</strong>
        <span className="cv-ov-moment-who">
          <span className="cv-ov-moment-name">{name(moment.playerId)}</span>
          <b>
            {moment.runs}
            <small> ({moment.balls})</small>
          </b>
        </span>
      </>
    );
    right = (
      <span className="cv-ov-moment-col">
        <span className="cv-ov-moment-how">{dismissalText(moment.ball, name)}</span>
        <span className="cv-ov-moment-meta">
          <span>
            4s <b>{moment.fours}</b>
          </span>
          <span>
            6s <b>{moment.sixes}</b>
          </span>
          <span>
            SR <b>{strikeRate(moment.runs, moment.balls)}</b>
          </span>
        </span>
      </span>
    );
  } else {
    const maiden = moment.runs === 0 && moment.balls.every((ball) => ball.extras === 0);
    left = (
      <>
        <span className="cv-ov-moment-shine" aria-hidden="true"></span>
        <strong className="cv-ov-moment-word">
          <small>End of over</small>
          {moment.number}
        </strong>
        <span className="cv-ov-moment-tally">
          {maiden ? (
            <b>MAIDEN</b>
          ) : (
            <>
              <b>{moment.runs}</b> {moment.runs === 1 ? "run" : "runs"}
            </>
          )}
          {moment.wickets > 0 && (
            <>
              {" · "}
              <b>{moment.wickets}</b> {moment.wickets === 1 ? "wkt" : "wkts"}
            </>
          )}
        </span>
      </>
    );
    right = (
      <>
        <span className="cv-ov-moment-balls">
          {moment.balls.map((ball, i) => (
            <BallChip key={i} ball={ball} index={i} />
          ))}
        </span>
        {moment.figures && (
          <span className="cv-ov-moment-bowler">
            {shortName(name(moment.bowlerId))} <b>{moment.figures}</b>
          </span>
        )}
      </>
    );
  }
  return (
    <div className={classes} {...status}>
      {part === "left" ? left : right}
    </div>
  );
}

// ===== Player cards =====

const average = (runs: number, outs: number, digits = 1) => (outs > 0 ? (runs / outs).toFixed(digits) : "–");
const best = (line: PlayerCardLine) => `${line.highest}${line.highestNotOut ? "*" : ""}`;

// The five figures across the card: a batter's, or a bowler's.
function cardCells(kind: OverlayCard["kind"], line: PlayerCardLine): [string, string | number][] {
  if (kind === "batter") {
    return [
      ["Mat", line.matches],
      ["Runs", line.runs],
      ["Avg", average(line.runs, line.innings - line.notOuts)],
      ["SR", line.balls ? ((line.runs * 100) / line.balls).toFixed(1) : "–"],
      ["HS", line.innings ? best(line) : "–"],
    ];
  }
  return [
    ["Mat", line.matches],
    ["Wkts", line.wickets],
    ["Econ", line.legalBalls ? ((line.conceded * 6) / line.legalBalls).toFixed(2) : "–"],
    ["Avg", average(line.conceded, line.wickets)],
    ["Best", line.bowlingInnings ? `${line.bestWickets}/${line.bestRuns}` : "–"],
  ];
}

// Under "This tournament": "156 runs · 4 inns · HS 67*", or a bowler's.
function tournamentText(kind: OverlayCard["kind"], line: PlayerCardLine) {
  if (line.matches === 0) return "First match";
  if (kind === "batter") {
    return line.innings
      ? `${line.runs} runs · ${line.innings} inns · HS ${best(line)}`
      : `${line.matches} ${line.matches === 1 ? "match" : "matches"}, yet to bat`;
  }
  return line.bowlingInnings
    ? `${line.wickets} wkts · econ ${((line.conceded * 6) / Math.max(line.legalBalls, 1)).toFixed(2)} · best ${line.bestWickets}/${line.bestRuns}`
    : `${line.matches} ${line.matches === 1 ? "match" : "matches"}, yet to bowl`;
}

// The card's picture: their photo, or their initials large on the colour.
function CardPhoto({ player, name }: { player: PublicPlayer | undefined; name: string }) {
  const [broken, setBroken] = useState(false);
  if (player?.photoUrl && !broken) {
    return <img className="cv-ov-pcard-photo" src={player.photoUrl} alt="" onError={() => setBroken(true)} />;
  }
  return <span className="cv-ov-pcard-photo is-initials">{initialsOf(name)}</span>;
}

// A batter walking in, or a bowler coming on, as a portrait card: the photo
// large with who and why over its foot, then style and role, their career
// before this match, and this tournament so far.
function PlayerCard({
  match,
  card,
  name,
  player,
  figures,
  leaving,
}: {
  match: CricketMatch;
  card: OverlayCard;
  name: NameOf;
  player: PublicPlayer | undefined;
  figures: PlayerCardFigures | undefined;
  leaving: boolean;
}) {
  const innings = match.innings[card.innings];
  const batting = card.kind === "batter";
  const side = innings ? (batting ? innings.battingTeam : 1 - innings.battingTeam) : 0;
  const style = batting ? battingStyleOf(player?.battingStyle)?.label : bowlingStyleOf(player?.bowlingStyle)?.label;
  const meta = [style, roleOf(player?.role ?? null)?.label].filter(Boolean).join(" · ");
  const career = figures?.career;
  const tournament = figures?.tournament;
  const team = match.teams[side];

  return (
    <div className={`cv-ov-pcard ${leaving ? "is-leaving" : ""}`.trim()}>
      {team && (
        <div className="cv-ov-pcard-team">
          <TeamBadge team={team} className="cv-ov-pcard-team-logo" />
          <span>{team.name}</span>
        </div>
      )}
      <div className="cv-ov-pcard-box">
        <div className="cv-ov-pcard-hero">
          <CardPhoto player={player} name={name(card.playerId)} />
          <div className="cv-ov-pcard-caption">
            <span className="cv-ov-pcard-kicker">{cardKicker(match, card)}</span>
            <strong className="cv-ov-pcard-name">
              {name(card.playerId)}
              <small>{roleMarkOf(match, card.playerId)}</small>
            </strong>
          </div>
        </div>
        {(meta || career) && (
          <div className="cv-ov-pcard-body">
            {meta && <span className="cv-ov-pcard-meta">{meta}</span>}
            {career &&
              (career.matches === 0 ? (
                <p className="cv-ov-pcard-line">First match on RunMitra</p>
              ) : (
                <>
                  <em className="cv-ov-pcard-tag">Career</em>
                  <div className="cv-ov-pcard-stats">
                    {cardCells(card.kind, career).map(([label, value], i) => (
                      <span key={label} style={{ "--i": i } as CSSProperties}>
                        <b>{value}</b>
                        <small>{label}</small>
                      </span>
                    ))}
                  </div>
                </>
              ))}
            {tournament && career && career.matches > 0 && (
              <p className="cv-ov-pcard-line">
                <em className="cv-ov-pcard-tag">This tournament</em>
                <span>{tournamentText(card.kind, tournament)}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Where the match stands, under a scorecard or the summary.
function stateText(match: CricketMatch) {
  if (match.status === "completed" || match.status === "abandoned") return match.resultText ?? "Match over";
  return matchStateLine(match);
}

// ===== The scorecard =====

type CardProps = ScreenProps & { index: number; players?: PublicPlayer[] };

// Everything the scorecard shows of an innings.
function cardData(match: CricketMatch, index: number, name: NameOf) {
  const innings = match.innings[index];
  const perOver = ballsPerOverOf(match);
  const score = scoreOf(innings, perOver);
  // The innings on: its batters at the crease and bowler lit.
  const live = match.status === "live" && !innings.closed && index === match.innings.length - 1;
  const team = match.teams[innings.battingTeam];
  const batting = battingCard(innings).map((row) => {
    const atCrease = live && row.outBall === null;
    return {
      ...row,
      atCrease,
      onStrike: atCrease && row.playerId === innings.strikerId,
      how: row.outBall ? dismissalText(row.outBall, name) : atCrease ? "batting" : "not out",
    };
  });
  const batted = new Set(batting.map((row) => row.playerId));
  const bowling = bowlingCard(innings, perOver).map((row) => ({
    ...row,
    on: live && row.playerId === innings.bowlerId,
  }));
  // The best figures: most wickets, then fewest runs.
  const bowlers = [...bowling]
    .filter((row) => row.legalBalls > 0)
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs || b.legalBalls - a.legalBalls);
  const best = bowlers[0];
  const top = Math.max(0, ...batting.map((row) => row.runs));
  const { extras } = score;
  return {
    innings,
    perOver,
    score,
    live,
    team,
    batting,
    bowling,
    bestBowler: best && best.wickets > 0 ? best.playerId : null,
    topScore: top > 0 ? top : null,
    // The best performers so far: the two highest scores (fewer balls
    // first) and the two best bowling figures.
    stars: {
      batting: batting
        .filter((row) => row.runs > 0)
        .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
        .slice(0, 2),
      bowling: bowlers.slice(0, 2),
    },
    fow: fallOfWickets(innings, perOver),
    // Still to come in (or, the innings over, those who didn't).
    waiting: team.playerIds.filter((playerId) => !batted.has(playerId)),
    extras,
    // "wd 6, nb 1": only what there was.
    extrasDetail: [
      extras.wides && `wd ${extras.wides}`,
      extras.noBalls && `nb ${extras.noBalls}`,
      extras.byes && `b ${extras.byes}`,
      extras.legByes && `lb ${extras.legByes}`,
      extras.penalty && `pen ${extras.penalty}`,
    ]
      .filter(Boolean)
      .join(", "),
    runRate: rate(score.runs, score.legalBalls, perOver),
    others: match.innings
      .map((inn, i) => ({ inn, i }))
      .filter(({ inn, i }) => i !== index && inn.balls.length > 0)
      .map(({ inn, i }) => ({ i, team: match.teams[inn.battingTeam].name, score: scoreOf(inn, perOver) })),
  };
}
type CardData = ReturnType<typeof cardData>;

// The other innings and where the match stands, along the foot.
function CardFoot({ match, data }: { match: CricketMatch; data: CardData }) {
  return (
    <footer className="cv-ov-sc-foot">
      <span className="cv-ov-sc-others">
        {data.others.map(({ i, team, score }) => (
          <span key={i}>
            {team} <b>{score.text}</b> <small>({score.overs})</small>
          </span>
        ))}
      </span>
      <span className="cv-ov-sc-state">{stateText(match)}</span>
    </footer>
  );
}

// The fall of wickets, one chip each: "2-1 Girish S 1.0".
function FowStrip({ data, name }: { data: CardData; name: NameOf }) {
  if (data.fow.length === 0) return null;
  return (
    <div className="cv-ov-sc-fow">
      <span className="cv-ov-sc-label">Fall of wickets</span>
      {data.fow.map((w) => (
        <span key={w.wicket} className="cv-ov-sc-fow-chip">
          <b>
            {w.score}-{w.wicket}
          </b>{" "}
          {name(w.playerId)} <small>{w.overs}</small>
        </span>
      ))}
    </div>
  );
}

// The scorecard, as on TV: the team's badge and the score large in the band,
// the batters with their runs large and balls beside them, boundaries as
// chips, those not out (or at the crease) in the team's colour; the bowlers'
// figures with the wickets in a block; the best performers and the fall of
// wickets in strips.
function CardPanel({ match, name, tournamentName, index, players }: CardProps) {
  const data = cardData(match, index, name);
  const { score } = data;
  // A full side's card: tighter rows, to fit the frame with the best performers.
  const long = data.batting.length > 8 || data.bowling.length > 8;
  return (
    <div className={`cv-ov-panel cv-ov-sc is-broadcast ${long ? "is-long" : ""}`.trim()}>
      <header className="cv-ov-sc-head">
        <TeamBadge team={data.team} className="cv-ov-sc-badge" />
        <div className="cv-ov-sc-titles">
          <span className="cv-ov-kicker">{[tournamentName, inningsLabel(index)].filter(Boolean).join(" · ")}</span>
          <strong>{data.team.name}</strong>
        </div>
        <div className="cv-ov-sc-score">
          <strong>{score.text}</strong>
          <span>
            <b>{score.overs}</b> ov <i aria-hidden="true">·</i> RR <b>{data.runRate}</b>
          </span>
        </div>
      </header>
      <div className="cv-ov-sc-body">
        <section className="cv-ov-sc-bat">
          <div className="cv-ov-sc-row is-head">
            <span>Batting</span>
            <span />
            <span />
            <span>
              R <small>(B)</small>
            </span>
          </div>
          {data.batting.map((row) => (
            <div
              key={row.playerId}
              className={[
                "cv-ov-sc-row",
                row.atCrease && "is-in",
                row.outBall === null && "is-not-out",
                row.onStrike && "is-strike",
                row.runs === data.topScore && "is-top",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span className="cv-ov-sc-name">{name(row.playerId)}</span>
              <span className="cv-ov-sc-how">
                {row.outBall === null ? <em className="cv-ov-sc-tag">{row.how}</em> : row.how}
              </span>
              <span className="cv-ov-sc-bounds">
                {row.fours > 0 && <em>{row.fours}×4</em>}
                {row.sixes > 0 && <em className="is-six">{row.sixes}×6</em>}
              </span>
              <span className="cv-ov-sc-runs">
                <b>
                  {row.runs}
                  {row.outBall === null ? "*" : ""}
                </b>
                <small>({row.balls})</small>
              </span>
            </div>
          ))}
          <div className="cv-ov-sc-extras">
            <span>
              Extras <b>{data.extras.total}</b> {data.extrasDetail && <small>({data.extrasDetail})</small>}
            </span>
            {data.waiting.length > 0 && (
              <span className="cv-ov-sc-waiting">
                {data.live ? "Yet to bat" : "Did not bat"} <small>{data.waiting.map(name).join(", ")}</small>
              </span>
            )}
          </div>
        </section>
        <section className="cv-ov-sc-bowl">
          <div className="cv-ov-sc-row is-head">
            <span>Bowling</span>
            <span>O</span>
            <span>M</span>
            <span>R</span>
            <span>W</span>
            <span>Econ</span>
          </div>
          {data.bowling.map((row) => (
            <div
              key={row.playerId}
              className={["cv-ov-sc-row", row.on && "is-in", row.playerId === data.bestBowler && "is-top"]
                .filter(Boolean)
                .join(" ")}
            >
              <span className="cv-ov-sc-name">{name(row.playerId)}</span>
              <span>{oversText(row.legalBalls, data.perOver)}</span>
              <span>{row.maidens}</span>
              <span>{row.runs}</span>
              <span className="cv-ov-sc-wkts">
                <b className={row.wickets > 0 ? "has-wickets" : undefined}>{row.wickets}</b>
              </span>
              <span className="cv-ov-sc-econ">{rate(row.runs, row.legalBalls, data.perOver)}</span>
            </div>
          ))}
        </section>
      </div>
      <BestPerformers data={data} name={name} players={players} />
      <FowStrip data={data} name={name} />
      <CardFoot match={match} data={data} />
    </div>
  );
}

// The innings' best performers, as on an international broadcast: the two top
// scorers on the left, the two best bowlers on the right, each with their
// photo and figures large; the best of each in gold.
function BestPerformers({ data, name, players }: { data: CardData; name: NameOf; players?: PublicPlayer[] }) {
  const { batting, bowling } = data.stars;
  if (batting.length === 0 && bowling.length === 0) return null;
  const player = (playerId: number) => players?.find((p) => p.id === playerId);
  const boundaries = (fours: number, sixes: number) =>
    [fours > 0 && `${fours}×4`, sixes > 0 && `${sixes}×6`].filter(Boolean).join(" · ");
  return (
    <section className="cv-ov-sc-best">
      <span className="cv-ov-sc-label">Best performers</span>
      <div className="cv-ov-sc-stars">
        {batting.map((row, i) => (
          <div key={row.playerId} className={`cv-ov-sc-star ${i === 0 ? "is-first" : ""}`.trim()}>
            <TileFace player={player(row.playerId)} name={name(row.playerId)} />
            <span className="cv-ov-sc-star-who">
              <strong>{name(row.playerId)}</strong>
              <small>
                {[boundaries(row.fours, row.sixes), `SR ${strikeRate(row.runs, row.balls)}`].filter(Boolean).join(" · ")}
              </small>
            </span>
            <span className="cv-ov-sc-star-fig">
              <b>
                {row.runs}
                {row.outBall === null ? "*" : ""}
              </b>
              <small>{row.balls} b</small>
            </span>
          </div>
        ))}
      </div>
      <div className="cv-ov-sc-stars">
        {bowling.map((row, i) => (
          <div key={row.playerId} className={`cv-ov-sc-star ${i === 0 ? "is-first" : ""}`.trim()}>
            <TileFace player={player(row.playerId)} name={name(row.playerId)} />
            <span className="cv-ov-sc-star-who">
              <strong>{name(row.playerId)}</strong>
              <small>Econ {rate(row.runs, row.legalBalls, data.perOver)}</small>
            </span>
            <span className="cv-ov-sc-star-fig">
              <b>
                {row.wickets}-{row.runs}
              </b>
              <small>{oversText(row.legalBalls, data.perOver)} ov</small>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

// A player's photo, or their initials on their colour.
function TileFace({ player, name }: { player: PublicPlayer | undefined; name: string }) {
  const [broken, setBroken] = useState(false);
  if (player?.photoUrl && !broken) {
    return <img className="cv-ov-sc-face" src={player.photoUrl} alt="" onError={() => setBroken(true)} />;
  }
  return (
    <span className="cv-ov-sc-face is-initials" style={{ background: avatarColorFor(name) }}>
      {initialsOf(name)}
    </span>
  );
}

// The playing XIs, as on TV: the two sides face each other across the band,
// their logos at the ends; under each, a row a player, numbered, with their
// photo and the captain, vice-captain and keeper marked; the toss and the
// ground along the foot.
function TeamsPanel({ match, name, tournamentName, players }: ScreenProps & { players?: PublicPlayer[] }) {
  const player = (playerId: number) => players?.find((p) => p.id === playerId);
  const stage = matchStageLabel(match);
  // A whole squad (more than eleven): tighter rows, to fit the frame.
  const long = match.teams.some((team) => team.playerIds.length > 11);
  return (
    <div className={`cv-ov-panel cv-ov-sc is-broadcast cv-ov-xi ${long ? "is-long" : ""}`.trim()}>
      <header className="cv-ov-sc-head cv-ov-xi-head">
        {match.teams.map((team, side) => (
          <div key={side} className={`cv-ov-xi-side ${side === 1 ? "is-right" : ""}`.trim()}>
            <TeamBadge team={team} className="cv-ov-sc-badge" />
            <strong>{team.name}</strong>
          </div>
        ))}
        <div className="cv-ov-xi-mid">
          <span className="cv-ov-kicker">{[tournamentName, stage !== "Match" ? stage : null].filter(Boolean).join(" · ")}</span>
          <strong>Playing XI</strong>
        </div>
      </header>
      <div className="cv-ov-xi-body">
        {match.teams.map((team, side) =>
          team.playerIds.length > 0 ? (
            <ol key={side} className="cv-ov-xi-list">
              {team.playerIds.map((playerId, i) => {
                const captain = team.captainId === playerId;
                return (
                  <li key={playerId} className={`cv-ov-xi-row ${captain ? "is-captain" : ""}`.trim()}>
                    <span className="cv-ov-xi-num">{i + 1}</span>
                    <TileFace player={player(playerId)} name={name(playerId)} />
                    <span className="cv-ov-xi-name">{name(playerId)}</span>
                    <span className="cv-ov-xi-tags">
                      {captain && <em className="is-captain">C</em>}
                      {team.viceCaptainId === playerId && <em>VC</em>}
                      {team.keeperId === playerId && <em>WK</em>}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p key={side} className="cv-ov-xi-empty">Playing XI to come</p>
          ),
        )}
      </div>
      {(match.tossWinner !== null || match.venue) && (
        <footer className="cv-ov-sc-foot">
          <span>
            {match.tossWinner !== null && match.tossDecision && (
              <>
                <span className="cv-ov-sc-label">Toss</span> <b>{match.teams[match.tossWinner].name}</b> won and chose
                to {match.tossDecision}
              </>
            )}
          </span>
          <span className="cv-ov-sc-state">{match.venue}</span>
        </footer>
      )}
    </div>
  );
}

// The match summary, as on TV: the two sides facing each other across the
// band, the result in a strip under it; then an innings a block, the side's
// score with its top three batters, and the top three bowlers against it;
// the player of the match with their photo at the foot.
function SummaryPanel({ match, name, tournamentName, players }: ScreenProps & { players?: PublicPlayer[] }) {
  const perOver = ballsPerOverOf(match);
  const played = match.innings.map((inn, i) => ({ inn, i })).filter(({ inn }) => inn.balls.length > 0);
  const awards = match.status === "completed" ? matchAwards(match) : null;
  const potm = awards?.playerOfMatch;
  const player = (playerId: number) => players?.find((p) => p.id === playerId);
  const stage = matchStageLabel(match);
  const winner = match.status === "completed" ? match.winner : null;
  return (
    <div className="cv-ov-panel cv-ov-sc is-broadcast cv-ov-sum">
      <header className="cv-ov-sc-head cv-ov-xi-head">
        {match.teams.map((team, side) => (
          <div
            key={side}
            className={["cv-ov-xi-side", side === 1 && "is-right", winner !== null && winner !== side && "is-lost"]
              .filter(Boolean)
              .join(" ")}
          >
            <TeamBadge team={team} className="cv-ov-sc-badge" />
            <strong>{team.name}</strong>
          </div>
        ))}
        <div className="cv-ov-xi-mid">
          <span className="cv-ov-kicker">{[tournamentName, stage !== "Match" ? stage : null].filter(Boolean).join(" · ")}</span>
          <strong>Match summary</strong>
        </div>
      </header>
      <div className="cv-ov-sum-result">{stateText(match)}</div>
      <div className="cv-ov-sum-body">
        {played.map(({ inn, i }) => {
          const score = scoreOf(inn, perOver);
          const team = match.teams[inn.battingTeam];
          const batters = battingCard(inn)
            .filter((row) => row.balls > 0 || row.runs > 0)
            .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
            .slice(0, 3);
          const bowlers = bowlingCard(inn, perOver)
            .filter((row) => row.legalBalls > 0)
            .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
            .slice(0, 3);
          return (
            <section key={i} className="cv-ov-sum-inns">
              <div className="cv-ov-sum-team">
                <TeamBadge team={team} className="cv-ov-sum-badge" />
                <strong>
                  {team.name}
                  {played.length > 2 && <small> · {inningsLabel(i)}</small>}
                </strong>
                <span className="cv-ov-sum-score">
                  <b>{score.text}</b> <small>({score.overs} ov)</small>
                </span>
              </div>
              <div className="cv-ov-sum-lists">
                <ol>
                  {batters.map((row) => (
                    <li key={row.playerId}>
                      <span className="cv-ov-sum-name">{name(row.playerId)}</span>
                      <b>
                        {row.runs}
                        {row.outBall === null ? "*" : ""}
                      </b>
                      <small>({row.balls})</small>
                    </li>
                  ))}
                </ol>
                <ol>
                  {bowlers.map((row) => (
                    <li key={row.playerId}>
                      <span className="cv-ov-sum-name">{name(row.playerId)}</span>
                      <b>
                        {row.wickets}-{row.runs}
                      </b>
                      <small>({oversText(row.legalBalls, perOver)})</small>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          );
        })}
      </div>
      {potm && (
        <div className="cv-ov-sum-potm">
          <TileFace player={player(potm.playerId)} name={name(potm.playerId)} />
          <span className="cv-ov-sum-potm-who">
            <span className="cv-ov-sc-label">Player of the match</span>
            <strong>{name(potm.playerId)}</strong>
          </span>
          <span className="cv-ov-sum-potm-figs">{heroFiguresText(potm, perOver).join(" · ")}</span>
        </div>
      )}
      {match.venue && (
        <footer className="cv-ov-sc-foot">
          <span>{match.venue}</span>
          <span className="cv-ov-sc-state">{stage !== "Match" ? stage : ""}</span>
        </footer>
      )}
    </div>
  );
}

// The band across the top of a tournament's screen: its logo (or initials)
// and name over the screen's title, and a figure on the right.
function ScreenHead({
  logo,
  kicker,
  title,
  aside,
}: {
  logo: string | null;
  kicker: string;
  title: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header className="cv-ov-sc-head">
      <TeamBadge team={{ name: kicker, logoUrl: logo }} className="cv-ov-sc-badge" />
      <div className="cv-ov-sc-titles">
        <span className="cv-ov-kicker">{kicker}</span>
        <strong>{title}</strong>
      </div>
      {aside && <div className="cv-ov-sc-score">{aside}</div>}
    </header>
  );
}

// The NRR as the points table shows it: "+1.250".
const signedNrr = (nrr: number) => `${nrr >= 0 ? "+" : ""}${nrr.toFixed(3)}`;

// Two tables side by side at most: those with this match's teams in them
// first (its group), else the first two.
const MAX_TABLES = 2;

// The tournament's points table — each group's, when it's played in groups —
// with this match counted as it stands (a finished one in it). This match's
// teams are lit, a line marks the cut when some go through, and once a group's
// matches are all played its teams through get a Q and the rest an E, as in
// the app's Points Table.
// The points table, as on TV: a row a team with its logo, its record, its
// last five results and its points in a block; the two teams on now in the
// team colour, a gold line where the qualifiers end, Q and E once settled.
function TablePanel({ match, tournamentName, tournamentLogo, standings }: ScreenProps & { standings: OverlayStandings }) {
  const ours = new Set(match.teams.map((team) => team.teamIndex));
  const tables = standings.tables.filter((table) => table.rows.length > 0);
  const theirs = tables.filter((table) => table.rows.some((row) => ours.has(row.teamIndex)));
  const shown = (theirs.length > 0 ? theirs : tables).slice(0, MAX_TABLES);
  const single = shown.length === 1 ? shown[0] : null;
  const qualify = shown[0]?.qualify ?? 0;
  // Room for the form guide with one table.
  const withForm = single !== null;
  const u = (n: number) => `calc(var(--ov-u) * ${n})`;
  return (
    <div className={`cv-ov-panel cv-ov-sc is-broadcast cv-ov-pts ${shown.length > 1 ? "is-two" : ""}`.trim()}>
      <ScreenHead
        logo={tournamentLogo}
        kicker={tournamentName ?? "Tournament"}
        title={single && single.title !== "Points table" ? `Points table · ${single.title}` : "Points table"}
        aside={
          standings.total > 0 ? (
            <>
              <strong>
                {standings.played}/{standings.total}
              </strong>
              <span>matches played</span>
            </>
          ) : undefined
        }
      />
      <div className="cv-ov-pts-body">
        {shown.map((table) => {
          const tied = table.rows.some((row) => row.tied > 0);
          const noResult = table.rows.some((row) => row.noResult > 0);
          const cut = table.qualify ?? 0;
          const counts = 3 + (tied ? 1 : 0) + (noResult ? 1 : 0);
          const columns = [
            u(2.2),
            "minmax(0, 1fr)",
            ...Array(counts).fill(u(shown.length > 1 ? 2.6 : 3.4)),
            u(shown.length > 1 ? 5 : 6),
            ...(withForm ? [u(10.5)] : []),
            u(shown.length > 1 ? 3.8 : 4.6),
          ].join(" ");
          return (
            <section key={table.title} style={{ "--pts-cols": columns } as CSSProperties}>
              {shown.length > 1 && <h3 className="cv-ov-sc-label">{table.title}</h3>}
              <div className="cv-ov-pts-row is-head">
                <span>#</span>
                <span>Team</span>
                <span>P</span>
                <span>W</span>
                <span>L</span>
                {tied && <span>T</span>}
                {noResult && <span>NR</span>}
                <span>NRR</span>
                {withForm && <span>Form</span>}
                <span>Pts</span>
              </div>
              {table.rows.map((row, index) => {
                const settled = table.settled && cut > 0;
                const classes = [
                  "cv-ov-pts-row",
                  ours.has(row.teamIndex) && "is-in",
                  cut > 0 && index === cut - 1 && index < table.rows.length - 1 && "is-cut",
                  cut > 0 && index < cut && "is-through",
                ];
                return (
                  <div key={row.teamIndex} className={classes.filter(Boolean).join(" ")}>
                    <span className="cv-ov-pts-rank">{index + 1}</span>
                    <span className="cv-ov-pts-team">
                      <TeamBadge
                        team={{ name: row.name, logoUrl: standings.logos[row.teamIndex] ?? null }}
                        className="cv-ov-pts-badge"
                      />
                      <b>{row.name}</b>
                      {settled && <em className={index < cut ? "is-q" : "is-e"}>{index < cut ? "Q" : "E"}</em>}
                    </span>
                    <span>{row.played}</span>
                    <span>{row.won}</span>
                    <span>{row.lost}</span>
                    {tied && <span>{row.tied}</span>}
                    {noResult && <span>{row.noResult}</span>}
                    <span>{signedNrr(row.nrr)}</span>
                    {withForm && (
                      <span className="cv-ov-pts-form">
                        {(standings.form.get(row.teamIndex) ?? []).map((result, i) => (
                          <i key={i} className={`is-${result.toLowerCase()}`}>
                            {result}
                          </i>
                        ))}
                      </span>
                    )}
                    <span className="cv-ov-pts-pts">{row.points}</span>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
      {qualify > 0 && (
        <footer className="cv-ov-sc-foot">
          <span>
            Top <b>{qualify}</b> go through
          </span>
          <span className="cv-ov-sc-state">
            {shown.some((table) => table.settled) ? "Q qualified · E eliminated" : ""}
          </span>
        </footer>
      )}
    </div>
  );
}

// A leaderboard's figure, its unit, and the line under the leader's name.
function boardFigures(board: OverlayBoard, s: OverlayBoard["rows"][number]) {
  switch (board.key) {
    case "runs":
      return {
        value: String(s.runs),
        unit: "runs",
        detail: `${s.innings} inns · avg ${battingAverage(s)} · SR ${strikeRate(s.runs, s.ballsFaced)}`,
      };
    case "wickets":
      return { value: String(s.wickets), unit: "wkts", detail: `best ${bestBowling(s)} · econ ${rate(s.runsConceded, s.ballsBowled)}` };
    case "mvp":
      return { value: points(s.impact), unit: "pts", detail: `${s.runs} runs · ${s.wickets} wkts` };
  }
}

// The leaderboard, as on TV: a column a board (most runs, most wickets, the
// MVP), its leader large with their photo, the next nine under them.
function LeadersPanel({
  name,
  tournamentName,
  tournamentLogo,
  standings,
  players,
}: ScreenProps & { standings: OverlayStandings; players?: PublicPlayer[] }) {
  // The tournament's players (any team's), else the match's.
  const everyone = standings.players.length > 0 ? standings.players : (players ?? []);
  const player = (playerId: number) => everyone.find((p) => p.id === playerId);
  const nameOf = (playerId: number) => player(playerId)?.name ?? name(playerId);
  const boards = standings.boards.filter((board) => board.rows.length > 0);
  const finished = standings.matches.filter(isFinished).length;
  return (
    <div className="cv-ov-panel cv-ov-sc is-broadcast cv-ov-lead">
      <ScreenHead
        logo={tournamentLogo}
        kicker={tournamentName ?? "Tournament"}
        title="Leaderboard"
        aside={
          <>
            <strong>{finished}</strong>
            <span>{finished === 1 ? "match" : "matches"} played</span>
          </>
        }
      />
      <div className="cv-ov-lead-body" style={{ gridTemplateColumns: `repeat(${boards.length}, minmax(0, 1fr))` }}>
        {boards.map((board) => {
          const [first, ...rest] = board.rows;
          const top = boardFigures(board, first);
          return (
            <section key={board.key} className="cv-ov-lead-board">
              <span className="cv-ov-sc-label">{board.title}</span>
              <div className="cv-ov-lead-top">
                <TileFace player={player(first.playerId)} name={nameOf(first.playerId)} />
                <span className="cv-ov-lead-who">
                  <strong>{nameOf(first.playerId)}</strong>
                  <small>{top.detail}</small>
                </span>
                <span className="cv-ov-lead-value">
                  <b>{top.value}</b>
                  <small>{top.unit}</small>
                </span>
              </div>
              <ol className="cv-ov-lead-rest">
                {rest.map((row, i) => (
                  <li key={row.playerId}>
                    <span className="cv-ov-lead-rank">{i + 2}</span>
                    <TileFace player={player(row.playerId)} name={nameOf(row.playerId)} />
                    <span className="cv-ov-lead-name">{nameOf(row.playerId)}</span>
                    <b>{boardFigures(board, row).value}</b>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// "Takki Boys won by 6 wickets" → "Won by 6 wickets": the winner's row in a
// bracket card is marked already.
function marginOf(resultText: string | null, winnerName: string | null) {
  if (!resultText) return "Result";
  if (winnerName && resultText.startsWith(`${winnerName} `)) {
    const rest = resultText.slice(winnerName.length + 1);
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  return resultText;
}

const shortDate = (value: string | null) =>
  value ? new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Date to come";

// The bracket's widest and tallest, in --ov-u: it's scaled down to fit.
const BRACKET_ROOM = { w: 64, h: 34 };

// The knockouts, as on TV: each knockout match a card, joined to the match
// its winner (solid) or loser (dashed) goes on to; the teams (or where
// they'll come from), the scores, the winner in gold; the match on now in
// the team colour; the champions, once crowned, at the end.
function BracketPanel({ match, tournamentName, tournamentLogo, standings }: ScreenProps & { standings: OverlayStandings }) {
  const knockouts = standings.knockouts!;
  const { phase, resolve, champion } = knockouts;
  const { tournament, matches } = standings;
  const format = tournament.format!;
  const teamName = (index: number) => tournament.teams[index]?.name ?? "Removed team";
  const logoOf = (index: number) => tournament.teams[index]?.logoUrl ?? null;
  const { position, feeders, width, height } = bracketLayout(phase);
  const room = champion !== null ? BRACKET_ROOM.w : BRACKET_ROOM.w + 18;
  const scale = Math.min(1, room / width, BRACKET_ROOM.h / height);
  const { w, h, colGap, head, row } = BRACKET_CARD;
  const u = (n: number) => `calc(var(--ov-u) * ${n * scale})`;

  const lines = phase.slots.flatMap((slot) =>
    feeders(slot).map((source) => {
      const from = position(phase.slots.find((s) => s.code === source.slot)!);
      const to = position(slot);
      const x1 = from.x + w;
      const y1 = from.y + head + row;
      const y2 = to.y + head + row * (source === slot.home ? 0.5 : 1.5);
      const mx = to.x - colGap / 2;
      return { key: `${source.slot}-${slot.code}`, d: `M${x1} ${y1} H${mx} V${y2} H${to.x}`, loser: source.from === "loser" };
    }),
  );

  return (
    <div className="cv-ov-panel cv-ov-sc is-broadcast cv-ov-ko">
      <ScreenHead
        logo={tournamentLogo}
        kicker={[tournamentName, phase.name].filter(Boolean).join(" · ")}
        title="Knockouts"
        aside={
          <>
            <strong>{phase.slots.filter((slot) => slotMatch(slot.code, matches)?.status === "completed").length}/{phase.slots.length}</strong>
            <span>played</span>
          </>
        }
      />
      <div className="cv-ov-ko-body">
        <div className="cv-ov-ko-chart" style={{ width: u(width), height: u(height), "--ko-s": scale } as CSSProperties}>
          <svg className="cv-ov-ko-lines" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
            {lines.map((line) => (
              <path key={line.key} d={line.d} className={line.loser ? "is-loser" : undefined} />
            ))}
          </svg>
          {phase.slots.map((slot) => {
            const { x, y } = position(slot);
            const played = slotMatch(slot.code, matches);
            const ready = !played && slotFixture(phase, slot, resolve) !== null;
            const sides = played
              ? played.teams.map((team, index) => ({
                  name: team.name,
                  logo: logoOf(team.teamIndex),
                  known: true,
                  score: teamScore(played, index),
                  won: played.status === "completed" && played.winner === index,
                  lost: played.status === "completed" && played.winner === 1 - index,
                }))
              : [slot.home, slot.away].map((source) => {
                  const index = resolve(source);
                  return {
                    name: index === null ? sourceLabel(format, source, teamName) : teamName(index),
                    logo: index === null ? null : logoOf(index),
                    known: index !== null,
                    score: null,
                    won: false,
                    lost: false,
                  };
                });
            const status = !played
              ? ready
                ? "Teams set"
                : "To come"
              : played.status === "live"
                ? "Live"
                : played.status === "scheduled"
                  ? shortDate(played.scheduledAt)
                  : played.status === "abandoned"
                    ? "No result"
                    : marginOf(played.resultText, played.winner !== null ? played.teams[played.winner].name : null);
            const classes = [
              "cv-ov-ko-card",
              slot.stage === "final" && "is-final",
              played?.status === "live" && "is-live",
              played?.id === match.id && "is-on",
            ];
            return (
              <div
                key={slot.code}
                className={classes.filter(Boolean).join(" ")}
                style={{ left: u(x), top: u(y), width: u(w), height: u(h) }}
              >
                <span className="cv-ov-ko-head">
                  <strong>{slot.label}</strong>
                  <span>{status}</span>
                </span>
                {sides.map((side, index) => (
                  <span
                    key={index}
                    className={["cv-ov-ko-team", !side.known && "is-tbd", side.won && "is-won", side.lost && "is-lost"]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {side.known ? (
                      <TeamBadge team={{ name: side.name, logoUrl: side.logo }} className="cv-ov-ko-badge" />
                    ) : (
                      <span className="cv-ov-ko-badge is-tbd">?</span>
                    )}
                    <span className="cv-ov-ko-name">{side.name}</span>
                    {side.score && (
                      <span className="cv-ov-ko-score">
                        <b>{side.score.runs}</b> <small>({side.score.overs})</small>
                      </span>
                    )}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
        {champion !== null && (
          <div className="cv-ov-ko-champ">
            <span className="cv-ov-sc-label">Champions</span>
            <TeamBadge team={{ name: teamName(champion), logoUrl: logoOf(champion) }} className="cv-ov-ko-champ-badge" />
            <strong>{teamName(champion)}</strong>
          </div>
        )}
      </div>
    </div>
  );
}
