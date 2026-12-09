package in.runmitra.app;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugin, registered before the bridge starts.
        registerPlugin(AppWindowPlugin.class);
        registerPlugin(ContactPickerPlugin.class);
        super.onCreate(savedInstanceState);
        keepPageClearOfSystemBars();
        hidePageScrollbars();
    }

    // The page's own scroll bar is drawn by the web view, not the page, so
    // the CSS that hides scrollbars on phones (crickverse.css) can't reach it.
    private void hidePageScrollbars() {
        View webView = getBridge().getWebView();
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        // Pulling past the top or end of a page would stretch the whole web
        // view (Android 12+), fixed navbar and bottom tabs with it. The page's
        // own pull-to-refresh (PullToRefresh.tsx) doesn't need it.
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
    }

    // Every page sits between the status bar and the navigation buttons, and
    // above the keyboard: the web view's parent is padded by them, so no
    // screen draws under the bars whatever its CSS. The parent's background
    // shows in those strips (AppWindowPlugin colours it). Capacitor's own
    // handling is off (capacitor.config.ts: SystemBars.insetsHandling).
    private void keepPageClearOfSystemBars() {
        View frame = (View) getBridge().getWebView().getParent();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // With 3-button navigation Android lays a dark see-through scrim
            // over that strip unless the app colours it itself, as this one does.
            getWindow().setNavigationBarContrastEnforced(false);
        }
        int bars = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
        ViewCompat.setOnApplyWindowInsetsListener(frame, (view, insets) -> {
            Insets barInsets = insets.getInsets(bars);
            boolean keyboard = insets.isVisible(WindowInsetsCompat.Type.ime());
            int bottom = keyboard ? insets.getInsets(WindowInsetsCompat.Type.ime()).bottom : barInsets.bottom;
            view.setPadding(barInsets.left, barInsets.top, barInsets.right, bottom);
            // Passed on as 0 rather than CONSUMED, as Capacitor does: CONSUMED
            // stops the web view updating its safe-area values
            // (https://issues.chromium.org/issues/461332423).
            return new WindowInsetsCompat.Builder(insets).setInsets(bars, Insets.NONE).build();
        });
    }
}
