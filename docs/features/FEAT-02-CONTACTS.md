# FEAT-02 — Contacts

**Status:** shipped 2026-09-28 (`4ee67a7`, `b5f972c`). Device-verified on iOS; Android
unverified pending a preview build.

Contacts was **not** in the v1 scope. It was added at the user's request on 2026-09-28, which
superseded CLAUDE.md rule 1 ("scope is Recordings"). This doc is written after the fact so the
feature stops being knowable only from the diff.

---

## 1. Scope

A phone-sized version of the web app's `/dashboard/contacts`. Read, create, archive, delete,
edit (2026-11-08), and log an interaction.

| Route | Screen |
| ----- | ------ |
| `(app)/contacts/index` | List: search, relationship filter, infinite scroll, **＋** to create |
| `(app)/contacts/new` | Create form |
| `(app)/contacts/[id]` | Detail |
| `(app)/contacts/edit/[id]` | Edit form (2026-11-08) |

The tab sits third, between Recordings and Settings (`src/app/(app)/_layout.tsx`).

---

## 2. Screens

### List — `contacts/index.tsx`

- Header shows the live `totalCount` ("12 contacts"), and a round primary **＋** button.
- Debounced search (`use-debounced-value`) + a relationship-type chip row
  (`components/contacts/relationship-filter.tsx`).
- `useInfiniteContacts` with `placeholderData: (prev) => prev`, so switching a filter keeps the
  old list on screen instead of flashing a skeleton.
- All four states: skeleton, empty (distinguishes "no contacts yet" from "nothing matches your
  filters" via `hasFilters`), error + retry, data.

### Create — `contacts/new.tsx`

- `components/contacts/contact-form.tsx` owns the fields plus `EMPTY_CONTACT_FORM` and
  `toCreateInput`. `name` is the only required field.
- Likes/dislikes/tags use `components/contacts/chip-input.tsx`.
- On success: `router.replace` to the detail screen — **not** `push`. Backing out of a brand-new
  contact should land on the list, not on the form you just submitted.
- Cancelling a dirty form asks before discarding.

### Edit — `contacts/edit/[id].tsx` (2026-11-08)

- Reached from the **Edit** button top right of the detail screen. Same `ContactForm`, filled by
  `contactToForm` from GET `/contacts/:id`. **No backend change**: `PATCH /api/v1/contacts/:id`
  was already live.
- **Only changed fields are sent** (`toUpdateInput`). The PATCH route leaves every key it isn't
  sent alone, so fields the app doesn't show (photo, notes, company, date of birth, timezone) are
  never touched. `""` clears a text field, `[]` clears a list.
- The form snapshots the contact once, when nothing is fetching (fresh cache, or after the
  stale-cache refetch; NOT `isFetchedAfterMount`, which never fires on a fresh cache and left the
  form shimmering forever, fixed 2026-11-08), so a
  background refetch can't wipe what you're typing and the diff isn't against a stale cache.
- **Phones:** one box per number with remove and **Add number** (create and edit). ⚠️ Never one
  box: `phone` is a list and Messages links threads by it, so squashing would drop numbers.
  Sent as an array; the server de-dupes (`serializeContactPhones`).
- **Tags:** `TagPicker` shows the user's tags (GET `/api/v1/tags`, `src/api/tags.api.ts`); tap to
  toggle. "New tag" creates one (POST `/api/v1/tags`, default colour), reusing an existing tag
  of the same name because the server 409s on duplicates. Saved as `tagIds`, which **replaces**
  the contact's tags. Also on the create form.
- Saving invalidates contacts, plus `sms` when the name or phones changed (thread titles and
  contact links), plus `tags` when tags changed (counts).
- Save is disabled until something changed. Cancelling with changes asks first.

### Relationship (2026-11-16)

The web added custom relationship types and made relationship optional (a0265c6). A contact has
a built-in `relationshipType`, a custom `relationshipLabel`, or neither, never both.
- `RelationshipBadge` renders **nothing** for none, and the label's name (one sky-blue style) for
  a custom type. `relationshipName()` is the shared text helper.
- The form's `RelationshipPicker`: **None** · the 8 built-ins · the user's custom types
  (`useRelationshipLabels`, `src/api/relationship-labels.api.ts`) · **+ New type** (inline
  input, POST `/api/v1/relationship-labels`, max 40 chars; the server reuses a same-named type).
  A new type is selected at once. The contact's current label is always shown, even before the
  list loads. Create omits relationship for None. Edit sends `relationshipType` **and**
  `relationshipLabelId` together whenever either changed.
- The list filter: All · built-ins · custom types (`label:<id>`) · **No relationship** (`none`).
- A new contact whose phone/email already exists is **merged** server-side (POST returns the
  existing contact with `mergedIntoExisting: true`); the app opens it and says so.
- Needs BACKEND-CHANGES §16 (deployed 2026-11-16). Not in the app: renaming or deleting a
  custom type (web only).

### Detail — `contacts/[id].tsx`

Top to bottom: avatar + relationship badge · tappable phone/email/location/company/birthday rows ·
About · Preferences (likes/dislikes) · Open tasks · Call recordings (tap through to the recording
detail) · Interactions + **Log** · Overview counters · Archive / Delete.

- `components/contacts/contact-overview.tsx` is the four-up counter grid. Interactions, tasks and
  key dates come from the detail response's `_count`; **recordings do not** — `_count` omits them,
  so the screen passes `totalCount` down from the call-recordings query.
- `InteractionsBlock` runs its **own** query rather than reading `data.interactions` from the
  detail response. The detail caps at 50 and doesn't refresh when you log something; the embedded
  array is used only as a first-paint fallback.
- `components/contacts/log-interaction-sheet.tsx` is a bottom sheet. `occurredAt` is always "now"
  and is not editable — on a phone you log an interaction right after it happens, and a date
  picker for "now" is three taps of friction for the common case.

---

## 3. Data

`src/api/contacts.api.ts`, `src/api/interactions.api.ts`, types in `src/types/contact.types.ts`.

| Hook | Endpoint |
| ---- | -------- |
| `useInfiniteContacts` | `GET /api/v1/contacts` |
| `useContact` | `GET /api/v1/contacts/[id]` |
| `useCreateContact` | `POST /api/v1/contacts` |
| `useUpdateContact` *(unused)* | `PATCH /api/v1/contacts/[id]` |
| `useArchiveContact` | `POST /api/v1/contacts/[id]/archive` · `/unarchive` |
| `useDeleteContact` | `DELETE /api/v1/contacts/[id]` |
| `useContactInteractions` | `GET /api/v1/contacts/[id]/interactions?take=20` |
| `useLogInteraction` | `POST /api/v1/contacts/[id]/interactions` |
| `useContactRecordings` | `GET /api/v1/contacts/[id]/call-recordings?take=5` |

Query keys: `qk.contacts.{all,list,detail,interactions,recordings}` in `src/lib/query-keys.ts`.
Every mutation invalidates `qk.contacts.all()`; logging an interaction also invalidates
`qk.contacts.detail(id)` because the Overview counter reads `_count.interactions`.

### Wire-format traps (all verified against the route code, 2026-09-28)

1. **`likes` / `dislikes` come back as JSON-ENCODED STRINGS**, e.g. `"[\"golf\"]"` — not arrays.
   You send arrays; the server encodes them for storage. `parseStringList()` in
   `contact.types.ts` decodes, and falls back to treating the value as one free-text entry
   because older rows hold plain text.
2. **The list `select` and the full row differ.** `ContactListItem` has no `archived` and no
   `updatedAt`. They're separate types here rather than one optimistic interface.
3. **An invalid `relationshipType` 500s server-side**, so `buildQuery` only ever sends a real
   enum value and omits the param entirely for "all".
4. **`POST /interactions` requires both `type` and `occurredAt`** and 400s without them.
5. **`DELETE` is a hard delete** with no undo — `useDeleteContact` carries a warning comment and
   the screen always confirms.
6. **Call recordings only.** There is no `fieldy-conversations` endpoint, and Plaud/Granola live
   on their own routes. Calls are the dominant source, so this covers the common case without
   three round-trips per contact.

---

## 4. Known gaps

- **You cannot assign a recording to a contact from the phone.** No endpoint exists — see
  [../implementation/BACKEND-CHANGES.md](../implementation/BACKEND-CHANGES.md) §7 and
  [../prompts/BACKEND-ASSIGN-RECORDING-CONTACT.md](../prompts/BACKEND-ASSIGN-RECORDING-CONTACT.md).
- ~~No edit screen.~~ Added 2026-11-08 (§2 Edit). Still not editable from the phone: photo,
  company, date of birth, important dates, notes.
- ~~Tasks are read-only here.~~ Fixed 2026-09-29 by [FEAT-03](FEAT-03-TASKS.md): open tasks are
  tappable and **＋ Task** creates one pre-linked to the contact. The block still shows at most
  5, OPEN only — that's the detail route's `taskContacts` include.
- **Companies can't be created** from the app. Tags can (2026-11-08), but not renamed,
  recoloured or deleted.
- ~~`phone` rendered raw.~~ Fixed 2026-10-18: it's a JSON-encoded list like `likes`, now one row
  per number, each with a **Text** button ([FEAT-04](FEAT-04-MESSAGES.md) §4).
