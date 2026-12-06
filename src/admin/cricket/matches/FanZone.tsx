import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { CricketFans, CricketMatch, CricketMatchViewers, CricketReaction } from "../../../api/types";
import { useFanAction, useMatchViewers } from "../../../api/hooks/cricket/useMatchViewers";
import "./analysis.css";

const REACTIONS: { key: CricketReaction; emoji: string; label: string }[] = [
  { key: "clap", emoji: "👏", label: "Clap" },
  { key: "fire", emoji: "🔥", label: "Fire" },
  { key: "wow", emoji: "😮", label: "Wow" },
  { key: "heart", emoji: "❤️", label: "Love" },
  { key: "sad", emoji: "😢", label: "Sad" },
];

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

// The tallies as they'd be with this viewer's pick changed to `next`.
function withVote(fans: CricketFans, next: 0 | 1 | null): CricketFans {
  const votes: [number, number] = [...fans.votes];
  if (fans.myVote === 0 || fans.myVote === 1) votes[fans.myVote] = Math.max(0, votes[fans.myVote] - 1);
  if (next !== null) votes[next] += 1;
  return { ...fans, votes, myVote: next };
}

// The match's fan tallies, plus picking a side and reacting. Every piece
// reads the same viewer query, so showing the poll and the reactions apart
// costs no extra calls.
function useFans(match: CricketMatch, isPublic: boolean) {
  const open = match.status === "scheduled" || match.status === "live";
  const { data } = useMatchViewers(match.id, { live: match.status === "live", isPublic });
  const send = useFanAction(match.id, isPublic);
  const queryClient = useQueryClient();
  const fans = data?.fans;
  const key = ["cricket-match-viewers", match.id];
  const setFans = (change: (fans: CricketFans) => CricketFans) =>
    queryClient.setQueryData<CricketMatchViewers>(key, (held) => held?.fans && { ...held, fans: change(held.fans) });

  // The pick shows at once; the answer then brings the true tallies, and a
  // failure puts the old pick back.
  function vote(side: 0 | 1) {
    if (!fans) return;
    const before = fans.myVote === 0 || fans.myVote === 1 ? fans.myVote : null;
    const next = before === side ? null : side;
    setFans((f) => withVote(f, next));
    send({ vote: next }).catch(() => {
      setFans((f) => withVote(f, before));
      toast.error("Couldn't save your pick — try again");
    });
  }

  return { fans, open, vote, send };
}

function PollSides({ match, fans, open, vote }: { match: CricketMatch; fans: CricketFans; open: boolean; vote: (side: 0 | 1) => void }) {
  const total = fans.votes[0] + fans.votes[1];
  const share = (side: number) => (total ? Math.round((fans.votes[side] * 100) / total) : 50);
  const shown = fans.myVote !== null || !open;
  return (
    <div className="cricket-fans-sides">
      {([0, 1] as const).map((side) => (
        <button
          key={side}
          type="button"
          className={`cricket-fans-side ${fans.myVote === side ? "is-mine" : ""}`.trim()}
          disabled={!open}
          aria-pressed={fans.myVote === side}
          onClick={() => vote(side)}
        >
          <span className="cricket-fans-fill" style={{ width: `${shown ? share(side) : 0}%` }}></span>
          <span className="cricket-fans-name">
            {fans.myVote === side && <i className="fa-solid fa-circle-check" aria-hidden="true"></i>} {match.teams[side].name}
          </span>
          {shown && <strong>{share(side)}%</strong>}
        </button>
      ))}
    </div>
  );
}

function Reactions({ fans, open, send, feed }: { fans: CricketFans; open: boolean; send: ReturnType<typeof useFanAction>; feed?: boolean }) {
  // Taps since the last answer, shown at once; and the emojis floating up.
  const [pending, setPending] = useState<Partial<Record<CricketReaction, number>>>({});
  const [floats, setFloats] = useState<{ id: number; emoji: string; x: number }[]>([]);
  const floatId = useRef(0);

  function react(key: CricketReaction, emoji: string) {
    const id = ++floatId.current;
    // Spread across the row, so a burst of taps doesn't stack up.
    setFloats((f) => [...f.slice(-12), { id, emoji, x: 10 + ((id * 37) % 80) }]);
    setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1600);
    setPending((p) => ({ ...p, [key]: (p[key] ?? 0) + 1 }));
    send({ react: key })
      .catch(() => undefined)
      .finally(() => setPending((p) => ({ ...p, [key]: Math.max(0, (p[key] ?? 1) - 1) })));
  }

  return (
    <div className={feed ? "cricket-fanfeed-react" : "cricket-fans-react"} role="group" aria-label="Reactions">
      {floats.map((f) => (
        <span key={f.id} className="cricket-fans-float" style={{ left: `${f.x}%` }} aria-hidden="true">
          {f.emoji}
        </span>
      ))}
      {REACTIONS.map((r) => (
        <button
          key={r.key}
          type="button"
          className={feed ? "cricket-fanfeed-emoji" : "cricket-fans-emoji"}
          disabled={!open}
          aria-label={`${r.label}: ${fans.reactions[r.key]}`}
          onClick={() => react(r.key, r.emoji)}
        >
          <span aria-hidden="true">{r.emoji}</span>
          <small>{compact(fans.reactions[r.key] + (pending[r.key] ?? 0))}</small>
        </button>
      ))}
    </div>
  );
}

// Fans' corner on a match: pick who wins (and see what everyone picked),
// and send reactions, which everyone watching sees counted. Picks close
// when the match is over; the tallies stay.
export function FanZone({ match, isPublic = false }: { match: CricketMatch; isPublic?: boolean }) {
  const { fans, open, vote, send } = useFans(match, isPublic);
  if (!fans) return null;
  const total = fans.votes[0] + fans.votes[1];
  const reactionsTotal = REACTIONS.reduce((s, r) => s + fans.reactions[r.key], 0);
  if (!open && total === 0 && reactionsTotal === 0) return null;

  return (
    <section className="cricket-fans" aria-label="Fans">
      <div className="cricket-fans-poll">
        <h3>
          <i className="fa-solid fa-square-poll-horizontal" aria-hidden="true"></i> {open ? "Who wins?" : "Fans picked"}
          {total > 0 && <small>{compact(total)} vote{total === 1 ? "" : "s"}</small>}
        </h3>
        <PollSides match={match} fans={fans} open={open} vote={vote} />
      </div>
      <Reactions fans={fans} open={open} send={send} />
    </section>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

// The live tab's fans entry, pinned at the top of the commentary: a small
// dark scoreboard card. A poll, one team under the other; after a pick each
// row fills with its share (tap the other team to switch, yours to take it
// back). Then the reactions. Folds down to its title line once you pick.
export function FanFeed({ match, isPublic = false }: { match: CricketMatch; isPublic?: boolean }) {
  const { fans, open, vote, send } = useFans(match, isPublic);
  // Folded once you've picked (a moment after, so the shares can be seen
  // filling in), open until then; tapping the title line overrides either.
  const [manual, setManual] = useState<boolean | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  if (!fans) return null;
  const total = fans.votes[0] + fans.votes[1];
  const share = (side: number) => (total ? Math.round((fans.votes[side] * 100) / total) : 50);
  const picked = fans.myVote === 0 || fans.myVote === 1;
  // The tallies show once you've picked, or once picks have closed.
  const shown = picked || !open;
  const leader = total === 0 || fans.votes[0] === fans.votes[1] ? null : fans.votes[0] > fans.votes[1] ? 0 : 1;

  const folded = manual ?? picked;

  function pick(side: 0 | 1) {
    const takingBack = fans!.myVote === side;
    vote(side);
    clearTimeout(settle.current);
    if (takingBack) return setManual(null);
    setManual(false);
    settle.current = setTimeout(() => setManual(null), 900);
  }

  return (
    <section className="cricket-fanfeed" aria-label="Fans">
      <button type="button" className="cricket-fanfeed-head" aria-expanded={!folded} onClick={() => setManual(!folded)}>
        <span className="cricket-fanfeed-heading">
          <strong>{open ? "Who wins?" : "Fans picked"}</strong>
          <small>
            {folded && picked
              ? `You voted ${match.teams[fans.myVote!].name} · ${share(fans.myVote!)}%`
              : total === 0
              ? "Be the first to pick"
              : `${compact(total)} fan${total === 1 ? "" : "s"} voted${leader === null ? " · level" : ""}`}
          </small>
        </span>
        {match.status === "live" && <span className="cricket-fanfeed-live">LIVE</span>}
        <i className={`fa-solid fa-chevron-${folded ? "down" : "up"} cricket-fanfeed-chev`} aria-hidden="true"></i>
      </button>
      {!folded && (
        <div className="cricket-fanfeed-body">
          <div className="cricket-fanfeed-sides">
            {([0, 1] as const).map((side) => {
              const team = match.teams[side];
              const mine = fans.myVote === side;
              return (
                <button
                  key={side}
                  type="button"
                  className={`cricket-fanfeed-side ${mine ? "is-mine" : ""}`.trim()}
                  disabled={!open}
                  aria-pressed={mine}
                  aria-label={`${mine ? "Voted for" : "Vote for"} ${team.name}${shown ? `, ${share(side)}%` : ""}`}
                  onClick={() => pick(side)}
                >
                  <span className="cricket-fanfeed-fill" style={{ width: `${shown ? share(side) : 0}%` }} aria-hidden="true"></span>
                  <span className="cricket-fanfeed-badge" aria-hidden="true">
                    {team.logoUrl ? <img src={team.logoUrl} alt="" /> : initials(team.name)}
                  </span>
                  <span className="cricket-fanfeed-team">
                    <span>{team.name}</span>
                    {mine && <em>YOU</em>}
                  </span>
                  {shown ? <strong>{share(side)}%</strong> : <span className="cricket-fanfeed-cta">Vote</span>}
                </button>
              );
            })}
          </div>
          <Reactions fans={fans} open={open} send={send} feed />
        </div>
      )}
    </section>
  );
}
