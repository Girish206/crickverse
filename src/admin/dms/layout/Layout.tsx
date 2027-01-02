import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Sidebar from "./Sidebar";
import { useDrawerDrag } from "./useDrawerDrag";
import Navbar from "./Navbar";
import BottomNav from "./BottomNav";
import { PullToRefresh } from "./PullToRefresh";
import { BrandSignature } from "../../components/BrandSignature";
import { ShareAppSheet } from "../../cricket/ShareMenu";
import { PlayerQrSheet } from "../../cricket/qr/ShowQrSheets";
import { PinnedScore } from "../../cricket/matches/PinnedScore";
import { SectionBoundary } from "../../../app-shell/SectionBoundary";
import { useCricketMe } from "../../../api/hooks/cricket/useCricketPlayers";
import { useAdminBodyClass } from "../../useAdminBodyClass";
import { useAdminTheme } from "../../useAdminTheme";
import { lockScroll } from "../../../app-shell/scrollLock";
import { isNativeApp } from "../../../app-shell/platform";
import { showWhatsNew } from "../../../releaseNotes/releaseNotes";
import { WhatsNew } from "../../../releaseNotes/WhatsNew";
import "../global.css";
import "../css/components/Layout.css";

// Only the Android app asks for Play Store updates; the website never loads it.
const StoreUpdatePrompt = lazy(() =>
    import("../../../app-shell/StoreUpdatePrompt").then((m) => ({ default: m.StoreUpdatePrompt })),
);

const Layout = ({
    activeItem,
    activeSubItem,
    isMainScreen,
    children,
}: {
    activeItem: string;
    activeSubItem: string;
    isMainScreen: boolean;
    children: React.ReactNode;
}) => {
    useAdminBodyClass();
    // Here rather than in the Navbar, which sub-pages don't render, so the
    // theme stays applied on every screen.
    const { isDark, toggle: toggleTheme } = useAdminTheme();
    const [isSidebarOpen, setisSidebarOpen] = useState(false);
    const [closing, setClosing] = useState(false);
    const [sharingApp, setSharingApp] = useState(false);
    const [showingQr, setShowingQr] = useState(false);
    const { data: me } = useCricketMe();

    const toggleSidebar = () => {
        if (window.innerWidth < 768) {
            if (isSidebarOpen) {
                if (closing) return;
                setClosing(true);
                setTimeout(() => {
                    setisSidebarOpen(false);
                    setClosing(false);
                }, 300);
            } else {
                setisSidebarOpen(true);
                setClosing(false);
            }
        } else {
            setisSidebarOpen((prev) => !prev);
            setClosing(false);
        }
    };

    const setSidebarOpen = (open: boolean) => {
        if (open === isSidebarOpen) return;

        if (open) {
            setisSidebarOpen(true);
            setClosing(false);
        } else {
            if (window.innerWidth < 768) {
                if (closing) return;
                setClosing(true);
                setTimeout(() => {
                    setisSidebarOpen(false);
                    setClosing(false);
                }, 300);
            } else {
                setisSidebarOpen(false);
                setClosing(false);
            }
        }
    };

    // Phones: the drawer follows a finger, out to the left to close, or in
    // from the screen's left edge to open.
    const drawerRootRef = useRef<HTMLDivElement>(null);
    const drawerRef = useRef<HTMLDivElement>(null);
    const drawerOverlayRef = useRef<HTMLDivElement>(null);
    useDrawerDrag({
        enabled: isMainScreen,
        open: isSidebarOpen && !closing,
        root: drawerRootRef,
        drawer: drawerRef,
        overlay: drawerOverlayRef,
        onOpen: () => flushSync(() => setSidebarOpen(true)),
        onClose: () => setSidebarOpen(false),
    });

    // While the phone drawer is open the page behind it stays put; only the
    // drawer's own menu scrolls. Same breakpoint as the drawer's CSS.
    const drawerOpen = isMainScreen && isSidebarOpen;
    useEffect(() => {
        if (!drawerOpen || !window.matchMedia("(max-width: 769px)").matches) return;
        return lockScroll();
    }, [drawerOpen]);

    // The phone drawer sits above sheets, so it closes first.
    const shareApp = () => {
        setSidebarOpen(false);
        setSharingApp(true);
    };

    // The sidebar's "My QR Code": on phones the drawer closes first, as above.
    const showQr = () => {
        if (window.innerWidth < 768) setSidebarOpen(false);
        setShowingQr(true);
    };

    const openWhatsNew = () => {
        if (window.innerWidth < 768) setSidebarOpen(false);
        showWhatsNew();
    };

    return (
        <div
            className={`layout-wrapper ${isSidebarOpen ? "sidebar-open" : "sidebar-closed"} ${
                isMainScreen ? "" : "is-subpage"
            }`}
        >
            {isMainScreen && (
                <Navbar
                    toggleSidebar={toggleSidebar}
                    isSidebarOpen={isSidebarOpen}
                    isDark={isDark}
                    toggleTheme={toggleTheme}
                    onShareApp={shareApp}
                />
            )}

            {/* Phones: the menu drawer over the dimmed page. The two are
                side by side, not one inside the other, so the drawer never
                fades along with the dimming (which flickered). */}
            {isMainScreen && isSidebarOpen && (
                <div className="sidebar-mobile-root" ref={drawerRootRef}>
                    <div
                        ref={drawerOverlayRef}
                        className={`sidebar-mobile-overlay ${
                            closing ? "fade-out" : "fade-in"
                        }`}
                        onClick={toggleSidebar}
                    ></div>
                    <div
                        ref={drawerRef}
                        className={`sidebar-mobile ${
                            closing ? "slide-out-left" : "slide-in-left"
                        }`}
                    >
                        <Sidebar
                            activeItem={activeItem}
                            activeSubItem={activeSubItem}
                            isSidebarOpen={isSidebarOpen}
                            toggleSidebar={toggleSidebar}
                            setSidebarOpen={setSidebarOpen}
                            onShareApp={shareApp}
                            onShowQr={showQr}
                            onWhatsNew={openWhatsNew}
                            isDark={isDark}
                            toggleTheme={toggleTheme}
                            showSignature
                        />
                    </div>
                </div>
            )}

            {isMainScreen && (
                <div className="fixed-sidebar sidebar-desktop d-none d-md-block" data-tour="nav">
                    <Sidebar
                        activeItem={activeItem}
                        activeSubItem={activeSubItem}
                        isSidebarOpen={isSidebarOpen}
                        toggleSidebar={toggleSidebar}
                        setSidebarOpen={setSidebarOpen}
                        onShareApp={shareApp}
                        onShowQr={showQr}
                        onWhatsNew={openWhatsNew}
                        isDark={isDark}
                        toggleTheme={toggleTheme}
                    />
                </div>
            )}

            {sharingApp && <ShareAppSheet onClose={() => setSharingApp(false)} />}
            {showingQr && me?.player && <PlayerQrSheet player={me.player} onClose={() => setShowingQr(false)} />}

            {isMainScreen && <BottomNav onMore={() => setSidebarOpen(true)} />}

            <SectionBoundary where="pinned score" silent>
                <PinnedScore />
            </SectionBoundary>

            {/* By itself when there's a new release note, and from the menu. */}
            <SectionBoundary where="what's new" silent>
                <WhatsNew />
            </SectionBoundary>

            {isNativeApp && (
                <SectionBoundary where="store update" silent>
                    <Suspense fallback={null}>
                        <StoreUpdatePrompt />
                    </Suspense>
                </SectionBoundary>
            )}

            <main
                className={`scrollable-main ${
                    isSidebarOpen ? "sidebar-open" : "sidebar-closed"
                } ${isMainScreen ? "" : "is-subpage"}`}
            >
                <PullToRefresh />
                {children}
                {/* Desktop only; phones show it in the menu drawer instead. */}
                <div className="main-signature">
                    <BrandSignature small />
                </div>
            </main>
        </div>
    );
};

export default Layout;
