# Database Seeding

How to bootstrap a fresh MongoDB database with the master data this system needs before any real business data exists — company profile, org structure, RBAC (roles + permissions), system settings, number sequences, a starter approval matrix, and the one Super Admin account everything else gets created from.

## Quick Start

```bash
cd backend
cp .env.example .env
# edit .env — at minimum set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD
npm run seed
```

That's it — the application is usable immediately after this completes (Super Admin can log in once auth is implemented, and every screen that depends on departments/roles/settings/numbering has real data to work with).

## Required Environment Variables

| Variable | Required | Notes |
|---|---|---|
| `SUPER_ADMIN_EMAIL` | **Yes** | Seed fails with a clear error if missing — no fallback |
| `SUPER_ADMIN_PASSWORD` | **Yes** | Hashed with bcrypt (`BCRYPT_SALT_ROUNDS`) before it ever touches the database; the plain value is never stored or logged |
| `SUPER_ADMIN_FIRST_NAME` / `SUPER_ADMIN_LAST_NAME` / `SUPER_ADMIN_PHONE` | No | Default to `Super` / `Admin` / unset |
| `COMPANY_NAME`, `COMPANY_LEGAL_NAME`, `COMPANY_GSTIN`, `COMPANY_PAN`, `COMPANY_EMAIL`, `COMPANY_PHONE` | No | Default to placeholder values (see `seedConstants.ts`) — **replace before a real deployment**, since the default GSTIN/PAN are syntactically valid placeholders, not real registrations |

All of the above are optional as far as `backend/src/config/env.ts` is concerned (the running server never reads them, so `npm run dev` doesn't demand them) — the seed script itself enforces the two required ones at the point it actually needs them.

## What Gets Seeded

| # | Entity | Source | Idempotency key |
|---|---|---|---|
| 1 | Company | one, from `COMPANY_SEED` | `name` |
| 2 | Branch | one ("Head Office"), linked to the company | `company` + `code` |
| 3 | Departments | 11, from `DEPARTMENTS_SEED` | `company` + `code` |
| 4 | Permissions | 45, from `PERMISSIONS_SEED` | `code` (`module:action`) |
| 5 | Roles | 8 (matching `shared/constants/roles.constants.ts` exactly), each mapped to permissions per `ROLE_PERMISSION_MAP` | `code` |
| 6 | Settings | ~16 key/value pairs, from `SETTINGS_SEED` | `key` |
| 7 | Counters | 8 sequences (`REQ`, `QTN`, `PO`, `INV`, `PAY`, `VEN`, `CMP`, `USR`) initialized at 0 | `_id` (the key itself) |
| 8 | Approval Matrix | one starter tier, company-wide, all amounts, **no director/CEO assigned yet** | `company` + `branch: null` + `department: null` |
| 9 | Super Admin | one user account with the `SUPER_ADMIN` role | `email` |

### Why 45 permissions, not exactly the brief's examples

The brief's permission list was explicitly labeled "Examples." Two additions were necessary to make the *also-requested* role→permission mapping resolvable at all:

- An `invoices` module (`create`/`read`/`verify`) — without it, Accounts' "Invoice Verification" responsibility has no permission to reference.
- A `vendors:invite` action — without it, Department User's "Vendor Link Generation" responsibility has no permission to reference.

A handful of `read` actions were also added per module (e.g. `quotations:read`, `purchase-orders:read`) — a role that can "approve" something it can't "read" doesn't make practical sense.

### Approval Matrix is intentionally incomplete

The seeded matrix has `director1`/`director2`/`ceo` all `null`. This is deliberate, not a bug: those fields reference `User` documents, and the seed only ever creates the Super Admin user — no Director/CEO accounts exist yet to assign. **Super Admin must assign real people to the matrix (and may add further amount tiers) once those accounts exist** — exactly as the brief specifies ("Super Admin should be able to change this later").

## Idempotency

Running `npm run seed` (or any of the partial scripts) any number of times **never creates duplicates**. Every seeder follows the same rule, via the shared `ensureExists()` helper:

1. Look up the record by its natural key (see the table above).
2. If found → log "already exists" and leave it untouched.
3. If not found → create it.

**"Already present" means skip, not update.** If you change `seedConstants.ts` (e.g., add a permission to a role's mapping) and re-run the seed, existing roles keep whatever permission set they had at first-seed time — the seeder does not diff and reconcile. To pick up changes to already-seeded data, use `npm run seed:reset` (destructive — deletes and recreates Company/Branch/Departments/Roles/etc., which reassigns their `_id`s and will orphan any `User.department`/`Requirement.department` reference created since the last seed) or, if all you need is for existing roles to pick up newly-mapped permissions without touching anything else, the non-destructive `npm run seed:sync-permissions` (below).

This is also enforced at the database level: every natural key above has a `unique` index on its model (see `DATABASE_ARCHITECTURE.md`), so even a bug in the idempotency check would surface as a loud MongoDB duplicate-key error rather than silently creating a duplicate.

## Scripts

| Script | What it does |
|---|---|
| `npm run seed` | Full sequence: masters → RBAC → approval matrix → super admin. Idempotent. |
| `npm run seed:reset` | Deletes every document the seeders create (matched by the same natural keys — **never** a blanket collection drop, and never touches Requirements/Quotations/POs/etc.), then runs the full sequence again. Destructive — see below. |
| `npm run seed:masters` | Company, Branch, Departments, Settings, Counters only. |
| `npm run seed:roles` | Permissions, then Roles mapped to them (always seeds permissions first, so this is correct even run on a completely empty database). |
| `npm run seed:permissions` | Permissions only, no role mapping. |
| `npm run seed:sync-permissions` | For each already-existing role, grants whatever permissions `ROLE_PERMISSION_MAP` now maps to it that the stored document is still missing. Never removes a permission a role already has, and never touches Company/Branch/Departments — safe to run against a database with real users/requirements/etc. already in it. |

Only `seed` and `seed:reset` run the full post-seed validation report (below) — the partial scripts print their own created/skipped summary instead, since checking for Company/Roles/etc. after a Departments-only run would report false failures.

### `seed:reset` safety

This is a real delete operation, so it's worth being explicit about its blast radius: it removes documents matched by the **exact same constants** used to create them (company by name, departments by code, roles by code, etc.) from the master-data collections only. It never touches `Requirement`, `Quotation`, `PurchaseOrder`, `Grn`, `Invoice`, `Payment`, or any other business-data collection, and it never issues a collection-wide `deleteMany({})`. It's meant for local/dev iteration on the seed data itself, not for production use.

## Post-Seed Validation

After a full `seed` or `seed:reset` run, `validateSeed()` re-queries the database (read-only) and prints a report confirming:

- Each entity type exists in exactly the expected count.
- No natural key (department code, role code, permission code, setting key) has more than one document — the explicit "without duplication" check.

Example output:

```
Validation
----------
  ✓ Company: expected 1, found 1
  ✓ Branch: expected 1, found 1
  ✓ Departments: expected 11, found 11
  ✓ Roles: expected 8, found 8
  ✓ Permissions: expected 45, found 45
  ✓ Settings: expected 16, found 16
  ✓ Counters: expected 8, found 8
  ✓ Approval Matrix: expected 1, found 1
  ✓ Super Admin: expected 1, found 1
  ✓ No duplicate Department codes (0 duplicate group(s))
  ✓ No duplicate Role codes (0 duplicate group(s))
  ✓ No duplicate Permission codes (0 duplicate group(s))
  ✓ No duplicate Setting keys (0 duplicate group(s))
```

If any check fails, the process exits with a non-zero code (useful in CI).

## File Layout

```
backend/src/database/seed/
├── seed.ts              CLI entry point — connects, dispatches by --mode, validates, disconnects
├── seedRunner.ts          Orchestration: seedAll/seedMasters/seedRolesAndPermissions/resetSeed/validateSeed
├── seedHelpers.ts          ensureExists (idempotency), deleteSeeded, requireEnv, SeedSummary
├── seedConstants.ts         All static seed data — company/branch/departments/roles/permissions/mapping/settings/matrix/counters
└── seeders/                  One file per entity type — the actual create-or-skip logic
    ├── company.seeder.ts
    ├── branch.seeder.ts
    ├── department.seeder.ts
    ├── permission.seeder.ts
    ├── role.seeder.ts
    ├── counter.seeder.ts
    ├── setting.seeder.ts
    ├── approvalMatrix.seeder.ts
    └── superAdmin.seeder.ts
```

`seeders/` holds one file per entity so each stays small and readable; `seedRunner.ts` is the only thing that composes them, in dependency order (Company → Branch → Departments; Permissions → Roles; Company → Approval Matrix; Roles + Company → Super Admin).

## Troubleshooting

- **"Missing required environment variable SUPER_ADMIN_PASSWORD"** — set it in `backend/.env`. This is intentional: the seed will never fall back to a hardcoded password.
- **"Super Admin role not found — seed roles before seeding the Super Admin user"** — you ran something that reached the Super Admin step without roles existing (shouldn't happen via `npm run seed`, but could if you're calling `seedRunner.ts` functions directly out of order).
- **Validation reports a count mismatch after a manual/partial run** — expected if you only ran `seed:masters`/`seed:roles`/`seed:permissions`; run `npm run seed` for the full picture.
- **GSTIN/PAN validation errors on Company** — the regexes match real GSTIN/PAN formats exactly; if you set `COMPANY_GSTIN`/`COMPANY_PAN` in `.env`, they must be correctly formatted (15-char GSTIN, 10-char PAN).
