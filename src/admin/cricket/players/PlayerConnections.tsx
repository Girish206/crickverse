import { useState } from "react";
import { useFollowCounts } from "../../../api/hooks/cricket/useCricketFollows";
import type { CricketPlayer } from "../../../api/types";
import { ListCard } from "../../components/ListCard";
import { SwipePanels } from "../../SwipePanels";
import { useSwipeTabs } from "../../useSwipeTabs";
import { FollowerRows, FollowingRows } from "./ProfileCounts";
import "../me/me.css";

type Side = "following" | "followers";

const SIDES: { value: Side; label: string; icon: string }[] = [
  { value: "following", label: "Following", icon: "fa-solid fa-star" },
  { value: "followers", label: "Followers", icon: "fa-solid fa-users" },
];

// The profile's Connections tab: two pills, Following (the players, teams
// and tournaments they follow) and Followers (who follows them), each with
// its count; tap or swipe between them. Rows go to the player's profile
// page, or the team's or tournament's.
export function PlayerConnections({ player }: { player: CricketPlayer }) {
  const [side, setSide] = useState<Side>("following");
  const swipeRef = useSwipeTabs(SIDES.map((s) => s.value), side, setSide);
  const { data: counts } = useFollowCounts({ kind: "player", targetId: player.id, teamIndex: null });
  const countOf = (value: Side) => (counts ? (value === "followers" ? counts.followers : (counts.following ?? 0)) : "–");
  const first = player.name.split(" ")[0];

  return (
    <>
      <div className="cricket-squad-toolbar">
        <div ref={swipeRef} className="cricket-status-chips" role="tablist" aria-label="Connections">
          {SIDES.map((s) => (
            <button
              key={s.value}
              type="button"
              role="tab"
              aria-selected={side === s.value}
              className={`cricket-status-chip${side === s.value ? " active" : ""}`}
              onClick={() => setSide(s.value)}
            >
              <i className={s.icon} aria-hidden="true"></i>
              {s.label}
              <span className="cricket-status-chip-count">{countOf(s.value)}</span>
            </button>
          ))}
        </div>
      </div>
      <SwipePanels swipe={swipeRef} values={SIDES.map((s) => s.value)} current={side}>
        {(value) => (
          <ListCard>
            {value === "following" ? (
              <FollowingRows playerId={player.id} empty={`${first} isn't following anyone yet.`} />
            ) : (
              <FollowerRows playerId={player.id} empty={`No one follows ${first} yet.`} />
            )}
          </ListCard>
        )}
      </SwipePanels>
    </>
  );
}
