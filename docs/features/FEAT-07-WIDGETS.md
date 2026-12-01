# FEAT-07: iOS Tasks widget (lock screen + home screen)

**Added:** 2026-12-01 (session 15), at the user's request. Not a tab. iOS only for now; Android
later. Branch `feat/widgets`. Ship it **after** v1 is approved (1.1), so the review build is
unchanged.

## 1. What it does

| Size | Shows |
| --- | --- |
| Lock screen, rectangular | "3 due today" + the next 2 tasks, each with a tap-to-complete circle |
| Lock screen, circular | The due-today count |
| Lock screen, inline (above the clock) | "3 due · Call George…" |
| Home screen, small | Header + 3 tasks |
| Home screen, medium | Header + 4 tasks with due labels (Overdue / Today / Tomorrow / date); tapping a title opens that task |

"Due today" means open and due today or overdue. When nothing is due, it lists the next upcoming
(then undated) open tasks under "Up next". Tapping anywhere else opens the Tasks tab
(`ninjaprm://tasks`).

**Tap the circle** → the task is struck through and marked DONE on the server. It stays visible,
struck through, for 30 minutes, and tapping it again within that time unticks it. If the call
fails, it comes back unticked. When the phone is locked, iOS asks for Face ID first.

## 2. How it works

```
App (RN)                                   Widget extension (Swift, targets/widget)
────────                                   ────────────────────────────────────────
sign-in / foreground→background           TasksProvider.getTimeline
  syncTasksWidget()                          reads cookie (shared keychain)
   ├ cookie → keychain group                 GET /api/v1/tasks?status=OPEN&dueBefore=<tomorrow>
   │  VRZZL5VA62.com.adviceninja.             (fallback: next upcoming)
   │  ninjaprm.shared                        caches snapshot in App Group
   ├ API base URL → App Group               ToggleTaskIntent (circle tap, iOS 17)
   └ reloadWidget("TasksWidget")             PATCH /api/v1/tasks/:id {status}
task mutation → reloadTasksWidget()
sign-out / delete → clearTasksWidget()
```

- The widget calls the API **itself**, so it stays current when the app is closed: iOS refreshes
  it about every 15 min (a budget, not a promise), at midnight, and whenever the app asks.
- The cookie is a **copy**. Better Auth's own keychain item is untouched; the app's default
  keychain group is listed first in `keychain-access-groups`, so existing items keep working.
- Signed out (no cookie, or a 401): the widget clears its cache and shows "Open the app and sign
  in". A failed session load (offline) does not clear it.

| File | Role |
| --- | --- |
| `targets/widget/expo-target.config.js` | Target config for `@bacons/apple-targets` (bundle id `.widget`, iOS 17, entitlements) |
| `targets/widget/Shared.swift` | App Group / keychain constants, cookie read, snapshot cache, recently-ticked store |
| `targets/widget/TasksAPI.swift` | List + PATCH, same headers as `apiFetch` (no cookie jar) |
| `targets/widget/TasksWidget.swift` | Timeline provider + all the views |
| `targets/widget/ToggleTaskIntent.swift` | The circle's App Intent |
| `src/lib/tasks-widget.ts` | `syncTasksWidget` / `clearTasksWidget` / `reloadTasksWidget` |
| `src/hooks/use-tasks-widget-sync.ts` | Calls them on session change and app → background |
| `app.json` | `ios.appleTeamId`, App Group + keychain-sharing entitlements, plugin |

**Constants that must match** (`Shared.swift` ↔ `tasks-widget.ts` ↔ `app.json`): App Group
`group.com.adviceninja.ninjaprm`, keychain group `VRZZL5VA62.com.adviceninja.ninjaprm.shared`,
keychain service `ninjaprm.widget` (expo-secure-store adds `:no-auth`), widget kind `TasksWidget`.

## 3. Build and test

Windows can't compile Swift, so every round is an EAS build:

```
eas build --profile development --platform ios
```

**Version:** `app.json` is `1.1.0` on this branch (1.0.0 is the review build). The widget copies
the app's version and EAS build number at prebuild (`syncMarketingVersions` in apple-targets), so
only `app.json` ever needs bumping.

The first build asks EAS to register the `com.adviceninja.ninjaprm.widget` App ID and the App
Group, and makes provisioning profiles for both targets. Answer yes. Swift errors show up in the
EAS build log ("Run fastlane" step).

On the phone: install, sign in, open and close the app once (that hands over the cookie), then
long-press the lock screen → Customize → Lock Screen → add **Ninja PRM → Tasks**.

## 4. Done criteria (device)

- [ ] All five sizes can be added and show real tasks.
- [ ] Circle on the lock screen strikes the task through (after Face ID if locked), and it's DONE
      in the app and on the web.
- [ ] Tapping a struck task within 30 min unticks it.
- [ ] Completing / adding a task in the app updates the widget within seconds.
- [ ] Editing a task on the web shows up within ~15 min (faster once §5 lands).
- [ ] Sign out → widget shows "sign in"; signing in as someone else shows their tasks only.
- [ ] Airplane mode → widget keeps the last list.
- [ ] Medium widget: tapping a title opens that task; tapping elsewhere opens Tasks.

## 5. Next: instant updates via push (needs backend; not started)

Web edits currently reach the widget on iOS's ~15 min cycle. To make them near instant: the
backend sends a **silent push** (Expo, `_contentAvailable: true`, no alert) to the user's devices
on task create / update / complete / delete. The app wakes in the background
(`expo-notifications` background task + `enableBackgroundRemoteNotifications`) and calls
`reloadTasksWidget()`. iOS throttles silent pushes and drops them for force-quit apps, so the
15 min refresh stays as the safety net. This is cross-repo work: it gets a
`BACKEND-CHANGES.md` section and the user's OK first.

## 6. Open questions to settle on device

- Whether iOS 17 runs the circle `Button` on **lock screen** widgets (it does on home screen /
  StandBy). If it doesn't, the lock screen tap opens the app instead. Nothing else changes.
- Interactive buttons need iOS 17; the widget target is set to 17.0, so on iOS 16 the widget
  simply isn't offered.
