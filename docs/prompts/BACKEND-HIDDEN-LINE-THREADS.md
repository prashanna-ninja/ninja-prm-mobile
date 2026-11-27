# Backend prompt — opening a conversation whose texts are all on turned-off numbers

> Paste everything below the line into a Claude Code session opened in `../ninja_prm`.
> Written 2026-11-20 from a read of `main` at d302f4b. BACKEND-CHANGES §17.

---

## The problem

A user can't text a contact whose only past texts were sent or received on numbers the user has
**turned off** (or removed) in CrazyTel settings.

- **App:** "New message" or a contact's "Text" opens the thread, but there's no composer. The app
  draws it only when `GET /api/v1/sms/threads/:id/messages` returns a `thread`, and that's `null`.
- **Web:** pressing **+** shows the toast "Could not open conversation" (`openNewThread` in
  `src/components/sms/messages-page-client.tsx` can't find the thread in the refreshed inbox).

**Real case (production, read-only check on 2026-11-20).** One user has 5 of their 19 CrazyTel
numbers turned on. Their conversation with one contact holds 3 OUTBOUND texts from October 2025,
all with the `lineKey` of a number that's turned off for them. Another user, with the same
contact and the same 3 texts but that number turned on, can text the contact normally.

**Why.** `startSmsThread` (`src/app/actions/sms.ts`) finds the **existing** conversation and
returns its id. But both inbox builders in `src/lib/sms/thread-data.ts` keep a conversation only
if it has a text on a synced number, **or** it has no texts at all:

- `loadSmsThreads`: `OR: [{ id: { in: latestByConv.keys() } }, { messages: { none: {} } }]`
- `loadThreadRow`: `.filter((c) => latestByConv.has(c.id) || !hasMessages.has(c.id))`

A conversation whose texts are **all** on turned-off numbers fails both tests, so:
- the messages route's `(await getSmsThreads()).find(...)` gives `thread: null`;
- the feed route's `includeThread` gives `thread: null` (via `loadThreadRow`);
- the web's `threads.find(...)` finds nothing.

## The fix

**When a conversation is opened directly** (by id: app thread screen, feed, web selection after
**+** or `?phone=`), return its row even if every text in it is on a turned-off number, and
reply from the user's **default** synced number.

**The inbox list does not change.** These conversations stay out of `getSmsThreads()` and search.
That user has 14 numbers turned off on purpose; listing those conversations would undo that. Once
the user sends a text from a synced number, the conversation has a synced message and joins the
inbox through the normal rule.

## Ground rules

- Branch: `git switch main && git pull && git switch -c sms-open-hidden-threads`. Stop and say so
  if the working tree isn't clean.
- **No schema change, no `db push`, no data migration.**
- Don't commit, push or deploy.
- **Read the files named below before changing them.** If anything here doesn't match the code,
  stop and tell me instead of improvising.
- **Don't change** what the inbox lists, what search finds, which messages a thread shows (texts
  on turned-off numbers stay hidden), the send path, or the webhook/sync code.

## Changes

### 1. `src/lib/sms/thread-data.ts`: a "directly opened" row

Give `loadThreadRow` a way to keep conversations whose texts are all on turned-off numbers, e.g.
an option `{ includeHidden: true }` (name it as you like). With it on:

- A conversation with no synced text and **some** texts is kept, the same way a conversation
  with no texts at all is kept today. (Conversations with synced texts behave exactly as now.)
- For such a row: `lastMessagePreview: null`, `lastDirection: null`, `unreadCount: 0`,
  `lineKeys: []`, `lastMessageAt` = the conversation's own `lastMessageAt` (what
  `assembleThreads` already falls back to).
- `replyLineKey` must be the user's **default** synced line, not the conversation's turned-off
  `lineKey`. `assembleThreads` already falls back to `keys[0]`, and that **is** the default line
  (`linesFromConnection` sorts the default first, `src/lib/sms/config.ts:37`). So a kept hidden
  row gets the right reply line with no change there. (Corrected 2026-11-20; an earlier version
  wrongly asked to change this fallback.)
- If a contact thread has several conversations, a mix of visible and hidden ones, the visible
  ones still decide the reply line and preview, as now. The hidden ones may add their phone to
  `phones`, or be left out. Pick one and say which.

Without the option, `loadThreadRow` behaves exactly as today.

### 2. `GET /api/v1/sms/threads/[threadId]/messages`

`thread` must come from the directly-opened row (step 1), not `getSmsThreads().find(...)`.
Suggested: resolve the account once (as the feed route does with `getSmsAccount`), get the
conversations with `getThreadConversations`, then `loadThreadMessages` + `loadThreadRow(...,
{ includeHidden: true })`. That also stops this route building the whole inbox on every poll.
Same response shape, same errors (unknown id → 404 via `SmsError`).

### 3. `GET /api/v1/sms/threads/[threadId]/feed`

`includeThread=1` uses the directly-opened row too (`loadThreadFeed` → `loadThreadRow` with the
option on).

### 4. Web: `src/components/sms/messages-page-client.tsx`

The web must be able to select a thread that isn't in the inbox list:

- Add a server action that returns one directly-opened row by thread id (in
  `src/app/actions/sms.ts`, resolving the account from the session like the others, calling
  `loadThreadRow` with the option).
- In `openNewThread` and the `initialPhone` effect: if the started thread isn't in the refreshed
  list, fetch its row with that action and show it (selected, with the composer) instead of
  "Could not open conversation".
- Keep the selected row visible while it's selected, so the 15-second inbox refresh
  (`refreshThreads`) doesn't drop it and blank the conversation pane. The `?phone=` path has the
  same bug without a toast: it selects an id that isn't in the list, so the pane stays empty. When the user selects something else, it can
  go away.
- Everything else on the page stays as it is.

## Verify

1. `npx tsc --noEmit` is clean. Run the existing tests, if any.
2. Walk through, in your report, what each of these returns for `thread` (messages route **and**
   feed `includeThread=1`), and what the inbox lists:
   - a conversation with texts on a synced number → unchanged;
   - a brand-new conversation with no texts → unchanged;
   - **a conversation whose texts are all on a turned-off number** → a row, `replyLineKey` = the
     default synced line, `lastMessagePreview: null`, `unreadCount: 0`; **not** in the inbox;
     its messages list still empty;
   - a contact thread with one visible and one hidden conversation → the visible one decides.
3. Then sending a text in that thread (app: `POST /api/v1/sms/send` with `to: thread.replyPhone`,
   `lineKey: thread.replyLineKey`) stores it on the default line, and the conversation then
   appears in the inbox normally.
4. Web: **+** → that contact's number opens the conversation with a composer; it's still there
   after a refresh while selected.

## Report back

1. A diff summary, per file.
2. The walk-through from Verify 2 to 4.
3. Your choice on hidden conversations in a mixed contact thread.
4. Any assumption above that didn't match the code.
