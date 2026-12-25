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
  withoutRoleMark,
} from "../admin/cricket/matches/matchUtils";
import {
  ballChipClass,
  ballLabel,
  battingCard,
  bowlingCard,
  chaseInfo,
  dismissalText,
  fallOfWickets,
  inningsPlan,
  inningsSummary,
  isFreeHitNext,
  isLegal,
  matchAwards,
  oversOf,
  oversText,
  projectedScore,
  rate,
  strikeRate,
  type NameOf,
} from "../admin/cricket/stats";
import { cardKicker, cardStillDue, freshCards, overlayCardKey, type OverlayCard } from "./overlayCards";
import { ballMark, MOMENT_MS, newMoments, type OverlayMoment } from "./overlayMoments";
import { accentStyle, type OverlayOptions } from "./overlayOptions";
import { inningsLabel, overlayShown, overlayShownKey, overlayShownOfKey } from "./overlayShown";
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
type StingShown = { id: number; kind: StingKind; phase: "in" | "hold" | "out" };

// OBS starts the replay a moment after it saves it (the instant replay
// script loading the file): the way back is timed to cover its end.
const REPLAY_LOAD_MS = 300;
// The preview's sample replay.
const DEMO_REPLAY_MS = 4000;

// Plays the logo transition: `play(kind, onCover)` runs `onCover` (the
// change) once the bands cover the screen. A new one finishes the one
// before, its change made at once.
function useSting() {
  const [sting, setSting] = useState<StingShown | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pending = useRef<(() => void) | null>(null);
  const count = useRef(0);

  useEffect(() => {
    const list = timers.current;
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
  const props = { match, name, tournamentName, options };

  // What's due on screen, and what's up: with transitions on, a change waits
  // for the logo to cover the screen. (A scorecard whose innings an undo
  // took away gives way at once.)
  const due = overlayShown(match, options);
  const dueKey = overlayShownKey(due);
  const [upKey, setUpKey] = useState(dueKey);
  if (!options.transitions && upKey !== dueKey) setUpKey(dueKey);
  const held = overlayShownOfKey(upKey);
  const shown = held.kind === "card" && !match.innings[held.index] ? due : held;
  const { sting, play } = useSting();
  const { replaying, startReplay } = useReplay(play, options.transitions);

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
function TeamBadge({ team, className = "cv-overlay-badge" }: { team: CricketMatchTeam; className?: string }) {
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
    <div className={`cv-ov-sting is-${sting.phase} is-${sting.kind}`} style={times} aria-hidden="true">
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
