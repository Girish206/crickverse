import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { useCricketMatches, useSetCricketMatchOverlay } from "../../../api/hooks/cricket/useCricketMatches";
import { useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { usePublicPlayerCards } from "../../../api/hooks/cricket/useCricketPublic";
import { useSetCricketTournamentOverlay } from "../../../api/hooks/cricket/useCricketTournaments";
import type { CricketMatch, CricketTournament } from "../../../api/types";
import { isNativeApp } from "../../../app-shell/platform";
import { onAirMatch, RESULT_HOLD_MS, STALE_FIXTURE_MS } from "../../../public/onAir";
import { overlayUrl, tournamentOverlayUrl } from "../../../public/overlayLink";
import { sampleMoment, type OverlayMoment } from "../../../public/overlayMoments";
import {
  OVERLAY_ACCENTS,
  OVERLAY_BAR_STYLES,
  OVERLAY_REPLAY_LENGTHS,
  OVERLAY_VIEWS,
  accentStyle,
  overlayQuery,
  readOverlayOptions,
  saveOverlayOptions,
  savedOverlayOptions,
  type OverlayOptions,
} from "../../../public/overlayOptions";
import { OverlayScreen } from "../../../public/OverlayScreen";
import { overlayShown, overlayShownLabel } from "../../../public/overlayShown";
import {
  hasKnockouts,
  hasLeaders,
  hasTable,
  overlayStandings,
  type OverlayStandings,
} from "../../../public/overlayStandings";
import { BottomSheet } from "../BottomSheet";
import type { NameOf } from "../stats";
import { formatMatchDate, useMatchPlayerNames } from "./matchUtils";
import "./goLive.css";

type Flag =
  | "title"
  | "players"
  | "over"
  | "rate"
  | "stand"
  | "odds"
  | "moments"
  | "cards"
  | "bursts"
  | "banners"
  | "transitions"
  | "autoTable"
  | "autoLeaders"
  | "autoBracket";

// The score bar's parts, then what plays over any screen.
const BAR_PARTS: { key: Flag; label: string; note: string; icon: string }[] = [
  {
    key: "title",
    label: "Tournament and stage",
    note: "The tournament's logo and name in the top corner; the stage (league, semi-final, final) and ground with the bar",
    icon: "fa-solid fa-trophy",
  },
  { key: "players", label: "Batters and bowler", note: "Who's at the crease, with runs and balls, and the bowler's figures", icon: "fa-solid fa-user-group" },
  { key: "over", label: "This over", note: "Each ball of the over as it's bowled", icon: "fa-solid fa-circle-dot" },
  { key: "rate", label: "Run rate or chase", note: "CRR, or runs needed off balls left with the required rate", icon: "fa-solid fa-gauge-high" },
  { key: "stand", label: "Partnership", note: "The current stand's runs and balls", icon: "fa-solid fa-handshake" },
  { key: "odds", label: "Win chances", note: "A bar of each side's chances while a chase is on", icon: "fa-solid fa-percent" },
];
const EXTRAS: { key: Flag; label: string; note: string; icon: string }[] = [
  {
    key: "moments",
    label: "Four, six and wicket in the bar",
    note: "FOUR, SIX and WICKET graphics in the score bar, and a summary at the end of each over, as on TV",
    icon: "fa-solid fa-tv",
  },
  {
    key: "cards",
    label: "Player cards",
    note: "Photo, style and career figures as a batter walks in or a bowler comes on",
    icon: "fa-solid fa-id-card",
  },
  { key: "banners", label: "Milestone banners", note: "Fifties, hundreds, five-fors and hat-tricks", icon: "fa-solid fa-star" },
  {
    key: "bursts",
    label: "Big bursts across the screen",
    note: "The app's full-screen four, six and out animation, over the camera",
    icon: "fa-solid fa-bolt",
  },
];
const TRANSITIONS: (typeof EXTRAS)[number] = {
  key: "transitions",
  label: "Logo transitions",
  note: "The tournament's logo and name wipe across the screen as it changes (score bar, scorecard, playing XIs, summary), and into and out of a replay",
  icon: "fa-solid fa-film",
};
// The tournament's screens Auto can take turns with after each result.
const AUTO_SCREENS: (typeof EXTRAS)[number][] = [
  { key: "autoTable", label: "Points table", note: "With each team's form, this match counted", icon: "fa-solid fa-ranking-star" },
  { key: "autoLeaders", label: "Leaderboard", note: "Most runs, most wickets and the MVP", icon: "fa-solid fa-medal" },
  { key: "autoBracket", label: "Knockouts", note: "The road to the final, and the champions once crowned", icon: "fa-solid fa-sitemap" },
];
// The screens only a tournament has.
const TOURNAMENT_ONLY = new Set(["table", "leaders", "bracket"]);
// A match outside a tournament: its screens without the tournament's, Auto
// with nothing to take turns with, and its own title and transition (the
// teams and ground; RunMitra's logo and the two teams).
const MATCH_VIEWS = OVERLAY_VIEWS.filter((view) => !TOURNAMENT_ONLY.has(view.value)).map((view) =>
  view.value === "auto"
    ? { ...view, note: "Playing XIs before the start, score bar in play, the scorecard at the innings break, result at the end" }
    : view,
);
const MATCH_TITLE: (typeof BAR_PARTS)[number] = {
  key: "title",
  label: "Teams and ground",
  note: "A line with the bar naming the match and its ground",
  icon: "fa-solid fa-location-dot",
};
const MATCH_TRANSITIONS: (typeof EXTRAS)[number] = {
  ...TRANSITIONS,
  note: "RunMitra's logo and the two teams wipe across the screen as it changes (score bar, scorecard, playing XIs, summary), and into and out of a replay",
};
// The bar's graphics, to play in the preview.
const SAMPLES: { kind: OverlayMoment["kind"]; label: string }[] = [
  { kind: "four", label: "Four" },
  { kind: "six", label: "Six" },
  { kind: "wicket", label: "Wicket" },
  { kind: "over", label: "End of over" },
];

// The player cards the preview can hold up.
const CARD_SAMPLES: { kind: "batter" | "bowler"; label: string }[] = [
  { kind: "batter", label: "Batter card" },
  { kind: "bowler", label: "Bowler card" },
];

// Waits this long after a change before sending it, so a few quick taps go
// as one.
const SEND_MS = 400;

// Sends the sheet's settings (the overlay link's query) to the match or
// tournament a moment after each change, and on closing: one at a time, the
// latest last. A running overlay follows them (OverlayPage). `saved`: what
// it holds as the sheet opens (null: never set up, so this device's choices
// go at once).
function useSendOverlay(save: (overlay: string) => Promise<unknown>, saved: string | null, query: string) {
  const sync = useRef({ sent: saved, latest: query, busy: false });
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  const send = useCallback(async () => {
    const state = sync.current;
    if (state.busy) return;
    state.busy = true;
    try {
      while (state.latest !== state.sent) {
        const overlay = state.latest;
        await saveRef.current(overlay);
        state.sent = overlay;
      }
    } catch {
      toast.error("Couldn't update the stream", { description: "Check your connection, then make the change again" });
    } finally {
      state.busy = false;
    }
  }, []);

  useEffect(() => {
    sync.current.latest = query;
    if (query === sync.current.sent) return;
    const timer = setTimeout(() => void send(), SEND_MS);
    return () => clearTimeout(timer);
  }, [query, send]);
  // Closed straight after a change: still sent.
  useEffect(() => () => void send(), [send]);
}

// The settings as the sheet opens: `saved` (a match's or tournament's own),
// or else this device's last choices.
const optionsOf = (saved: string | null | undefined) =>
  saved == null ? savedOverlayOptions() : readOverlayOptions(new URLSearchParams(saved));

interface GoLiveSheetProps {
  match: CricketMatch;
  nameOf: NameOf;
  tournament: CricketTournament | undefined;
  // Makes the match public from here; left out when this person can't.
  onMakePublic?: () => void;
  makingPublic?: boolean;
  onClose: () => void;
}

// Match settings' "Go live": the overlay for streaming the match (OverlayPage)
// — what it shows and how, seen in a live preview — and its link, to paste
// into OBS / Streamlabs or a phone streaming app as a browser source. Its
// settings are the match's, so a change here shows on the stream at once,
// on its own link or its tournament's.
export function GoLiveSheet({ match, nameOf, tournament, onMakePublic, makingPublic, onClose }: GoLiveSheetProps) {
  // The match's settings, set here on any phone; on a match never set up,
  // its tournament stream's, or else this device's last choices.
  const inherited = tournament?.overlay ?? null;
  const [options, setOptions] = useState<OverlayOptions>(() => {
    const opening = optionsOf(match.overlay ?? inherited);
    // A tournament's screen (a points table, say) last picked on this device
    // for one of its matches: a match outside a tournament has none, so Auto.
    return match.tournamentId === null && TOURNAMENT_ONLY.has(opening.view) ? { ...opening, view: "auto" } : opening;
  });
  useEffect(() => saveOverlayOptions(options), [options]);
  const query = overlayQuery(options).slice(1);
  // Following its tournament's stream, it's written only once changed here,
  // so until then it keeps following the tournament's.
  const [opened] = useState(query);
  const { mutateAsync } = useSetCricketMatchOverlay();
  useSendOverlay(
    (overlay) => mutateAsync({ id: match.id, overlay }),
    match.overlay ?? (inherited === null ? null : opened),
    query,
  );
  // Its tournament's points table, for the preview.
  const { data: tournamentMatches } = useCricketMatches(tournament?.id, { enabled: Boolean(tournament) });
  const standings = useMemo(
    () => (tournament && tournamentMatches ? overlayStandings(tournament, tournamentMatches, match) : null),
    [tournament, tournamentMatches, match],
  );

  return (
    <GoLiveView
      title={`${match.teams[0].name} vs ${match.teams[1].name}`}
      url={overlayUrl(match.id, options)}
      isPublic={Boolean(match.isPublic || tournament?.isPublic)}
      intro="Put the live score on your stream: the overlay follows the match ball by ball, see-through over your camera. Changes made here show on the stream as you make them."
      match={match}
      nameOf={nameOf}
      tournament={tournament}
      standings={standings}
      options={options}
      setOptions={setOptions}
      privateNote={
        <>
          The overlay is a public page, so the match must be public before it shows anything.
          {!onMakePublic && " Ask an organiser to turn on “Anyone with the link can watch” in Match settings."}
        </>
      }
      onMakePublic={onMakePublic}
      makingPublic={makingPublic}
      extra={
        tournament && (
          <p className="cricket-golive-note">
            <i className="fa-solid fa-trophy" aria-hidden="true"></i>
            <span>
              <strong>Streaming the whole tournament?</strong> Go live in the tournament's settings gives one link that
              moves from match to match by itself. What's set here is this match's own, on either link.
            </span>
          </p>
        )
      }
      scoringStep={
        <>
          Score the match in RunMitra as usual — the overlay updates by itself, and so does anything changed here, from
          any phone that scores the match. There's no need to copy the link again.
        </>
      }
      onClose={onClose}
    />
  );
}

interface TournamentGoLiveSheetProps {
  tournament: CricketTournament;
  matches: CricketMatch[];
  // Makes the tournament public from here; left out when this person can't.
  onMakePublic?: () => void;
  makingPublic?: boolean;
  onClose: () => void;
}

// A match's place on the stream, in words.
function matchLine(match: CricketMatch) {
  const ground = match.venue ? ` · ${match.venue}` : "";
  switch (match.status) {
    case "live":
      return `Live now${ground}`;
    case "scheduled":
      return `${match.scheduledAt ? formatMatchDate(match.scheduledAt) : "Not timed yet"}${ground}`;
    default:
      return match.resultText ?? (match.status === "abandoned" ? "Abandoned" : "Finished");
  }
}

// The matches to pick from: those on, the next few (not those long overdue),
// the last few results, and the one picked, in fixture order.
const UPCOMING = 6;
const RECENT = 3;
function streamChoices(matches: CricketMatch[], pinned: number | null, now: number) {
  const when = (match: CricketMatch) => match.scheduledAt ?? match.createdAt;
  const inOrder = [...matches].sort((a, b) => when(a).localeCompare(when(b)) || a.id - b.id);
  const upcoming = inOrder
    .filter(
      (match) =>
        match.status === "scheduled" &&
        (!match.scheduledAt || Date.parse(match.scheduledAt) >= now - STALE_FIXTURE_MS),
    )
    .slice(0, UPCOMING);
  const recent = inOrder
    .filter((match) => match.status === "completed" || match.status === "abandoned")
    .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt))
    .slice(0, RECENT);
  const picked = new Set([
    ...inOrder.filter((match) => match.status === "live"),
    ...upcoming,
    ...recent,
    ...inOrder.filter((match) => match.id === pinned),
  ]);
  return inOrder.filter((match) => picked.has(match));
}

const vs = (match: CricketMatch) => `${match.teams[0].name} vs ${match.teams[1].name}`;

// Tournament settings' "Go live": one overlay link for the whole tournament
// (TournamentOverlayPage), on whichever match is on and moving to the next by
// itself, so OBS is set up once for every match. Its settings are the
// tournament's, the ones each match streams with until it's given its own
// (the match's Go live); and the match it shows can be picked here, for
// when two are on at once (on different grounds).
export function TournamentGoLiveSheet({ tournament, matches, onMakePublic, makingPublic, onClose }: TournamentGoLiveSheetProps) {
  const [options, setOptions] = useState<OverlayOptions>(() => optionsOf(tournament.overlay));
  useEffect(() => saveOverlayOptions(options), [options]);
  const { mutateAsync } = useSetCricketTournamentOverlay();
  useSendOverlay(
    (overlay) => mutateAsync({ id: tournament.id, overlay }),
    tournament.overlay ?? null,
    overlayQuery(options).slice(1),
  );

  // The match on the stream: picked here, or whichever is on (worked out
  // again each minute, as the overlay does each few seconds).
  const [picked, setPicked] = useState<number | null>(tournament.overlayMatchId ?? null);
  // One since deleted: back to whichever is on, as on the stream.
  const pinned = matches.some((match) => match.id === picked) ? picked : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const onAir = onAirMatch(matches, pinned, now);
  const automatic = onAirMatch(matches, null, now);
  const nameOf = useMatchPlayerNames(onAir ?? undefined);
  const standings = useMemo(() => overlayStandings(tournament, matches, null), [tournament, matches]);
  async function pin(matchId: number | null) {
    if (matchId === pinned) return;
    const before = pinned;
    setPicked(matchId);
    try {
      await mutateAsync({ id: tournament.id, matchId });
    } catch {
      setPicked(before);
      toast.error("Couldn't change the match on the stream", { description: "Check your connection, then try again" });
    }
  }
  const holdMinutes = RESULT_HOLD_MS / 60_000;

  return (
    <GoLiveView
      title={tournament.name}
      url={tournamentOverlayUrl(tournament.id, options)}
      isPublic={Boolean(tournament.isPublic)}
      intro={`One link for the whole tournament: the overlay shows the match that's on and moves to the next by itself — the result stays up for ${holdMinutes} minutes, then the next match comes on. Changes made here show on the stream within a few seconds.`}
      match={onAir}
      nameOf={nameOf}
      tournament={tournament}
      standings={standings}
      options={options}
      setOptions={setOptions}
      privateNote={
        <>
          The overlay is a public page, so the tournament must be public before it shows anything.
          {!onMakePublic && " Ask an organiser to turn on “Anyone with the link can see it” in Tournament settings."}
        </>
      }
      onMakePublic={onMakePublic}
      makingPublic={makingPublic}
      extra={
        <>
          <h3 className="cricket-sheet-label">Match on the stream</h3>
          <div className="cricket-settings-list" role="radiogroup" aria-label="Match on the stream">
            <button
              type="button"
              className={`cricket-settings-item ${pinned === null ? "is-chosen" : ""}`.trim()}
              role="radio"
              aria-checked={pinned === null}
              onClick={() => void pin(null)}
            >
              <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>
              <span>
                <span>
                  Automatic
                  <em className="cricket-golive-tag">Recommended</em>
                </span>
                <small>
                  The live match; after it, its result for {holdMinutes} minutes, then the next match.{" "}
                  {automatic ? `Now: ${vs(automatic)}` : "No matches yet."}
                </small>
              </span>
              <i className={pinned === null ? "fa-solid fa-circle-check" : "fa-regular fa-circle"} aria-hidden="true"></i>
            </button>
            {streamChoices(matches, pinned, now).map((match) => {
              const on = pinned === match.id;
              return (
                <button
                  key={match.id}
                  type="button"
                  className={`cricket-settings-item ${on ? "is-chosen" : ""}`.trim()}
                  role="radio"
                  aria-checked={on}
                  onClick={() => void pin(match.id)}
                >
                  <i
                    className={match.status === "live" ? "fa-solid fa-tower-broadcast" : "fa-solid fa-baseball-bat-ball"}
                    aria-hidden="true"
                  ></i>
                  <span>
                    {vs(match)}
                    <small>{matchLine(match)}</small>
                  </span>
                  <i className={on ? "fa-solid fa-circle-check" : "fa-regular fa-circle"} aria-hidden="true"></i>
                </button>
              );
            })}
          </div>
          {pinned !== null && (
            <p className="cricket-golive-note">
              <i className="fa-solid fa-thumbtack" aria-hidden="true"></i>
              <span>The stream stays on this match until you pick another, or Automatic.</span>
            </p>
          )}
        </>
      }
      scoringStep={
        <>
          Score each match in RunMitra as usual. The overlay moves to the next match by itself, with no new link per
          match; a match's own Go live settings (in its Match settings) show for it here too.
        </>
      }
      onClose={onClose}
    />
  );
}

interface GoLiveViewProps {
  // What's streamed, for sharing the link.
  title: string;
  url: string;
  isPublic: boolean;
  intro: ReactNode;
  // The preview's match (null: none yet).
  match: CricketMatch | null;
  nameOf: NameOf;
  tournament: CricketTournament | undefined;
  // Its points table(s), for the preview (null outside a tournament).
  standings: OverlayStandings | null;
  options: OverlayOptions;
  setOptions: (change: (current: OverlayOptions) => OverlayOptions) => void;
  // Why nothing shows while it's private, and the way to make it public.
  privateNote: ReactNode;
  onMakePublic?: () => void;
  makingPublic?: boolean;
  // Before the settings: the tournament's match on the stream, or a match's
  // pointer to its tournament's stream.
  extra?: ReactNode;
  // The last of the steps: scoring while it's on.
  scoringStep: ReactNode;
  onClose: () => void;
}

// The sheet itself, for a match or a whole tournament: the live preview, the
// settings, and the link.
function GoLiveView({
  title,
  url,
  isPublic,
  intro,
  match,
  nameOf,
  tournament,
  standings,
  options,
  setOptions,
  privateNote,
  onMakePublic,
  makingPublic,
  extra,
  scoringStep,
  onClose,
}: GoLiveViewProps) {
  const set = <K extends keyof OverlayOptions>(key: K, value: OverlayOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }));
  const showsBar = options.view === "auto" || options.view === "bar";
  // For the preview's player card: photos and styles, and their figures.
  const { data: players } = useCricketPlayers();
  const { data: figures } = usePublicPlayerCards(match?.id ?? 0, isPublic && options.cards);
  const [demo, setDemo] = useState<OverlayMoment | null>(null);
  const [demoSting, setDemoSting] = useState<{ kind: "transition" | "replay"; at: number } | null>(null);
  const [demoCard, setDemoCard] = useState<{ kind: "batter" | "bowler"; at: number } | null>(null);
  // The tournament's screens, with every player's name and photo for the
  // leaderboard.
  const board = useMemo(() => (standings && players ? { ...standings, players } : standings), [standings, players]);
  const context = { table: hasTable(board), leaders: hasLeaders(board), bracket: hasKnockouts(board) };
  const barShown = match !== null && overlayShown(match, options, context).kind === "bar";
  // The points table, leaderboard and knockouts are a tournament's, and so
  // are its name and logo in the title and the transition.
  const views = tournament ? OVERLAY_VIEWS : MATCH_VIEWS;
  const barParts = tournament ? BAR_PARTS : BAR_PARTS.map((part) => (part.key === "title" ? MATCH_TITLE : part));
  const transitions = tournament ? TRANSITIONS : MATCH_TRANSITIONS;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Overlay link copied", { description: "Paste it into a Browser source (1920×1080) above your camera" });
    } catch {
      toast(url, { description: "Copy this link into your streaming app", duration: 15000 });
    }
  }

  async function shareLink() {
    try {
      await navigator.share({
        title: `${title}: live overlay`,
        text: "RunMitra overlay for the live stream: add it as a Browser source (1920×1080) above the camera.",
        url,
      });
    } catch {
      // Closed without sharing.
    }
  }

  const switchRow = ({ key, label, note, icon }: (typeof BAR_PARTS)[number]) => (
    <button
      key={key}
      type="button"
      className="cricket-settings-item"
      role="switch"
      aria-checked={options[key]}
      onClick={() => set(key, !options[key])}
    >
      <i className={icon} aria-hidden="true"></i>
      <span>
        {label}
        <small>{note}</small>
      </span>
      <span className={`cricket-shot-toggle-knob ${options[key] ? "is-on" : ""}`.trim()} aria-hidden="true"></span>
    </button>
  );

  return (
    <BottomSheet
      title="Go live"
      icon="fa-solid fa-tower-broadcast"
      wide
      className="cricket-golive-sheet"
      onClose={onClose}
      footer={
        <div className="cricket-golive-actions">
          <button type="button" className="cricket-sheet-submit" disabled={!isPublic} onClick={() => void copyLink()}>
            <i className="fa-solid fa-copy" aria-hidden="true"></i> Copy overlay link
          </button>
          {canShare && (
            <button type="button" className="cricket-golive-alt" disabled={!isPublic} onClick={() => void shareLink()}>
              <i className="fa-solid fa-share-nodes" aria-hidden="true"></i> Send
            </button>
          )}
          {!isNativeApp && (
            <a
              className={`cricket-golive-alt ${isPublic ? "" : "is-disabled"}`.trim()}
              href={isPublic ? url : undefined}
              aria-disabled={!isPublic}
              target="_blank"
              rel="noreferrer"
            >
              <i className="fa-solid fa-up-right-from-square" aria-hidden="true"></i> Open
            </a>
          )}
        </div>
      }
    >
      <p className="cricket-sheet-context">{intro}</p>

      {match ? (
        <div className="cricket-golive-preview">
          <OverlayScreen
            match={match}
            nameOf={nameOf}
            tournamentName={tournament?.name ?? null}
            tournamentLogo={tournament?.logoUrl ?? null}
            options={options}
            players={players}
            figures={figures}
            demo={demo}
            demoSting={demoSting}
            demoCard={demoCard}
            standings={board}
            preview
          />
          <span className="cricket-golive-preview-tag">
            <i className="fa-solid fa-eye" aria-hidden="true"></i> Preview · showing{" "}
            {overlayShownLabel(match, options, context)}
          </span>
        </div>
      ) : (
        <p className="cricket-golive-note">
          <i className="fa-solid fa-eye" aria-hidden="true"></i>
          <span>The preview shows once the tournament has a match. Its settings can be chosen now.</span>
        </p>
      )}
      {match && (
        <div className="cricket-golive-samples">
          <span>
            <i className="fa-solid fa-play" aria-hidden="true"></i> Play in the preview
          </span>
          <button
            type="button"
            disabled={options.replay === 0}
            onClick={() => setDemoSting({ kind: "replay", at: Date.now() })}
          >
            Replay
          </button>
          <button
            type="button"
            disabled={!options.transitions}
            onClick={() => setDemoSting({ kind: "transition", at: Date.now() })}
          >
            Transition
          </button>
          {barShown &&
            options.cards &&
            CARD_SAMPLES.map(({ kind, label }) => (
              <button
                key={kind}
                type="button"
                aria-pressed={(demoCard?.kind ?? "batter") === kind}
                onClick={() => setDemoCard({ kind, at: Date.now() })}
              >
                {label}
              </button>
            ))}
          {barShown &&
            options.moments &&
            SAMPLES.map(({ kind, label }) => {
              const sample = sampleMoment(match, kind);
              return (
                <button key={kind} type="button" disabled={!sample} onClick={() => setDemo(sample)}>
                  {label}
                </button>
              );
            })}
        </div>
      )}

      {!isPublic && (
        <div className="cricket-golive-private">
          <i className="fa-solid fa-lock" aria-hidden="true"></i>
          <span>{privateNote}</span>
          {onMakePublic && (
            <button type="button" className="cricket-golive-alt" disabled={makingPublic} onClick={onMakePublic}>
              <i className="fa-solid fa-globe" aria-hidden="true"></i> Make public
            </button>
          )}
        </div>
      )}

      {extra}

      <h3 className="cricket-sheet-label">What the stream shows</h3>
      <p className="cricket-golive-note">
        <i className="fa-solid fa-hand-pointer" aria-hidden="true"></i>
        <span>
          Tap a screen to put it on the stream now, over everything; tap <strong>Auto</strong> to take it off again.
        </span>
      </p>
      <div className="cricket-settings-list" role="radiogroup" aria-label="What the stream shows">
        {views.map((view) => {
          const on = options.view === view.value;
          return (
            <button
              key={view.value}
              type="button"
              className={`cricket-settings-item ${on ? "is-chosen" : ""}`.trim()}
              role="radio"
              aria-checked={on}
              onClick={() => set("view", view.value)}
            >
              <i className={view.icon} aria-hidden="true"></i>
              <span>
                <span>
                  {view.label}
                  {view.value === "auto" && <em className="cricket-golive-tag">Recommended</em>}
                </span>
                <small>{view.note}</small>
              </span>
              <i className={on ? "fa-solid fa-circle-check" : "fa-regular fa-circle"} aria-hidden="true"></i>
            </button>
          );
        })}
      </div>

      {tournament && options.view === "auto" && (
        <>
          <h3 className="cricket-sheet-label">After each result, Auto also shows</h3>
          <p className="cricket-golive-note">
            <i className="fa-solid fa-rotate" aria-hidden="true"></i>
            <span>Each in turn with the match summary, half a minute at a time, until the next match starts.</span>
          </p>
          <div className="cricket-settings-list">{AUTO_SCREENS.map(switchRow)}</div>
        </>
      )}

      {showsBar && (
        <>
          <h3 className="cricket-sheet-label">Score bar</h3>
          {/* Each look as it would sit at the foot of the stream, on this
              match: the parts and colour as set below, graphics off. */}
          <div className="cricket-golive-styles" role="radiogroup" aria-label="Score bar style">
            {OVERLAY_BAR_STYLES.map((style) => {
              const on = options.style === style.value;
              return (
                <button
                  key={style.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`cricket-golive-style ${on ? "is-chosen" : ""}`.trim()}
                  onClick={() => set("style", style.value)}
                >
                  <span className="cricket-golive-style-thumb" aria-hidden="true">
                    {match && (
                      <OverlayScreen
                        match={match}
                        nameOf={nameOf}
                        tournamentName={tournament?.name ?? null}
                        tournamentLogo={tournament?.logoUrl ?? null}
                        options={{
                          ...options,
                          view: "bar",
                          style: style.value,
                          top: false,
                          moments: false,
                          cards: false,
                          banners: false,
                          bursts: false,
                        }}
                        preview
                      />
                    )}
                  </span>
                  <span className="cricket-golive-style-name">
                    {style.label}
                    <i className={on ? "fa-solid fa-circle-check" : "fa-regular fa-circle"} aria-hidden="true"></i>
                  </span>
                  <small>{style.note}</small>
                </button>
              );
            })}
          </div>
          <div className="cricket-chip-choice cricket-golive-pos" role="radiogroup" aria-label="Score bar position">
            {[
              { top: false, label: "Along the bottom", icon: "fa-solid fa-arrow-down" },
              { top: true, label: "Along the top", icon: "fa-solid fa-arrow-up" },
            ].map((pos) => (
              <button
                key={pos.label}
                type="button"
                role="radio"
                aria-checked={options.top === pos.top}
                className={options.top === pos.top ? "active" : ""}
                onClick={() => set("top", pos.top)}
              >
                <i className={pos.icon} aria-hidden="true"></i> {pos.label}
              </button>
            ))}
          </div>
          <div className="cricket-settings-list">{barParts.map(switchRow)}</div>
        </>
      )}

      <h3 className="cricket-sheet-label">Animations</h3>
      <div className="cricket-settings-list">{EXTRAS.map(switchRow)}</div>

      <h3 className="cricket-sheet-label">Transitions and replays</h3>
      <div className="cricket-settings-list">{switchRow(transitions)}</div>
      <p className="cricket-golive-note">
        <i className="fa-solid fa-rotate-left" aria-hidden="true"></i>
        <span>
          <strong>Replay length.</strong> When you press OBS's instant replay key, the overlay shows REPLAY for this
          long, with the logo transition in and out. Match it to how long your replay plays: the replay buffer's length
          divided by its speed (10 seconds at 50% plays for 20).
        </span>
      </p>
      <div className="cricket-chip-choice cricket-golive-replay" role="radiogroup" aria-label="Replay length">
        {OVERLAY_REPLAY_LENGTHS.map((seconds) => (
          <button
            key={seconds}
            type="button"
            role="radio"
            aria-checked={options.replay === seconds}
            className={options.replay === seconds ? "active" : ""}
            onClick={() => set("replay", seconds)}
          >
            {seconds === 0 ? "Off" : `${seconds} s`}
          </button>
        ))}
      </div>

      <h3 className="cricket-sheet-label">Colour</h3>
      <div className="cricket-golive-accents" role="radiogroup" aria-label="Overlay colour">
        {OVERLAY_ACCENTS.map(({ hex, name }) => (
          <button
            key={hex}
            type="button"
            role="radio"
            aria-checked={options.accent === hex}
            aria-label={name}
            title={name}
            className={options.accent === hex ? "is-on" : undefined}
            style={{ background: `#${hex}`, color: accentStyle(hex)["--ov-on-accent"] } as CSSProperties}
            onClick={() => set("accent", hex)}
          >
            {options.accent === hex && <i className="fa-solid fa-check" aria-hidden="true"></i>}
          </button>
        ))}
      </div>

      <h3 className="cricket-sheet-label">How to go live</h3>
      <ol className="cricket-golive-steps">
        <li>
          <strong>On a computer</strong> (OBS Studio or Streamlabs): add a <em>Browser</em> source, paste the overlay
          link, set it to 1920 × 1080 and keep it above your camera.
        </li>
        <li>
          <strong>On a phone</strong>: use a streaming app that can add a web page or browser overlay over the camera,
          and paste the link there. Stream in landscape.
        </li>
        <li>
          <strong>Replays</strong> (OBS): turn on the Replay Buffer (Settings → Output, about 10 seconds) and start it
          from Controls; add the <em>instant-replay.lua</em> script (Tools → Scripts) with a Media Source at 50% speed,
          and give its Instant Replay a key in Settings → Hotkeys. Keep the overlay above the replay, and leave its Page
          permissions on <em>Read access to OBS status</em> or higher, so it hears the key.
        </li>
        <li>{scoringStep}</li>
      </ol>
    </BottomSheet>
  );
}
