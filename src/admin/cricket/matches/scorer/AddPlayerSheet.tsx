import { useState } from "react";
import { useChangeCricketSquad, useTeamPlayers } from "../../../../api/hooks/cricket/useCricketMatches";
import { useCricketPlayers } from "../../../../api/hooks/cricket/useCricketPlayers";
import type { CricketMatch } from "../../../../api/types";
import { BottomSheet } from "../../BottomSheet";
import { AddPlayerByMobile } from "../../players/AddPlayerByMobile";
import { PlayerCard } from "../../players/PlayerCard";
import type { NameOf } from "../../stats";
import { hasPlayed, teamKeyOf } from "../matchUtils";
import { SearchField } from "../../SearchField";

// Late arrivals join a side mid-match, several at once — or one comes in
// for someone who hasn't played yet.
export function AddPlayerSheet({
  match,
  nameOf,
  initialTeam,
  onClose,
}: {
  match: CricketMatch;
  nameOf: NameOf;
  initialTeam: 0 | 1;
  onClose: () => void;
}) {
  const changeSquad = useChangeCricketSquad();
  const { data: players } = useCricketPlayers();
  const playerById = new Map((players ?? []).map((player) => [player.id, player]));
  const [team, setTeam] = useState<0 | 1>(initialTeam);
  // Everyone picked to join, in the order picked.
  const [addIds, setAddIds] = useState<number[]>([]);
  const [replaceId, setReplaceId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  // The side's whole team (its roster, and anyone who has played for it),
  // less anyone already playing in this match.
  const { data: roster } = useTeamPlayers(teamKeyOf(match, team));
  const playing = new Set(match.teams.flatMap((side) => side.playerIds));
  // Everyone in the side's team who isn't playing is a substitute, listed
  // with anyone brought in by mobile number.
  const candidates = [...new Set([...(roster ?? []), ...addIds])].filter((id) => !playing.has(id));
  const term = search.trim().toLowerCase();
  const shown = candidates.filter((id) => nameOf(id).toLowerCase().includes(term));
  const replaceable = match.teams[team].playerIds.filter((id) => !hasPlayed(match, id));
  // A swap is one for one: with two or more picked, they all join as extras.
  const replacing = addIds.length === 1 ? replaceId : null;
  const side = match.teams[team];

  function chooseTeam(next: 0 | 1) {
    setTeam(next);
    setAddIds([]);
    setReplaceId(null);
  }

  function toggle(playerId: number) {
    setAddIds((current) => (current.includes(playerId) ? current.filter((id) => id !== playerId) : [...current, playerId]));
  }

  // One at a time, as the API takes them; whoever made it in before a
  // refusal (shown as a toast) drops off the list, and the rest stay picked.
  async function save() {
    if (addIds.length === 0) return;
    setSaving(true);
    const added: number[] = [];
    try {
      for (const addId of addIds) {
        await changeSquad.mutateAsync({ id: match.id, team, addId, replaceId: replacing });
        added.push(addId);
      }
      onClose();
    } catch {
      setAddIds((current) => current.filter((id) => !added.includes(id)));
      if (added.length) setReplaceId(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet
      title="Add players"
      icon="fa-solid fa-user-plus"
      onClose={onClose}
      fullScreen
      footer={
        <button type="button" className="cricket-sheet-submit" onClick={save} disabled={addIds.length === 0 || saving}>
          <i className="fa-solid fa-check" aria-hidden="true"></i>{" "}
          {addIds.length === 0
            ? "Choose players"
            : replacing !== null
              ? `${nameOf(addIds[0])} in for ${nameOf(replacing)}`
              : addIds.length === 1
                ? `Add ${nameOf(addIds[0])} to ${side.name}`
                : `Add ${addIds.length} players to ${side.name}`}
        </button>
      }
    >
      <p className="cricket-sheet-context">Late arrivals — add as many as you need — or a substitute for someone who hasn't played yet.</p>

      <div className="cricket-manage-sides" role="radiogroup" aria-label="Side">
        {match.teams.map((side, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={team === i}
            className={team === i ? "active" : ""}
            onClick={() => chooseTeam(i as 0 | 1)}
          >
            <span>{side.name}</span> <small>{side.playerIds.length}</small>
          </button>
        ))}
      </div>

      <label className="cricket-sheet-label">Players</label>
      <AddPlayerByMobile
        blockedReason={(playerId) =>
          playing.has(playerId) ? "Already playing in this match" : addIds.includes(playerId) ? "Already picked below" : null
        }
        onAdded={(player) => setAddIds((current) => (current.includes(player.id) ? current : [...current, player.id]))}
      />
      {candidates.length > 6 && (
        <SearchField label="Search players" value={search} onChange={setSearch} />
      )}
      {shown.length === 0 ? (
        <p className="cricket-manage-empty">
          {candidates.length === 0 ? `Everyone in ${side.name} is already playing.` : `No one matches "${search}".`}
        </p>
      ) : (
        <section className="cricket-player-card-group">
          <h3 className="cricket-player-card-group-title">
            Substitutes <span>{shown.length}</span>
          </h3>
          <div className="cricket-player-card-list">
            {shown.map((id) => (
              <PlayerCard
                key={id}
                player={playerById.get(id)}
                fallbackName={nameOf(id)}
                selected={addIds.includes(id)}
                onClick={() => toggle(id)}
              />
            ))}
          </div>
        </section>
      )}

      {addIds.length > 1 ? (
        <p className="cricket-manage-replace-hint">
          <i className="fa-solid fa-circle-info" aria-hidden="true"></i> They join as extras, so {side.name} go up to{" "}
          {side.playerIds.length + addIds.length} players. To swap someone out instead, pick one player at a time.
        </p>
      ) : (
        <>
          <label className="cricket-sheet-label">Replacing (optional)</label>
          {replaceable.length === 0 ? (
            <p className="admin-hint">Everyone on {side.name} has played — the player joins as an extra.</p>
          ) : (
            <div className="cricket-chip-choice cricket-manage-replace" role="radiogroup" aria-label="Replacing">
              <button type="button" role="radio" aria-checked={replaceId === null} className={replaceId === null ? "active" : ""} onClick={() => setReplaceId(null)}>
                No one
              </button>
              {replaceable.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={replaceId === id}
                  className={replaceId === id ? "active" : ""}
                  onClick={() => setReplaceId(id)}
                >
                  {nameOf(id)}
                </button>
              ))}
            </div>
          )}
          {replaceable.length > 0 && <p className="cricket-manage-replace-hint">
            <i className="fa-solid fa-circle-info" aria-hidden="true"></i>{" "}
            {replaceId === null
              ? `The player joins as an extra, so ${side.name} go up to ${side.playerIds.length + 1} players. Pick someone above to swap them out instead.`
              : `${nameOf(replaceId)} leaves ${side.name} and the new player takes their place, so the side stays at ${side.playerIds.length}.`}{" "}
            Only players who haven't batted, bowled or fielded can be replaced.
          </p>}
        </>
      )}
    </BottomSheet>
  );
}
