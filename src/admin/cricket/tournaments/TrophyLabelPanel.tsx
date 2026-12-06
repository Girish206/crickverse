import { useCallback, useState } from "react";
import { useShareCard } from "./shareCard";
import { AwardPreview } from "./AwardPreview";
import { BANNER_EXT, ratioSlug, type BannerRatio } from "./awardBanner";
import { drawTrophyLabel, type TrophyLabel } from "./trophyLabel";

// A trophy label for the award picked above, at the shape picked there:
// with or without the winner's name and photo / logo; downloaded or shared
// like the tournament's other pictures.
export function TrophyLabelPanel({
  label,
  ratio,
  winnerKnown,
  fileStem,
}: {
  // With the winner's name filled in when it's known.
  label: TrophyLabel;
  ratio: BannerRatio;
  winnerKnown: boolean;
  fileStem: string;
}) {
  const [withName, setWithName] = useState(true);
  const [withPicture, setWithPicture] = useState(true);
  const winner = withName ? label.winner : null;

  const draw = useCallback(
    () => drawTrophyLabel({ ...label, winner, withPicture }, ratio),
    [label, winner, withPicture, ratio],
  );
  const { image, failed, drawing, download, share } = useShareCard({
    shareTitle: `${label.tournament} ${label.award}`,
    what: "label",
    fileName: `${fileStem}-trophy-${ratioSlug(ratio)}.${BANNER_EXT}`,
    text: `🏆 ${label.award} — ${label.tournament}`,
    draw,
  });

  const ready = Boolean(image) && !drawing;

  return (
    <>
      <AwardPreview image={image} failed={failed} drawing={drawing} ratio={ratio} alt={`${label.award} trophy label`} hasOptions />

      <div className="cricket-award-print">
        {winnerKnown ? (
          <>
            <label className="cricket-award-banners-toggle">
              <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} /> Winner's name
            </label>
            <label className="cricket-award-banners-toggle">
              <input type="checkbox" checked={withPicture} onChange={(e) => setWithPicture(e.target.checked)} /> Photo / logo
            </label>
          </>
        ) : (
          <span className="admin-hint">No winner yet: printed without a name.</span>
        )}
      </div>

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
