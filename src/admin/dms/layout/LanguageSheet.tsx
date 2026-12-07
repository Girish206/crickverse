import { BottomSheet } from "../../cricket/BottomSheet";
import { LANGS } from "../../cricket/i18n";
import { setScorerPref, useScorerPrefs } from "../../cricket/matches/scorerPrefs";

// The app's language (shared with the scoring pad and spoken calls). Opened
// from the account menu (Navbar) and from the phone menu drawer (Sidebar).
export const LanguageSheet = ({ onClose }: { onClose: () => void }) => {
    const { lang } = useScorerPrefs();
    return (
        <BottomSheet title="Language" icon="fa-solid fa-language" onClose={onClose}>
            <p className="cricket-sheet-context">
                For the menus and tabs, the scoring pad and the spoken calls. Everything else stays in English for now.
            </p>
            <div className="cricket-settings-list">
                {LANGS.map((l) => (
                    <button
                        key={l.value}
                        type="button"
                        className="cricket-settings-item"
                        role="radio"
                        aria-checked={lang === l.value}
                        onClick={() => {
                            setScorerPref("lang", l.value);
                            onClose();
                        }}
                    >
                        <span>{l.label}</span>
                        {lang === l.value && <i className="fa-solid fa-check" aria-hidden="true"></i>}
                    </button>
                ))}
            </div>
        </BottomSheet>
    );
};
