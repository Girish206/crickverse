import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  useCricketTournament,
  useCricketTournaments,
  useDeleteCricketTournament,
  useRemoveCricketTeam,
  useSetCricketTournamentScorers,
  useUpdateCricketTournament,
} from "../../../api/hooks/cricket/useCricketTournaments";
import { sameTarget, useMyFollows } from "../../../api/hooks/cricket/useCricketFollows";
import { useCricketMe } from "../../../api/hooks/cricket/useCricketPlayers";
import { isGeneratedTeam, type CricketFollowTarget, type CricketMatch, type CricketTournament } from "../../../api/types";
import { confirmAction } from "../../components/confirmDelete";
import { countsForTable, pointsTable } from "../stats";
import { AutoNextRounds } from "../format/AutoNextRounds";
import { ListCard } from "../../components/ListCard";
import { LoadProblem } from "../LoadProblem";
import { useSwipeTabs } from "../../useSwipeTabs";
import { PageHeader } from "../../components/PageHeader";
import { Button } from "../../components/Button";
import { BottomSheet } from "../BottomSheet";
import { CricketTournamentForm, tournamentInputOf } from "./CricketTournamentForm";
import { confirmTournamentDelete } from "./confirmTournamentDelete";
import { OrganisersSheet } from "./OrganisersSheet";
import { ExistingTeamPicker, MAX_TEAMS, ScanTeamSheet, TeamForm } from "./CricketTeamTools";
import { useAdminAuth } from "../../../context/AdminAuthContext";
import { canManageTournament } from "../canManage";
import { useCricketMatches } from "../../../api/hooks/cricket/useCricketMatches";
import { MatchesBoard } from "../matches/CricketMatchesList";
import { CricketMatchForm } from "../matches/CricketMatchForm";
import { LeaderboardGrid, TournamentHeroes } from "../leaderboard/CricketLeaderboard";
import { useMvpLock } from "../matches/useMvpLock";
import { FormatView } from "../format/FormatView";
import { TournamentBanner } from "./TournamentBanner";
import { TournamentInfo } from "./TournamentInfo";
import { hasChampion, seasonOf } from "./TournamentCard";
import { TournamentPlayers } from "./TournamentPlayers";
import { AuctionPanel } from "./AuctionPanel";
import { TournamentStats } from "./TournamentStats";
import { TOURNAMENT_SHARE_HEADINGS } from "./tournamentTabCards";
import { tournamentFinished, tournamentStarted } from "./tournamentLifecycle";
import { NrrCalculatorSheet } from "./NrrCalculatorSheet";
import { NrrGuide } from "../leaderboard/NrrGuide";
import { FollowButton, useFollowMenuItem } from "../follow/FollowButton";
import { SettingsMenu } from "../SettingsMenu";
import { ScorersSheet } from "../ScorersSheet";
import { TournamentShareSheet } from "./TournamentShareSheet";
import { AwardBannersSheet } from "./AwardBannersSheet";
import { TournamentGoLiveSheet } from "../matches/GoLiveSheet";
import { TournamentBannerHead } from "../matches/AwardShare";
import { useTips, type TipStep } from "../TipsTour";
import "../../dms/css/adminDisplays.css";
import "../../admin.css";
import "../cricket.css";
import { Loader } from "../../components/Loader";
import { TeamMark } from "../teams/TeamMark";
import { SwipePanels } from "../../SwipePanels";
import { useAppText } from "../appText";
import { EmptyState } from "../../components/EmptyState";
import { RowActions } from "../../components/RowActions";

type Tab = "info" | "teams" | "players" | "auction" | "matches" | "points" | "heroes" | "stats" | "totals";

// The player auction is switched off for now; flip to bring its tab back.
const AUCTION_ENABLED = false;

// How the teams are filled: generated from matched sets, or built by hand
// (new teams or copies of other tournaments' teams).

type TeamModal = { kind: "new" } | { kind: "existing" } | { kind: "scan" };

// Same underlined, sticky tabs as the match page.
const TABS: { value: Tab; label: string }[] = [
  { value: "info", label: "Profile" },
  { value: "matches", label: "Matches" },
  { value: "teams", label: "Teams" },
  { value: "players", label: "Players" },
  { value: "auction", label: "Auction" },
  { value: "points", label: "Points Table" },
  { value: "heroes", label: "Heroes" },
  { value: "stats", label: "Leaderboard" },
  { value: "totals", label: "Stats" },
];

function sameMembers(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

// The Teams tab: one card per team — initial, name, player count and
// record — opening the team's own page (CricketTeamPage).
// Organisers also see whether each team was generated or built by hand.
function TeamCards({
  tournament,
  matches,
  showKind = false,
  onRemove,
  removing = false,
}: {
  tournament: CricketTournament;
  matches: CricketMatch[];
  showKind?: boolean;
  // Organisers: a delete button on teams that have no matches yet.
  onRemove?: (teamIndex: number) => void;
  removing?: boolean;
}) {
  const record = new Map(pointsTable(tournament, matches).map((row) => [row.teamIndex, row]));
  const withMatches = new Set(matches.flatMap((match) => match.teams.map((t) => t.teamIndex)));
  return (
    <div className="cricket-team-cards">
      {tournament.teams.map((team, teamIndex) => {
        const row = record.get(teamIndex);
        const generated = isGeneratedTeam(team);
        const kind = generated ? "Balanced by the app" : "Picked by hand";
        return (
          <Link key={teamIndex} to={`/tournaments/${tournament.id}/teams/${teamIndex}`} className="cricket-team-card">
            <TeamMark className="cricket-team-card-logo" name={team.name} logoUrl={team.logoUrl}>
              {showKind && (
                <span className="cricket-team-card-kind" title={kind}>
                  <i className={`fa-solid ${generated ? "fa-wand-magic-sparkles" : "fa-hand"}`}></i>
                </span>
              )}
            </TeamMark>
            <span className="cricket-team-card-text">
              <strong>
                {team.name}
                {showKind && <span className="visually-hidden"> ({kind})</span>}
              </strong>
              <small>
                {team.playerIds.length} player{team.playerIds.length === 1 ? "" : "s"}
                {row && row.played > 0 && ` · W${row.won} L${row.lost} · ${row.points} pts`}
              </small>
            </span>
            {onRemove && !withMatches.has(teamIndex) && (
              <button
                type="button"
                className="cricket-icon-btn text-danger"
                title={`Delete ${team.name}`}
                aria-label={`Delete ${team.name}`}
                disabled={removing}
                onClick={(e) => {
                  // The card is a link: don't open the team.
                  e.preventDefault();
                  e.stopPropagation();
                  onRemove(teamIndex);
                }}
              >
                <i className="fa-solid fa-trash" aria-hidden="true"></i>
              </button>
            )}
            <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </Link>
        );
      })}
    </div>
  );
}

// Under the points table (and under Add Teams): a tappable card for each
// tool — icon, name, what it's for. `featured` fills the icon in.
function NrrToolCard({
  icon,
  title,
  text,
  onClick,
  disabled = false,
  featured = false,
}: {
  icon: string;
  title: string;
  text: string;
  onClick: () => void;
  disabled?: boolean;
  featured?: boolean;
}) {
  return (
    <button
      type="button"
      className={`cricket-nrr-tool ${featured ? "is-featured" : ""}`.trim()}
      title={text}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="cricket-nrr-tool-icon" aria-hidden="true">
        <i className={`fa-solid ${icon}`}></i>
      </span>
      <span className="cricket-nrr-tool-text">
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
      <i className="fa-solid fa-chevron-right cricket-nrr-tool-go" aria-hidden="true"></i>
    </button>
  );
}

const TOURNAMENT_TIPS: TipStep[] = [
  {
    target: "tabs",
    title: "Everything about the tournament",
    text: "Switch between Profile, Matches, Teams, Players, Points Table, Heroes, the Leaderboard and Stats. Swipe the tabs sideways to see them all.",
  },
  {
    target: "settings",
    title: "Share, follow and settings",
    text: "Share the tab you're on as a picture or a link, and follow the tournament to see its matches on your Home. Organisers pick scorers and edit it here too. Show tips again from here any time.",
  },
];

// A tournament the viewer can't open (403): they're not in it and don't
// follow it. Its name comes from the open list, and following it opens it.
function TournamentLocked({ id, backTo }: { id: number; backTo: string }) {
  const queryClient = useQueryClient();
  const { data: tournaments } = useCricketTournaments();
  const { data: follows } = useMyFollows();
  const name = tournaments?.find((t) => t.id === id)?.name;
  const target: CricketFollowTarget = { kind: "tournament", targetId: id, teamIndex: null };
  const following = Boolean(follows?.follows.some((f) => sameTarget(f, target)));

  // Once followed, ask again — it opens now.
  useEffect(() => {
    if (!following) return;
    queryClient.invalidateQueries({ queryKey: ["cricket-tournaments", id] });
    queryClient.invalidateQueries({ queryKey: ["cricket-matches", "list", id] });
  }, [following, id, queryClient]);

  return (
    <>
      <PageHeader title={name ?? "Tournament"} subtitle="Tournament" back={backTo} />
      <ListCard>
        <div className="admin-empty-state cricket-tour-locked">
          <i className="fa-solid fa-trophy" aria-hidden="true"></i>
          {name && <strong>{name}</strong>}
          <p>Follow this tournament to see its teams, matches and table.</p>
          {follows?.playerId ? (
            <FollowButton target={target} />
          ) : (
            <p className="admin-hint">Add your player profile to follow tournaments.</p>
          )}
        </div>
      </ListCard>
    </>
  );
}

export function CricketTournamentPage() {
  const tr = useAppText();
  const id = Number(useParams().id);
  const navigate = useNavigate();
  // A running auction is watched live (checked every few seconds).
  const [watchLive, setWatchLive] = useState(false);
  const { data: tournament, isLoading, error, refetch } = useCricketTournament(id, true, watchLive);
  const setScorers = useSetCricketTournamentScorers();
  const updateTournament = useUpdateCricketTournament();
  const deleteTournament = useDeleteCricketTournament();
  const [pickingOrganisers, setPickingOrganisers] = useState(false);
  const removeTeam = useRemoveCricketTeam();
  const [teamModal, setTeamModal] = useState<TeamModal | null>(null);

  const [editing, setEditing] = useState(false);
  // The share sheet, opened from the settings sheet's Share row.
  const [sharing, setSharing] = useState(false);
  const [makingBanners, setMakingBanners] = useState(false);
  const [goingLive, setGoingLive] = useState(false);
  const [pickingScorers, setPickingScorers] = useState(false);
  const [schedulingMatch, setSchedulingMatch] = useState(false);
  const [nrrCalcOpen, setNrrCalcOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // Players see their tournament read-only; its creator, co-organisers and
  // super admins manage it.
  const { admin } = useAdminAuth();
  const { data: me } = useCricketMe();
  const canManage = canManageTournament(admin, tournament, me?.player?.id);
  // Its organisers and scorers stream it (the scorers are at the ground).
  const myPlayerId = me?.player?.id;
  const canStream = canManage || (myPlayerId != null && Boolean(tournament?.scorerIds.includes(myPlayerId)));
  // A season of a tournament is headed by the season's name, with the
  // tournament's name as the small line.
  const { data: allTournaments } = useCricketTournaments();
  const asSeason = tournament ? seasonOf(tournament, allTournaments ?? []) : null;
  // The Auction tab: for organisers (to run one), and for everyone once
  // there's been one. Hidden for now (AUCTION_ENABLED) until it's ready.
  const tabs = TABS.filter(
    (t) => t.value !== "auction" || (AUCTION_ENABLED && (canManage || Boolean(tournament?.auction))),
  );
  const requested = params.get("tab") as Tab | null;
  const tab: Tab = requested && tabs.some((t) => t.value === requested) ? requested : "matches";
  const auctionLive = tab === "auction" && tournament?.auction?.status === "open";
  useEffect(() => setWatchLive(auctionLive), [auctionLive]);
  const swipeRef = useSwipeTabs(tabs.map((t) => t.value), tab, (value) =>
    setParams({ tab: value }, { replace: true, state: location.state })
  );
  const { data: matches } = useCricketMatches(id);
  const followItem = useFollowMenuItem({ kind: "tournament", targetId: id, teamIndex: null });
  useMvpLock(matches, canManage);
  const tips = useTips("tournament", TOURNAMENT_TIPS, Boolean(tournament));

  const backTo = admin?.isSuperAdmin ? "/tournaments" : "/my-tournaments";

  // Not theirs to see (not in it, not following it): offer to follow it.
  if (!tournament && isAxiosError(error) && error.response?.status === 403) {
    return <TournamentLocked id={id} backTo={backTo} />;
  }

  if (isLoading || !tournament) {
    return (
      <>
        <PageHeader title="Tournament" back={backTo} />
        {isLoading ? (
          <Loader page />
        ) : (
          <ListCard title="Tournament">
            <LoadProblem what="tournament" error={error} onRetry={() => void refetch()} />
          </ListCard>
        )}
      </>
    );
  }

  const teamCount = tournament.teams.length;
  // The auction has no picture of its own: sharing from it shares the teams.
  const shareTab = tab === "auction" ? "teams" : tab;
  const generatedTeams = tournament.teams.filter(isGeneratedTeam);
  const onManualTeam = new Set(tournament.teams.filter((team) => !isGeneratedTeam(team)).flatMap((team) => team.playerIds));
  // Generating fills only the generated teams, from the matched players
  // not on a hand-built team.
  const matchedIds = tournament.matchSets.flatMap((set) => set.playerIds).filter((id) => !onManualTeam.has(id));
  const generatedPlayerIds = generatedTeams.flatMap((team) => team.playerIds);
  // Finished: locked until it's reopened (the server checks it too). Until
  // then organisers can change its teams, matches, auction and format.
  const finished = tournamentFinished(tournament);
  const started = tournamentStarted(matches);
  const canEdit = canManage && !finished;
  // Its champion decided, it shows as completed (TournamentBanner), so no
  // new matches or teams are offered — results can still be corrected, and
  // marking it finished locks the rest.
  const championDecided = !finished && hasChampion(tournament, matches ?? [], true);
  const canAdd = canEdit && !championDecided;
  // Generating reshuffles the generated teams, so it's only offered until the
  // first match starts (fixtures not played yet follow the new rosters).
  const canAutoBuild = canAdd && !started;
  const teamsOutdated =
    canAutoBuild && tournament.generatedAt !== null && !sameMembers(generatedPlayerIds, matchedIds);

  // Generating needs at least two generated teams (hand-built ones don't
  // count), so the builder starts with them (more can be added there) and
  // opens straight on the steps.
  // Finished / reopened, and public or not: the update is a full PUT, so
  // the tournament's other details go with it unchanged.
  const isPublic = Boolean(tournament.isPublic);
  async function toggleFinished() {
    if (!finished && (matches ?? []).some((match) => match.status === "live")) {
      toast.error("A match is still live — finish or abandon it before marking the tournament finished");
      return;
    }
    const unplayed = (matches ?? []).filter((match) => match.status === "scheduled").length;
    const ok = finished
      ? await confirmAction(
          "Reopen the tournament?",
          "It shows as ongoing again (or as its dates say), and its teams, matches and format can be changed again.",
          "Reopen",
        )
      : await confirmAction(
          "Mark the tournament finished?",
          `It shows as completed everywhere and is locked: no new matches, results stay as they are, and the teams and format can't change.${
            unplayed ? ` ${unplayed} match${unplayed === 1 ? "" : "es"} not played yet won't be playable.` : ""
          } You can reopen it any time.`,
          "Mark finished",
        );
    if (!ok) return;
    try {
      await updateTournament.mutateAsync({ id: tournament!.id, ...tournamentInputOf(tournament!), finished: !finished });
      toast.success(finished ? "Tournament reopened" : "Tournament marked finished");
    } catch {
      // Shown as a toast.
    }
  }
  async function togglePublic() {
    try {
      await updateTournament.mutateAsync({ id: tournament!.id, ...tournamentInputOf(tournament!), isPublic: !isPublic });
      toast.success(isPublic ? "Only signed-in people can see it now" : "Anyone with the link can see it now");
    } catch {
      // Shown as a toast.
    }
  }
  async function removeTournament() {
    if (!(await confirmTournamentDelete(tournament!.name))) return;
    try {
      await deleteTournament.mutateAsync(tournament!.id);
      toast.success("Tournament deleted");
      navigate(backTo, { replace: true });
    } catch {
      // Shown as a toast.
    }
  }

  async function handleRemoveTeam(index: number) {
    const team = tournament!.teams[index];
    const players = team.playerIds.length;
    if (
      await confirmAction(
        `Delete ${team.name}?`,
        players ? `Its ${players} player${players === 1 ? "" : "s"} go back to the squad, out of the tournament until they're on a team.` : "It has no players yet.",
        "Yes, delete",
      )
    ) {
      try {
        await removeTeam.mutateAsync({ id: tournament!.id, index });
      } catch {
        // Shown as a toast.
      }
    }
  }

  // Only opens the builder: the teams are made there, once the organiser
  // picks how many and taps "Create N teams".
  function openTeamBuilder() {
    navigate(`/tournaments/${tournament!.id}/create-teams`);
  }

  // The ways to add a team: inside the empty Teams card, or as Add Teams.
  const addTeamOptions = (
    <div className="cricket-standings-actions cricket-add-team-actions">
      {canAutoBuild && (
        <NrrToolCard
          featured
          icon="fa-shuffle"
          title={tournament.generatedAt ? "Team builder" : "Auto create"}
          text="Balanced teams from matched players"
          onClick={openTeamBuilder}
        />
      )}
      <NrrToolCard
        featured={!canAutoBuild}
        icon="fa-plus"
        title="New team"
        text="Name it and pick its players"
        disabled={teamCount >= MAX_TEAMS}
        onClick={() => setTeamModal({ kind: "new" })}
      />
      <NrrToolCard
        icon="fa-people-group"
        title="Existing team"
        text="Bring one in from another tournament"
        disabled={teamCount >= MAX_TEAMS}
        onClick={() => setTeamModal({ kind: "existing" })}
      />
      <NrrToolCard
        icon="fa-qrcode"
        title="Scan team QR"
        text="Add a team from its QR code"
        disabled={teamCount >= MAX_TEAMS}
        onClick={() => setTeamModal({ kind: "scan" })}
      />
    </div>
  );

  return (
    <div className="cricket-page cricket-tour-page">
      {tips.element}
      <PageHeader
        // A season: its own name big, its tournament's name small.
        title={asSeason?.season ?? tournament.name}
        subtitle={asSeason?.tournament ?? "Tournament"}
        back={backTo}
        actions={
          <>
            <SettingsMenu
              title="Tournament settings"
              items={[
                {
                  icon: "fa-solid fa-share-nodes",
                  label: TOURNAMENT_SHARE_HEADINGS[shareTab],
                  description: "A picture of this tab, or the link",
                  onClick: () => setSharing(true),
                },
                {
                  icon: "fa-solid fa-trophy",
                  label: "Award banners",
                  description: "MVP, best players, man of the match, winners — pick a size and download",
                  onClick: () => setMakingBanners(true),
                },
                ...(canStream
                  ? [
                      {
                        icon: "fa-solid fa-tower-broadcast",
                        label: "Go live",
                        description: "Stream every match with one overlay link for OBS",
                        onClick: () => setGoingLive(true),
                      },
                    ]
                  : []),
                ...(followItem ? [followItem] : []),
                { icon: "fa-solid fa-lightbulb", label: "Show tips", onClick: tips.start },
                ...(canManage
                  ? [
                      {
                        icon: "fa-solid fa-clipboard-user",
                        label: "Scorers",
                        description: "Who can score this tournament's matches",
                        onClick: () => setPickingScorers(true),
                      },
                      {
                        icon: "fa-solid fa-user-tie",
                        label: "Co-organisers",
                        description: "Who runs this tournament with you",
                        onClick: () => setPickingOrganisers(true),
                      },
                      { icon: "fa-solid fa-pen", label: "Edit tournament", onClick: () => setEditing(true) },
                      {
                        icon: isPublic ? "fa-solid fa-earth-asia" : "fa-solid fa-lock",
                        label: isPublic ? "Anyone with the link can see it" : "Only signed-in people can see it",
                        description: isPublic
                          ? "Tap to need a sign-in again"
                          : "Tap to let anyone with the link see it, no sign-in needed",
                        disabled: updateTournament.isPending,
                        onClick: togglePublic,
                      },
                      finished
                        ? {
                            icon: "fa-solid fa-rotate-left",
                            label: "Reopen tournament",
                            description: "It's marked finished",
                            disabled: updateTournament.isPending,
                            onClick: toggleFinished,
                          }
                        : {
                            icon: "fa-solid fa-flag-checkered",
                            label: "Mark tournament finished",
                            description: "Shows it as completed",
                            disabled: updateTournament.isPending,
                            onClick: toggleFinished,
                          },
                      {
                        icon: "fa-solid fa-trash",
                        label: "Delete tournament",
                        danger: true,
                        disabled: deleteTournament.isPending,
                        onClick: removeTournament,
                      },
                    ]
                  : []),
              ]}
            />
          </>
        }
      />
      {/* The tabs, pinned under the header. The banner is on the Profile tab. */}
      <div className="cricket-th-sticky">
        <div ref={swipeRef} className="cricket-match-tabs" role="tablist" aria-label="Tournament sections" data-tour="tabs">
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              className={tab === t.value ? "active" : ""}
              onClick={() => setParams({ tab: t.value }, { replace: true, state: location.state })}
            >
              {tr(t.label)}
            </button>
          ))}
        </div>
      </div>

      {/* The next round, once its teams are known, for the organiser to
          check and schedule. */}
      {!finished && <AutoNextRounds tournamentId={tournament.id} card />}

      <SwipePanels swipe={swipeRef} values={tabs.map((t) => t.value)} current={tab} eager>
        {(tab) => (
          <>
            {tab === "info" && (
              <>
                <TournamentBanner
                  tournament={tournament}
                  matches={matches}
                  actions={
                    canManage && (
                      <RowActions onEdit={() => setEditing(true)} onDelete={removeTournament} deleteLabel="Delete tournament" />
                    )
                  }
                >
                  {/* Its organisers see why nothing can be changed; reopening it is
                      in the settings menu. */}
                  {canManage && finished && (
                    <p className="cricket-th-note" role="status">
                      <i className="fa-solid fa-lock" aria-hidden="true"></i> Locked · reopen from Settings to edit
                    </p>
                  )}
                  {canManage && championDecided && (
                    <div className="cricket-th-locked" title="The champion is decided, so no new matches or teams can be added.">
                      <i className="fa-solid fa-trophy" aria-hidden="true"></i>
                      <span>
                        <strong>Champion decided</strong>
                        <span className="visually-hidden">: no new matches or teams can be added.</span>
                      </span>
                      <button type="button" onClick={toggleFinished} disabled={updateTournament.isPending}>
                        Mark finished
                      </button>
                    </div>
                  )}
                </TournamentBanner>
                <ListCard>
                  <TournamentInfo tournament={tournament} matches={matches ?? []} />
                </ListCard>
              </>
            )}

            {tab === "teams" && !canEdit && (
              <ListCard>
                {teamCount === 0 ? (
                  <EmptyState icon="fa-people-group" title="No teams yet">
                    The teams haven't been picked yet.
                  </EmptyState>
                ) : (
                  <TeamCards tournament={tournament} matches={matches ?? []} />
                )}
              </ListCard>
            )}

            {tab === "teams" && canEdit && (
              <>
              {/* No teams yet: the empty state and the ways to add them in one
                  card. With teams: the teams, then Add Teams as its own card. */}
              {teamCount === 0 && canAdd ? (
                <ListCard>
                  <EmptyState icon="fa-people-group" title="No teams yet" compact>
                    Create them automatically or add them by hand.
                  </EmptyState>
                  {addTeamOptions}
                </ListCard>
              ) : (
              <ListCard>
                {teamCount === 0 ? (
                  <EmptyState icon="fa-people-group" title="No teams yet">
                    Teams added to this tournament show up here.
                  </EmptyState>
                ) : (
                  <>
                    {teamsOutdated && (
                      <div className="admin-banner admin-banner-error mb-3">
                        The matched sets have changed since the teams were generated. Open the team builder and regenerate to include the changes.
                      </div>
                    )}
                    <TeamCards
                      tournament={tournament}
                      matches={matches ?? []}
                      showKind
                      onRemove={handleRemoveTeam}
                      removing={removeTeam.isPending}
                    />
                  </>
                )}
              </ListCard>
              )}

              {canAdd && teamCount > 0 && (
                <ListCard title="Add Teams" className="cricket-add-teams-card">
                  {addTeamOptions}
                </ListCard>
              )}
              </>
            )}

            {tab === "players" && (
              <ListCard title="Players" icon="fa-solid fa-users" bodyClassName="cricket-roomy-body">
                <TournamentPlayers tournament={tournament} matches={matches} canEdit={canEdit} />
              </ListCard>
            )}

            {tab === "auction" && (
              <ListCard>
                <AuctionPanel tournament={tournament} canManage={canEdit} started={started} />
              </ListCard>
            )}

            {tab === "matches" && (
              <ListCard
                plain
                title="Matches"
                icon="fa-solid fa-calendar-days"
                subtitle="Fixtures, live games and results"
                action={
                  // With no matches yet, the empty list's "Schedule a match" is the one button.
                  canAdd && (matches ?? []).length > 0 ? (
                    <Button variant="primary" onClick={() => setSchedulingMatch(true)}>
                      <i className="fa-solid fa-plus" aria-hidden="true" style={{ marginRight: 6 }}></i>
                      New Match
                    </Button>
                  ) : undefined
                }
              >
                <MatchesBoard matches={matches ?? []} onNew={canAdd ? () => setSchedulingMatch(true) : undefined} />
              </ListCard>
            )}

            {tab === "points" && (
              <ListCard>
                <FormatView tournament={tournament} matches={matches ?? []} canManage={canEdit} />
                {/* Under the table: the NRR tools, each with what it's for. */}
                <div className="cricket-standings-actions">
                  <NrrToolCard
                    icon="fa-calculator"
                    title="NRR Calculator"
                    text="How fast a team must chase, or how few runs it must give away, to pass another team on NRR."
                    onClick={() => setNrrCalcOpen(true)}
                  />
                  <NrrGuide
                    rows={pointsTable(tournament, matches ?? [])}
                    matches={(matches ?? []).filter(countsForTable)}
                    button={(open) => (
                      <NrrToolCard
                        icon="fa-circle-question"
                        title="How NRR works"
                        text="How net run rate is worked out, step by step with this table's numbers."
                        onClick={open}
                      />
                    )}
                  />
                </div>
              </ListCard>
            )}

            {tab === "heroes" && (
              <ListCard>
                <TournamentBannerHead tournament={tournament}>
                  <TournamentHeroes matches={matches ?? []} />
                </TournamentBannerHead>
              </ListCard>
            )}

            {tab === "stats" && (
              <ListCard>
                <button type="button" className="cricket-award-banners-cta" onClick={() => setMakingBanners(true)}>
                  <span className="cricket-award-banners-cta-icon" aria-hidden="true">
                    <i className="fa-solid fa-trophy"></i>
                  </span>
                  <span className="cricket-award-banners-cta-text">
                    <strong>Award banners</strong>
                    <small>MVP, top run scorer, wicket taker and more, ready to post. Pick a size and download.</small>
                  </span>
                  <span className="cricket-award-banners-cta-go">
                    Make <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                  </span>
                </button>
                <TournamentBannerHead tournament={tournament}>
                  <LeaderboardGrid matches={matches ?? []} />
                </TournamentBannerHead>
              </ListCard>
            )}

            {tab === "totals" && (
              <ListCard>
                <TournamentStats matches={matches ?? []} />
              </ListCard>
            )}
          </>
        )}
      </SwipePanels>

      {schedulingMatch && (
        <BottomSheet
          title="New Match"
          icon="fa-solid fa-baseball-bat-ball"
          onClose={() => setSchedulingMatch(false)}
          wide
          fullScreen
        >
          <CricketMatchForm tournamentId={tournament.id} onSaved={() => setSchedulingMatch(false)} />
        </BottomSheet>
      )}

      {sharing && (
        <TournamentShareSheet
          tournament={tournament}
          matches={matches ?? []}
          tab={shareTab}
          note={
            isPublic
              ? "Anyone with the link can see it, even without signing in."
              : "People need to sign in to RunMitra to open this link."
          }
          onClose={() => setSharing(false)}
        />
      )}

      {makingBanners && (
        <AwardBannersSheet tournament={tournament} matches={matches ?? []} onClose={() => setMakingBanners(false)} />
      )}

      {goingLive && (
        <TournamentGoLiveSheet
          tournament={tournament}
          matches={matches ?? []}
          onMakePublic={canManage && !isPublic ? () => void togglePublic() : undefined}
          makingPublic={updateTournament.isPending}
          onClose={() => setGoingLive(false)}
        />
      )}

      {teamModal?.kind === "scan" && <ScanTeamSheet tournament={tournament} onClose={() => setTeamModal(null)} />}

      {teamModal && teamModal.kind !== "scan" && (
        <BottomSheet
          title={teamModal.kind === "new" ? "New Team" : "Choose From Existing Teams"}
          onClose={() => setTeamModal(null)}
          wide
        >
          {teamModal.kind === "existing" ? (
            <ExistingTeamPicker tournament={tournament} onSaved={() => setTeamModal(null)} />
          ) : (
            <TeamForm tournament={tournament} onSaved={() => setTeamModal(null)} />
          )}
        </BottomSheet>
      )}

      {editing && (
        <BottomSheet title="Edit Tournament" onClose={() => setEditing(false)} wide>
          <CricketTournamentForm existing={tournament} onSaved={() => setEditing(false)} />
        </BottomSheet>
      )}
      {pickingOrganisers && <OrganisersSheet tournament={tournament} onClose={() => setPickingOrganisers(false)} />}
      {pickingScorers && (
        <ScorersSheet
          title="Tournament Scorers"
          note="Scorers can edit and score every match in this tournament. Each match's captains can already score it."
          scorerIds={tournament.scorerIds}
          squads={tournament.teams}
          saving={setScorers.isPending}
          onSave={(playerIds) => setScorers.mutateAsync({ id: tournament.id, playerIds })}
          onClose={() => setPickingScorers(false)}
        />
      )}
      {nrrCalcOpen && (
        <NrrCalculatorSheet
          tournament={tournament}
          matches={matches ?? []}
          onClose={() => setNrrCalcOpen(false)}
        />
      )}
    </div>
  );
}
