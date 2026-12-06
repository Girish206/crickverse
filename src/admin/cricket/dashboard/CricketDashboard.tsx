import { useState } from "react";
import { Link } from "react-router-dom";

import { tournamentLine } from "../tournaments/TournamentCard";
import { useClientErrors } from "../../../api/hooks/cricket/useClientErrors";
import { useCricketMatches } from "../../../api/hooks/cricket/useCricketMatches";
import { useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { useCricketTournaments } from "../../../api/hooks/cricket/useCricketTournaments";
import { useDbStats } from "../../../api/hooks/cricket/useDbStats";
import type { CricketMatch, CricketPlayer, CricketPlayerJoinedVia } from "../../../api/types";
import { ListCard } from "../../components/ListCard";
import { BottomSheet } from "../BottomSheet";
import { HomeRail, HomeSection, LiveCount } from "../HomeSection";
import { LeaderboardGrid } from "../leaderboard/CricketLeaderboard";
import { MatchCard } from "../matches/matchUi";
import { CricketPlayerForm } from "../players/CricketPlayerForm";
import { PlayerAvatar } from "../players/PlayerAvatar";
import { CreateSheets, type CreateStep } from "../QuickCreate";
import "../../dms/css/adminDisplays.css";
import "../../admin.css";
import "../cricket.css";
import "./dashboard.css";
import { Loader } from "../../components/Loader";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
// A live match with no score change for this long has probably been left.
const STUCK_AFTER = 3 * HOUR;
// A scheduled match this far past its start time and still not started.
const OVERDUE_AFTER = 2 * HOUR;
const WEEKS_SHOWN = 8;

const byDate = (a: string | null, b: string | null) =>
  (a ? new Date(a).getTime() : Infinity) - (b ? new Date(b).getTime() : Infinity);

// When a match happened, for "this week" and "this month": when it finished,
// else when it was set for, else when it was made.
const matchTime = (m: CricketMatch) => new Date(m.completedAt ?? m.scheduledAt ?? m.createdAt).getTime();
const joinedTime = (p: CricketPlayer) => {
  const at = p.joined?.at ?? p.createdAt;
  return at ? new Date(at).getTime() : 0;
};
const matchRuns = (m: CricketMatch) =>
  m.innings.reduce((s, inn) => s + inn.balls.reduce((r, ball) => r + ball.runs + ball.extras, 0), 0);
const isDone = (m: CricketMatch) => m.status === "completed" || m.status === "abandoned";
const compact = (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : n.toLocaleString());
const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const shortDate = (time: number) => new Date(time).toLocaleDateString(undefined, { day: "numeric", month: "short" });

function bytes(n: number) {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

function uptime(seconds: number) {
  const days = Math.floor(seconds / 86_400);
  return days >= 1 ? `${days} day${days === 1 ? "" : "s"}` : `${Math.max(1, Math.floor(seconds / 3600))} h`;
}

const JOINED: Record<CricketPlayerJoinedVia, string> = {
  "signed-up": "Signed up",
  invited: "Joined from an invite",
  "login-given": "Login given",
  "not-joined": "Added to the list",
};

function ago(time: number) {
  const minutes = Math.round((Date.now() - time) / 60_000);
  if (minutes < 60) return minutes < 1 ? "just now" : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : days < 7 ? `${days} days ago` : new Date(time).toLocaleDateString();
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

// A small weekly bar chart: one series, the latest week called out, each
// bar's figure on hover and for screen readers.
function WeeklyBars({ title, weeks }: { title: string; weeks: { start: number; count: number }[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const latest = weeks[weeks.length - 1];
  const total = weeks.reduce((sum, w) => sum + w.count, 0);
  return (
    <figure className="cdash-chart">
      <figcaption>
        <span>{title}</span>
        <strong>{latest.count}</strong>
        <small>this week · {total} in {weeks.length} weeks</small>
      </figcaption>
      <div className="cdash-bars" role="list">
        {weeks.map((week, i) => {
          const label = `${shortDate(week.start)}: ${week.count}`;
          return (
            <div key={week.start} className="cdash-bar" role="listitem" title={label} aria-label={label}>
              <span className={i === weeks.length - 1 ? "is-latest" : ""} style={{ height: `${(week.count / max) * 100}%` }}></span>
            </div>
          );
        })}
      </div>
      <div className="cdash-bars-axis" aria-hidden="true">
        <span>{shortDate(weeks[0].start)}</span>
        <span>This week</span>
      </div>
    </figure>
  );
}

// The super admin's home: the numbers with this week's change, shortcuts,
// what needs fixing, today's games, tournaments under way, how the app is
// growing, who's scoring, who's new, the server, and the top players.
export function CricketDashboard() {
  const { data: players } = useCricketPlayers();
  const { data: tournaments } = useCricketTournaments();
  const { data: matches, isLoading } = useCricketMatches();
  const { data: errors } = useClientErrors();
  const { data: db } = useDbStats();
  const [create, setCreate] = useState<CreateStep | "player" | null>(null);
  const [period, setPeriod] = useState<"month" | "all">("month");

  const all = matches ?? [];
  const everyone = players ?? [];
  const now = Date.now();
  const tournamentNames = new Map((tournaments ?? []).map((t) => [t.id, tournamentLine(t)]));

  const live = all.filter((m) => m.status === "live");
  const upcoming = all
    .filter((m) => m.status === "scheduled" && (!m.scheduledAt || !sameDay(new Date(m.scheduledAt), new Date())))
    .sort((a, b) => byDate(a.scheduledAt, b.scheduledAt));
  const results = all
    .filter(isDone)
    .sort((a, b) => byDate(b.scheduledAt ?? b.createdAt, a.scheduledAt ?? a.createdAt))
    .slice(0, 4);
  const played = all.filter((m) => m.status === "completed");
  const thisWeek = (m: CricketMatch) => now - matchTime(m) <= WEEK;
  const totalRuns = all.reduce((sum, m) => sum + matchRuns(m), 0);
  const weekRuns = all.filter(thisWeek).reduce((sum, m) => sum + matchRuns(m), 0);
  const newPlayers = everyone.filter((p) => joinedTime(p) && now - joinedTime(p) <= WEEK).length;

  // Tournaments under way: not marked finished, with matches still to play.
  const underWay = (tournaments ?? [])
    .map((t) => {
      const own = all.filter((m) => m.tournamentId === t.id);
      const done = own.filter(isDone).length;
      const next = own.filter((m) => m.status === "scheduled" && m.scheduledAt).sort((a, b) => byDate(a.scheduledAt, b.scheduledAt))[0];
      return { t, total: own.length, done, live: own.some((m) => m.status === "live"), next };
    })
    .filter((row) => !row.t.finishedAt && row.total > 0 && row.done < row.total)
    .sort((a, b) => Number(b.live) - Number(a.live) || b.done / b.total - a.done / a.total);

  const tiles = [
    { label: "Players", value: everyone.length, icon: "fa-users", tone: "red", change: newPlayers ? `+${newPlayers} this week` : "None new this week" },
    { label: "Tournaments", value: tournaments?.length ?? 0, icon: "fa-trophy", tone: "gold", change: `${underWay.length} under way` },
    {
      label: "Matches played",
      value: played.length,
      icon: "fa-baseball-bat-ball",
      tone: "blue",
      change: `+${played.filter(thisWeek).length} this week`,
    },
    { label: "Runs scored", value: compact(totalRuns), icon: "fa-chart-line", tone: "green", change: `+${compact(weekRuns)} this week` },
  ];

  // Possible duplicates: players listed more than once under the same name.
  const nameCounts = new Map<string, number>();
  everyone.forEach((p) => nameCounts.set(nameKey(p.name), (nameCounts.get(nameKey(p.name)) ?? 0) + 1));
  const duplicateNames = [...nameCounts.values()].filter((n) => n > 1).length;
  const stuck = live.filter((m) => now - new Date(m.updatedAt ?? m.createdAt).getTime() > STUCK_AFTER);
  const overdue = all.filter((m) => m.status === "scheduled" && m.scheduledAt && now - new Date(m.scheduledAt).getTime() > OVERDUE_AFTER);

  // Jobs for the admin, most urgent first, each with how many and where to
  // deal with it. A single match opens that match.
  const attention = [
    {
      count: stuck.length,
      title: "Live matches gone quiet",
      note: "No score for 3 hours or more",
      icon: "fa-satellite-dish",
      tone: "red",
      to: stuck.length === 1 ? `/matches/${stuck[0].id}` : "/matches",
    },
    {
      count: errors?.length ?? 0,
      title: "App errors",
      note: "Crash reports to check",
      icon: "fa-triangle-exclamation",
      tone: "red",
      to: "/database",
    },
    {
      count: overdue.length,
      title: "Matches not started",
      note: "Past their start time",
      icon: "fa-hourglass-half",
      tone: "gold",
      to: overdue.length === 1 ? `/matches/${overdue[0].id}` : "/matches",
    },
    {
      count: all.filter((m) => m.status === "scheduled" && !m.scheduledAt).length,
      title: "Matches without a time",
      note: "Scheduled, but no date set",
      icon: "fa-clock",
      tone: "gold",
      to: "/matches",
    },
    {
      count: (tournaments ?? []).filter((t) => t.generatedAt === null).length,
      title: "Tournaments without teams",
      note: "Teams not made yet",
      icon: "fa-shield-halved",
      tone: "blue",
      to: "/tournaments",
    },
    {
      count: duplicateNames,
      title: "Possible duplicate players",
      note: "Same name listed more than once",
      icon: "fa-clone",
      tone: "blue",
      to: "/players",
    },
    {
      count: everyone.filter((p) => p.hasLogin === false).length,
      title: "Players without a login",
      note: "Can't see their own stats yet",
      icon: "fa-key",
      tone: "grey",
      to: "/players",
    },
  ].filter((item) => item.count > 0);

  // Today's games, in start order: live first, then by time.
  const today = all
    .filter((m) => m.status === "live" || (m.scheduledAt && sameDay(new Date(m.scheduledAt), new Date())))
    .sort((a, b) => Number(b.status === "live") - Number(a.status === "live") || byDate(a.scheduledAt, b.scheduledAt));

  // The last eight weeks, oldest first, for the growth charts.
  const weekStarts = Array.from({ length: WEEKS_SHOWN }, (_, i) => now - (WEEKS_SHOWN - i) * WEEK);
  const perWeek = (times: number[]) =>
    weekStarts.map((start) => ({ start, count: times.filter((time) => time > start && time <= start + WEEK).length }));
  const matchWeeks = perWeek(played.map(matchTime));
  const playerWeeks = perWeek(everyone.map(joinedTime).filter(Boolean));

  // The people who scored the most matches this month.
  const scorerCounts = new Map<string, number>();
  all
    .filter((m) => now - matchTime(m) <= MONTH)
    .forEach((m) => new Set(m.scoredByNames ?? []).forEach((name) => scorerCounts.set(name, (scorerCounts.get(name) ?? 0) + 1)));
  const scorers = [...scorerCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  const recentPlayers = [...everyone].filter(joinedTime).sort((a, b) => joinedTime(b) - joinedTime(a)).slice(0, 4);
  const performerMatches = period === "all" ? all : all.filter((m) => now - matchTime(m) <= MONTH);

  const card = (m: CricketMatch) => (
    <MatchCard key={m.id} match={m} tournamentName={m.tournamentId === null ? undefined : tournamentNames.get(m.tournamentId)} />
  );
  const dateLine = new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const disk = db?.totals;

  return (
    <ListCard title="Dashboard" icon="fa-solid fa-chart-pie" subtitle={`${greeting()} · ${dateLine}`} plain>
      <div className="cricket-home cdash">
        <div className="cdash-tiles">
          {tiles.map((tile) => (
            <div key={tile.label} className={`cdash-tile is-${tile.tone}`}>
              <span className="cdash-icon" aria-hidden="true">
                <i className={`fa-solid ${tile.icon}`}></i>
              </span>
              <strong>{tile.value}</strong>
              <span className="cdash-tile-label">{tile.label}</span>
              <small>{tile.change}</small>
            </div>
          ))}
        </div>

        <div className="cdash-actions">
          {[
            { step: "match" as const, label: "New match", icon: "fa-baseball-bat-ball" },
            { step: "tournament" as const, label: "New tournament", icon: "fa-trophy" },
            { step: "player" as const, label: "Add player", icon: "fa-user-plus" },
          ].map((action) => (
            <button key={action.step} type="button" className="cdash-action" onClick={() => setCreate(action.step)}>
              <span className="cdash-action-icon" aria-hidden="true">
                <i className={`fa-solid ${action.icon}`}></i>
              </span>
              {action.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <Loader />
        ) : (
          <div className="cdash-grid">
            <div className="cdash-col is-main">
              {live.length > 0 && (
                <div className="cdash-live">
                  <HomeSection
                    title="Live now"
                    icon="fa-solid fa-tower-broadcast"
                    tone="live"
                    badge={<LiveCount count={live.length} />}
                    link={{ to: "/matches", label: "All matches" }}
                  >
                    <HomeRail>{live.map(card)}</HomeRail>
                  </HomeSection>
                </div>
              )}

              <section className="cdash-today">
                <div className="cdash-head">
                  <h2>Today</h2>
                  <Link to="/matches" className="admin-link">
                    All matches
                  </Link>
                </div>
                <div className="cdash-panel">
                  {today.length === 0 ? (
                    <p className="cdash-clear">No matches today.</p>
                  ) : (
                    today.map((m) => (
                      <Link key={m.id} to={`/matches/${m.id}`} className="cdash-row">
                        <span className="cdash-time">
                          {m.status === "live" ? <span className="cdash-live-dot">Live</span> : m.scheduledAt ? clock(m.scheduledAt) : ""}
                        </span>
                        <span className="cdash-row-text">
                          <strong>
                            {m.teams[0]?.name ?? "TBC"} vs {m.teams[1]?.name ?? "TBC"}
                          </strong>
                          <small>
                            {isDone(m)
                              ? m.resultText ?? "Finished"
                              : [m.tournamentId === null ? null : tournamentNames.get(m.tournamentId), m.venue].filter(Boolean).join(" · ") || `${m.overs} overs`}
                          </small>
                        </span>
                        <i className="fa-solid fa-chevron-right cdash-chevron" aria-hidden="true"></i>
                      </Link>
                    ))
                  )}
                </div>
              </section>

              <div className="cdash-next">
                <HomeSection title="Up next" icon="fa-solid fa-clock" tone="next" link={{ to: "/matches", label: "All matches" }}>
                  {upcoming.length === 0 ? (
                    <p className="admin-hint mb-0">Nothing else scheduled.</p>
                  ) : (
                    <HomeRail>{upcoming.slice(0, 4).map(card)}</HomeRail>
                  )}
                </HomeSection>
              </div>

              <section className="cdash-tours">
                <div className="cdash-head">
                  <h2>Tournaments under way</h2>
                  <Link to="/tournaments" className="admin-link">
                    All tournaments
                  </Link>
                </div>
                <div className="cdash-panel">
                  {underWay.length === 0 ? (
                    <p className="cdash-clear">No tournaments under way.</p>
                  ) : (
                    underWay.slice(0, 5).map(({ t, total, done, live: isLive, next }) => (
                      <Link key={t.id} to={`/tournaments/${t.id}`} className="cdash-row cdash-tour">
                        <span className="cdash-row-text">
                          <strong>
                            {tournamentLine(t)}
                            {isLive && <span className="cdash-live-dot">Live</span>}
                          </strong>
                          <span className="cdash-progress" aria-hidden="true">
                            <span style={{ width: `${(done / total) * 100}%` }}></span>
                          </span>
                          <small>
                            {done} of {total} played{next?.scheduledAt ? ` · next ${shortDate(new Date(next.scheduledAt).getTime())}` : ""}
                          </small>
                        </span>
                        <i className="fa-solid fa-chevron-right cdash-chevron" aria-hidden="true"></i>
                      </Link>
                    ))
                  )}
                </div>
              </section>

              <div className="cdash-results">
                <HomeSection title="Recent results" icon="fa-solid fa-flag-checkered" tone="last" link={{ to: "/matches", label: "History" }}>
                  {results.length === 0 ? (
                    <p className="admin-hint mb-0">No completed matches yet.</p>
                  ) : (
                    <HomeRail>{results.map(card)}</HomeRail>
                  )}
                </HomeSection>
              </div>

            </div>
            <div className="cdash-col is-side">
              <section className="cdash-attn">
                <div className="cdash-head">
                  <h2>Needs attention</h2>
                </div>
                <div className="cdash-panel">
                  {attention.length === 0 ? (
                    <p className="cdash-clear">
                      <i className="fa-solid fa-circle-check" aria-hidden="true"></i> All clear, nothing to look at.
                    </p>
                  ) : (
                    attention.map((item) => (
                      <Link key={item.title} to={item.to} className="cdash-row">
                        <span className={`cdash-icon is-${item.tone}`} aria-hidden="true">
                          <i className={`fa-solid ${item.icon}`}></i>
                        </span>
                        <span className="cdash-row-text">
                          <strong>{item.title}</strong>
                          <small>{item.note}</small>
                        </span>
                        <span className={`cdash-count is-${item.tone}`}>{item.count}</span>
                        <i className="fa-solid fa-chevron-right cdash-chevron" aria-hidden="true"></i>
                      </Link>
                    ))
                  )}
                </div>
              </section>

              <section className="cdash-growth">
                <div className="cdash-head">
                  <h2>Growth</h2>
                  <small className="cdash-head-note">Last {WEEKS_SHOWN} weeks</small>
                </div>
                <div className="cdash-panel cdash-charts">
                  <WeeklyBars title="Matches played" weeks={matchWeeks} />
                  <WeeklyBars title="New players" weeks={playerWeeks} />
                </div>
              </section>

              <section className="cdash-scorers">
                <div className="cdash-head">
                  <h2>Most active scorers</h2>
                  <small className="cdash-head-note">Last 30 days</small>
                </div>
                <div className="cdash-panel">
                  {scorers.length === 0 ? (
                    <p className="cdash-clear">Nobody has scored a match this month.</p>
                  ) : (
                    scorers.map(([name, count]) => (
                      <div key={name} className="cdash-row">
                        <PlayerAvatar name={name} viewable={false} className="cdash-avatar" />
                        <span className="cdash-row-text">
                          <strong>{name}</strong>
                        </span>
                        <small className="cdash-when">
                          {count} match{count === 1 ? "" : "es"}
                        </small>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="cdash-players">
                <div className="cdash-head">
                  <h2>New players</h2>
                  <Link to="/players" className="admin-link">
                    All players
                  </Link>
                </div>
                <div className="cdash-panel">
                  {recentPlayers.length === 0 ? (
                    <p className="cdash-clear">No players yet.</p>
                  ) : (
                    recentPlayers.map((player) => (
                      <div key={player.id} className="cdash-row">
                        <PlayerAvatar name={player.name} photoUrl={player.photoUrl} className="cdash-avatar" />
                        <span className="cdash-row-text">
                          <strong>{player.name}</strong>
                          <small>{JOINED[player.joined?.via ?? "not-joined"]}</small>
                        </span>
                        <small className="cdash-when">{ago(joinedTime(player))}</small>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="cdash-system">
                <div className="cdash-head">
                  <h2>System</h2>
                  <Link to="/database" className="admin-link">
                    Database
                  </Link>
                </div>
                <div className="cdash-panel cdash-stats">
                  <div>
                    <small>Database</small>
                    <strong>{disk ? bytes(disk.totalSize) : "–"}</strong>
                  </div>
                  <div>
                    <small>Disk used</small>
                    <strong>
                      {disk?.fsUsedSize && disk.fsTotalSize ? `${Math.round((disk.fsUsedSize / disk.fsTotalSize) * 100)}%` : "–"}
                    </strong>
                  </div>
                  <div>
                    <small>Response</small>
                    <strong>{db ? `${db.pingMs} ms` : "–"}</strong>
                  </div>
                  <div>
                    <small>Up for</small>
                    <strong>{db?.server ? uptime(db.server.uptimeSeconds) : "–"}</strong>
                  </div>
                </div>
              </section>

            </div>
            <section className="cdash-top">
              <div className="cdash-head">
                <h2>Top performers</h2>
                <div className="admin-segmented cdash-period" role="radiogroup" aria-label="Top performers over">
                  {(
                    [
                      ["month", "This month"],
                      ["all", "All time"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={period === value}
                      className={period === value ? "active" : ""}
                      onClick={() => setPeriod(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <LeaderboardGrid matches={performerMatches} limit={3} only={["MVP", "Most Runs", "Most Wickets"]} />
              <Link to="/leaderboard" className="admin-link cdash-more">
                Full leaderboard
              </Link>
            </section>
          </div>
        )}
      </div>

      {create === "player" ? (
        <BottomSheet title="New Player" onClose={() => setCreate(null)}>
          <CricketPlayerForm onSaved={() => setCreate(null)} />
        </BottomSheet>
      ) : (
        <CreateSheets step={create} onClose={() => setCreate(null)} />
      )}
    </ListCard>
  );
}
