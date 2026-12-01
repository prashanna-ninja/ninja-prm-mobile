import { ExtensionStorage } from "@bacons/apple-targets";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { API_BASE_URL } from "@/constants/env";
import { authClient } from "@/lib/auth-client";

/**
 * Bridge to the iOS Tasks widget (targets/widget, docs/features/FEAT-07-WIDGETS.md).
 *
 * The widget fetches tasks itself, straight from the API, so it stays fresh
 * when the app is closed and can tick tasks off from the lock screen. To do
 * that it needs two things from the app:
 *
 * 1. The session cookie, mirrored into a keychain group only our app and our
 *    widget can read. The auth client's own copy is left untouched.
 * 2. The API base URL (dev builds may point somewhere other than production).
 *
 * Every value here has a twin in targets/widget/Shared.swift.
 * No-ops on Android and anywhere the native module isn't linked.
 */

export const TASKS_WIDGET_KIND = "TasksWidget";

const APP_GROUP = "group.com.adviceninja.ninjaprm";
const KEYCHAIN_KEY = "cookie";
const KEYCHAIN_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainService: "ninjaprm.widget",
  accessGroup: "VRZZL5VA62.com.adviceninja.ninjaprm.shared",
  // The widget refreshes while the phone is locked. THIS_DEVICE_ONLY keeps the
  // cookie out of backups restored onto another phone.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

const isIOS = Platform.OS === "ios";
const storage = isIOS ? new ExtensionStorage(APP_GROUP) : null;

/** Ask iOS to redraw the widget (it refetches). Cheap; safe to call often. */
export function reloadTasksWidget(): void {
  if (!isIOS) return;
  try {
    ExtensionStorage.reloadWidget(TASKS_WIDGET_KIND);
  } catch {
    // Native module missing (e.g. an old dev build): nothing to reload.
  }
}

/** Signed in: hand the widget the current cookie + API URL, then redraw. */
export async function syncTasksWidget(): Promise<void> {
  if (!isIOS) return;
  const cookie = authClient.getCookie();
  if (!cookie) return clearTasksWidget();
  try {
    storage?.set("apiBaseUrl", API_BASE_URL);
    await SecureStore.setItemAsync(KEYCHAIN_KEY, cookie, KEYCHAIN_OPTIONS);
  } catch (err) {
    // A build without the keychain-sharing entitlement throws here. The app
    // itself is unaffected; the widget just shows "sign in".
    if (__DEV__) console.warn("[widget] sync failed", err);
  }
  reloadTasksWidget();
}

/** Signed out / account deleted: the widget must not keep showing tasks. */
export async function clearTasksWidget(): Promise<void> {
  if (!isIOS) return;
  try {
    await SecureStore.deleteItemAsync(KEYCHAIN_KEY, KEYCHAIN_OPTIONS);
    storage?.remove("widget.snapshot");
    storage?.remove("widget.done");
  } catch (err) {
    if (__DEV__) console.warn("[widget] clear failed", err);
  }
  reloadTasksWidget();
}
