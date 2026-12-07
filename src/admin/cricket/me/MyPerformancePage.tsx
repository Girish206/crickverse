import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useCricketPlayerCareer, useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { ballsPerOverOf, type CricketBall, type CricketMatch, type CricketPlayer } from "../../../api/types";
import { PageHeader } from "../../components/PageHeader";
import { useAppText } from "../appText";
import { Loader } from "../../components/Loader";
import { EmptyState } from "../../components/EmptyState";
import { SwipePanels } from "../../SwipePanels";
import { useSwipeTabs } from "../../useSwipeTabs";
import { PillSelect } from "../PillSelect";
import { SearchField } from "../SearchField";
import { usePlayerNames, usePlayerPhotos } from "../matches/matchUtils";
import { PlayerAvatar } from "../players/PlayerAvatar";
import { InsightCard, Lead, Rest, stagger } from "../players/InsightCard";
import {
  battingCard,
  bestBowling,
  bowlingCard,
  conceded,
  creditsBowler,
  dismissalText,
  isFour,
  isLegal,
  isSix,
  isWicket,
  onSide,
  playerStats,
  rate,
  strikeRate,
  wasPlayed,
  type PlayerStats,
} from "../stats";
import { useMyCricket } from "./CricketMePages";
import "../cricket.css";
import "./me.css";
import "./performance.css";

// /performance — the signed-in player's own game looked at closely: their
// batting and bowling innings by innings, their figures next to another
// player's, and how they've fared against each bowler and batter they've met.

const TITLE = {
  title: "My Performance",
  icon: "fa-solid fa-chart-line",
  subtitle: "Your batting and bowling, side by side with others, and your face-offs",
};

type Tab = "batting" | "bowling" | "compare" | "faceoff";
const TABS: { value: Tab; label: string }[] = [
  { value: "batting", label: "Batting" },
  { value: "bowling", label: "Bowling" },
  { value: "compare", label: "Compare" },
  { value: "faceoff", label: "Face-off" },
];

type Scope = "all" | "tournament" | "friendly";
const SCOPES: { value: Scope; label: string }[] = [
  { value: "all", label: "All matches" },
  { value: "tournament", label: "Tournaments" },
  { value: "friendly", label: "Friendlies" },
];
const inScope = (scope: Scope) => (m: CricketMatch) =>
  scope === "all" || (scope === "tournament" ? m.tournamentId !== null : m.tournamentId === null);

const when = (m: CricketMatch) => new Date(m.scheduledAt ?? m.createdAt).getTime();
const dateText = (m: CricketMatch) =>
  new Date(when(m)).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "2-digit" });
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");
const oversFrom = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;
const SHOWN = 10;

export function MyPerformancePage() {
  const { me, fallback } = useMyCricket(TITLE);
  const tr = useAppText();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab") as Tab | null;
  const tab: Tab = requested && TABS.some((t) => t.value === requested) ? requested : "batting";
  const scopeParam = params.get("scope") as Scope | null;
  const scope: Scope = scopeParam && SCOPES.some((s) => s.value === scopeParam) ? scopeParam : "all";
  const vs = Number(params.get("vs")) || null;

  // Keeps the other settings in the link when one changes.
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, state: location.state });
  };
  const setTab = (value: Tab) => setParam("tab", value);
  const swipeRef = useSwipeTabs(TABS.map((t) => t.value), tab, setTab);

  const matches = useMemo(
    () => (me?.matches ?? []).filter((m) => wasPlayed(m) && inScope(scope)(m)).sort((a, b) => when(b) - when(a)),
    [me, scope],
  );

  // Its own screen (as a match or tournament): a header with a back
  // button in place of the navbar, the tabs pinned under it.
  if (!me) {
    return (
      <div className="cricket-page cv-me cv-perf">
        <PageHeader title={TITLE.title} back="/me" backLabel="My stats" />
        {fallback}
      </div>
    );
  }
  const player = me.player!;

  return (
    <div className="cricket-page cv-me cv-perf">
      <PageHeader
        title={TITLE.title}
        subtitle={player.name}
        back="/me"
        backLabel="My stats"
        actions={
          <PillSelect
            label="Matches"
            className="cv-perf-scope"
            value={scope}
            options={SCOPES}
            onChange={(value) => setParam("scope", value === "all" ? null : value)}
          />
        }
      />
      <div className="cricket-th-sticky">
        <div ref={swipeRef} className="cricket-match-tabs" role="tablist" aria-label="Performance sections">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              className={tab === t.value ? "active" : ""}
              onClick={() => setTab(t.value)}
            >
              {tr(t.label)}
            </button>
          ))}
        </div>
      </div>

      <SwipePanels swipe={swipeRef} values={TABS.map((t) => t.value)} current={tab}>
        {(tab) => (
          <div className="cv-profile-panel cv-perf-panel">
            {tab === "batting" && <BattingTab playerId={player.id} matches={matches} />}
            {tab === "bowling" && <BowlingTab playerId={player.id} matches={matches} />}
            {tab === "compare" && (
              <CompareTab
                me={player}
                matches={matches}
                scope={scope}
                vs={vs}
                onPick={(id) => setParam("vs", id === null ? null : String(id))}
              />
            )}
            {tab === "faceoff" && <FaceOffTab playerId={player.id} matches={matches} />}
          </div>
        )}
      </SwipePanels>
    </div>
  );
}

// ---------- Innings and spells ----------

interface BatInnings {
  match: CricketMatch;
  position: number;
  runs: number;
  balls: number;
  dots: number;
  fours: number;
  sixes: number;
  out: boolean;
  outBall: CricketBall | null;
  opponent: string;
}

interface Spell {
  match: CricketMatch;
  legalBalls: number;
  runs: number;
  wickets: number;
  maidens: number;
  dots: number;
  wides: number;
  noBalls: number;
  opponent: string;
}

function battingInnings(matches: CricketMatch[], playerId: number): BatInnings[] {
  return matches.flatMap((match) =>
    match.innings.flatMap((innings) => {
      const card = battingCard(innings);
      const index = card.findIndex((r) => r.playerId === playerId);
      if (index === -1) return [];
      const row = card[index];
      return [
        {
          match,
          position: index + 1,
          runs: row.runs,
          balls: row.balls,
          dots: row.dots,
          fours: row.fours,
          sixes: row.sixes,
          out: row.outBall !== null && isWicket(row.outBall),
          outBall: row.outBall,
          opponent: match.teams[1 - innings.battingTeam]?.name ?? "",
        },
      ];
    }),
  );
}

function bowlingSpells(matches: CricketMatch[], playerId: number): Spell[] {
  return matches.flatMap((match) =>
    match.innings.flatMap((innings) => {
      const row = bowlingCard(innings, ballsPerOverOf(match)).find((r) => r.playerId === playerId);
      if (!row || row.legalBalls + row.wides + row.noBalls === 0) return [];
      return [{ match, ...row, opponent: match.teams[innings.battingTeam]?.name ?? "" }];
    }),
  );
}

function NoData({ icon, title, children }: { icon: string; title: string; children: ReactNode }) {
  return (
    <EmptyState icon={icon} tone="info" title={title}>
      {children}
    </EmptyState>
  );
}

// A list that shows the first ten and the rest on asking.
function MoreList<T>({ items, render, className }: { items: T[]; render: (item: T, i: number) => ReactNode; className: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <>
      <ul className={className}>{shown.map(render)}</ul>
      {items.length > SHOWN && (
        <button type="button" className="cv-perf-more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </>
  );
}

// ---------- Batting ----------

function BattingTab({ playerId, matches }: { playerId: number; matches: CricketMatch[] }) {
  const nameOf = usePlayerNames();
  const innings = useMemo(() => battingInnings(matches, playerId), [matches, playerId]);
  if (innings.length === 0) {
    return (
      <NoData icon="fa-baseball-bat-ball" title="No batting yet">
        Your innings show up here once you've batted in a match.
      </NoData>
    );
  }

  const sum = (pick: (b: BatInnings) => number) => innings.reduce((n, b) => n + pick(b), 0);
  const runs = sum((b) => b.runs);
  const balls = sum((b) => b.balls);
  const fours = sum((b) => b.fours);
  const sixes = sum((b) => b.sixes);
  const dots = sum((b) => b.dots);
  const outs = innings.filter((b) => b.out).length;
  const best = innings.reduce((top, b) => (b.runs > top.runs || (b.runs === top.runs && !b.out) ? b : top), innings[0]);
  const thirties = innings.filter((b) => b.runs >= 30 && b.runs < 50).length;
  const fifties = innings.filter((b) => b.runs >= 50 && b.runs < 100).length;
  const hundreds = innings.filter((b) => b.runs >= 100).length;
  const ducks = innings.filter((b) => b.runs === 0 && b.out).length;
  const boundaryRuns = fours * 4 + sixes * 6;

  // By where they came in: openers (1–2), top order (3–4), middle (5–7), lower (8+).
  const bands = [
    { label: "Opening (1–2)", test: (p: number) => p <= 2 },
    { label: "Top order (3–4)", test: (p: number) => p >= 3 && p <= 4 },
    { label: "Middle (5–7)", test: (p: number) => p >= 5 && p <= 7 },
    { label: "Lower (8+)", test: (p: number) => p >= 8 },
  ]
    .map((band) => {
      const own = innings.filter((b) => band.test(b.position));
      const r = own.reduce((n, b) => n + b.runs, 0);
      const bf = own.reduce((n, b) => n + b.balls, 0);
      const o = own.filter((b) => b.out).length;
      return { label: band.label, innings: own.length, runs: r, average: o ? (r / o).toFixed(1) : "–", sr: strikeRate(r, bf) };
    })
    .filter((band) => band.innings > 0);

  return (
    <div className="cv-insights">
      <InsightCard
        icon="fa-baseball-bat-ball"
        title="Batting"
        index={0}
        sub={
          <>
            <strong>{runs}</strong> runs in {innings.length} innings
          </>
        }
        ring={runs ? { share: boundaryRuns / runs, label: "in 4s & 6s" } : undefined}
      >
        <Lead
          items={[
            ["Runs", runs],
            ["Average", outs ? (runs / outs).toFixed(2) : "–"],
            ["Strike rate", strikeRate(runs, balls)],
          ]}
        />
        <Rest
          items={[
            ["Innings", innings.length],
            ["Not outs", innings.length - outs],
            ["Highest", `${best.runs}${best.out ? "" : "*"}`],
            ["Balls faced", balls],
            ["30s / 50s / 100s", `${thirties} / ${fifties} / ${hundreds}`],
            ["4s / 6s", `${fours} / ${sixes}`],
            ["Dot balls", pct(dots, balls)],
            ["Ducks", ducks],
          ]}
        />
      </InsightCard>

      {bands.length > 0 && (
        <InsightCard icon="fa-list-ol" title="By batting position" index={1} sub="Where you came in">
          <table className="cv-perf-table">
            <thead>
              <tr>
                <th scope="col">Position</th>
                <th scope="col">Inns</th>
                <th scope="col">Runs</th>
                <th scope="col">Avg</th>
                <th scope="col">SR</th>
              </tr>
            </thead>
            <tbody>
              {bands.map((band) => (
                <tr key={band.label}>
                  <th scope="row">{band.label}</th>
                  <td>{band.innings}</td>
                  <td>{band.runs}</td>
                  <td>{band.average}</td>
                  <td>{band.sr}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </InsightCard>
      )}

      <InsightCard icon="fa-clock-rotate-left" title="Innings by innings" index={2} sub="Newest first">
        <MoreList
          className="cv-perf-log"
          items={innings}
          render={(b, i) => (
            <li key={`${b.match.id}-${i}`} style={stagger(i)}>
              <Link to={`/matches/${b.match.id}`}>
                <span className={`cv-perf-score ${b.runs >= 50 ? "is-big" : b.runs >= 30 ? "is-good" : ""}`.trim()}>
                  {b.runs}
                  {b.out ? "" : "*"}
                  <small>({b.balls})</small>
                </span>
                <span className="cv-perf-log-text">
                  <strong>vs {b.opponent}</strong>
                  <small>
                    {dateText(b.match)} · #{b.position} · SR {strikeRate(b.runs, b.balls)}
                    {b.out && b.outBall ? ` · ${dismissalText(b.outBall, nameOf)}` : " · not out"}
                  </small>
                </span>
                <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </Link>
            </li>
          )}
        />
      </InsightCard>
    </div>
  );
}

// ---------- Bowling ----------

function BowlingTab({ playerId, matches }: { playerId: number; matches: CricketMatch[] }) {
  const spells = useMemo(() => bowlingSpells(matches, playerId), [matches, playerId]);
  if (spells.length === 0) {
    return (
      <NoData icon="fa-baseball" title="No bowling yet">
        Your spells show up here once you've bowled in a match.
      </NoData>
    );
  }

  const sum = (pick: (s: Spell) => number) => spells.reduce((n, s) => n + pick(s), 0);
  const balls = sum((s) => s.legalBalls);
  const runs = sum((s) => s.runs);
  const wickets = sum((s) => s.wickets);
  const best = spells.reduce(
    (top, s) => (s.wickets > top.wickets || (s.wickets === top.wickets && s.runs < top.runs) ? s : top),
    spells[0],
  );
  const wicketSpells = spells.filter((s) => s.wickets > 0).length;

  return (
    <div className="cv-insights">
      <InsightCard
        icon="fa-baseball"
        title="Bowling"
        index={0}
        sub={
          <>
            <strong>{wickets}</strong> wickets in {spells.length} innings
          </>
        }
        ring={{ share: wicketSpells / spells.length, label: "with a wkt" }}
      >
        <Lead
          items={[
            ["Wickets", wickets],
            ["Economy", rate(runs, balls)],
            ["Average", wickets ? (runs / wickets).toFixed(2) : "–"],
          ]}
        />
        <Rest
          items={[
            ["Innings", spells.length],
            ["Overs", oversFrom(balls)],
            ["Best", `${best.wickets}/${best.runs}`],
            ["Strike rate", wickets ? (balls / wickets).toFixed(1) : "–"],
            ["Maidens", sum((s) => s.maidens)],
            ["Dot balls", pct(sum((s) => s.dots), balls)],
            ["Wides / no-balls", `${sum((s) => s.wides)} / ${sum((s) => s.noBalls)}`],
            ["3+ wicket hauls", spells.filter((s) => s.wickets >= 3).length],
          ]}
        />
      </InsightCard>

      <InsightCard icon="fa-clock-rotate-left" title="Spell by spell" index={1} sub="Newest first · overs–maidens–runs–wickets">
        <MoreList
          className="cv-perf-log"
          items={spells}
          render={(s, i) => (
            <li key={`${s.match.id}-${i}`} style={stagger(i)}>
              <Link to={`/matches/${s.match.id}`}>
                <span className={`cv-perf-score ${s.wickets >= 3 ? "is-big" : s.wickets > 0 ? "is-good" : ""}`.trim()}>
                  {s.wickets}/{s.runs}
                </span>
                <span className="cv-perf-log-text">
                  <strong>vs {s.opponent}</strong>
                  <small>
                    {dateText(s.match)} · {oversFrom(s.legalBalls)}–{s.maidens}–{s.runs}–{s.wickets} · Econ{" "}
                    {rate(s.runs, s.legalBalls)}
                  </small>
                </span>
                <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </Link>
            </li>
          )}
        />
      </InsightCard>
    </div>
  );
}

// ---------- Compare ----------

// Players I've shared a field with, most often first: the quickest picks.
function usualPlayers(matches: CricketMatch[], myId: number) {
  const counts = new Map<number, { together: number; against: number }>();
  for (const match of matches) {
    const mine = match.teams.findIndex((team) => onSide(team, myId));
    if (mine === -1) continue;
    match.teams.forEach((team, side) => {
      const ids = new Set(team.playerIds);
      if (team.impactOutId != null) ids.add(team.impactOutId);
      for (const id of ids) {
        if (id === myId) continue;
        const entry = counts.get(id) ?? { together: 0, against: 0 };
        if (side === mine) entry.together += 1;
        else entry.against += 1;
        counts.set(id, entry);
      }
    });
  }
  return counts;
}

function CompareTab({
  me,
  matches,
  scope,
  vs,
  onPick,
}: {
  me: CricketPlayer;
  matches: CricketMatch[];
  scope: Scope;
  vs: number | null;
  onPick: (id: number | null) => void;
}) {
  const { data: players } = useCricketPlayers();
  const photoOf = usePlayerPhotos();
  const [search, setSearch] = useState("");
  const met = useMemo(() => usualPlayers(matches, me.id), [matches, me.id]);
  const other = vs !== null ? players?.find((p) => p.id === vs) : undefined;

  if (vs !== null && other) {
    return (
      <CompareWith
        me={me}
        other={other}
        myMatches={matches}
        scope={scope}
        met={met.get(other.id) ?? { together: 0, against: 0 }}
        onChange={() => onPick(null)}
      />
    );
  }

  const term = search.trim().toLowerCase();
  const usual = [...met.entries()]
    .sort((a, b) => b[1].together + b[1].against - (a[1].together + a[1].against))
    .map(([id, count]) => ({ player: players?.find((p) => p.id === id), ...count }))
    .filter((row): row is { player: CricketPlayer; together: number; against: number } => row.player !== undefined);
  const found = term
    ? (players ?? []).filter((p) => p.id !== me.id && p.name.toLowerCase().includes(term)).slice(0, 12)
    : [];

  const row = (player: CricketPlayer, note: string, i: number) => (
    <li key={player.id} style={stagger(i)}>
      <button type="button" onClick={() => onPick(player.id)}>
        <PlayerAvatar name={player.name} photoUrl={photoOf(player.id)} viewable={false} className="cv-perf-avatar" />
        <span className="cv-perf-log-text">
          <strong>{player.name}</strong>
          {note && <small>{note}</small>}
        </span>
        <i className="fa-solid fa-scale-balanced" aria-hidden="true"></i>
      </button>
    </li>
  );
  const metNote = (together: number, against: number) =>
    [together && `${together} with you`, against && `${against} against you`].filter(Boolean).join(" · ");

  return (
    <div className="cv-insights">
      <InsightCard icon="fa-scale-balanced" title="Compare with a player" index={0} sub="See your figures next to theirs">
        <SearchField label="Search players" value={search} onChange={setSearch} />
        {term ? (
          found.length ? (
            <ul className="cv-perf-log cv-perf-pick">
              {found.map((p, i) => {
                const count = met.get(p.id);
                return row(p, count ? metNote(count.together, count.against) : "", i);
              })}
            </ul>
          ) : (
            <p className="cv-perf-hint">No player called “{search.trim()}”.</p>
          )
        ) : usual.length ? (
          <>
            <h3 className="cv-ins-label">Players you've played with or against</h3>
            <MoreList
              className="cv-perf-log cv-perf-pick"
              items={usual}
              render={(u, i) => row(u.player, metNote(u.together, u.against), i)}
            />
          </>
        ) : (
          <p className="cv-perf-hint">Search for anyone to compare with.</p>
        )}
      </InsightCard>
    </div>
  );
}

// Which way is better for a figure.
type Better = "more" | "less" | "none";
type CompareRow = [label: string, mine: number | null, theirs: number | null, better: Better, show?: (n: number) => string];

function CompareWith({
  me,
  other,
  myMatches,
  scope,
  met,
  onChange,
}: {
  me: CricketPlayer;
  other: CricketPlayer;
  myMatches: CricketMatch[];
  scope: Scope;
  met: { together: number; against: number };
  onChange: () => void;
}) {
  const { data, isLoading } = useCricketPlayerCareer(other.id);
  const photoOf = usePlayerPhotos();
  const theirMatches = useMemo(
    () => (data?.matches ?? []).filter((m) => wasPlayed(m) && inScope(scope)(m)),
    [data, scope],
  );
  if (isLoading) return <Loader />;

  const mine = playerStats(myMatches).get(me.id);
  const theirs = playerStats(theirMatches).get(other.id);
  const winRate = (matches: CricketMatch[], id: number) => {
    const done = matches.filter((m) => m.status === "completed" && m.teams.some((t) => onSide(t, id)));
    if (!done.length) return null;
    const won = done.filter((m) => m.winner !== null && onSide(m.teams[m.winner], id)).length;
    return Math.round((won / done.length) * 100);
  };

  const num = (s: PlayerStats | undefined, pick: (s: PlayerStats) => number | null) => (s ? pick(s) : null);
  const avg = (s: PlayerStats) => (s.innings - s.notOuts > 0 ? s.runs / (s.innings - s.notOuts) : null);
  const sr = (s: PlayerStats) => (s.ballsFaced ? (s.runs * 100) / s.ballsFaced : null);
  const econ = (s: PlayerStats) => (s.ballsBowled ? (s.runsConceded * 6) / s.ballsBowled : null);
  const bowlAvg = (s: PlayerStats) => (s.wickets ? s.runsConceded / s.wickets : null);
  const fixed = (d: number) => (n: number) => n.toFixed(d);

  const sections: { title: string; icon: string; rows: CompareRow[] }[] = [
    {
      title: "Overall",
      icon: "fa-user",
      rows: [
        ["Matches", num(mine, (s) => s.matches), num(theirs, (s) => s.matches), "more"],
        ["Win rate", winRate(myMatches, me.id), winRate(theirMatches, other.id), "more", (n) => `${n}%`],
        ["Player of the Match", num(mine, (s) => s.playerOfMatch), num(theirs, (s) => s.playerOfMatch), "more"],
        ["Impact a match", num(mine, (s) => (s.impactMatches ? s.impact / s.impactMatches : null)), num(theirs, (s) => (s.impactMatches ? s.impact / s.impactMatches : null)), "more", fixed(1)],
      ],
    },
    {
      title: "Batting",
      icon: "fa-baseball-bat-ball",
      rows: [
        ["Innings", num(mine, (s) => s.innings), num(theirs, (s) => s.innings), "more"],
        ["Runs", num(mine, (s) => s.runs), num(theirs, (s) => s.runs), "more"],
        ["Highest", num(mine, (s) => (s.innings ? s.highest : null)), num(theirs, (s) => (s.innings ? s.highest : null)), "more"],
        ["Average", num(mine, avg), num(theirs, avg), "more", fixed(2)],
        ["Strike rate", num(mine, sr), num(theirs, sr), "more", fixed(1)],
        ["50s", num(mine, (s) => s.fifties + s.hundreds), num(theirs, (s) => s.fifties + s.hundreds), "more"],
        ["Fours", num(mine, (s) => s.fours), num(theirs, (s) => s.fours), "more"],
        ["Sixes", num(mine, (s) => s.sixes), num(theirs, (s) => s.sixes), "more"],
        ["Ducks", num(mine, (s) => s.ducks), num(theirs, (s) => s.ducks), "less"],
      ],
    },
    {
      title: "Bowling",
      icon: "fa-baseball",
      rows: [
        ["Innings", num(mine, (s) => s.bowlingInnings), num(theirs, (s) => s.bowlingInnings), "more"],
        ["Wickets", num(mine, (s) => s.wickets), num(theirs, (s) => s.wickets), "more"],
        ["Economy", num(mine, econ), num(theirs, econ), "less", fixed(2)],
        ["Average", num(mine, bowlAvg), num(theirs, bowlAvg), "less", fixed(2)],
        ["Maidens", num(mine, (s) => s.maidens), num(theirs, (s) => s.maidens), "more"],
        ["3+ wicket hauls", num(mine, (s) => s.threeWickets), num(theirs, (s) => s.threeWickets), "more"],
      ],
    },
    {
      title: "Fielding",
      icon: "fa-hand",
      rows: [
        ["Catches", num(mine, (s) => s.catches), num(theirs, (s) => s.catches), "more"],
        ["Run-outs", num(mine, (s) => s.runOuts), num(theirs, (s) => s.runOuts), "more"],
        ["Stumpings", num(mine, (s) => s.stumpings), num(theirs, (s) => s.stumpings), "more"],
      ],
    },
  ];
  const myBest = mine ? bestBowling(mine) : "–";
  const theirBest = theirs ? bestBowling(theirs) : "–";

  // Who's ahead on each figure, for the tally on top.
  let myWins = 0;
  let theirWins = 0;
  for (const section of sections) {
    for (const [, a, b, better] of section.rows) {
      if (better === "none" || a === null || b === null || a === b) continue;
      if ((better === "more") === a > b) myWins += 1;
      else theirWins += 1;
    }
  }

  const head = (player: CricketPlayer, wins: number, label: string) => (
    <div className="cv-perf-vs-side">
      <PlayerAvatar name={player.name} photoUrl={photoOf(player.id) ?? player.photoUrl} className="cv-perf-vs-avatar" />
      <strong>{label}</strong>
      <small>Ahead on {wins}</small>
    </div>
  );

  return (
    <div className="cv-insights">
      <section className="cv-perf-vs">
        {head(me, myWins, "You")}
        <span className="cv-perf-vs-mark">VS</span>
        {head(other, theirWins, other.name)}
        <p className="cv-perf-vs-met">
          {met.together || met.against
            ? [met.together && `${met.together} matches together`, met.against && `${met.against} against each other`]
                .filter(Boolean)
                .join(" · ")
            : "You haven't played in the same match yet"}
        </p>
        <button type="button" className="cv-perf-more" onClick={onChange}>
          <i className="fa-solid fa-arrows-rotate" aria-hidden="true"></i> Change player
        </button>
      </section>

      {sections.map((section, index) => (
        <InsightCard key={section.title} icon={section.icon} title={section.title} index={index + 1}>
          <ul className="cv-perf-compare">
            {section.rows.map(([label, a, b, better, show]) => {
              const text = (n: number | null) => (n === null ? "–" : show ? show(n) : String(n));
              const iWin = better !== "none" && a !== null && b !== null && a !== b && (better === "more") === a > b;
              const theyWin = better !== "none" && a !== null && b !== null && a !== b && !iWin;
              // Bars: each side's share of the two together (lower-is-better figures flipped).
              const av = a ?? 0;
              const bv = b ?? 0;
              const total = av + bv;
              const myShare = total > 0 ? (better === "less" ? bv / total : av / total) : 0.5;
              return (
                <li key={label}>
                  <span className={`cv-perf-cmp-val ${iWin ? "is-ahead" : ""}`.trim()}>{text(a)}</span>
                  <span className="cv-perf-cmp-mid">
                    <small>{label}</small>
                    <span className="cv-perf-cmp-bar" aria-hidden="true">
                      <i style={{ flexGrow: myShare }} className={iWin ? "is-ahead" : ""}></i>
                      <i style={{ flexGrow: 1 - myShare }} className={theyWin ? "is-ahead is-them" : "is-them"}></i>
                    </span>
                  </span>
                  <span className={`cv-perf-cmp-val ${theyWin ? "is-ahead" : ""}`.trim()}>{text(b)}</span>
                </li>
              );
            })}
            {section.title === "Bowling" && (
              <li>
                <span className="cv-perf-cmp-val">{myBest}</span>
                <span className="cv-perf-cmp-mid">
                  <small>Best figures</small>
                </span>
                <span className="cv-perf-cmp-val">{theirBest}</span>
              </li>
            )}
          </ul>
        </InsightCard>
      ))}
      <p className="cv-perf-hint">Highlighted figures are the better of the two{scope === "all" ? "" : `, over ${scope === "tournament" ? "tournament matches" : "friendlies"} only`}.</p>
    </div>
  );
}

// ---------- Face-off ----------

interface Duel {
  otherId: number;
  balls: number;
  runs: number;
  outs: number;
  dots: number;
  fours: number;
  sixes: number;
  // Dates of the matches they met in, for "last met".
  lastMet: number;
  matches: Set<number>;
}

const emptyDuel = (otherId: number): Duel => ({
  otherId,
  balls: 0,
  runs: 0,
  outs: 0,
  dots: 0,
  fours: 0,
  sixes: 0,
  lastMet: 0,
  matches: new Set(),
});

// Every ball between me and one other player, both ways round: my batting
// against each bowler, and my bowling to each batter.
function duelsOf(matches: CricketMatch[], myId: number) {
  const batting = new Map<number, Duel>();
  const bowling = new Map<number, Duel>();
  const add = (map: Map<number, Duel>, otherId: number, match: CricketMatch, ball: CricketBall, asBatter: boolean) => {
    const duel = map.get(otherId) ?? emptyDuel(otherId);
    const faced = asBatter ? ball.extraType !== "wide" : isLegal(ball);
    if (faced) duel.balls += 1;
    duel.runs += asBatter ? ball.runs : conceded(ball);
    if (isLegal(ball) && (asBatter ? ball.runs : conceded(ball)) === 0) duel.dots += 1;
    if (isFour(ball)) duel.fours += 1;
    if (isSix(ball)) duel.sixes += 1;
    if (creditsBowler(ball) && ball.dismissedId === ball.batterId) duel.outs += 1;
    duel.matches.add(match.id);
    duel.lastMet = Math.max(duel.lastMet, when(match));
    map.set(otherId, duel);
  };
  for (const match of matches) {
    for (const innings of match.innings) {
      for (const ball of innings.balls) {
        if (ball.noDelivery || ball.extraType === "penalty") continue;
        if (ball.batterId === myId) add(batting, ball.bowlerId, match, ball, true);
        else if (ball.bowlerId === myId) add(bowling, ball.batterId, match, ball, false);
      }
    }
  }
  return { batting, bowling };
}

type Side = "batting" | "bowling";

function FaceOffTab({ playerId, matches }: { playerId: number; matches: CricketMatch[] }) {
  const nameOf = usePlayerNames();
  const photoOf = usePlayerPhotos();
  const duels = useMemo(() => duelsOf(matches, playerId), [matches, playerId]);
  const [side, setSide] = useState<Side>(duels.batting.size > 0 || duels.bowling.size === 0 ? "batting" : "bowling");
  const [picked, setPicked] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  if (duels.batting.size === 0 && duels.bowling.size === 0) {
    return (
      <NoData icon="fa-people-arrows" title="No face-offs yet">
        Once you've batted or bowled, every bowler and batter you've met shows up here.
      </NoData>
    );
  }

  const term = search.trim().toLowerCase();
  const list = [...duels[side].values()]
    .filter((d) => !term || nameOf(d.otherId).toLowerCase().includes(term))
    .sort((a, b) => b.balls - a.balls || b.runs - a.runs);
  const focus = picked ?? list[0]?.otherId ?? null;

  return (
    <div className="cv-insights">
      {focus !== null && (
        <Rivalry
          otherId={focus}
          name={nameOf(focus)}
          photoUrl={photoOf(focus)}
          batting={duels.batting.get(focus)}
          bowling={duels.bowling.get(focus)}
        />
      )}

      <InsightCard
        icon="fa-people-arrows"
        title={side === "batting" ? "Bowlers you've faced" : "Batters you've bowled to"}
        index={1}
        sub={`${duels[side].size} players · tap one for the full face-off`}
      >
        <div className="cv-perf-seg" role="tablist" aria-label="Face-off side">
          {(["batting", "bowling"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={side === s}
              className={side === s ? "active" : ""}
              onClick={() => {
                setSide(s);
                setPicked(null);
              }}
            >
              {s === "batting" ? `My batting (${duels.batting.size})` : `My bowling (${duels.bowling.size})`}
            </button>
          ))}
        </div>
        <SearchField label="Search players" value={search} onChange={setSearch} />
        {list.length === 0 ? (
          <p className="cv-perf-hint">{term ? `No one called “${search.trim()}”.` : "Nothing here yet."}</p>
        ) : (
          <MoreList
            key={`${side}-${term}`}
            className="cv-perf-log cv-perf-pick"
            items={list}
            render={(d, i) => (
              <li key={d.otherId} style={stagger(i)} className={d.otherId === focus ? "is-picked" : ""}>
                <button type="button" onClick={() => setPicked(d.otherId)} aria-pressed={d.otherId === focus}>
                  <PlayerAvatar name={nameOf(d.otherId)} photoUrl={photoOf(d.otherId)} viewable={false} className="cv-perf-avatar" />
                  <span className="cv-perf-log-text">
                    <strong>{nameOf(d.otherId)}</strong>
                    <small>
                      {side === "batting"
                        ? `SR ${strikeRate(d.runs, d.balls)} · ${d.outs ? `out ${d.outs}×` : "never out"}`
                        : `Econ ${rate(d.runs, d.balls)} · ${d.outs ? `${d.outs} wkt${d.outs > 1 ? "s" : ""}` : "no wicket"}`}
                    </small>
                  </span>
                  <span className="cv-perf-score">
                    {d.runs}
                    <small>({d.balls})</small>
                  </span>
                </button>
              </li>
            )}
          />
        )}
      </InsightCard>
    </div>
  );
}

// Me against one player, both ways round, and who's on top.
function Rivalry({
  otherId,
  name,
  photoUrl,
  batting,
  bowling,
}: {
  otherId: number;
  name: string;
  photoUrl: string | null;
  batting: Duel | undefined;
  bowling: Duel | undefined;
}) {
  const verdict = (d: Duel, asBatter: boolean) => {
    if (d.balls < 6) return { text: "Too few balls to tell", tone: "" };
    const ballsPerOut = d.outs ? d.balls / d.outs : Infinity;
    const sr = (d.runs * 100) / d.balls;
    // Batting: on top when scoring quickly and rarely out; bowling, the reverse.
    const batterAhead = ballsPerOut >= 18 && sr >= 100 ? true : ballsPerOut < 12 || sr < 80 ? false : null;
    if (batterAhead === null) return { text: "Evenly matched", tone: "" };
    const meAhead = asBatter ? batterAhead : !batterAhead;
    return meAhead ? { text: "You're on top", tone: "is-ahead" } : { text: `${name.split(" ")[0]} has the edge`, tone: "is-behind" };
  };

  const half = (d: Duel | undefined, asBatter: boolean) => {
    if (!d) {
      return (
        <div className="cv-perf-duel is-empty">
          <h3 className="cv-ins-label">{asBatter ? `You batting vs ${name}` : `You bowling to ${name}`}</h3>
          <p className="cv-perf-hint">{asBatter ? "You haven't faced them yet." : "You haven't bowled to them yet."}</p>
        </div>
      );
    }
    const v = verdict(d, asBatter);
    return (
      <div className="cv-perf-duel">
        <h3 className="cv-ins-label">
          {asBatter ? `You batting vs ${name}` : `You bowling to ${name}`}
          <span className={`cv-ins-chip ${v.tone}`.trim()}>{v.text}</span>
        </h3>
        <Lead
          items={
            asBatter
              ? [
                  ["Runs (balls)", `${d.runs} (${d.balls})`],
                  ["Strike rate", strikeRate(d.runs, d.balls)],
                  ["Times out", d.outs],
                ]
              : [
                  ["Wickets", d.outs],
                  ["Economy", rate(d.runs, d.balls)],
                  ["Runs (balls)", `${d.runs} (${d.balls})`],
                ]
          }
        />
        <Rest
          items={[
            ["Dot balls", pct(d.dots, d.balls)],
            ["4s / 6s", `${d.fours} / ${d.sixes}`],
            [asBatter ? "Average" : "Balls a wicket", d.outs ? (asBatter ? (d.runs / d.outs).toFixed(1) : (d.balls / d.outs).toFixed(1)) : "–"],
            ["Matches", d.matches.size],
          ]}
        />
      </div>
    );
  };

  const lastMet = Math.max(batting?.lastMet ?? 0, bowling?.lastMet ?? 0);
  return (
    <InsightCard
      icon="fa-bolt"
      index={0}
      title={`You vs ${name}`}
      sub={lastMet ? `Last met ${new Date(lastMet).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}` : undefined}
    >
      <div className="cv-perf-rival-head">
        <PlayerAvatar name={name} photoUrl={photoUrl} className="cv-perf-vs-avatar" />
        <Link to={`/players/${otherId}`} className="cv-perf-more">
          View profile <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </Link>
      </div>
      {half(batting, true)}
      {half(bowling, false)}
    </InsightCard>
  );
}
