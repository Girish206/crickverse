import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAdminAuth } from "../../../context/AdminAuthContext";
import { QuickCreate } from "../../cricket/QuickCreate";
import { GlobalSearch } from "../../cricket/GlobalSearch";
import { NotificationBell } from "../../cricket/notifications/NotificationBell";
import { useScrollLock } from "../../../app-shell/scrollLock";
import { formatMobile } from "../../cricket/mobile";
import { useCricketMe } from "../../../api/hooks/cricket/useCricketPlayers";
import { LANGS } from "../../cricket/i18n";
import { useScorerPrefs } from "../../cricket/matches/scorerPrefs";
import { LanguageSheet } from "./LanguageSheet";
import "../css/Navbar.css";

interface NavbarProps {
    toggleSidebar: () => void;
    isSidebarOpen: boolean;
    isDark: boolean;
    toggleTheme: (from: HTMLElement) => void;
    // Opens the "Share RunMitra" sheet (Layout).
    onShareApp: () => void;
}

const Navbar: React.FC<NavbarProps> = ({ toggleSidebar, isSidebarOpen, isDark, toggleTheme, onShareApp }) => {
    const navigate = useNavigate();
    const [scrolled, setScrolled] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement | null>(null);
    // The app's language (shared with the scoring pad and spoken calls).
    const [pickingLang, setPickingLang] = useState(false);
    const { lang } = useScorerPrefs();

    const { logout, admin } = useAdminAuth();
    // The token has no mobile number; /me (cached, shared with Account) does.
    const { data: me } = useCricketMe();
    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 50);
        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    useScrollLock(menuOpen, menuRef);

    // Close the account menu as soon as a finger or the mouse goes down
    // anywhere outside it (a tap, or the start of a scroll: a phone sends no
    // mousedown for that), on a scroll wheel outside it, or on Escape.
    useEffect(() => {
        if (!menuOpen) return;
        const outside = (e: Event) => {
            if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
        };
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setMenuOpen(false);
        };
        document.addEventListener("pointerdown", outside, true);
        document.addEventListener("wheel", outside, { capture: true, passive: true });
        document.addEventListener("keydown", handleKey);
        return () => {
            document.removeEventListener("pointerdown", outside, true);
            document.removeEventListener("wheel", outside, true);
            document.removeEventListener("keydown", handleKey);
        };
    }, [menuOpen]);

    const initial = (admin?.name || admin?.email || "U").charAt(0).toUpperCase();    // Their player photo when they have one (else, or if it fails, the initial).
    const photoUrl = me?.player?.photoUrl ?? null;
    const [photoBroken, setPhotoBroken] = useState(false);
    useEffect(() => setPhotoBroken(false), [photoUrl]);
    const avatar =
        photoUrl && !photoBroken ? (
            <img src={photoUrl} alt="" className="navbar-avatar-photo" onError={() => setPhotoBroken(true)} />
        ) : (
            initial
        );

    const handleLogout = () => {
        setMenuOpen(false);
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <>
            {/* Fills the notches outside the bar's rounded bottom corners (Navbar.css). */}
            <div className="navbar-corners" aria-hidden="true"></div>
            <nav className={`navbar ${scrolled ? "navbar-scrolled" : ""}`}>
                <div className="container-fluid d-flex justify-content-between align-items-center">
                    {/* Left side: on phones the menu button (it opens the menu
                        drawer), then the logo. */}
                    <div className="navbar-left d-flex align-items-center">
                        {/* Its three bars fold into a cross while the drawer is
                            open, and back as it leaves (Navbar.css). */}
                        <button
                            type="button"
                            className={`navbar-theme-btn navbar-menu-btn d-md-none ${isSidebarOpen ? "is-open" : ""}`.trim()}
                            onClick={toggleSidebar}
                            aria-label="Menu"
                            aria-expanded={isSidebarOpen}
                            title="Menu"
                        >
                            <span className="navbar-menu-bars" aria-hidden="true">
                                <span></span>
                                <span></span>
                                <span></span>
                            </span>
                        </button>

                        <div className="navbar-brand-container d-flex align-items-center">
                            {/* The logo mark with the name beside it. */}
                            <img src="/logo-mark.svg" alt="" className="navbar-logo" />
                            <span className="navbar-brand-name">
                                Run<span className="navbar-brand-name-gold">Mitra</span>
                            </span>
                        </div>
                    </div>

                    {/* Right side: search, quick create, notifications and the account
                        menu (their photo alone on phones), which holds dark mode */}
                    <div className="d-flex align-items-center gap-2">
                    <GlobalSearch />
                    {/* Anyone can create a match or tournament (and then manage it). */}
                    <QuickCreate />
                    <NotificationBell />
                    <div className="navbar-user-menu" ref={menuRef} data-tour="account">
                        <button
                            type="button"
                            className="navbar-user-chip"
                            onClick={() => setMenuOpen((open) => !open)}
                            aria-haspopup="menu"
                            aria-expanded={menuOpen}
                            title="Account"
                        >
                            <div
                                className="user-avatar text-white rounded-circle d-flex align-items-center justify-content-center fw-bold"
                                style={{ width: "36px", height: "36px", fontSize: "var(--fs-sm)", flexShrink: 0 }}
                            >
                                {avatar}
                            </div>
                            <span className="navbar-user-email d-none d-md-inline">{admin?.name || admin?.email}</span>
                            <i className={`fa-solid fa-chevron-${menuOpen ? "up" : "down"} navbar-user-caret d-none d-md-inline`} aria-hidden="true"></i>
                        </button>
                        {menuOpen && (
                            <div className="navbar-user-dropdown" role="menu">
                                <div className="navbar-user-dropdown-head">
                                    <div className="navbar-user-dropdown-avatar">{avatar}</div>
                                    <div className="navbar-user-dropdown-who">
                                        <strong>{admin?.name || admin?.email || "My account"}</strong>
                                        {me?.accountMobile && <small>{formatMobile(me.accountMobile)}</small>}
                                        {admin?.name && admin?.email && <small>{admin.email}</small>}
                                        <small>{admin?.isSuperAdmin ? "Organiser" : "Player"}</small>
                                    </div>
                                    <button
                                        type="button"
                                        className="navbar-user-dropdown-close"
                                        onClick={() => setMenuOpen(false)}
                                        aria-label="Close"
                                        title="Close"
                                    >
                                        <i className="fa-solid fa-xmark" aria-hidden="true"></i>
                                    </button>
                                </div>
                                <Link to="/profile" className="navbar-user-dropdown-item" role="menuitem" onClick={() => setMenuOpen(false)}>
                                    <span className="navbar-user-dropdown-icon">
                                        <i className="fa-solid fa-user" aria-hidden="true"></i>
                                    </span>
                                    <span className="navbar-user-dropdown-label">Account</span>
                                    <i className="fa-solid fa-chevron-right navbar-user-dropdown-chevron" aria-hidden="true"></i>
                                </Link>
                                <button
                                    type="button"
                                    className="navbar-user-dropdown-item"
                                    role="menuitem"
                                    onClick={() => {
                                        setMenuOpen(false);
                                        setPickingLang(true);
                                    }}
                                >
                                    <span className="navbar-user-dropdown-icon">
                                        <i className="fa-solid fa-language" aria-hidden="true"></i>
                                    </span>
                                    <span className="navbar-user-dropdown-label">
                                        Language <small className="navbar-user-dropdown-note">{LANGS.find((l) => l.value === lang)?.label}</small>
                                    </span>
                                    <i className="fa-solid fa-chevron-right navbar-user-dropdown-chevron" aria-hidden="true"></i>
                                </button>
                                <button
                                    type="button"
                                    className="navbar-user-dropdown-item"
                                    role="menuitem"
                                    onClick={() => {
                                        setMenuOpen(false);
                                        onShareApp();
                                    }}
                                >
                                    <span className="navbar-user-dropdown-icon">
                                        <i className="fa-solid fa-share-nodes" aria-hidden="true"></i>
                                    </span>
                                    <span className="navbar-user-dropdown-label">Share RunMitra</span>
                                    <i className="fa-solid fa-chevron-right navbar-user-dropdown-chevron" aria-hidden="true"></i>
                                </button>
                                {/* A switch: the menu stays open, so the flip shows. */}
                                <button
                                    type="button"
                                    className="navbar-user-dropdown-item"
                                    role="menuitemcheckbox"
                                    aria-checked={isDark}
                                    onClick={(event) => toggleTheme(event.currentTarget)}
                                >
                                    <span className="navbar-user-dropdown-icon">
                                        <i className="fa-solid fa-moon" aria-hidden="true"></i>
                                    </span>
                                    <span className="navbar-user-dropdown-label">Dark mode</span>
                                    <span className={`navbar-switch ${isDark ? "is-on" : ""}`.trim()} aria-hidden="true"></span>
                                </button>
                                <div className="navbar-user-dropdown-divider"></div>
                                <button type="button" className="navbar-user-dropdown-item is-danger" role="menuitem" onClick={handleLogout}>
                                    <span className="navbar-user-dropdown-icon">
                                        <i className="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
                                    </span>
                                    <span className="navbar-user-dropdown-label">Sign Out</span>
                                </button>
                            </div>
                        )}
                    </div>
                    </div>
                </div>
            </nav>
            {pickingLang && <LanguageSheet onClose={() => setPickingLang(false)} />}
        </>
    );
};

export default Navbar;
