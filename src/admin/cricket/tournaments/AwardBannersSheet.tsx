import { useCallback, useMemo, useState } from "react";
import type { CricketMatch, CricketTournament } from "../../../api/types";
import { BottomSheet } from "../BottomSheet";
import { PillSelect } from "../PillSelect";
import { EmptyState } from "../../components/EmptyState";
import { BOARDS } from "../leaderboard/CricketLeaderboard";
import { stageLabel, usePlayerNames, usePlayerPhotos } from "../matches/matchUtils";
import { championOf, makeResolver, slotMatch } from "../format/formatEngine";
import { oversText, playerOfMatch, playerStats, pointsTable, type PlayerStats } from "../stats";
import { BANNER_EXT, BANNER_RATIOS, drawAwardBanner, ratioSlug, type AwardBannerContent, type BannerRatio, type BannerTournament } from "./awardBanner";
import { TrophyLabelPanel } from "./TrophyLabelPanel";
import { useShareCard } from "./shareCard";
import { AwardPreview, FilterField } from "./AwardPreview";
import { placeOf, tournamentTitle } from "./TournamentCard";
import { logoFor } from "./tournamentArt";

type AwardKey = "mvp" | "batter" | "bowler" | "fielder" | "motm" | "winners" | "runners";

// The player awards: whoever leads that leaderboard, as on the Heroes tab.
export const PLAYER_AWARDS: { key: AwardKey; award: string; board: string; label: string }[] = [
  { key: "mvp", award: "MVP", board: "MVP", label: "Pts" },
  { key: "batter", award: "Best Batter", board: "Most Runs", label: "Runs" },
  { key: "bowler", award: "Best Bowler", board: "Most Wickets", label: "Wickets" },
  { key: "fielder", award: "Best Fielder", board: "Best Fielder", label: "Dismissals" },
];

const AWARD_LABELS: Record<AwardKey, string> = {
  mvp: "MVP",
  batter: "Best Batter",
  bowler: "Best Bowler",
  fielder: "Best Fielder",
  motm: "Man of the Match",
  winners: "Winners",
  runners: "Runners-up",
};

// What a trophy label says.
const AWARD_TITLES: Record<AwardKey, string> = {
  mvp: "MVP",
  batter: "Best Batter",
  bowler: "Best Bowler",
  fielder: "Best Fielder",
  motm: "Man of the Match",
  winners: "Champions",
  runners: "Runners-up",
};

type Style = "banner" | "label";
const STYLES: { value: Style; label: string }[] = [
  { value: "banner", label: "Banner" },
  { value: "label", label: "Trophy" },
];

interface Finalists {
  champion: number;
  runnerUp: number | null;
  // The match that decided it (the final, the series' last match).
  decider: CricketMatch | null;
}

const isOver = (match: CricketMatch) => match.status === "completed" || match.status === "abandoned";
const byTime = (a: CricketMatch, b: CricketMatch) =>
  new Date(a.completedAt ?? a.scheduledAt ?? a.createdAt).getTime() -
  new Date(b.completedAt ?? b.scheduledAt ?? b.createdAt).getTime();

// The champion and runner-up once its format has decided them; a tournament
// without a format, once it's marked finished, goes by its points table.
export function finalistsOf(t: CricketTournament, matches: CricketMatch[]): Finalists | null {
  const own = matches.filter((match) => match.tournamentId === t.id);
  const format = t.format;
  if (!format || format.phases.length === 0) {
    if (!t.finishedAt) return null;
    const table = pointsTable(t, own);
    if (!table.length || table[0].played === 0) return null;
    return { champion: table[0].teamIndex, runnerUp: table[1]?.teamIndex ?? null, decider: null };
  }
  const resolve = makeResolver(t, format, own);
  const champion = championOf(format, own, resolve);
  if (champion === null) return null;
  const last = format.phases[format.phases.length - 1];
  if (last.kind === "knockout") {
    const final = last.slots.find((slot) => slot.stage === "final") ?? last.slots[last.slots.length - 1];
    return { champion, runnerUp: resolve({ from: "loser", slot: final.code }), decider: slotMatch(final.code, own) ?? null };
  }
  if (last.kind === "series") {
    const group = last.groups[0];
    const runnerUp = group.teamIndexes.find((index) => index !== champion) ?? null;
    const played = own.filter((match) => match.phaseId === last.id && isOver(match)).sort(byTime);
    return { champion, runnerUp, decider: played[played.length - 1] ?? null };
  }
  return { champion, runnerUp: resolve({ from: "rank", phaseId: last.id, group: null, rank: 2 }), decider: null };
}

// "45 (30) · 2/18 (4) · 1 ct".
function matchFigures(s: PlayerStats | undefined) {
  if (!s) return "";
  const parts: string[] = [];
  if (s.innings > 0) parts.push(`${s.runs}${s.notOuts ? "*" : ""} (${s.ballsFaced})`);
  if (s.ballsBowled > 0) parts.push(`${s.wickets}/${s.runsConceded} (${oversText(s.ballsBowled)})`);
  const field = [s.catches && `${s.catches} ct`, s.stumpings && `${s.stumpings} st`, s.runOuts && `${s.runOuts} ro`].filter(Boolean);
  if (field.length) parts.push(field.join(", "));
  return parts.join(" · ");
}

const matchName = (match: CricketMatch) => `${match.teams[0]?.name ?? "?"} vs ${match.teams[1]?.name ?? "?"}`;

// The sheet to make and download a tournament's award banners: pick the
// award (and for Man of the Match, the match) and the shape.
export function AwardBannersSheet({
  tournament,
  matches,
  onClose,
}: {
  tournament: CricketTournament;
  matches: CricketMatch[];
  onClose: () => void;
}) {
  const nameOf = usePlayerNames();
  const photoOf = usePlayerPhotos();

  const rows = useMemo(() => [...playerStats(matches).values()], [matches]);
  const finalists = useMemo(() => finalistsOf(tournament, matches), [tournament, matches]);
  // Matches with a Player of the Match, the decider (else the latest) first.
  const potmMatches = useMemo(() => {
    const done = matches.filter((match) => match.status === "completed" && playerOfMatch(match) !== null).sort(byTime).reverse();
    const decider = finalists?.decider;
    return decider && done.includes(decider) ? [decider, ...done.filter((match) => match !== decider)] : done;
  }, [matches, finalists]);

  const teamOfPlayer = useCallback(
    (playerId: number) => tournament.teams.find((team) => team.playerIds.includes(playerId))?.name ?? null,
    [tournament],
  );

  // Each award that has someone to show, and its banner.
  const contents = useMemo(() => {
    const out = new Map<AwardKey, AwardBannerContent>();
    for (const item of PLAYER_AWARDS) {
      const board = BOARDS.find((b) => b.title === item.board)!;
      const top = board.rank(rows)[0];
      if (!top) continue;
      out.set(item.key, {
        award: item.award,
        name: nameOf(top.playerId),
        subtitle: teamOfPlayer(top.playerId),
        stat: { value: String(board.value(top)), label: item.label },
        lines: [board.detail(top)],
        pictureUrl: photoOf(top.playerId),
        medal: "gold",
      });
    }
    if (finalists) {
      const decider = finalists.decider;
      const result = decider?.resultText ? [decider.resultText] : [];
      const team = (index: number) => tournament.teams[index];
      const champion = team(finalists.champion);
      if (champion) {
        out.set("winners", {
          award: "Champions",
          name: champion.name,
          subtitle: decider ? `${stageLabel(decider.stage)} · ${matchName(decider)}` : null,
          stat: null,
          lines: result,
          pictureUrl: champion.logoUrl ?? null,
          medal: "gold",
        });
      }
      const runnerUp = finalists.runnerUp !== null ? team(finalists.runnerUp) : null;
      if (runnerUp) {
        out.set("runners", {
          award: "Runners-up",
          name: runnerUp.name,
          subtitle: decider ? `${stageLabel(decider.stage)} · ${matchName(decider)}` : null,
          stat: null,
          lines: result,
          pictureUrl: runnerUp.logoUrl ?? null,
          medal: "silver",
        });
      }
    }
    return out;
  }, [rows, finalists, tournament, nameOf, photoOf, teamOfPlayer]);

  const [style, setStyle] = useState<Style>("banner");
  const allAwards: AwardKey[] = ["mvp", "batter", "bowler", "fielder", "motm", "winners", "runners"];
  // Banners need a winner; labels can be printed before there is one.
  const available = allAwards.filter(
    (key) => style === "label" || (key === "motm" ? potmMatches.length > 0 : contents.has(key)),
  );

  const [picked, setPicked] = useState<AwardKey | null>(null);
  const award = picked && available.includes(picked) ? picked : (available[0] ?? null);
  const [matchId, setMatchId] = useState<number | null>(null);
  // One shape for both styles, kept when switching between them.
  const [ratio, setRatio] = useState<BannerRatio>("4:5");
  const match = potmMatches.find((m) => m.id === matchId) ?? potmMatches[0] ?? null;

  const content = useMemo((): AwardBannerContent | null => {
    if (!award) return null;
    if (award !== "motm") return contents.get(award) ?? null;
    if (!match) return null;
    const playerId = playerOfMatch(match)!;
    const figures = matchFigures(playerStats([match]).get(playerId));
    return {
      award: "Man of the Match",
      name: nameOf(playerId),
      subtitle: teamOfPlayer(playerId),
      stat: null,
      lines: [`${match.stage && match.stage !== "league" ? `${stageLabel(match.stage)} · ` : ""}${matchName(match)}`, figures].filter(Boolean),
      pictureUrl: photoOf(playerId),
      medal: "gold",
    };
  }, [award, contents, match, nameOf, photoOf, teamOfPlayer]);

  const { name, season } = tournamentTitle(tournament);
  const head = useMemo(
    () => ({ name, logoUrl: logoFor(tournament), line: [season, placeOf(tournament)].filter(Boolean).join(" · ") || null }),
    [name, season, tournament],
  );
  // The label's line: the season, else the year it was played.
  const year = (tournament.startDate ?? tournament.createdAt).slice(0, 4);
  const label = useMemo(
    () => ({
      tournament: name,
      logoUrl: logoFor(tournament),
      award: award ? AWARD_TITLES[award] : "",
      winner: content?.name ?? null,
      pictureUrl: content?.pictureUrl ?? null,
      withPicture: true,
      line: season ? `${season} · ${year}` : year,
      medal: award === "runners" ? ("silver" as const) : ("gold" as const),
    }),
    [name, tournament, award, content, season, year],
  );
  const fileStem = `runmitra-${tournament.id}-${award ?? "award"}`;

  return (
    <BottomSheet title="Award Banners" icon="fa-solid fa-trophy" onClose={onClose}>
      <div className="cricket-award-banners">
        <div className="cricket-award-filters">
          <FilterField label="Style">
            <PillSelect label="Style" value={style} options={STYLES} onChange={setStyle} />
          </FilterField>
          {award && (
            <FilterField label="Award">
              <PillSelect
                label="Award"
                value={award}
                options={available.map((key) => ({ value: key, label: AWARD_LABELS[key] }))}
                onChange={setPicked}
              />
            </FilterField>
          )}
          <FilterField label="Size">
            <PillSelect
              label="Size"
              value={ratio}
              options={BANNER_RATIOS.map((r) => ({ value: r.value, label: r.label }))}
              onChange={setRatio}
            />
          </FilterField>
          {award === "motm" && match && (
            <FilterField label="Match" wide>
              <PillSelect
                label="Match"
                value={String(match.id)}
                options={potmMatches.map((m) => ({
                  value: String(m.id),
                  label: `${m.stage && m.stage !== "league" ? `${stageLabel(m.stage)}: ` : ""}${matchName(m)}`,
                }))}
                onChange={(value) => setMatchId(Number(value))}
              />
            </FilterField>
          )}
        </div>

        {!award ? (
          <EmptyState icon="fa-trophy" tone="warning" title="No awards yet">
            Banners appear once matches are scored. Winners and runners-up appear once the final is played. Trophy
            labels can be printed any time.
          </EmptyState>
        ) : style === "banner" ? (
          content && <BannerPanel head={head} content={content} ratio={ratio} tournamentName={tournament.name} fileStem={fileStem} />
        ) : (
          <TrophyLabelPanel label={label} ratio={ratio} winnerKnown={content !== null} fileStem={fileStem} />
        )}
      </div>
    </BottomSheet>
  );
}

// A social banner for the award and shape picked: the picture, Download and
// Share.
function BannerPanel({
  head,
  content,
  ratio,
  tournamentName,
  fileStem,
}: {
  head: BannerTournament;
  content: AwardBannerContent;
  ratio: BannerRatio;
  tournamentName: string;
  fileStem: string;
}) {
  const draw = useCallback(() => drawAwardBanner(head, content, ratio), [head, content, ratio]);
  const { image, failed, drawing, download, share } = useShareCard({
    shareTitle: `${tournamentName} ${content.award}`,
    what: "banner",
    fileName: `${fileStem}-${ratioSlug(ratio)}.${BANNER_EXT}`,
    text: `🏆 ${content.award}: ${content.name} — ${tournamentName}`,
    draw,
  });
  const ready = Boolean(image) && !drawing;

  return (
    <>
      <AwardPreview image={image} failed={failed} drawing={drawing} ratio={ratio} alt={`${content.award} banner`} />
      <div className="cricket-award-actions">
        <button type="button" className="cricket-sheet-submit" onClick={download} disabled={!ready}>
          <i className="fa-solid fa-download" aria-hidden="true"></i> Download
        </button>
        <button type="button" className="cricket-roster-action" onClick={share} disabled={!ready}>
          <i className="fa-solid fa-share-nodes" aria-hidden="true"></i> Share
        </button>
      </div>
    </>
  );
}
