// What the live-stream overlay (/overlay/:id) shows, read from its link and
// written into it by the Go live sheet. A link carries only what differs from
// the defaults, so the plain /overlay/:id is the recommended setup (and links
// made before these options read the same as before).

// The screen it shows:
// - auto: the playing XIs before the first ball, the score bar in play, the
//   innings just finished at a break, and the result and awards at the end;
// - bar: the score bar only; card: the scorecard of the innings on (or just
//   finished); teams: the playing XIs; summary: both innings and the result.
export type OverlayView = "auto" | "bar" | "card" | "teams" | "summary";

export const OVERLAY_VIEWS: { value: OverlayView; label: string; note: string; icon: string }[] = [
  {
    value: "auto",
    label: "Auto",
    note: "Playing XIs before the start, score bar in play, the scorecard at the innings break, result at the end",
    icon: "fa-solid fa-wand-magic-sparkles",
  },
  { value: "bar", label: "Score bar", note: "A strip along the edge, all match long", icon: "fa-solid fa-grip-lines" },
  { value: "card", label: "Scorecard", note: "Batting and bowling of the innings on", icon: "fa-solid fa-table-list" },
  { value: "teams", label: "Playing XIs", note: "Both squads, with the toss", icon: "fa-solid fa-people-group" },
  { value: "summary", label: "Summary", note: "Both innings, top players and the result", icon: "fa-solid fa-trophy" },
];

export interface OverlayOptions {
  view: OverlayView;
  // The score bar along the top instead of the bottom.
  top: boolean;
  // A strip over the bar: tournament, stage and ground.
  title: boolean;
  // The batters at the crease and the bowler.
  players: boolean;
  // This over's balls.
  over: boolean;
  // Run rate, or the chase (need N off M, required rate).
  rate: boolean;
  // The current partnership.
  stand: boolean;
  // Win chances, while a chase is on.
  odds: boolean;
  // The big four / six / wicket bursts.
  bursts: boolean;
  // Fifty, hundred, five-for and hat-trick banners.
  banners: boolean;
  // The highlight colour, as six hex digits.
  accent: string;
}

export const OVERLAY_DEFAULTS: OverlayOptions = {
  view: "auto",
  top: false,
  title: true,
  players: true,
  over: true,
  rate: true,
  stand: false,
  odds: true,
  bursts: true,
  banners: true,
  accent: "f5b301",
};

// The switches, each with its name in the link. "burst" and "pos" are the
// names the first overlay links used.
type Flag = Exclude<keyof OverlayOptions, "view" | "accent" | "top">;
const FLAGS: { key: Flag; param: string }[] = [
  { key: "title", param: "title" },
  { key: "players", param: "players" },
  { key: "over", param: "over" },
  { key: "rate", param: "rate" },
  { key: "stand", param: "stand" },
  { key: "odds", param: "odds" },
  { key: "bursts", param: "burst" },
  { key: "banners", param: "banners" },
];

// Light enough for the dark text on it.
export const OVERLAY_ACCENTS = ["f5b301", "fb923c", "f87171", "4ade80", "38bdf8", "a78bfa"];

const isView = (value: string | null): value is OverlayView => OVERLAY_VIEWS.some((v) => v.value === value);
const isHex = (value: string | null | undefined): value is string => Boolean(value && /^[0-9a-f]{6}$/i.test(value));

export function readOverlayOptions(params: URLSearchParams): OverlayOptions {
  const options = { ...OVERLAY_DEFAULTS };
  const view = params.get("view");
  if (isView(view)) options.view = view;
  options.top = params.get("pos") === "top";
  for (const { key, param } of FLAGS) {
    const value = params.get(param);
    if (value === "0") options[key] = false;
    if (value === "1") options[key] = true;
  }
  const accent = params.get("accent");
  if (isHex(accent)) options.accent = accent.toLowerCase();
  return options;
}

export function overlayQuery(options: OverlayOptions) {
  const params = new URLSearchParams();
  if (options.view !== OVERLAY_DEFAULTS.view) params.set("view", options.view);
  if (options.top) params.set("pos", "top");
  for (const { key, param } of FLAGS) {
    if (options[key] !== OVERLAY_DEFAULTS[key]) params.set(param, options[key] ? "1" : "0");
  }
  if (options.accent !== OVERLAY_DEFAULTS.accent) params.set("accent", options.accent);
  const query = params.toString();
  return query ? `?${query}` : "";
}

// The Go live sheet's last choices on this device, so its link stays the same
// from match to match.
const SAVED_KEY = "runmitra:overlay-options";

export function savedOverlayOptions(): OverlayOptions {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "null") as Partial<OverlayOptions> | null;
    if (!saved || typeof saved !== "object") return { ...OVERLAY_DEFAULTS };
    const options = { ...OVERLAY_DEFAULTS };
    if (isView(saved.view ?? null)) options.view = saved.view!;
    if (typeof saved.top === "boolean") options.top = saved.top;
    for (const { key } of FLAGS) {
      if (typeof saved[key] === "boolean") options[key] = saved[key];
    }
    if (isHex(saved.accent)) options.accent = saved.accent;
    return options;
  } catch {
    return { ...OVERLAY_DEFAULTS };
  }
}

export function saveOverlayOptions(options: OverlayOptions) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(options));
  } catch {
    // Private mode or full: the sheet just opens on the defaults next time.
  }
}
