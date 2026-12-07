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
import { roleOf } from "../playerRoles";
import { InsightCard, Lead, Rest, Share, stagger } from "../players/InsightCard";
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
  const rival = Number(params.get("rival")) || null;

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
      {/* Who they are, as on My Stats, without the numbers: photo, role, name. */}
      <section className="cricket-home-hero hero-art-career cricket-profile-hero cv-hero-compact cv-perf-hero">
        <div className="cricket-home-hero-top">
          <PlayerAvatar
            name={player.name}
            photoUrl={player.photoUrl}
            className="cricket-player-avatar cricket-home-hero-avatar"
          />
          <div className="cricket-home-hero-name">
            <small>{roleOf(player.role)?.label ?? "Role not set"}</small>
            <h2>{player.name}</h2>
          </div>
        </div>
      </section>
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
            {tab === "faceoff" && (
              <FaceOffTab
                playerId={player.id}
                matches={matches}
                rival={rival}
                onPick={(id) => setParam("rival", id === null ? null : String(id))}
              />
            )}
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

// ---------- Recent form ----------

const FORM = 10;

interface FormBar {
  match: CricketMatch;
  value: number;
  label: string;
  tone: string;
  title: string;
}

// The latest innings or spells as columns, oldest on the left, each one
// opening its match; a dashed line marks the average.
function FormChart({
  index,
  title,
  sub,
  bars: newestFirst,
  average,
  averageLabel,
}: {
  index: number;
  title: string;
  sub: string;
  bars: FormBar[];
  average: number | null;
  averageLabel: string;
}) {
  const bars = [...newestFirst].reverse();
  const top = Math.max(1, average ?? 0, ...bars.map((b) => b.value));
  const height = (n: number) => `${Math.max(4, (n / top) * 100)}%`;
  return (
    <InsightCard icon="fa-chart-column" title={title} sub={sub} index={index}>
      <div className="cv-perf-form" role="list">
        {average !== null && average > 0 && (
          <span className="cv-perf-form-avg" style={{ bottom: `${(average / top) * 100}%` }} aria-hidden="true">
            <small>
              {averageLabel} {average.toFixed(1)}
            </small>
          </span>
        )}
        {bars.map((b, i) => (
          <Link
            key={`${b.match.id}-${i}`}
            role="listitem"
            to={`/matches/${b.match.id}`}
            className={`cv-perf-form-col ${b.tone}`.trim()}
            title={b.title}
            aria-label={b.title}
            style={stagger(i)}
          >
            <span className="cv-perf-form-bar" style={{ height: height(b.value) }}>
              <small>{b.label}</small>
            </span>
          </Link>
        ))}
      </div>
      <p className="cv-perf-form-axis" aria-hidden="true">
        <span>Older</span>
        <span>Latest</span>
      </p>
    </InsightCard>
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

      <FormChart
        index={1}
        title="Recent form"
        sub={`Your last ${Math.min(FORM, innings.length)} innings · runs`}
        average={outs ? runs / outs : null}
        averageLabel="avg"
        bars={innings.slice(0, FORM).map((b) => ({
          match: b.match,
          value: b.runs,
          label: `${b.runs}${b.out ? "" : "*"}`,
          tone: b.runs >= 50 ? "is-big" : b.runs >= 30 ? "is-good" : b.out ? "" : "is-notout",
          title: `${b.runs}${b.out ? "" : "*"} (${b.balls}) vs ${b.opponent}, ${dateText(b.match)}`,
        }))}
      />

      {bands.length > 0 && (
        <InsightCard icon="fa-list-ol" title="By batting position" index={2} sub="Where you came in">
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

      <InsightCard icon="fa-clock-rotate-left" title="Innings by innings" index={3} sub="Newest first">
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

      <FormChart
        index={1}
        title="Recent form"
        sub={`Your last ${Math.min(FORM, spells.length)} spells · wickets`}
        average={wickets / spells.length}
        averageLabel="avg"
        bars={spells.slice(0, FORM).map((s) => ({
          match: s.match,
          value: s.wickets,
          label: `${s.wickets}/${s.runs}`,
          tone: s.wickets >= 3 ? "is-big" : s.wickets > 0 ? "is-good" : "",
          title: `${s.wickets}/${s.runs} in ${oversFrom(s.legalBalls)} overs vs ${s.opponent}, ${dateText(s.match)}`,
        }))}
      />

      <InsightCard icon="fa-clock-rotate-left" title="Spell by spell" index={2} sub="Newest first · overs–maidens–runs–wickets">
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
        <PlayerAvatar name={player.name} photoUrl={photoOf(player.id)} viewable={false} className="cricket-player-avatar cv-perf-avatar" />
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

  const head = (player: CricketPlayer, wins: number, label: string, ahead: boolean) => (
    <div className="cv-perf-vs-side">
      <PlayerAvatar name={player.name} photoUrl={photoOf(player.id) ?? player.photoUrl} className="cricket-player-avatar cv-perf-vs-avatar" />
      <strong>{label}</strong>
      <span className={`cv-perf-vs-tally ${ahead ? "is-ahead" : ""}`.trim()}>{wins}</span>
      <small>figures ahead</small>
    </div>
  );

  return (
    <div className="cv-insights">
      <section className="cv-perf-vs">
        {head(me, myWins, "You", myWins > theirWins)}
        <span className="cv-perf-vs-mark">VS</span>
        {head(other, theirWins, other.name, theirWins > myWins)}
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

// Pick a player from everyone I've met; once picked, the whole tab is the
// two of us: the face-off card and every match we met in.
function FaceOffTab({
  playerId,
  matches,
  rival,
  onPick,
}: {
  playerId: number;
  matches: CricketMatch[];
  rival: number | null;
  onPick: (id: number | null) => void;
}) {
  const nameOf = usePlayerNames();
  const photoOf = usePlayerPhotos();
  const duels = useMemo(() => duelsOf(matches, playerId), [matches, playerId]);
  const [side, setSide] = useState<Side>(duels.batting.size > 0 || duels.bowling.size === 0 ? "batting" : "bowling");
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

  if (rival !== null && (duels.batting.has(rival) || duels.bowling.has(rival))) {
    const batting = duels.batting.get(rival);
    const bowling = duels.bowling.get(rival);
    return (
      <div className="cv-insights">
        <FaceOff
          key={rival}
          playerId={playerId}
          otherId={rival}
          matches={matches}
          initialSide={side}
          batting={batting}
          bowling={bowling}
          onChange={() => onPick(null)}
        />
      </div>
    );
  }

  return (
    <div className="cv-insights">
      <InsightCard
        icon="fa-people-arrows"
        title={side === "batting" ? "Bowlers you've faced" : "Batters you've bowled to"}
        index={0}
        sub={`${duels[side].size} players · pick one for your face-off`}
      >
        <div className="cv-perf-seg" role="tablist" aria-label="Face-off side">
          {(["batting", "bowling"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={side === s}
              className={side === s ? "active" : ""}
              onClick={() => setSide(s)}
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
              <li key={d.otherId} style={stagger(i)}>
                <button type="button" onClick={() => onPick(d.otherId)}>
                  <PlayerAvatar name={nameOf(d.otherId)} photoUrl={photoOf(d.otherId)} viewable={false} className="cricket-player-avatar cv-perf-avatar" />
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

// ---------- One face-off ----------

// The balls one batter faced from one bowler, a match at a time, newest
// match first and in bowling order within it.
function ballsBetween(matches: CricketMatch[], batterId: number, bowlerId: number) {
  return matches
    .map((match) => ({
      match,
      balls: match.innings.flatMap((innings) =>
        innings.balls.filter(
          (b) => !b.noDelivery && b.extraType !== "penalty" && b.batterId === batterId && b.bowlerId === bowlerId,
        ),
      ),
    }))
    .filter((m) => m.balls.length > 0);
}

// A ball as the scorer writes it: •, 1, 4, 6, W, wd, nb, lb.
function ballChip(ball: CricketBall, batterId: number) {
  if (ball.dismissedId === batterId && isWicket(ball)) {
    return creditsBowler(ball) ? { text: "W", tone: "is-w" } : { text: "RO", tone: "is-x" };
  }
  if (ball.extraType === "wide") return { text: ball.extras > 1 ? `${ball.extras - 1}wd` : "wd", tone: "is-x" };
  if (ball.extraType === "no-ball") return { text: ball.runs ? `${ball.runs}nb` : "nb", tone: "is-x" };
  if (ball.extraType === "bye" || ball.extraType === "leg-bye") {
    return { text: `${ball.extras}${ball.extraType === "bye" ? "b" : "lb"}`, tone: "is-dot" };
  }
  if (isSix(ball)) return { text: "6", tone: "is-6" };
  if (isFour(ball)) return { text: "4", tone: "is-4" };
  if (ball.runs === 0) return { text: "•", tone: "is-dot" };
  return { text: String(ball.runs), tone: "" };
}

const OUTCOMES = [
  { key: "w", label: "Wickets", color: "var(--danger, #dc3545)" },
  { key: "dot", label: "Dots", color: "var(--adm-line-strong)" },
  { key: "1", label: "Singles", color: "var(--series-slate)" },
  { key: "23", label: "2s & 3s", color: "rgba(var(--primary-rgb), 0.45)" },
  { key: "4", label: "Fours", color: "var(--primary-fill)" },
  { key: "6", label: "Sixes", color: "rgb(var(--brand-amber-rgb))" },
  { key: "x", label: "Extras", color: "var(--adm-text-2)" },
] as const;

function outcomeOf(ball: CricketBall, batterId: number): (typeof OUTCOMES)[number]["key"] {
  if (ball.dismissedId === batterId && creditsBowler(ball)) return "w";
  if (ball.extraType === "wide" || ball.extraType === "no-ball") return "x";
  if (isSix(ball)) return "6";
  if (isFour(ball)) return "4";
  if (ball.runs === 0) return "dot";
  if (ball.runs === 1) return "1";
  return "23";
}

// Me against one player: who bats and who bowls (switched with the pills),
// the score between us, every ball of it and how those balls went.
function FaceOff({
  playerId,
  otherId,
  matches,
  initialSide,
  batting,
  bowling,
  onChange,
}: {
  playerId: number;
  otherId: number;
  matches: CricketMatch[];
  initialSide: Side;
  batting: Duel | undefined;
  bowling: Duel | undefined;
  onChange: () => void;
}) {
  const nameOf = usePlayerNames();
  const photoOf = usePlayerPhotos();
  const name = nameOf(otherId);
  const first = name.split(" ")[0];
  const [shown, setShown] = useState<Side>(
    (initialSide === "batting" ? batting : bowling) ? initialSide : batting ? "batting" : "bowling",
  );
  const duel = shown === "batting" ? batting : bowling;
  const iBat = shown === "batting";
  const batterId = iBat ? playerId : otherId;
  const bowlerId = iBat ? otherId : playerId;
  const byMatch = useMemo(() => ballsBetween(matches, batterId, bowlerId), [matches, batterId, bowlerId]);

  const verdict = (d: Duel) => {
    if (d.balls < 6) return { text: "Too few balls to tell", tone: "" };
    const ballsPerOut = d.outs ? d.balls / d.outs : Infinity;
    const sr = (d.runs * 100) / d.balls;
    // The batter's on top scoring quickly and rarely out; the bowler, the reverse.
    const batterAhead = ballsPerOut >= 18 && sr >= 100 ? true : ballsPerOut < 12 || sr < 80 ? false : null;
    if (batterAhead === null) return { text: "Evenly matched", tone: "" };
    return batterAhead === iBat ? { text: "You're on top", tone: "is-ahead" } : { text: `${first} has the edge`, tone: "is-behind" };
  };

  const who = (id: number, role: "bat" | "ball") => {
    const mine = id === playerId;
    const body = (
      <>
        <span className="cv-perf-duel-pic">
          <PlayerAvatar name={nameOf(id)} photoUrl={photoOf(id)} viewable={false} className="cricket-player-avatar cv-perf-vs-avatar" />
          <i className={`fa-solid ${role === "bat" ? "fa-baseball-bat-ball" : "fa-baseball"}`} aria-hidden="true"></i>
        </span>
        <strong>
          {mine ? "You" : first}
          {!mine && <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>}
        </strong>
        <small>{role === "bat" ? "Batting" : "Bowling"}</small>
      </>
    );
    return mine ? (
      <div className="cv-perf-duel-who">{body}</div>
    ) : (
      <Link to={`/players/${id}`} className="cv-perf-duel-who" aria-label={`${name}'s profile`}>
        {body}
      </Link>
    );
  };

  const counts = new Map<string, number>();
  for (const { balls } of byMatch) for (const b of balls) counts.set(outcomeOf(b, batterId), (counts.get(outcomeOf(b, batterId)) ?? 0) + 1);
  const delivered = byMatch.reduce((n, m) => n + m.balls.length, 0);
  const lastMet = duel?.lastMet ?? 0;
  const v = duel ? verdict(duel) : null;

  return (
    <div className="cv-insights">
      <div className="cv-perf-seg" role="tablist" aria-label={`You vs ${name}`}>
        {(["batting", "bowling"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={shown === s}
            className={shown === s ? "active" : ""}
            onClick={() => setShown(s)}
          >
            {s === "batting" ? `You bat · ${first} bowls` : `${first} bats · you bowl`}
            {!(s === "batting" ? batting : bowling) && <small> · none</small>}
          </button>
        ))}
      </div>

      {/* The matchup: batter on the left, bowler on the right, the score
          between them in the middle. */}
      <section className="cv-perf-duelhead" style={stagger(0)}>
        {who(batterId, "bat")}
        <div className="cv-perf-duel-score">
          {duel ? (
            <>
              <b>
                {duel.runs}
                {duel.outs ? `/${duel.outs}` : ""}
              </b>
              <small>
                {duel.balls} ball{duel.balls === 1 ? "" : "s"} · {duel.matches.size} match{duel.matches.size === 1 ? "" : "es"}
              </small>
            </>
          ) : (
            <small>{iBat ? `You haven't faced ${first} yet` : `You haven't bowled to ${first} yet`}</small>
          )}
        </div>
        {who(bowlerId, "ball")}
        <div className="cv-perf-duel-foot">
          {v && <span className={`cv-perf-duel-verdict ${v.tone}`.trim()}>{v.text}</span>}
          {lastMet > 0 && (
            <small>
              Last met {new Date(lastMet).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
            </small>
          )}
          <button type="button" onClick={onChange}>
            <i className="fa-solid fa-arrows-rotate" aria-hidden="true"></i> Change player
          </button>
        </div>
      </section>

      {duel && (
        <>
          <InsightCard
            icon="fa-chart-pie"
            title="How the balls went"
            index={1}
            sub={`${delivered} deliveries, ${iBat ? `you facing ${first}` : `${first} facing you`}`}
          >
            <Lead
              items={
                iBat
                  ? [
                      ["Strike rate", strikeRate(duel.runs, duel.balls)],
                      ["Dot balls", pct(duel.dots, duel.balls)],
                      ["Average", duel.outs ? (duel.runs / duel.outs).toFixed(1) : "–"],
                    ]
                  : [
                      ["Economy", rate(duel.runs, duel.balls)],
                      ["Dot balls", pct(duel.dots, duel.balls)],
                      ["Balls a wkt", duel.outs ? (duel.balls / duel.outs).toFixed(1) : "–"],
                    ]
              }
            />
            <Share
              title="Every delivery"
              summary={`${delivered} balls`}
              parts={OUTCOMES.map((o) => ({ label: o.label, value: counts.get(o.key) ?? 0, color: o.color }))}
            />
          </InsightCard>

          <InsightCard icon="fa-list-ol" title="Ball by ball" index={2} sub="Every ball between you, newest match first">
            <MoreList
              className="cv-perf-log cv-perf-overs"
              items={byMatch}
              render={({ match, balls }, i) => {
                const runs = balls.reduce((n, b) => n + (iBat ? b.runs : conceded(b)), 0);
                const legal = balls.filter((b) => (iBat ? b.extraType !== "wide" : isLegal(b))).length;
                const outs = balls.filter((b) => b.dismissedId === batterId && creditsBowler(b)).length;
                return (
                  <li key={match.id} style={stagger(i)}>
                    <Link to={`/matches/${match.id}`}>
                      <span className="cv-perf-log-text">
                        <strong>
                          {dateText(match)} · {runs}
                          {outs ? `/${outs}` : ""} <small>({legal})</small>
                        </strong>
                        <span className="cv-perf-balls">
                          {balls.map((b, j) => {
                            const chip = ballChip(b, batterId);
                            return (
                              <span key={j} className={`cv-perf-ball ${chip.tone}`.trim()}>
                                {chip.text}
                              </span>
                            );
                          })}
                        </span>
                      </span>
                      <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                    </Link>
                  </li>
                );
              }}
            />
          </InsightCard>
        </>
      )}
    </div>
  );
}
