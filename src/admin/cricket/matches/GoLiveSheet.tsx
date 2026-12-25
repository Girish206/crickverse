import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { CricketMatch, CricketTournament } from "../../../api/types";
import { isNativeApp } from "../../../app-shell/platform";
import { overlayUrl } from "../../../public/overlayLink";
import {
  OVERLAY_ACCENTS,
  OVERLAY_VIEWS,
  saveOverlayOptions,
  savedOverlayOptions,
  type OverlayOptions,
} from "../../../public/overlayOptions";
import { OverlayScreen } from "../../../public/OverlayScreen";
import { overlayShownLabel } from "../../../public/overlayShown";
import { BottomSheet } from "../BottomSheet";
import type { NameOf } from "../stats";
import "./goLive.css";

type Flag = "title" | "players" | "over" | "rate" | "stand" | "odds" | "bursts" | "banners";

// The score bar's parts, then what plays over any screen.
const BAR_PARTS: { key: Flag; label: string; note: string; icon: string }[] = [
  { key: "title", label: "Title strip", note: "Tournament, stage and ground over the bar", icon: "fa-solid fa-heading" },
  { key: "players", label: "Batters and bowler", note: "Who's at the crease, with runs and balls, and the bowler's figures", icon: "fa-solid fa-user-group" },
  { key: "over", label: "This over", note: "Each ball of the over as it's bowled", icon: "fa-solid fa-circle-dot" },
  { key: "rate", label: "Run rate or chase", note: "CRR, or runs needed off balls left with the required rate", icon: "fa-solid fa-gauge-high" },
  { key: "stand", label: "Partnership", note: "The current stand's runs and balls", icon: "fa-solid fa-handshake" },
  { key: "odds", label: "Win chances", note: "A bar of each side's chances while a chase is on", icon: "fa-solid fa-percent" },
];
const EXTRAS: { key: Flag; label: string; note: string; icon: string }[] = [
  { key: "bursts", label: "Four, six and wicket bursts", note: "The big animation for each boundary and wicket", icon: "fa-solid fa-bolt" },
  { key: "banners", label: "Milestone banners", note: "Fifties, hundreds, five-fors and hat-tricks", icon: "fa-solid fa-star" },
];
const ACCENT_NAMES: Record<string, string> = {
  f5b301: "Amber",
  fb923c: "Orange",
  f87171: "Red",
  "4ade80": "Green",
  "38bdf8": "Blue",
  a78bfa: "Violet",
};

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
// into OBS / Streamlabs or a phone streaming app as a browser source.
export function GoLiveSheet({ match, nameOf, tournament, onMakePublic, makingPublic, onClose }: GoLiveSheetProps) {
  const [options, setOptions] = useState<OverlayOptions>(savedOverlayOptions);
  useEffect(() => saveOverlayOptions(options), [options]);
  const set = <K extends keyof OverlayOptions>(key: K, value: OverlayOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }));

  // The overlay is a public page: it shows nothing for a private match.
  const isPublic = Boolean(match.isPublic || tournament?.isPublic);
  const url = overlayUrl(match.id, options);
  const showsBar = options.view === "auto" || options.view === "bar";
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
      </p>

      <div className="cricket-golive-preview">
        <OverlayScreen
          match={match}
          nameOf={nameOf}
          tournamentName={tournament?.name ?? null}
          options={options}
          preview
        />
        <span className="cricket-golive-preview-tag">
          <i className="fa-solid fa-eye" aria-hidden="true"></i> Preview · showing {overlayShownLabel(match, options)}
        </span>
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

      <h3 className="cricket-sheet-label">Colour</h3>
      <div className="cricket-golive-accents" role="radiogroup" aria-label="Overlay colour">
        {OVERLAY_ACCENTS.map((accent) => (
          <button
            key={accent}
            type="button"
            role="radio"
            aria-checked={options.accent === accent}
            aria-label={ACCENT_NAMES[accent] ?? `#${accent}`}
            title={ACCENT_NAMES[accent]}
            className={options.accent === accent ? "is-on" : undefined}
            style={{ background: `#${accent}` }}
            onClick={() => set("accent", accent)}
          >
            {options.accent === accent && <i className="fa-solid fa-check" aria-hidden="true"></i>}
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
          Score the match in RunMitra as usual — the overlay updates by itself. Changed something here? Copy the link
          again and paste it over the old one.
        </li>
      </ol>
    </BottomSheet>
  );
}
