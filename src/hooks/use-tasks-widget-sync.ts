import { useEffect } from "react";
import { AppState } from "react-native";

import { clearTasksWidget, syncTasksWidget } from "@/lib/tasks-widget";

/**
 * Keeps the iOS Tasks widget signed in as the app's user
 * (docs/features/FEAT-07-WIDGETS.md).
 *
 * - Session resolves to a user → mirror the cookie, redraw.
 * - Server says there's no session → clear the widget.
 * - App goes to the background → mirror again (Better Auth may have refreshed
 *   the cookie) and redraw, so the lock screen is current when the user locks.
 *
 * A failed session load (offline) is NOT treated as signed out, or a launch
 * without signal would sign the widget out.
 *
 * Call once, in the root navigator.
 */
export function useTasksWidgetSync(
  userId: string | undefined,
  isPending: boolean,
  error: unknown,
) {
  useEffect(() => {
    if (isPending) return;
    if (userId) void syncTasksWidget();
    else if (!error) void clearTasksWidget();
  }, [userId, isPending, error]);

  useEffect(() => {
    if (!userId) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") void syncTasksWidget();
    });
    return () => sub.remove();
  }, [userId]);
}
