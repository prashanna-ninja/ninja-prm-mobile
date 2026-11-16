# Backend prompt — custom relationship types in the mobile API

> Paste everything below the line into a Claude Code session opened in `../ninja_prm`.
> Written 2026-11-16 from a read of `main` at 06bb412. BACKEND-CHANGES §16.

---

## The problem

Commit a0265c6 ("feat: tasks management") added **custom relationship types** to the web:
the `RelationshipLabel` model, the nullable `Contact.relationshipType`, and
`Contact.relationshipLabelId`, plus `resolveRelationship` (`src/lib/contacts/relationship.ts`)
and the server actions in `src/app/actions/relationship-labels.ts` and `src/app/actions/contacts.ts`.

The **`/api/v1` routes the mobile app uses weren't updated**, so the app:
- can't see a contact's custom type (no `relationshipLabel` in any response), and shows an empty
  badge for it and for "no relationship";
- **silently fails to change** the relationship of a contact that has a custom type: PATCH sets
  `relationshipType` and leaves `relationshipLabelId` in place, so both are set (breaking
  `resolveRelationship`'s "never both" rule) and the web keeps showing the custom label;
- can't list, create or pick custom types.

## The fix

Make `/api/v1/contacts` read and write relationships **exactly the way the web server actions
do**, and add a small `/api/v1/relationship-labels` endpoint.

## Ground rules

- Branch: `git switch main && git pull && git switch -c api-relationship-labels`. Stop and say
  so if the working tree isn't clean.
- **No schema change and no `db push`.** Everything needed already exists.
- Don't commit, push or deploy.
- **Read the files named below before changing them.** If anything here doesn't match the code,
  stop and tell me instead of improvising.
- **Reuse, don't copy.** Where the web action and the API route need the same logic, move it into
  `src/lib/contacts/relationship.ts` and call it from both. The web's behaviour must not change.
- Leave alone: the export, import, bulk, merge, duplicates, admin, LinkedIn and Outlook routes;
  the SMS routes; Microsoft/Google sync.

## Changes

### 1. `src/lib/contacts/relationship.ts`: shared helpers

Keep `resolveRelationship` as it is. Add:

- `listRelationshipLabels(userId)` → `{ id, name }[]`, ordered by name. Same query as
  `getRelationshipLabels`.
- `createRelationshipLabelFor(userId, name)` → `{ id, name }`. Move the body of
  `createRelationshipLabel` here unchanged (trim, collapse spaces, 1–40 characters, reuse a
  case-insensitive match, else create). It throws the same error message on bad input.
- `relationshipWhere(value: string | null | undefined)` → `Prisma.ContactWhereInput`. Move the
  `relationshipFilter` logic from `getContacts` in `src/app/actions/contacts.ts` unchanged:
  empty → `{}`; `"none"` → both null; `"label:<id>"` → that label; a built-in enum value → that
  type; anything else → `{}`.

Then make `getRelationshipLabels`, `createRelationshipLabel` and `getContacts` call these helpers.
Same results as today.

### 2. New `src/app/api/v1/relationship-labels/route.ts`

Auth with `requireApiAuth`, as the other v1 routes do.

- `GET` → `{ labels: { id, name }[] }`.
- `POST { name }` → `201` with `{ id, name }` when created, `200` when an existing label was
  reused (same response shape), `400 { error }` on bad input (the helper's message).

No rename or delete in this change.

### 3. `GET /api/v1/contacts` (list, `src/app/api/v1/contacts/route.ts`)

- Add `relationshipLabelId: true` and `relationshipLabel: { select: { id: true, name: true } }`
  to the list `select`.
- Replace `...(relationshipType && { relationshipType })` with the `relationshipWhere(...)` helper,
  so `?relationshipType=none` and `?relationshipType=label:<id>` work. Today an invalid value is
  passed straight to Prisma and 500s; with the helper it's ignored.
- `sortBy=relationshipType` stays as it is.

### 4. `POST /api/v1/contacts` (create)

- Replace the `relationshipTypeValue` block (it defaults to `OTHER`) with
  `resolveRelationship(session.user.id, { relationshipType, relationshipLabelId })`, read from the
  body, and store **both** returned fields. That matches the web's `createContact`: omitted means
  no relationship (null), the same as the web form.
- If `resolveRelationship` throws ("That relationship type no longer exists."), return
  `400 { error }`, not 500.
- Both responses (`201` new, `200` `mergedIntoExisting`) add `relationshipLabel: { id, name } | null`
  (include it in the create and `findUniqueOrThrow` queries).

### 5. `GET` and `PATCH /api/v1/contacts/:id` (`src/app/api/v1/contacts/[id]/route.ts`)

- `GET`: add `relationshipLabel: { select: { id: true, name: true } }` to the `include`.
- `PATCH`: replace the `body.relationshipType` block with the web's `updateContact` logic: **if
  `body.relationshipType !== undefined || body.relationshipLabelId !== undefined`**, call
  `resolveRelationship` and set **both** `relationshipType` and `relationshipLabelId` from its
  result. If neither key is sent, change neither (as today).
  - Behaviour change, on purpose: an invalid or `null` `relationshipType` now means **no
    relationship** (null), not `OTHER`, the same as the web. The app only sends valid values or
    `null`.
  - A thrown "no longer exists" → `400 { error }`.
- The PATCH response adds `relationshipLabel` (add it to the `include`).

## Wire contract (the app will rely on exactly this)

| Field / call | Value |
| --- | --- |
| Contact (list, detail, POST, PATCH) | `relationshipType: <enum> \| null`, `relationshipLabelId: string \| null`, `relationshipLabel: { id, name } \| null` |
| Set a built-in type | `{ relationshipType: "CLIENT" }` (clears any label) |
| Set a custom type | `{ relationshipLabelId: "<id>" }` (clears the built-in type) |
| No relationship | `{ relationshipType: null, relationshipLabelId: null }` |
| List filter | `?relationshipType=CLIENT` / `none` / `label:<id>` |
| Labels | `GET /api/v1/relationship-labels` → `{ labels }`; `POST { name }` → `{ id, name }` |

## Verify

1. `npx tsc --noEmit` is clean. Run the existing tests, if any.
2. Read-through, in your report: the web's `getContacts`, `createContact`, `updateContact`,
   `getRelationshipLabels` and `createRelationshipLabel` behave exactly as before.
3. Walk through these PATCH bodies and say what's stored:
   - `{ name: "x" }` → relationship unchanged;
   - `{ relationshipType: "CLIENT" }` on a contact with a label → `CLIENT`, label null;
   - `{ relationshipLabelId: "<own id>" }` → type null, label set;
   - `{ relationshipLabelId: "<another user's id>" }` → 400, nothing changed;
   - `{ relationshipType: null, relationshipLabelId: null }` → both null.
4. List: `?relationshipType=none`, `?relationshipType=label:<id>` and `?relationshipType=BOGUS`
   (no filter, not a 500).

## Report back

1. A diff summary, per file.
2. The read-through from Verify 2 and the walk-through from Verify 3.
3. Any assumption above that didn't match the code.
