import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";

/**
 * Open one of our web pages (privacy, terms, support, account deletion) in an
 * in-app browser sheet, so the user lands back in the app when they close
 * it. Falls back to the system browser if the sheet can't open.
 */
export async function openWebPage(url: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(url, {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
      controlsColor: "#ff8900",
    });
  } catch {
    await Linking.openURL(url).catch(() => {});
  }
}
