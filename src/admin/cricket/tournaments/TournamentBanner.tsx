import { useState, type ReactNode } from "react";
import type { CricketMatch, CricketTournament } from "../../../api/types";
import { ImageViewer, viewerTrigger } from "../ImageViewer";
import { bannerFor, logoFor } from "./tournamentArt";
import { dateRange, hasChampion, placeOf, tournamentTitle } from "./TournamentCard";

// Completed once marked finished or its champion is decided; otherwise
// upcoming / live / completed from the tournament's dates (UTC days). The
// tone is the tournament card's pill class (cricket-tour-phase).
function phaseOf(t: CricketTournament, matches: CricketMatch[] | undefined): { label: string; tone: string } | null {
  if (t.finishedAt || (matches && hasChampion(t, matches, true))) return { label: "Completed", tone: "is-completed" };
  if (!t.startDate) return null;
  const today = new Date().toISOString().slice(0, 10);
  const start = t.startDate.slice(0, 10);
  if (today < start) return { label: "Upcoming", tone: "is-upcoming" };
  // An open-ended one (no end date yet) stays live.
  if (t.endDate && today > t.endDate.slice(0, 10)) return { label: "Completed", tone: "is-completed" };
  return { label: "Live", tone: "is-ongoing" };
}

// The top of a tournament's Profile tab, drawn like its card in the lists
// (TournamentCard): the banner with the status pill and, on a dark strip
// along its bottom, the logo, name and season; then dates, overs and place.
// `actions` (edit / delete) sit on the strip's right, `children` at the
// foot (its organisers' notes). The rest of the
// details are under it (TournamentInfo). Tournaments without a banner or
// logo get stock art (tournamentArt.ts).
export function TournamentBanner({
  tournament: t,
  matches,
  actions,
  children,
}: {
  tournament: CricketTournament;
  matches?: CricketMatch[];
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const place = placeOf(t);
  const dates = t.startDate ? dateRange(t.startDate, t.endDate) : null;
  const phase = phaseOf(t, matches);
  const title = tournamentTitle(t);
  // The logo or the banner, opened full size.
  const [viewing, setViewing] = useState<{ src: string; alt: string; round?: boolean } | null>(null);

  return (
    <div className="cricket-tour-card cricket-tour-hero">
      <div
        className="cricket-tour-card-banner is-viewable"
        style={{ backgroundImage: `url(${bannerFor(t)})` }}
        aria-label={`${t.name} banner`}
        {...viewerTrigger(() => setViewing({ src: bannerFor(t), alt: `${t.name} banner` }))}
      >
        {phase && (
          <span className={`cricket-tour-phase ${phase.tone}`}>
            {phase.tone === "is-ongoing" && <span className="cricket-live-dot" aria-hidden="true"></span>}
            {phase.label}
          </span>
        )}
        <div className="cricket-tour-card-strip">
          <span
            className="cricket-tour-badge cricket-tour-card-logo is-viewable"
            style={{ backgroundImage: `url(${logoFor(t)})` }}
            aria-label={`${t.name} logo`}
            {...viewerTrigger(() => setViewing({ src: logoFor(t), alt: `${t.name} logo`, round: true }))}
          />
          <div className="cricket-tour-card-titles">
            {title.season && <span className="cricket-tour-card-season">{title.name}</span>}
            <h1 className="cricket-tour-card-name">{title.season ?? title.name}</h1>
          </div>
          {actions && <div className="cricket-tour-card-actions">{actions}</div>}
        </div>
      </div>

      {(dates || t.overs || place || children) && (
        <div className="cricket-tour-card-body">
          {(dates || t.overs || place) && (
            <div className="cricket-tour-card-meta">
              {dates && (
                <span>
                  <i className="fa-regular fa-calendar" aria-hidden="true"></i>
                  {dates}
                </span>
              )}
              {t.overs ? (
                <span>
                  <i className="fa-solid fa-baseball" aria-hidden="true"></i>
                  {t.overs} overs
                </span>
              ) : null}
              {place && (
                <span>
                  <i className="fa-solid fa-location-dot" aria-hidden="true"></i>
                  {place}
                </span>
              )}
            </div>
          )}
          {children}
        </div>
      )}
      {viewing && (
        <ImageViewer
          src={viewing.src}
          alt={viewing.alt}
          title={t.name}
          subtitle={viewing.round ? "Tournament logo" : "Tournament banner"}
          round={viewing.round}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
