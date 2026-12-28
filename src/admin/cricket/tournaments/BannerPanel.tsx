import { useCallback } from "react";
import { BANNER_EXT, drawAwardBanner, ratioSize, ratioSlug, type AwardBannerContent, type BannerRatio, type BannerTournament } from "./awardBanner";
import { AwardPreview } from "./AwardPreview";
import { useShareCard } from "./shareCard";

// A social banner for the award and shape picked: the picture, Download and
// Share. Used by the Award Banners sheet and each award card's share sheet.
export function BannerPanel({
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
      <AwardPreview image={image} failed={failed} drawing={drawing} size={ratioSize(ratio)} alt={`${content.award} banner`} />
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
