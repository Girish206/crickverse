import { useState } from "react";
import { Link } from "react-router-dom";

import { tournamentLine } from "../tournaments/TournamentCard";
import { useClientErrors } from "../../../api/hooks/cricket/useClientErrors";
import { useCricketMatches } from "../../../api/hooks/cricket/useCricketMatches";
import { useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { useCricketTournaments } from "../../../api/hooks/cricket/useCricketTournaments";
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

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;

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
const compact = (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : n.toLocaleString());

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

// The super admin's home: what's on now, the numbers with this week's
// change, shortcuts to create, what needs looking at, what's next, who's
// new, and the top players this month or of all time.
export function CricketDashboard() {
  const { data: players } = useCricketPlayers();
  const { data: tournaments } = useCricketTournaments();
  const { data: matches, isLoading } = useCricketMatches();
  const { data: errors } = useClientErrors();
  const [create, setCreate] = useState<CreateStep | "player" | null>(null);
  const [period, setPeriod] = useState<"month" | "all">("month");

  const all = matches ?? [];
  const everyone = players ?? [];
  const now = Date.now();
  const tournamentNames = new Map((tournaments ?? []).map((t) => [t.id, tournamentLine(t)]));

  const live = all.filter((m) => m.status === "live");
  const upcoming = all.filter((m) => m.status === "scheduled").sort((a, b) => byDate(a.scheduledAt, b.scheduledAt));
  const results = all
    .filter((m) => m.status === "completed" || m.status === "abandoned")
    .sort((a, b) => byDate(b.scheduledAt ?? b.createdAt, a.scheduledAt ?? a.createdAt))
    .slice(0, 4);
  const played = all.filter((m) => m.status === "completed");
  const thisWeek = (m: CricketMatch) => now - matchTime(m) <= WEEK;
  const totalRuns = all.reduce((sum, m) => sum + matchRuns(m), 0);
  const weekRuns = all.filter(thisWeek).reduce((sum, m) => sum + matchRuns(m), 0);
  const newPlayers = everyone.filter((p) => joinedTime(p) && now - joinedTime(p) <= WEEK).length;
  const running = new Set(
    all.filter((m) => m.tournamentId !== null && (m.status === "live" || m.status === "scheduled")).map((m) => m.tournamentId),
  ).size;

  const tiles = [
    { label: "Players", value: everyone.length, icon: "fa-users", tone: "red", change: newPlayers ? `+${newPlayers} this week` : "None new this week" },
    { label: "Tournaments", value: tournaments?.length ?? 0, icon: "fa-trophy", tone: "gold", change: `${running} running` },
    {
      label: "Matches played",
      value: played.length,
      icon: "fa-baseball-bat-ball",
      tone: "blue",
      change: `+${played.filter(thisWeek).length} this week`,
    },
    { label: "Runs scored", value: compact(totalRuns), icon: "fa-chart-line", tone: "green", change: `+${compact(weekRuns)} this week` },
  ];

  // Jobs for the admin, each with how many and where to deal with it.
  const attention = [
    {
      count: errors?.length ?? 0,
      title: "App errors",
      note: "Crash reports to check",
      icon: "fa-triangle-exclamation",
      tone: "red",
      to: "/database",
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
      count: everyone.filter((p) => p.hasLogin === false).length,
      title: "Players without a login",
      note: "Can't see their own stats yet",
      icon: "fa-key",
      tone: "grey",
      to: "/players",
    },
  ].filter((item) => item.count > 0);

  const recentPlayers = [...everyone].filter(joinedTime).sort((a, b) => joinedTime(b) - joinedTime(a)).slice(0, 4);
  const performerMatches = period === "all" ? all : all.filter((m) => now - matchTime(m) <= MONTH);

  const card = (m: CricketMatch) => (
    <MatchCard key={m.id} match={m} tournamentName={m.tournamentId === null ? undefined : tournamentNames.get(m.tournamentId)} />
  );
  const today = new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

  return (
    <ListCard title="Dashboard" icon="fa-solid fa-chart-pie" subtitle={`${greeting()} · ${today}`} plain>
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

            <div className="cdash-next">
              <HomeSection title="Up next" icon="fa-solid fa-clock" tone="next" link={{ to: "/matches", label: "All matches" }}>
                {upcoming.length === 0 ? (
                  <p className="admin-hint mb-0">Nothing scheduled.</p>
                ) : (
                  <HomeRail>{upcoming.slice(0, 4).map(card)}</HomeRail>
                )}
              </HomeSection>
            </div>

            <div className="cdash-results">
              <HomeSection title="Recent results" icon="fa-solid fa-flag-checkered" tone="last" link={{ to: "/matches", label: "History" }}>
                {results.length === 0 ? (
                  <p className="admin-hint mb-0">No completed matches yet.</p>
                ) : (
                  <HomeRail>{results.map(card)}</HomeRail>
                )}
              </HomeSection>
            </div>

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
