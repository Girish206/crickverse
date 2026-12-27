// What the live-stream overlay (/overlay/:id) shows, read from its link and
// written into it by the Go live sheet. A link carries only what differs from
// the defaults, so the plain /overlay/:id is the recommended setup (and links
// made before these options read the same as before).

// The screen it shows:
// - auto: the playing XIs before the first ball, the score bar in play, the
//   innings just finished at a break, and the result and awards at the end
//   (in a tournament, taking turns once it's over with its points table,
//   leaderboard and knockouts, those switched on: autoTable and the rest);
// - bar: the score bar only; card: the scorecard of the innings on (or just
//   finished); teams: the playing XIs; summary: both innings and the result;
//   table: the tournament's points table; leaders: its leaderboards;
//   bracket: its knockouts. Picked in the Go live sheet, a screen is on the
//   stream at once, and off again with Auto.
export type OverlayView = "auto" | "bar" | "card" | "teams" | "summary" | "table" | "leaders" | "bracket";

export const OVERLAY_VIEWS: { value: OverlayView; label: string; note: string; icon: string }[] = [
  {
    value: "auto",
    label: "Auto",
    note: "Playing XIs before the start, score bar in play, the scorecard at the innings break, result at the end (in a tournament, in turn with the screens switched on below)",
    icon: "fa-solid fa-wand-magic-sparkles",
  },
  { value: "bar", label: "Score bar", note: "A strip along the edge, all match long", icon: "fa-solid fa-grip-lines" },
  { value: "card", label: "Scorecard", note: "Batting and bowling of the innings on", icon: "fa-solid fa-table-list" },
  { value: "teams", label: "Playing XIs", note: "Both squads, with the toss", icon: "fa-solid fa-people-group" },
  { value: "summary", label: "Summary", note: "Both innings, top players and the result", icon: "fa-solid fa-trophy" },
  {
    value: "table",
    label: "Points table",
    note: "The tournament's standings (its groups'), with each team's form and this match counted once it's over",
    icon: "fa-solid fa-ranking-star",
  },
  {
    value: "leaders",
    label: "Leaderboard",
    note: "The tournament's most runs, most wickets and MVP, with photos",
    icon: "fa-solid fa-medal",
  },
  {
    value: "bracket",
    label: "Knockouts",
    note: "The road to the final: each knockout match, its teams, scores and winner",
    icon: "fa-solid fa-sitemap",
  },
];

// The tournament screens Auto can take turns with once a match is over.
export const OVERLAY_AUTO_SCREENS: { key: "autoTable" | "autoLeaders" | "autoBracket"; view: OverlayView }[] = [
  { key: "autoTable", view: "table" },
  { key: "autoLeaders", view: "leaders" },
  { key: "autoBracket", view: "bracket" },
];

// How the score bar looks:
// - broadcast: the batters on the left, the score in a pill in the middle,
//   the bowler and this over on the right, a team badge at each end;
// - ticker: full width on two levels, the score and players over a line of
//   details running across (target, partnership, last wicket, extras…);
// - corner: a compact box in the corner, leaving the camera clear;
// - slim: one light line, the least of the picture covered.
export type OverlayBarStyle = "broadcast" | "ticker" | "corner" | "slim";

export const OVERLAY_BAR_STYLES: { value: OverlayBarStyle; label: string; note: string }[] = [
  { value: "broadcast", label: "Broadcast", note: "Score in a pill in the middle, batters left, bowler right" },
  { value: "ticker", label: "Ticker", note: "Full width, with a running line of every detail under it" },
  { value: "corner", label: "Corner", note: "A compact box in the corner, the camera left clear" },
  { value: "slim", label: "Slim", note: "One light line, the least of the picture covered" },
];

// The app's red (brand.css --brand-accent-fill).
export const THEME_ACCENT = "c62828";

export interface OverlayOptions {
  view: OverlayView;
  // The score bar's look.
  style: OverlayBarStyle;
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
  // Four, six and wicket graphics in the score bar, and the end-of-over
  // summary, as on TV.
  moments: boolean;
  // The big four / six / wicket bursts across the middle of the screen.
  bursts: boolean;
  // Fifty, hundred, five-for and hat-trick banners.
  banners: boolean;
  // A card with the player's photo, style and figures as a batter walks in
  // or a bowler comes on.
  cards: boolean;
  // The logo transition: the tournament's logo and name wiping across the
  // screen as it changes (score bar, scorecard, playing XIs, summary), and
  // into and out of a replay.
  transitions: boolean;
  // In a tournament, once a match is over, Auto takes turns between the
  // result and these: the points table, the leaderboard, the knockouts.
  autoTable: boolean;
  autoLeaders: boolean;
  autoBracket: boolean;
  // How long a replay plays in OBS, in seconds (its replay buffer's length
  // over its speed): after the instant replay key the overlay shows REPLAY
  // that long, the transition in and out. 0: replays aren't marked.
  replay: number;
  // The highlight colour, as six hex digits: the app's red by default.
  accent: string;
}

export const OVERLAY_DEFAULTS: OverlayOptions = {
  view: "auto",
  style: "ticker",
  top: false,
  title: true,
  players: true,
  over: true,
  rate: true,
  stand: false,
  odds: true,
  moments: true,
  bursts: false,
  banners: true,
  cards: true,
  transitions: true,
  autoTable: true,
  autoLeaders: true,
  autoBracket: true,
  replay: 20,
  accent: THEME_ACCENT,
};

// The replay lengths to pick from, in seconds (0: off).
export const OVERLAY_REPLAY_LENGTHS = [0, 10, 15, 20, 30, 40];
const MAX_REPLAY = 120;

// The switches, each with its name in the link. "burst" and "pos" are the
// names the first overlay links used.
type Flag = Exclude<keyof OverlayOptions, "view" | "style" | "accent" | "top" | "replay">;
const FLAGS: { key: Flag; param: string }[] = [
  { key: "title", param: "title" },
  { key: "players", param: "players" },
  { key: "over", param: "over" },
  { key: "rate", param: "rate" },
  { key: "stand", param: "stand" },
  { key: "odds", param: "odds" },
  { key: "moments", param: "moments" },
  { key: "bursts", param: "burst" },
  { key: "banners", param: "banners" },
  { key: "cards", param: "cards" },
  { key: "transitions", param: "wipe" },
  { key: "autoTable", param: "atable" },
  { key: "autoLeaders", param: "aleaders" },
  { key: "autoBracket", param: "abracket" },
];

// The highlight colours to pick from: the app's own red (brand.css
// --brand-accent-fill) and gold first. Text on each is white or dark,
// whichever reads (accentStyle).
export const OVERLAY_ACCENTS: { hex: string; name: string }[] = [
  { hex: THEME_ACCENT, name: "RunMitra red" },
  { hex: "d9a531", name: "Gold" },
  { hex: "ea580c", name: "Orange" },
  { hex: "16a34a", name: "Green" },
  { hex: "2563eb", name: "Blue" },
  { hex: "7c3aed", name: "Violet" },
];

// The overlay's colours from its highlight: the colour itself, the text on
// it (white or near-black, whichever has more contrast), a lighter shade for
// text on the dark bar, and a deeper one for gradients.
export function accentStyle(hex: string): Record<string, string> {
  const n = parseInt(hex, 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const onWhite = 1.05 / (luminance + 0.05);
  const onDark = (luminance + 0.05) / 0.0556;
  const lift = luminance < 0.2 ? 0.4 : luminance < 0.35 ? 0.25 : 0;
  const mix = (t: number, toward: number) => rgb.map((c) => Math.round(c + (toward - c) * t)).join(", ");
  return {
    "--ov-accent": `#${hex}`,
    "--ov-on-accent": onWhite >= onDark ? "#fff" : "#111",
    "--ov-accent-text": `rgb(${mix(lift, 255)})`,
    "--ov-accent-deep": `rgb(${mix(0.22, 0)})`,
  };
}

const isView = (value: string | null): value is OverlayView => OVERLAY_VIEWS.some((v) => v.value === value);
const isStyle = (value: string | null): value is OverlayBarStyle => OVERLAY_BAR_STYLES.some((s) => s.value === value);
const isHex = (value: string | null | undefined): value is string => Boolean(value && /^[0-9a-f]{6}$/i.test(value));

export function readOverlayOptions(params: URLSearchParams): OverlayOptions {
  const options = { ...OVERLAY_DEFAULTS };
  const view = params.get("view");
  if (isView(view)) options.view = view;
  const style = params.get("style");
  if (isStyle(style)) options.style = style;
  options.top = params.get("pos") === "top";
  for (const { key, param } of FLAGS) {
    const value = params.get(param);
    if (value === "0") options[key] = false;
    if (value === "1") options[key] = true;
  }
  const replay = params.get("replay");
  if (replay !== null && /^\d{1,3}$/.test(replay) && Number(replay) <= MAX_REPLAY) options.replay = Number(replay);
  const accent = params.get("accent");
  if (isHex(accent)) options.accent = accent.toLowerCase();
  return options;
}

export function overlayQuery(options: OverlayOptions) {
  const params = new URLSearchParams();
  if (options.view !== OVERLAY_DEFAULTS.view) params.set("view", options.view);
  if (options.style !== OVERLAY_DEFAULTS.style) params.set("style", options.style);
  if (options.top) params.set("pos", "top");
  for (const { key, param } of FLAGS) {
    if (options[key] !== OVERLAY_DEFAULTS[key]) params.set(param, options[key] ? "1" : "0");
  }
  if (options.replay !== OVERLAY_DEFAULTS.replay) params.set("replay", String(options.replay));
  if (options.accent !== OVERLAY_DEFAULTS.accent) params.set("accent", options.accent);
  const query = params.toString();
  return query ? `?${query}` : "";
}

// What an overlay shows: the match's settings from its Go live sheet, which
// change as they're changed there (CricketMatch.overlay); on a match never
// set up there, its tournament's stream settings (CricketTournament.overlay);
// on one in neither, its link's own.
export const overlayOptionsOf = (
  saved: string | null | undefined,
  link: URLSearchParams,
  tournament: string | null | undefined = null,
) => readOverlayOptions(new URLSearchParams(saved ?? tournament ?? link));

// The Go live sheet's last choices on this device, so its link stays the same
// from match to match. Kept as the link's query (only what differs from the
// defaults), so a default changed later reaches what wasn't changed here.
// The first key held every option, the old defaults with them: left behind.
const SAVED_KEY = "runmitra:overlay-link";
const OLD_SAVED_KEY = "runmitra:overlay-options";

export function savedOverlayOptions(): OverlayOptions {
  try {
    localStorage.removeItem(OLD_SAVED_KEY);
    return readOverlayOptions(new URLSearchParams(localStorage.getItem(SAVED_KEY) ?? ""));
  } catch {
    return { ...OVERLAY_DEFAULTS };
  }
}

export function saveOverlayOptions(options: OverlayOptions) {
  try {
    localStorage.setItem(SAVED_KEY, overlayQuery(options).slice(1));
  } catch {
    // Private mode or full: the sheet just opens on the defaults next time.
  }
}
