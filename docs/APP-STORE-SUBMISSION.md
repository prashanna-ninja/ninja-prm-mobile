# Ninja PRM — App Store & Google Play submission guide

**Written 2026-11-27 (session 14).** Everything needed to get **Ninja PRM 1.0.0** reviewed on both
stores, in the order you do it. Copy is ready to paste: no placeholders.

It builds on what got the sibling app **Ninja CRM** approved
(`ref/ninja-crm-mobile/docs/APP-STORE-REVIEW-NOTES.md`, `apple-review-reply.txt`,
`RELEASE-1.1.0-CHECKLIST.md`), corrected for PRM's facts. The two products differ in ways that matter:

|                  | Ninja CRM (approved)                             | Ninja PRM (this app)                                                          |
| ---------------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| Who signs up     | Organisations provision staff; no public sign-up | **Self-serve**: anyone signs up on the web, 15-day trial, Stripe subscription |
| Account deletion | `mailto:` request, argued as data-controller     | **Real in-app deletion** (`DELETE /api/v1/me`), immediate                     |
| Domain           | ninjacrm.com.au                                  | **www.ninjaprm.com.au**                                                       |
| AI               | none                                             | **Groq** transcribes and summarises recordings (server side)                  |

Background: `docs/features/FEAT-06-ACCOUNT-AND-REVIEW.md` (what the app does for review) and
`docs/implementation/BACKEND-CHANGES.md` §18 (backend).

---

## Fixed facts (used everywhere below)

| Thing                    | Value                                                                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| App name                 | **Ninja PRM**                                                                                   |
| Bundle id / package      | `com.adviceninja.ninjaprm`                                                                      |
| Version                  | `1.0.0` (`app.json`); build numbers come from EAS (`appVersionSource: remote`, `autoIncrement`) |
| App Store Connect app id | `6815115742` (in `eas.json`)                                                                    |
| Seller / developer       | **Advice Ninja Pty Ltd**, ABN 18 645 405 438                                                    |
| Address                  | Level 3, 54 Jephson Street, Toowong QLD 4066, Australia                                         |
| Website / marketing URL  | `https://www.ninjaprm.com.au`                                                                   |
| Privacy Policy           | `https://www.ninjaprm.com.au/privacy`                                                           |
| Terms of Service         | `https://www.ninjaprm.com.au/terms`                                                             |
| Support URL              | `https://www.ninjaprm.com.au/support`                                                           |
| Account deletion (web)   | `https://www.ninjaprm.com.au/account/delete`                                                    |
| Support email            | `support@ninjaprm.com.au`                                                                       |
| Reviewer sign-in         | `reviewer@adviceninja.com.au`, no password (bypass)                                             |
| Copyright                | `2026 Advice Ninja Pty Ltd`                                                                     |

---

## Part 1. Before you build (both platforms)

### 1.1 Backend: must be true while review is open

- [x] Legal pages live and public. Checked 2026-11-27: all five URLs return 200 signed out.
- [x] `POST /api/reviewer-login` returns a session in production. Checked 2026-11-27.
- [x] Reviewer account seeded: 10 contacts, 8 tasks, 6 recordings. Checked through the API 2026-11-27.
- [ ] `REVIEW_LOGIN_ENABLED=true` **stays on** until both stores approve. Turning it off breaks
      review mid-way, even for the build already submitted.
- [ ] `privacy@ninjaprm.com.au` and `support@ninjaprm.com.au` **receive mail**. Send each a
      test. Reviewers do write to the support address.
- [ ] Don't delete, rename or re-seed the reviewer account during review.

### 1.2 App

- [ ] All session-14 work is **committed and pushed**. EAS uploads your project, and Ninja CRM
      learned the hard way that an uncommitted change can ship a different build from the one you
      tested (ITMS-90062 on its 1.0.1).
- [ ] `eas.json` preview/production contain `EXPO_PUBLIC_REVIEW_EMAIL` and
      `EXPO_PUBLIC_REVIEW_LOGIN_SECRET` (they do), matching Vercel's `REVIEW_EMAIL` /
      `REVIEW_LOGIN_SECRET`.
- [ ] `npx tsc --noEmit` is clean. **Don't run `npm run lint`** (it installs ESLint and rewrites
      `package-lock.json`).
- [ ] Optional but recommended: tag the commit you build, `git tag v1.0.0 && git push origin v1.0.0`,
      so "what did we ship?" always has an answer.

### 1.3 Build

```
eas build --profile production --platform all
```

- **iOS**: check the push key first, `eas credentials -p ios` → Push Notifications key present.
- **Android**: produces an `.aab` (`buildType: app-bundle`). `google-services.json` is in the repo
  root for FCM.

### 1.4 Device test the exact build you submit

iOS through **TestFlight**, Android through **Play internal testing**, on a **fresh install**:

- [ ] Sign-in screen: Terms and Privacy links open, and closing them returns to sign-in.
- [ ] Type `reviewer@adviceninja.com.au` → **Login** → straight to Home, no email step.
- [ ] Every tab loads with data: Home, Recordings (play audio; transcript/summary show), Contacts
      (open one, log an interaction), Tasks (tick one done, untick it).
- [ ] Messages shows "SMS isn't set up" for the reviewer. Expected; the notes explain it.
- [ ] Settings: theme toggle, notifications toggle (accept the OS prompt), Support / Privacy /
      Terms open, Sign out works.
- [ ] **Delete account on a throwaway account** (not the reviewer): two confirmations → signed out
      → "Account deleted" → confirmation email arrives.
- [ ] Older untested items: FEAT-02 §2, FEAT-04 §5, FEAT-05 §4.

### 1.5 Screenshots (make once, use for both stores)

Take them from the **reviewer account**, which holds only seeded, fictional data. **Never real
client data**; a real client name in a screenshot forced Ninja CRM's 1.0.1 release.

Suggested five, in this order (the first three are what most people see):

1. Home: stats and recent recordings
2. Recording detail: summary and action items, player visible
3. Contacts list, or a contact's detail
4. Tasks with a mix of due today, overdue and done
5. Settings or a thread screen (a thread only if you take it on an account with SMS, using
   fictional numbers)

| Store       | Required size                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Apple       | **6.9" iPhone: 1320 × 2868** (or 1290 × 2796) portrait, 3–10 images. iPad isn't needed (`supportsTablet: false`).               |
| Google Play | **Phone: 2–8 images**, 9:16, at least 1080 × 1920. Plus **feature graphic 1024 × 500** and **app icon 512 × 512** (32-bit PNG). |

---

## Part 2. Apple: App Store Connect

### 2.1 App Information

| Field              | Value                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| Name               | `Ninja PRM`                                                                                               |
| Subtitle           | `Calls, contacts & follow-ups`                                                                            |
| Primary category   | **Business**                                                                                              |
| Secondary category | **Productivity**                                                                                          |
| Content rights     | "Does not contain, show or access third-party content" → **No**. Everything shown is the user's own data. |
| Privacy Policy URL | `https://www.ninjaprm.com.au/privacy`                                                                     |
| License agreement  | Apple standard EULA. Our Terms (§13) already include Apple's required terms if you'd rather use Custom.   |

### 2.2 Pricing and availability

- Price: **Free**. No in-app purchases.
- Availability: Australia at minimum. All countries is fine; the app behaves the same everywhere.

### 2.3 Version 1.0.0: store listing

**Promotional text** (170 max):

```
Every call and meeting summarised, every follow-up on time. Recordings, transcripts, contacts, tasks and two-way SMS from your Ninja PRM account, in your pocket.
```

**Description:**

```
Ninja PRM is the mobile companion to Ninja PRM, the personal relationship manager for professionals who live on the phone and in meetings.

Your calls and meetings become searchable notes. Your contacts, follow-ups and client texts stay with you between appointments.

RECORDINGS
• Every call and meeting recording in one list: phone calls, Plaud, Granola and Fieldy
• Play the audio, read the transcript, and see the summary and action items
• Search across all of them; filter by source
• Email a transcript to someone, or save the audio

CONTACTS
• Search and browse everyone you deal with
• Add and edit contacts: several phone numbers, tags and relationship types
• Log a call, meeting or note against a contact in seconds
• See each contact's recordings, tasks and history in one place

TASKS
• Your to-do list, with due dates, priorities and overdue at a glance
• Create a task for a contact; tick it off when it's done

MESSAGES
• Two-way SMS through your business CrazyTel number
• Conversations with your contacts, unread counts and drafts that wait for you

NOTIFICATIONS
• New texts the moment they arrive
• A morning summary of the tasks due today
• Choose which notifications you get, and the sound

Ninja PRM requires a Ninja PRM account. Create one and manage your subscription at www.ninjaprm.com.au. SMS requires a CrazyTel business number connected in Ninja PRM on the web.

Privacy Policy: https://www.ninjaprm.com.au/privacy
Terms of Service: https://www.ninjaprm.com.au/terms
```

> ⚠️ Apple 3.1.3(b): the description may say an account is needed and where it is managed, but
> must not push people to buy outside the app. Don't add "subscribe at…", prices or "free trial"
> wording, either here or in the app.

**Keywords** (100 max; this is 96):

```
prm,crm,relationship,transcript,meeting notes,call summary,sms,texting,follow up,tasks,reminders
```

Don't add other companies' names (Plaud, Granola, CrazyTel) as keywords. That's a 2.3.7 rejection.
Mentioning them in the description, where they describe a real integration, is fine.

| Field           | Value                                                                    |
| --------------- | ------------------------------------------------------------------------ |
| Support URL     | `https://www.ninjaprm.com.au/support`                                    |
| Marketing URL   | `https://www.ninjaprm.com.au`                                            |
| Copyright       | `2026 Advice Ninja Pty Ltd`                                              |
| Version release | **Manually release this version** (you choose the moment after approval) |

### 2.4 App Review Information

| Field            | Value                                                                             |
| ---------------- | --------------------------------------------------------------------------------- |
| Sign-in required | **Yes**                                                                           |
| User name        | `reviewer@adviceninja.com.au`                                                     |
| Password         | `Not applicable – passwordless sign-in, see notes` (the field may insist on text) |
| Contact          | your name, phone, `support@ninjaprm.com.au`                                       |

**Notes** (paste as is):

```
WHAT THE APP IS
Ninja PRM is the mobile companion to Ninja PRM (www.ninjaprm.com.au), a personal relationship manager for professionals: call and meeting recordings with transcripts and summaries, contacts, follow-up tasks, and two-way business SMS. Accounts and subscriptions are created and managed on our website. The app sells nothing and contains no purchase links or pricing.

SIGNING IN
Sign-in is passwordless: normally a one-time link is emailed, which a reviewer cannot receive, so we enabled a bypass for one address. On the sign-in screen enter reviewer@adviceninja.com.au and tap Login. You are signed in straight away, with no password and no email step. The account is pre-loaded with sample data, does not expire, and is not rate-limited.

MAIN FEATURES (bottom tabs)
- Home: recording stats and recent recordings. The gear icon (top right) opens Settings.
- Messages: two-way SMS through the customer's own CrazyTel business number. The review account has no CrazyTel number connected, so this tab explains how to connect one on the web. Sending texts needs a paid CrazyTel line, so we did not connect one to the review account.
- Recordings: call and meeting recordings with audio playback, transcript, summary and action items. Tap any recording.
- Contacts: search, create, edit, tag, and log interactions. Tap a contact for details.
- Tasks: to-do list with due dates. Tap the circle to complete a task, + to add one.
- Settings: theme, notifications, Support, Privacy Policy, Terms of Service, Sign out, Delete account.

ACCOUNT DELETION
Settings > Delete account. After two confirmations the account and all of its data are deleted immediately on our server, any subscription is cancelled, and the user is signed out. No email or support contact is needed. It is also available on the web at https://www.ninjaprm.com.au/account/delete.

BACKGROUND AUDIO
The app declares background audio only so a recording keeps playing when the screen locks or the user switches apps. It never records audio and does not request microphone access.

AI
Recordings are transcribed and summarised on our server by Groq, Inc. This is disclosed in our privacy policy, section 4. The app itself sends nothing to any AI service.

EXTERNAL SERVICES
The app talks only to our own API at https://www.ninjaprm.com.au (Advice Ninja Pty Ltd) and to Expo's push notification service. It contains no analytics, advertising or tracking SDKs, and does not access the camera, microphone, photos, location or the device's contacts.
```

### 2.5 App Privacy (the "nutrition label")

**Do you or your third-party partners collect data from this app?** Yes.
**Is any data used to track the user?** **No**, for every type.

Declare these. For each one: **Linked to the user: Yes**, **Used for tracking: No**, purpose
**App Functionality** only:

| Category     | Type                    | Why                                                |
| ------------ | ----------------------- | -------------------------------------------------- |
| Contact Info | Name                    | Account profile                                    |
| Contact Info | Email Address           | Account and sign-in                                |
| Contact Info | Phone Number            | Phone numbers on contacts the user stores, and SMS |
| User Content | Emails or Text Messages | SMS conversations                                  |
| User Content | Audio Data              | Call and meeting recordings                        |
| User Content | Other User Content      | Contacts, notes, interactions, tasks, transcripts  |
| Identifiers  | User ID                 | Account id                                         |
| Identifiers  | Device ID               | Push notification token                            |

**Do not declare:**

- **Contacts**: in Apple's terms that means the _device address book_, which the app never reads.
  (Ninja CRM's checklist makes the same point.)
- **Purchases**: the app sells nothing.
- Location, Health, Financial Info, Browsing or Search History, Diagnostics, Usage Data: not
  collected. There are no analytics or crash SDKs.

Apple cross-checks this against the privacy policy. The policy (§2, §6) lists the same things.

### 2.6 Age rating

Answer the questionnaire as it is. There's no violence, sexual content, gambling, drugs, horror or
medical content, and no unrestricted web browsing.

- **User-generated content shared publicly / with strangers**: No.
- **Messaging and chat**: the app sends SMS only to the user's own contacts. If the form asks
  about messaging generally, answer **Yes**. It only raises the rating, which costs a business app
  nothing; answering No and being contradicted by the reviewer is worse.
- **Made for kids**: No.

### 2.7 Review questions Apple may send (from Ninja CRM's Q3–Q7)

Apple sometimes replies with a list of follow-up questions. Ready answers:

**Q: What does the app do, who is it for, what problem does it solve?**

> Ninja PRM is used by independent professionals and small teams, such as advisers, brokers,
> consultants and agents, who run their client relationships on Ninja PRM's web app. Away from the
> desk they can't look up a contact, see what was agreed on the last call, or remember a
> follow-up. The app puts their recordings with transcripts and summaries, their contacts, their
> task list and their client texts on the phone, so a follow-up is captured when it's promised and
> acted on when it's due.

**Q: Setup, credentials, sample data?**

> No setup is needed. Sign in with reviewer@adviceninja.com.au: enter it and tap Login, with no
> password and no email. The account is pre-loaded with fictional contacts, tasks and recordings.

**Q: External services?**

> The app talks only to our API at https://www.ninjaprm.com.au (Advice Ninja Pty Ltd), hosted on
> Vercel, and to Expo for push notifications (then Apple Push Notification service). Server side
> we use Stripe for web subscriptions, Resend for sign-in email, Cloudflare R2 for audio storage,
> Groq for transcription and summaries, Upstash for job scheduling, and CrazyTel for SMS. All are
> listed in our privacy policy. The app embeds no third-party SDKs for analytics, advertising or
> tracking.

**Q: Regional differences?**

> None. The app works the same in every region, in English. It's built for Australia, which shows
> in phone-number formatting and dd/mm/yyyy dates, but no feature is region-locked.

**Q: Regulated industry / third-party material?**

> No. Ninja PRM is a relationship and record-keeping tool. It gives no financial, medical or legal
> advice and executes no transactions. Its fonts are SIL OFL (Bricolage Grotesque), its icons are
> lucide (ISC), and other content is the user's own data.

> ⚠️ This last answer is where the **Star Wars notification sounds** could come up. If Apple asks
> about them or rejects under 5.2.1, see Part 4.

### 2.8 Export compliance

Already answered in the build: `ITSAppUsesNonExemptEncryption: false` (HTTPS only), so App Store
Connect won't ask.

### 2.9 Submit

```
eas submit --profile production --platform ios
```

Then in App Store Connect: pick the build → **Add for Review** → **Submit**.

---

## Part 3. Google Play Console

### 3.1 Create the app

- App name `Ninja PRM`, default language **English (Australia), en-AU**, **App**, **Free**.
- ⚠️ **If the Play developer account is a _personal_ account created after November 2023**, Google
  requires a **closed test with at least 12 testers for 14 consecutive days** before you can apply
  for production. An **organisation** account (Advice Ninja Pty Ltd, D-U-N-S verified) is exempt.
  Check which you have under Account details before planning dates.

### 3.2 Store listing

| Field                  | Value                                                                           |
| ---------------------- | ------------------------------------------------------------------------------- |
| App name (30)          | `Ninja PRM`                                                                     |
| Short description (80) | `Recordings, transcripts, contacts, tasks and SMS from your Ninja PRM account.` |
| Full description       | Same as the Apple description in 2.3 (Play allows 4,000 characters)             |
| App icon               | 512 × 512 PNG, from `src/assets/images/icon.png`                                |
| Feature graphic        | 1024 × 500: orange `#ff8900` background, white Ninja PRM mark                   |
| Phone screenshots      | The same set as Apple, 2–8                                                      |
| Category               | **Business**                                                                    |
| Tags                   | Business, Productivity, Communication                                           |
| Contact email          | `support@ninjaprm.com.au`                                                       |
| Website                | `https://www.ninjaprm.com.au`                                                   |
| Privacy policy         | `https://www.ninjaprm.com.au/privacy`                                           |

### 3.3 App content (Policy → App content), every item

| Section                | Answer                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Privacy policy**     | `https://www.ninjaprm.com.au/privacy`                                                                                                                                                                                                                                                                                                                                        |
| **App access**         | "All or some functionality is restricted". Add instructions: name `Reviewer sign-in`; username `reviewer@adviceninja.com.au`; password: none; any other info: _"Passwordless. Enter the email on the sign-in screen and tap Login; you're signed in immediately with no email step. Messages shows a setup message because the review account has no SMS number connected."_ |
| **Ads**                | **No**, the app contains no ads                                                                                                                                                                                                                                                                                                                                              |
| **Content rating**     | IARC questionnaire, category **Utility, Productivity, Communication or Other**. Answer No to violence, sexuality, language, controlled substances, gambling. "Users can interact or exchange information": Yes (SMS with the user's own contacts). Expected result: Everyone / PEGI 3, possibly "Users Interact".                                                            |
| **Target audience**    | **18 and over** only. Not appealing to children.                                                                                                                                                                                                                                                                                                                             |
| **News app**           | No                                                                                                                                                                                                                                                                                                                                                                           |
| **COVID-19 tracing**   | No                                                                                                                                                                                                                                                                                                                                                                           |
| **Data safety**        | See 3.4                                                                                                                                                                                                                                                                                                                                                                      |
| **Government app**     | No                                                                                                                                                                                                                                                                                                                                                                           |
| **Financial features** | **None** (the app offers no financial products or services)                                                                                                                                                                                                                                                                                                                  |
| **Health**             | No health features                                                                                                                                                                                                                                                                                                                                                           |
| **Account deletion**   | **Delete account URL:** `https://www.ninjaprm.com.au/account/delete`. Can users create an account in the app: **Yes** (a new email creates an account through the sign-in link).                                                                                                                                                                                             |

### 3.4 Data safety

- **Does the app collect or share any of the required user data types?** Yes.
- **Is all user data encrypted in transit?** **Yes.**
- **Do you provide a way for users to request that their data is deleted?** **Yes** (in app and
  the URL above).
- **Shared** (sent to a third party for _its own_ use): **No** for every type. Service providers
  acting for us don't count as sharing under Play's definition.

**Collected** (for each: _Collected_, _not shared_, _processed ephemerally: No_, _required_, purposes
**App functionality** and **Account management**):

| Category            | Data type                                                                        |
| ------------------- | -------------------------------------------------------------------------------- |
| Personal info       | Name, Email address, Phone number, User IDs                                      |
| Messages            | SMS or MMS (business texts sent through the app)                                 |
| Audio               | Voice or sound recordings, _and_ Other audio files (call and meeting recordings) |
| App activity        | Other user-generated content (contacts, notes, tasks, transcripts)               |
| Device or other IDs | Device or other IDs (push token)                                                 |

**Not collected:** location, financial info, health, photos and videos, files and docs, calendar,
contacts (device address book), app interactions/analytics, web browsing, crash logs, diagnostics.

### 3.5 Release

1. **Testing → Internal testing**: create a release, upload the `.aab` from EAS (the first upload
   to a new app has to be done in the browser; after that `eas submit -p android` works). Add
   yourself as a tester and run Part 1.4 on it.
2. If you have a personal account: **Closed testing** with 12+ testers for 14 days (3.1).
3. **Production → Create release** → upload or promote the build → release notes:
   `First release of Ninja PRM for Android: recordings with transcripts and summaries, contacts, tasks, two-way SMS and notifications.`
4. Countries: Australia (or all). Rollout: 100%, or staged if you prefer.
5. **Send for review.** The first review usually takes a few days.

```
eas submit --profile production --platform android
```

---

## Part 4. Known risks and what to do if rejected

| Risk                                                                                                                                                                                                                                                                       | Likelihood                                                                     | If it happens                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **"Star Wars" notification sounds** (5 "R2-D2" sounds, "Lightsaber On/Off", category label "Star Wars" in `src/lib/push-sounds.ts`). Lucasfilm/Disney trademarks; the audio may be copyrighted. Apple 5.2.1 / Play IP policy. **Kept at the user's decision, 2026-11-27.** | Medium. Reviewers open Settings, and the label is visible in the sound picker. | Remove the `themed` category and its 7 files from `push-sounds.ts` and `app.json`, rebuild, resubmit. A phone set to one falls back to the default sound. About 30 minutes of work. |
| **2.1 Incomplete: Messages empty** for the reviewer                                                                                                                                                                                                                        | Low; the notes explain it                                                      | Reply quoting the notes. If pushed, seed history on a turned-off CrazyTel line (shows history, no composer).                                                                        |
| **2.1: reviewer can't sign in**                                                                                                                                                                                                                                            | Low if 1.1 holds                                                               | Almost always `REVIEW_LOGIN_ENABLED` turned off, or the build lacks the `EXPO_PUBLIC_REVIEW_*` values. Test with the curl in FEAT-06.                                               |
| **3.1.1 / 3.1.3: "where do I pay?"**                                                                                                                                                                                                                                       | Low                                                                            | Reply: accounts and subscriptions are managed on the web; the app has no purchase flow or links (3.1.3(b) multiplatform services).                                                  |
| **5.1.1(v) account deletion**                                                                                                                                                                                                                                              | Very low                                                                       | Point to Settings → Delete account (immediate, no support step).                                                                                                                    |
| **5.1.2(i) AI disclosure**                                                                                                                                                                                                                                                 | Low                                                                            | Point to privacy policy §4 (Groq named) and the notes.                                                                                                                              |
| **Background audio questioned**                                                                                                                                                                                                                                            | Low                                                                            | Point to the BACKGROUND AUDIO paragraph: playback only, never recording.                                                                                                            |

---

## Part 5. After approval

- [ ] Release manually (Apple) / confirm rollout (Play).
- [ ] **`REVIEW_LOGIN_ENABLED=false`** on Vercel, then **rotate `REVIEW_LOGIN_SECRET`** on Vercel
      and in `eas.json` (it's in git). Re-enable with a fresh secret for each future review.
- [ ] Tag the shipped commit if you didn't (`v1.0.0`).
- [ ] Every later release needs a **version bump in `app.json`**, "What's New" text, and a check
      that App Privacy / Data safety still match what the app does.
- [ ] OTA updates (`expo-updates`) are still not set up, so every fix needs a store build.
