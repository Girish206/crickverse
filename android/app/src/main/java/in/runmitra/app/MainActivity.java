package in.runmitra.app;

import android.content.Intent;
import android.content.IntentSender;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugins, registered before the bridge starts.
        registerPlugin(AppWindowPlugin.class);
        registerPlugin(ContactPickerPlugin.class);
        registerPlugin(SpeechPlugin.class);
        registerPlugin(ScoreWindowPlugin.class);
        super.onCreate(savedInstanceState);
        keepPageClearOfSystemBars();
        hidePageScrollbars();
    }

    // A pinned score floats over other apps when the person leaves the app
    // (ScoreWindowPlugin) — but not when the app itself opens a screen (the
    // share sheet, the camera, contacts, a link, a Play update), which Android
    // also counts as leaving. Set as it opens one, cleared on coming back.
    private boolean openingOwnScreen;

    @Override
    public void startActivityForResult(Intent intent, int requestCode, Bundle options) {
        openingOwnScreen = true;
        try {
            super.startActivityForResult(intent, requestCode, options);
        } catch (RuntimeException e) {
            openingOwnScreen = false;
            throw e;
        }
    }

    @Override
    public void startIntentSenderForResult(
        IntentSender intent,
        int requestCode,
        Intent fillInIntent,
        int flagsMask,
        int flagsValues,
        int extraFlags,
        Bundle options
    ) throws IntentSender.SendIntentException {
        openingOwnScreen = true;
        try {
            super.startIntentSenderForResult(intent, requestCode, fillInIntent, flagsMask, flagsValues, extraFlags, options);
        } catch (IntentSender.SendIntentException | RuntimeException e) {
            openingOwnScreen = false;
            throw e;
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        openingOwnScreen = false;
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        ScoreWindowPlugin scoreWindow = scoreWindow();
        if (!openingOwnScreen && scoreWindow != null) scoreWindow.leaving(this);
    }

    @Override
    public void onPictureInPictureModeChanged(boolean floating, Configuration newConfig) {
        super.onPictureInPictureModeChanged(floating, newConfig);
        // Closed with the window's ✕, not opened back up: the app is left stopped.
        boolean closed = !floating && getLifecycle().getCurrentState() == Lifecycle.State.CREATED;
        ScoreWindowPlugin scoreWindow = scoreWindow();
        if (scoreWindow != null) scoreWindow.changed(floating, closed);
    }

    private ScoreWindowPlugin scoreWindow() {
        if (getBridge() == null) return null;
        PluginHandle handle = getBridge().getPlugin("ScoreWindow");
        return handle != null ? (ScoreWindowPlugin) handle.getInstance() : null;
    }

    // The page's own scroll bar is drawn by the web view, not the page, so
    // the CSS that hides scrollbars on phones (crickverse.css) can't reach it.
    private void hidePageScrollbars() {
        View webView = getBridge().getWebView();
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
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
