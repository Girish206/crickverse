import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PlayerAvatar } from "../players/PlayerAvatar";
import { PlayerLink } from "../players/PlayerProfileSheet";
import { AwardShareButton, AwardShareSheet, useBannerHead } from "./AwardShare";
import { DefaultPlayer } from "./DefaultPlayer";

// Each award's ribbon colour, the same on match and tournament cards. Anything
// not listed (player of the match / tournament) keeps the primary red.
const AWARD_TONES: Record<string, string> = {
  mvp: "mvp",
  "mvp so far": "mvp",
  "fighter of the match": "fighter",
  "best batter": "batting",
  "most runs": "batting",
  "top run scorer": "batting",
  "highest score": "batting",
  "best bowler": "bowling",
  "best bowling": "bowling",
  "top wicket taker": "bowling",
  "best fielder": "fielding",
  "most catches": "fielding",
  "most sixes": "sixes",
  "most fours": "fours",
  "best strike rate": "strike",
  "best economy": "economy",
};

// "4 ct" → 4 over "ct"; "avg 31.5" / "SR 142" / "best 3/20" → the number
// over the word.
function tileOf(part: string) {
  const first = /^([\d.*/–-]+)\s+(.+)$/.exec(part);
  if (first) return { value: first[1], label: first[2] };
  const last = /^(.+?)\s+([\d.*/–-]+)$/.exec(part);
  if (last) return { value: last[2], label: last[1] };
  return { value: part, label: "" };
}

// A name with a place to wrap before each bracket, so "Naveen(Gentleman)"
// breaks as "Naveen / (Gentleman)", not mid-word.
const wrappable = (name: string) => name.replace(/(\S)\(/g, "$1\u200b(");

// One "hero" award (player of the match, best batter…): the winner's photo
// with the award as a ribbon, then their name, team and points, and their
// figures as tiles. Shared by match awards and tournament stats.
export function AwardCard({
  title,
  icon,
  playerId,
  name,
  photoUrl,
  team,
  line,
  pointsLabel = "Pts",
  points,
  note,
  featured,
  compact,
  fullLine,
  shareStat,
  shareLines,
}: {
  title: string;
  icon: string;
  // Tapping the name opens this player's profile.
  playerId: number;
  name: string;
  photoUrl?: string | null;
  team?: string;
  line: ReactNode;
  pointsLabel?: string;
  points: ReactNode;
  note?: string;
  featured?: boolean;
  // The Heroes tab's row: a small photo, the award, name and figures, and
  // the points at the end.
  compact?: boolean;
  // The figures on the full-size card, when the compact row's `line` reads
  // differently (one line there, tiles here). By default `line`.
  fullLine?: ReactNode;
  // The banner's headline figure and the lines under it, as text; by default
  // the points (when they're plain text) and the line (when it's a string).
  shareStat?: string | number;
  shareLines?: string[];
}) {
  const tone = AWARD_TONES[title.toLowerCase()];
  // The share button, where the page says what the banner's header is.
  const head = useBannerHead();
  const stat = shareStat ?? (typeof points === "string" || typeof points === "number" ? points : undefined);
  const lines = shareLines ?? (typeof line === "string" ? [line] : []);
  const linesKey = lines.join("|");
  const banner = useMemo(
    () => ({
      award: title,
      name,
      subtitle: team ?? null,
      stat: stat !== undefined && stat !== "" ? { value: String(stat), label: pointsLabel } : null,
      lines: linesKey ? linesKey.split("|") : [],
      pictureUrl: photoUrl ?? null,
      medal: "gold" as const,
    }),
    [title, name, team, stat, pointsLabel, linesKey, photoUrl],
  );
  // Tapping the card (not its name, points or share button) opens it full
  // screen. Sharing from there closes it first: the sheet opens under it.
  const [viewing, setViewing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const openOnTap = (e: MouseEvent) => {
    if ((e.target as Element).closest("a, button, [role='button']")) return;
    setViewing(true);
  };
  const shareButton = head && (
    <AwardShareButton
      award={title}
      onOpen={() => {
        setViewing(false);
        setSharing(true);
      }}
    />
  );
  // A plain line ("4 ct · 0 st · 0 ro") becomes one tile per figure; match
  // figures (HeroFigures) come as their own pieces, one tile each.
  const big = fullLine ?? line;
  const tiles =
    typeof big === "string"
      ? big.split(" · ").map((part, index) => {
          const tile = tileOf(part);
          return (
            <span key={index} className="cricket-award-fig is-tile">
              <b>{tile.value}</b>
              {tile.label && <small>{tile.label}</small>}
            </span>
          );
        })
      : big;
  // After `tiles`: the full-size card (fullCard) draws them.
  const viewer = (
    <>
      {viewing && (
        <AwardCardViewer label={`${title}: ${name}`} onClose={() => setViewing(false)}>
          {fullCard(true)}
        </AwardCardViewer>
      )}
      {sharing && head && <AwardShareSheet head={head} content={banner} onClose={() => setSharing(false)} />}
    </>
  );
  if (compact) {
    return (
      <>
      <article
        className={`cricket-award is-compact is-tappable ${tone ? `is-${tone}` : ""} ${featured ? "is-featured" : ""}`.trim()}
        onClick={openOnTap}
      >
        <span className="cricket-award-title">
          <i className={`fa-solid ${icon}`} aria-hidden="true"></i> {title}
        </span>
        {shareButton}
        <div className="cricket-award-photo">
          <PlayerAvatar name={name} photoUrl={photoUrl} className="cricket-award-avatar" fallback={<DefaultPlayer tone={tone} />} />
        </div>
        <div className="cricket-award-info">
          <strong className="cricket-award-name">
            <PlayerLink playerId={playerId}>{name}</PlayerLink>
          </strong>
          <span className="cricket-award-line">
            {/* Each figure ("4 wkts") stays whole; lines break only between. */}
            {typeof line === "string"
              ? line.split(" · ").map((part, index) => (
                  <span key={index} className="cricket-award-part">
                    {part}
                  </span>
                ))
              : line}
          </span>
          {(team || note) && <small className="cricket-award-note">{[team, note].filter(Boolean).join(" · ")}</small>}
        </div>
        <span className="cricket-award-score">
          <span className="cricket-award-points">{points}</span>
          <span className="cricket-award-label">{pointsLabel}</span>
        </span>
      </article>
      {viewer}
      </>
    );
  }
  return (
    <>
      {fullCard(false)}
      {viewer}
    </>
  );

  // The full-size card: in the list (tap to open), or in the viewer, bigger.
  function fullCard(inViewer: boolean) {
    return (
    <article
      className={`cricket-award ${inViewer ? "is-viewer" : "is-tappable"} ${tone ? `is-${tone}` : ""} ${featured ? "is-featured" : ""}`.trim()}
      onClick={inViewer ? undefined : openOnTap}
    >
      <div className="cricket-award-photo">
        <PlayerAvatar name={name} photoUrl={photoUrl} className="cricket-award-avatar" fallback={<DefaultPlayer tone={tone} />} />
        <span className="cricket-award-title">
          <i className={`fa-solid ${icon}`} aria-hidden="true"></i> {title}
        </span>
        {shareButton}
      </div>
      <div className="cricket-award-body">
        <div className="cricket-award-head">
          <div className="cricket-award-who">
            <strong className="cricket-award-name">
              <PlayerLink playerId={playerId}>{wrappable(name)}</PlayerLink>
            </strong>
            {(team ?? note) && <span className="cricket-award-team">{team ?? note}</span>}
          </div>
          <span className="cricket-award-score">
            <span className="cricket-award-points">{points}</span>
            <span className="cricket-award-label">{pointsLabel}</span>
          </span>
        </div>
        <div className="cricket-award-line">{tiles}</div>
        {team && note && <small className="cricket-award-note">{note}</small>}
      </div>
    </article>
    );
  }
}

// An award card full screen, over everything (sheets included), on the
// photo viewer's dark backdrop (cricket.css). Tap outside it, press Escape
// or Android's back button to close.
function AwardCardViewer({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    // Captured first and stopped, so Escape doesn't also close a sheet
    // underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  return createPortal(
    <div className="cricket-image-viewer cricket-award-viewer" role="dialog" aria-modal="true" aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <header className="cricket-image-viewer-bar">
        <span className="cricket-image-viewer-caption"></span>
        <button type="button" className="cricket-image-viewer-close" aria-label="Close">
          <i className="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </header>
      <div className="cricket-award-viewer-stage">
        {/* A tap on the card itself leaves it open. */}
        <div className="cricket-award-viewer-card" onClick={(e) => e.stopPropagation()}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
