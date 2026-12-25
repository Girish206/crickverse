import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  useCricketMatch,
  useDeleteCricketMatch,
  useReopenCricketMatch,
  useScoringSeat,
  useSendBallQueue,
  useUndoCricketBall,
  useSetCricketMatchScorers,
  useUpdateCricketMatch,
} from "../../../api/hooks/cricket/useCricketMatches";
import { useQueuedMatch } from "../../../api/hooks/cricket/ballQueue";
import { useCricketMe } from "../../../api/hooks/cricket/useCricketPlayers";
import { useCricketTournament } from "../../../api/hooks/cricket/useCricketTournaments";
import { ListCard } from "../../components/ListCard";
import { LoadProblem } from "../LoadProblem";
import { PageHeader, PageHeaderAction } from "../../components/PageHeader";
import { stepsBackOutOf } from "../../../app-shell/screenTrail";
import { MatchShareSheet } from "./MatchShareSheet";
import { useSwipeTabs } from "../../useSwipeTabs";
import { useKeepScreenAwake } from "../../../hooks/useKeepScreenAwake";
import { useTips, type TipStep } from "../TipsTour";
import { Button } from "../../components/Button";
import { useAdminAuth } from "../../../context/AdminAuthContext";
import { matchAccess } from "../canManage";
import { AutoNextRounds } from "../format/AutoNextRounds";
import { ScorersSheet } from "../ScorersSheet";
import { BottomSheet } from "../BottomSheet";
import { CricketMatchForm } from "./CricketMatchForm";
import { confirmAction, confirmDelete } from "../../components/confirmDelete";
import { LiveScorer } from "./LiveScorer";
import { TournamentBannerHead } from "./AwardShare";
import { BallByBall, Scorecard } from "./Scorecard";
import { MatchHero } from "./MatchHero";
import { BallBurst } from "./BallBurst";
import { BallCalls } from "./BallCalls";
import { FanZone } from "./FanZone";
import { useBadgeUnlockToasts } from "../players/BadgeNews";
import { HeadToHead } from "./HeadToHead";
import { ListenSettings } from "./ListenSettings";
import { GoLiveSheet } from "./GoLiveSheet";
import { setBurstSoundsOn, useBurstSoundsOn } from "./burstSounds";
import { setPinnedMatch, usePinnedMatch } from "./pinnedMatch";
import { pinScore } from "./scoreWindow";
import { canFloatScore } from "./floatingScore";
import { toast } from "sonner";
import { MatchStatusBadge } from "./matchUi";
import { SectionBoundary } from "../../../app-shell/SectionBoundary";
import { exportScorecardCsv, exportScorecardPdf } from "./scorecardExport";
import { isNativeApp } from "../../../app-shell/platform";
import { MatchAwards } from "./MatchAwards";
import { PotmPicker } from "./PotmPicker";
import { useLeaveWhenGone, useMatchViewers } from "../../../api/hooks/cricket/useMatchViewers";
import { MatchInfo } from "./MatchInfo";
import { MatchInsights } from "./MatchInsights";
import { LiveView } from "./LiveView";
import { MatchCommentary } from "./MatchCommentary";
import { MatchHeroes } from "./MatchHeroes";
import { MatchMvp } from "./MatchMvp";
import { useMvpLock } from "./useMvpLock";
import { MatchSquads } from "./MatchSquads";
import { RescheduleSheet } from "./RescheduleSheet";
import { existingInput } from "./CricketMatchForm";
import { reopenableNow } from "./matchTiming";
import { tournamentFinished } from "../tournaments/tournamentLifecycle";
import { tournamentLine } from "../tournaments/TournamentCard";
import { editableAfterFinish, formatMatchDate, matchHeading, matchHeadingLine, useMatchPlayerNames } from "./matchUtils";
import { ResultSheet, type ResultSheetStart } from "./result/ResultSheet";
import { KnockoutPrompt } from "./result/ResultNote";
import { hasBalls, needsKnockoutWinner } from "./result/resultText";
import "../../dms/css/adminDisplays.css";
import "../../admin.css";
import "../cricket.css";
import { Loader } from "../../components/Loader";
import { SwipePanels } from "../../SwipePanels";
import { MatchPlayerProfiles } from "../players/PlayerProfileSheet";
import { useAppText } from "../appText";

type Tab = "info" | "live" | "scorecard" | "commentary" | "insights" | "overs" | "squads" | "mvp" | "heroes";

const MATCH_TIPS: TipStep[] = [
  {
    target: "tabs",
    title: "Follow the match",
    text: "Live has the score ball by ball; Scorecard, Commentary, Insights, Overs, MVP and Heroes fill in as it's played. Swipe the tabs to see them all.",
  },
  {
    target: "match-settings",
    title: "Share and settings",
    text: "Share the link so friends can follow the score live. If you run the match, edit it, pick scorers and more here too — open the Live tab to start scoring.",
  },
];

export function CricketMatchPage() {
  const tr = useAppText();
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { data: serverMatch, isLoading, error, refetch } = useCricketMatch(id);
  // Balls scored offline show at once, as if saved (see ballQueue); they're
  // sent below.
  const { match, waiting, blocked } = useQueuedMatch(serverMatch);
  const { data: viewers } = useMatchViewers(id, { live: match?.status === "live" });
  useLeaveWhenGone(id, { live: match?.status === "live" });
  const { data: tournament } = useCricketTournament(match?.tournamentId ?? 0, Boolean(match?.tournamentId));
  const deleteMatch = useDeleteCricketMatch();
  const setScorers = useSetCricketMatchScorers();
  const [pickingScorers, setPickingScorers] = useState(false);
  // The top bar's settings: changing players, details, scorers, ending...
  const [settingsOpen, setSettingsOpen] = useState(false);
  // The share sheet, opened from the settings sheet's Share row.
  const [sharing, setSharing] = useState(false);
  // The Go live sheet: the overlay for streaming the match, and its link.
  const [goingLive, setGoingLive] = useState(false);
  const soundsOn = useBurstSoundsOn();
  const pinnedMatch = usePinnedMatch();
  const pinnedHere = pinnedMatch === id;
  // Only a live match can be pinned; one already pinned can always be unpinned.
  const canPin = serverMatch?.status === "live" || pinnedHere;
  const [editingDetails, setEditingDetails] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const detailsForm = useRef<HTMLFormElement>(null);
  const updateMatch = useUpdateCricketMatch();
  const reopenMatch = useReopenCricketMatch();
  const undoBall = useUndoCricketBall();
  // The "Enter result" sheet, and what it starts on (a knockout tie: a super over).
  const [enteringResult, setEnteringResult] = useState<ResultSheetStart | null>(null);
  const nameOf = useMatchPlayerNames(match);
  // A pop-up whenever a player unlocks a badge, whichever tab is open.
  useBadgeUnlockToasts(match, nameOf);
  // Others follow along read-only (scorecard + ball by ball). Its
  // organisers, both captains and its scorers edit and score it; only the
  // organisers delete it, and they and the captains pick the scorers.
  const { admin } = useAdminAuth();
  const { data: me } = useCricketMe();
  const access = matchAccess(admin, match, tournament, me?.player?.id);
  const canManage = access !== null;
  const ballQueue = useSendBallQueue(serverMatch, canManage);
  useMvpLock(match ? [match] : undefined, canManage);
  const organiser = access === "organise";
  // A finished tournament is locked (the server checks it too): its matches
  // can't be started, reopened, given a result or have their last ball undone.
  const tournamentLocked = tournamentFinished(tournament);
  // Several people may be allowed to score, but only one does at a time:
  // the first to open the Live tab, until they hand it over or stop. The
  // rest follow the live view. (A live match opens on Live.)
  const onScoreScreen = location.pathname.endsWith("/score") || params.get("score") === "1";
  const onLiveTab = (params.get("tab") ?? "live") === "live";
  const isViewingMatch =
    params.has("view") ||
    (params.has("tab") && params.get("tab") !== "live") ||
    Boolean(sessionStorage.getItem(`view_match_${id}`));
  // Just viewing (e.g. after Stop scoring): don't grab a free seat again,
  // or it would bounce straight back into the scorer.
  const seat = useScoringSeat(match, canManage && (onScoreScreen || (onLiveTab && !isViewingMatch)), admin?.sub);
  const [handingOver, setHandingOver] = useState(false);
  const [leavingScoreOpen, setLeavingScoreOpen] = useState(false);
  // Not while they're scoring — the tips would sit over the buttons.
  const tips = useTips("match", MATCH_TIPS, Boolean(match) && !seat.mine && !onScoreScreen);
  // Active live scorer holds the seat until transferred via Change Scorer or released via Stop Scoring.
  const guarding = match?.status === "live" && seat.mine;
  useEffect(() => {
    if (!guarding) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [guarding]);

  // If you are the active scorer for this live match, open directly into the scoring screen!
  // If you click back from the scoring screen, isViewingMatch is true so you can view the match without looping.
  useEffect(() => {
    if (!onScoreScreen && !isViewingMatch && match?.status === "live" && canManage && seat.mine) {
      navigate(`/matches/${match.id}/score`, { replace: true });
    }
  }, [onScoreScreen, isViewingMatch, match?.status, canManage, seat.mine, match?.id, navigate]);

  // "Live" is the scorer for the organiser and a
  // read-only view for players; once it's over it becomes "Summary". An
  // upcoming match only has Info and Squads — editing and setup start from
  // the bottom action bar.
  const upcoming = match?.status === "scheduled";
  const over = match?.status === "completed" || match?.status === "abandoned";
  const tabs: { value: Tab; label: string }[] = upcoming
    ? [
      { value: "info", label: "Info" },
      { value: "squads", label: "Squads" },
    ]
    : [
      { value: "info", label: "Info" },
      { value: "live", label: over ? "Summary" : "Live" },
      { value: "scorecard", label: "Scorecard" },
      { value: "commentary", label: "Commentary" },
      { value: "insights", label: "Insights" },
      { value: "overs", label: "Overs" },
      { value: "squads", label: "Squads" },
      { value: "mvp", label: "MVP" },
      { value: "heroes", label: "Heroes" },
    ];
  // Opens on Live / Summary; an upcoming match has only Info and Squads.
  const fallback: Tab = upcoming ? "info" : "live";
  const requested = params.get("tab") as Tab | null;
  const tab: Tab = requested && tabs.some((t) => t.value === requested) ? requested : fallback;
  // Scoring or following the score, the screen stays on until the match ends.
  useKeepScreenAwake(match?.status === "live" && (onScoreScreen || tab === "live"));
  const swipeRef = useSwipeTabs(tabs.map((t) => t.value), tab, (value) =>
    setParams({ tab: value }, { replace: true, state: location.state })
  );

  // /matches is super admin only; players have their own list.
  const matchesList = admin?.isSuperAdmin ? "/matches" : "/my-matches";

  if (isLoading || !match) {
    return (
      <>
        <PageHeader title="Match" back={matchesList} />
        {isLoading ? (
          <Loader page />
        ) : (
          <ListCard title="Match">
            <LoadProblem what="match" error={error} onRetry={() => void refetch()} />
          </ListCard>
        )}
      </>
    );
  }


  async function handleDelete() {
    if (await confirmDelete("match", `${match!.teams[0].name} vs ${match!.teams[1].name}`)) {
      await deleteMatch.mutateAsync(match!.id);
      navigate(matchesList, { replace: true });
    }
  }

  // The scorer is open on its dedicated screen: its own options (players,
  // end innings, abandon) join the settings sheet, which it renders.
  const scoring = onScoreScreen && canManage && match.status === "live" && seat.mine;
  function openSettings() {
    setSettingsOpen(true);
  }
  const closeSettings = () => setSettingsOpen(false);

  // Back to live (or not started, if nothing was bowled). Fixtures already
  // made from this result (the next round) stay as they are.
  async function handleReopen() {
    if (
      await confirmAction(
        "Reopen match?",
        "Its result is cleared and you can score it again. Next-round fixtures already made from this result won't change by themselves — check them after.",
        "Reopen",
      )
    ) {
      const updated = await reopenMatch.mutateAsync(match!.id).catch(() => undefined);
      if (updated?.status === "live") {
        navigate(`/matches/${match!.id}/score`);
      }
    }
  }

  // Takes back the ball that finished the match: it goes back to live.
  async function handleUndoLast() {
    if (await confirmAction("Undo last ball?", "The result is cleared and the match goes back to live.", "Undo")) {
      const updated = await undoBall.mutateAsync(match!.id).catch(() => undefined);
      if (updated?.status === "live") {
        navigate(`/matches/${match!.id}/score`);
      }
    }
  }

  // Lets anyone with the link watch (or only signed-in followers). The edit
  // sends the match's own details back unchanged.
  async function setPublic(isPublic: boolean) {
    await updateMatch
      .mutateAsync({ id: match!.id, ...existingInput(match!), scheduledAt: match!.scheduledAt, isPublic })
      .catch(() => undefined);
  }
  // The API only edits a match that hasn't finished.
  const editable = match.status === "scheduled" || match.status === "live";
  const openResult = (start: ResultSheetStart = {}) => setEnteringResult(start);
  const settingsThen = (action: () => void) => () => {
    closeSettings();
    action();
  };

  // The match's own options, under the scorer's in the settings sheet.
  // Sharing comes first and is there for everyone (for a spectator it's the
  // only row).
  const matchSettings = (
    <>
      <h3 className="cricket-sheet-label">Match</h3>
      <div className="cricket-settings-list">
        <button type="button" className="cricket-settings-item" onClick={settingsThen(() => setSharing(true))}>
          <i className="fa-solid fa-share-nodes" aria-hidden="true"></i>
          <span>
            Share match
            <small>WhatsApp, Telegram or copy the link</small>
          </span>
          <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
        </button>
        {/* Streaming it: the score, scorecard, teams and summary over the
            camera, for those who run the match. */}
        {canManage && (
          <button type="button" className="cricket-settings-item" onClick={settingsThen(() => setGoingLive(true))}>
            <i className="fa-solid fa-tower-broadcast" aria-hidden="true"></i>
            <span>
              Go live
              <small>Stream with the score, scorecard and more over your camera</small>
            </span>
            <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </button>
        )}
        {/* The scorecard as a file, once there's a ball to put on it. */}
        {hasBalls(match) && (
          <>
            <button
              type="button"
              className="cricket-settings-item"
              onClick={settingsThen(() => void exportScorecardPdf(match, nameOf))}
            >
              <i className="fa-solid fa-file-pdf" aria-hidden="true"></i>
              <span>
                {isNativeApp ? "Share scorecard" : "Export scorecard (PDF)"}
                <small>{isNativeApp ? "As a PDF, to any app" : "Print it or save it as a PDF"}</small>
              </span>
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
            <button
              type="button"
              className="cricket-settings-item"
              onClick={settingsThen(() => void exportScorecardCsv(match, nameOf))}
            >
              <i className="fa-solid fa-file-csv" aria-hidden="true"></i>
              <span>
                Export scorecard (CSV)
                <small>For Excel or Google Sheets</small>
              </span>
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
          </>
        )}
        <button
          type="button"
          className="cricket-settings-item"
          role="switch"
          aria-checked={soundsOn}
          onClick={() => setBurstSoundsOn(!soundsOn)}
        >
          <i className={`fa-solid ${soundsOn ? "fa-volume-high" : "fa-volume-xmark"}`} aria-hidden="true"></i>
          <span>
            Sounds
            <small>{soundsOn ? "On for fours, sixes and wickets" : "Off on this device"}</small>
          </span>
          <span className={`cricket-shot-toggle-knob ${soundsOn ? "is-on" : ""}`.trim()} aria-hidden="true"></span>
        </button>
        {canPin && (
          <button
            type="button"
            className="cricket-settings-item"
            role="switch"
            aria-checked={pinnedHere}
            onClick={() => {
              if (pinnedHere) {
                setPinnedMatch(null);
                return;
              }
              void pinScore(match.id).then((popped) =>
                toast.success(
                  popped
                    ? "Score pinned — its window stays on top of other tabs and apps"
                    : canFloatScore()
                      ? "Score pinned — it stays on screen, and floats over other apps when you leave"
                      : "Score pinned — it stays on screen across the app",
                ),
              );
            }}
          >
            <i className="fa-solid fa-thumbtack" aria-hidden="true"></i>
            <span>
              Pin live score
              <small>
                {pinnedHere
                  ? canFloatScore()
                    ? "On every screen of the app, and over other apps when you leave it"
                    : "Floating on every screen of the app — tap it to come back here"
                  : pinnedMatch !== null
                    ? "Shows this match's score on every screen, in place of the one pinned now"
                    : canFloatScore()
                      ? "Keep this match's score on screen, in the app and over other apps"
                      : "Keep this match's score on screen while you use the rest of the app"}
              </small>
            </span>
            <span className={`cricket-shot-toggle-knob ${pinnedHere ? "is-on" : ""}`.trim()} aria-hidden="true"></span>
          </button>
        )}
        <ListenSettings />
        {canManage && match.status === "live" && (
          <button
            type="button"
            className="cricket-settings-item"
            onClick={settingsThen(() =>
              navigate(onScoreScreen ? `/matches/${match.id}` : `/matches/${match.id}/score`),
            )}
          >
            <i
              className={`fa-solid ${onScoreScreen ? "fa-table-list" : "fa-baseball-bat-ball"}`}
              aria-hidden="true"
            ></i>
            <span>
              {onScoreScreen ? "Match view & scorecard" : "Open live scorer"}
              <small>
                {onScoreScreen
                  ? "View full scorecard, commentary, overs and insights"
                  : "Dedicated ball-by-ball scoring console"}
              </small>
            </span>
            <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </button>
        )}
        {seat.mine && match.status === "live" && (
          <>
            <button type="button" className="cricket-settings-item" onClick={settingsThen(() => setHandingOver(true))}>
              <i className="fa-solid fa-people-arrows" aria-hidden="true"></i>
              <span>
                Change scorer
                <small>Pass live scoring to someone from either squad, or by mobile number</small>
              </span>
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
            <button type="button" className="cricket-settings-item" onClick={settingsThen(handleStopScoring)}>
              <i className="fa-solid fa-circle-stop" aria-hidden="true"></i>
              <span>
                Stop scoring
                <small>Leave it free for any of the match's scorers to pick up</small>
              </span>
            </button>
          </>
        )}
        {upcoming && (
          <>
            <button
              type="button"
              className="cricket-settings-item"
              onClick={settingsThen(() => navigate(`/matches/${match.id}/setup`))}
            >
              <i className="fa-solid fa-play text-danger" aria-hidden="true"></i>
              <span>
                Start match now
                <small>Proceed to squads, toss and live scoring</small>
              </span>
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
            <button type="button" className="cricket-settings-item" onClick={settingsThen(() => setRescheduling(true))}>
              <i className="fa-regular fa-calendar" aria-hidden="true"></i>
              <span>
                Reschedule match
                <small>{match.scheduledAt ? `Now ${formatMatchDate(match.scheduledAt)}` : "Set a date and time"}</small>
              </span>
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
          </>
        )}
        {(upcoming || match.status === "live" || editableAfterFinish(match)) && (
          <button
            type="button"
            className="cricket-settings-item"
            onClick={settingsThen(() => setEditingDetails(true))}
          >
            <i className="fa-solid fa-pen" aria-hidden="true"></i>
            <span>
              Edit match details
              <small>{over ? "Ground, date and match type — for a day after it ends" : "Overs, ground, date and match type"}</small>
            </span>
            <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </button>
        )}

        {organiser && !tournamentLocked && (
          <button type="button" className="cricket-settings-item" onClick={settingsThen(() => openResult())}>
            <i className="fa-solid fa-flag-checkered" aria-hidden="true"></i>
            <span>
              Enter result
              <small>Super over, walkover, forfeit, rain…</small>
            </span>
            <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </button>
        )}
        {organiser && over && !tournamentLocked && (
          <button
            type="button"
            className="cricket-settings-item"
            disabled={reopenMatch.isPending || !reopenableNow(match)}
            onClick={settingsThen(handleReopen)}
          >
            <i className="fa-solid fa-rotate-left" aria-hidden="true"></i>
            <span>
              Reopen match
              <small>
                {reopenableNow(match)
                  ? "Clear the result and carry on scoring — within a day of when it first ended"
                  : "Only possible within a day of when the match first ended"}
              </small>
            </span>
          </button>
        )}
        {canManage && (match.status === "live" || upcoming) && (
          <button
            type="button"
            className="cricket-settings-item"
            role="switch"
            aria-checked={match.freeHit !== false}
            disabled={updateMatch.isPending}
            onClick={() =>
              updateMatch.mutate({
                id: match.id,
                ...existingInput(match),
                scheduledAt: match.scheduledAt,
                freeHit: match.freeHit === false,
              })
            }
          >
            <i className="fa-solid fa-bolt text-warning" aria-hidden="true"></i>
            <span>
              Free hit on no-ball
              <small>{match.freeHit === false ? "Free hit is disabled for this match" : "Next ball after a no-ball is a free hit"}</small>
            </span>
            <span className={`cricket-shot-toggle-knob ${match.freeHit !== false ? "is-on" : ""}`.trim()} aria-hidden="true"></span>
          </button>
        )}
        {organiser && editable && (
          <button
            type="button"
            className="cricket-settings-item"
            role="switch"
            aria-checked={Boolean(match.isPublic)}
            disabled={updateMatch.isPending}
            onClick={() => setPublic(!match.isPublic)}
          >
            <i className="fa-solid fa-globe" aria-hidden="true"></i>
            <span>
              Anyone with the link can watch
              <small>{match.isPublic ? "No sign-in needed to follow the score" : "Only signed-in people who follow can open it"}</small>
            </span>
            <span className={`cricket-shot-toggle-knob ${match.isPublic ? "is-on" : ""}`.trim()} aria-hidden="true"></span>
          </button>
        )}
        {/* A finished tournament keeps its results; a fixture never played can go. */}
        {access === "organise" && (!tournamentLocked || upcoming) && (
          <button
            type="button"
            className="cricket-settings-item is-danger"
            disabled={deleteMatch.isPending}
            onClick={settingsThen(handleDelete)}
          >
            <i className="fa-solid fa-trash" aria-hidden="true"></i>
            <span>
              Delete match
              <small>Removes it and its scores for good</small>
            </span>
          </button>
        )}
      </div>
    </>
  );

  // Only an organiser can take the scorer from someone (say their phone
  // died); everyone else waits for it to be handed over.
  async function handleTakeOver() {
    if (
      await confirmAction(
        "Take over scoring?",
        `${seat.holder ?? "Another device"} will stop scoring and see the live view instead.`,
        "Take over",
      )
    ) {
      // Lost a race: the banner shows whoever has it now.
      const updated = await seat.takeOver().catch(() => undefined);
      if (updated) {
        navigate(`/matches/${match!.id}/score`);
      }
    }
  }

  async function handleStopScoring() {
    if (
      await confirmAction(
        "Stop scoring?",
        "Any of the match's scorers can then pick it up from the match page.",
        "Stop scoring",
        "fa-solid fa-circle-pause",
      )
    ) {
      // A failure shows its own toast; stay put.
      return seat.release().then(
        () => {
          // Land on the match view, not back in the scorer.
          sessionStorage.setItem(`view_match_${match!.id}`, "1");
          if (onScoreScreen) {
            navigate(`/matches/${match!.id}?view=1`, { replace: true });
          }
          return true;
        },
        () => false,
      );
    }
    return false;
  }

  async function handOver(playerId: number) {
    try {
      await seat.handOver(playerId);
    } catch {
      // The toast says why (e.g. they haven't signed in yet); pick again.
      return;
    }
    setHandingOver(false);
    if (onScoreScreen) navigate(`/matches/${match!.id}`, { replace: true });
  }

  if (onScoreScreen && (!canManage || match.status !== "live")) {
    return <Navigate to={`/matches/${match.id}`} replace />;
  }

  const hasLiveActionBar = !onScoreScreen && canManage && match.status === "live" && (seat.mine || !seat.holder);

  return (
    <MatchPlayerProfiles match={match}>
      <TournamentBannerHead tournament={tournament}>
      <div
        className={`cricket-page cricket-match-page ${onScoreScreen ? "cricket-scorer-page" : ""} ${(!onScoreScreen && canManage && upcoming) || hasLiveActionBar ? "has-action-bar" : ""
          }`.trim()}
      >
        {tips.element}
        {/* A four, six or wicket plays over the page on whichever tab, and the
            match's last ball still plays as it turns to the result. */}
        <SectionBoundary where="match: burst" silent>
          <BallBurst match={match} nameOf={nameOf} />
          <BallCalls match={match} nameOf={nameOf} />
        </SectionBoundary>
        {match.tournamentId !== null && !tournamentLocked && <AutoNextRounds tournamentId={match.tournamentId} />}
        {onScoreScreen ? (
          <>
            <PageHeader
              title="Live Scoring"
              subtitle={`${match.teams[0].name} vs ${match.teams[1].name}`}
              titleAside={<MatchStatusBadge status={match.status} />}
              back={() => {
                if (seat.mine) {
                  setLeavingScoreOpen(true);
                } else {
                  sessionStorage.setItem(`view_match_${match.id}`, "1");
                  navigate(`/matches/${match.id}?view=1`);
                }
              }}
              backLabel="Back to match view"
              actions={
                <>
                  <PageHeaderAction
                    icon="fa-solid fa-table-list"
                    label="View scorecard & match tabs"
                    onClick={() => navigate(`/matches/${match.id}?tab=scorecard`)}
                  />
                  <PageHeaderAction
                    icon="fa-solid fa-gear"
                    label="Match settings"
                    tour="match-settings"
                    active={settingsOpen}
                    onClick={openSettings}
                  />
                </>
              }
            />
            {seat.mine ? (
              <SectionBoundary where="scorer">
              <LiveScorer
                match={match}
                nameOf={nameOf}
                settingsOpen={settingsOpen}
                onCloseSettings={closeSettings}
                matchSettings={matchSettings}
                onEnterResult={organiser ? () => openResult() : undefined}
                queue={{ waiting, blocked, ...ballQueue }}
                watching={viewers?.watching}
              />
              </SectionBoundary>
            ) : seat.busy ? (
              <Loader />
            ) : (
              <ListCard title="">
                <div className="admin-banner cricket-seat-banner mb-3">
                  <i className="fa-solid fa-user-lock me-2" aria-hidden="true"></i>
                  <span>
                    {seat.holder
                      ? `${seat.holder} is currently scoring this match. To score, they can pass it to you using "Change Scorer".`
                      : "Scoring is currently not active for this match."}
                  </span>
                </div>
                <Button variant="outline" onClick={() => navigate(`/matches/${match.id}`)}>
                  <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i> Back to match view
                </Button>
              </ListCard>
            )}
          </>
        ) : (
          <>
            {/* A tournament match's header says which round this is, under its
                tournament. The card below already names both teams, so it
                only names them while it's live (when the card is left out).
                A standalone match has no other name, so always gets them. */}
            <PageHeader
              title={
                match.status === "live" || match.tournamentId === null
                  ? `${match.teams[0].name} vs ${match.teams[1].name}`
                  : matchHeading(match)
              }
              subtitle={
                match.status === "live" || match.tournamentId === null
                  ? matchHeadingLine(match, tournament && tournamentLine(tournament))
                  : tournament && tournamentLine(tournament)
              }
              titleAside={<MatchStatusBadge status={match.status} />}
              back={() => {
                try {
                  sessionStorage.removeItem(`view_match_${match.id}`);
                } catch {
                  // ignore
                }
                // Back to wherever the match was opened from, past its own
                // setup and scoring screens; opened straight from a link,
                // nothing's behind it, so the matches list.
                const steps = stepsBackOutOf(`/matches/${match.id}`);
                if (steps === null) navigate(matchesList, { replace: true });
                else navigate(steps);
              }}
              actions={
                // Pinning the score is in here too (the sheet's Pin live score).
                <PageHeaderAction
                  icon="fa-solid fa-gear"
                  label={canManage ? "Match settings" : "Match options"}
                  tour="match-settings"
                  active={settingsOpen}
                  onClick={openSettings}
                />
              }
            />
            {/* Only an upcoming match shows the card above the tabs: once it's
                over the card opens the Summary tab, and while it's live the
                Live tab shows the score. */}
            {upcoming && <MatchHero match={match} />}

            <div ref={swipeRef} className="cricket-match-tabs" role="tablist" aria-label="Match sections" data-tour="tabs">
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

            <SwipePanels swipe={swipeRef} values={tabs.map((t) => t.value)} current={tab} eager>
              {(tab) => (
                <ListCard
                  title=""
                  bodyClassName={tab === "live" ? "cricket-live-body" : undefined}
                  // No card round the insights or the scorecard, whose sections
                  // (each innings) are cards of their own, nor round the Summary,
                  // whose result card, awards, fans and rows stand on the page.
                  plain={tab === "insights" || tab === "scorecard" || (tab === "live" && over)}
                >
                  {/* A crash in one tab stays in that tab. */}
                  <SectionBoundary where={`match: ${tab}`} resetKey={tab}>
                  {tab === "info" && (
                    <>
                      <MatchInfo match={match} nameOf={nameOf} viewers={viewers} tournament={tournament} officials />
                      {upcoming && <FanZone match={match} />}
                      <HeadToHead match={match} canListOneOffs={Boolean(admin?.isSuperAdmin)} />
                    </>
                  )}
                  {tab === "live" &&
                    (match.status === "live" ? (
                      <>
                        {canManage && seat.holder && !seat.mine && (
                          <div className="admin-banner cricket-seat-banner mb-3">
                            <span>
                              <i className="fa-solid fa-user-lock" aria-hidden="true"></i> <strong>{seat.holder}</strong> is scoring
                              this match. Only one person scores at a time — they can hand it over to you.
                            </span>
                            {access === "organise" && (
                              <Button variant="outline" onClick={handleTakeOver} disabled={seat.busy}>
                                <i className="fa-solid fa-hand" aria-hidden="true"></i> Take over scoring
                              </Button>
                            )}
                          </div>
                        )}
                        <LiveView match={match} nameOf={nameOf} watching={viewers?.watching} />
                      </>
                    ) : (
                      <div className="cricket-summary">
                        <MatchHero match={match} />
                        {organiser && !tournamentLocked && needsKnockoutWinner(match) && (
                          <KnockoutPrompt
                            match={match}
                            onEnter={() => openResult({ outcome: "win", method: match.status === "completed" ? "super-over" : "other" })}
                          />
                        )}
                        <MatchAwards match={match} nameOf={nameOf} />
                        {match.status === "completed" && <PotmPicker match={match} nameOf={nameOf} />}
                        <FanZone match={match} />
                        {/* The ball that ended it can still be taken back by whoever
                            scored it (or an organiser) — not a result entered by hand. */}
                        {match.status === "completed" &&
                          !match.resultMethod &&
                          hasBalls(match) &&
                          !tournamentLocked &&
                          (organiser || (admin != null && String(match.scoringById) === admin.sub)) && (
                            <div className="cricket-potm-row">
                              <div className="cricket-potm-row-text">
                                <span>Wrong last ball?</span>
                                <strong>
                                  Take it back<small> · The match goes back to live</small>
                                </strong>
                              </div>
                              <button type="button" className="cricket-potm-change" onClick={handleUndoLast} disabled={undoBall.isPending}>
                                <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> Undo
                              </button>
                            </div>
                          )}
                      </div>
                    ))}
                  {tab === "scorecard" && <Scorecard match={match} nameOf={nameOf} />}
                  {tab === "commentary" && <MatchCommentary match={match} nameOf={nameOf} />}
                  {tab === "insights" && <MatchInsights match={match} nameOf={nameOf} />}
                  {tab === "overs" && <BallByBall match={match} nameOf={nameOf} />}
                  {tab === "squads" && (
                    <MatchSquads match={match} tournament={tournament} nameOf={nameOf} canManage={match.status === "live" && seat.mine} />
                  )}
                  {tab === "mvp" && <MatchMvp match={match} nameOf={nameOf} />}
                  {tab === "heroes" && <MatchHeroes match={match} nameOf={nameOf} />}
                  </SectionBoundary>
                </ListCard>
              )}
            </SwipePanels>
          </>
        )}

        {settingsOpen && !scoring && (
          <BottomSheet title={canManage ? "Match settings" : "Match"} icon="fa-solid fa-gear" onClose={closeSettings}>
            {matchSettings}
          </BottomSheet>
        )}

        {sharing && (
          <MatchShareSheet
            match={match}
            tournament={tournament}
            nameOf={nameOf}
            note={
              match.isPublic
                ? "Anyone with the link can watch — no sign-in needed."
                : organiser && editable
                  ? "Only signed-in people who follow can open it. Make it public in Match settings."
                  : "Only signed-in people who follow can open it."
            }
            onClose={() => setSharing(false)}
          />
        )}

        {goingLive && (
          <GoLiveSheet
            match={match}
            nameOf={nameOf}
            tournament={tournament}
            onMakePublic={organiser && editable ? () => void setPublic(true) : undefined}
            makingPublic={updateMatch.isPending}
            onClose={() => setGoingLive(false)}
          />
        )}

        {leavingScoreOpen && (
          <BottomSheet
            title="You're scoring this match"
            icon="fa-solid fa-user-lock"
            onClose={() => setLeavingScoreOpen(false)}
          >
            <p className="cricket-sheet-context">
              No one else can score while you have it. Choose what to do before leaving the scoring console:
            </p>
            <div className="cricket-settings-list">
              <button
                type="button"
                className="cricket-settings-item"
                onClick={() => {
                  setLeavingScoreOpen(false);
                  setHandingOver(true);
                }}
              >
                <i className="fa-solid fa-people-arrows" aria-hidden="true"></i>
                <span>
                  Change scorer and leave
                  <small>Pass live scoring to someone from either squad, or by mobile number</small>
                </span>
                <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                className="cricket-settings-item"
                disabled={seat.busy}
                onClick={async () => {
                  setLeavingScoreOpen(false);
                  await handleStopScoring();
                }}
              >
                <i className="fa-solid fa-circle-stop" aria-hidden="true"></i>
                <span>
                  Stop scoring and leave
                  <small>Leave it free for any of the match's scorers to pick up</small>
                </span>
              </button>
              <button
                type="button"
                className="cricket-settings-item"
                onClick={() => {
                  sessionStorage.setItem(`view_match_${match.id}`, "1");
                  setLeavingScoreOpen(false);
                  navigate(`/matches/${match.id}?view=1`);
                }}
              >
                <i className="fa-solid fa-table-list" aria-hidden="true"></i>
                <span>
                  View match & scorecard
                  <small>Browse scorecard tabs while staying the active scorer</small>
                </span>
              </button>
              <button
                type="button"
                className="cricket-settings-item"
                onClick={() => setLeavingScoreOpen(false)}
              >
                <i className="fa-solid fa-baseball-bat-ball" aria-hidden="true"></i>
                <span>
                  Keep scoring
                  <small>Stay on this scoring console</small>
                </span>
              </button>
            </div>
          </BottomSheet>
        )}

        {handingOver && (
          <ScorersSheet
            title="Change scorer"
            note="Pick who scores next — from either squad, or by mobile number. They need to have signed in to RunMitra; you'll follow the live view."
            scorerIds={match.scorerIds}
            squads={match.teams}
            saving={false}
            onSave={async () => undefined}
            onClose={() => setHandingOver(false)}
            handOver={{ excludeIds: me?.player ? [me.player.id] : [], onPick: handOver }}
          />
        )}

        {editingDetails && (
          <BottomSheet
            title="Match details"
            icon="fa-solid fa-pen"
            wide
            onClose={() => setEditingDetails(false)}
            footer={
              <button
                type="button"
                className="cricket-sheet-submit"
                disabled={updateMatch.isPending}
                onClick={() => detailsForm.current?.requestSubmit()}
              >
                <i className="fa-solid fa-check" aria-hidden="true"></i> Save details
              </button>
            }
          >
            <CricketMatchForm existing={match} formRef={detailsForm} onSaved={() => setEditingDetails(false)} />
          </BottomSheet>
        )}

        {enteringResult && <ResultSheet match={match} start={enteringResult} onClose={() => setEnteringResult(null)} />}

        {rescheduling && <RescheduleSheet match={match} onClose={() => setRescheduling(false)} />}

        {pickingScorers && (
          <ScorersSheet
            title="Match Scorers"
            note="Both captains can already edit and score this match. Add anyone else who will score it."
            scorerIds={match.scorerIds}
            squads={match.teams}
            saving={setScorers.isPending}
            onSave={(playerIds) => setScorers.mutateAsync({ id: match.id, playerIds })}
            onClose={() => setPickingScorers(false)}
          />
        )}

        {!onScoreScreen && canManage && upcoming && (
          <div className="cricket-action-bar">
            <Button variant="outline" onClick={() => setEditingDetails(true)}>
              Edit
            </Button>
            {tournamentLocked ? (
              <small className="admin-hint">The tournament is finished — reopen it to play this match.</small>
            ) : (
              <Button variant="primary" onClick={() => navigate(`/matches/${match.id}/setup`)}>
                Start Match
              </Button>
            )}
          </div>
        )}

        {hasLiveActionBar && (
          <div className="cricket-action-bar">
            {seat.mine ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setHandingOver(true)}>
                  <i className="fa-solid fa-people-arrows" aria-hidden="true"></i> Change Scorer
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    sessionStorage.removeItem(`view_match_${match.id}`);
                    navigate(`/matches/${match.id}/score`);
                  }}
                >
                  <i className="fa-solid fa-baseball-bat-ball" aria-hidden="true"></i> Resume Scoring
                </Button>
              </>
            ) : !seat.holder && canManage ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  sessionStorage.removeItem(`view_match_${match.id}`);
                  navigate(`/matches/${match.id}/score`);
                }}
              >
                <i className="fa-solid fa-baseball-bat-ball" aria-hidden="true"></i> Score Match
              </Button>
            ) : null}
          </div>
        )}
      </div>
      </TournamentBannerHead>
    </MatchPlayerProfiles>
  );
}
