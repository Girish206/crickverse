import { useState, useRef } from "react";
import { MenuItem } from "./MenuItem";
import { useAdminAuth } from "../../../context/AdminAuthContext";
import { Link, useNavigate } from "react-router-dom";
import { BrandSignature } from "../../components/BrandSignature";
import { useCricketMe } from "../../../api/hooks/cricket/useCricketPlayers";
import { formatMobile } from "../../cricket/mobile";
import { PlayerAvatar } from "../../cricket/players/PlayerAvatar";
import { AppIcon, type AppIconName } from "../../AppIcon";
import { LanguageSheet } from "./LanguageSheet";
import { ThemeIcon } from "./ThemeIcon";

const Sidebar = ({
    activeSubItem,
    activeItem,
    isSidebarOpen,
    toggleSidebar,
    setSidebarOpen,
    onShareApp,
    onShowQr,
    onWhatsNew,
    isDark,
    toggleTheme,
    showSignature = false,
}: {
    activeSubItem: string;
    activeItem: string;
    isSidebarOpen: boolean;
    toggleSidebar: () => void;
    setSidebarOpen: (open: boolean) => void;
    onShareApp: () => void;
    // The player's own QR code (also under Account → settings).
    onShowQr: () => void;
    onWhatsNew: () => void;
    // Dark mode, a round button in the phone drawer's header (Layout).
    isDark: boolean;
    toggleTheme: (from: HTMLElement) => void;
    // The phone menu drawer ends with the Girish Creations signature.
    showSignature?: boolean;
}) => {
    const { logout, admin } = useAdminAuth();
    const { data: me } = useCricketMe();
    const profileName = admin?.name || me?.player?.name || admin?.email || "My account";
    const navigate = useNavigate();

    const sidebarRef = useRef<HTMLDivElement | null>(null);
    const [pickingLang, setPickingLang] = useState(false);

    // "My Cricket" for everyone with cricket access; super admins also manage it.
    const cricketMenuGroups = [
        {
            label: "My Cricket",
            items: [
                ...(admin?.isSuperAdmin
                    ? []
                    : [{ id: "cricket-home", label: "Home", icon: "home" as AppIconName, link: "/", submenu: [] }]),
                {
                    id: "cricket-explore",
                    label: "Explore",
                    icon: "explore" as AppIconName,
                    link: "/explore",
                    submenu: [],
                },
                // These two open as their own screen, with a back button (as a match).
                { id: "cricket-me", label: "My Cricket Profile", icon: "stats" as AppIconName, link: "/me", submenu: [] },
                {
                    id: "cricket-performance",
                    label: "My Performance",
                    icon: "performance" as AppIconName,
                    link: "/performance",
                    submenu: [],
                },
                {
                    id: "cricket-my-matches",
                    label: "My Matches",
                    icon: "matches" as AppIconName,
                    link: "/my-matches",
                    submenu: [],
                },
                {
                    id: "cricket-my-tournaments",
                    label: "My Tournaments",
                    icon: "tournaments" as AppIconName,
                    link: "/my-tournaments",
                    submenu: [],
                },
                {
                    id: "cricket-my-teams",
                    label: "My Teams",
                    icon: "teams" as AppIconName,
                    link: "/my-teams",
                    submenu: [],
                },
                {
                    id: "cricket-following",
                    label: "Following",
                    icon: "following" as AppIconName,
                    link: "/following",
                    submenu: [],
                },
            ],
        },
        ...(admin?.isSuperAdmin
            ? [
                  {
                      label: "Manage",
                      items: [
                          {
                              id: "cricket-dashboard",
                              label: "Dashboard",
                              icon: "dashboard" as AppIconName,
                              link: "/dashboard",
                              submenu: [],
                          },
                          {
                              id: "cricket-tournaments",
                              label: "Tournaments",
                              icon: "tournaments" as AppIconName,
                              link: "/tournaments",
                              submenu: [],
                          },
                          {
                              id: "cricket-matches",
                              label: "Matches",
                              icon: "fixtures" as AppIconName,
                              link: "/matches",
                              submenu: [],
                          },
                          {
                              id: "cricket-players",
                              label: "Players",
                              icon: "players" as AppIconName,
                              link: "/players",
                              submenu: [],
                          },
                          {
                              id: "cricket-leaderboard",
                              label: "Leaderboard",
                              icon: "leaderboard" as AppIconName,
                              link: "/leaderboard",
                              submenu: [],
                          },
                          {
                              id: "cricket-database",
                              label: "Database",
                              icon: "database" as AppIconName,
                              link: "/database",
                              submenu: [],
                          },
                          {
                              id: "cricket-release-notes",
                              label: "Release notes",
                              icon: "megaphone" as AppIconName,
                              link: "/release-notes",
                              submenu: [],
                          },
                      ],
                  },
              ]
            : []),
    ];

    const menuGroups = cricketMenuGroups.filter(
        (group) => group.items.length > 0,
    );

    const [isSubMenuOpenItems, setIsSubMenuOpenItems] = useState<{
        [key: string]: boolean;
    }>(() => {
        const initialState: { [key: string]: boolean } = {};
        menuGroups.forEach((group) => {
            group.items.forEach((item) => {
                if (
                    item.submenu &&
                    item.submenu.some((sub: any) => sub.id === activeSubItem)
                ) {
                    initialState[item.id] = true;
                }
            });
        });
        return initialState;
    });

    const toggleSubmenu = (id: string) => {
        setIsSubMenuOpenItems((prev) => ({
            ...prev,
            [id]: !prev[id],
        }));
    };

    const handleNavigate = () => {
        if (window.innerWidth < 768) {
            setSidebarOpen(false);
        }
    };

    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <div
            ref={sidebarRef}
            className={`sidebar ${isSidebarOpen ? "sidebar-open" : "sidebar-close"}`}
        >
            <button
                className="sidebar-toggle-btn"
                onClick={toggleSidebar}
                title={isSidebarOpen ? "Collapse" : "Expand"}
            >
                <i
                    className={`fa-solid fa-chevron-${isSidebarOpen ? "left" : "right"}`}
                ></i>
            </button>

            {/* Phones only: the drawer's own header, in place of the
                floating collapse button. */}
            <div className="sidebar-mobile-head">
                <div className="sidebar-mobile-logo">
                    <img src="/logo.svg" alt="RunMitra" className="is-light" />
                    {/* Its red name is too dark for the dark theme, which gets
                        the navbar's white and gold one. */}
                    <span className="is-dark">
                        <img src="/logo-mark.svg" alt="" />
                        <span className="navbar-brand-name">
                            Run<span className="navbar-brand-name-gold">Mitra</span>
                        </span>
                    </span>
                </div>
                <button
                    type="button"
                    className="sidebar-mobile-theme"
                    onClick={(event) => toggleTheme(event.currentTarget)}
                    title={isDark ? "Switch to light mode" : "Switch to dark mode"}
                    aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                >
                    <ThemeIcon isDark={isDark} />
                </button>
                <button
                    type="button"
                    className="sidebar-mobile-close"
                    onClick={() => setSidebarOpen(false)}
                    aria-label="Close menu"
                >
                    {/* Two bars, so the cross can form as the drawer opens
                        and spin away as it closes (Layout.css). */}
                    <span className="sidebar-close-x" aria-hidden="true">
                        <span></span>
                        <span></span>
                    </span>
                </button>
            </div>
            <div className="sidebar-mobile-divider" aria-hidden="true"></div>

            {/* Who's signed in — photo, name, mobile, email — with their QR
                code on the right (Account is in the navbar's user menu). */}
            <div
                className={`sidebar-profile ${!isSidebarOpen ? "is-collapsed" : ""}`.trim()}
                title={!isSidebarOpen ? profileName : undefined}
            >
                <PlayerAvatar
                    name={profileName}
                    photoUrl={me?.player?.photoUrl}
                    className="sidebar-profile-avatar"
                    viewable={false}
                />
                {isSidebarOpen && (
                    <>
                        {/* Tapping the card opens Account. */}
                        <Link
                            to="/profile"
                            className="sidebar-profile-link"
                            onClick={handleNavigate}
                            aria-label="Account"
                        ></Link>
                        <span className="sidebar-profile-who">
                            <strong>{profileName}</strong>
                            {me?.accountMobile && (
                                <small>
                                    <i className="fa-solid fa-phone" aria-hidden="true"></i>
                                    {formatMobile(me.accountMobile)}
                                </small>
                            )}
                            {admin?.email && (
                                <small>
                                    <i className="fa-solid fa-envelope" aria-hidden="true"></i>
                                    {admin.email}
                                </small>
                            )}
                        </span>
                        {me?.player && (
                            <button
                                type="button"
                                className="sidebar-profile-qr"
                                onClick={onShowQr}
                                aria-label="My QR code"
                                title="My QR code"
                            >
                                <i className="fa-solid fa-qrcode" aria-hidden="true"></i>
                            </button>
                        )}
                    </>
                )}
            </div>

            <div className="scrollable-content pt-2">
                <ul className="nav nav-pills flex-column mb-auto">
                    {menuGroups.map((group, groupIndex) => {
                        return (
                            <div key={groupIndex} className="menu-group">
                                {/* Labels only tell groups apart, so a lone
                                    group (players) goes without one. */}
                                {menuGroups.length > 1 && (
                                    <div className="menu-group-label">
                                        <span>{group.label}</span>
                                        {isSidebarOpen && (
                                            <div className="menu-group-line"></div>
                                        )}
                                    </div>
                                )}
                                {group.items.map((item, index) => (
                                    <MenuItem
                                        key={index}
                                        activeItem={activeItem}
                                        activeSubItem={activeSubItem}
                                        isSidebarOpen={isSidebarOpen}
                                        mainItem={item}
                                        isSubMenuOpen={
                                            !!isSubMenuOpenItems[item.id]
                                        }
                                        toggleSubmenu={() =>
                                            toggleSubmenu(item.id)
                                        }
                                        onNavigate={handleNavigate}
                                    />
                                ))}
                            </div>
                        );
                    })}
                </ul>
            </div>

            <div className="sidebar-footer">
                <button
                    type="button"
                    onClick={onWhatsNew}
                    className={`share-app-btn whats-new-btn nav-link ${!isSidebarOpen ? "justify-content-center" : ""}`}
                    title={!isSidebarOpen ? "What's new" : undefined}
                >
                    <AppIcon name="gift" className="icon" />
                    {isSidebarOpen && <span>What's new</span>}
                </button>
                {/* Phones: the account menu's Language, here in the drawer. */}
                <button
                    type="button"
                    onClick={() => setPickingLang(true)}
                    className="share-app-btn nav-link sidebar-phone-only"
                >
                    <i className="fa-solid fa-language icon" aria-hidden="true"></i>
                    <span>Language</span>
                </button>
                <button
                    type="button"
                    onClick={onShareApp}
                    className={`share-app-btn nav-link ${!isSidebarOpen ? "justify-content-center" : ""}`}
                    title={!isSidebarOpen ? "Share RunMitra" : undefined}
                >
                    <AppIcon name="share" className="icon" />
                    {isSidebarOpen && <span>Share RunMitra</span>}
                </button>
                <Link
                    to="#"
                    onClick={(e) => {
                        e.preventDefault();
                        handleLogout();
                    }}
                    className={`logout-btn nav-link ${!isSidebarOpen ? "justify-content-center" : ""}`}
                    title={!isSidebarOpen ? "Logout" : undefined}
                >
                    <AppIcon name="logout" className="icon" />
                    {isSidebarOpen && <span>Logout</span>}
                </Link>
                {showSignature && <BrandSignature small />}
            </div>
            {pickingLang && <LanguageSheet onClose={() => setPickingLang(false)} />}
        </div>
    );
};

export default Sidebar;
