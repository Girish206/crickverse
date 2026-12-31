import { useCallback, useMemo, useState } from "react";
import type { CricketMatch, CricketTournament } from "../../../api/types";
import { BottomSheet } from "../BottomSheet";
import { PillSelect } from "../PillSelect";
import { EmptyState } from "../../components/EmptyState";
import { BOARDS } from "../leaderboard/CricketLeaderboard";
import { stageLabel, usePlayerNames, usePlayerPhotos } from "../matches/matchUtils";
import { championOf, makeResolver, slotMatch } from "../format/formatEngine";
import { oversText, playerOfMatch, playerStats, pointsTable, type PlayerStats } from "../stats";
import { BANNER_RATIOS, type AwardBannerContent, type BannerRatio } from "./awardBanner";
import { BannerPanel } from "./BannerPanel";
import { TrophyLabelPanel, type TrophySize } from "./TrophyLabelPanel";
import { CustomAwardEditor, MementoEditor } from "./CustomAwardEditor";
import {
  distinctLabels,
  isBlank,
  loadCustomAwards,
  loadMemento,
  messageLines,
  newCustomAward,
  saveCustomAwards,
  saveMemento,
  UNNAMED,
  type CustomAward,
  type Memento,
} from "./customAwards";
import type { SheetItem } from "./trophySheet";
import type { TrophyLabel } from "./trophyLabel";
import { FilterField } from "./AwardPreview";
import { placeOf, tournamentTitle } from "./TournamentCard";
import { logoFor } from "./tournamentArt";

type AwardKey = "mvp" | "batter" | "bowler" | "fielder" | "motm" | "winners" | "runners" | "memento";
const ALL_AWARDS: AwardKey[] = ["mvp", "batter", "bowler", "fielder", "motm", "winners", "runners", "memento"];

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
  memento: "Memento",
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
  memento: "Memento",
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
// The day it was played (or is set for): tells apart two between the same
// teams.
const dayOf = (match: CricketMatch) =>
  new Date(match.completedAt ?? match.scheduledAt ?? match.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" });

// A custom award's place in the Award dropdown, and the entry that adds one.
const customKey = (award: CustomAward) => `custom:${award.id}`;
const NEW_CUSTOM = "custom:new";
// Shown in the Award dropdown while there's nothing to show (no winners
// yet, for banners) and nothing's been picked.
const NO_CHOICE = "none";
// A message on a banner, in lines of up to this many characters.
const BANNER_LINE = 48;

// The sheet to make and download a tournament's award banners: pick the
// award (and for Man of the Match, the match) and the shape. Custom awards
// (third place, a memento...) are added and named here too.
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
  // Banners need a winner; labels can be printed before there is one. The
  // memento's always there: who it's for is typed in. (From a copy of the
  // list: the React Compiler can't keep its memos on a value taken from the
  // module's own.)
  const available = [...ALL_AWARDS].filter(
    (key) => style === "label" || key === "memento" || (key === "motm" ? potmMatches.length > 0 : contents.has(key)),
  );

  // Custom awards, kept on this phone for this tournament.
  const [customs, setCustomsNow] = useState(() => loadCustomAwards(tournament.id));
  const setCustoms = (next: CustomAward[]) => {
    setCustomsNow(next);
    saveCustomAwards(tournament.id, next);
  };

  // The memento's message and who it's for, kept likewise.
  const [memento, setMementoNow] = useState(() => loadMemento(tournament.id));
  const setMemento = (next: Memento) => {
    setMementoNow(next);
    saveMemento(tournament.id, next);
  };

  const [picked, setPicked] = useState<string | null>(null);
  const isChoice = (key: string | null) =>
    key !== null && (available.some((a) => a === key) || customs.some((c) => customKey(c) === key));
  // Unless one's picked: the first award with a winner (the memento only
  // when picked, so a tournament without any yet says so).
  const choice = isChoice(picked)
    ? picked
    : (available.find((a) => a !== "memento") ?? (customs[0] ? customKey(customs[0]) : null));
  const custom = customs.find((c) => customKey(c) === choice) ?? null;
  const award = custom ? null : (available.find((a) => a === choice) ?? null);
  function pick(key: string) {
    if (key !== NEW_CUSTOM) return setPicked(key);
    // One left blank is picked again, rather than another beside it.
    const blank = customs.find(isBlank);
    if (blank) return setPicked(customKey(blank));
    const made = newCustomAward();
    setCustoms([...customs, made]);
    setPicked(customKey(made));
  }
  const [matchId, setMatchId] = useState<number | null>(null);
  // One shape for both styles, kept when switching between them; a trophy
  // plate's own shape and a circle are for labels only (banners show 4:5
  // meanwhile).
  const [size, setSize] = useState<TrophySize>("4:5");
  const ratio: BannerRatio = size === "custom" || size === "circle" ? "4:5" : size;
  const match = potmMatches.find((m) => m.id === matchId) ?? potmMatches[0] ?? null;

  // Man of the Match's banner, for the match picked.
  const motm = useMemo((): AwardBannerContent | null => {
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
  }, [match, nameOf, photoOf, teamOfPlayer]);
  // A custom award's winner, if it's one of the tournament's teams or
  // players: with their logo or photo (and a player's team).
  const known = useMemo(() => {
    const out = new Map<string, { name: string; pictureUrl: string | null; subtitle: string | null }>();
    for (const team of tournament.teams) {
      out.set(team.name.trim().toLowerCase(), { name: team.name, pictureUrl: team.logoUrl ?? null, subtitle: null });
    }
    for (const team of tournament.teams) {
      for (const id of team.playerIds) {
        const player = nameOf(id);
        const key = player.trim().toLowerCase();
        if (player && player !== "Unknown" && !out.has(key)) out.set(key, { name: player, pictureUrl: photoOf(id), subtitle: team.name });
      }
    }
    return out;
  }, [tournament, nameOf, photoOf]);

  const { name, season } = tournamentTitle(tournament);
  // The label's line: the season, else the year it was played.
  const year = (tournament.startDate ?? tournament.createdAt).slice(0, 4);
  const labelBase = useMemo(
    () => ({ tournament: name, logoUrl: logoFor(tournament), line: season ? `${season} · ${year}` : year }),
    [name, tournament, season, year],
  );

  // Each custom award's banner (once it has a winner) and label.
  const customMade = useMemo(() => {
    const out = new Map<string, { content: AwardBannerContent | null; label: TrophyLabel }>();
    for (const c of customs) {
      const title = c.name.trim() || UNNAMED;
      const winner = c.winner.trim();
      const who = winner ? known.get(winner.toLowerCase()) : undefined;
      const message = c.message.trim();
      const content: AwardBannerContent | null = winner
        ? {
            award: title,
            name: who?.name ?? winner,
            subtitle: who?.subtitle ?? null,
            stat: null,
            lines: message ? messageLines(message, BANNER_LINE) : [],
            pictureUrl: who?.pictureUrl ?? null,
            medal: c.art === "silver" ? "silver" : c.art === "bronze" ? "bronze" : "gold",
            art: c.art,
          }
        : null;
      out.set(c.id, {
        content,
        label: {
          ...labelBase,
          award: title,
          winner: content?.name ?? null,
          pictureUrl: content?.pictureUrl ?? null,
          withPicture: true,
          art: c.art,
          message: message || null,
        },
      });
    }
    return out;
  }, [customs, known, labelBase]);

  // The memento's banner (once it's for someone) and label: the
  // tournament's logo in the wreath, its name, and the message.
  const mementoMade = useMemo(() => {
    const recipient = memento.recipient.trim();
    const who = recipient ? known.get(recipient.toLowerCase()) : undefined;
    const message = memento.message.trim();
    const content: AwardBannerContent | null = recipient
      ? {
          award: AWARD_TITLES.memento,
          name: who?.name ?? recipient,
          subtitle: who?.subtitle ?? null,
          stat: null,
          lines: message ? messageLines(message, BANNER_LINE) : [],
          pictureUrl: null,
          medal: "gold",
          art: "memento",
        }
      : null;
    const label: TrophyLabel = {
      ...labelBase,
      award: AWARD_TITLES.memento,
      winner: content?.name ?? null,
      pictureUrl: null,
      withPicture: true,
      art: "memento",
      message: message || null,
    };
    return { content, label };
  }, [memento, known, labelBase]);

  // The award's banner, if it has someone to show.
  const content = useMemo(() => {
    if (custom) return customMade.get(custom.id)?.content ?? null;
    if (!award) return null;
    if (award === "memento") return mementoMade.content;
    return award === "motm" ? motm : (contents.get(award) ?? null);
  }, [custom, customMade, award, mementoMade, contents, motm]);

  const head = useMemo(
    () => ({ name, logoUrl: logoFor(tournament), line: [season, placeOf(tournament)].filter(Boolean).join(" · ") || null }),
    [name, season, tournament],
  );
  const label = useMemo((): TrophyLabel => {
    const made = custom ? customMade.get(custom.id) : award === "memento" ? mementoMade : undefined;
    if (made) return made.label;
    return {
      ...labelBase,
      award: award ? AWARD_TITLES[award] : "",
      winner: content?.name ?? null,
      pictureUrl: content?.pictureUrl ?? null,
      withPicture: true,
    };
  }, [custom, customMade, mementoMade, labelBase, award, content]);
  // Every award's, custom ones too, for a print sheet of them all.
  const allLabels = useMemo(
    () => [
      ...ALL_AWARDS.map((key): TrophyLabel => {
        if (key === "memento") return mementoMade.label;
        const shown = key === "motm" ? motm : contents.get(key);
        return {
          ...labelBase,
          award: AWARD_TITLES[key],
          winner: shown?.name ?? null,
          pictureUrl: shown?.pictureUrl ?? null,
          withPicture: true,
        };
      }),
      ...[...customMade.values()].map((made) => made.label),
    ],
    [labelBase, motm, contents, mementoMade, customMade],
  );
  const slug = (custom?.name.trim() || UNNAMED).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const fileStem = `runmitra-${tournament.id}-${custom ? slug : (award ?? "award")}`;
  // Trophy labels to print together, kept while the award or shape changes.
  const [sheet, setSheet] = useState<SheetItem[]>([]);

  // No two entries in the Award and Match dropdowns worded alike: a custom
  // award named like another shows its winner (or a number), a match
  // between the same teams as another its day. (The built-in awards keep
  // their own names, coming first.)
  const awardLabels = distinctLabels([
    ...available.map((key) => ({ label: AWARD_LABELS[key] })),
    ...customs.map((c) => ({ label: c.name.trim() || UNNAMED, detail: c.winner.trim() || null })),
  ]);
  const matchLabels = distinctLabels(
    potmMatches.map((m) => ({
      label: `${m.stage && m.stage !== "league" ? `${stageLabel(m.stage)}: ` : ""}${matchName(m)}`,
      detail: dayOf(m),
    })),
  );

  return (
    <BottomSheet title="Award Banners" icon="fa-solid fa-trophy" onClose={onClose}>
      <div className="cricket-award-banners">
        <div className="cricket-award-filters">
          <FilterField label="Style">
            <PillSelect label="Style" value={style} options={STYLES} onChange={setStyle} />
          </FilterField>
          <FilterField label="Award">
            <PillSelect
              label="Award"
              value={choice ?? NO_CHOICE}
              options={[
                ...(choice ? [] : [{ value: NO_CHOICE, label: "Choose an award" }]),
                ...available.map((key) => ({ value: key as string, label: AWARD_LABELS[key] })),
                ...customs.map((c, i) => ({ value: customKey(c), label: awardLabels[available.length + i] })),
                { value: NEW_CUSTOM, label: "+ New custom award" },
              ]}
              onChange={pick}
            />
          </FilterField>
          <FilterField label="Size">
            <PillSelect<TrophySize>
              label="Size"
              value={style === "label" ? size : ratio}
              options={[
                ...BANNER_RATIOS.map((r) => ({ value: r.value, label: r.label })),
                ...(style === "label"
                  ? [
                      { value: "custom" as const, label: "Custom shape (trophy plate)" },
                      { value: "circle" as const, label: "Circle (round insert)" },
                    ]
                  : []),
              ]}
              onChange={setSize}
            />
          </FilterField>
          {award === "motm" && match && (
            <FilterField label="Match" wide>
              <PillSelect
                label="Match"
                value={String(match.id)}
                options={potmMatches.map((m, i) => ({ value: String(m.id), label: matchLabels[i] }))}
                onChange={(value) => setMatchId(Number(value))}
              />
            </FilterField>
          )}
        </div>

        {award === "memento" && (
          <MementoEditor memento={memento} names={[...known.values()].map((who) => who.name)} onChange={setMemento} />
        )}
        {custom && (
          <CustomAwardEditor
            award={custom}
            winners={[...known.values()].map((who) => who.name)}
            onChange={(changed) => setCustoms(customs.map((c) => (c.id === changed.id ? changed : c)))}
            onDelete={() => {
              setCustoms(customs.filter((c) => c.id !== custom.id));
              setPicked(null);
            }}
          />
        )}

        {!choice ? (
          <EmptyState icon="fa-trophy" tone="warning" title="No awards yet">
            Banners appear once matches are scored. Winners and runners-up appear once the final is played. Trophy
            labels can be printed any time. A memento, or a custom award (third place, exceptional performer…), can be
            picked from Award above.
          </EmptyState>
        ) : style === "banner" ? (
          content ? (
            <BannerPanel head={head} content={content} ratio={ratio} tournamentName={tournament.name} fileStem={fileStem} />
          ) : (
            (custom || award === "memento") && (
              <p className="admin-hint m-0">
                {custom ? "Type the winner above to make this award's banner." : "Type who it's for above to make its banner."}
              </p>
            )
          )
        ) : (
          <TrophyLabelPanel
            label={label}
            allLabels={allLabels}
            size={size}
            winnerKnown={content !== null}
            fileStem={fileStem}
            tournamentStem={`runmitra-${tournament.id}`}
            sheet={sheet}
            onSheetChange={setSheet}
          />
        )}
      </div>
    </BottomSheet>
  );
}
