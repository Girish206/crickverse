import { Capacitor, registerPlugin } from "@capacitor/core";

// Picking a player's number from the phone's contacts (Add players sheets,
// and every add-by-mobile box: AddPlayerByMobile).
// In the app: the phone's own contact picker
// (android/app/src/main/java/in/runmitra/app/ContactPickerPlugin.java), which
// needs no contacts permission. In a browser: the Contact Picker API, which
// Chrome on Android has (most desktop browsers don't, so the button hides).

export type PickedContact = { name: string; number: string };

const ContactPicker = registerPlugin<{ pick(): Promise<{ name?: string; number?: string }> }>("ContactPicker");

type BrowserContacts = {
  select(
    properties: ("name" | "tel")[],
    options?: { multiple?: boolean },
  ): Promise<{ name?: string[]; tel?: string[] }[]>;
};
const browserContacts = () => (navigator as Navigator & { contacts?: BrowserContacts }).contacts;

// An app from before the plugin (the web part updates on its own, the APK
// doesn't) reports it missing, so the button hides there too.
const inApp = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("ContactPicker");

export const canPickContact = () => inApp() || (!Capacitor.isNativePlatform() && !!browserContacts()?.select);

// The chosen contact, or null when the picker was closed without one.
export async function pickContact(): Promise<PickedContact | null> {
  if (inApp()) {
    const { name, number } = await ContactPicker.pick();
    return number ? { name: name?.trim() ?? "", number } : null;
  }
  const [contact] = (await browserContacts()?.select(["name", "tel"], { multiple: false })) ?? [];
  const number = contact?.tel?.find(Boolean);
  return number ? { name: contact?.name?.find(Boolean)?.trim() ?? "", number } : null;
}
