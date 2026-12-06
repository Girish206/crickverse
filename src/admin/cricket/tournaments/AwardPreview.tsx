import type { CSSProperties, ReactNode } from "react";
import { BallSpinner } from "../../components/Loader";
import { ratioSize, type BannerRatio } from "./awardBanner";
import { CardPlaceholder } from "./shareCard";

// One of the award sheet's dropdowns, with its name above it.
export function FilterField({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`cricket-award-filter ${wide ? "is-wide" : ""}`.trim()}>
      <span className="cricket-award-filter-label">{label}</span>
      {children}
    </div>
  );
}

// The drawn picture in a box of its shape. While a new one is drawn the last
// stays, dimmed, under a spinner, so the box doesn't jump about.
export function AwardPreview({
  image,
  failed,
  drawing,
  ratio,
  alt,
  hasOptions = false,
}: {
  image: { url: string } | null;
  failed: boolean;
  drawing: boolean;
  ratio: BannerRatio;
  alt: string;
  // A line of options sits under it too, so it leaves room for that.
  hasOptions?: boolean;
}) {
  const busy = drawing || (!image && !failed);
  const { width: w, height: h } = ratioSize(ratio);
  // Its width, so a tall shape is kept within the screen's height too.
  const style = { aspectRatio: `${w} / ${h}`, "--award-aspect": w / h } as CSSProperties;
  return (
    <div className={`cricket-award-preview ${hasOptions ? "has-options" : ""}`.trim()} style={style} aria-busy={busy}>
      {image && <img src={image.url} alt={alt} className={busy ? "is-stale" : ""} />}
      {busy && (
        <div className="cricket-award-preview-busy">
          <BallSpinner label="Preparing picture" />
          <span>Preparing…</span>
        </div>
      )}
      {!busy && !image && (
        <div className="cricket-award-preview-busy">
          <CardPlaceholder failed={failed} />
        </div>
      )}
    </div>
  );
}
