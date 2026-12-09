import { useState } from "react";
import { ImageViewer, viewerTrigger } from "./ImageViewer";

// The cover photo across the top of a team or series page's header card
// (cricket-th-cover): a tap opens it full size, as a tournament's banner does.
export function CoverBanner({ src, title, subtitle }: { src: string; title: string; subtitle: string }) {
  const [viewing, setViewing] = useState(false);
  return (
    <>
      <div
        className="cricket-th-cover is-viewable"
        style={{ backgroundImage: `url(${src})` }}
        aria-label={`${title} ${subtitle.toLowerCase()}`}
        {...viewerTrigger(() => setViewing(true))}
      />
      {viewing && <ImageViewer src={src} alt={`${title} ${subtitle.toLowerCase()}`} title={title} subtitle={subtitle} onClose={() => setViewing(false)} />}
    </>
  );
}
