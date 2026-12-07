import { useState, type ReactElement, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useMyFollows } from "../../../api/hooks/cricket/useCricketFollows";
import { useTournamentsMatches } from "../../../api/hooks/cricket/useCricketMatches";
import { useCricketMe } from "../../../api/hooks/cricket/useCricketPlayers";
import { useCricketTournaments } from "../../../api/hooks/cricket/useCricketTournaments";
import type { CricketMatch, CricketMe, CricketTournament } from "../../../api/types";
import { useAdminAuth } from "../../../context/AdminAuthContext";
import { ListCard } from "../../components/ListCard";
import { HomeRail, HomeSection, LiveCount } from "../HomeSection";
import { PillSelect } from "../PillSelect";
import { useTips, type TipStep } from "../TipsTour";
import { MatchesBoard } from "../matches/CricketMatchesList";
import { MatchCard, type MatchTag } from "../matches/matchUi";
import { roleMarkOf, teamKeyOf, usePlayerNames } from "../matches/matchUtils";
import { PlayerProfileView } from "../players/PlayerProfilePage";
import { onSide, playerLine as myLine, playerOfMatch, playerStats } from "../stats";
import { TeamFootnote, TournamentCard, TournamentsBoard, tournamentLine, tournamentPhase } from "../tournaments/TournamentCard";
import { PlayerAvatar } from "../players/PlayerAvatar";
import { HomeBadgeNews } from "../players/BadgeNews";
import { roleOf } from "../playerRoles";
import "../../dms/css/adminDisplays.css";
import "../../admin.css";
import "../cricket.css";
import { Loader } from "../../components/Loader";
import { Button } from "../../components/Button";
import { BottomSheet } from "../BottomSheet";
import { CreateSavedTeamForm } from "../teams/SavedTeamPage";
import { TeamMark } from "../teams/TeamMark";
import { BannerCount, FormLine, Scoreline, SummaryBanner, WinRing, type FormResult } from "./SummaryBanner";
import { useSwipeTabs } from "../../useSwipeTabs";
import { SwipePanels } from "../../SwipePanels";
import { EmptyAction, EmptyState } from "../../components/EmptyState";

// The main menu pages' titles: icon (as in the sidebar) and what each is for.
type PageTitle = { title: string; icon: string; subtitle: string };
const TITLES = {
  home: { title: "Home", icon: "fa-solid fa-house", subtitle: "Live games, what's next and the players you follow" },
  stats: { title: "My Stats", icon: "fa-solid fa-id-card", subtitle: "Your whole career: every tournament and friendly match" },
  matches: { title: "My Matches", icon: "fa-solid fa-baseball-bat-ball", subtitle: "Every game you've played, organised or followed" },
  tournaments: { title: "My Tournaments", icon: "fa-solid fa-medal", subtitle: "The tournaments you play in, run or follow" },
  teams: { title: "My Teams", icon: "fa-solid fa-people-group", subtitle: "The sides you've turned out for" },
} satisfies Record<string, PageTitle>;

// /: super admins start on the dashboard; players get their home page.
export function CricketHome() {
  const { admin } = useAdminAuth();
  return admin?.isSuperAdmin ? <Navigate to="/dashboard" replace /> : <PlayerHome />;
}

function PlayerHome() {
  const { me, fallback } = useMyCricket(TITLES.home);
  if (!me) return fallback;
  return <HomeFeed me={me} />;
}

// Loads the signed-in player, or explains why there isn't one.
export function useMyCricket(title: PageTitle): { me: CricketMe; fallback: null } | { me: null; fallback: ReactElement } {
  const { data: me, isLoading } = useCricketMe();
  const { admin } = useAdminAuth();
  if (isLoading || !me) {
    // The whole page's loader (as on a match or tournament page), not a
    // short card around it.
    return { me: null, fallback: <Loader page /> };
  }
  if (!me.player) {
    return {
      me: null,
      fallback: (
        <ListCard {...title} className="cv-me">
          <EmptyState icon="fa-link-slash" tone="warning" title="Your account isn't linked to a player yet">
            <p className="mb-0">
              {me.accountMobile
                ? `No player has your mobile number (${me.accountMobile}). `
                : "Your account has no mobile number. "}
              {admin?.isSuperAdmin
                ? "Add your mobile number to your Girish Creations account (Admin Accounts there) and to your player in Players — the same number links them."
                : "Check the mobile number in My Profile, or ask the organiser to add it to your player."}
            </p>
          </EmptyState>
        </ListCard>
      ),
    };
  }
  return { me, fallback: null };
}

// My whole profile, as anyone sees it on /players/:id: stats, matches,
// tournaments, insights and badges, a tab each.
export function MyCricketStats() {
  const { me, fallback } = useMyCricket(TITLES.stats);
  if (!me) return fallback;
  return (
    <ListCard {...TITLES.stats} plain className="cv-me">
      <PlayerProfileView player={me.player!} matches={me.matches} tournaments={me.tournaments} header={null} />
    </ListCard>
  );
}

// The players I follow, and their lines in a match: "Asha: 23 (15) · Ravi".
function useFollowedPlayerLines() {
  const { data: mine } = useMyFollows();
  const nameOf = usePlayerNames();
  const followedIds = (mine?.follows ?? []).filter((f) => f.kind === "player").map((f) => f.targetId);
  const footnote = (match: CricketMatch) => {
    const lines = followedIds
      .filter((id) => match.teams.some((team) => onSide(team, id)))
      .map((id) => {
        const line = myLine(match, id);
        const name = nameOf(id) + roleMarkOf(match, id);
        return line ? `${name}: ${line}` : name;
      });
    return lines.length ? lines.join(" · ") : null;
  };
  return { followedIds, footnote };
}

const scheduledTime = (m: CricketMatch) => (m.scheduledAt ? new Date(m.scheduledAt).getTime() : Infinity);
const playedAt = (m: CricketMatch) => new Date(m.scheduledAt ?? m.createdAt).getTime();
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

// When an upcoming match starts: "Today, 5:30 pm", "Tomorrow, 9:00 am",
// "In 3 days", else "Sat, 2 Nov".
function startsText(m: CricketMatch) {
  if (!m.scheduledAt) return "Date not set";
  const at = new Date(m.scheduledAt);
  const time = at.toLocaleTimeString(undefined, { hour: "numeric", hour12: true, minute: "2-digit" });
  const days = Math.round((startOfDay(at) - startOfDay(new Date())) / 86400000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Tom, ${time}`;
  if (days > 1 && days < 7) return `In ${days} days`;
  return at.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

// My last five completed matches' results, newest first, for my side.
function formOf(matches: CricketMatch[], playerId: number): FormResult[] {
  return matches
    .filter((m) => m.status === "completed" && m.teams.some((t) => onSide(t, playerId)))
    .sort((a, b) => playedAt(b) - playedAt(a))
    .slice(0, 5)
    .map((m) => (m.winner === null ? "T" : onSide(m.teams[m.winner], playerId) ? "W" : "L"));
}

// Top of the home page: who I am, my career in four numbers and my form.
function HomeHero({ me }: { me: CricketMe }) {
  const player = me.player!;
  const stats = playerStats(me.matches).get(player.id);
  const role = roleOf(player.role);
  const numbers = [
    { label: "Matches", value: stats?.matches ?? 0 },
    { label: "Runs", value: stats?.runs ?? 0 },
    { label: "Wickets", value: stats?.wickets ?? 0 },
    { label: "POTM", value: stats?.playerOfMatch ?? 0, title: "Player of the Match" },
  ];
  return (
    <section className="cricket-home-hero hero-art-home cv-hero-compact" data-tour="hero">
      <div className="cricket-home-hero-top">
        <PlayerAvatar
          name={player.name}
          photoUrl={player.photoUrl}
          className="cricket-player-avatar cricket-home-hero-avatar"
        />
        <div className="cricket-home-hero-name">
          <small>
            {greeting()}
            {role && <> · {role.label}</>}
          </small>
          <h1>{player.name}</h1>
          <FormLine form={formOf(me.matches, player.id)} label="Form" />
        </div>
        <Link to="/me" className="cricket-home-hero-link" aria-label="My stats">
          <span>My stats</span> <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </Link>
      </div>
      <Scoreline stats={numbers} />
    </section>
  );
}

const HOME_TIPS: TipStep[] = [
  {
    target: "hero",
    title: "Your cricket at a glance",
    text: "Your matches, runs, wickets and Player of the Match awards. Tap My stats for the full numbers.",
  },
  {
    target: "create",
    title: "Start a match or tournament",
    text: "Tap + to set up a quick match or a whole tournament. You organise it, and you (or the scorers you pick) score it live.",
  },
  {
    target: "nav",
    title: "Get around",
    text: "Your matches, tournaments, teams and stats are all here — including the ones you follow or organise.",
  },
  {
    target: "following",
    title: "Follow players",
    text: "Matches of the players you follow show up here. Tap Manage to find players — follow tournaments and teams from their ⚙ menu.",
  },
  {
    target: "account",
    title: "Your account",
    text: "Edit your profile, photo and playing role, share RunMitra with friends, or sign out. The moon button switches dark mode.",
  },
];

// Home page: only what's happening with my cricket now — me, what's live,
// my next fixtures, my last result, my running tournaments, and the latest
// results of the players I follow. Creating things is in the + menu, my QR
// on My Profile and my bests on My Stats, so they aren't repeated here.
function HomeFeed({ me }: { me: CricketMe }) {
  const tips = useTips("home", HOME_TIPS);
  const { data: tournaments } = useCricketTournaments();
  const { followedIds, footnote } = useFollowedPlayerLines();
  const tournamentNames = new Map(
    [...(tournaments ?? []), ...me.tournaments, ...me.followedTournaments].map((t) => [t.id, tournamentLine(t)]),
  );
  const playerId = me.player!.id;
  const nameOf = usePlayerNames();
  const mine = [...new Map([...me.matches, ...organisingMatches(me)].map((m) => [m.id, m])).values()];
  const mineIds = new Set(mine.map((m) => m.id));
  const following = followingMatches(me).filter((m) => !mineIds.has(m.id));

  // Tournaments the player is in (from me.tournaments or teams roster)
  const myTournaments = [
    ...new Map(
      [
        ...me.tournaments,
        ...(tournaments ?? []).filter((t) => t.teams.some((team) => team.playerIds.includes(playerId))),
      ].map((t) => [t.id, t]),
    ).values(),
  ];
  const myTournamentIds = new Set(myTournaments.map((t) => t.id));
  const tournamentMatchesQueries = useTournamentsMatches(myTournaments.map((t) => t.id));
  const tournamentMatches = tournamentMatchesQueries.flatMap((q) => q.data ?? []);
  const tournamentLive = tournamentMatches.filter((m) => m.status === "live");

  // Why a match is on the page: the side I play for, what I do in it, his tournament, or a follow.
  const tagOf = (m: CricketMatch): MatchTag => {
    const team = m.teams.find((t) => onSide(t, playerId));
    if (team) return { tone: "mine", icon: "fa-solid fa-user", label: `Playing · ${team.name}` };
    if (me.createdMatches.some((c) => c.id === m.id)) {
      return { tone: "organising", icon: "fa-solid fa-clipboard-list", label: "You're organising" };
    }
    if (me.scoringMatches.some((s) => s.id === m.id)) {
      return { tone: "organising", icon: "fa-solid fa-pen", label: "You're scoring" };
    }
    if (m.tournamentId !== null && myTournamentIds.has(m.tournamentId)) {
      return {
        tone: "mine",
        icon: "fa-solid fa-trophy",
        label: tournamentNames.get(m.tournamentId) ?? "Your tournament",
      };
    }
    return { tone: "following", icon: "fa-solid fa-star", label: "Following" };
  };
  const noteOf = (m: CricketMatch) => {
    const line = myLine(m, playerId);
    if (line) return `You: ${line}`;
    if (mineIds.has(m.id) || (m.tournamentId !== null && myTournamentIds.has(m.tournamentId))) {
      return null;
    }
    return footnote(m);
  };
  const card = (m: CricketMatch, aside?: string) => (
    <MatchCard
      key={m.id}
      match={m}
      tournamentName={m.tournamentId === null ? undefined : tournamentNames.get(m.tournamentId)}
      tag={{ ...tagOf(m), aside }}
      footnote={noteOf(m)}
    />
  );

  const live = [
    ...new Map([...mine, ...tournamentLive, ...following].map((m) => [m.id, m])).values(),
  ].filter((m) => m.status === "live");
  // Up next: my own two next fixtures — ones I play in first, then ones I
  // organise or score, soonest first within each. Followed players' fixtures
  // aren't mine to get ready for, so they stay off.
  const rank = (m: CricketMatch) => (m.teams.some((t) => onSide(t, playerId)) ? 0 : 1);
  const next = mine
    .filter((m) => m.status === "scheduled")
    .sort((a, b) => rank(a) - rank(b) || scheduledTime(a) - scheduledTime(b))
    .slice(0, 2);
  // The players I follow: their three latest results (live ones are already
  // in Live now), not a whole board.
  const followedResults = me.followedPlayerMatches
    .filter((m) => (m.status === "completed" || m.status === "abandoned") && !mineIds.has(m.id))
    .sort((a, b) => playedAt(b) - playedAt(a))
    .slice(0, 3);
  const lastResult = me.matches
    .filter((m) => m.status === "completed" || m.status === "abandoned")
    .sort((a, b) => playedAt(b) - playedAt(a))[0];
  // The latest two (by start date) of my ongoing or upcoming tournaments.
  const runningTournaments = me.tournaments
    .filter((t) => ["ongoing", "upcoming"].includes(tournamentPhase(t, [...mine, ...tournamentMatches, ...following])))
    .sort((a, b) => (b.startDate ?? b.createdAt).localeCompare(a.startDate ?? a.createdAt))
    .slice(0, 2);

  return (
    <div className="cricket-home is-feed">
      {tips.element}
      <HomeHero me={me} />

      {live.length > 0 && (
        <HomeSection
          title="Live now"
          icon="fa-solid fa-tower-broadcast"
          tone="live"
          badge={<LiveCount count={live.length} />}
        >
          <HomeRail>{live.map((m) => card(m))}</HomeRail>
        </HomeSection>
      )}

      {next.length > 0 && (
        <HomeSection title="Up next" icon="fa-solid fa-clock" tone="next" link={{ to: "/my-matches", label: "All matches" }}>
          <HomeRail>{next.map((m) => card(m, startsText(m)))}</HomeRail>
        </HomeSection>
      )}

      {lastResult && (
        <HomeSection title="Your last match" icon="fa-solid fa-flag-checkered" tone="last" link={{ to: "/my-matches", label: "History" }}>
          <div className="cricket-match-grid">{card(lastResult)}</div>
        </HomeSection>
      )}

      {runningTournaments.length > 0 && (
        <HomeSection title="Your tournaments" icon="fa-solid fa-medal" tone="tournaments" link={{ to: "/my-tournaments", label: "See all" }}>
          <HomeRail>
            {runningTournaments.map((t) => (
              <TournamentCard
                key={t.id}
                tournament={t}
                matchCount={[...me.matches, ...tournamentMatches].filter((m) => m.tournamentId === t.id).length}
                matches={[...mine, ...tournamentMatches, ...following]}
                footnote={<TeamFootnote team={t.teams.find((team) => team.playerIds.includes(playerId)) ?? null} />}
              />
            ))}
          </HomeRail>
        </HomeSection>
      )}

      <HomeBadgeNews playerId={playerId} followedIds={followedIds} nameOf={nameOf} />

      <HomeSection title="Players you follow" icon="fa-solid fa-users" tone="following" link={{ to: "/following", label: "Manage" }} tour="following">
        {followedIds.length === 0 ? (
          <EmptyState
            icon="fa-users"
            title="You don't follow any players yet"
            compact
            action={<EmptyAction to="/following">Find players to follow</EmptyAction>}
          >
            Follow players to see their matches here.
          </EmptyState>
        ) : followedResults.length === 0 ? (
          <EmptyState icon="fa-baseball-bat-ball" tone="neutral" title="No results yet" compact>
            Matches from the players you follow show up here.
          </EmptyState>
        ) : (
          <HomeRail>{followedResults.map((m) => card(m))}</HomeRail>
        )}
      </HomeSection>
    </div>
  );
}


type Show = "mine" | "following" | "organising";

// "Organising" also lists what they were made a scorer of, once each.
const organisingMatches = (me: CricketMe) => [
  ...new Map([...me.createdMatches, ...me.scoringMatches].map((m) => [m.id, m])).values(),
];
const organisingTournaments = (me: CricketMe) => [
  ...new Map([...me.createdTournaments, ...me.scoringTournaments].map((t) => [t.id, t])).values(),
];

// Playing / Following / Organising dropdown in the header of My Matches and
// My Tournaments. Organising shows up once they've created something.
function ShowSelect({ value, onChange, followingCount, organisingCount }: {
  value: Show;
  onChange: (value: Show) => void;
  followingCount: number;
  organisingCount: number;
}) {
  return (
    <PillSelect
      label="Show"
      value={value}
      options={[
        { value: "mine", label: "Playing" },
        { value: "following", label: `Following (${followingCount})` },
        ...(organisingCount > 0 ? [{ value: "organising" as const, label: `Organising (${organisingCount})` }] : []),
      ]}
      onChange={onChange}
    />
  );
}

const nothingFollowed = (what: string) => (
  <EmptyState
    icon="fa-heart"
    title={`You don't follow any ${what} yet`}
    action={<EmptyAction to="/following">Find some to follow</EmptyAction>}
  >
    Follow them to keep up with their matches and results.
  </EmptyState>
);

// Matches of followed tournaments and teams plus followed players, once each, newest first.
function followingMatches(me: CricketMe) {
  const byId = new Map([...me.followedMatches, ...me.followedPlayerMatches].map((m) => [m.id, m]));
  const when = (m: CricketMatch) => m.scheduledAt ?? m.createdAt;
  return [...byId.values()].sort((a, b) => when(b).localeCompare(when(a)));
}

// My Matches' banner: the win rate as a ring, won / lost / tied / Player of
// the Match beside it, and the last five results (newest first) below. The
// match count is on the All tab just under it.
function RecordHero({
  played,
  won,
  lost,
  potm,
  form,
}: {
  played: number;
  won: number;
  lost: number;
  potm: number;
  form: FormResult[];
}) {
  return (
    <SummaryBanner
      art="my-matches"
      lead={<WinRing won={won} played={played} />}
      stats={[
        { label: "Won", value: won },
        { label: "Lost", value: lost },
        { label: "Tied", title: "Tied or no result", value: played - won - lost },
        { label: "POTM", title: "Player of the Match", value: potm },
      ]}
    >
      <FormLine form={form} />
    </SummaryBanner>
  );
}

export function MyCricketMatches() {
  const { me, fallback } = useMyCricket(TITLES.matches);
  if (!me) return fallback;
  return <MyMatchesFeed me={me} />;
}

function MyMatchesFeed({ me }: { me: CricketMe }) {
  const [show, setShow] = useState<Show>("mine");
  const { data: tournaments } = useCricketTournaments();
  const { followedIds, footnote } = useFollowedPlayerLines();
  const playerId = me.player!.id;
  const following = followingMatches(me);

  // Tournaments the player is in (from me.tournaments or teams roster)
  const myTournaments = [
    ...new Map(
      [
        ...me.tournaments,
        ...(tournaments ?? []).filter((t) => t.teams.some((team) => team.playerIds.includes(playerId))),
      ].map((t) => [t.id, t]),
    ).values(),
  ];
  const tournamentMatchesQueries = useTournamentsMatches(myTournaments.map((t) => t.id));
  const tournamentMatches = tournamentMatchesQueries.flatMap((q) => q.data ?? []);

  const tournamentsById = new Map((tournaments ?? []).map((t) => [t.id, t]));

  // Matches I am playing, played, or need to be played:
  const isPlayingOrNeedsToPlay = (m: CricketMatch) => {
    // 1. Direct lineup check
    if (m.teams.some((team) => onSide(team, playerId))) return true;
    // 2. Tournament match where player belongs to one of the competing teams
    if (m.tournamentId !== null) {
      const tour = tournamentsById.get(m.tournamentId);
      if (tour) {
        const myTeamIndices = tour.teams
          .map((team, idx) => (team.playerIds.includes(playerId) ? idx : -1))
          .filter((idx) => idx !== -1);
        if (m.teams.some((team) => myTeamIndices.includes(team.teamIndex))) return true;
      }
    }
    return false;
  };

  // Matches I am playing, played, or need to be played:
  const playingMatches = [
    ...new Map([...me.matches, ...tournamentMatches].filter(isPlayingOrNeedsToPlay).map((m) => [m.id, m])).values(),
  ];

  const tournamentNames = new Map(
    [...(tournaments ?? []), ...me.tournaments, ...me.followedTournaments, ...organisingTournaments(me)].map((t) => [
      t.id,
      t.name,
    ]),
  );
  const played = playingMatches.filter((m) => m.status === "completed");
  const won = played.filter((m) => m.winner !== null && onSide(m.teams[m.winner], playerId)).length;
  const potm = playingMatches.filter((m) => playerOfMatch(m) === playerId).length;
  return (
    <ListCard
      {...TITLES.matches}
      plain
      className="cv-me"
      action={
        <ShowSelect
          value={show}
          onChange={setShow}
          followingCount={following.length}
          organisingCount={organisingMatches(me).length}
        />
      }
    >
      {show === "mine" ? (
        <>
          {/* Your own record, so only on the Playing side. */}
          <RecordHero
            played={played.length}
            won={won}
            lost={played.filter((m) => m.winner !== null && !onSide(m.teams[m.winner], playerId)).length}
            potm={potm}
            form={[...played]
              .sort((a, b) => playedAt(b) - playedAt(a))
              .slice(0, 5)
              .map((m): FormResult => (m.winner === null ? "T" : onSide(m.teams[m.winner], playerId) ? "W" : "L"))}
          />
          <MatchesBoard
            key="mine"
            matches={playingMatches}
            tournamentNames={tournamentNames}
            footnote={(match) => {
              const line = myLine(match, playerId);
              return line ? `You: ${line}` : null;
            }}
          />
        </>
      ) : show === "organising" ? (
        <MatchesBoard key="organising" matches={organisingMatches(me)} tournamentNames={tournamentNames} />
      ) : me.followedTournaments.length === 0 && followedIds.length === 0 ? (
        nothingFollowed("tournaments, teams or players")
      ) : (
        <MatchesBoard key="following" matches={following} tournamentNames={tournamentNames} footnote={footnote} />
      )}
    </ListCard>
  );
}

export function MyCricketTournaments() {
  const [show, setShow] = useState<Show>("mine");
  const { me, fallback } = useMyCricket(TITLES.tournaments);
  if (!me) return fallback;
  const playerId = me.player!.id;
  const allMatches = [
    ...new Map([...me.matches, ...me.followedMatches, ...organisingMatches(me)].map((m) => [m.id, m])).values(),
  ];
  const card = (footnote: (tournament: CricketTournament) => ReactNode) => (tournament: CricketTournament) => (
    <TournamentCard
      key={tournament.id}
      tournament={tournament}
      matchCount={allMatches.filter((m) => m.tournamentId === tournament.id).length}
      matches={allMatches}
      footnote={footnote(tournament)}
    />
  );
  const shown =
    show === "mine" ? me.tournaments : show === "organising" ? organisingTournaments(me) : me.followedTournaments;
  const phases = shown.map((t) => tournamentPhase(t, allMatches));
  const inPhase = (phase: string) => phases.filter((p) => p === phase).length;

  return (
    <ListCard
      {...TITLES.tournaments}
      plain
      className="cv-me"
      action={
        <ShowSelect
          value={show}
          onChange={setShow}
          followingCount={me.followedTournaments.length}
          organisingCount={organisingTournaments(me).length}
        />
      }
    >
      {shown.length > 0 && (
        <SummaryBanner
          art="my-tournaments"
          lead={<BannerCount value={shown.length} label={shown.length === 1 ? "Tournament" : "Tournaments"} />}
          stats={[
            { label: "Ongoing", value: inPhase("ongoing") },
            { label: "Upcoming", value: inPhase("upcoming") },
            { label: "Completed", value: inPhase("completed") },
            // Only when there are some: four figures beside the count is the most a phone fits.
            ...(inPhase("setup") > 0 ? [{ label: "Setting up", value: inPhase("setup") }] : []),
          ]}
        />
      )}
      {show === "mine" ? (
        <TournamentsBoard
          key="mine"
          matches={allMatches}
          tournaments={me.tournaments}
          empty="You haven't been picked for a tournament yet."
          renderCard={card((tournament) => {
            const myTeam = tournament.teams.find((team) => team.playerIds.includes(playerId));
            return <TeamFootnote team={myTeam ?? null} />;
          })}
        />
      ) : show === "organising" ? (
        <TournamentsBoard
          key="organising"
          matches={allMatches}
          tournaments={organisingTournaments(me)}
          empty="You haven't created or been made a scorer of a tournament yet."
          renderCard={card(() => null)}
        />
      ) : me.followedTournaments.length === 0 ? (
        nothingFollowed("tournaments")
      ) : (
        <TournamentsBoard
          key="following"
          matches={allMatches}
          tournaments={me.followedTournaments}
          empty={null}
          renderCard={card(() => null)}
        />
      )}
    </ListCard>
  );
}

interface MyTeam {
  key: string;
  name: string;
  // The tournament it plays in; null for friendly (one-off) match sides.
  tournamentName: string | null;
  // A team made outside any tournament (CricketSavedTeam).
  saved?: boolean;
  logoUrl: string | null;
  role: string;
  playerCount: number;
  matches: CricketMatch[];
  // The team's profile page.
  link: string | null;
}

function roleIn(team: { captainId?: number | null; viceCaptainId?: number | null; keeperId?: number | null }, id: number) {
  if (team.captainId === id) return "Captain";
  if (team.viceCaptainId === id) return "Vice-captain";
  if (team.keeperId === id) return "Wicket-keeper";
  return "Player";
}

// Every team I've played for or am on, once each by teamKeyOf: tournament
// teams (their rosters, plus sides I played tournament matches for), then
// friendly sides. A one-off side picked from a tournament team counts as
// that team.
function myTeams(me: CricketMe, playerId: number, tournamentsById: Map<number, CricketTournament>): MyTeam[] {
  const teams = new Map<string, MyTeam>();
  // Off the roster (e.g. a substitute), the newest match's side gives the
  // name, role and squad size.
  const tournamentTeam = (tournamentId: number, index: number, side?: CricketMatch["teams"][number]): MyTeam => {
    const tournament = tournamentsById.get(tournamentId);
    const team = tournament?.teams[index];
    const source = team?.playerIds.includes(playerId) || !side ? team : side;
    return {
      key: `t:${tournamentId}:${index}`,
      name: team?.name ?? side?.name ?? "Team",
      tournamentName: tournament?.name ?? "Tournament",
      logoUrl: team?.logoUrl ?? side?.logoUrl ?? null,
      role: source ? roleIn(source, playerId) : "Player",
      playerCount: source?.playerIds.length ?? 0,
      matches: [],
      link: `/tournaments/${tournamentId}/teams/${index}`,
    };
  };
  // Teams I made or play for outside any tournament, even before a match.
  for (const team of me.savedTeams) {
    teams.set(team.teamKey, {
      key: team.teamKey,
      name: team.name,
      tournamentName: null,
      saved: true,
      logoUrl: team.logoUrl,
      role: team.playerIds.includes(playerId) ? roleIn(team, playerId) : "Organiser",
      playerCount: team.playerIds.length,
      matches: [],
      link: `/teams/saved/${team.id}`,
    });
  }
  for (const tournament of me.tournaments) {
    tournament.teams.forEach((team, index) => {
      if (team.playerIds.includes(playerId)) {
        teams.set(`t:${tournament.id}:${index}`, tournamentTeam(tournament.id, index));
      }
    });
  }
  const when = (m: CricketMatch) => m.scheduledAt ?? m.createdAt;
  for (const match of [...me.matches].sort((a, b) => when(b).localeCompare(when(a)))) {
    const slot = match.teams.findIndex((team) => onSide(team, playerId));
    if (slot === -1) continue;
    const side = match.teams[slot];
    const key = teamKeyOf(match, slot);
    let team = teams.get(key);
    if (!team) {
      const fromTournament = /^t:(\d+):(\d+)$/.exec(key);
      team = fromTournament
        ? tournamentTeam(Number(fromTournament[1]), Number(fromTournament[2]), side)
        : {
            key,
            name: side.name,
            tournamentName: null,
            logoUrl: side.logoUrl ?? null,
            // The newest match comes first, so it sets the role and squad size.
            role: roleIn(side, playerId),
            playerCount: side.playerIds.length,
            matches: [],
            link: `/teams/friendly/${encodeURIComponent(side.name.trim())}`,
          };
      teams.set(key, team);
    }
    team.matches.push(match);
  }
  const all = [...teams.values()];
  return [...all.filter((t) => t.tournamentName !== null), ...all.filter((t) => t.tournamentName === null)];
}

// The other side in every match I played, once each by teamKeyOf, newest
// first — with those matches, for my head-to-head against them.
function opponentTeams(me: CricketMe, playerId: number, tournamentsById: Map<number, CricketTournament>, mine: Set<string>) {
  const teams = new Map<string, MyTeam>();
  const when = (m: CricketMatch) => m.scheduledAt ?? m.createdAt;
  for (const match of [...me.matches].sort((a, b) => when(b).localeCompare(when(a)))) {
    const slot = match.teams.findIndex((team) => onSide(team, playerId));
    if (slot === -1) continue;
    const key = teamKeyOf(match, 1 - slot);
    if (mine.has(key)) continue;
    let team = teams.get(key);
    if (!team) {
      const side = match.teams[1 - slot];
      const tournament = match.tournamentId === null ? undefined : tournamentsById.get(match.tournamentId);
      team = {
        key,
        name: side.name,
        tournamentName: match.tournamentId === null ? null : (tournament?.name ?? "Tournament"),
        logoUrl: side.logoUrl ?? null,
        role: "Opponent",
        playerCount: tournament?.teams[side.teamIndex]?.playerIds.length ?? side.playerIds.length,
        matches: [],
        link:
          match.tournamentId === null
            ? `/teams/friendly/${encodeURIComponent(side.name.trim())}`
            : `/tournaments/${match.tournamentId}/teams/${side.teamIndex}`,
      };
      teams.set(key, team);
    }
    team.matches.push(match);
  }
  return [...teams.values()];
}

// The tournament teams I follow, with their matches (from the tournaments
// and teams I follow, and the ones I play in).
function followedTeams(
  me: CricketMe,
  follows: { kind: string; targetId: number; teamIndex: number | null }[],
  tournamentsById: Map<number, CricketTournament>,
) {
  const pool = [...new Map([...me.followedMatches, ...me.matches].map((m) => [m.id, m])).values()];
  return follows.flatMap((follow): MyTeam[] => {
    if (follow.kind !== "team" || follow.teamIndex === null) return [];
    const tournament = tournamentsById.get(follow.targetId);
    const team = tournament?.teams[follow.teamIndex];
    if (!tournament || !team) return [];
    return [
      {
        key: `t:${tournament.id}:${follow.teamIndex}`,
        name: team.name,
        tournamentName: tournament.name,
        logoUrl: team.logoUrl ?? null,
        role: "Following",
        playerCount: team.playerIds.length,
        matches: pool.filter((m) => m.tournamentId === tournament.id && m.teams.some((t) => t.teamIndex === follow.teamIndex)),
        link: `/tournaments/${tournament.id}/teams/${follow.teamIndex}`,
      },
    ];
  });
}

// A team's completed matches, and how many it won and lost (by teamKeyOf).
function teamRecord(team: MyTeam) {
  const played = team.matches.filter((m) => m.status === "completed");
  const won = played.filter((m) => m.winner !== null && teamKeyOf(m, m.winner) === team.key).length;
  const lost = played.filter((m) => m.winner !== null && teamKeyOf(m, m.winner) !== team.key).length;
  return { played: played.length, won, lost };
}

const LEAD_ROLES = ["Captain", "Vice-captain", "Wicket-keeper", "Organiser"];

// A team's card: its badge, where it plays and my role in it, then its
// record (players, matches, won, win rate) and a won / lost bar. An
// opponent's shows my head-to-head against it instead.
function TeamCard({ team }: { team: MyTeam }) {
  const navigate = useNavigate();
  const { played, won, lost } = teamRecord(team);
  const opponent = team.role === "Opponent";
  // An opponent's figures are mine against it.
  const [mineWon, mineLost] = opponent ? [lost, won] : [won, lost];
  // Back on the team / match page returns here.
  const open = () => team.link && navigate(team.link, { state: { from: "/my-teams" } });
  const stats = [
    { label: "Players", value: team.playerCount },
    { label: opponent ? "Met" : "Matches", value: team.matches.length },
    { label: opponent ? "You won" : "Won", value: mineWon },
    { label: "Win rate", value: played > 0 ? `${Math.round((mineWon / played) * 100)}%` : "–" },
  ];
  return (
    <div
      className="cv-team-card"
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => e.key === "Enter" && open()}
    >
      <div className="cv-team-card-head">
        <TeamMark className="cv-team-card-logo" name={team.name} logoUrl={team.logoUrl} />
        <span className="cv-team-card-name">
          <h3>{team.name}</h3>
          <small>
            <i className={`fa-solid ${team.tournamentName ? "fa-trophy" : "fa-handshake"}`} aria-hidden="true"></i>
            <span>{team.tournamentName ?? (team.saved ? "Your team" : "Friendly matches")}</span>
          </small>
        </span>
        <span
          className={`cv-team-role ${LEAD_ROLES.includes(team.role) ? "is-lead" : team.role === "Player" ? "" : "is-plain"}`.trim()}
        >
          {team.role === "Captain" && <i className="fa-solid fa-star" aria-hidden="true"></i>}
          {team.role}
        </span>
      </div>
      <dl className="cv-team-stats">
        {stats.map((s) => (
          <div key={s.label}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>
      {played > 0 && (
        <>
          {/* Won, tied and lost as rounded pieces of one bar; a piece with
              nothing in it is left out, so no empty gap shows. */}
          <div className="cv-team-bar" role="img" aria-label={`${mineWon} won, ${mineLost} lost of ${played}`}>
            {mineWon > 0 && <span className="is-won" style={{ flexGrow: mineWon }}></span>}
            {played - mineWon - mineLost > 0 && <span className="is-tied" style={{ flexGrow: played - mineWon - mineLost }}></span>}
            {mineLost > 0 && <span className="is-lost" style={{ flexGrow: mineLost }}></span>}
          </div>
          <div className="cv-team-bar-legend">
            <span className="is-won">{mineWon} won</span>
            {played - mineWon - mineLost > 0 && <span className="is-tied">{played - mineWon - mineLost} tied</span>}
            <span className="is-lost">{mineLost} lost</span>
          </div>
        </>
      )}
    </div>
  );
}

// My Teams' banner for the list on show: how many teams, their matches and
// my wins and losses with them (against them, for opponents).
function TeamsBanner({ teams, filter }: { teams: MyTeam[]; filter: TeamFilter }) {
  const records = teams.map(teamRecord);
  const sum = (pick: (r: ReturnType<typeof teamRecord>) => number) => records.reduce((n, r) => n + pick(r), 0);
  const played = sum((r) => r.played);
  // Against opponents, their losses are my wins.
  const won = filter === "opponents" ? sum((r) => r.lost) : sum((r) => r.won);
  const lost = filter === "opponents" ? sum((r) => r.won) : sum((r) => r.lost);
  const captain = teams.filter((t) => t.role === "Captain").length;
  return (
    <SummaryBanner
      art="my-teams"
      lead={<WinRing won={won} played={played} against={filter === "opponents"} />}
      stats={[
        { label: "Teams", value: teams.length },
        { label: "Played", value: played, title: "Completed matches" },
        { label: "Won", value: won },
        filter === "mine" ? { label: "Captain", title: "Teams you captain", value: captain } : { label: "Lost", value: lost },
      ]}
    />
  );
}

type TeamFilter = "mine" | "opponents" | "following";

const TEAM_FILTERS: { value: TeamFilter; label: string }[] = [
  { value: "mine", label: "My Teams" },
  { value: "opponents", label: "Opponents" },
  { value: "following", label: "Following" },
];

const NO_TEAMS: Record<TeamFilter, { icon: string; title: string; hint: ReactNode }> = {
  mine: { icon: "fa-people-group", title: "You're not on a team yet", hint: "Create one with Create Team." },
  opponents: { icon: "fa-shield-halved", title: "No opponents yet", hint: "Teams you play against show up here." },
  following: {
    icon: "fa-heart",
    title: "You don't follow any teams yet",
    hint: (
      <>
        Follow one from its ⚙ menu, or <Link to="/following">find some to follow</Link>.
      </>
    ),
  },
};

export function MyCricketTeams() {
  const [filter, setFilter] = useState<TeamFilter>("mine");
  const swipeRef = useSwipeTabs(TEAM_FILTERS.map((f) => f.value), filter, setFilter);
  const [creating, setCreating] = useState(false);
  const { me, fallback } = useMyCricket(TITLES.teams);
  const { data: tournaments } = useCricketTournaments();
  const { data: follows } = useMyFollows();
  if (!me) return fallback;
  const playerId = me.player!.id;
  // Tournaments I played a match in without being on its roster may only be in the full list.
  const tournamentsById = new Map(
    [...(tournaments ?? []), ...me.followedTournaments, ...organisingTournaments(me), ...me.tournaments].map((t) => [t.id, t]),
  );
  const mine = myTeams(me, playerId, tournamentsById);
  const lists: Record<TeamFilter, MyTeam[]> = {
    mine,
    opponents: opponentTeams(me, playerId, tournamentsById, new Set(mine.map((team) => team.key))),
    following: followedTeams(me, follows?.follows ?? [], tournamentsById),
  };
  const visible = lists[filter];
  return (
    <ListCard
      {...TITLES.teams}
      plain
      className="cv-me"
      action={
        <Button variant="primary" onClick={() => setCreating(true)}>
          <i className="fa-solid fa-plus" aria-hidden="true"></i> Create Team
        </Button>
      }
    >
      {creating && (
        <BottomSheet title="New Team" icon="fa-solid fa-people-group" onClose={() => setCreating(false)}>
          <CreateSavedTeamForm onSaved={() => setCreating(false)} />
        </BottomSheet>
      )}
      {visible.length > 0 && <TeamsBanner teams={visible} filter={filter} />}
      <div className="cricket-squad-toolbar">
        <div ref={swipeRef} className="admin-segmented cricket-tabs cricket-text-tabs" role="tablist" aria-label="Teams">
          {TEAM_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={filter === f.value}
              className={filter === f.value ? "active" : ""}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
              <span className="cricket-tab-count">{lists[f.value].length}</span>
            </button>
          ))}
        </div>
      </div>
      <SwipePanels swipe={swipeRef} values={TEAM_FILTERS.map((f) => f.value)} current={filter}>
        {(filter) =>
          lists[filter].length === 0 ? (
            <EmptyState icon={NO_TEAMS[filter].icon} title={NO_TEAMS[filter].title}>
              {NO_TEAMS[filter].hint}
            </EmptyState>
          ) : (
            <div className="cv-team-grid">
              {lists[filter].map((team) => (
                <TeamCard key={team.key} team={team} />
              ))}
            </div>
          )
        }
      </SwipePanels>
    </ListCard>
  );
}
