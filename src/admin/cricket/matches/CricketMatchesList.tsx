import { useRef, useState, type CSSProperties } from "react";
import { tournamentLine } from "../tournaments/TournamentCard";
import { useCricketMatches } from "../../../api/hooks/cricket/useCricketMatches";
import { useCricketTournaments } from "../../../api/hooks/cricket/useCricketTournaments";
import type { CricketMatch, CricketMatchStatus } from "../../../api/types";
import { ListCard } from "../../components/ListCard";
import { Button } from "../../components/Button";
import { BottomSheet } from "../BottomSheet";
import SelectInput from "../../dms/components/SelectInput";
import { CricketKpis } from "../CricketKpis";
import { CricketMatchForm } from "./CricketMatchForm";
import { MatchCard, type MatchNote } from "./matchUi";
import "../../dms/css/adminDisplays.css";
import "../../admin.css";
import "../cricket.css";
import { Loader } from "../../components/Loader";
import { useSwipeTabs } from "../../useSwipeTabs";
import { useFirstScreenful } from "../../useFirstScreenful";
import { usePageTabsHeight, usePinned } from "../usePageTabsHeight";
import { SwipePanels } from "../../SwipePanels";
import { EmptyAction, EmptyState, type EmptyTone } from "../../components/EmptyState";

type Filter = "all" | CricketMatchStatus;

// What an empty status tab says: why nothing is there and when it fills.
const EMPTY_COPY: Partial<Record<Filter, { icon: string; tone: EmptyTone; title: string; hint: string }>> = {
  all: { icon: "fa-baseball-bat-ball", tone: "brand", title: "No matches yet", hint: "Scheduled matches show up here." },
  live: {
    icon: "fa-tower-broadcast",
    tone: "live",
    title: "Nothing live right now",
    hint: "A match shows up here as soon as scoring starts.",
  },
  scheduled: { icon: "fa-calendar-days", tone: "info", title: "No upcoming matches", hint: "Scheduled matches will appear here." },
  completed: {
    icon: "fa-flag-checkered",
    tone: "success",
    title: "No finished matches yet",
    hint: "Results land here once a match ends.",
  },
};

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "live", label: "Live" },
  { value: "scheduled", label: "Upcoming" },
  { value: "completed", label: "Completed" },
];


// Status filter + card grid, shared by the Matches page and a tournament's
// Matches tab.
export function MatchesBoard({
  matches,
  tournamentNames,
  onNew,
  footnote,
}: {
  matches: CricketMatch[];
  tournamentNames?: Map<number, string>;
  onNew?: () => void;
  footnote?: (match: CricketMatch) => MatchNote | null;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const swipeRef = useSwipeTabs(FILTERS.map((f) => f.value), filter, setFilter);
  const drawn = useFirstScreenful();
  // On a page with a tab bar (a tournament's, team's or player's Matches),
  // the status chips pin under it like the leaderboard's categories, and
  // run to the screen's edges once pinned (.is-under-tabs in cricket.css).
  const pageTabsH = usePageTabsHeight();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const pinned = usePinned(toolbarRef);
  // Order in 'all': Live first, then upcoming (ascending), then completed (descending).
  const statusRank = (m: CricketMatch) => (m.status === "live" ? 0 : m.status === "scheduled" ? 1 : 2);
  const sortMatches = (filter: Filter) => (a: CricketMatch, b: CricketMatch) => {
    if (filter === "all") {
      const rankA = statusRank(a);
      const rankB = statusRank(b);
      if (rankA !== rankB) return rankA - rankB;
    }
    // Upcoming matches: ascending order (earliest upcoming match first)
    if (a.status === "scheduled" && b.status === "scheduled") {
      return (a.scheduledAt ?? a.createdAt).localeCompare(b.scheduledAt ?? b.createdAt);
    }
    // Completed / abandoned matches: descending order (most recently finished first)
    if (
      (a.status === "completed" || a.status === "abandoned") &&
      (b.status === "completed" || b.status === "abandoned")
    ) {
      return (b.scheduledAt ?? b.createdAt).localeCompare(a.scheduledAt ?? a.createdAt);
    }
    // Live matches: newest first
    return (b.scheduledAt ?? b.createdAt).localeCompare(a.scheduledAt ?? a.createdAt);
  };

  const countOf = (value: Filter) =>
    matches.filter((m) => value === "all" || m.status === value || (value === "completed" && m.status === "abandoned")).length;
  // One per tab, so a swipe shows the next tab's list coming in.
  const listFor = (filter: Filter) => {
    const visible = matches
      .filter((match) => filter === "all" || match.status === filter || (filter === "completed" && match.status === "abandoned"))
      .sort(sortMatches(filter));
    const copy = EMPTY_COPY[matches.length === 0 ? "all" : filter] ?? EMPTY_COPY.all!;
    return visible.length === 0 ? (
      <EmptyState
        className="is-fill"
        icon={copy.icon}
        tone={copy.tone}
        title={copy.title}
        action={
          matches.length === 0 ? (
            onNew && (
              <EmptyAction onClick={onNew} icon="fa-plus">
                Schedule a match
              </EmptyAction>
            )
          ) : (
            <EmptyAction
              onClick={() => setFilter("all")}
              count={matches.length}
              countLabel={`${matches.length} ${matches.length === 1 ? "match" : "matches"}`}
            >
              View all
            </EmptyAction>
          )
        }
      >
        {copy.hint}
      </EmptyState>
    ) : (
      <div className="cricket-match-grid">
        {visible.slice(0, drawn).map((match) => (
          <MatchCard
            key={match.id}
            match={match}
            tournamentName={match.tournamentId === null ? undefined : tournamentNames?.get(match.tournamentId)}
            footnote={footnote?.(match)}
          />
        ))}
      </div>
    );
  };
  return (
    <>
      <div
        ref={toolbarRef}
        className={`cricket-squad-toolbar${pageTabsH > 0 ? " is-under-tabs" : ""}${pinned ? " is-pinned" : ""}`}
        style={pageTabsH > 0 ? ({ "--cv-page-tabs-h": `${pageTabsH}px` } as CSSProperties) : undefined}>
        <div ref={swipeRef} className="cricket-status-chips" role="tablist" aria-label="Match status">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={filter === f.value}
              className={`cricket-status-chip is-${f.value}${filter === f.value ? " active" : ""}`}
              onClick={() => setFilter(f.value)}
            >
              {f.value !== "all" && <span className="cricket-status-chip-dot" aria-hidden="true" />}
              {f.label}
              <span className="cricket-status-chip-count">{countOf(f.value)}</span>
            </button>
          ))}
        </div>
      </div>
      <SwipePanels swipe={swipeRef} values={FILTERS.map((f) => f.value)} current={filter}>
        {listFor}
      </SwipePanels>
    </>
  );
}

export function CricketMatchesList() {
  // null = all matches, "none" = the standalone ones.
  const [tournamentId, setTournamentId] = useState<number | "none" | null>(null);
  const { data: matches, isLoading } = useCricketMatches(tournamentId ?? undefined);
  const { data: tournaments } = useCricketTournaments();
  const [creating, setCreating] = useState(false);
  const tournamentNames = new Map((tournaments ?? []).map((t) => [t.id, tournamentLine(t)]));
  const all = matches ?? [];

  return (
    <ListCard
      title="Matches"
      icon="fa-solid fa-calendar-days"
      subtitle="Fixtures, live games and results"
      plain
      action={
        // With no matches yet, the empty list's "Schedule a match" is the one button.
        all.length > 0 ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            <i className="fa-solid fa-plus" aria-hidden="true" style={{ marginRight: 6 }}></i>
            New Match
          </Button>
        ) : undefined
      }
    >
      <CricketKpis
        variant="hero"
        art="matches"
        items={[
          { label: "Matches", value: all.length, icon: "fa-calendar-days", tone: "total" },
          { label: "Live now", value: all.filter((m) => m.status === "live").length, icon: "fa-tower-broadcast", tone: "active" },
          { label: "Upcoming", value: all.filter((m) => m.status === "scheduled").length, icon: "fa-clock", tone: "login" },
          {
            label: "Completed",
            value: all.filter((m) => m.status === "completed" || m.status === "abandoned").length,
            icon: "fa-flag-checkered",
            tone: "guest",
          },
        ]}
      />
      <div className="cricket-filter-select">
        <SelectInput
          label="Tournament"
          size="sm"
          options={[
            { value: "none", label: "No tournament" },
            ...(tournaments ?? []).map((t) => ({ value: t.id, label: t.name })),
          ]}
          value={tournamentId ?? ""}
          onChange={(value) => setTournamentId(value || null)}
        />
      </div>
      {isLoading ? (
        <Loader />
      ) : (
        <MatchesBoard matches={all} tournamentNames={tournamentNames} onNew={() => setCreating(true)} />
      )}

      {creating && (
        <BottomSheet
          title="New Match"
          icon="fa-solid fa-baseball-bat-ball"
          onClose={() => setCreating(false)}
          wide
          fullScreen
        >
          <CricketMatchForm
            tournamentId={typeof tournamentId === "number" ? tournamentId : undefined}
            onSaved={() => setCreating(false)}
          />
        </BottomSheet>
      )}
    </ListCard>
  );
}
