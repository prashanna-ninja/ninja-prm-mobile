import { router } from "expo-router";

import { isViewingThread } from "@/lib/viewing-thread";

/**
 * ⚠️ CONTRACT — the `data` object the backend puts on every Expo message
 * (docs/prompts/BACKEND-PUSH.md, "Payload contract"). Read when a
 * notification is tapped.
 *
 * Unlike the CRM there's no notification row to mirror, so the payload names
 * its destination directly: a thread id is the whole address of a
 * conversation, and nothing has to be parsed back out of the title.
 */
export type PushData =
  | { type: "sms"; threadId: string }
  | { type: "tasks_due" }
  | { type: "test" };

/** Untrusted input — validate rather than cast. */
export function parsePushData(raw: unknown): PushData | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  switch (data.type) {
    case "sms":
      return typeof data.threadId === "string" && data.threadId.trim()
        ? { type: "sms", threadId: data.threadId }
        : null;
    case "tasks_due":
      return { type: "tasks_due" };
    case "test":
      return { type: "test" };
    default:
      return null;
  }
}

/** Where a tapped notification leads. A test push just opens the app. */
export function openPushTarget(data: PushData) {
  switch (data.type) {
    case "sms":
      // Already reading it: pushing again would stack a second copy of the
      // same thread, and Back would then seem to go back twice.
      if (isViewingThread(data.threadId)) return;
      // ⚠️ `withAnchor`: if the Messages tab hasn't been opened yet this run
      // (the usual case: the app opens on Home), a plain push builds its
      // stack with ONLY the thread. `initialRouteName` in the layout is
      // ignored unless asked for, so there's no inbox to go back to.
      router.push(
        { pathname: "/messages/[threadId]", params: { threadId: data.threadId } },
        { withAnchor: true },
      );
      return;
    case "tasks_due":
      router.push("/tasks");
      return;
    case "test":
      return;
  }
}
