import { Capacitor, registerPlugin } from "@capacitor/core";
import { LANGS, type Lang } from "../i18n";

// "Read balls aloud". In a browser: speechSynthesis. In the app: the phone's
// own text-to-speech (android/app/src/main/java/in/runmitra/app/SpeechPlugin.java),
// as the app's web view has no speechSynthesis.

const Speech = registerPlugin<{
  prepare(): Promise<void>;
  speak(options: { text: string; lang: string; englishText: string }): Promise<void>;
}>("Speech");

// An app from before the plugin (the web part updates on its own, the APK
// doesn't) reports it missing, and can't speak until it's updated.
const inApp = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Speech");
const inBrowser = () => !Capacitor.isNativePlatform() && typeof window !== "undefined" && "speechSynthesis" in window;

export const canSpeak = () => inApp() || inBrowser();

// Why it can't, for the setting's line.
export const cannotSpeakReason = () =>
  Capacitor.isNativePlatform() ? "Update the app from the Play Store to hear the balls" : "This browser can't speak";

// On the tap that turns it on. Browsers only speak after a tap, so something
// is said now and the next ball's call isn't the first and silently dropped;
// the app starts its engine so the first call isn't held up.
export function primeSpeech() {
  if (inApp()) void Speech.prepare().catch(() => undefined);
  else if (inBrowser()) window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
}

// Says it in the language's voice if the phone has one, else in English (a
// Kannada sentence read by an English voice is gibberish). A new call cuts
// off the last one rather than queueing behind it.
export function speak(text: string, englishText: string, lang: Lang) {
  const code = LANGS.find((l) => l.value === lang)!.speech;
  if (inApp()) {
    void Speech.speak({ text, lang: code, englishText }).catch(() => undefined);
    return;
  }
  if (!inBrowser()) return;
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(code.slice(0, 2)));
  const utterance = new SpeechSynthesisUtterance(voice || lang === "en" ? text : englishText);
  utterance.lang = voice ? voice.lang : "en-IN";
  if (voice) utterance.voice = voice;
  utterance.rate = 1.05;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}
