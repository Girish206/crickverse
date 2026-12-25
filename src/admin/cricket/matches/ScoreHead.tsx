import { avatarColorFor } from "../avatarColor";
import { TeamMark } from "../teams/TeamMark";

export type ScoreHeadData = {
  team: string;
  logoUrl?: string | null;
  inningsTag: string;
  score: string;
  // Overs bowled ("19.4") of the innings' maximum.
  overs: string;
  maxOvers: number;
  crr: string;
  // The share of the innings' balls bowled (0 to 1), drawn as a bar under the score.
  progress?: number;
  // The innings' extras, and what they're made of ("2wd, 1nb").
  extras?: { total: number; detail: string } | null;
  // The first innings' total at the current rate; null when there's none to show.
  projected?: number | null;
  // dlsPar: what ties the chase if play stopped now; dlsMargin: the runs the
  // chasing side are ahead of it (behind if negative).
  chase: { target: number; requiredRate: string; dlsPar?: number | null; dlsMargin?: number | null } | null;
  // The chase's bottom line: runs still needed from the balls left.
  need: { runs: number; balls: number } | null;
  // How many have the match open right now (see useMatchViewers); left out
  // until it's known.
  watching?: number | null;
};

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

const dlsStanding = (margin: number) => {
  const runs = Math.abs(margin);
  if (runs === 0) return "Level";
  return `${runs} run${runs === 1 ? "" : "s"} ${margin > 0 ? "ahead" : "behind"}`;
};

// The live score card (the scorer and the Live tab), broadcast style: the
// batting side and score, a strip of rates, then what the chase needs.
export function ScoreHead({ data }: { data: ScoreHeadData }) {
  return (
    <div className="cricket-scorer-head">
      <div className="cricket-scorer-head-top">
        <TeamMark
          className="cricket-scorer-team-logo"
          name={data.team}
          logoUrl={data.logoUrl}
          color={avatarColorFor(data.team)}
        />
        <span className="cricket-scorer-team" title={data.team}>
          {data.team}
        </span>
        {data.watching != null && (
          <span className="cricket-scorer-watching" title="Watching now" aria-label={`${data.watching} watching now`}>
            <i className="fa-solid fa-eye" aria-hidden="true"></i>
            {compact.format(data.watching)}
          </span>
        )}
        <span className="cricket-scorer-innings-tag">{data.inningsTag}</span>
      </div>
      <div className="cricket-scorer-score-row">
        <strong className="cricket-scorer-score">{data.score}</strong>
        <span className="cricket-scorer-overs">
          <strong>{data.overs}</strong> / {data.maxOvers} ov
        </span>
      </div>
      {data.progress != null && (
        <div className="cricket-scorer-progress" aria-hidden="true">
          <span style={{ width: `${Math.min(Math.max(data.progress, 0), 1) * 100}%` }}></span>
        </div>
      )}
      <div className="cricket-scorer-stats">
        <span className="cricket-scorer-stat">
          <small>CRR</small>
          <strong>{data.crr}</strong>
        </span>
        {data.projected != null && (
          <span className="cricket-scorer-stat" title="The final score if the current run rate holds">
            <small>Projected</small>
            <strong>{data.projected}</strong>
          </span>
        )}
        {data.chase && (
          <>
            <span className="cricket-scorer-stat is-target">
              <small>Target</small>
              <strong>{data.chase.target}</strong>
            </span>
            <span className="cricket-scorer-stat">
              <small>RRR</small>
              <strong>{data.chase.requiredRate}</strong>
            </span>
          </>
        )}
        {data.extras && (
          <span className="cricket-scorer-stat" title={data.extras.detail ? `Extras: ${data.extras.detail}` : "Extras"}>
            <small>Extras</small>
            <strong>{data.extras.total}</strong>
          </span>
        )}
      </div>
      {data.need && (
        <div className="cricket-scorer-need">
          <i className="fa-solid fa-bullseye" aria-hidden="true"></i>
          <span>
            Need <strong>{Math.max(data.need.runs, 0)}</strong> run{data.need.runs === 1 ? "" : "s"} from{" "}
            <strong>{data.need.balls}</strong> ball{data.need.balls === 1 ? "" : "s"}
          </span>
        </div>
      )}
      {data.need && data.chase?.dlsPar != null && (
        <div
          className={`cricket-scorer-dls${(data.chase.dlsMargin ?? 0) < 0 ? " is-behind" : ""}`}
          title="The DLS score that ties the match if play stopped now"
        >
          <span>
            DLS par <strong>{data.chase.dlsPar}</strong>
          </span>
          {data.chase.dlsMargin != null && <b>{dlsStanding(data.chase.dlsMargin)}</b>}
        </div>
      )}
    </div>
  );
}
