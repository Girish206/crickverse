import { useState } from "react";
import { useCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { useSetCricketSquad, useTournamentPlayerMobiles } from "../../../api/hooks/cricket/useCricketTournaments";
import { usePreviousSeasonPlayers } from "./previousSeason";
import type { CricketTournament } from "../../../api/types";
import { Button } from "../../components/Button";
import { confirmAction } from "../../components/confirmDelete";
import { BottomSheet } from "../BottomSheet";
import { AddPlayerByMobile } from "../players/AddPlayerByMobile";
import { PlayerCard } from "../players/PlayerCard";
import { EmptyState } from "../../components/EmptyState";

// The tournament's squad. There can be many players, so they aren't listed
// here: players join by mobile number right in this card (a new number joins
// the shared player list too) and show up under Match Players; the squad
// opens in its own sheet to search or take players out.
export function CricketSquadPicker({ tournament, busy }: { tournament: CricketTournament; busy: boolean }) {
  const setSquad = useSetCricketSquad();
  const [viewing, setViewing] = useState(false);
  const [fromPrevious, setFromPrevious] = useState(false);
  const previous = usePreviousSeasonPlayers(tournament);
  const count = tournament.playerIds.length;

  return (
    <>
      <AddPlayerByMobile
        searchByName
        blockedReason={(id) => (tournament.playerIds.includes(id) ? "Already in the squad" : null)}
        onAdded={(player) => setSquad.mutate({ id: tournament.id, playerIds: [...tournament.playerIds, player.id] })}
      />
      <div className="d-flex flex-wrap gap-2 mt-2">
        {previous && previous.playerIds.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => setFromPrevious(true)}>
            <i className="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> From {previous.label} (
            {previous.playerIds.length})
          </Button>
        )}
        <Button variant="outline" size="sm" disabled={count === 0} onClick={() => setViewing(true)}>
          <i className="fa-solid fa-users" aria-hidden="true"></i> View squad ({count})
        </Button>
      </div>
      {viewing && <SquadSheet tournament={tournament} busy={busy} onClose={() => setViewing(false)} />}
      {fromPrevious && previous && (
        <PreviousSeasonSheet
          tournament={tournament}
          label={previous.label}
          playerIds={previous.playerIds}
          onClose={() => setFromPrevious(false)}
        />
      )}
    </>
  );
}

// Picks players from the previous season, all ticked to start with; Add
// puts the ticked ones in the squad.
function PreviousSeasonSheet({
  tournament,
  label,
  playerIds,
  onClose,
}: {
  tournament: CricketTournament;
  label: string;
  playerIds: number[];
  onClose: () => void;
}) {
  const { data: players } = useCricketPlayers();
  const setSquad = useSetCricketSquad();
  const [picked, setPicked] = useState<Set<number>>(() => new Set(playerIds));
  const [search, setSearch] = useState("");
  const playerById = new Map((players ?? []).map((player) => [player.id, player]));
  const listed = playerIds.flatMap((id) => {
    const player = playerById.get(id);
    return player ? [player] : [];
  });
  const term = search.trim().toLowerCase();
  const visible = term ? listed.filter((player) => player.name.toLowerCase().includes(term)) : listed;
  const allPicked = listed.length > 0 && listed.every((player) => picked.has(player.id));

  function toggle(id: number) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function add() {
    try {
      await setSquad.mutateAsync({ id: tournament.id, playerIds: [...tournament.playerIds, ...picked] });
      onClose();
    } catch {
      // Shown as a toast.
    }
  }

  return (
    <BottomSheet
      title={`Players from ${label}`}
      icon="fa-solid fa-clock-rotate-left"
      onClose={onClose}
      fullScreen
      footer={
        <button
          type="button"
          className="cricket-sheet-submit"
          disabled={picked.size === 0 || setSquad.isPending}
          onClick={add}
        >
          <i className="fa-solid fa-check" aria-hidden="true"></i>{" "}
          {picked.size ? `Add ${picked.size} to the squad` : "Pick players to add"}
        </button>
      }
    >
      <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
        <p className="admin-hint mb-0">Not in this season's squad or on a team yet.</p>
        <button
          type="button"
          className="admin-link-btn"
          onClick={() => setPicked(allPicked ? new Set() : new Set(listed.map((player) => player.id)))}
        >
          {allPicked ? "Clear all" : "Select all"}
        </button>
      </div>
      <input
        type="search"
        className="form-control shadow-none mb-3"
        placeholder="Search players"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {visible.length === 0 ? (
        <EmptyState icon="fa-magnifying-glass" tone="neutral" title="Nothing found" compact>
          No players match "{search}".
        </EmptyState>
      ) : (
        <div className="cricket-player-card-list is-grid">
          {visible.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              selected={picked.has(player.id)}
              onClick={() => toggle(player.id)}
            />
          ))}
        </div>
      )}
    </BottomSheet>
  );
}

// The squad, searchable; tapping a player takes them out (and back in, for
// anyone taken out while the sheet is open). Each tap saves straight away.
function SquadSheet({
  tournament,
  busy,
  onClose,
}: {
  tournament: CricketTournament;
  busy: boolean;
  onClose: () => void;
}) {
  const { data: players } = useCricketPlayers();
  const setSquad = useSetCricketSquad();
  const { data: mobiles } = useTournamentPlayerMobiles(tournament.id);
  const [search, setSearch] = useState("");
  // Taken out this visit: still listed (unticked) so they can be ticked back.
  const [dropped, setDropped] = useState<number[]>([]);

  const squad = new Set(tournament.playerIds);
  const matched = new Set(tournament.matchSets.flatMap((set) => set.playerIds));
  const playerById = new Map((players ?? []).map((player) => [player.id, player]));
  const listed = [...tournament.playerIds, ...dropped.filter((id) => !squad.has(id))].flatMap((id) => {
    const player = playerById.get(id);
    return player ? [player] : [];
  });
  // By name, or by mobile number (digits only, so "98765 43210" matches too).
  const term = search.trim().toLowerCase();
  const digits = term.replace(/\D/g, "");
  const byNumber = digits.length >= 3 && /^[\d\s+()-]+$/.test(term);
  const visible = listed.filter((player) => {
    if (!term) return true;
    if (byNumber) return (mobiles?.get(player.id) ?? player.mobile ?? "").replace(/\D/g, "").includes(digits);
    return player.name.toLowerCase().includes(term);
  });
  const saving = busy || setSquad.isPending;

  function save(playerIds: number[]) {
    setSquad.mutate({ id: tournament.id, playerIds });
  }

  // Dropping a matched player also takes them out of their set — check first.
  async function toggle(playerId: number) {
    if (!squad.has(playerId)) return save([...tournament.playerIds, playerId]);
    if (
      matched.has(playerId) &&
      !(await confirmAction(
        "Remove from the squad?",
        "This player is in a matched set and will be taken out of it.",
        "Yes, remove",
      ))
    ) {
      return;
    }
    save(tournament.playerIds.filter((id) => id !== playerId));
    setDropped((current) => [...current, playerId]);
  }

  return (
    <BottomSheet title={`Squad (${tournament.playerIds.length})`} icon="fa-solid fa-users" onClose={onClose} fullScreen>
      <p className="admin-hint">Untick a player to take them out of the squad.</p>
      <input
        type="search"
        className="form-control shadow-none mb-3"
        placeholder="Search by name or mobile number"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {visible.length === 0 ? (
        <EmptyState icon="fa-magnifying-glass" tone="neutral" title="Nothing found" compact>
          No players match "{search}".
        </EmptyState>
      ) : (
        <div className="cricket-player-card-list is-grid">
          {visible.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              selected={squad.has(player.id)}
              disabled={saving}
              tag={matched.has(player.id) ? "Matched" : undefined}
              onClick={() => void toggle(player.id)}
            />
          ))}
        </div>
      )}
    </BottomSheet>
  );
}
