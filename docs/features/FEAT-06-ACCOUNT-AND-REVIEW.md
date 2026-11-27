# FEAT-06 — Account deletion, legal links, reviewer sign-in (store review)

**Added:** 2026-11-27 (session 14), at the user's request, to get v1 through App Store and Google
Play review. Not a tab. Backend: `docs/implementation/BACKEND-CHANGES.md` §18, prompt
`docs/prompts/BACKEND-LEGAL-AND-ACCOUNT-DELETION.md`.

## 1. What's in the app

| Where | What | Code |
| --- | --- | --- |
| Settings → Help & legal | **Support**, **Privacy Policy**, **Terms of Service**, each opening the website page in an in-app browser sheet | `src/app/(app)/settings.tsx`, `src/lib/open-link.ts`, `src/constants/links.ts` |
| Settings → Account | **Delete account**: two confirmations → `DELETE /api/v1/me` → local sign-out (cookie, query cache, drafts, push state) → "Account deleted" alert. A 409 (admin / SMS fallback account) shows the server's message | `src/api/account.api.ts` `useDeleteAccount` |
| Sign-in screen footer | "By continuing, you agree to our Terms of Service and Privacy Policy" (tappable). Replaced "Invite-only access…", which was untrue (PRM is self-serve) | `src/app/(auth)/sign-in.tsx` |
| Login form | **Reviewer bypass**: when the build has `EXPO_PUBLIC_REVIEW_EMAIL` + `EXPO_PUBLIC_REVIEW_LOGIN_SECRET` and that email is typed, **Login** calls `POST /api/reviewer-login`, stores the returned cookie the same way the magic-link deep link does, and refetches the session. No email step | `src/components/login/login-form.tsx`, `src/constants/env.ts` |

Web URLs (all public, readable signed out):

- Privacy: `https://www.ninjaprm.com.au/privacy`
- Terms: `https://www.ninjaprm.com.au/terms`
- Support: `https://www.ninjaprm.com.au/support`
- Delete account (web, for Google Play): `https://www.ninjaprm.com.au/account/delete`

## 2. Reviewer secret: where it lives

`EXPO_PUBLIC_REVIEW_EMAIL` and `EXPO_PUBLIC_REVIEW_LOGIN_SECRET` are both in `eas.json`
(preview + production), **at the user's request (2026-11-27)**, so they are in git. That adds
little exposure, because the secret is inlined into the JS bundle anyway. The secret must equal
`REVIEW_LOGIN_SECRET` on Vercel. The real gate is the server's `REVIEW_LOGIN_ENABLED`: **after
approval set it to `false`, rotate the secret on Vercel, and update `eas.json`.**

## 3. Build and submit

```
eas build --profile production --platform all
eas submit --profile production --platform ios       # ascAppId 6815115742 is in eas.json
eas submit --profile production --platform android   # first Play upload must be done by hand in Play Console
```

Test on the **exact** build you submit (TestFlight / Play internal testing), on a fresh install:
reviewer sign-in, every tab, Settings links, and Delete account on a throwaway account (not the
reviewer one).

## 4. App Store Connect

- **Privacy Policy URL** (App Information): `https://www.ninjaprm.com.au/privacy`
- **Support URL**: `https://www.ninjaprm.com.au/support` · **Marketing URL**: `https://www.ninjaprm.com.au`
- **Copyright**: `2026 Advice Ninja Pty Ltd`
- **Sign-in required**: yes. Username `reviewer@adviceninja.com.au`, password: leave blank or
  write "Not applicable – passwordless" if the form insists.
- **Highly regulated industry**: No.
- **App Privacy**: Data used to track you: none. Data linked to you, all for **App
  Functionality** only:
  - Contact Info: name, email address, phone number
  - User Content: emails or text messages, audio data, other user content
  - Identifiers: user ID, device ID (push token)
  - Not collected: location, contacts (device address book), health, financial info, browsing,
    search history, diagnostics, purchases (the app sells nothing).
- **Age rating**: answer as it is. No violence, gambling or mature themes. Messaging only reaches
  the user's own contacts by SMS; there's no chat between strangers.

### Review notes (paste into App Review Information → Notes)

```
WHAT THE APP IS
Ninja PRM is the mobile companion to Ninja PRM (www.ninjaprm.com.au), a personal relationship manager for professionals: contacts, follow-up tasks, call and meeting recordings with transcripts and summaries, and two-way business SMS. Accounts and subscriptions are created on our website; the app sells nothing and contains no purchase links.

SIGNING IN
Sign-in is passwordless (a one-time link is emailed), which a reviewer cannot receive, so we enabled a bypass for one address. On the sign-in screen enter reviewer@adviceninja.com.au and tap Login; you are signed in straight away with no password and no email. The account is pre-loaded with sample data and does not expire.

MAIN FEATURES (bottom tabs)
- Home: recording stats and recent recordings. The gear (top right) opens Settings.
- Messages: two-way SMS through the customer's CrazyTel business number. The review account has no CrazyTel number connected, so this tab explains how to connect one on the web. Sending real texts needs a paid CrazyTel line.
- Recordings: call and meeting recordings with audio playback, transcript, summary and action items.
- Contacts: search, create, edit, tag, and log interactions.
- Tasks: to-do list with due dates; tick to complete.
- Settings: theme, notifications, Support, Privacy Policy, Terms of Service, Sign out, Delete account.

ACCOUNT DELETION
Settings > Delete account. After two confirmations the account and all its data are deleted immediately on our server, any subscription is cancelled, and the user is signed out. No email or support contact needed. It is also available on the web at https://www.ninjaprm.com.au/account/delete.

AI
Recordings are transcribed and summarised on our server by Groq, Inc. This is disclosed in our privacy policy (section 4). The app itself sends nothing to any AI service.

EXTERNAL SERVICES
The app talks only to our API at https://www.ninjaprm.com.au (Advice Ninja Pty Ltd) and Expo's push service. It contains no analytics, advertising or tracking SDKs. It does not access the camera, microphone, photos, location or device contacts.
```

## 5. Google Play Console

- **Privacy policy**: `https://www.ninjaprm.com.au/privacy`
- **App access**: "All or some functionality is restricted" → add instructions: the same email and
  steps as the Apple notes "SIGNING IN".
- **Data safety**: collects name, email, phone number, messages (SMS), audio (recordings), other
  user-generated content, app interactions none, device IDs (push). Purpose: App functionality,
  Account management. Not shared with third parties for their own use. Encrypted in transit: yes.
  Users can request deletion: yes. **Delete account URL**:
  `https://www.ninjaprm.com.au/account/delete`.
- **Ads**: No. **Target audience**: 18+. **Content rating**: questionnaire, no restricted content.
- **Notifications** (Android 13+): the app asks for permission in context (push prompt card).

## 6. Known review risks (accepted)

- **"Star Wars" notification sounds** (5 "R2-D2" sounds, "Lightsaber On/Off", category label "Star
  Wars", `src/lib/push-sounds.ts`). They use Lucasfilm/Disney trademarks, and the audio may be
  copyrighted. That can trigger Apple 5.2 / Play IP rejections. **The user chose to keep them
  (2026-11-27).** If either store rejects on this, remove the `themed` category and its 7 files
  from `push-sounds.ts` and `app.json`. A phone set to one falls back to the default sound.
- **Messages empty for the reviewer**: explained in the notes. Seeding SMS was skipped on purpose
  so the reviewer can't send real texts.

## 7. Done criteria (device, on the submitted build)

- [ ] Reviewer email → Login signs straight in (both platforms).
- [ ] Sign-in footer links open Terms and Privacy in a sheet, and closing it returns to sign-in.
- [ ] Settings → Support / Privacy / Terms each open the right page.
- [ ] Delete account on a throwaway account: both confirmations, spinner, signed out to sign-in,
      "Account deleted" alert, confirmation email arrives, the same email can sign up fresh.
- [ ] Cancel at either confirmation does nothing.
- [ ] Settings → Sign out still works.
