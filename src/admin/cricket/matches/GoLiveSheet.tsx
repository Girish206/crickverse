import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { useSetCricketMatchOverlay } from "../../../api/hooks/cricket/useCricketMatches";
import { useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { usePublicPlayerCards } from "../../../api/hooks/cricket/useCricketPublic";
import type { CricketMatch, CricketTournament } from "../../../api/types";
import { isNativeApp } from "../../../app-shell/platform";
import { overlayUrl } from "../../../public/overlayLink";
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
import { BottomSheet } from "../BottomSheet";
import type { NameOf } from "../stats";
import "./goLive.css";

type Flag = "title" | "players" | "over" | "rate" | "stand" | "odds" | "moments" | "cards" | "bursts" | "banners" | "transitions";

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

// Sends the sheet's settings (the overlay link's query) to the match a moment
// after each change, and on closing: one at a time, the latest last. A
// running overlay follows them (OverlayPage). A match never set up here gets
// this device's choices as the sheet opens.
function useSendOverlay(match: CricketMatch, query: string) {
  const { mutateAsync } = useSetCricketMatchOverlay();
  const sync = useRef({ sent: match.overlay ?? null, latest: query, busy: false });
  const id = match.id;
  const send = useCallback(async () => {
    const state = sync.current;
    if (state.busy) return;
    state.busy = true;
    try {
      while (state.latest !== state.sent) {
        const overlay = state.latest;
        await mutateAsync({ id, overlay });
        state.sent = overlay;
      }
    } catch {
      toast.error("Couldn't update the stream", { description: "Check your connection, then make the change again" });
    } finally {
      state.busy = false;
    }
  }, [id, mutateAsync]);

  useEffect(() => {
    sync.current.latest = query;
    if (query === sync.current.sent) return;
    const timer = setTimeout(() => void send(), SEND_MS);
    return () => clearTimeout(timer);
  }, [query, send]);
  // Closed straight after a change: still sent.
  useEffect(() => () => void send(), [send]);
}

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
// settings are the match's, so a change here shows on the stream at once.
export function GoLiveSheet({ match, nameOf, tournament, onMakePublic, makingPublic, onClose }: GoLiveSheetProps) {
  // The match's settings, set here on any phone; on a match never set up,
  // this device's last choices.
  const [options, setOptions] = useState<OverlayOptions>(() =>
    match.overlay == null ? savedOverlayOptions() : readOverlayOptions(new URLSearchParams(match.overlay)),
  );
  useEffect(() => saveOverlayOptions(options), [options]);
  useSendOverlay(match, overlayQuery(options).slice(1));
  const set = <K extends keyof OverlayOptions>(key: K, value: OverlayOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }));

  // The overlay is a public page: it shows nothing for a private match.
  const isPublic = Boolean(match.isPublic || tournament?.isPublic);
  // With the settings in it too, in case they couldn't be sent.
  const url = overlayUrl(match.id, options);
  const showsBar = options.view === "auto" || options.view === "bar";
  // For the preview's player card: photos and styles, and their figures.
  const { data: players } = useCricketPlayers();
  const { data: figures } = usePublicPlayerCards(match.id, isPublic && options.cards);
  const [demo, setDemo] = useState<OverlayMoment | null>(null);
  const [demoSting, setDemoSting] = useState<{ kind: "transition" | "replay"; at: number } | null>(null);
  const [demoCard, setDemoCard] = useState<{ kind: "batter" | "bowler"; at: number } | null>(null);
  const barShown = overlayShown(match, options).kind === "bar";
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
        title: `${match.teams[0].name} vs ${match.teams[1].name}: live overlay`,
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
      <p className="cricket-sheet-context">
        Put the live score on your stream: the overlay follows the match ball by ball, see-through over your camera.
        Changes made here show on the stream as you make them.
      </p>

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
          preview
        />
        <span className="cricket-golive-preview-tag">
          <i className="fa-solid fa-eye" aria-hidden="true"></i> Preview · showing {overlayShownLabel(match, options)}
        </span>
      </div>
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
              <button key={kind} type="button" disabled={!sample} onClick={() => setDemo(sampleMoment(match, kind))}>
                {label}
              </button>
            );
          })}
      </div>

      {!isPublic && (
        <div className="cricket-golive-private">
          <i className="fa-solid fa-lock" aria-hidden="true"></i>
          <span>
            The overlay is a public page, so the match must be public before it shows anything.
            {!onMakePublic && " Ask an organiser to turn on “Anyone with the link can watch” in Match settings."}
          </span>
          {onMakePublic && (
            <button type="button" className="cricket-golive-alt" disabled={makingPublic} onClick={onMakePublic}>
              <i className="fa-solid fa-globe" aria-hidden="true"></i> Make public
            </button>
          )}
        </div>
      )}

      <h3 className="cricket-sheet-label">What the stream shows</h3>
      <div className="cricket-settings-list" role="radiogroup" aria-label="What the stream shows">
        {OVERLAY_VIEWS.map((view) => {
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
          <div className="cricket-settings-list">{BAR_PARTS.map(switchRow)}</div>
        </>
      )}

      <h3 className="cricket-sheet-label">Animations</h3>
      <div className="cricket-settings-list">{EXTRAS.map(switchRow)}</div>

      <h3 className="cricket-sheet-label">Transitions and replays</h3>
      <div className="cricket-settings-list">{switchRow(TRANSITIONS)}</div>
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
        <li>
          Score the match in RunMitra as usual — the overlay updates by itself, and so does anything changed here, from
          any phone that scores the match. There's no need to copy the link again.
        </li>
      </ol>
    </BottomSheet>
  );
}
