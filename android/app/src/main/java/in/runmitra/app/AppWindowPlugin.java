package in.runmitra.app;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// The colour behind the status bar and the navigation buttons: the web
// view's parent, which MainActivity pads by them. The page sets it from its
// theme-color (src/app-shell/nativeShell.ts). (The window's own background
// didn't always redraw when changed, so it's this view's.)
@CapacitorPlugin(name = "AppWindow")
public class AppWindowPlugin extends Plugin {

    @PluginMethod
    public void setBackgroundColor(PluginCall call) {
        String color = call.getString("color", "");
        int parsed;
        try {
            parsed = Color.parseColor(color);
        } catch (IllegalArgumentException e) {
            call.reject("Not a colour: " + color);
            return;
        }
        getActivity().runOnUiThread(() -> {
            View frame = (View) getBridge().getWebView().getParent();
            frame.setBackgroundColor(parsed);
            call.resolve();
        });
    }

    // Two colours: the top half for the status bar's strip, the bottom half for
    // the navigation buttons' (the web view covers everything between).
    @PluginMethod
    public void setBarColors(PluginCall call) {
        int top;
        int bottom;
        try {
            top = Color.parseColor(call.getString("top", ""));
            bottom = Color.parseColor(call.getString("bottom", ""));
        } catch (IllegalArgumentException e) {
            call.reject("Not a colour");
            return;
        }
        getActivity().runOnUiThread(() -> {
            View frame = (View) getBridge().getWebView().getParent();
            frame.setBackground(new SplitColor(top, bottom));
            call.resolve();
        });
    }

    private static final class SplitColor extends Drawable {
        private final Paint top = new Paint();
        private final Paint bottom = new Paint();

        SplitColor(int topColor, int bottomColor) {
            top.setColor(topColor);
            bottom.setColor(bottomColor);
        }

        @Override
        public void draw(Canvas canvas) {
            Rect b = getBounds();
            int middle = b.centerY();
            canvas.drawRect(b.left, b.top, b.right, middle, top);
            canvas.drawRect(b.left, middle, b.right, b.bottom, bottom);
        }

        @Override
        public void setAlpha(int alpha) {}

        @Override
        public void setColorFilter(ColorFilter colorFilter) {}

        @Override
        public int getOpacity() {
            return PixelFormat.OPAQUE;
        }
    }

    // Keeps the screen on while the app is showing (src/hooks/useKeepScreenAwake.ts).
    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) {
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            call.resolve();
        });
    }
}
