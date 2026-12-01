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

## 4–5. Store submission

Moved to **`docs/APP-STORE-SUBMISSION.md`**, the full guide for both stores: metadata, review
notes, App Privacy, Data safety, age and content rating, screenshots, and what to do if rejected.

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
