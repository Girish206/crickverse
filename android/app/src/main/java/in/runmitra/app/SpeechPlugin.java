package in.runmitra.app;

import android.speech.tts.TextToSpeech;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

// "Read balls aloud" in the app (src/admin/cricket/matches/speech.ts). The
// app's web view has no speechSynthesis, which the website uses, so the
// phone's own text-to-speech says it instead. Started on first use; a call
// made while it starts is said once it's ready.
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    private TextToSpeech tts;
    private boolean ready;
    // The latest call made before the engine was ready, said when it is.
    private String[] pending;

    // Starts the engine, so the first ball's call isn't held up by it.
    @PluginMethod
    public void prepare(PluginCall call) {
        getBridge().executeOnMainThread(this::start);
        call.resolve();
    }

    // { text, lang, englishText }: said in lang's voice if the phone has one,
    // else englishText in English. Cuts off whatever is being said.
    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        String lang = call.getString("lang", "en-IN");
        String englishText = call.getString("englishText", text);
        getBridge().executeOnMainThread(() -> {
            if (ready) say(text, lang, englishText);
            else {
                pending = new String[] { text, lang, englishText };
                start();
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            pending = null;
            if (ready) tts.stop();
        });
        call.resolve();
    }

    private void start() {
        if (tts != null) return;
        tts = new TextToSpeech(getContext(), (status) -> {
            if (status != TextToSpeech.SUCCESS) {
                // No engine on this phone (or it failed): let a later call try again.
                if (tts != null) tts.shutdown();
                tts = null;
                pending = null;
                return;
            }
            ready = true;
            tts.setSpeechRate(1.05f);
            if (pending != null) say(pending[0], pending[1], pending[2]);
            pending = null;
        });
    }

    private void say(String text, String lang, String englishText) {
        if (text.isEmpty()) return;
        Locale locale = Locale.forLanguageTag(lang);
        // A voice for the language, with its data on the phone (a Kannada
        // sentence read by an English voice is gibberish).
        boolean hasVoice = tts.isLanguageAvailable(locale) >= TextToSpeech.LANG_AVAILABLE;
        if (!hasVoice) {
            locale = Locale.forLanguageTag("en-IN");
            text = englishText;
        }
        if (tts.setLanguage(locale) < TextToSpeech.LANG_AVAILABLE) tts.setLanguage(Locale.ENGLISH);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "ball");
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) tts.shutdown();
        tts = null;
        ready = false;
    }
}
