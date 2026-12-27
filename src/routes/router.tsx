import type { ComponentType } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { ProtectedRoute, PublicOnlyRoute, RequireSuperAdmin } from "../admin/ProtectedRoute";
import { AdminLoginPage } from "../admin/AdminLoginPage";
import { NotFound } from "../app-shell/NotFound";
import { RouteError } from "../app-shell/RouteError";
import { ScrollToTop } from "../app-shell/ScrollToTop";

const page = <T,>(load: () => Promise<T>, pick: (module: T) => ComponentType) => async () => ({
  Component: pick(await load()),
});

// Players see their own stats, matches and tournaments, and manage (and
// score) the ones they create; super admins also manage the player list and
// everything else.
export const router = createBrowserRouter([
  {
    // A crash (or code that fails to load) outside the pages — the sign-in
    // screen, the layout itself — shows a friendly full screen instead of
    // React Router's default.
    errorElement: <RouteError full />,
    // Pages load on demand: nothing in the meantime on first open (the
    // splash in index.html covers it), said here so React Router doesn't warn.
    HydrateFallback: () => null,
    Component: ScrollToTop,
    children: [
      // The live-stream scorebug (a see-through page for OBS), signed in or not.
      { path: "/overlay/:id", lazy: page(() => import("../public/OverlayPage"), (m) => m.OverlayPage) },
      // The same for a whole tournament, moving from match to match.
      {
        path: "/overlay/tournament/:id",
        lazy: page(() => import("../public/OverlayPage"), (m) => m.TournamentOverlayPage),
      },
      {
        element: <PublicOnlyRoute />,
        children: [
          { path: "/login", element: <AdminLoginPage /> },
          // Sign-up is a step of the sign-in screen now; old links still land there.
          { path: "/register", element: <Navigate to="/login" replace /> },
        ],
      },
      {
        // Signed out, /matches/:id and /tournaments/:id show their public
        // read-only view instead (see ProtectedRoute); everything else asks
        // to sign in.
        element: <ProtectedRoute />,
        children: [
          {
            path: "/",
            lazy: page(() => import("../admin/dms/layout/LayoutWrapper"), (m) => m.default),
            children: [
              {
                // A crash inside a page keeps the menu around it.
                errorElement: <RouteError />,
                children: [
                  { index: true, lazy: page(() => import("../admin/cricket/me/CricketMePages"), (m) => m.CricketHome) },
                  { path: "me", lazy: page(() => import("../admin/cricket/me/CricketMePages"), (m) => m.MyCricketStats) },
                  {
                    path: "performance",
                    lazy: page(() => import("../admin/cricket/me/MyPerformancePage"), (m) => m.MyPerformancePage),
                  },
                  {
                    path: "my-matches",
                    lazy: page(() => import("../admin/cricket/me/CricketMePages"), (m) => m.MyCricketMatches),
                  },
                  {
                    path: "my-tournaments",
                    lazy: page(() => import("../admin/cricket/me/CricketMePages"), (m) => m.MyCricketTournaments),
                  },
                  {
                    path: "my-teams",
                    lazy: page(() => import("../admin/cricket/me/CricketMePages"), (m) => m.MyCricketTeams),
                  },
                  {
                    path: "following",
                    lazy: page(() => import("../admin/cricket/follow/FollowingPage"), (m) => m.FollowingPage),
                  },
                  {
                    path: "notifications",
                    lazy: page(
                      () => import("../admin/cricket/notifications/NotificationsPage"),
                      (m) => m.NotificationsPage,
                    ),
                  },
                  {
                    path: "profile",
                    lazy: page(() => import("../admin/cricket/me/MyProfilePage"), (m) => m.MyProfilePage),
                  },
                  // Players can open the tournaments and matches they play in or
                  // follow (the pages go read-only for them).
                  {
                    path: "tournaments/:id",
                    lazy: page(
                      () => import("../admin/cricket/tournaments/CricketTournamentPage"),
                      (m) => m.CricketTournamentPage,
                    ),
                  },
                  // The organiser builds balanced teams from matched sets here.
                  {
                    path: "tournaments/:id/create-teams",
                    lazy: page(
                      () => import("../admin/cricket/tournaments/CricketAutoTeamsPage"),
                      (m) => m.CricketAutoTeamsPage,
                    ),
                  },
                  // The organiser picks the format (league, groups, playoffs, series).
                  {
                    path: "tournaments/:id/format",
                    lazy: page(() => import("../admin/cricket/format/CricketFormatPage"), (m) => m.CricketFormatPage),
                  },
                  {
                    path: "tournaments/:id/teams/:team",
                    lazy: page(() => import("../admin/cricket/tournaments/CricketTeamPage"), (m) => m.CricketTeamPage),
                  },
                  // Every season of a recurring tournament, with their stats together.
                  {
                    path: "series/:name",
                    lazy: page(() => import("../admin/cricket/tournaments/SeriesPage"), (m) => m.SeriesPage),
                  },
                  {
                    path: "teams/friendly/:name",
                    lazy: page(() => import("../admin/cricket/teams/FriendlyTeamPage"), (m) => m.FriendlyTeamPage),
                  },
                  // A team made outside any tournament ("Create Team").
                  {
                    path: "teams/saved/:id",
                    lazy: page(() => import("../admin/cricket/teams/SavedTeamPage"), (m) => m.SavedTeamPage),
                  },
                  // A team's join link, and a player's QR code opened by a
                  // phone's camera (see qr/qrLinks.ts).
                  {
                    path: "join/:code",
                    lazy: page(() => import("../admin/cricket/qr/QrPages"), (m) => m.JoinTeamPage),
                  },
                  {
                    path: "p/:id",
                    lazy: page(() => import("../admin/cricket/qr/QrPages"), (m) => m.PlayerQrPage),
                  },
                  {
                    path: "matches/:id",
                    lazy: page(() => import("../admin/cricket/matches/CricketMatchPage"), (m) => m.CricketMatchPage),
                  },
                  {
                    path: "matches/:id/score",
                    lazy: page(() => import("../admin/cricket/matches/CricketMatchPage"), (m) => m.CricketMatchPage),
                  },
                  // Whoever organises the match sets it up (the API checks who).
                  {
                    path: "matches/:id/setup",
                    lazy: page(() => import("../admin/cricket/matches/MatchSetup"), (m) => m.CricketMatchSetupPage),
                  },
                  // Anyone signed in opens a player's full profile.
                  {
                    path: "players/:id",
                    lazy: page(() => import("../admin/cricket/players/PlayerProfilePage"), (m) => m.PlayerProfilePage),
                  },
                  // Tournaments, players and records beyond the player's own.
                  {
                    path: "explore",
                    lazy: page(() => import("../admin/cricket/explore/ExplorePage"), (m) => m.ExplorePage),
                  },
                  // Everyone signed in compares players on the leaderboard.
                  {
                    path: "leaderboard",
                    lazy: page(
                      () => import("../admin/cricket/leaderboard/CricketLeaderboard"),
                      (m) => m.CricketLeaderboardPage,
                    ),
                  },
                  {
                    element: <RequireSuperAdmin />,
                    children: [
                      {
                        path: "dashboard",
                        lazy: page(
                          () => import("../admin/cricket/dashboard/CricketDashboard"),
                          (m) => m.CricketDashboard,
                        ),
                      },
                      {
                        path: "players",
                        lazy: page(
                          () => import("../admin/cricket/players/CricketPlayersList"),
                          (m) => m.CricketPlayersList,
                        ),
                      },
                      {
                        path: "tournaments",
                        lazy: page(
                          () => import("../admin/cricket/tournaments/CricketTournamentsList"),
                          (m) => m.CricketTournamentsList,
                        ),
                      },
                      {
                        path: "matches",
                        lazy: page(
                          () => import("../admin/cricket/matches/CricketMatchesList"),
                          (m) => m.CricketMatchesList,
                        ),
                      },
                      {
                        path: "database",
                        lazy: page(
                          () => import("../admin/cricket/database/DatabaseStatsPage"),
                          (m) => m.DatabaseStatsPage,
                        ),
                      },
                      {
                        path: "release-notes",
                        lazy: page(() => import("../releaseNotes/ReleaseNotesPage"), (m) => m.ReleaseNotesPage),
                      },
                    ],
                  },
                  // Any other address: a "page not found" screen, in the layout.
                  { path: "*", element: <NotFound /> },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
]);
