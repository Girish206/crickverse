import type { CricketInnings, CricketMatch } from "../../../../api/types";
import { PlayerAvatar } from "../../players/PlayerAvatar";
import { withoutRoleMark } from "../matchUtils";
import { setScorerPref, useScorerPrefs } from "../scorerPrefs";
import { ballTotal, isFour, isSix, isWicket, oversText, rate, type BattingRow, type BowlingRow, type NameOf } from "../../stats";
import "./CreaseCard.css";

type BatSlot = "strikerId" | "nonStrikerId";

const ROLE_BADGE_TITLES: Record<string, string> = { C: "Captain", VC: "Vice-captain", WK: "Wicket-keeper" };

// Round C / VC / WK badges beside a crease player's name, so they don't read
// like the batting / bowling style pills.
function CreaseRoleBadges({ roles }: { roles: string[] }) {
  return (
    <>
      {roles.map((role) => (
        <span
          key={role}
          className={`cricket-crease-role-tag is-${role.toLowerCase()}`}
          title={ROLE_BADGE_TITLES[role]}
          aria-label={ROLE_BADGE_TITLES[role]}
        >
          {role}
        </span>
      ))}
    </>
  );
}

// The pitch toggle's picture: a strip with a set of stumps at each end.
function PitchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="3" y="9" width="18" height="6" rx="1" />
      <path d="M6 6v12M18 6v12" />
    </svg>
  );
}

interface Batter {
  slot: BatSlot;
  playerId: number | null;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dots: number;
  sr: string;
  roles: string[];
}

// The scorer's batters-and-bowler card. Two views of the same players, picked
// with the toggle in its header and kept on this device: "Pitch" puts them
// where they stand (the non-striker and the bowler at one end, the striker at
// the other), "Table" lists their figures in columns. Tapping a player changes
// them; Swap strike and Bowlers sit along the bottom in both.
export function CreaseCard({
  match,
  innings,
  batting,
  bowlerRow,
  perOver,
  overLimit,
  lastMan,
  facing,
  busy,
  nameOf,
  photoOf,
  onChangeBatter,
  onChangeBowler,
  onSwap,
  onShowBowlers,
}: {
  match: CricketMatch;
  innings: CricketInnings;
  batting: BattingRow[];
  bowlerRow: BowlingRow | undefined;
  perOver: number;
  overLimit: number | null;
  // Last man stands: one batter, always facing, nobody to swap with.
  lastMan: boolean;
  // Who faces next (the striker, or the last man).
  facing: number | null;
  busy: boolean;
  nameOf: NameOf;
  photoOf: (playerId: number) => string | null;
  onChangeBatter: (slot: BatSlot) => void;
  onChangeBowler: () => void;
  onSwap: () => void;
  onShowBowlers: () => void;
}) {
  const { creaseView: view } = useScorerPrefs();
  const battingTeam = match.teams[innings.battingTeam];
  const bowlingTeam = match.teams[1 - innings.battingTeam];

  // The partnership: everything since the last wicket.
  let lastWicketIdx = -1;
  for (let idx = innings.balls.length - 1; idx >= 0; idx--) {
    if (isWicket(innings.balls[idx])) {
      lastWicketIdx = idx;
      break;
    }
  }
  const pshipBalls = innings.balls.slice(lastWicketIdx + 1);
  const pshipRuns = pshipBalls.reduce((sum, b) => sum + ballTotal(b), 0);
  const pshipFaced = pshipBalls.filter((b) => b.extraType !== "wide" && !b.noDelivery).length;

  const batterAt = (slot: BatSlot): Batter => {
    const playerId = slot === "strikerId" ? facing : innings[slot];
    const row = batting.find((r) => r.playerId === playerId);
    const runs = row?.runs ?? 0;
    const balls = row?.balls ?? 0;
    const dots =
      playerId === null
        ? 0
        : innings.balls.filter((b) => b.batterId === playerId && b.extraType !== "wide" && !b.noDelivery && b.runs === 0)
            .length;
    const roles: string[] = [];
    if (playerId !== null) {
      if (battingTeam.captainId === playerId) roles.push("C");
      else if (battingTeam.viceCaptainId === playerId) roles.push("VC");
      if (battingTeam.keeperId === playerId) roles.push("WK");
    }
    return {
      slot,
      playerId,
      runs,
      balls,
      fours: row?.fours ?? 0,
      sixes: row?.sixes ?? 0,
      dots,
      sr: balls > 0 ? ((runs / balls) * 100).toFixed(1) : "0.0",
      roles,
    };
  };
  const striker = batterAt("strikerId");
  const nonStriker = lastMan ? null : batterAt("nonStrikerId");
  const batters = nonStriker ? [striker, nonStriker] : [striker];

  const bowlerId = innings.bowlerId;
  const bowlerRoles: string[] = [];
  if (bowlerId !== null) {
    if (bowlingTeam.captainId === bowlerId) bowlerRoles.push("C");
    else if (bowlingTeam.viceCaptainId === bowlerId) bowlerRoles.push("VC");
  }
  const bowled = bowlerRow !== undefined && bowlerRow.legalBalls > 0;
  const bowlerOvers = bowlerRow ? oversText(bowlerRow.legalBalls, perOver) : "0.0";
  const econ = bowled ? rate(bowlerRow.runs, bowlerRow.legalBalls, perOver) : "0.00";
  // Runs a full over's worth costs (whatever an over's length): cheap, so-so
  // or costly.
  const perSix = bowled ? (bowlerRow.runs / bowlerRow.legalBalls) * 6 : 0;
  const econTone = !bowled ? "" : perSix < 6 ? " is-good" : perSix < 9 ? " is-fair" : " is-poor";
  const bowlerWides = bowlerRow?.wides ?? 0;
  const bowlerNoBalls = bowlerRow?.noBalls ?? 0;
  const bowlerBalls = bowlerId === null ? [] : innings.balls.filter((b) => b.bowlerId === bowlerId && b.extraType !== "penalty");
  const bowlerFours = bowlerBalls.filter(isFour).length;
  const bowlerSixes = bowlerBalls.filter(isSix).length;
  const bowlerNote = [
    `${bowlerRow?.dots ?? 0} dot${bowlerRow?.dots === 1 ? "" : "s"}`,
    bowlerWides + bowlerNoBalls > 0 ? `${bowlerWides}wd ${bowlerNoBalls}nb` : null,
    overLimit !== null ? `max ${overLimit} ov` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const nameFor = (playerId: number | null) => (playerId === null ? "—" : withoutRoleMark(nameOf(playerId)));
  const face = (playerId: number | null, emptyIcon: string) =>
    playerId !== null ? (
      <PlayerAvatar name={nameOf(playerId)} photoUrl={photoOf(playerId)} className="cricket-crease-face" />
    ) : (
      <span className="cricket-crease-face is-empty">
        <i className={`fa-solid ${emptyIcon}`} aria-hidden="true"></i>
      </span>
    );

  const swapDisabled = busy || innings.strikerId === null || innings.nonStrikerId === null;

  return (
    <div className="cricket-crease-card">
      <div className="cricket-crease-viewbar">
        <div className="cricket-crease-toggle" role="group" aria-label="Show the players">
          <button type="button" aria-pressed={view === "pitch"} onClick={() => setScorerPref("creaseView", "pitch")}>
            <PitchIcon />
            Pitch
          </button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setScorerPref("creaseView", "table")}>
            <i className="fa-solid fa-table-list" aria-hidden="true"></i>
            Table
          </button>
        </div>
        <span className="cricket-crease-pship" title="Current partnership">
          P&apos;ship <b>{pshipRuns}</b> ({pshipFaced}b)
        </span>
      </div>

      {view === "pitch" ? (
        <div className="cricket-crease-pitch">
          <span className="cricket-crease-ring" aria-hidden="true"></span>
          <span className="cricket-crease-strip" aria-hidden="true">
            <span className="cricket-crease-stumps is-bowling-end"></span>
            <span className="cricket-crease-stumps is-batting-end"></span>
            <span className="cricket-crease-path"></span>
          </span>

          {nonStriker && (
            <button
              type="button"
              className="cricket-crease-marker is-non-striker"
              disabled={nonStriker.playerId === null || busy}
              onClick={() => onChangeBatter("nonStrikerId")}
              title={nonStriker.playerId === null ? undefined : "Change non-striker"}
            >
              <span className="cricket-crease-avatar-wrap">{face(nonStriker.playerId, "fa-user")}</span>
              <span className="cricket-crease-marker-text">
                <span className="cricket-crease-marker-name">{nameFor(nonStriker.playerId)}</span>
                <span className="cricket-crease-marker-figs">
                  <b>{nonStriker.runs}</b> ({nonStriker.balls})
                </span>
              </span>
            </button>
          )}

          <button
            type="button"
            className="cricket-crease-marker is-striker"
            disabled={striker.playerId === null || busy}
            onClick={() => onChangeBatter("strikerId")}
            title={striker.playerId === null ? undefined : "Change striker"}
          >
            <span className="cricket-crease-avatar-wrap">
              {face(striker.playerId, "fa-user")}
              {striker.playerId !== null && (
                <span className="cricket-crease-strike-dot" aria-hidden="true">
                  <i className="fa-solid fa-baseball-bat-ball"></i>
                </span>
              )}
            </span>
            <span className="cricket-crease-marker-text">
              <span className="cricket-crease-marker-name">
                {nameFor(striker.playerId)}
                {striker.playerId !== null && <span className="visually-hidden"> (on strike)</span>}
              </span>
              <span className="cricket-crease-marker-figs">
                <b className="is-runs">{striker.runs}</b> ({striker.balls})
                <span className="cricket-crease-marker-sr"> · SR {striker.sr}</span>
              </span>
            </span>
          </button>

          <button
            type="button"
            className="cricket-crease-marker is-bowler"
            disabled={bowlerId === null || busy}
            onClick={onChangeBowler}
            title={bowlerId === null ? undefined : "Change bowler"}
          >
            <span className="cricket-crease-avatar-wrap">{face(bowlerId, "fa-baseball")}</span>
            <span className="cricket-crease-marker-text">
              <span className="cricket-crease-marker-name">
                {bowlerId === null ? "Choose bowler" : nameFor(bowlerId)}
                {bowlerRoles.length > 0 && <CreaseRoleBadges roles={bowlerRoles} />}
              </span>
              {bowlerId !== null && (
                <span className="cricket-crease-marker-figs">
                  {bowlerOvers}-{bowlerRow?.maidens ?? 0}-{bowlerRow?.runs ?? 0}-
                  <b className={bowlerRow?.wickets ? "is-wkts" : undefined}>{bowlerRow?.wickets ?? 0}</b>
                  {" · "}
                  <span className={`cricket-crease-econ${econTone}`}>Econ {econ}</span>
                </span>
              )}
            </span>
          </button>

          <span className="cricket-crease-hint">Tap to change</span>
        </div>
      ) : (
        <div className="cricket-crease-table">
          <div className="cricket-crease-trow is-head is-batting">
            <span className="cricket-crease-tag">
              <i className="fa-solid fa-baseball-bat-ball" aria-hidden="true"></i>
              Batting
            </span>
            <span>R</span>
            <span>B</span>
            <span>4s</span>
            <span>6s</span>
            <span>SR</span>
          </div>
          {batters.map((b) => {
            const isStriker = b.slot === "strikerId";
            return (
              <button
                key={b.slot}
                type="button"
                className={`cricket-crease-trow is-batting is-player${isStriker ? " is-striker" : ""}`}
                disabled={b.playerId === null || busy}
                onClick={() => onChangeBatter(b.slot)}
                title={b.playerId === null ? undefined : `Change ${isStriker ? "striker" : "non-striker"}`}
              >
                <span className="cricket-crease-who-cell">
                  <span className="cricket-crease-avatar-wrap">
                    {face(b.playerId, "fa-user")}
                    {isStriker && b.playerId !== null && (
                      <span className="cricket-crease-strike-dot" aria-hidden="true">
                        <i className="fa-solid fa-baseball-bat-ball"></i>
                      </span>
                    )}
                  </span>
                  <span className="cricket-crease-who-text">
                    <span className="cricket-crease-who-name">
                      <span className="cricket-crease-who-label">{nameFor(b.playerId)}</span>
                      {b.roles.length > 0 && <CreaseRoleBadges roles={b.roles} />}
                    </span>
                    <span className="cricket-crease-who-note">
                      {isStriker && b.playerId !== null ? "On strike · " : ""}
                      {b.dots} dot{b.dots === 1 ? "" : "s"}
                    </span>
                  </span>
                </span>
                <span className="is-runs">{b.runs}</span>
                <span>{b.balls}</span>
                <span className={b.fours ? "is-four" : undefined}>{b.fours}</span>
                <span className={b.sixes ? "is-six" : undefined}>{b.sixes}</span>
                <span className="is-small">{b.sr}</span>
              </button>
            );
          })}

          <div className="cricket-crease-trow is-head is-bowling">
            <span className="cricket-crease-tag">
              <i className="fa-solid fa-baseball" aria-hidden="true"></i>
              Bowling
            </span>
            <span>O</span>
            <span>M</span>
            <span>R</span>
            <span>W</span>
            <span>Econ</span>
          </div>
          <button
            type="button"
            className="cricket-crease-trow is-bowling is-player"
            disabled={bowlerId === null || busy}
            onClick={onChangeBowler}
            title={bowlerId === null ? undefined : "Change bowler"}
          >
            <span className="cricket-crease-who-cell">
              <span className="cricket-crease-avatar-wrap">{face(bowlerId, "fa-baseball")}</span>
              <span className="cricket-crease-who-text">
                <span className="cricket-crease-who-name">
                  <span className="cricket-crease-who-label">{nameFor(bowlerId)}</span>
                  {bowlerRoles.length > 0 && <CreaseRoleBadges roles={bowlerRoles} />}
                </span>
                <span className="cricket-crease-who-note" title={`4s ${bowlerFours} · 6s ${bowlerSixes} conceded`}>
                  {bowlerId === null ? "Tap to choose the bowler" : bowlerNote}
                </span>
              </span>
            </span>
            <span>{bowlerOvers}</span>
            <span>{bowlerRow?.maidens ?? 0}</span>
            <span>{bowlerRow?.runs ?? 0}</span>
            <span className={`is-runs${bowlerRow?.wickets ? " is-wkts" : ""}`}>{bowlerRow?.wickets ?? 0}</span>
            <span className={`is-small cricket-crease-econ${econTone}`}>{econ}</span>
          </button>
        </div>
      )}

      <div className={`cricket-crease-actions${lastMan ? " is-single" : ""}`}>
        {!lastMan && (
          <button type="button" disabled={swapDisabled} onClick={onSwap} title="Swap strike">
            <i className="fa-solid fa-arrow-right-arrow-left" aria-hidden="true"></i>
            Swap strike
          </button>
        )}
        <button type="button" onClick={onShowBowlers} title="View the bowlers and the last overs">
          <i className="fa-solid fa-baseball" aria-hidden="true"></i>
          Bowlers
        </button>
      </div>
    </div>
  );
}
