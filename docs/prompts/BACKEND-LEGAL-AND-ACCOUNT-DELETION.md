# Backend prompt — Privacy Policy, Terms, account deletion, reviewer login (App Store / Play review)

**Written:** 2026-11-27 (mobile session 14). **Target repo:** `../ninja_prm` (the PRM web app,
`https://www.ninjaprm.com.au`). **Tracked as:** `docs/implementation/BACKEND-CHANGES.md` §18.

Hand everything between the two `=====` lines to an agent working in `../ninja_prm`. Below the
second line is the **owner's checklist**: what you do yourself in Vercel, App Store Connect and
Play Console.

## Fixed values (used everywhere below, do not change one without the others)

| Thing | Value |
| ----- | ----- |
| Legal entity | **Advice Ninja Pty Ltd**, ABN 18 645 405 438, ACN 645 405 438 |
| Registered address | **Level 3, 54 Jephson Street, Toowong QLD 4066, Australia** |
| Product | **Ninja PRM** (web app + "Ninja PRM" iOS/Android app) |
| Website | `https://www.ninjaprm.com.au` |
| Privacy Policy URL | `https://www.ninjaprm.com.au/privacy` |
| Terms of Service URL | `https://www.ninjaprm.com.au/terms` |
| Account deletion (web) | `https://www.ninjaprm.com.au/account/delete` |
| Deletion confirmed (web) | `https://www.ninjaprm.com.au/account/deleted` |
| Account deletion (API) | `DELETE https://www.ninjaprm.com.au/api/v1/me` |
| Reviewer login (API) | `POST https://www.ninjaprm.com.au/api/reviewer-login` |
| Support URL | `https://www.ninjaprm.com.au/support` |
| Privacy email | `privacy@ninjaprm.com.au` |
| Support email | `support@ninjaprm.com.au` |
| Reviewer account | `applereview@adviceninja.com.au` |
| Governing law | Queensland, Australia |
| Effective date | 27 November 2026 |

The legal entity, ABN/ACN and address are taken from the Ninja CRM privacy policy
(`../ninja_crm/docs/PRIVACY-POLICY.md` §17), the same company's sibling product.

=====================================================================================================

# Task: Privacy Policy, Terms of Service, account deletion and a reviewer login for Ninja PRM

You are working in the Ninja PRM web app (Next.js 16, Better Auth 1.4, Prisma 7, Stripe, Resend,
Cloudflare R2 via `src/lib/s3.ts`). The mobile app **Ninja PRM** (Expo, bundle id
`com.adviceninja.ninjaprm`) is going to App Store and Google Play review. Review needs four things
from this backend:

1. A **Privacy Policy** at `/privacy` and **Terms of Service** at `/terms`, public and readable
   without signing in.
2. **Account deletion** that the user can finish themselves (Apple Guideline 5.1.1(v)): an API the
   app calls, plus a web page Google Play can link to.
3. A **reviewer login**. Sign-in is magic-link only, and a reviewer can't read the email.
4. A **Support** page.

Work on a branch `feat/legal-and-deletion`. Don't touch unrelated code. Open one PR.

Before you start, read: `src/auth.ts`, `src/lib/api-auth.ts`, `src/app/api/v1/me/route.ts`,
`src/lib/stripe.ts`, `src/lib/s3.ts`, `src/lib/send-magic-link-email.ts`,
`src/components/public/public-footer.tsx`, `src/components/auth/auth-screen-layout.tsx`,
`src/app/(public)/layout.tsx`, `prisma/schema.prisma` (every relation to `User`).

---

## Part 1. Public legal pages

### 1.1 Routes

- `src/app/(public)/privacy/page.tsx` renders **§A Privacy Policy** below.
- `src/app/(public)/terms/page.tsx` renders **§B Terms of Service** below.
- `src/app/(public)/support/page.tsx` renders **§C Support** below.
- Use the existing public layout and typography. Store each document's text as a Markdown string in
  `src/content/legal/privacy.md`, `terms.md`, `support.md` and render it with the
  `react-markdown` + `remark-gfm` the project already has, so later edits are text edits. Use the
  wording **exactly as given**. Don't paraphrase it or "improve" it, and don't add placeholders.
- `metadata`: title `Privacy Policy · Ninja PRM` / `Terms of Service · Ninja PRM` /
  `Support · Ninja PRM`, plus a matching description.
- The pages must return **200 to a signed-out request with no cookies** (Apple and Google open them
  in a fresh browser). Check that nothing in the public layout or any proxy/middleware redirects
  them to `/auth/login` or `/onboarding`.
- Pages must work at phone width, because Apple reviewers open them on an iPhone.

### 1.2 Fix the links that point at `/about`

- `src/components/public/public-footer.tsx`: **Privacy** → `/privacy`, **Terms** → `/terms`. Add
  **Support** → `/support` and **Delete account** → `/account/delete` to the same group. Remove
  the `href: "#"` Twitter/GitHub/LinkedIn social icons. Dead links on a page Apple reviews read as
  an unfinished product.
- `src/components/auth/auth-screen-layout.tsx`: "terms" → `/terms`, "privacy policy" →
  `/privacy`.
- Footer copyright line: `© 2026 Advice Ninja Pty Ltd. ABN 18 645 405 438.`

---

## Part 2. Account deletion

Ninja PRM is self-serve: anyone signs up, gets a 15-day trial and pays by Stripe on the web. Each
user owns their data (nearly every model is `userId … onDelete: Cascade`). So deletion is a
**real, immediate delete the user finishes themselves**, not an email request. Apple doesn't accept
"email us" for apps outside regulated industries.

### 2.1 One shared function: `src/lib/account/delete-user-account.ts`

```ts
export type DeleteAccountResult =
  | { ok: true }
  | { ok: false; code: "not_found" | "admin_account" | "sms_default_user"; message: string };

export async function deleteUserAccount(userId: string): Promise<DeleteAccountResult>
```

Steps, in this order:

1. **Load the user.** Missing → `not_found`.
2. **Refuse staff accounts.** `role` is `ADMIN` or `PLATFORM_ADMIN` → `admin_account`, message
   `"Admin accounts can't be deleted from the app. Email support@ninjaprm.com.au."`. That way a
   platform admin can't lock the platform out by accident.
3. **Refuse the SMS fallback owner.** If `process.env.SMS_DEFAULT_USER_ID` equals `userId` →
   `sms_default_user`, same message pattern. Inbound SMS routing falls back to that user (see
   `src/lib/sms/config.ts`), and deleting it would break routing for everyone.
4. **Stop billing.** If `stripeSubscriptionId` is set, call
   `stripe.subscriptions.cancel(stripeSubscriptionId, { invoice_now: false, prorate: false })`.
   Treat Stripe `resource_missing` as success. Any other Stripe error: **abort and throw**. Never
   delete the account while leaving a live subscription that keeps charging. Don't delete the Stripe
   customer: Stripe keeps the invoices, and we have to keep billing records for 5 years (see the
   Privacy Policy §9).
5. **Revoke Google access, best effort.** For each `Account` row with `providerId === "google"`
   and an access or refresh token, `POST https://oauth2.googleapis.com/revoke?token=<token>`.
   Ignore failures and continue.
6. **Collect R2 object keys** before the rows disappear: call-recording and phone-call audio keys,
   `User.image` and `Organization.logo` when they point at our bucket, and anything else
   `src/lib/s3.ts` uploads (grep for its callers: `actions/upload.ts`,
   `actions/call-recordings.ts`, `actions/fireflies.ts`, `webhooks/call-recordings/*`).
7. **Delete the database rows** in one `prisma.$transaction`:
   - First, audit every relation to `User` in `schema.prisma`. Anything that is **not**
     `onDelete: Cascade` or `SetNull` (or has no `onDelete` and would fail with a foreign-key error)
     must be deleted explicitly inside the transaction before `prisma.user.delete`. Write down what
     you found in the PR description.
   - Then `prisma.user.delete({ where: { id: userId } })`. Sessions, accounts, push tokens,
     contacts, tasks, recordings, SMS conversations, integrations and their stored API keys all go
     with it through the cascades.
8. **After the transaction commits**, delete the collected R2 objects (batch
   `DeleteObjects`, 1000 keys per call). Log failures and don't throw. The rows are already gone and
   the objects can no longer be reached.
9. **Send a confirmation email** through the existing Resend client, from `RESEND_FROM_EMAIL`, to
   the deleted address. Subject `Your Ninja PRM account has been deleted`. Body:

   > Your Ninja PRM account and its data have been permanently deleted, as you asked. Any active
   > subscription has been cancelled and you won't be charged again. If you didn't ask for this,
   > reply to this email or contact support@ninjaprm.com.au straight away.
   >
   > Advice Ninja Pty Ltd · Level 3, 54 Jephson Street, Toowong QLD 4066, Australia

   A failed email doesn't undo the delete. Log it and return ok.
10. **Log** `account_deleted userId=<id>` with no email or name, then return `{ ok: true }`.

Background jobs: any QStash or cron handler that loads a user by id (push outbox, task push,
digest) must treat a missing user as "skip", not throw. Check them.

### 2.2 API: `DELETE /api/v1/me`

Add a `DELETE` export to `src/app/api/v1/me/route.ts`:

- `getApiSession()` → no user → `401 { error: "Unauthorized" }`.
- `deleteUserAccount(session.user.id)`:
  - ok → `200 { deleted: true }`, and clear the Better Auth session cookie on the response.
  - `admin_account` / `sms_default_user` → `409 { error: <code>, message }`.
  - `not_found` → `404 { error: "not_found" }`.
  - thrown (Stripe failure etc.) → `500 { error: "delete_failed", message: "We couldn't delete your account. Nothing was changed. Try again, or email support@ninjaprm.com.au." }`.
- No request body. The app asks for confirmation before it calls.
- It has to work with the mobile app's cookie header the same way `GET /api/v1/me` does.

### 2.3 Web: `/account/delete` and `/account/deleted`

`src/app/(public)/account/delete/page.tsx` is **public**. Google Play requires the deletion URL to
explain the process to someone without the app. It must not sit under the `(user)` layout, which
redirects to onboarding.

Content, top to bottom:

> # Delete your Ninja PRM account
>
> You can permanently delete your Ninja PRM account and its data at any time, from the app or from
> this page.
>
> **In the app:** Settings → Delete account.
>
> **On the web:** sign in below, then confirm.
>
> ## What is deleted
>
> Your profile and sign-in details, contacts, companies, interactions, important dates, tasks,
> tags, opportunities and pipelines, call recordings and their audio, transcripts and summaries,
> imported Plaud, Granola, Fireflies and Fieldy recordings, SMS conversations, connected
> integrations and their stored keys, push notification tokens, and all active sessions. Your
> subscription is cancelled straight away.
>
> ## What we keep, and why
>
> Billing records (invoices and payments held by our payment processor, Stripe) for 5 years, which
> Australian tax law requires. Copies in our encrypted database backups are overwritten within 30
> days. Nothing else is kept.
>
> Deletion is immediate and can't be undone.
>
> Can't sign in? Email privacy@ninjaprm.com.au from the address on the account, and we'll delete it
> within 30 days.

Below that:

- **Signed out:** a **Sign in to delete your account** button →
  `/auth/login?callbackURL=/account/delete`. Check that the login flow honours `callbackURL`
  for magic links; if it doesn't, make it, for this path only.
- **Signed in:** show the signed-in email, a text field labelled "Type your email to confirm", and
  a destructive **Permanently delete my account** button, disabled until the typed value matches the
  email (case-insensitive). Submit runs a server action that calls `deleteUserAccount`. On success
  it signs out and redirects to `/account/deleted`. A `409` shows its message inline, and a thrown
  error shows the `delete_failed` message.

`src/app/(public)/account/deleted/page.tsx` (public):

> # Your account has been deleted
>
> Your Ninja PRM account and its data have been permanently deleted and your subscription
> cancelled. A confirmation has been sent to your email. Thanks for using Ninja PRM.

Also add a **Delete account** row to the web settings page (`src/app/(user)/dashboard/settings`)
linking to `/account/delete`, in a "Danger zone" section at the bottom.

---

## Part 3. Reviewer login

Copy the pattern already shipped and approved in Ninja CRM (the sibling app). It's documented in
the mobile repo at `ref/ninja-crm-mobile/docs/REVIEWER-LOGIN.md`. Ask the owner for that file if
you can't see it. In short:

- `POST /api/reviewer-login` with body `{ email, secret }`.
- Returns **404** unless `process.env.REVIEW_LOGIN_ENABLED === "true"` **and**
  `email.toLowerCase() === process.env.REVIEW_EMAIL.toLowerCase()` **and** `secret` equals
  `process.env.REVIEW_LOGIN_SECRET` (constant-time compare).
- When all three pass: in `magicLink({ sendMagicLink })`, short-circuit for `REVIEW_EMAIL` and
  stash the token in memory instead of emailing it. The endpoint then requests a magic link for that
  email, verifies the stashed token server-side, and returns `{ cookie: "<Set-Cookie value>" }`,
  the same string the mobile app normally parses out of `ninjaprm://?cookie=…`. The result is an
  ordinary Better Auth session.
- Rate-limit it (`src/lib/rate-limit.ts`): 10 per minute per IP.
- Add `REVIEW_LOGIN_ENABLED`, `REVIEW_EMAIL`, `REVIEW_LOGIN_SECRET` to `src/lib/env-validation.ts`
  as optional.

**Reviewer account seed:** add `scripts/seed-reviewer.ts`. It must be idempotent and refuse to run
unless `REVIEW_EMAIL` is set. It creates or updates the user `applereview@adviceninja.com.au`
(name "App Review", timezone `Australia/Brisbane`, `onboardingCompleted: true`,
`subscriptionStatus: ACTIVE`, role `USER`), then seeds it so that every mobile tab has data:

- 12 contacts with fictional names. Phone numbers come from ACMA's reserved fictional range: use
  only `0491 570 006`, `0491 570 156`, `0491 570 157`, `0491 570 158`, `0491 570 159`,
  `0491 570 110`, `0491 570 313`, `0491 570 737`; leave the other contacts without a phone. Emails
  go on `@example.com`. Mix the relationship types and add 3 tags.
- 8 tasks (3 due today, 2 overdue, 3 done), several linked to contacts.
- 6 call recordings with title, duration, transcript, summary and action items, 3 of them linked to
  contacts. Upload one short silent or tone audio file to R2 and point all six at it, so playback
  works.
- 3 SMS conversations with 4–6 messages each on those fictional numbers, attached to a
  **turned-off** CrazyTel line. History shows, the composer stays hidden (§17 behaviour), and a
  reviewer can't send real texts.

**Don't** give the reviewer account a live CrazyTel connection.

---

## Part 4. Done means

- [ ] `curl -sI https://<preview>/privacy`, `/terms`, `/support`, `/account/delete` and
      `/account/deleted` return **200** with no cookie.
- [ ] No `href="#"` or `/about` links left for Privacy or Terms.
- [ ] On a throwaway trial user with contacts, a recording with audio, an SMS conversation, a push
      token and a test-mode Stripe subscription, `DELETE /api/v1/me` returns 200. Afterwards the
      user row and all child rows are gone, the R2 audio object returns 404, the Stripe
      subscription is `canceled`, the confirmation email arrived, and the old cookie gets 401 on
      `GET /api/v1/me`.
- [ ] Same through `/account/delete` on the web, ending at `/account/deleted`, signed out.
- [ ] An `ADMIN` user gets 409 `admin_account`, and nothing changes.
- [ ] `POST /api/reviewer-login` returns 404 with `REVIEW_LOGIN_ENABLED` unset, and a working
      cookie when it is set.
- [ ] `scripts/seed-reviewer.ts` runs twice without duplicating anything.
- [ ] The PR description lists the `User` relations audit from 2.1 step 7.

---

## §A. Privacy Policy (publish verbatim at `/privacy`)

```markdown
# Privacy Policy

**Effective date: 27 November 2026**

This Privacy Policy explains how **Advice Ninja Pty Ltd** (ABN 18 645 405 438) ("Advice Ninja",
"we", "us", "our") collects, uses, stores and discloses personal information in connection with
**Ninja PRM**, our personal relationship manager. That covers the web application at
https://www.ninjaprm.com.au and the Ninja PRM mobile app for iOS and Android (together, the
"Service").

We are bound by the *Privacy Act 1988* (Cth) and the Australian Privacy Principles (APPs). If you
have a question, contact us at privacy@ninjaprm.com.au or at the address in section 15.

## 1. Who this policy covers

- **Users**: people who create a Ninja PRM account.
- **People in a user's records**: the contacts, clients and other people whose details a user
  stores in Ninja PRM, or whose calls, meetings or messages are recorded or imported into it. A user
  decides what to store about these people. Section 8 explains how they can contact us.

## 2. Information we collect

### 2.1 Account information

Your name, email address, profile photo (if you add one), time zone and preferences. Sign-in is
passwordless: we email you a one-time sign-in link. You can also sign in with Google or LinkedIn,
in which case we receive your name, email address and profile photo from that provider.

### 2.2 Billing information

If you subscribe, payment is handled by **Stripe**. We receive and keep your Stripe customer and
subscription identifiers, plan, subscription status and trial dates. **We never receive or store
your card number.**

### 2.3 Your relationship records

The information you put into Ninja PRM or import into it, including:

- **Contacts and companies**: names, phone numbers, email addresses, postal addresses, job titles,
  relationship types, tags, notes, important dates (such as birthdays) and social profile links.
- **Interactions, tasks and opportunities**: what you log about your dealings with people, your
  to-do list and your pipeline.
- **Call recordings and meeting content**: audio recordings, transcripts, summaries and action
  items, whether you upload them, send them from your phone system, or import them from a connected
  service (section 2.5).
- **SMS messages**: if you connect a CrazyTel business number, the content of text messages you
  send and receive through it, the phone numbers involved, the date and time, and delivery status.
- **Phone call records**: the numbers involved, time, duration and outcome of calls made through a
  connected business phone service, and the call recording where one exists.

### 2.4 Mobile app information

- **Push notification token**: issued by Apple or Google so we can send notifications to your
  device, together with your device platform, your notification preferences and your chosen
  notification sound.
- **Session token**: stored on your device in the iOS Keychain or Android Keystore.
- **Unsent message drafts**: stored only on your device, and cleared when you send the message or
  sign out.

The mobile app **does not** access your device's contacts, photos, camera, microphone, location,
calendar, SMS or call history. It contains no advertising, analytics or tracking SDKs.

### 2.5 Information from services you connect

If you choose to connect them, we receive information from:

- **Google**: your contacts (read-only) and calendar events (read and create).
- **Microsoft 365 / Outlook**: your contacts (read and write, for two-way sync) and calendar events.
- **Apple Calendar**: your calendar events, using an app-specific password you provide, which we
  store encrypted.
- **LinkedIn**: your basic profile and, when you ask us to, permission to post on your behalf.
- **Plaud, Granola, Fireflies and Fieldy**: recordings, meetings, conversations, transcripts and
  summaries held in your account with those services, using an API key or access you provide, which
  we store encrypted.
- **CrazyTel**: the SMS and call information described in section 2.3.

You can disconnect any of these at any time under Integrations. Disconnecting stops further
collection.

### 2.6 Technical information

IP address, browser and device type, and server logs needed to run, secure and troubleshoot the
Service. The web app uses **strictly necessary cookies** to keep you signed in. We do not use
advertising or analytics cookies.

## 3. How we use information

We use personal information to:

- provide the Service: show, organise, search and sync your records, play recordings, send and
  receive your SMS messages, and remind you of tasks and important dates;
- transcribe recordings and produce summaries and action items (section 4);
- send you sign-in links, notifications you have turned on (such as new text messages and a
  morning summary of tasks due), optional daily follow-up digest emails, and service and security
  notices;
- manage your trial, subscription and payments;
- secure accounts, prevent abuse and fix faults;
- comply with our legal obligations.

We **do not sell** personal information, **do not use it for advertising**, and do not build
profiles of you for any purpose other than providing the Service.

## 4. Artificial intelligence

To transcribe recordings and generate summaries and action items, we send the recording's audio or
transcript to **Groq, Inc.** (United States), which processes it and returns the result. We send
only what is needed for that recording. We do not use your data to train AI models, and the
summaries are produced for you alone. AI output can be wrong, so check anything important against
the recording.

## 5. Google user data

Ninja PRM's use and transfer of information received from Google APIs follows the
[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy),
including the Limited Use requirements. We use Google contacts and calendar data only to show,
match and sync them within your Ninja PRM account at your request. We do not use it for
advertising, do not sell it, do not use it to train AI models, and do not let people read it
except with your consent, for security, or where the law requires.

## 6. Who we share information with

- **Service providers** that host and run the Service for us, under terms that require them to use
  the information only to provide their service:

| Provider | What it does for us | Location |
| --- | --- | --- |
| Vercel Inc. | Application hosting | United States |
| Our managed PostgreSQL database provider | Database hosting | United States |
| Cloudflare, Inc. (R2) | Storage of recordings, audio and uploaded images | United States and global |
| Stripe, Inc. | Payments and subscriptions | United States |
| Resend, Inc. | Sign-in, digest and service emails | United States |
| Groq, Inc. | Transcription and AI summaries | United States |
| Upstash, Inc. | Scheduling notification and background jobs (carries internal references only, no message content) | United States |
| Expo (650 Industries, Inc.) | Push notification delivery | United States |
| Apple Inc. and Google LLC | Delivering push notifications to iOS and Android devices | United States |
| CrazyTel Pty Ltd | SMS and business telephony, if you connect it | Australia |

- **Services you connect** (section 2.5), when you ask us to send information to them, for example
  syncing a contact to Microsoft 365.
- **Other users**, only when you share a contact or invite someone.
- **Authorities**, where Australian law requires it, or to protect someone's safety or our legal
  rights.
- **A buyer**, if Advice Ninja or Ninja PRM is sold or restructured. The buyer must honour this
  policy.

## 7. Overseas disclosure

Most of our service providers are in the United States (section 6). Our technology and support
team, part of Advice Ninja, is located in Nepal and may access personal information while
developing, maintaining and supporting the Service. That access is limited to named, authorised
staff, is subject to confidentiality obligations, and is logged. We take reasonable steps to make
sure overseas recipients handle personal information consistently with the APPs.

## 8. If your details are in someone's Ninja PRM

Users decide what they record about the people they deal with, and are responsible for having a
lawful basis to do so. That includes the consent needed before recording a phone call or meeting.
If you think a Ninja PRM user holds your information and you want to know more or have it
corrected or removed, email privacy@ninjaprm.com.au. We will help where we can, and may need to
pass your request to the user concerned.

## 9. How long we keep information

- **Your account and records**: for as long as your account exists. When you delete your account,
  we delete them immediately (section 11).
- **Database backups**: overwritten within 30 days.
- **Billing records**: 5 years after the transaction, as Australian tax law requires. Stripe holds
  them.
- **Push tokens**: until you turn notifications off, sign out, or the device stops responding.
- **Server logs**: up to 30 days.

## 10. Security

All data is encrypted in transit (HTTPS/TLS). Integration keys and passwords you give us are
encrypted at rest. Access to production systems is restricted to authorised staff. Recording audio
is served through short-lived signed links. On the mobile app, your session token is kept in the
device's secure storage. No system is perfectly secure. If a data breach is likely to cause you
serious harm, we will notify you and the Office of the Australian Information Commissioner, as the
Notifiable Data Breaches scheme requires.

## 11. Your choices and rights

- **Access and correction**: you can view and edit almost everything in the app. For anything else,
  email privacy@ninjaprm.com.au.
- **Delete your account**: in the mobile app go to **Settings → Delete account**, or on the web go
  to https://www.ninjaprm.com.au/account/delete. Deletion is immediate and permanent. It removes
  your account and everything listed in section 2.3–2.5, and cancels your subscription. If you
  can't sign in, email privacy@ninjaprm.com.au from the address on the account and we will delete it
  within 30 days.
- **Notifications**: turn them off, or switch off categories, in **Settings → Notifications** in
  the app, or in your device settings. Turn off digest emails in web settings.
- **Disconnect integrations**: under Integrations, at any time.

We respond to privacy requests within 30 days and do not charge for them. We may need to confirm
your identity first.

## 12. Children

Ninja PRM is a business and personal productivity tool for adults. It is not directed to anyone
under 18, and we do not knowingly collect information from children.

## 13. Changes to this policy

We may update this policy. We will post the new version at https://www.ninjaprm.com.au/privacy
with a new effective date, and tell you by email or in the app if a change is significant.

## 14. Complaints

Contact us first at privacy@ninjaprm.com.au. We will respond within 30 days. If you are not
satisfied, you can complain to the **Office of the Australian Information Commissioner**:
www.oaic.gov.au, 1300 363 992, GPO Box 5218, Sydney NSW 2001.

## 15. Contact us

**Advice Ninja Pty Ltd**
ABN 18 645 405 438 · ACN 645 405 438
Level 3, 54 Jephson Street, Toowong QLD 4066, Australia
Privacy: privacy@ninjaprm.com.au
Support: support@ninjaprm.com.au
```

---

## §B. Terms of Service (publish verbatim at `/terms`)

```markdown
# Terms of Service

**Effective date: 27 November 2026**

These Terms are an agreement between you and **Advice Ninja Pty Ltd** (ABN 18 645 405 438), of
Level 3, 54 Jephson Street, Toowong QLD 4066, Australia ("Advice Ninja", "we", "us"). They cover
your use of **Ninja PRM**: the web application at https://www.ninjaprm.com.au and the Ninja PRM
mobile apps (the "Service"). By creating an account or using the Service you agree to these Terms.
If you use the Service for a business, you agree on that business's behalf and confirm you are
authorised to.

## 1. Your account

You must be at least 18 and give us accurate information. You are responsible for everything done
through your account and for keeping access to your email secure, because sign-in links are sent
there. Tell us straight away at support@ninjaprm.com.au if you think your account has been misused.

## 2. Trial, subscription and payment

- New accounts get a **15-day free trial**. After the trial, continued use requires a paid
  subscription.
- Subscriptions are bought on our website and billed in advance, monthly or yearly, through
  **Stripe**, at the price shown when you subscribe (in Australian dollars, including GST where it
  applies). The mobile app does not sell subscriptions. It works with the account you have.
- Your subscription **renews automatically** until you cancel. Cancel any time in web settings;
  cancellation takes effect at the end of the period you have paid for.
- We may change prices with at least 30 days' notice by email. The change applies from your next
  renewal.
- Except where the law requires (including the Australian Consumer Law), fees already paid are not
  refunded for partial periods.

## 3. Your content

- You own what you put into Ninja PRM: contacts, notes, recordings, messages and everything else
  ("Your Content").
- You give us a licence to host, copy, process, transmit and display Your Content only as needed to
  provide the Service to you. That includes sending it to the service providers named in our
  Privacy Policy, such as transcription.
- You are responsible for Your Content and for having the right to store it. You must comply with
  privacy law in how you collect and use other people's information.

## 4. Recordings, calls and text messages

You are responsible for using these features lawfully. In particular:

- **Recordings**: you must have whatever consent the law requires from everyone being recorded
  before you record or upload a phone call, meeting or conversation. Recording laws differ between
  Australian states and between countries.
- **SMS**: messages you send must comply with the *Spam Act 2003* (Cth) and any other law that
  applies. That includes having consent to send commercial messages, identifying yourself, and
  honouring opt-out requests. Sending messages through a connected CrazyTel number is also subject
  to CrazyTel's terms, and you pay CrazyTel's charges directly.
- **AI output**: transcripts, summaries and action items are generated automatically and may
  contain errors. Check them before you rely on them.

## 5. Acceptable use

You must not use the Service to: break any law; send spam or harassing, misleading or unlawful
messages; store or share content you have no right to; infringe anyone's rights; attempt to access
other users' data or our systems without permission; interfere with, overload or reverse-engineer
the Service; or resell the Service without our written agreement.

## 6. Third-party services

Integrations with Google, Microsoft, Apple, LinkedIn, Plaud, Granola, Fireflies, Fieldy, CrazyTel
and others are provided by those companies under their own terms. We are not responsible for their
services, and an integration may stop working if the third party changes or withdraws it.

## 7. Our Service

We work to keep the Service available and secure, but we do not promise it will be uninterrupted or
error-free. We may change, add or remove features. If we discontinue the Service entirely, we will
give at least 30 days' notice and a way to export your data.

## 8. Intellectual property

The Service, including its software, design and branding, belongs to Advice Ninja and its
licensors. These Terms give you a limited, non-exclusive, non-transferable right to use it while
your account is active. Feedback you give us we may use freely.

## 9. Ending your account

- **You** may stop using the Service and delete your account at any time: in the app under
  **Settings → Delete account**, or at https://www.ninjaprm.com.au/account/delete. Deletion is
  immediate and permanent and cancels your subscription.
- **We** may suspend or close your account if you seriously or repeatedly breach these Terms, if
  your payment fails and isn't fixed, or if the law requires it. Unless the breach is serious or
  the law prevents it, we will warn you first.

## 10. Australian Consumer Law

Nothing in these Terms excludes, restricts or modifies any right or remedy, or any guarantee,
warranty or other term or condition, implied or imposed by the *Competition and Consumer Act 2010*
(Cth) or any other law that cannot lawfully be excluded or limited. Where our liability for failing
to comply with a consumer guarantee can lawfully be limited, it is limited, at our option, to
supplying the services again or paying the cost of having them supplied again.

## 11. Limitation of liability

To the extent the law allows, and subject to section 10:

- we are not liable for any indirect or consequential loss, loss of profits, revenue, data or
  goodwill; and
- our total liability arising from or in connection with the Service is limited to the fees you
  paid us in the 12 months before the claim arose, or AUD 100 if that is greater.

## 12. Indemnity

You indemnify us against claims by third parties arising from Your Content, or from your breach of
these Terms or of the law, including recording and spam law.

## 13. Apple and Google app stores

If you downloaded the mobile app from Apple's App Store:

- these Terms are between you and Advice Ninja only, not Apple, and Apple is not responsible for the
  app or its content;
- Apple has no obligation to provide maintenance or support for the app;
- if the app fails to conform to any applicable warranty, you may notify Apple, and Apple will
  refund the purchase price of the app (if any). To the maximum extent the law permits, Apple has no
  other warranty obligation for the app;
- Apple is not responsible for addressing any claims relating to the app, including product
  liability claims, claims that the app fails to conform to legal or regulatory requirements, and
  consumer protection or privacy claims;
- Apple is not responsible for investigating, defending, settling or discharging any claim that the
  app infringes a third party's intellectual property rights;
- you confirm you are not located in a country subject to a U.S. Government embargo or designated
  as a "terrorist supporting" country, and are not on any U.S. Government list of prohibited or
  restricted parties;
- you must comply with any applicable third-party terms (such as your mobile carrier's) when using
  the app;
- Apple and its subsidiaries are third-party beneficiaries of these Terms and may enforce them
  against you.

If you downloaded the app from Google Play, Google's terms of service for Google Play also apply,
and Google is not a party to these Terms.

## 14. Changes to these Terms

We may update these Terms. We will post the new version at https://www.ninjaprm.com.au/terms and,
for significant changes, tell you by email or in the app at least 14 days before they take effect.
If you keep using the Service after that, you accept the new Terms. If you don't agree, you can
delete your account.

## 15. General

These Terms are governed by the laws of **Queensland, Australia**, and you and we submit to the
non-exclusive jurisdiction of its courts. If part of these Terms is unenforceable, the rest still
applies. If we don't enforce a right straight away, that is not a waiver. These Terms, together
with our Privacy Policy, are the whole agreement between us about the Service.

## 16. Contact

**Advice Ninja Pty Ltd**
ABN 18 645 405 438 · ACN 645 405 438
Level 3, 54 Jephson Street, Toowong QLD 4066, Australia
support@ninjaprm.com.au
```

---

## §C. Support page (publish at `/support`)

```markdown
# Ninja PRM Support

We're here to help with the Ninja PRM web app and the Ninja PRM app for iPhone and Android.

**Email:** support@ninjaprm.com.au. We reply within one business day (Brisbane time).

## Common questions

**I didn't get my sign-in email.** Check your spam folder. Sign-in links expire after 15 minutes;
request a new one from the sign-in screen.

**How do I cancel my subscription?** Sign in on the web, open Settings, and manage your
subscription. You keep access until the end of the period you've paid for.

**How do I turn notifications off?** In the app, go to Settings → Notifications.

**How do I delete my account?** In the app: Settings → Delete account. On the web:
https://www.ninjaprm.com.au/account/delete. Deletion is immediate and permanent.

**Privacy questions:** privacy@ninjaprm.com.au, or read our
[Privacy Policy](/privacy) and [Terms of Service](/terms).

Advice Ninja Pty Ltd · ABN 18 645 405 438 · Level 3, 54 Jephson Street, Toowong QLD 4066, Australia
```

=====================================================================================================

# Owner's checklist: what you do yourself, in order

### Before you hand over the prompt

- [ ] **Create the mailboxes** `privacy@ninjaprm.com.au` and `support@ninjaprm.com.au` (or aliases
      to your inbox). The policy, terms, deletion page and confirmation email all send people there,
      and Apple reviewers sometimes email the support address.
- [ ] **Confirm the Nepal line** in Privacy Policy §7. It's copied from Ninja CRM's policy
      (same team). Delete the sentence if it isn't true for PRM.
- [ ] **Name the database provider** in the §6 table if you know it (the host in `DATABASE_URL`).
      The policy is accurate as written either way.

### In the backend (Vercel, production)

- [ ] Merge the PR, then check the five public URLs return 200 in a private window.
- [ ] Set `REVIEW_LOGIN_ENABLED=true`, `REVIEW_EMAIL=applereview@adviceninja.com.au`,
      `REVIEW_LOGIN_SECRET=<output of: openssl rand -hex 32>`. The same secret goes into the mobile
      `eas.json` production env, so the secret stays out of this doc and out of git history.
- [ ] Run `scripts/seed-reviewer.ts` against production once.
- [ ] Still open from HANDOVER: set `APP_URL=https://www.ninjaprm.com.au`.

### In the mobile app (next mobile session; needs a new build)

- [ ] Settings: **Privacy Policy** and **Terms of Service** rows (open the URLs in an in-app
      browser), plus **Delete account** → confirmation alert → `DELETE /api/v1/me` → clear the
      SecureStore cookie, clear the TanStack cache and drafts → sign-in screen. A `409` shows its
      message.
- [ ] Sign-in screen: small "By continuing you agree to the Terms and Privacy Policy" links.
- [ ] Reviewer bypass on the login form (`EXPO_PUBLIC_REVIEW_EMAIL` / `_SECRET`), copied from
      `ref/ninja-crm-mobile`.
- [ ] No link anywhere in the app to pricing, checkout or "subscribe on the web" (Guideline
      3.1.1/3.1.3). If a lapsed-trial screen exists, it must only say the account needs an active
      subscription, with no button or URL to buy.

### App Store Connect

- [ ] **App Information → Privacy Policy URL:** `https://www.ninjaprm.com.au/privacy`
- [ ] **Version → Support URL:** `https://www.ninjaprm.com.au/support`. Marketing URL:
      `https://www.ninjaprm.com.au`
- [ ] **License Agreement:** leave as Apple's standard EULA, or set Custom to the Terms text
      (§13 includes Apple's required terms).
- [ ] **App Privacy (nutrition label):**
      Contact Info (name, email, phone number), User Content (emails or text messages, audio data,
      other user content), Identifiers (user ID, device ID for push), Purchases (purchase history),
      all **Linked to the user**, purpose **App Functionality** only, **not used for tracking**.
      Data used to track you: **none**.
- [ ] **Sign-in information:** `applereview@adviceninja.com.au`, no password, with a note that
      entering it and tapping the sign-in button signs straight in, with no email step.
- [ ] **Review notes:** say what the app is (a personal relationship manager sold as a subscription
      on the web), that the subscription is bought on the web and the app has no purchases, where
      account deletion is (**Settings → Delete account**, immediate), that AI transcription is done
      by Groq and disclosed in the privacy policy, and that Messages needs a connected CrazyTel
      business number, so the review account shows history without a text box.
- [ ] **Age rating:** answer the questionnaire as it is; no violence, gambling or mature content. Messaging only reaches the user's own contacts by SMS, so there is no in-app chat between strangers.
- [ ] Export compliance is already handled (`ITSAppUsesNonExemptEncryption: false`).

### Google Play Console

- [ ] **App content → Privacy policy:** `https://www.ninjaprm.com.au/privacy`
- [ ] **App content → Data safety → Delete account URL:**
      `https://www.ninjaprm.com.au/account/delete`. Data is encrypted in transit: yes. Users can
      request deletion: yes.
- [ ] **App access:** same reviewer email and instructions as Apple.
