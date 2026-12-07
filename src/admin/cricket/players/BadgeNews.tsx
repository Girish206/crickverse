import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useCricketPlayersBadges } from "../../../api/hooks/cricket/useCricketPlayers";
import type { CricketMatch } from "../../../api/types";
import type { NameOf } from "../stats";
import { BadgeMedal, THEMES, type MedalSize } from "./BadgeMedal";
import { agoText, allLiveBadgeNews, homeBadgeNews, liveBadgeNews, unitText, type BadgeNews } from "./badgeProgress";
import "./badges.css";

// What a slide says: "You need 38 more runs to reach 1,000 runs",
// "Sneha Rao reached 25 wickets 3 days ago".
function slideText(news: BadgeNews, who: string, you: boolean) {
  const { item } = news;
  const unit = item.unit ?? "";
  if (news.kind === "near" && item.target !== undefined && item.current !== undefined) {
    const left = item.target - item.current;
    return {
      tag: "Almost there",
      line: `${who} ${you ? "need" : "needs"} ${left.toLocaleString()} more ${unitText(left, unit)} to reach ${item.target.toLocaleString()} ${unit}`,
      sub: `${item.current.toLocaleString()} of ${item.target.toLocaleString()} so far`,
    };
  }
  const when = item.at ? agoText(item.at) : "";
  if (item.ladder && item.target !== undefined) {
    return { tag: "New badge", line: `${who} reached ${item.target.toLocaleString()} ${unit} ${when}`, sub: item.rule };
  }
  return {
    tag: "New badge",
    line: `${who} earned ${(item.count ?? 0) > 1 ? "it again" : "it"} ${when}`,
    sub: item.rule,
  };
}

const AUTO_MS = 4000;
// How far a swipe has to go to send the top card away, and how long it flies.
const FLING_PX = 70;
const FLY_MS = 280;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// A deck that runs by itself, like an ad: the top one flies off every few
// seconds; swipe it left or right to send it on yourself, and touching it
// holds it. Home piles whole cards (BadgeDeck), a live match only the medals
// (LiveBadgeWatch).
function useDeck(count: number) {
  const [at, setAt] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flying, setFlying] = useState<0 | 1 | -1>(0);
  const startX = useRef<number | null>(null);
  // Set by a swipe, so the click that ends it doesn't open the card.
  const swiped = useRef(false);
  const index = count ? at % count : 0;

  const fling = (dir: 1 | -1) => {
    if (count < 2) {
      setDx(0);
      return;
    }
    setFlying(dir);
    window.setTimeout(() => {
      // Left (or by itself) brings on the next; right brings back the last.
      setAt((i) => ((((i % count) + (dir < 0 ? 1 : -1)) % count) + count) % count);
      setFlying(0);
      setDx(0);
    }, FLY_MS);
  };

  useEffect(() => {
    if (dragging || flying || count < 2 || reducedMotion()) return;
    const timer = window.setTimeout(() => {
      if (document.visibilityState === "visible") fling(-1);
    }, AUTO_MS);
    return () => window.clearTimeout(timer);
  }, [dragging, flying, count, at]);

  const end = () => {
    if (startX.current === null) return;
    startX.current = null;
    setDragging(false);
    if (Math.abs(dx) > FLING_PX) fling(dx < 0 ? -1 : 1);
    else setDx(0);
  };

  // What the swiped thing listens to.
  const handlers = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      startX.current = e.clientX;
      swiped.current = false;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (startX.current === null) return;
      const moved = e.clientX - startX.current;
      if (Math.abs(moved) > 8) swiped.current = true;
      setDx(moved);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onClickCapture: (e: ReactMouseEvent) => {
      if (swiped.current) {
        e.preventDefault();
        swiped.current = false;
      }
    },
  };
  // Where the top one is: following the finger, or flying off.
  const topX = flying ? flying * 420 : dx;
  return { index, depthOf: (i: number) => (i - index + count) % count, topX, dragging, handlers, show: setAt };
}

function DeckDots({ count, index, onShow }: { count: number; index: number; onShow: (i: number) => void }) {
  if (count < 2) return null;
  return (
    <div className="cv-banner-dots">
      {[...Array(count)].map((_, i) => (
        <button key={i} type="button" className={i === index ? "active" : undefined} aria-label={`Show ${i + 1} of ${count}`} onClick={() => onShow(i)}></button>
      ))}
    </div>
  );
}

// Home's deck: whole cards piled one above the other, the next two peeking
// out under the top one.
function BadgeDeck({ slides }: { slides: { key: string; node: ReactNode }[] }) {
  const count = slides.length;
  const deck = useDeck(count);
  return (
    <div className="cv-deck" aria-roledescription="carousel" data-no-swipe>
      <div className={`cv-deck-pile ${count > 2 ? "has-3" : count > 1 ? "has-2" : ""}`.trim()}>
        {slides.map((slide, i) => {
          const depth = deck.depthOf(i);
          const top = depth === 0;
          const style: CSSProperties = top
            ? {
                transform: `translateX(${deck.topX}px) rotate(${deck.topX / 18}deg)`,
                transition: deck.dragging ? "none" : undefined,
                zIndex: count + 1,
              }
            : {
                transform: `translateY(${Math.min(depth, 2) * 9}px) scale(${1 - Math.min(depth, 2) * 0.05})`,
                opacity: depth > 2 ? 0 : 1,
                zIndex: count - depth,
              };
          return (
            <div
              key={slide.key}
              className={`cv-deck-card ${top ? "is-top" : ""}`.trim()}
              style={style}
              aria-hidden={!top}
              {...(top ? deck.handlers : {})}
            >
              {slide.node}
            </div>
          );
        })}
      </div>
      <DeckDots count={count} index={deck.index} onShow={deck.show} />
    </div>
  );
}

// A badge's medal in full colour, as on the Badges page, with a lock on it
// until it's unlocked.
function FullMedal({ news, size }: { news: BadgeNews; size: MedalSize }) {
  const { item } = news;
  return (
    <BadgeMedal
      theme={item.category.key}
      pose={item.pose}
      metal={item.metal}
      locked={false}
      size={size}
      figure={item.figure}
      icon={item.icon}
      label={item.category.title}
      className={news.kind === "earned" ? "is-idle-glint" : undefined}
    >
      {news.kind === "near" && (
        <span className="cv-medal-lock">
          <i className="fa-solid fa-lock"></i>
        </span>
      )}
    </BadgeMedal>
  );
}

// Home: badges you and the players you follow have unlocked lately, and the
// ones each is close to, as a running deck of cards. Nothing to show, no section.
export function HomeBadgeNews({ playerId, followedIds, nameOf }: { playerId: number; followedIds: number[]; nameOf: NameOf }) {
  const { data } = useCricketPlayersBadges([playerId, ...followedIds]);
  const news = data ? homeBadgeNews(data) : [];
  if (news.length === 0) return null;
  const slides = news.map((n) => {
    const you = n.playerId === playerId;
    const text = slideText(n, you ? "You" : nameOf(n.playerId), you);
    const theme = THEMES[n.item.category.key] ?? THEMES.runs;
    const share = n.kind === "near" ? Math.min(1, n.progress ?? 0) : 1;
    return {
      key: `${n.playerId}:${n.item.id}:${n.kind}`,
      node: (
        <Link
          to={`/players/${n.playerId}?tab=badges`}
          className={`cv-banner-card is-${n.kind}`}
          style={{ "--b1": theme.light, "--b2": theme.deep, "--b-ink": theme.ink } as CSSProperties}
          draggable={false}
        >
          <span className="cv-banner-medal">
            <FullMedal news={n} size="lg" />
          </span>
          <span className="cv-banner-text">
            <span className="cv-banner-tag">
              <i className={`fa-solid ${n.kind === "near" ? "fa-bullseye" : "fa-award"}`} aria-hidden="true"></i>
              {text.tag}
            </span>
            <strong className="cv-banner-name">{n.item.name}</strong>
            <span className="cv-banner-line">{text.line}</span>
            {n.kind === "near" && (
              <span className="cv-banner-bar" aria-hidden="true">
                <span style={{ width: `${Math.round(share * 100)}%` }}></span>
              </span>
            )}
            <small className="cv-banner-sub">{text.sub}</small>
          </span>
        </Link>
      ),
    };
  });
  return (
    // No heading: the banner speaks for itself.
    <section className="cricket-home-section is-badges" aria-label="Badges">
      <BadgeDeck slides={slides} />
    </section>
  );
}

// Everyone on either side, the impact players swapped out included.
const matchPlayerIds = (match: CricketMatch) =>
  match.teams.flatMap((team) => [...team.playerIds, ...(team.impactOutId ? [team.impactOutId] : [])]);

// What a live match's medal says: "Girish S is 6 runs away".
function liveLine(news: BadgeNews, who: string) {
  if (news.text.endsWith(" away")) return `${who} is ${news.text}`;
  if (news.text === "On a hat-trick!") return `${who} is on a hat-trick!`;
  // "Unlocked in this match" → "Vikram Singh unlocked it in this match";
  // "Unlocks when this match ends" → "Imran Khan unlocks it when this match ends".
  const [verb, ...rest] = news.text.split(" ");
  return `${who} ${verb.toLowerCase()} it ${rest.join(" ")}`;
}

// A live match: the badges its players are closest to (a fifty in reach, one
// short of a career milestone, on a hat-trick) and what they've unlocked in
// it, as a running pile of medals: only the medals stacked, the top one's
// news beside them. Swipe the medal to move it along.
export function LiveBadgeWatch({ match, nameOf }: { match: CricketMatch; nameOf: NameOf }) {
  const { data } = useCricketPlayersBadges(matchPlayerIds(match));
  const news = data ? liveBadgeNews(match, data) : [];
  const deck = useDeck(news.length);
  if (news.length === 0) return null;
  const top = news[deck.index];
  const share = top.kind === "near" ? Math.min(1, top.progress ?? 0) : 1;
  return (
    <section className="cv-live-watch">
      <h3 className="cv-live-watch-head">
        <i className="fa-solid fa-award" aria-hidden="true"></i> Milestones
      </h3>
      <div className="cv-medal-deck" aria-roledescription="carousel">
        <div className="cv-medal-pile">
          {news.map((n, i) => {
            const depth = deck.depthOf(i);
            const isTop = depth === 0;
            const style: CSSProperties = isTop
              ? {
                  transform: `translateX(${deck.topX}px) rotate(${deck.topX / 6}deg)`,
                  transition: deck.dragging ? "none" : undefined,
                  zIndex: news.length + 1,
                }
              : {
                  // The next two tucked in behind, to the right.
                  transform: `translateX(${Math.min(depth, 2) * 22}px) scale(${1 - Math.min(depth, 2) * 0.12})`,
                  opacity: depth > 2 ? 0 : 1,
                  zIndex: news.length - depth,
                };
            return (
              <div
                key={`${n.playerId}:${n.item.id}:${n.kind}`}
                className={`cv-medal-pile-item ${isTop ? "is-top" : ""}`.trim()}
                style={style}
                aria-hidden={!isTop}
                {...(isTop ? deck.handlers : {})}
              >
                <FullMedal news={n} size="lg" />
              </div>
            );
          })}
        </div>
        <Link
          key={`${top.playerId}:${top.item.id}:${top.kind}`}
          to={`/players/${top.playerId}?tab=badges`}
          className={`cv-medal-deck-text is-${top.kind}`}
        >
          <span className="cv-medal-deck-tag">
            <i className={`fa-solid ${top.kind === "near" ? "fa-bullseye" : "fa-award"}`} aria-hidden="true"></i>
            {top.kind === "near" ? "Almost there" : "Unlocked"}
          </span>
          <strong>{top.item.name}</strong>
          {/* What the badge is for: "Play 5 matches", "50 to 99 runs in an innings". */}
          <small className="cv-medal-deck-rule">{top.item.rule}</small>
          <span>{liveLine(top, nameOf(top.playerId))}</span>
          {top.kind === "near" && (
            <span className="cv-banner-bar" aria-hidden="true">
              <span style={{ width: `${Math.round(share * 100)}%` }}></span>
            </span>
          )}
        </Link>
      </div>
      <DeckDots count={news.length} index={deck.index} onShow={deck.show} />
    </section>
  );
}

const newsKey = (n: BadgeNews) => `${n.playerId}:${n.item.id}`;

// A live match open on any tab: a pop-up the moment one of its players
// unlocks a badge (a fifty, 1,000 career runs...). What's already unlocked
// when the page opens is taken as known, so only new ones pop up; tapping
// one opens the player's badges.
export function useBadgeUnlockToasts(match: CricketMatch | undefined, nameOf: NameOf) {
  const navigate = useNavigate();
  const live = match?.status === "live";
  const { data } = useCricketPlayersBadges(live && match ? matchPlayerIds(match) : []);
  // Per match: null until its first look, which only takes note.
  const seen = useRef<{ matchId: number; keys: Set<string> } | null>(null);

  const show = (n: BadgeNews, id: string) => {
    const line = slideText(n, nameOf(n.playerId), false).line.trim();
    toast.custom(
      (t) => (
        <div className="cv-unlock-toast" role="status">
          <button
            type="button"
            className="cv-unlock-toast-main"
            onClick={() => {
              toast.dismiss(t);
              navigate(`/players/${n.playerId}?tab=badges`);
            }}
          >
            <span className="cv-unlock-toast-medal">
              <FullMedal news={n} size="xs" />
            </span>
            <span className="cv-unlock-toast-text">
              <span className="cv-unlock-toast-tag">
                <i className="fa-solid fa-award" aria-hidden="true"></i> Milestone unlocked
              </span>
              <strong>{n.item.name}</strong>
              <small>{line}</small>
            </span>
          </button>
          <button type="button" className="cv-unlock-toast-close" aria-label="Close" onClick={() => toast.dismiss(t)}>
            <i className="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
      ),
      { id, duration: 7000, position: "top-center" },
    );
  };

  useEffect(() => {
    if (!live || !match || !data) return;
    const earned = allLiveBadgeNews(match, data).filter((n) => n.kind === "earned");
    if (seen.current?.matchId !== match.id) {
      seen.current = { matchId: match.id, keys: new Set(earned.map(newsKey)) };
      return;
    }
    const { keys } = seen.current;
    for (const n of earned) {
      const key = newsKey(n);
      if (keys.has(key)) continue;
      keys.add(key);
      show(n, `badge-unlock:${match.id}:${key}`);
    }
  }, [live, match, data, nameOf, navigate]);
}
