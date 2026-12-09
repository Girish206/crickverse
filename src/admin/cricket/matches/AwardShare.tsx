import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { CricketMatch, CricketTournament } from "../../../api/types";
import { BottomSheet } from "../BottomSheet";
import { PillSelect } from "../PillSelect";
import { BANNER_RATIOS, type AwardBannerContent, type BannerRatio, type BannerTournament } from "../tournaments/awardBanner";
import { FilterField } from "../tournaments/AwardPreview";
import { BannerPanel } from "../tournaments/BannerPanel";
import { placeOf, tournamentTitle } from "../tournaments/TournamentCard";
import { logoFor } from "../tournaments/tournamentArt";
import { stageLabel } from "./matchUtils";

// What an award card's banner says at the top (the tournament, the match),
// set once by the page around its award cards. A card with none has no
// share button.
const BannerHeadContext = createContext<BannerTournament | null>(null);
export const BannerHeadProvider = BannerHeadContext.Provider;
export const useBannerHead = () => useContext(BannerHeadContext);

// A tournament's name and logo, with its season and place under them.
export function tournamentBannerHead(t: CricketTournament): BannerTournament {
  const { name, season } = tournamentTitle(t);
  return { name, logoUrl: logoFor(t), line: [season, placeOf(t)].filter(Boolean).join(" · ") || null };
}

// A match's: its tournament (if any) with the match under it; a match on its
// own is named by its teams.
export function matchBannerHead(match: CricketMatch, tournament: BannerTournament | null): BannerTournament {
  const teams = `${match.teams[0]?.name ?? "?"} vs ${match.teams[1]?.name ?? "?"}`;
  const stage = match.stage && match.stage !== "league" ? `${stageLabel(match.stage)} · ` : "";
  if (tournament) return { ...tournament, line: `${stage}${teams}` };
  return { name: teams, logoUrl: "/logo.svg", line: stage ? stage.slice(0, -3) : null };
}

// Around a page's award cards: the tournament as the banners' header. Without
// one (a match on its own), children are left as they are.
export function TournamentBannerHead({ tournament, children }: { tournament: CricketTournament | null | undefined; children: ReactNode }) {
  const head = useMemo(() => (tournament ? tournamentBannerHead(tournament) : null), [tournament]);
  return head ? <BannerHeadProvider value={head}>{children}</BannerHeadProvider> : <>{children}</>;
}

// Around a team's or series' award cards: its name and logo as the banners'
// header.
export function BannerHead({
  name,
  logoUrl,
  line = null,
  children,
}: {
  name: string;
  logoUrl?: string | null;
  line?: string | null;
  children: ReactNode;
}) {
  const head = useMemo(() => ({ name, logoUrl: logoUrl || "/logo.svg", line }), [name, logoUrl, line]);
  return <BannerHeadProvider value={head}>{children}</BannerHeadProvider>;
}

// Around a match's award cards: the page's tournament header with this match
// under it.
export function MatchBannerHead({ match, children }: { match: CricketMatch; children: ReactNode }) {
  const outer = useBannerHead();
  const { teams, stage } = match;
  const head = useMemo(
    () => matchBannerHead({ teams, stage } as CricketMatch, outer),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the names and stage matter
    [outer, teams[0]?.name, teams[1]?.name, stage],
  );
  return <BannerHeadProvider value={head}>{children}</BannerHeadProvider>;
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// The round button on an award card, and the sheet it opens: the card as a
// banner in the shape picked, to download or share.
export function AwardShareButton({ head, content }: { head: BannerTournament; content: AwardBannerContent }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="cricket-award-share"
        aria-label={`Share ${content.award} banner`}
        title="Share or download"
        onClick={() => setOpen(true)}
      >
        <i className="fa-solid fa-share-nodes" aria-hidden="true"></i>
      </button>
      {open && <AwardShareSheet head={head} content={content} onClose={() => setOpen(false)} />}
    </>
  );
}

function AwardShareSheet({ head, content, onClose }: { head: BannerTournament; content: AwardBannerContent; onClose: () => void }) {
  const [ratio, setRatio] = useState<BannerRatio>("4:5");
  return (
    <BottomSheet title={content.award} icon="fa-solid fa-trophy" onClose={onClose}>
      <div className="cricket-award-banners">
        <div className="cricket-award-filters">
          <FilterField label="Size" wide>
            <PillSelect
              label="Size"
              value={ratio}
              options={BANNER_RATIOS.map((r) => ({ value: r.value, label: r.label }))}
              onChange={setRatio}
            />
          </FilterField>
        </div>
        <BannerPanel
          head={head}
          content={content}
          ratio={ratio}
          tournamentName={head.name}
          fileStem={`runmitra-${slug(content.award)}-${slug(content.name)}`}
        />
      </div>
    </BottomSheet>
  );
}
