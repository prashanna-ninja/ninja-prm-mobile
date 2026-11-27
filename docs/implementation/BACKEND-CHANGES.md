# Backend Changes Required (PRM web app)

Everything the **`ref/prm` Next.js repo** needs before the mobile app can do anything. This is
**Phase 0** of [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md).

> ⚠️ **Blocking question, needs an answer before Phase 0:** can we edit and redeploy the PRM web
> app? If it's frozen, the recordings feature **cannot be built** — there is no REST endpoint that
> lists recordings, and server actions can't be called from a native app. There is no client-side
> workaround.

Every change below is **additive**. The one exception is the plugin-order fix in §1, which touches
the shared auth config and must be re-tested on web.

---

## 1. Auth: make native clients first-class

**Why:** `ref/prm/src/auth.ts` has no `@better-auth/expo` plugin, so the server never emits the
`ninjaprm://?cookie=…` redirect a native magic-link sign-in depends on. Detail in
[../05-AUTH-DEEPLINK.md](../05-AUTH-DEEPLINK.md).

```bash
pnpm add @better-auth/expo
```

```diff
  // src/auth.ts
+ import { expo } from "@better-auth/expo";

    plugins: [
-     nextCookies(),
+     expo(),          // native clients + deep-link callbacks
      admin({ … }),
      magicLink({ … }),
+     nextCookies(),   // must be LAST
    ],
```

```bash
# server env
BETTER_AUTH_TRUSTED_ORIGINS=ninjaprm://
```

`trustedOrigins` already splits that env var, so **no code change is needed to trust the scheme** —
only the `expo()` plugin is code.

- [ ] `pnpm add @better-auth/expo`
- [ ] Add `expo()`, move `nextCookies()` last
- [ ] Set `BETTER_AUTH_TRUSTED_ORIGINS=ninjaprm://` on every environment we test against
- [ ] Confirm `RESEND_API_KEY` + a verified sender are live
- [ ] **Re-test web sign-in** (the plugin reorder touches it)

---

## 2. `GET /api/v1/recordings` — the unified list

**Why:** the entire feature. `getUnifiedRecordings()` is a server action; native can't call it.

`src/app/api/v1/recordings/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/api-auth";
import { getUnifiedRecordings } from "@/app/actions/recordings";
import { parseUnifiedRecordingsSearchParams } from "@/lib/recordings-search-params";

export async function GET(request: NextRequest) {
  const authResult = await requireApiAuth();
  if (authResult instanceof NextResponse) return authResult;

  const sp = request.nextUrl.searchParams;
  const parsed = parseUnifiedRecordingsSearchParams(Object.fromEntries(sp));
  const pageSize = Math.min(50, Math.max(1, Number(sp.get("pageSize") ?? 20)));

  const result = await getUnifiedRecordings({ ...parsed, pageSize });

  return NextResponse.json({
    ...result,
    items: result.items.map(({ href, ...item }) => ({
      ...item,
      occurredAt: item.occurredAt.toISOString(),   // Dates don't survive JSON
    })),
  });
}
```

**Reuse `getUnifiedRecordings` and `parseUnifiedRecordingsSearchParams` — do not reimplement the
merge.** Web and mobile must stay in lockstep; two copies of that logic will drift within a month.

### Four fields to add to the shared shape

Add these to `UnifiedRecordingItem` in `src/app/actions/recordings.ts` (the web list can ignore
them; the phone list needs them to avoid N round-trips):

| Field | How |
| ----- | --- |
| `durationSec: number \| null` | call: `durationSec`; plaud: `Math.round(durationMs/1000)`; granola/fieldy: from `startAt`/`endAt`, else null. Add the columns to each `select`. |
| `hasAudio: boolean` | `source === "call"` → true; `"plaud"` → true; else false |
| `hasTranscript: boolean` | `transcript != null` (fieldy: `content != null`). Select a boolean, **not** the transcript text — these are huge |
| `isNew: boolean` | `contacts.length === 0` (the unified list is already unarchived-only) |

⚠️ **Do not select `transcript` in the list query.** Transcripts are tens of KB each; twenty of
them is a multi-megabyte response over mobile data.

- [ ] Route created
- [ ] Four fields added to `UnifiedRecordingItem` + each `select`
- [ ] `href` stripped, dates ISO-serialised
- [ ] `pageSize` clamped (default 20, max 50)
- [ ] Verified: auth required, `search`, `source`, `sortBy`, `sortOrder`, `page` all work

---

## 3. `GET /api/v1/recordings/[source]/[id]` — detail

`src/app/api/v1/recordings/[source]/[id]/route.ts`. One handler, a switch on `source`, reusing
the existing per-source reads (`getCallRecording` and the equivalents in `actions/plaud.ts`,
`actions/granola.ts`, `actions/fieldy.ts`). Response shape:
[../04-BACKEND-REFERENCE.md](../04-BACKEND-REFERENCE.md) §3.

Non-negotiables:

- **Validate `source`** against `["call","plaud","granola","fieldy"]`; anything else → 400.
- **Scope every query by `userId`** and return **404** when the row isn't the caller's — never 403,
  which confirms the row exists.
- **Sanitise `actionItems` server-side** into a real `string[]`. It's `Json?` and callers keep
  having to defend against it; do it once, here.
- Put source-specific fields under `details`, so the client has one stable envelope.

- [ ] Route created, all four sources
- [ ] Invalid source → 400; someone else's id → 404
- [ ] `actionItems` always a `string[]`
- [ ] `contacts` normalised (calls: 0–1 from `contactId`; others: from the join table)

---

## 4. `GET /api/v1/recordings/[source]/[id]/audio`

Always `{ url, mimeType, expiresInSec }`. **The native player cannot send our session cookie**
([04](../04-BACKEND-REFERENCE.md) §4), so the URL must be independently playable for a window.

| Source | Work |
| ------ | ---- |
| `call` | None — wrap the existing `/api/v1/call-recordings/[id]/audio` (already a presigned S3 URL). Add `expiresInSec` from the presign TTL. |
| `plaud` | **Real work.** Today's route streams bytes behind the cookie. Return a URL to a short-lived signed proxy instead: `/api/v1/recordings/plaud/:id/audio/stream?exp=<ts>&sig=<hmac>`, verified without a session. The HMAC pattern already exists in `src/lib/webhook-secret.ts`. |
| `granola`, `fieldy` | `404 { "error": "This recording has no audio" }` |

**Alternative if the signed proxy is too much for now:** leave Plaud as-is and have the app
download the bytes through `apiFetch` into `expo-file-system`, then play the local file. Slower
(full download before playback) and the app owns cache eviction, but zero backend work. Either
way the **client contract stays `{ url, mimeType }`**, so this can change later without touching
the app.

- [ ] Route created
- [ ] `call` returns a presigned URL + TTL
- [ ] Plaud decision made and recorded in the log
- [ ] `granola`/`fieldy` return a clean 404 with that message
- [ ] Signed URL (if built) can't be replayed after `exp` and can't be forged

---

## 5. `GET /api/v1/recordings/stats` — the Home screen

**Why:** the app's Home tab is a stats + recent-activity dashboard. `/api/v1/dashboard` and
`actions/dashboard.ts` contain **no recording data whatsoever** (checked), so this is all new.

Shape: [../04-BACKEND-REFERENCE.md](../04-BACKEND-REFERENCE.md) §3.

`src/app/api/v1/recordings/stats/route.ts` — eight `count()`s plus one duration aggregate in a
single `Promise.all`:

```ts
const [callTotal, plaudTotal, granolaTotal, fieldyTotal,
       thisWeek, lastWeek, unassigned, durationAgg] = await Promise.all([ … ]);
```

Non-negotiables:

- **Use the same predicate as the unified list** (`archived: false`, plus `spam: false` for
  calls). If the stats and the list disagree, users notice immediately and stop trusting both.
- **Week boundaries in the user's timezone.** `User.timezone` and `src/lib/timezone.ts` already
  exist. Using UTC makes "this week" wrong for every Australian user before ~10am.
- `lastWeek` is the preceding 7-day window (for the trend arrow), not "the whole of last month".
- `unassigned` = unarchived **and** zero linked contacts — the same rule the web calls "New"
  (`components/recordings/new-recording-indicator.tsx`).
- `totalDurationSec`: calls sum `durationSec`; Plaud sums `durationMs / 1000`; Granola and Fieldy
  derive from `endAt - startAt` where both exist. Nulls count as 0, never as `NaN`.

- [ ] Route created
- [ ] Predicate matches `getUnifiedRecordings`
- [ ] Week windows computed in the user's timezone
- [ ] `totalDurationSec` is null-safe
- [ ] Verified: numbers add up against the same filters in the web UI

---

## 6. `GET /api/v1/recording-categories`

Thin wrapper over `getRecordingCategoriesWithStats()` → `[{ id, name, color, counts }]`.
Only needed if we ship the category filter; cheap enough to do alongside §2.

- [ ] Route created (or explicitly deferred)

---

## 7. Write endpoints

> **Status 2026-09-29: still none of these exist, and that is now a live blocker.**
>
> Verified by listing every non-GET handler under `src/app/api/v1` — all 54. Every `recordings`
> route is GET-only except `share` (POST), and `PATCH /contacts/[id]` has no recording field.
> So **the phone cannot assign a recording to a contact**, even though it now has both a
> Recordings list and a Contacts tab. The web does it through a server action, which native
> can't call.
>
> The `PUT .../contacts` row below is the one that matters. Paste-ready prompt:
> [../prompts/BACKEND-ASSIGN-RECORDING-CONTACT.md](../prompts/BACKEND-ASSIGN-RECORDING-CONTACT.md).

The original "v1 is read-only" decision is what deferred these. That held while v1 was
Recordings-only; it stopped holding when Contacts shipped on 2026-09-28.

| Method | Path | Wraps |
| ------ | ---- | ----- |
| `POST` | `/api/v1/recordings/:source/:id/archive` · `/unarchive` | `archiveCallRecording` and the per-source equivalents |
| `PUT` | `/api/v1/recordings/:source/:id/contacts` | `assignCallRecordingContact` / `setPlaudRecordingContacts` / `setGranolaMeetingContacts` / `setFieldyConversationContacts` |
| `PUT` | `/api/v1/recordings/:source/:id/category` | `setRecordingCategory` |

⚠️ **The four actions do not share a shape**, which is the real work in wrapping them:
`assignCallRecordingContact` takes ONE `contactId: string | null` and **throws** on failure (and
also resolves `categoryId`); the other three take `contactIds: string[]` and **return**
`{ success, error? }`. Pick one request body for all four and adapt inside the route, so the
client doesn't have to branch per source.

Note those actions call `revalidatePath(...)` for the web. That's harmless from an API route, but
it means a mobile write correctly busts the web cache too. Good — keep it.

---

## 8. Known performance caveat (log it, don't fix it blindly)

`getUnifiedRecordings` fetches up to `MAX_FETCH = 500` rows **per source**, merges them in memory,
sorts, and slices the requested page. Consequences:

- Deep pagination gets slower and **silently truncates past ~500 per source**.
- `sortBy: "title"` sorts only the fetched window, so it is not a true global title sort.

Fine for v1 (a phone user scrolls a few pages). If infinite scroll becomes a core habit, this
wants a proper cursor over a `UNION ALL` view. **Flag it; don't rewrite it as part of Phase 0.**

---

## 9. Testing before the app exists

You can validate the whole backend surface with `curl` and a browser session cookie:

```bash
# grab the cookie from a signed-in browser session, then:
curl -s "$BASE/api/v1/recordings?pageSize=5&source=call" -H "Cookie: $COOKIE" | jq
curl -s "$BASE/api/v1/recordings/stats"                   -H "Cookie: $COOKIE" | jq
curl -s "$BASE/api/v1/recordings/call/$ID"                -H "Cookie: $COOKIE" | jq
curl -s "$BASE/api/v1/recordings/call/$ID/audio"          -H "Cookie: $COOKIE" | jq
curl -s "$BASE/api/v1/recordings/granola/$ID/audio"       -H "Cookie: $COOKIE" -o /dev/null -w '%{http_code}\n'   # expect 404
curl -s "$BASE/api/v1/recordings/call/$ID"                                     -w '\n%{http_code}\n'             # expect 401
```

Do this **before** starting Phase 1. Debugging a new API through a new app on a physical device
is the slowest possible way to find a typo.

---

## 10. 🚨 `PATCH /api/v1/tasks/[id]` can lose a task's contact links

> **Status 2026-09-29: unfixed. Not reachable from the app** — but reachable from any other
> client, so it still wants fixing. Paste-ready prompt:
> [../prompts/BACKEND-TASK-PATCH-FIX.md](../prompts/BACKEND-TASK-PATCH-FIX.md).

In `src/app/api/v1/tasks/[id]/route.ts`, when the body has `contactIds`:

1. `prisma.taskContact.deleteMany({ where: { taskId } })` runs **first** (line ~138);
2. `dueAt` is only parsed afterwards, inside the `updateData` builder, which **throws**
   "Invalid due date provided" on a bad value (line ~163);
3. nothing is wrapped in a transaction, and the catch returns a 500.

So `PATCH { contactIds: [...], dueAt: "not-a-date" }` deletes every link and then fails —
the task keeps its old title/date but has **no contacts**, and the client is told the save
failed. The same happens if `task.update` itself throws for any other reason.

**Fix:** validate the whole body up front (including `dueAt` → 400, not 500), then run the
`deleteMany` and `task.update` inside one `prisma.$transaction`.

**Why the app is safe today:** it only ever sends a `dueAt` it built itself
(`dueAtForDay` in `src/lib/tasks.ts`), and only sends `contactIds` when the set actually
changed (`toUpdateTaskInput`). The status tick sends `{ status }` alone.

---

## 11. Messages (CrazyTel SMS) — no REST surface

> **Status 2026-10-18: not started; prompt written, awaiting confirmation.**
> [../prompts/BACKEND-SMS-API.md](../prompts/BACKEND-SMS-API.md).

The web's Messages page (`/dashboard/messages`) is entirely server actions
(`actions/sms.ts`, `actions/contact-comms.ts`); there is no `/api/v1/sms*` route. Ten thin
wrappers are needed (setup, threads list with filter/paging, thread messages, mark read, send,
start thread, link to contact, check, sync, and a contact's texts). CrazyTel setup
(`actions/crazytel.ts`) stays web-only and needs nothing.

⚠️ `../ninja_prm` is behind `ref/prm` and doesn't contain the SMS module yet — pull before running.

**Update 2026-10-18:** all 10 routes written in `../ninja_prm` on `feat/sms-api` (uncommitted,
typechecks). Reviewed against the contract — matches, with three differences the app now follows:
a failed send stores nothing (502); `thread` can be `null`; `unreadTotal` counts threads.

**Open — performance:** `GET /sms/threads/:id/messages` calls `getSmsThreads()` (the whole inbox)
on every request just to return one row as `thread`. The app polls that route, so the app now
rations it (focused only, 15s live / 60s quiet — FEAT-04 §2), which cuts the load but not the
per-request cost. **Proper fix:** build that one thread's row with a query scoped to its own
conversations instead of `getSmsThreads().find()`.

---

## 12. Push notifications — live

> **Status 2026-10-30: built, deployed, working on Android** (ninja_prm PR #9). iOS not yet
> checked on a device. Open follow-ups from the backend's own report: no sweep for stranded
> outbox rows (add `drainPushOutbox()` to the hourly cron), and the tasks push doesn't check
> subscription access the way the digest email does.
>
> Original status 2026-10-27: prompt written, nothing built.
> [../prompts/BACKEND-PUSH.md](../prompts/BACKEND-PUSH.md) — the prompt, plus the account / env
> setup (QStash and the APNs key reused from Ninja CRM; Firebase Android app, FCM key and EAS
> credentials new for PRM).

A port of Ninja CRM's push pipeline (outbox table → QStash → worker route → Expo → receipts).
The one structural change: the PRM has no Notification table, so `push_delivery` carries its own
title/body/data. Two producers: an incoming text (hooked into `recordSmsMessage`, the choke point
both the webhook and the sync use, only for texts under 10 minutes old so a history import can't
spray the phone) and an 8am tasks summary from the existing hourly cron.

---

## 13. SMS thread feed — latest page + changes-only polling (requested 2026-10-30)

**Prompt:** [`docs/prompts/BACKEND-SMS-FEED.md`](../prompts/BACKEND-SMS-FEED.md). **Status 2026-11-27:
live** (merged to `main` as PR #10, bd9147c). **The app doesn't use it yet**: the app side below is
still to do. Earlier note: Before
deploying: confirm the index went in with `db push` (an index missing only makes it slower, it
can't break anything) and run the prompt's "Verify" timings against a preview deploy.

`GET …/threads/[threadId]/messages` returns the whole conversation (≤1,000 rows; 157 KB on the
biggest thread) on every 10s poll, re-resolves the session three times, and builds the whole inbox
via `getSmsThreads()` for one row. New, separate endpoint so shipped builds keep working:
`GET /api/v1/sms/threads/[threadId]/feed` — `limit` (+`includeThread=1`) to open, `before` to page
older, `changedSince=<cursor>` to poll (by `updatedAt`, 5s overlap, app merges by id; `reset` on
>200 changes). Additive index `SmsMessage(conversationId, updatedAt)`.

**App side (after deploy):** `useSmsThreadMessages` switches to the feed — feature-detect with a
404 fallback to the old route; merge Changes results by id; load older on scroll to the top.

---

## 14. Per-device notification sound (requested 2026-11-01)

**Status:** **live** (user confirmed the sounds work). `docs/prompts/BACKEND-PUSH-SOUND.md` → `ninja_prm`
branch `push-sound` (off `main`, independent of `fast-message`).

The user wants one selectable notification sound for all pushes, mainly for iOS. A closed app
can't choose the sound, so the push has to carry it: iOS reads `sound: "<id>.wav"` (bundled file),
Android 8+ reads only the channel, so `channelId: "sound_<id>"` (one channel per sound, created by
the app). Backend changes:

- `PushToken.sound String?` (null = today's `"default"`/`"default"`). `db push` = one `ADD COLUMN`.
- Allowlist `src/lib/push/sounds.ts` ↔ app `src/lib/push-sounds.ts` (16 ids, `classic_*` /
  `themed_*`). Android raw resources only allow `[a-z0-9_]`, hence snake_case ids/filenames.
- `PATCH /push/preferences` accepts `sound` (absent = unchanged, `null` = reset); `register`
  accepts it too but never wipes it when absent.
- Worker builds `sound`/`channelId` from the row via `pushSoundFields()`; unknown ids fall back
  to default.

Old builds are safe: they never send `sound`, so they stay on the default. ⚠️ The `themed_*`
sounds (R2-D2, lightsaber) are Lucasfilm's — **internal builds only** (user's decision
2026-11-01); remove them from both allowlists before any store build.

---

## 15. CrazyTel numbers shared by several PRM accounts (requested 2026-11-04)

**Status:** **merged to `main`** (PR #12, acba833). Still to verify after deploy: all three
accounts get SMS pushes instantly. `docs/prompts/BACKEND-SMS-SHARED-NUMBERS.md` →
`ninja_prm` branch `sms-shared-numbers` (off `main`). No schema change. No app change.

**Symptom:** pushes for texts arrived ~10 min late (when the app was opened) or not at all, for
more than one user. The Integrations page showed ⚠ "forwards to an outdated link" on every number,
and it came back ~15 min after "Receive on all".

**Cause (from the code; not yet confirmed with production data):** three PRM accounts are
connected to the same CrazyTel account (570365). Each connection has its own webhook token, but
`registerSmsWebhook` keeps only one route to this app per number, and the hourly self-heal
(`ensureSmsWebhooks`) re-takes it for any connection with Receive on. So the accounts take the
numbers from each other: the current owner gets texts instantly, and the others only via the
15-minute sync / `/sms/check`, so their pushes are late, or skipped past `FRESH_TEXT_MS` (10 min).
The SMS ingestion code is unchanged since 2026-10-16. Push / feed / sound didn't cause it.

**Fix ("Fix 2"):** one route per number; the webhook stores each inbound text for every
connection with the same non-null `accountCode` that has the number enabled (each logs its own
delivery event and pushes per user); "on" / self-heal / Receive-on accept any sibling's URL;
every unregister path hands the route to a sibling that wants Receive instead of removing it.
No-sibling and legacy behaviour must be identical to today.

**Rejected:** "Fix 1" (one route per account): it only works if CrazyTel calls every route on a
number, which is unverified, and stale routes would build up.

**Also noticed:** `resolvePublicOrigin` probes for an apex→www redirect per instance, hourly, with
a 4s timeout. A failed probe falls back to raw `APP_URL`, so the expected URL could differ between
instances. Out of scope here; the prompt asks the backend session to report it.

---

## 16. Custom relationship types in `/api/v1` (requested 2026-11-16)

**Status:** **live** (deployed 2026-11-16, `ninja_prm` branch `api-relationship-labels`, reviewed
OK). Prompt: `docs/prompts/BACKEND-RELATIONSHIP-LABELS.md`.

**Why:** a0265c6 added custom relationship types on the web (`RelationshipLabel`, nullable
`Contact.relationshipType`, `relationshipLabelId`, `resolveRelationship`), but only through
server actions. The v1 contacts routes still treat relationship as a required built-in enum, so
the app can't see or pick custom types, and a PATCH of `relationshipType` on a contact with a
label leaves the label set (both set; the web keeps showing the label).

**Ask:** contacts list/detail/POST/PATCH return `relationshipLabel { id, name } | null` and
resolve `relationshipType` + `relationshipLabelId` together via `resolveRelationship` (same as the
web actions; null = none, not OTHER); list filter takes `none` / `label:<id>`; new
`GET/POST /api/v1/relationship-labels`. No schema change.

**App side:** done 2026-11-16: null-safe badge, None option, label picker (list + create) in
the contact form, `none` / custom types in the list filter (FEAT-02 §2 Relationship).

---

## 17. Open a conversation whose texts are all on turned-off numbers (requested 2026-11-20)

**Status:** **merged to `main`** (PR #14, fe78837; reviewed OK 2026-11-20, commit ebc02bc). Not
yet verified on a device. Prompt: `docs/prompts/BACKEND-HIDDEN-LINE-THREADS.md`.

**Why:** a client couldn't text a contact from the app: the thread opened with no composer.
`GET /api/v1/sms/threads/:id/messages` returned `thread: null`, because the inbox only lists a
conversation that has a text on a synced number or no texts at all, and this one held 3 old texts
on a number the user has turned off (confirmed read-only in production, 2026-11-20). The web
has the same bug ("Could not open conversation" on **+**). It's caused by the account's data, not
the phone: another account with that number turned on works.

**Ask:** when a thread is opened by id (messages route, feed `includeThread`, web selection),
return its row even if every text is on a turned-off number, replying from the default synced
line. The inbox list and search don't change. No schema change.

**App side:** nothing to change. The composer appears once `thread` comes back. The app could
show the composer even when `thread` is null as a fallback, but that wasn't done because the
backend fix covers the app and the web.

**Not done (web only, optional):** reloading the browser, or Back/Forward, onto one of these
threads leaves the web's conversation pane empty (the page only shows threads from the inbox
list on load). A few lines in `messages-page-client.tsx` using `getSmsThreadRow`. Not requested.

## 18. Privacy Policy, Terms, account deletion, reviewer login (requested 2026-11-27)

**Status:** **built on `feat/legal-and-deletion` in `../ninja_prm`, reviewed OK 2026-11-27, not yet deployed.** Reviewer account seeded (`reviewer@adviceninja.com.au`, no SMS seeded). Prompt: `docs/prompts/BACKEND-LEGAL-AND-ACCOUNT-DELETION.md`.

**Why:** App Store / Play review. The web footer and sign-in screen link "Privacy" and "Terms" to
`/about`; there's no deletion endpoint; sign-in is magic-link only, so a reviewer can't get in.

**Ask:** public `/privacy`, `/terms`, `/support` (full text in the prompt, Advice Ninja Pty Ltd,
ABN 18 645 405 438, Level 3, 54 Jephson Street, Toowong QLD 4066); `deleteUserAccount()` (cancel
Stripe, revoke Google, delete rows via cascades, purge R2, confirmation email; refuses
ADMIN/PLATFORM_ADMIN and `SMS_DEFAULT_USER_ID`); `DELETE /api/v1/me`; public
`/account/delete` + `/account/deleted`; `POST /api/reviewer-login` copied from Ninja CRM; a seed
script for `reviewer@adviceninja.com.au`.

**App side (after it ships):** Settings rows for Privacy, Terms and Delete account; reviewer
bypass on the login form; Terms/Privacy links on sign-in. Needs a new build.
