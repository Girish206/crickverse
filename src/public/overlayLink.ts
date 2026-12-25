import { siteOrigin } from "../app-shell/platform";
import { overlayQuery, type OverlayOptions } from "./overlayOptions";

// The live-stream overlay for a public match (OverlayPage), as a full link
// to paste into OBS / Streamlabs as a browser source, with what it shows.
export const overlayUrl = (matchId: number, options?: OverlayOptions) =>
  new URL(`/overlay/${matchId}${options ? overlayQuery(options) : ""}`, siteOrigin()).toString();
