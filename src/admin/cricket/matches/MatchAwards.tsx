import type { ReactNode } from "react";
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
// As `rows` (the full award cards), scorecard style, a row per skill: the
// skill, its figure, and the rest in words at the end: Bat 48* (17) "2 fours
// · 7 sixes", Bowl 1/2 (1.0 ov) "1 maiden", Field 1 catch.
export function HeroFigures({ row, perOver, rows = false }: { row: ImpactRow; perOver: number; rows?: boolean }) {
  const { bat, bowl } = row;
  const bowled = bowl && bowl.legalBalls > 0;
  const fielding = [
    row.catches && `${row.catches} ct`,
    row.stumpings && `${row.stumpings} st`,
    row.runOuts && `${row.runOuts} ro`,
  ].filter(Boolean);
  const fieldTotal = row.catches + row.stumpings + row.runOuts;
  // A fielder who did nothing else still gets their row.
  if (!bat && !bowled && !(rows && fieldTotal > 0)) return <>{impactLine(row) || "—"}</>;
  if (rows) {
    const boundaries = [
      bat?.fours ? plural(bat.fours, "four", "fours") : null,
      bat?.sixes ? plural(bat.sixes, "six", "sixes") : null,
    ].filter(Boolean);
    const fieldKinds = [
      row.catches ? (["catch", "catches"] as const) : null,
      row.stumpings ? (["stumping", "stumpings"] as const) : null,
      row.runOuts ? (["run out", "run outs"] as const) : null,
    ].filter((kind) => kind !== null);
    const skill = (kind: string, icon: string, label: string, figure: ReactNode, small: ReactNode, detail: string) => (
      <span className={`cricket-award-row is-${kind}`}>
        <span className="cricket-award-row-label">
          <i className={`fa-solid ${icon}`} aria-hidden="true"></i>
          {label}
        </span>
        <span className="cricket-award-row-fig">
          <b>{figure}</b>
          {small && <small>{small}</small>}
        </span>
        <span className="cricket-award-row-detail">{detail}</span>
      </span>
    );
    return (
      <>
        {bat && skill("bat", "fa-baseball-bat-ball", "Bat", `${bat.runs}${bat.out ? "" : "*"}`, `(${bat.balls})`, boundaries.join(" · "))}
        {bowled &&
          skill(
            "bowl",
            "fa-baseball",
            "Bowl",
            `${bowl.wickets}/${bowl.runs}`,
            `(${oversText(bowl.legalBalls, perOver)} ov)`,
            bowl.maidens > 0 ? plural(bowl.maidens, "maiden", "maidens") : "",
          )}
        {fieldTotal > 0 &&
          (fieldKinds.length === 1
            ? skill("field", "fa-hands", "Field", fieldTotal, fieldTotal === 1 ? fieldKinds[0][0] : fieldKinds[0][1], "")
            : skill("field", "fa-hands", "Field", fieldTotal, null, fielding.join(" · ")))}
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
              line={<HeroFigures row={card.row!} perOver={ballsPerOverOf(match)} rows />}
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
