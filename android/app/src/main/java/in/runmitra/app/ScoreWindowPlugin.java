package in.runmitra.app;

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Rational;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// "Pin live score" outside the app (src/admin/cricket/matches/floatingScore.ts):
// while a score is pinned, leaving the app shrinks it into a small window
// that floats over other apps (Android's picture-in-picture), and the page
// shows only the score card in it. The web view keeps running there, so the
// score keeps following the match. MainActivity calls in when the person
// leaves the app and when the window opens or closes.
@CapacitorPlugin(name = "ScoreWindow")
public class ScoreWindowPlugin extends Plugin {

    // The card's shape (320 × 160 in the page).
    private static final Rational SHAPE = new Rational(2, 1);

    private volatile boolean floats;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", supported());
        call.resolve(result);
    }

    // { on }: whether leaving the app now floats the score.
    @PluginMethod
    public void setFloating(PluginCall call) {
        floats = Boolean.TRUE.equals(call.getBoolean("on", false)) && supported();
        call.resolve();
    }

    // Android 8+, on phones that offer it (not some low-memory ones).
    private boolean supported() {
        return (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
        );
    }

    // The person is leaving the app (home, recents, another app).
    void leaving(Activity activity) {
        if (!floats || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        PictureInPictureParams.Builder params = new PictureInPictureParams.Builder().setAspectRatio(SHAPE);
        // A card, not a video: cross-fade into the window rather than stretch.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) params.setSeamlessResizeEnabled(false);
        try {
            activity.enterPictureInPictureMode(params.build());
        } catch (IllegalStateException | IllegalArgumentException e) {
            // Turned off for this app in the phone's settings: it just goes to the background.
        }
    }

    // The window opened, or closed: back to the full app, or closed with its
    // ✕ (closed), which unpins the score as the card's own ✕ does.
    void changed(boolean floating, boolean closed) {
        if (closed) floats = false;
        JSObject event = new JSObject();
        event.put("floating", floating);
        event.put("closed", closed);
        notifyListeners("change", event, true);
    }
}
