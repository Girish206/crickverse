import { useMemo, type ReactNode } from "react";
import { PlayerAvatar } from "../players/PlayerAvatar";
import { PlayerLink } from "../players/PlayerProfileSheet";
import { AwardShareButton, useBannerHead } from "./AwardShare";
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
  const shareButton = head && <AwardShareButton head={head} content={banner} />;
  // A plain line ("4 ct · 0 st · 0 ro") becomes one tile per figure; match
  // figures (HeroFigures) come as their own pieces, one tile each.
  const tiles =
    typeof line === "string"
      ? line.split(" · ").map((part, index) => {
          const tile = tileOf(part);
          return (
            <span key={index} className="cricket-award-fig is-tile">
              <b>{tile.value}</b>
              {tile.label && <small>{tile.label}</small>}
            </span>
          );
        })
      : line;
  if (compact) {
    return (
      <article className={`cricket-award is-compact ${tone ? `is-${tone}` : ""} ${featured ? "is-featured" : ""}`.trim()}>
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
    );
  }
  return (
    <article className={`cricket-award ${tone ? `is-${tone}` : ""} ${featured ? "is-featured" : ""}`.trim()}>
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
