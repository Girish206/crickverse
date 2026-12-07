import type { CricketMatch, CricketPlayer } from "../../../api/types";
import { ListCard } from "../../components/ListCard";
import { battingStyleOf, bowlingStyleOf, roleOf } from "../playerRoles";
import "../me/me.css";

const day = (value: string) =>
  new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// The profile's last tab: who the player is — role, how they bat and bowl,
// when they first and last played and when they joined.
export function PlayerDetails({ player, matches }: { player: CricketPlayer; matches: CricketMatch[] }) {
  const role = roleOf(player.role);
  const batting = battingStyleOf(player.battingStyle);
  const bowling = bowlingStyleOf(player.bowlingStyle);
  const dates = matches
    .filter((m) => m.status === "completed" || m.status === "live")
    .map((m) => m.scheduledAt ?? m.createdAt)
    .sort();

  const rows: { icon: string; label: string; value: string; note?: string; flip?: boolean }[] = [
    { icon: "fa-user", label: "Role", value: role?.label ?? "Not set" },
    {
      icon: batting?.icon ?? "fa-baseball-bat-ball",
      label: "Batting",
      value: batting?.label ?? "Not set",
      note: batting?.short,
      flip: batting?.flipIcon,
    },
    { icon: bowling?.icon ?? "fa-baseball", label: "Bowling", value: bowling?.label ?? "Not set", note: bowling?.short },
    ...(dates.length
      ? [
          { icon: "fa-flag", label: "First match", value: day(dates[0]) },
          { icon: "fa-clock-rotate-left", label: "Latest match", value: day(dates[dates.length - 1]) },
        ]
      : []),
    ...(player.createdAt ? [{ icon: "fa-calendar-check", label: "On RunMitra since", value: day(player.createdAt) }] : []),
    ...(player.hasLogin !== undefined
      ? [{ icon: "fa-mobile-screen", label: "App", value: player.hasLogin ? "Signed up" : "Not signed up yet" }]
      : []),
  ];

  return (
    <ListCard>
      <dl className="cv-detail-list">
        {rows.map((row) => (
          <div key={row.label}>
            <span className="cv-sheet-badge cv-sheet-icon" aria-hidden="true">
              <i className={`fa-solid ${row.icon}`} style={row.flip ? { transform: "scaleX(-1)" } : undefined}></i>
            </span>
            <dt>{row.label}</dt>
            <dd>
              {row.value}
              {row.note && <small>{row.note}</small>}
            </dd>
          </div>
        ))}
      </dl>
    </ListCard>
  );
}
