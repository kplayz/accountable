# Spec: Accountable

This spec describes Accountable as it stands today: the problem it solves, what it does, how it looks and how it's built. It is the authority on how the product behaves. It follows `docs/TECH_STACK.md` and the brand skill (`.claude/skills/BRAND/SKILL.md`).

Each change has its own folder, `docs/changes/<branch name>/`, with an `intent.md` that says what the change is for and a `plan.md` that says how it's built. A change updates this spec on its own branch, so that once the change merges, the spec describes the product with it.

Code comments and tests cite section numbers such as "3.7", rule numbers such as "R12" and quality numbers such as "Q7". Keep those numbers stable: add a new rule at the end of its list instead of renumbering the others.

## 1. The product

### 1.1 The problem

A small consulting and services business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### 1.2 What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It feels sharp, modern and professional, and is a pleasure to use.

It has five sections:

- **Dashboard**, the landing page: how sales are going at a glance.
- **Organizations**: the companies we do business with.
- **Contacts**: the people we deal with, including leads and customers.
- **Deals**: the potential sales.
- **Pipeline**: the deals as cards on a board, one column per stage.

It comes with realistic sample data for a consulting and services firm, so every screen looks alive the first time it starts (3.8).

### 1.3 Who uses it

One salesperson at a small consulting and services firm, selling projects and retainers, uses Accountable on their own computer every day. The rest of the sales team joins later. No other systems are connected to it.

### 1.4 What it doesn't do yet

- sign-in, user accounts or several users
- a layout for phones
- following the device's own light or dark setting
- AI features
- email, calendar or phone integrations
- currencies other than US dollars
- reports beyond the dashboard
- tags or custom fields
- changing the pipeline stages
- importing or exporting data

Section 4 says how sign-in, sharing and hosting are expected to come.

## 2. Requirements

### 2.1 Records

There are four kinds of record. An organization has many contacts and many deals.

**Organization**: a company we do business with.

| Field | Kind | Required | Rules |
|---|---|---|---|
| Name | text | yes | up to 200 characters |
| Website | text | no | shown as a link; `https://` is added if it's left off |
| Industry | text | no | free text; the form suggests industries already in use |
| Notes | long text | no | |

**Contact**: a person we deal with. A lead is a contact with the lead status, so there's no separate list of leads.

| Field | Kind | Required | Rules |
|---|---|---|---|
| Name | text | yes | up to 200 characters |
| Email | text | no | must look like an email address |
| Phone | text | no | |
| Job title | text | no | |
| Organization | link | no | someone like a freelancer has none |
| Status | lead, qualified or customer | yes | starts as lead unless another is chosen |

**Deal**: a potential sale, such as a project or a retainer.

| Field | Kind | Required | Rules |
|---|---|---|---|
| Name | text | yes | up to 200 characters |
| Organization | link | yes | |
| Main contact | link | no | must belong to the deal's organization |
| Stage | New, Qualified, Proposal, Negotiation, Won, Lost | yes | |
| Value | whole US dollars | yes | 0 to 100,000,000 |
| Probability of close | whole percent | yes | 0 to 100; set from the stage, can be changed by hand |
| Close date | date | yes | expected while the deal is open, actual once it's won or lost; it changes only when someone edits it, which includes answering the board's close date question (2.3) |

**Activity**: something that happened, or needs to happen, with a contact or deal.

| Field | Kind | Required | Rules |
|---|---|---|---|
| Type | note, call or email | yes | the app also adds two automatic kinds: stage move and became a customer |
| Relates to | one contact or one deal | yes | exactly one of the two |
| Description | long text | yes | |
| When | date and time | yes | defaults to now |
| Follow-up date | date | no | |
| Done | yes or no | | only applies when there's a follow-up date |

### 2.2 Rules

These rules hold however a change is made: by dragging, through a form, or through the API.

**Stages and probability**

- **R1.** The stages, in order, are New, Qualified, Proposal, Negotiation, Won and Lost. The first four are open.
- **R2.** Each stage has a usual probability of close: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%.
- **R3.** When a deal's stage changes, its probability becomes the new stage's usual probability, unless the same change sets a probability by hand. In the deal form, choosing a stage fills in its probability, which the user can then change.
- **R4.** A new deal gets its stage's usual probability unless one is set by hand.
- **R5.** Every change of stage adds an automatic entry to the deal's timeline, such as "Moved from Proposal to Negotiation". Moving a card within its own column only changes its place.
- **R6.** When a deal moves to Won, or is created at Won, and its main contact isn't a customer, the contact becomes a customer. An automatic entry goes on the contact's timeline: "Became a customer when Website rebuild was won." Moving the deal out of Won doesn't change the contact back.

**Late and closed deals**

- **R7.** A deal is late when it's open and its close date is before today.
- **R8.** The Won and Lost columns show only deals whose close date is no more than 30 days before today. That includes close dates in the future. Every deal stays in the Deals table.

**Order on the board**

- **R9.** Each column keeps its own order. A dropped card stays exactly where it was dropped, in a new column or its own, after a refresh and after a restart.
- **R10.** A new deal goes to the top of its stage's column. So does a deal whose stage changes through the deal form.

**Main contact**

- **R11.** A deal's main contact must belong to the deal's organization. Changing a deal's organization clears the main contact unless a contact from the new organization is chosen.
- **R12.** Changing a contact's organization removes them as main contact from deals at their old organization. Before saving, the edit dialog warns, for example "Dana Reyes will be removed as main contact from 2 deals at Harbor Health."

**Deleting**

- **R13.** Deleting always asks first. The dialog names the record and says what will happen to the linked records, with counts.
- **R14.** Deleting an organization deletes its deals and every activity on those deals. Its contacts are kept with no organization, along with their own activities.
- **R15.** Deleting a contact deletes the activities logged on them, including automatic entries. The deals where they're main contact are kept with no main contact.
- **R16.** Deleting a deal deletes the activities logged on it.
- **R17.** A note, call or email can be edited, and deleted after confirming. Automatic entries can't be edited or deleted. They go only when their deal or contact is deleted.

**Timelines**

- **R18.** A deal's timeline shows the activities on that deal.
- **R19.** A contact's timeline shows the activities on that contact, plus the activities on deals where they're the current main contact. If a deal's main contact changes, the deal's past activity moves to the new contact's timeline.
- **R20.** An organization's timeline shows the activities on its contacts and its deals.
- **R21.** Timelines are newest first by "when", and an entry added later comes first when two times match. On a contact's or organization's timeline, each entry says which contact or deal it's on.

**Follow-ups**

- **R22.** A follow-up that isn't done is overdue when its date is before today. It's coming up when its date is today or in the 7 days after today.
- **R23.** A follow-up shows on the dashboard until it's marked done, either on the dashboard or on the timeline. It can be marked not done again on the timeline. Clearing a follow-up's date also clears "done".

**Today**

- **R24.** "Today" and "this month" mean the date on the computer running Accountable.

### 2.3 Screens

A sidebar links to the five sections, with the dark mode switch at its bottom (2.7). Every record name on any screen links to that record's page. The one exception is the organization on a pipeline card: the whole card links to its deal, and a link can't contain another link.

Each record's page has Edit and Delete in its header. Deleting a record from its own page goes back to its section's list.

**Dashboard** (`/`), the landing page

- Today's date, under the title.
- Four figures:
  - open pipeline, as value and number of deals
  - expected revenue
  - won this month, as value and number, with last month's figure beside it
  - win rate over the last 12 months, with the numbers won and lost under it, or "No closed deals yet" when there are none
- A line chart of revenue won per month over the last 12 months, including this one.
- A bar chart of deals won per month over the same months.
- A funnel showing the value that reached each stage, from New to Won.
- Follow-ups in two lists, Overdue and Coming up. Each item shows its description, the contact or deal it's for, its date and a box to mark it done.
- Recent activity: the latest 10 timeline entries from anywhere, automatic ones included.
- Section 3.7 defines every figure.

**Organizations** (`/organizations`)

- The table has columns for name, industry, website, number of contacts and number of open deals, and an "Add organization" button. Websites show without their `https://` and open in a new tab.
- An organization's page (`/organizations/:id`) shows:
  - its details and notes
  - its contacts, with "Add contact" set to this organization
  - its deals, with "Add deal" set to this organization
  - its timeline
  - Edit and Delete

**Contacts** (`/contacts`)

- Above the table there's a status filter (All, Leads, Qualified, Customers) with a count on each. The filter is kept in the URL.
- The table has columns for name, organization, job title, email, phone and status.
- "Add contact" starts with the status the filter is showing.
- In the contact form, the organization can be left empty. Changing it shows the R12 warning before saving.
- A contact's page (`/contacts/:id`) shows:
  - their details and organization
  - the deals where they're main contact
  - their timeline, with "Log activity"
  - Edit and Delete

**Deals** (`/deals`)

- The table has columns for name, organization, main contact, stage, value, probability and close date. A late deal's close date shows in the alert color with a "Late" label.
- There's an "Add deal" button.
- In the deal form, choosing a stage fills in its probability (R3), and the main contact picker lists only people at the chosen organization (R11).
- A deal's page (`/deals/:id`) shows:
  - its details, including its expected revenue (value times probability), and a "Late" label if it's late
  - its timeline, with "Log activity"
  - Edit and Delete

**Pipeline** (`/pipeline`)

- Above the board: the total value and the expected revenue of all open deals, and how many there are.
- Six columns, one per stage. Each column's heading shows the stage, the number of deals and their total value. Open columns also show their expected revenue. Won and Lost show figures for the deals they're showing, the last 30 days.
- Each card shows the deal's name, organization, value and close date, and a "Late" label if it's late. Clicking a card opens the deal's page.
- A card can be dragged to any place in any column:
  - by mouse: a drag starts once the pointer has moved 5px, so a click still opens the deal
  - by keyboard: Space picks the card up, the arrow keys move it, and Space drops it
  - a screen reader hears which card was picked up, where it is as it moves, and where it lands
- All figures update as soon as the card is dropped. If saving fails, the card goes back and a message says so.
- When a card is dropped in Won or Lost from another column, and its close date isn't today, the board asks about the close date. Without this, a late deal dragged to Won would leave the board at once, and a deal won early wouldn't show on the charts until its expected month.
  - The move is saved straight away, like any other move, and a dialog asks "Set the close date to today?" It shows the current date and has two buttons, such as "Set to Dec 3, 2026" and "Keep Oct 2, 2026".
  - If the current date is more than 30 days ago, the dialog also says that keeping it takes the deal off the board.
  - Closing the dialog keeps the date.
  - The deal form doesn't ask, because its close date can be changed in the same edit.
- The header's "Add deal" starts the deal at New. Each column also has an "Add deal" button, and the new deal starts at that column's stage.

**Any other address** shows "Page not found" with a link to the dashboard.

### 2.4 Every table

- A search box filters the rows as you type, matching any text in the columns shown, whatever the case. A new search goes back to the first page.
- Clicking a column heading sorts by it, and clicking again reverses the order. Tables start sorted by name, except Deals, which starts by close date with the soonest first.
- An "Add" button opens a dialog for the new record.
- Each row has Edit, which opens the same dialog, and Delete, which opens the confirm dialog. Clicking anywhere else on the row opens the record's page.
- Tables show 50 rows a page, with page controls when there are more. That keeps them quick with 2,000 contacts.
- When nothing matches, the table says so in a short line, for example "No deals match "acme"."

### 2.5 Logging activity

- Contact and deal pages have "Log activity". It takes a type (Note, Call or Email), a description, when it happened (defaulting to now) and an optional follow-up date.
- Each entry in a timeline has an icon for its kind: note, call, email, stage move or became a customer.
- Each note, call or email in a timeline has Edit and Delete. A follow-up shows its date, in the alert color if it's overdue, and a box to mark it done.

### 2.6 Quality

- **Q1. Offline.** The app makes no requests beyond the computer it runs on: no CDNs, web fonts or analytics. It needs no internet connection to use.
- **Q2. Saved.** Every change is written to the database file. It's still there after a refresh or a restart.
- **Q3. Quick.** With 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities, every screen is ready within a second on a typical laptop, and a card moves the moment it's dropped.
- **Q4. Browsers and screens.** It works in current Chrome and Edge, on laptop and desktop screens 1280 by 720 and larger.
- **Q5. Commands.** `npm run dev`, `npm test`, `npm run seed`, `npm run check` and `npm run format` work the same on Mac, Linux and Windows.
- **Q6. Clean console.** Normal use leaves no errors or warnings in the browser console.
- **Q7. Local only.** The backend listens only on 127.0.0.1, so other computers on the network can't reach it. It answers only requests addressed to 127.0.0.1 or localhost, on any port, and any other host gets 400. So a web page that points its own name at 127.0.0.1 (DNS rebinding) can't read the data either.
- **Q8. Accessible basics.** Everything can be reached by keyboard, focus is visible, form fields have labels, and text has a contrast of at least 4.5:1, in light mode and in dark mode.

### 2.7 Dark mode

- Light mode is the default. A "Dark mode" switch at the bottom of the sidebar, on every page, turns dark mode on and off.
- The switch changes the whole app at once, without a reload: every section, and the dialogs, menus, pickers, tooltips, charts and messages.
- The app remembers the choice in this browser, after a refresh and after a restart. Chrome and Edge each keep their own. It's a display setting, so it isn't in the database, and `npm run seed` leaves it alone.
- A reload in dark mode is dark from the start, with no flash of light mode first.
- The app doesn't follow the device's own light or dark setting.

## 3. Design

### 3.1 Architecture

```
Browser: React app (Vite dev server, 127.0.0.1:5173)
   |   /api/...  JSON, proxied by Vite to the backend
FastAPI backend (127.0.0.1:8000)
   |   SQLAlchemy Core
SQLite file: data/accountable.db
```

- The backend owns every rule in 2.2. The frontend repeats only what it needs to respond at once: the board's figures, late labels, the 30-day window and the probability filled in by the stage.
- On start, the backend creates any missing tables. If the database is new, meaning it had no `organizations` table, it fills it with the sample data, in the same transaction as the tables, so a first start that stops halfway leaves nothing behind. It never decides by whether the tables are empty, so a user who deletes everything doesn't get the sample data back on the next start.
- Every SQLite connection switches foreign keys on (`PRAGMA foreign_keys = ON`), so the database enforces the deletes in 3.3. Rules that aren't simple cascades, such as R6 and R12, run in the backend inside the same transaction as the change.
- Each request gets one connection inside one transaction. The database runs in WAL mode with a 5-second busy timeout. A request that changes data takes the write lock as its transaction starts (`BEGIN IMMEDIATE`), and so does `npm run seed`, so two saves made at the same moment wait their turn instead of one failing with "database is locked". Reads still run side by side.
- The database path comes from the `ACCOUNTABLE_DB` environment variable and defaults to `data/accountable.db` under the repo root. The `data/` folder is made when the database is first opened, and it's git-ignored.

### 3.2 Repository layout

```
package.json          npm scripts; workspaces: ["frontend"]
pyproject.toml        Python project, ruff and coverage settings; uv.lock beside it
eslint.config.mjs     ESLint for frontend/, e2e/ and .claude/hooks/
.prettierrc.json      Prettier
.gitleaks-worktree.toml  what gitleaks skips on disk (3.9)
.gitattributes        LF line endings everywhere
lefthook.yml          the pre-commit hook (3.9)
.github/workflows/ci.yml  CI on GitHub Actions (3.9)
.claude/
  settings.json       Claude Code's permissions and hooks (3.9)
  agents/             the reviewer and ui-check subagents (3.9)
  hooks/              the hooks' scripts
  skills/BRAND/       the brand skill
backend/
  main.py             FastAPI app, routers, startup, the health check
  db.py               engine, table definitions, connection setup
  settings.py         database path, today()
  rules.py            stages, probabilities, moves, what a delete affects
  timeline.py         the timeline queries, shared by the routes and the dashboard
  schemas.py          Pydantic request and response models
  api/                one module per kind of record, plus dashboard.py
  seed.py             sample data; run with `uv run python -m backend.seed`
  tests/              pytest
frontend/
  index.html          sets the saved mode before the page draws (3.5)
  src/app/            routes, layout, sidebar, the dark mode switch
  src/api/            fetch client and TanStack Query hooks
  src/components/     shared pieces (listed in 3.5)
  src/pages/          one per screen
  src/lib/            money, dates, stages: plain functions with unit tests
  src/styles/         brand tokens, for light and dark mode
e2e/                  Playwright Test config and tests
data/                 the database file (git-ignored)
docs/
  spec.md             this file
  changes/<branch>/   each change's intent.md and plan.md
  mockups/            the design mockups (3.11)
  STATUS.md           what's done, and how to install and run
  REVIEW.md           the review policy
  IMPROVE.md          improving the harness at Deploy, before the merge
  TECH_STACK.md       the stack
```

### 3.3 Database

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

### 3.4 API

All routes are under `/api` and use JSON.

- An unknown record gets 404.
- Invalid input gets 422, with a message for each field.
- A change that a rule refuses gets 409, such as editing an automatic entry.
- A request addressed to any host but 127.0.0.1 or localhost gets 400 (Q7).
- `PATCH` changes only the fields it's sent.

| Route | Does |
|---|---|
| `GET /health` | answers `{"status": "ok"}`, so the dev command and the tests know the backend is up |
| `GET /organizations` | all organizations, with numbers of contacts and open deals |
| `POST /organizations` | adds one |
| `GET /organizations/{id}` | one organization, with its contacts and deals |
| `PATCH /organizations/{id}` | edits it |
| `DELETE /organizations/{id}` | deletes it (R14) |
| `GET /organizations/{id}/delete-impact` | counts for the confirm dialog: deals and activities deleted, contacts kept |
| `GET /organizations/{id}/timeline` | R20 |
| `GET /contacts?status=` | all contacts, or those with one status, with their organization's name |
| `POST`, `GET`, `PATCH`, `DELETE /contacts/{id}`, plus `/delete-impact` and `/timeline` | as for organizations; `GET` includes the deals where they're main contact, which the edit dialog uses to warn about R12 |
| `GET /deals` | all deals, with organization and main contact names |
| `POST /deals` | adds one (R4, R6, R10) |
| `GET`, `PATCH`, `DELETE /deals/{id}`, plus `/delete-impact` and `/timeline` | `PATCH` applies R3, R5, R6, R10 and R11 |
| `POST /deals/{id}/move` | body `{ stage, before_id }`: puts the deal just above `before_id` in that column, or at the bottom when it's null; applies R3, R5 and R6 when the stage changes; a `before_id` that isn't in that column gets 422 |
| `POST /activities` | logs a note, call or email on a contact or a deal; automatic entries can't be created this way |
| `PATCH /activities/{id}` | edits one, including marking its follow-up done |
| `DELETE /activities/{id}` | deletes one; 409 for automatic entries |
| `GET /dashboard` | every figure on the dashboard (3.7) |

`move` uses `before_id` instead of a position number, so the hidden Won and Lost cards older than 30 days never throw out where a card lands.

### 3.5 Frontend

**Libraries.** These are popular and well supported, per the tech stack:

| Job | Library |
|---|---|
| Routing | React Router |
| Data from the API, caching, instant updates | TanStack Query |
| Tables: search, sorting, pages | TanStack Table |
| Charts | Recharts |
| Drag and drop, with keyboard support | dnd-kit (core and sortable) |
| Dialogs, menus, selects | Radix UI, through shadcn/ui components restyled to the brand |
| Searchable pickers for organization and contact | cmdk |
| Forms and validation | React Hook Form with Zod |
| Messages | Sonner |
| Dates | date-fns |
| Icons | Lucide |
| Styling | Tailwind CSS, with the brand's colors and fonts as its theme |
| Fonts, bundled so they work offline (Q1) | Fontsource: Instrument Sans, Instrument Serif, JetBrains Mono |

**Routes.** The routes are those in 2.3.

**Data.**
- Pages load their data through query hooks. If a page's data fails to load, it says so, such as "Couldn't load deals. Try again.", with a Try again button.
- After a change, the data that depends on it is reloaded. For example, moving a deal reloads deals, the dashboard and the timelines.
- Board moves update the screen first and then save. If the save fails, the screen goes back to how it was and a message explains.
- A form shows the backend's 422 messages on the fields they're about. An edit sends only the fields that changed.

**Light and dark.** Dark mode (2.7) needs no library.
- Every color is a token: a CSS variable in `src/styles/index.css`. The light values sit in Tailwind's `@theme`, and the dark values in one block that applies when `<html>` has the `dark` class. Components, stage colors and charts only name tokens, never a color value, so a color changes in that file alone. Recharts gets them as `var(--color-…)`, so the charts switch with the rest of the page.
- The `dark` class also sets the browser's `color-scheme` to dark, so the scrollbars and the date and time pickers turn dark too.
- The choice is saved in the browser's `localStorage` under `accountable-theme`, as `light` or `dark`. A missing or unknown value, or storage that can't be read, means light, with nothing in the console.
- A few lines of script in `index.html` read the saved choice and set the class before the page draws, so a reload in dark mode doesn't flash light first. The switch sets the class and saves the choice.

**Shared pieces.**
- `DataTable` and one record dialog per kind of record (`OrganizationDialog`, `ContactDialog`, `DealDialog`), used for both adding and editing.
- `ConfirmDelete`, which fetches the delete impact and writes the sentence.
- `Timeline` and `ActivityForm`.
- `RecordLink`, which every record name goes through, and `RecordPicker`, the searchable picker for an organization or contact.
- `StatusFilter`, `StagePill`, `StatusPill`, `LateLabel`, `Money` and `DateText`.
- `Panel`, `PageHeader`, `EmptyState` and `QueryState`, which shows the loading failure above.
- `ThemeToggle`, the sidebar's dark mode switch.

### 3.6 Visual design

The brand comes before any general design advice. The app has a light mode, the default, and a dark mode (2.7). Each section below describes light mode and then what changes in dark mode. The brand sets dark mode's surfaces: a `#04232E` page with black panels and cards, and Sea Mist ink.

**Colors**

| Token | Light | Dark | Used for |
|---|---|---|---|
| page | `#F0F4F5` | `#04232E` | page background |
| panel | `#FFFFFF` | black `#000000` | panels and cards |
| raised | `#FFFFFF` | Midnight `#073B4C` | dialogs, tooltips and messages |
| popover | `#FFFFFF` | black `#000000` | menus and pickers |
| ink | Midnight `#073B4C` | Sea Mist `#CDD8DB` | text and headings |
| ink-muted | `#4E6E78` | `#8FA9B1` | secondary text, table headings, axis labels |
| sidebar | Midnight, with Sea Mist `#CDD8DB` text | the same | navigation |
| primary | Sea Green `#06D6A0`, Midnight text | the same | main buttons, the active link, Won, the main chart series |
| secondary | Marigold `#FFC145`, Midnight text | the same | second chart series, Qualified |
| tertiary | Coral `#F78C6B`, Midnight text | the same | third chart series, Proposal |
| information | Cerulean `#118AB2` | the same | New, leads, the focus ring in light mode (Sea Green in the sidebar) |
| alert | Raspberry `#EF476F` | the same | late deals, overdue follow-ups, deleting |

- In dark mode, things that float above the page are Midnight instead of black. Shadows don't show on black, so a black dialog over a black panel would have no visible edge. Menus and pickers only open inside dialogs, so they go the other way, to black: a Midnight list on a Midnight dialog would have no edge either.
- The smaller tokens have dark values too: grid lines `#12323C`, row hover `#0E2730`, and `#163A45` for the drag slot and for hover on controls filled with the page color. Shadows are black in dark mode, and stronger than in light mode, since a faint Midnight shadow doesn't show on the dark page. Each shadow's color is a token, because Tailwind copies a shadow's color into its CSS when it builds.

**Text shades.** These are for small text, and each has a contrast of at least 4.5:1 on every surface it sits on. In light mode, the brand darkens Sea Green and Marigold for small text on white, and Coral, Cerulean and Raspberry are too light on white as well, so all five have a darker shade. In dark mode, the brand lightens them for small text on black, the dark page and Midnight. Labels and pills use a tint of the color behind text in its shade: a light tint in light mode and a dark one in dark mode.

| Color | Light mode text shade | Dark mode text shade | Dark mode tint |
|---|---|---|---|
| Sea Green | `#037A5C` | `#4FE3BC` | `#023C2D` |
| Marigold | `#946200` | `#FFD27A` | `#473613` |
| Coral | `#B4492A` | `#FFA88D` | `#45271E` |
| Cerulean | `#0B6E8F`, also used for links | `#5CC3E6`, also used for links and the focus ring | `#06303E` |
| Raspberry | `#C8234F`, also the fill for delete buttons, with white text | `#FF7C9A`; delete buttons keep the `#C8234F` fill with white text | `#43141F` |

**Stages and statuses.** Six stages share the five brand colors, with grey for Lost. Raspberry isn't a stage color: it's kept for things that need attention. These colors are the same everywhere: pills, column headings, the funnel.

| Stage | Color | | Status | Color |
|---|---|---|---|---|
| New | Cerulean | | Lead | Cerulean |
| Qualified | Marigold | | Qualified | Marigold |
| Proposal | Coral | | Customer | Sea Green |
| Negotiation | Midnight | | | |
| Won | Sea Green | | | |
| Lost | grey `#9DB0B6` | | | |

In dark mode two stages change, because Midnight barely shows on the dark page and black panels. Negotiation becomes Sea Mist `#CDD8DB`, and Lost becomes the darker grey `#4E6E78`, so the two greys don't look alike. The other stages and the statuses keep their colors. Negotiation's pill is Sea Mist text on a dark grey `#393C3D`, and Lost's is ink-muted text on `#2C3133`.

On the board, each column heading is filled with its stage color. New's heading uses the darker Cerulean `#0B6E8F`, so its white text is readable. Negotiation's heading has white text on Midnight, and the others have Midnight text. In dark mode, Negotiation's heading has Midnight text on Sea Mist, and Lost's has white text on its darker grey.

**Type**

- **Instrument Sans** is used for everything by default:

  | Use | Size and weight |
  |---|---|
  | Page titles | 28px semibold |
  | Section headings | 18px semibold |
  | Body text | 14px |
  | Small labels | 12px medium |

- **JetBrains Mono** is used for money, percentages, counts and the dashboard's figures. In tables, money and percentages are right-aligned.
- **Instrument Serif** is only an accent: today's date at the top of the dashboard, and the line in an empty state.

**Shapes**

- Panels are white on the grey page, or black on the dark page in dark mode, with 16px corners and no outline or shadow.
- Board cards are compact, with 10px corners, a small shadow and 6px between cards.
  - A late card has its "Late" label in its top right corner and its close date in the darker Raspberry.
  - A card being dragged lifts and tilts slightly, with a larger shadow. Its old place fades, and a grey slot shows where it will land.
- Column headings on the board are 42px tall with 12px corners.
- Buttons and inputs have 10px corners. Inputs are filled with the page color and have no border. Focus shows as a 2px Cerulean ring. In the sidebar the ring is Sea Green in both modes, because Cerulean on Midnight only reaches about 3:1. For the same reason, dark mode's ring is the lighter Cerulean `#5CC3E6`, since its dialogs are Midnight.
- The chosen option in the status filter and in the activity type is filled with ink: white text on Midnight, or Midnight text on Sea Mist in dark mode. The status filter's count beside it is Sea Mist in light mode and the muted Midnight `#3A5B65` in dark mode.
- Dialogs sit over a backdrop that dims the page: Midnight at 40% in light mode, black at 60% in dark mode.
- Pills are fully rounded.
- Timeline icons are Midnight on light grey for notes, calls and emails, or Sea Mist on dark grey in dark mode.

**Avoid**

- Borders on one edge. That means no colored stripe down the side of a card or panel, no line under the top of the page, and no lines between table rows. Rows are separated by spacing and a grey fill on hover.
- Gradient fills. The area under the line chart is a flat Sea Green wash.

**Layout**

- **Sidebar:** 224px of Midnight in both modes, with the wordmark at the top, the five sections with icons below it, and the dark mode switch pinned to the bottom. The brand has no logo, so the wordmark is the name "Accountable". The active section sits on a Sea Green pill with Midnight text. The switch is a moon icon, the label "Dark mode" and a small switch: a faint white track when off, and Sea Green with a Midnight knob when on.
- **Main area:** 32px padding. Each page has a header row with the title and its main button, and the content sits in panels 20px apart, as in the chosen mockup.
- **Screen sizes:** the layout is designed for screens 1280 to 1920px wide. If the window is too narrow for six columns, the board scrolls sideways inside its own area, and the page itself never does. The page keeps the scrollbar's space even when it doesn't scroll, so a column that grows during a drag can't shift the board sideways.
- **Tables:** cells have 10px of space on each side. In the Contacts table, names and phone numbers stay on one line, and an email address breaks only before the @ when space is short.
- **Dashboard:**
  - The title "Dashboard" comes first, with today's date under it.
  - Then a row of four figures, and the revenue line chart across the full width.
  - Then three columns: the funnel above the bar chart, then follow-ups, then recent activity.
- **Pipeline:**
  - The header holds the title, the board's three figures (open pipeline, expected revenue and open deals) and "Add deal".
  - Below it are six columns of equal width. Each column has, from the top:
    - a heading bar filled with the stage color, with the stage name and the number of deals
    - its total value, with its expected revenue on the next line ("Last 30 days" for Won and Lost)
    - an "Add deal" button
    - its cards
- **Reference:** `docs/mockups/d-chosen.html` shows the dashboard and the pipeline as they look in light mode (3.11).

**Charts**

- **General:** the brand fonts, faint horizontal grid lines only, no frame, and axis labels in ink-muted at 12px. Money axes use short amounts such as $50k. Tooltips are raised panels with the full amounts. Charts take every color from the tokens, so they follow the mode like the rest of the page.
- **Line chart:** a 2px Sea Green line over a flat Sea Green wash, light in light mode and dark in dark mode, with points on hover. Only the best month and the current month ("So far") have labels.
- **Bar chart:** Sea Green bars, at most 24px wide, with 4px rounded tops. The current month is fainter because it isn't over yet. Only the best month and the current month show their numbers.
- **Funnel:** a tapering funnel with one band per stage, from New to Won, in the stage colors and with 3px gaps between bands. Beside each band are the stage name, its value, its number of deals and the share carried on from the stage before. A note under the funnel explains the percentages.
- **Brand colors in charts:** the brand's colors are light against white, and Marigold and Coral are close to each other. So every band and highlighted point has a text label, and color is never the only way to tell stages apart.

**Words**

- Labels are short and plain, in sentence case: "Add deal", "Log activity", "Mark done", "Delete organization". There are no exclamation marks.
- Money always shows its currency: `$125,000`. Short forms such as `$1.2M` appear only on chart axes and in the dashboard's figures, with the full amount on hover.
- Dates look like `Dec 3, 2026`, and times like `2:15 PM`.
- Delete dialogs spell things out:
  - "Delete Harbor Health? This also deletes its 4 deals and the 23 activities on them. Its 6 contacts are kept, with no organization. This can't be undone."
  - "Delete Dana Reyes? The 9 activities logged on this contact are deleted. The 2 deals where they're main contact are kept, with no main contact. This can't be undone."
- A short message confirms each save and delete, such as "Added Harbor Health" or "Deleted Website rebuild".
- Errors say what failed and what to do: "Couldn't save the deal. Try again."

### 3.7 Dashboard figures

"The last 12 months" means this calendar month and the 11 before it. All of these come from `GET /api/dashboard`.

| Figure | Definition |
|---|---|
| Open pipeline | total value and number of open deals |
| Expected revenue | total of value × probability ÷ 100 over open deals, rounded to whole dollars |
| Won this month | total value and number of Won deals with a close date this month; last month's total beside it |
| Win rate | Won ÷ (Won + Lost), counting deals with a close date in the last 12 months |
| Revenue won (line) | total value of Won deals per month of close date, over the last 12 months |
| Deals won (bars) | number of Won deals per month of close date, over the same months |
| Funnel | over open deals and deals with a close date in the last 12 months: for each of New, Qualified, Proposal, Negotiation and Won, the total value of deals whose furthest stage is that one or later. So lost deals still show how far they got |
| Follow-ups | R22: overdue ones oldest first, then coming up ones soonest first |
| Recent activity | the latest 10 timeline entries by "when" |

Expected revenue is worked out in the backend for the dashboard and in the frontend for the board. Both round once, on the total, so the two always agree.

### 3.8 Sample data

`backend/seed.py` builds the data from a fixed random seed, with every date counted from today. It's the same data each time, kept current: `npm run seed` brings the dates up to date again.

- **Organizations:** about 30, fictional, across about 10 industries, such as healthcare, retail, finance, manufacturing, education, logistics, hospitality, non-profit, software and energy. Websites use the reserved `.example` domain, so no link leads to a real company.
- **Contacts:** about 90, at every status. Three are freelancers with no organization. Every main contact of a won deal is a customer.
- **Deals:** about 70 projects and retainers, such as "Website rebuild", "Data platform migration" and "IT support retainer". Values run from $10,000 to $250,000 in steps of $500.
  - About 25 are open across New to Negotiation, closing in the next 1 to 4 months, and 4 of them are late.
  - About 30 are won across the past 12 months, with a rising trend. 4 of them closed in the last 30 days, and at least one closed this month.
  - About 15 are lost across the past 12 months. 3 of them closed in the last 30 days.
  - Each deal has stage move entries that match how it got to its stage, and its furthest stage is set to match.
- **Activities:** about 300 notes, calls and emails on contacts and deals over the past year. 5 follow-ups are overdue, 6 are due in the next 7 days, and the rest are done.
- **Board order:** each column starts in close date order.

`npm run seed` replaces everything in the database with the sample data. It works whether the app is running or not, and a refresh shows the result.

### 3.9 Commands

| Command | Does |
|---|---|
| `npm install` | once, on a new computer: installs the frontend packages, then runs `uv sync` for the Python ones, and sets up the pre-commit hook |
| `npm run dev` | starts the backend and the frontend together with `concurrently` and opens the browser on the dashboard at `http://127.0.0.1:5173`; Ctrl+C stops both |
| `npm test` | runs Vitest, then pytest, then Playwright, all three even if one fails; it ends with a table of each suite's exit code and fails if any failed |
| `npm run seed` | resets the data to the sample data |
| `npm run check` | runs every check, then every test, one at a time and all of them even if one fails: Prettier, ESLint, ruff format, ruff check, tsc, ty, gitleaks, then the three suites of `npm test`. It ends with a table of each step's exit code and fails if any failed |
| `npm run check:quick` | the same without the end-to-end tests |
| `npm run format` | fixes the formatting with Prettier and ruff format |

- Before the first `npm install`, a computer needs Node.js 24 or later, uv, and Chrome or Edge. The tests need Chrome, and `npm run check` needs gitleaks.
- The checks and their rules:
  - Prettier, 100 characters wide, formats `frontend/`, `e2e/` and `.claude/hooks/`; ruff format, also 100 wide, formats `backend/`.
  - ESLint covers `frontend/`, `e2e/` and `.claude/hooks/` with the recommended rules of ESLint, typescript-eslint, React Hooks and jsx-a11y. In `e2e/` only, an empty `{}` is allowed as a parameter, because Playwright needs one for a fixture that uses no other fixture.
  - ruff check covers `backend/` with ruff's default rules.
  - No function may have a cyclomatic complexity over 15: ESLint's `complexity` rule and ruff's C901.
  - tsc checks the frontend's types and ty the backend's.
  - gitleaks scans git history with its default rules, then the files on disk with `.gitleaks-worktree.toml`, which skips only the git-ignored `.env` and `.venv/`. A committed `.env` still fails the history scan.
  - TypeScript 7 has no JavaScript API, so typescript-eslint reads the code with TypeScript 6, installed at the root as `typescript` (an alias of `@typescript/typescript6`). The frontend's own `tsc` is TypeScript 7.
- The hooks:
  - Before each commit, lefthook's pre-commit hook formats the staged files that `npm run format` covers and adds them back to the commit. Then, all at once, it runs ESLint and ruff check on the staged files, tsc and ty on the whole app, since a change in one file can break the types in another, and gitleaks with its default rules on the staged changes. It skips the tests, so it stays quick. A failure stops the commit. `git commit --no-verify` skips the hook.
  - When Claude Code finishes a turn, `.claude/hooks/check-on-stop.mjs` runs `npm run check:quick`. If a step fails, Claude gets that step's output and carries on to fix it. It blocks once a turn at most: when Claude stops again, the hook lets it stop without running the checks again.
  - Before Claude Code edits a file or runs a shell command, `.claude/hooks/protect-env.mjs` refuses any change to a file named `.env`, in any folder and in any case. It also refuses any shell command that names `.env`, because a command's text can't show whether it reads or writes. `.env.example` and other names are unaffected. If the hook itself fails, the edit or command is blocked.
- The subagents, in `.claude/agents/`. Both run on Sonnet and change nothing:
  - `reviewer` reviews a branch, a commit or a range of commits against `docs/REVIEW.md` and reports Important findings, then at most five nits. It has Read, Grep, Glob and Bash. Before each of its shell commands, `.claude/hooks/reviewer-read-only.mjs`, set in its own file, lets through only commands that read: git's `diff`, `log`, `show`, `status`, `grep`, `blame`, `shortlog`, `ls-files`, `ls-tree`, `cat-file`, `rev-parse`, `rev-list`, `merge-base`, `describe`, `range-diff` and `branch` to list, and `cat`, `head`, `tail`, `wc`, `ls`, `pwd`, `cd`, `echo`, `cut`, `tr`, `diff`, `grep`, `rg`, `find`, `sort` and `uniq`, joined by `|`, `&&` or `;`. It refuses a redirection into a file, a command inside another, a variable set in front of a command, the options of those programs that write a file or run another program (such as `--output`, `find -delete` and `rg --pre`), PowerShell, and anything it can't read for certain. It checks each word as written, so it also refuses a `$` outside single quotes and an unquoted `{` or `}`, which the shell would rewrite before running, as `--outpu{t,t}=x` becomes `--output=x`. A wildcard such as `*` is allowed, since it only becomes the names of files already there. If the hook itself fails, the command is blocked. Claude Code runs a subagent's own hooks only once the folder is trusted.
  - `ui-check` opens the app that `npm run dev` is running with the Playwright MCP server (`.mcp.json`), and checks each page of 2.3 at 1280 by 720, in light mode and then dark mode, against the brand skill and this spec. It saves a full-page screenshot of each in `.playwright-mcp/`, which git ignores, reads the console and the network requests, measures fonts and colors in the page, and reports what's broken and what's off-brand. It has Read, Grep, Glob and the browser tools it needs, but none that types into a form or drags. It doesn't add, change or delete data, and it leaves dark mode as it found it.
- CI: on every push to any branch, GitHub Actions runs `.github/workflows/ci.yml`, one job named `check` on GitHub's Ubuntu runner. It uses no secrets.
  - First it installs gitleaks, a pinned version checked against its SHA-256, and scans the whole git history, so a leaked secret fails the run before anything else is installed.
  - Then it installs Node.js 26 and the latest uv, runs `npm ci` and `npm run check:quick`: every check and the unit tests, without the end-to-end tests. Those run only through `npm run check` or `npm test` on a computer of the owner's.
- `docs/STATUS.md` has an "Install and run" section with these steps, written for someone non-technical.

### 3.10 Testing

- **Vitest** covers:
  - the functions in `src/lib`: money format, dates, late, the 30-day window, board figures and moves, stage probabilities, search, websites, the form schemas and the dashboard's wording
  - the confirm-delete wording, the status filter, the data table, the activity form, and when the close date question appears and what it says
  - the dark mode switch: it starts light, switches both ways by click and by Space, saves the choice, starts from a saved choice, and keeps working when the choice can't be saved
  - the script in `index.html`, run from the file itself: dark for a saved `dark`, light for `light`, nothing saved, an unknown value or storage that can't be read, and it reads back what the switch saved
  - the colors, worked out from the tokens in `index.css` whether or not a screen shows them: in both modes, every text color on every surface it sits on, each pill's text on its tint and each column heading's text on its fill reach 4.5:1. Every token the stages and charts name exists. And no color value outside `index.css`, and no `dark:` class
  - every screen, dialog and form through what a person sees and does, with only `fetch` stubbed: the record and list pages, the dashboard and its charts, the pipeline board with keyboard and mouse moves, the app's routes and sidebar, and the API client
  - It runs in a time zone west of UTC, so a date that slips by a day shows up.
- Both unit test suites measure coverage, and each fails below 80%: Vitest on lines, branches, functions and statements of `frontend/src` (tests and test helpers aside), and pytest on lines and branches of `backend/` (its tests aside).
- **pytest** runs against a temporary database with a fixed "today", set through `ACCOUNTABLE_TODAY`, which only the tests use. It covers:
  - every rule in 2.2
  - the dashboard figures for a small hand-made data set
  - delete counts and cascades
  - validation errors
  - card order after moves
  - startup, two saves at the same moment, and the hosts that are and aren't answered (Q7)
  - the sample data, on several awkward days such as the 1st of January and a leap day
  - a speed check at the full size in Q3, built by `backend/tests/fullsize.py`
  - the Claude Code hooks in `.claude/hooks/`: which edits and commands the `.env` guard refuses and which it lets through, that the stop hook sends back only the failing steps and blocks only once, and which commands the reviewer's guard lets through and which it refuses
- **Playwright Test** uses the installed Chrome (`channel: "chrome"`).
  - It starts its own backend on port 8100 and frontend on 5180, with its own database, freshly seeded before each test, so it never clashes with `npm run dev`. The speed checks use a production build of the frontend on port 5181.
  - It goes through every screen and action the way a salesperson would.
  - A dark mode test turns the switch on and checks that the page and the chart's axis labels have turned dark, reloads and checks it's still dark on every kind of page, then turns it off and checks that light mode is back after another reload (2.7).
  - A no-flash test saves dark mode and loads the production build with its script replaced by an empty one. The page is still dark, with the dark class and background, so a reload can't flash light before the app's code runs.
  - Any console error or warning fails the test, and so does any request that leaves the computer (Q1).
  - axe checks every screen and dialog for accessibility problems (Q8), in light mode and again in dark mode, once any fade on the page has finished, so it judges the colors people see.
  - When the `CI` environment variable is set, it also writes an HTML report, with the traces of failed tests, to `e2e/.tmp/report`. CI on GitHub no longer runs these tests (3.9), so nothing uses this report now. Whether to keep it is for the owner to decide.
- No test touches `data/accountable.db`.

### 3.11 Mockups

`docs/mockups/d-chosen.html`, with its screenshot `d-chosen.png` beside it, is the design the app follows: Mockup A's layout and dashboard (the Midnight sidebar, the four figures, the revenue chart across the full width and the three columns under it), with Mockup C's tapering funnel and its pipeline board, where column headings are filled with the stage color and cards are compact.

Mockups A (a sidebar workspace), B (a top bar and a Midnight hero) and C (an icon rail, with today first) were the options it was chosen from, and they stay for reference.

All the mockups load their fonts from Google Fonts for convenience. The app bundles them (3.5).

The mockups show light mode only. Dark mode follows the tokens in 3.6.

## 4. Later

Sign-in, several people sharing the same data, a record of who did what, and making Accountable available beyond the computer it runs on are expected later: Supabase for sign-in and the database, and Render for hosting (`docs/TECH_STACK.md`). Nothing is built for users or permissions yet. Two choices keep those changes small: all data goes through the API, and SQLAlchemy Core makes moving to Supabase's Postgres mostly a change of connection.
