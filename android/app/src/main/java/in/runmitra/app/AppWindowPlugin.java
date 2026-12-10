package in.runmitra.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;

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

    // Two colours: the top one for the status bar's strip only, the bottom one
    // for the rest, down through the navigation buttons' strip. The web view
    // normally covers everything between, but coming back to the app (from
    // WhatsApp, say) it shows nothing for a moment while it redraws, and this
    // shows through: split down the middle, that was half red, half black.
    // Now it reads as a blank page under the status bar.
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
            frame.setBackground(new SplitColor(frame, top, bottom));
            call.resolve();
        });
    }

    private static final class SplitColor extends Drawable {
        private final View frame;
        private final Paint top = new Paint();
        private final Paint bottom = new Paint();

        SplitColor(View frame, int topColor, int bottomColor) {
            this.frame = frame;
            top.setColor(topColor);
            bottom.setColor(bottomColor);
        }

        @Override
        public void draw(Canvas canvas) {
            Rect b = getBounds();
            // MainActivity pads the frame by the status bar's height.
            int strip = Math.min(b.top + frame.getPaddingTop(), b.bottom);
            canvas.drawRect(b.left, b.top, b.right, strip, top);
            canvas.drawRect(b.left, strip, b.right, b.bottom, bottom);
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

    // "Download" on a picture (share cards, award banners, trophy labels):
    // saves it to the phone's Pictures/RunMitra, where the gallery shows it.
    // Android 10 and up only, which needs no storage permission; older phones
    // are rejected and the page shares the picture instead.
    @PluginMethod
    public void saveImage(PluginCall call) {
        String data = call.getString("data");
        String fileName = call.getString("fileName", "runmitra.png");
        String mimeType = call.getString("mimeType", "image/png");
        if (data == null) {
            call.reject("No picture");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.unavailable("Saving pictures needs Android 10");
            return;
        }
        new Thread(() -> {
            ContentResolver resolver = getContext().getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
            values.put(MediaStore.Images.Media.MIME_TYPE, mimeType);
            values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/RunMitra");
            values.put(MediaStore.Images.Media.IS_PENDING, 1);
            Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                call.reject("Couldn't save the picture");
                return;
            }
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new java.io.IOException("No output stream");
                out.write(Base64.decode(data, Base64.DEFAULT));
            } catch (Exception e) {
                resolver.delete(uri, null, null);
                call.reject("Couldn't save the picture", e);
                return;
            }
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            resolver.update(uri, values, null, null);
            JSObject result = new JSObject();
            result.put("uri", uri.toString());
            call.resolve(result);
        }).start();
    }
}
