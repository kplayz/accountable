# Database

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.3 Database

Every table has `id` (integer primary key), plus `created_at` and `updated_at`. Times (`created_at`, `updated_at` and an activity's `occurred_at`) are stored and sent as UTC in ISO 8601 with a `Z`, and the app shows them in local time. Dates (`close_date` and `follow_up_date`) are plain calendar dates, `YYYY-MM-DD`, with no time zone.

| Table | Columns |
|---|---|
| `organizations` | `name` not null, `website`, `industry`, `notes` |
| `contacts` | `name` not null, `email`, `phone`, `job_title`, `organization_id` → organizations **on delete set null**, `status` not null, one of lead, qualified, customer |
| `deals` | `name` not null, `organization_id` not null → organizations **on delete cascade**, `main_contact_id` → contacts **on delete set null**, `stage` not null, `value` integer ≥ 0, `probability` integer 0–100, `close_date` not null, `position` integer (place in its column, 0 at the top), `furthest_stage` not null (for the funnel) |
| `activities` | `kind` not null, one of note, call, email, stage_change, became_customer; `contact_id` → contacts **on delete cascade**; `deal_id` → deals **on delete cascade**; a check that exactly one of the two is set; `description` not null; `occurred_at` not null; `follow_up_date`; `follow_up_done` not null, default false; `from_stage` and `to_stage` for stage moves |

- With those cascades, the database itself carries out R14 to R16.
- Indexes cover every foreign key, `deals (stage, position)`, `deals (close_date)`, `activities (occurred_at)` and `activities (follow_up_date)`.
- `furthest_stage` is the furthest of New, Qualified, Proposal, Negotiation and Won that a deal has been at. It moves forward when the deal does and never moves back. A deal created at Lost has New as its furthest stage.
