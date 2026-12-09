import { ballsPerOverOf, type CricketMatch } from "../../../api/types";
import { impactLine, matchAwards, oversText, points, type ImpactRow, type NameOf } from "../stats";
import { AwardCard } from "./AwardCard";
import { AwardRail } from "./AwardRail";
import { MatchBannerHead } from "./AwardShare";
import { MvpPointsButton } from "./MvpBreakdown";
import { usePlayerPhotos } from "./matchUtils";

interface Award {
  title: string;
  icon: string;
  row: ImpactRow | null;
  score: (row: ImpactRow) => number;
  note?: string;
  featured?: boolean;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The scorecard-style figures: 23(15) 2·4s 1·6s | 3.0-1-10-3, then any
// fielding. Falls back to the plain impact line when the player did neither.
// As `tiles` (the award cards), one box each, the headline figure big over a
// short caption: 48* (17) over "7 sixes", 1/2 over "1.0 ov", 1 over "catch".
export function HeroFigures({ row, perOver, tiles = false }: { row: ImpactRow; perOver: number; tiles?: boolean }) {
  const { bat, bowl } = row;
  const bowled = bowl && bowl.legalBalls > 0;
  const fielding = [
    row.catches && `${row.catches} ct`,
    row.stumpings && `${row.stumpings} st`,
    row.runOuts && `${row.runOuts} ro`,
  ].filter(Boolean);
  if (!bat && !bowled) return <>{impactLine(row) || "—"}</>;
  if (tiles) {
    const boundaries = [
      bat?.fours ? plural(bat.fours, "four", "fours") : null,
      bat?.sixes ? plural(bat.sixes, "six", "sixes") : null,
    ].filter(Boolean);
    const fieldKinds = [
      row.catches ? (["catch", "catches", row.catches] as const) : null,
      row.stumpings ? (["stumping", "stumpings", row.stumpings] as const) : null,
      row.runOuts ? (["run out", "run outs", row.runOuts] as const) : null,
    ].filter((kind) => kind !== null);
    const fieldTotal = row.catches + row.stumpings + row.runOuts;
    return (
      <>
        {bat && (
          <span className="cricket-award-fig is-tile">
            <span className="cricket-award-fig-top">
              <b>
                {bat.runs}
                {bat.out ? "" : "*"}
              </b>
              <small>({bat.balls})</small>
            </span>
            <small className="cricket-award-fig-sub">
              {boundaries.length > 0
                ? boundaries.map((part) => <span key={part}>{part}</span>)
                : plural(bat.balls, "ball", "balls")}
            </small>
          </span>
        )}
        {bowled && (
          <span className="cricket-award-fig is-tile">
            <b>
              {bowl.wickets}/{bowl.runs}
            </b>
            <small className="cricket-award-fig-sub">
              <span>{oversText(bowl.legalBalls, perOver)} ov</span>
              {bowl.maidens > 0 && <span>{plural(bowl.maidens, "maiden", "maidens")}</span>}
            </small>
          </span>
        )}
        {fieldKinds.length > 0 && (
          <span className="cricket-award-fig is-tile">
            <b>{fieldTotal}</b>
            <small className="cricket-award-fig-sub">
              {fieldKinds.length === 1
                ? fieldTotal === 1
                  ? fieldKinds[0][0]
                  : fieldKinds[0][1]
                : fielding.map((part) => <span key={String(part)}>{part}</span>)}
            </small>
          </span>
        )}
      </>
    );
  }
  return (
    <>
      {bat && (
        <span className="cricket-award-fig">
          {bat.runs}
          {bat.out ? "" : "*"}
          <small>({bat.balls})</small> {bat.fours}
          <small>4s</small> {bat.sixes}
          <small>6s</small>
        </span>
      )}
      {bowled && (
        <span className="cricket-award-fig">
          {oversText(bowl.legalBalls, perOver)}-{bowl.maidens}-{bowl.runs}-{bowl.wickets}
        </span>
      )}
      {fielding.length > 0 && <span className="cricket-award-fig">{fielding.join(" · ")}</span>}
    </>
  );
}

// The same figures as text, a line each, for the card's banner:
// "23* (15) · 2 4s · 1 6s", "3/10 (3.0 ov)", "1 ct".
export function heroFiguresText(row: ImpactRow, perOver: number) {
  const { bat, bowl } = row;
  const lines: string[] = [];
  if (bat) lines.push(`${bat.runs}${bat.out ? "" : "*"} (${bat.balls}) · ${bat.fours} 4s · ${bat.sixes} 6s`);
  if (bowl && bowl.legalBalls > 0) lines.push(`${bowl.wickets}/${bowl.runs} (${oversText(bowl.legalBalls, perOver)} ov)`);
  const fielding = [row.catches && `${row.catches} ct`, row.stumpings && `${row.stumpings} st`, row.runOuts && `${row.runOuts} ro`].filter(Boolean);
  if (fielding.length) lines.push(fielding.join(" · "));
  return lines.length ? lines : [impactLine(row, perOver)].filter(Boolean);
}

// Player and fighter of the match and best batter / bowler / fielder, all by
// MVP points (see matchImpact in stats.ts). The full ranking is the MVP tab.
export function MatchAwards({ match, nameOf }: { match: CricketMatch; nameOf: NameOf }) {
  const photoOf = usePlayerPhotos();
  const awards = matchAwards(match);
  if (awards.rows.length === 0) return null;
  const finished = match.status === "completed";

  const cards: Award[] = [
    ...(awards.playerOfMatch
      ? [
          {
            title: "Player of the match",
            icon: "fa-medal",
            row: awards.playerOfMatch,
            score: (row: ImpactRow) => row.total,
            note: awards.autoPicked ? "Top MVP points" : "Picked by admin",
            featured: true,
          },
        ]
      : !finished
        ? [{ title: "MVP so far", icon: "fa-star", row: awards.rows[0], score: (row: ImpactRow) => row.total, featured: true }]
        : []),
    {
      title: "Fighter of the match",
      icon: "fa-shield-halved",
      row: awards.fighterOfMatch,
      score: (row) => row.total,
      note: "Best from the losing side",
    },
    { title: "Best batter", icon: "fa-baseball-bat-ball", row: awards.bestBatter, score: (row) => row.batting },
    { title: "Best bowler", icon: "fa-baseball", row: awards.bestBowler, score: (row) => row.bowling },
    { title: "Best fielder", icon: "fa-hands", row: awards.bestFielder, score: (row) => row.fielding },
  ];

  return (
    <MatchBannerHead match={match}>
    <section className="cricket-awards">
      <h2 className="cricket-section-title">
        <i className="fa-solid fa-award" aria-hidden="true"></i> {finished ? "Heroes of the match" : "Top performers"}
      </h2>
      <AwardRail>
        {cards
          .filter((card) => card.row)
          .map((card) => (
            <AwardCard
              key={card.title}
              title={card.title}
              icon={card.icon}
              playerId={card.row!.playerId}
              name={nameOf(card.row!.playerId)}
              photoUrl={photoOf(card.row!.playerId)}
              team={match.teams[card.row!.team]?.name}
              line={<HeroFigures row={card.row!} perOver={ballsPerOverOf(match)} tiles />}
              shareLines={heroFiguresText(card.row!, ballsPerOverOf(match))}
              pointsLabel={card.featured ? "MVP" : "Pts"}
              shareStat={points(card.score(card.row!))}
              points={
                <MvpPointsButton row={card.row!} name={nameOf(card.row!.playerId)}>
                  {points(card.score(card.row!))}
                </MvpPointsButton>
              }
              note={card.note}
              featured={card.featured}
            />
          ))}
      </AwardRail>
    </section>
    </MatchBannerHead>
  );
}
