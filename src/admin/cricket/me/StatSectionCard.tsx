import type { ReactNode } from "react";
import { InsightCard, Lead, Rest, Share, type SharePart } from "../players/InsightCard";
import "./me.css";

export type { SharePart };

// One section of a player's career (Batting, Bowling...): every figure in
// order, which ones lead the card, a line under the title, an optional ring
// for the share that matters most, and an optional bar of how a total splits.
export interface StatSection {
  title: string;
  icon: string;
  items: [string, string | number][];
  lead: string[];
  sub?: ReactNode;
  ring?: { share: number; label: string };
  share?: { title: string; summary: string; parts: SharePart[] };
}

// A section's card, as the Insights tab's: the lead figures as tiles, the
// split bar, then the rest as a two-column sheet.
export function StatSectionCard({ section, index = 0 }: { section: StatSection; index?: number }) {
  const lead = section.lead.flatMap((label) => section.items.filter(([l]) => l === label));
  const share = section.share;
  // What the bar's legend already shows isn't listed again.
  const rest = section.items.filter(
    ([label]) => !section.lead.includes(label) && !share?.parts.some((part) => part.label === label),
  );
  return (
    <InsightCard icon={section.icon} title={section.title} sub={section.sub} ring={section.ring} index={index}>
      <Lead items={lead} />
      {share && <Share {...share} />}
      {rest.length > 0 && <Rest items={rest} />}
    </InsightCard>
  );
}
