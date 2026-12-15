import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ModalContext, type CloseVia } from "../dms/components/modalContext";
import { useScrollLock } from "../../app-shell/scrollLock";
import { useAppText } from "./appText";
import { useSheetDrag } from "./useSheetDrag";

// Open sheets, innermost last — Escape closes only the top one.
const openSheets: object[] = [];

interface BottomSheetProps {
  title: string;
  // Font Awesome class, e.g. "fa-solid fa-person-running".
  icon?: string;
  // How many the sheet lists, as a small pill beside the title.
  count?: number | string;
  // Something small in the header, just before the X (a link onwards).
  actions?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  // Pinned under the content — usually the confirm button.
  footer?: ReactNode;
  // Fill the whole screen on phones (long lists).
  fullScreen?: boolean;
  // Wider card on desktop, for full forms.
  wide?: boolean;
  className?: string;
  // Custom content in place of the handle and title row (it has no X, so the
  // footer needs a way out). `title` is then only the dialog's accessible name.
  hero?: ReactNode;
}

// A sheet that slides up from the bottom of the screen (a centred card on
// wider screens) — quicker to reach with a thumb than a modal mid-screen.
// Admin forms (SubmitButton / ModalActions) portal their Cancel/Save buttons
// into its footer, as they did in the old modal.
export function BottomSheet({
  title,
  icon,
  count,
  actions,
  onClose,
  children,
  footer,
  fullScreen = false,
  wide = false,
  className = "",
  hero,
}: BottomSheetProps) {
  const [footerSlot, setFooterSlot] = useState<HTMLElement | null>(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [heading, setHeading] = useState<{ title: string; subtitle?: string; icon?: string } | null>(null);
  const guardRef = useRef<((via: CloseVia) => boolean) | null>(null);
  const guardClose = useCallback((guard: ((via: CloseVia) => boolean) | null) => {
    guardRef.current = guard;
  }, []);

  const sheetRef = useRef<HTMLDivElement>(null);

  // False when it stays open: the content handled the close itself.
  const requestClose = useCallback((via: CloseVia = "back") => {
    if (closingRef.current) return true;
    if (guardRef.current?.(via)) return false;
    // Dragged earlier, its animations are off: the closing one is needed now
    // (closing by a drag turns it off again and slides from the finger).
    if (sheetRef.current) sheetRef.current.style.animation = "";
    closingRef.current = true;
    setClosing(true);
    setTimeout(() => {
      onCloseRef.current();
    }, 200);
    return true;
  }, []);

  useScrollLock();
  useSheetDrag(sheetRef, requestClose);

  useEffect(() => {
    const self = {};
    openSheets.push(self);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && openSheets.at(-1) === self && requestClose();
    document.addEventListener("keydown", onKey);
    return () => {
      openSheets.splice(openSheets.indexOf(self), 1);
      document.removeEventListener("keydown", onKey);
    };
  }, [requestClose]);

  // A step of the content's own may retitle the sheet (see setHeading).
  const tr = useAppText();
  const shownTitle = tr(heading?.title ?? title);
  const shownIcon = heading ? heading.icon : icon;

  return createPortal(
    <div className={`cricket-sheet-backdrop ${closing ? "is-closing" : ""}`.trim()} onClick={() => requestClose("back")}>
      <div
        ref={sheetRef}
        className={`cricket-sheet ${fullScreen ? "is-full" : ""} ${wide ? "is-wide" : ""} ${closing ? "is-closing" : ""} ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={shownTitle}
        onClick={(e) => e.stopPropagation()}
      >
        {hero}
        {!hero && <span className="cricket-sheet-handle" aria-hidden="true"></span>}
        {!hero && <header className="cricket-sheet-head">
          {shownIcon && (
            <span className="cricket-sheet-icon">
              <i className={shownIcon} aria-hidden="true"></i>
            </span>
          )}
          {heading?.subtitle ? (
            <div className="cricket-sheet-titles">
              <h2>{shownTitle}</h2>
              <small>{heading.subtitle}</small>
            </div>
          ) : (
            <h2>
              {shownTitle}
              {count !== undefined && <span className="cricket-sheet-count">{count}</span>}
            </h2>
          )}
          {actions}
          <button type="button" className="cricket-sheet-close" onClick={() => requestClose("close")} aria-label="Close">
            <i className="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </header>}
        <ModalContext.Provider value={{ footer: footerSlot, close: () => requestClose("back"), guardClose, setHeading }}>
          <div className="cricket-sheet-body">{children}</div>
        </ModalContext.Provider>
        {footer ? (
          <footer className="cricket-sheet-foot">{footer}</footer>
        ) : (
          // Empty until a form portals its actions in; hidden while empty.
          <footer className="cricket-sheet-foot cricket-sheet-slot" ref={setFooterSlot} />
        )}
      </div>
    </div>,
    document.body,
  );
}
