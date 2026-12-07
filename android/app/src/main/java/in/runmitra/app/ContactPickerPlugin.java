package in.runmitra.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

// "Pick from contacts" on the Add players sheets
// (src/admin/cricket/contactPicker.ts). Opens the phone's own contact picker
// for one phone number: the person chooses, and the app is handed only that
// contact, so no contacts permission is asked for and nothing else is read.
@CapacitorPlugin(name = "ContactPicker")
public class ContactPickerPlugin extends Plugin {

    @PluginMethod
    public void pick(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
        try {
            startActivityForResult(call, intent, "picked");
        } catch (ActivityNotFoundException e) {
            call.reject("This phone has no contacts app to pick from");
        }
    }

    // Resolves { name, number }, or {} when the picker was closed.
    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getData() != null ? result.getData().getData() : null;
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.resolve(new JSObject());
            return;
        }
        String[] columns = {
            ContactsContract.CommonDataKinds.Phone.NUMBER,
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
        };
        try (Cursor cursor = getContext().getContentResolver().query(uri, columns, null, null, null)) {
            JSObject picked = new JSObject();
            if (cursor != null && cursor.moveToFirst()) {
                picked.put("number", cursor.getString(0));
                picked.put("name", cursor.getString(1));
            }
            call.resolve(picked);
        } catch (Exception e) {
            call.reject("Couldn't read that contact");
        }
    }
}
