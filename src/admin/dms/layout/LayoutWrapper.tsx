import { Outlet, useLocation, useNavigation } from "react-router-dom";
import Layout from "./Layout";
import { useAdminAuth } from "../../../context/AdminAuthContext";
import { PlayerProfileProvider } from "../../cricket/players/PlayerProfileSheet";
import "../../components/Loader.css";

// The bottom nav's screens (home, matches, tournaments, teams; a super
// admin's players) get the navbar and sidebar; every other screen (the
// menu's other pages, a tournament, team, match or match setup) is its own,
// with a header and back button instead.
const MAIN_SCREENS = ["/", "/my-matches", "/my-tournaments", "/my-teams", "/dashboard", "/tournaments", "/matches", "/players"];

const LayoutWrapper = () => {
    const { admin } = useAdminAuth();
    const path = useLocation().pathname;
    // A screen's code is fetched on first visit; show progress meanwhile.
    const navigating = useNavigation().state === "loading";

    const getActiveItem = () => {
        if (path.startsWith("/performance")) return "cricket-performance";
        if (path.startsWith("/explore")) return "cricket-explore";
        if (path.startsWith("/my-matches")) return "cricket-my-matches";
        if (path.startsWith("/my-tournaments")) return "cricket-my-tournaments";
        if (path.startsWith("/my-teams")) return "cricket-my-teams";
        if (path.startsWith("/following")) return "cricket-following";
        if (path.startsWith("/players")) return "cricket-players";
        if (path.startsWith("/leaderboard")) return "cricket-leaderboard";
        if (path.startsWith("/dashboard")) return "cricket-dashboard";
        if (path.startsWith("/database")) return "cricket-database";
        if (path.startsWith("/release-notes")) return "cricket-release-notes";
        // A player opening one of their tournaments/matches stays under "My …".
        if (path.startsWith("/tournaments")) return admin?.isSuperAdmin ? "cricket-tournaments" : "cricket-my-tournaments";
        if (path.startsWith("/matches")) return admin?.isSuperAdmin ? "cricket-matches" : "cricket-my-matches";
        if (path.startsWith("/me")) return "cricket-me";
        return admin?.isSuperAdmin ? "cricket-dashboard" : "cricket-home";
    };

    const isMainScreen = MAIN_SCREENS.includes(path.replace(/\/+$/, "") || "/");

    // The profile provider wraps the navbar too, so its search can open one.
    return (
        <PlayerProfileProvider>
            <Layout activeItem={getActiveItem()} activeSubItem="" isMainScreen={isMainScreen}>
                {navigating && <div className="cv-route-progress" role="progressbar" aria-label="Loading page" />}
                {/* .cricket-module scopes the cricket pages' compact phone layout. */}
                <div className="cricket-module">
                    <Outlet />
                </div>
            </Layout>
        </PlayerProfileProvider>
    );
};

export default LayoutWrapper;
