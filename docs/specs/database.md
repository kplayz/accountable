# Database

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.3 Database

The tables are the same on SQLite and Postgres (3.1). Every table has `id`, plus `created_at` and `updated_at`. `id` is an integer primary key, except in `people`. Times (`created_at`, `updated_at` and an activity's `occurred_at`) are stored and sent as UTC in ISO 8601 with a `Z`, and the app shows them in the browser's local time. Dates (`close_date` and `follow_up_date`) are plain calendar dates, `YYYY-MM-DD`, with no time zone.

The four kinds of record, `organizations`, `contacts`, `deals` and `activities`, also have `created_by` and `updated_by` → people, for R25. They're empty only for records from before sign-in, in a database that already existed.

| Table | Columns |
|---|---|
| `people` | `id` text primary key: the person's id from Supabase, or a fixed id for each made-up person of the sample data; `email` not null; `display_name` text, null when none is set (R26). The app never deletes a person |
| `organizations` | `name` not null, `website`, `industry`, `notes` |
| `contacts` | `name` not null, `email`, `phone`, `job_title`, `organization_id` → organizations **on delete set null**, `status` not null, one of lead, qualified, customer |
| `deals` | `name` not null, `organization_id` not null → organizations **on delete cascade**, `main_contact_id` → contacts **on delete set null**, `stage` not null, `value` integer ≥ 0, `probability` integer 0–100, `close_date` not null, `position` integer (place in its column, 0 at the top), `furthest_stage` not null (for the funnel) |
| `activities` | `kind` not null, one of note, call, email, stage_change, became_customer; `contact_id` → contacts **on delete cascade**; `deal_id` → deals **on delete cascade**; a check that exactly one of the two is set; `description` not null; `occurred_at` not null; `follow_up_date`; `follow_up_done` not null, default false; `from_stage` and `to_stage` for stage moves |

- With those cascades, the database itself carries out R14 to R16.
- Indexes cover every foreign key, `deals (stage, position)`, `deals (close_date)`, `activities (occurred_at)` and `activities (follow_up_date)`.
- `furthest_stage` is the furthest of New, Qualified, Proposal, Negotiation and Won that a deal has been at. It moves forward when the deal does and never moves back. A deal created at Lost has New as its furthest stage.
- A person can't be deleted while a record names them, so a removed person's name stays on their records (R26).

**Migrations**

- Each change to the tables is an Alembic migration in `backend/migrations/versions/`, and the database keeps a record of which have run, in Alembic's `alembic_version` table. As the backend starts (3.1), `backend/migrate.py` runs any that haven't, on SQLite and on Postgres, in one transaction under the write lock, together with the sample data for a new database.
- The first migration, `0001`, makes the tables as they were before sign-in. A database made before migrations existed, such as `data/accountable.db` from before this change, has those tables but no record, so it's recorded as having had `0001`, then the rest run. It keeps all its data, and its records get empty `created_by` and `updated_by` (R25).
- On SQLite, a migration that adds a foreign key copies the table and drops the old one (Alembic's batch mode). With foreign keys on, the drop would delete every row that points at the table. So the migrations run with foreign keys off, switched before the transaction starts, since SQLite ignores the switch inside one. The transaction commits only if `PRAGMA foreign_key_check` finds no row pointing at a row that isn't there.
- Foreign keys that migrations add are named `fk_<table>_<column>`, and indexes `ix_<table>_<column>`.
- On Postgres, the migrations turn on row level security, with no policies, on every table the app makes, the migrations' own record included (Q10). A later migration that adds a table turns it on for that table too. These setup lines, like SQLite's `PRAGMA`s, are SQL text, because SQLAlchemy has no construct for them.
