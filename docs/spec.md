# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design for the build. It follows `docs/TECH_STACK.md` and the brand skill (`.claude/skills/BRAND/SKILL.md`). If this spec and the intent disagree, the intent wins until the spec is fixed.

## Concerns

### Answered

1. **Close dates on won and lost deals.** The close date still changes only when someone edits it. Without help, though, a late deal dragged to Won would disappear from the board, and a deal won early wouldn't show on the charts until its expected month. So when a card is dropped in Won or Lost, the board asks "Set the close date to today?" (section 2.3). **Agreed.**
2. **"One documented command" on a new computer.** A new computer first needs Node.js 24 or later, uv, and Chrome or Edge. Installing is a one-off step: `npm install`, which also installs the Python packages. After that, `npm run dev` is the one command, and it opens the browser on the dashboard. `docs/STATUS.md` will explain both steps (section 3.9). **Agreed.**
3. **A contact who moves to another organization.** They're removed as main contact from the deals at their old organization. The edit dialog warns first (R12). **Agreed.**
4. **A deal's activity follows its current main contact.** If a deal's main contact changes, the deal's past activity moves to the new contact's timeline (R19). **Yes.**
5. **Automatic entries are read-only.** Stage moves and "became a customer" entries can't be edited or deleted. They go only when their deal or contact is deleted (R17). **Correct.**

### Decided here (say if you disagree)

- **The fonts work offline.** The brand's fonts come from Google Fonts, but the app has to work without internet. So the same fonts are bundled with the app through the Fontsource packages, not loaded from Google.
- **Darker text colors.** The brand says to darken Sea Green and Marigold for small text. Coral, Cerulean and Raspberry are also too light for small text on white, so each one gets a darker text shade too (section 3.6). The darker Raspberry is also the fill for delete buttons, which have white text.
- **Six stages, five brand colors.** Won is Sea Green and Lost is grey. The open stages are Cerulean, Marigold, Coral and Midnight. Raspberry is kept for things that need attention: late deals, overdue follow-ups and deleting.
- **The funnel** counts each deal at every stage up to the furthest one it reached, so lost deals still show how far they got. It covers open deals and deals closed in the last 12 months.
- **Sample dates follow the calendar.** Sample data is dated from the day it's created, and `npm run seed` brings it up to date again.
- **No logo.** The brand doesn't have one, so the app shows the name "Accountable" as a wordmark.
- **Tables show 50 rows a page**, so they stay quick with 2,000 contacts.

## 1. Scope

The MVP is everything under "Proposed outcome" in `docs/intent.md`, within its constraints. The list of things "Not in the MVP" there stays out: no sign-in, dark mode, phone layout, AI, integrations, other currencies, extra reports, tags, custom fields, stage changes, import or export.

## 2. Requirements

### 2.1 Records

**Organization**

| Field | Kind | Required | Rules |
|---|---|---|---|
| Name | text | yes | up to 200 characters |
| Website | text | no | shown as a link; `https://` is added if it's left off |
| Industry | text | no | free text; the form suggests industries already in use |
| Notes | long text | no | |

**Contact**

| Field | Kind | Required | Rules |
|---|---|---|---|
| Name | text | yes | up to 200 characters |
| Email | text | no | must look like an email address |
| Phone | text | no | |
| Job title | text | no | |
| Organization | link | no | someone like a freelancer has none |
| Status | lead, qualified or customer | yes | starts as lead unless another is chosen |

**Deal**

| Field | Kind | Required | Rules |
|---|---|---|---|
| Name | text | yes | up to 200 characters |
| Organization | link | yes | |
| Main contact | link | no | must belong to the deal's organization |
| Stage | New, Qualified, Proposal, Negotiation, Won, Lost | yes | |
| Value | whole US dollars | yes | 0 to 100,000,000 |
| Probability of close | whole percent | yes | 0 to 100; set from the stage, can be changed by hand |
| Close date | date | yes | expected while the deal is open, actual once it's won or lost |

**Activity**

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
- **R23.** A follow-up shows on the dashboard until it's marked done, either on the dashboard or on the timeline. It can be marked not done again on the timeline.

**Today**

- **R24.** "Today" and "this month" mean the date on the computer running Accountable.

### 2.3 Screens

A sidebar links to the five sections. Every record name on any screen links to that record's page. The one exception is the organization on a pipeline card: the whole card links to its deal, and a link can't contain another link.

**Dashboard** (`/`), the landing page

- Four figures:
  - open pipeline, as value and number of deals
  - expected revenue
  - won this month, as value and number, with last month's figure beside it
  - win rate over the last 12 months
- A line chart of revenue won per month over the last 12 months, including this one.
- A bar chart of deals won per month over the same months.
- A funnel showing the value that reached each stage, from New to Won.
- Follow-ups in two lists, Overdue and Coming up. Each item shows its description, the contact or deal it's for, its date and a box to mark it done.
- Recent activity: the latest 10 timeline entries from anywhere, automatic ones included.
- Section 3.7 defines every figure.

**Organizations** (`/organizations`)

- The table has columns for name, industry, website, number of contacts and number of open deals, and an "Add organization" button.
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
- A contact's page (`/contacts/:id`) shows:
  - their details and organization
  - the deals where they're main contact
  - their timeline, with "Log activity"
  - Edit and Delete

**Deals** (`/deals`)

- The table has columns for name, organization, main contact, stage, value, probability and close date. A late deal's close date shows in the alert color with a "Late" label.
- There's an "Add deal" button.
- A deal's page (`/deals/:id`) shows:
  - its details, including its expected revenue (value times probability), and a "Late" label if it's late
  - its timeline, with "Log activity"
  - Edit and Delete

**Pipeline** (`/pipeline`)

- Above the board: the total value and the expected revenue of all open deals.
- Six columns, one per stage. Each column's heading shows the stage, the number of deals and their total value. Open columns also show their expected revenue. Won and Lost show figures for the deals they're showing, the last 30 days.
- Each card shows the deal's name, organization, value and close date, and a "Late" label if it's late. Clicking a card opens the deal's page.
- A card can be dragged to any place in any column, by mouse or by keyboard. All figures update as soon as the card is dropped. If saving fails, the card goes back and a message says so.
- When a card is dropped in Won or Lost from another column, and its close date isn't today, the board asks about the close date:
  - The move is saved straight away, like any other move, and a dialog asks "Set the close date to today?" It shows the current date and has two buttons, such as "Set to Dec 3, 2026" and "Keep Oct 2, 2026".
  - If the current date is more than 30 days ago, the dialog also says that keeping it takes the deal off the board.
  - Closing the dialog keeps the date.
  - The deal form doesn't ask, because its close date can be changed in the same edit.
- Each column has an "Add deal" button, and the new deal starts at that column's stage.

### 2.4 Every table

- A search box filters the rows as you type, matching any text in the columns shown, whatever the case.
- Clicking a column heading sorts by it, and clicking again reverses the order. Tables start sorted by name, except Deals, which starts by close date with the soonest first.
- An "Add" button opens a dialog for the new record.
- Each row has Edit, which opens the same dialog, and Delete, which opens the confirm dialog. Clicking anywhere else on the row opens the record's page.
- Tables show 50 rows a page, with page controls when there are more.
- When nothing matches, the table says so in a short line, for example "No deals match "acme"."

### 2.5 Logging activity

- Contact and deal pages have "Log activity". It takes a type (Note, Call or Email), a description, when it happened (defaulting to now) and an optional follow-up date.
- Each note, call or email in a timeline has Edit and Delete. A follow-up shows its date, in the alert color if it's overdue, and a box to mark it done.

### 2.6 Quality

- **Q1. Offline.** The app makes no requests beyond the computer it runs on: no CDNs, web fonts or analytics.
- **Q2. Saved.** Every change is written to the database file. It's still there after a refresh or a restart.
- **Q3. Quick.** With 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities, every screen is ready within a second on a typical laptop, and a card moves the moment it's dropped.
- **Q4. Browsers and screens.** It works in current Chrome and Edge, on screens 1280 by 720 and larger.
- **Q5. Commands.** `npm run dev`, `npm test` and `npm run seed` work the same on Mac, Linux and Windows.
- **Q6. Clean console.** Normal use leaves no errors or warnings in the browser console.
- **Q7. Local only.** The backend listens only on 127.0.0.1, so other computers on the network can't reach it. It answers only requests addressed to 127.0.0.1 or localhost, so a web page that points its own name at 127.0.0.1 (DNS rebinding) can't read the data either.
- **Q8. Accessible basics.** Everything can be reached by keyboard, focus is visible, form fields have labels, and text has a contrast of at least 4.5:1.

## 3. Design

### 3.1 Architecture

```
Browser: React app (Vite dev server, localhost:5173)
   |   /api/...  JSON, proxied by Vite to the backend
FastAPI backend (127.0.0.1:8000)
   |   SQLAlchemy Core
SQLite file: data/accountable.db
```

- The backend owns every rule in 2.2. The frontend repeats only what it needs to respond at once: the board's figures, late labels, the 30-day window and the probability filled in by the stage.
- On start, the backend creates any missing tables. If the database is new, it fills it with the sample data.
- Every SQLite connection switches foreign keys on (`PRAGMA foreign_keys = ON`), so the database enforces the deletes in 3.3. Rules that aren't simple cascades, such as R6 and R12, run in the backend inside the same transaction as the change.
- The database path comes from the `ACCOUNTABLE_DB` environment variable and defaults to `data/accountable.db`. The `data/` folder is git-ignored.

### 3.2 Repository layout

```
package.json          npm scripts; workspaces: ["frontend"]
pyproject.toml        Python project; uv.lock beside it
backend/
  main.py             FastAPI app, routers, startup
  db.py               engine, table definitions, connection setup
  settings.py         database path, today()
  rules.py            stages, probabilities, moves, what a delete affects
  schemas.py          Pydantic request and response models
  api/                one module per kind of record, plus dashboard.py
  seed.py             sample data; run with `uv run python -m backend.seed`
  tests/              pytest
frontend/
  src/app/            routes, layout, sidebar
  src/api/            fetch client and TanStack Query hooks
  src/components/     shared pieces (listed in 3.5)
  src/pages/          one per screen
  src/lib/            money, dates, stages: plain functions with unit tests
  src/styles/         brand tokens
e2e/                  Playwright Test config and tests
data/                 the database file (git-ignored)
```

### 3.3 Database

Every table has `id` (integer primary key), plus `created_at` and `updated_at` as UTC timestamps. Dates are stored as `YYYY-MM-DD`.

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

| Route | Does |
|---|---|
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
| `POST /deals/{id}/move` | body `{ stage, before_id }`: puts the deal just above `before_id` in that column, or at the bottom when it's null; applies R3, R5 and R6 when the stage changes |
| `POST /activities` | logs a note, call or email on a contact or a deal |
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
| Fonts, bundled | Fontsource: Instrument Sans, Instrument Serif, JetBrains Mono |

**Routes.** The routes are those in 2.3. An unknown address shows "Page not found" with a link to the dashboard.

**Data.**
- Pages load their data through query hooks.
- After a change, the data that depends on it is reloaded. For example, moving a deal reloads deals, the dashboard and the timelines.
- Board moves update the screen first and then save. If the save fails, the screen goes back to how it was and a message explains.

**Shared pieces.**
- `DataTable` and one record dialog per kind of record, used for both adding and editing.
- `ConfirmDelete`, which fetches the delete impact and writes the sentence.
- `Timeline` and `ActivityForm`.
- `StagePill`, `StatusPill`, `LateLabel`, `Money` and `DateText`.

### 3.6 Visual design

The brand comes before any general design advice. The app is light mode only.

**Colors**

| Token | Value | Used for |
|---|---|---|
| page | `#F0F4F5` | page background |
| panel | `#FFFFFF` | panels, cards, dialogs |
| ink | Midnight `#073B4C` | text and headings |
| ink-muted | `#4E6E78` | secondary text, table headings, axis labels |
| sidebar | Midnight, with Sea Mist `#CDD8DB` text | navigation |
| primary | Sea Green `#06D6A0`, Midnight text | main buttons, the active link, Won, the main chart series |
| secondary | Marigold `#FFC145`, Midnight text | second chart series, Qualified |
| tertiary | Coral `#F78C6B`, Midnight text | third chart series, Proposal |
| information | Cerulean `#118AB2` | New, leads, the focus ring (Sea Green in the sidebar) |
| alert | Raspberry `#EF476F` | late deals, overdue follow-ups, deleting |

**Text shades.** These are for small text on white, and each has a contrast of at least 4.5:1. Labels and pills use a light tint of the color behind text in its shade.

| Color | Text shade |
|---|---|
| Sea Green | `#037A5C` |
| Marigold | `#946200` |
| Coral | `#B4492A` |
| Cerulean | `#0B6E8F`, also used for links |
| Raspberry | `#C8234F`, also the fill for delete buttons, with white text |

**Stages and statuses.** These colors are the same everywhere: pills, column headings, the funnel.

| Stage | Color | | Status | Color |
|---|---|---|---|---|
| New | Cerulean | | Lead | Cerulean |
| Qualified | Marigold | | Qualified | Marigold |
| Proposal | Coral | | Customer | Sea Green |
| Negotiation | Midnight | | | |
| Won | Sea Green | | | |
| Lost | grey `#9DB0B6` | | | |

On the board, each column heading is filled with its stage color. New's heading uses the darker Cerulean `#0B6E8F`, so its white text is readable. Negotiation's heading has white text on Midnight, and the others have Midnight text.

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

- Panels are white on the grey page, with 16px corners and no outline or shadow.
- Board cards are compact, with 10px corners, a small shadow and 6px between cards.
  - A late card has its "Late" label in its top right corner and its close date in the darker Raspberry.
  - A card being dragged lifts and tilts slightly, with a larger shadow. Its old place fades, and a grey slot shows where it will land.
- Column headings on the board are 42px tall with 12px corners.
- Buttons and inputs have 10px corners. Inputs are filled with the page grey and have no border. Focus shows as a 2px Cerulean ring. In the sidebar the ring is Sea Green, because Cerulean on Midnight only reaches about 3:1.
- Pills are fully rounded.

**Avoid**

- Borders on one edge. That means no colored stripe down the side of a card or panel, no line under the top of the page, and no lines between table rows. Rows are separated by spacing and a grey fill on hover.
- Gradient fills. The area under the line chart is a flat, light Sea Green.

**Layout**

- **Sidebar:** 224px of Midnight, with the wordmark at the top and the five sections with icons below it. The active section sits on a Sea Green pill with Midnight text.
- **Main area:** 32px padding. Each page has a header row with the title and its main button, and the content sits in panels 20px apart, as in the chosen mockup.
- **Screen sizes:** the layout is designed for screens 1280 to 1920px wide. If the window is too narrow for six columns, the board scrolls sideways inside its own area, and the page itself never does.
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
- **Reference:** `docs/mockups/d-chosen.html` shows both screens as they should look (3.11).

**Charts**

- **General:** the brand fonts, light horizontal grid lines only, no frame, and axis labels in ink-muted at 12px. Money axes use short amounts such as $50k. Tooltips are white panels with the full amounts.
- **Line chart:** a 2px Sea Green line over a light, flat Sea Green wash, with points on hover. Only the best month and the current month ("So far") have labels.
- **Bar chart:** Sea Green bars, at most 24px wide, with 4px rounded tops. The current month is lighter because it isn't over yet. Only the best month and the current month show their numbers.
- **Funnel:** a tapering funnel with one band per stage, from New to Won, in the stage colors and with 3px gaps between bands. Beside each band are the stage name, its value, its number of deals and the share carried on from the stage before. A note under the funnel explains the percentages.
- **Brand colors in charts:** the brand's colors are light against white, and Marigold and Coral are close to each other. So every band and highlighted point has a text label, and color is never the only way to tell stages apart.

**Words**

- Labels are short and plain, in sentence case: "Add deal", "Log activity", "Mark done", "Delete organization". There are no exclamation marks.
- Money always shows its currency: `$125,000`. Short forms such as `$1.2M` appear only on chart axes and in the dashboard's figures, with the full amount on hover.
- Dates look like `Dec 3, 2026`, and times like `2:15 PM`.
- Delete dialogs spell things out:
  - "Delete Harbor Health? This also deletes its 4 deals and the 23 activities on them. Its 6 contacts are kept, with no organization. This can't be undone."
  - "Delete Dana Reyes? The 9 activities logged on this contact are deleted. The 2 deals where they're main contact are kept, with no main contact. This can't be undone."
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
| Funnel | over open deals and deals with a close date in the last 12 months: for each of New, Qualified, Proposal, Negotiation and Won, the total value of deals whose furthest stage is that one or later |
| Follow-ups | R22: overdue ones oldest first, then coming up ones soonest first |
| Recent activity | the latest 10 timeline entries by "when" |

### 3.8 Sample data

`backend/seed.py` builds the data from a fixed random seed, with every date counted from today. It's the same data each time, kept current.

- **Organizations:** about 30, fictional, across about 10 industries, such as healthcare, retail, finance, manufacturing, education, logistics, hospitality, non-profit, software and energy. Websites use the reserved `.example` domain, so no link leads to a real company.
- **Contacts:** about 90, at every status. Three are freelancers with no organization. Every main contact of a won deal is a customer.
- **Deals:** about 70 projects and retainers, such as "Website rebuild", "Data platform migration" and "IT support retainer". Values run from $10,000 to $250,000 in steps of $500.
  - About 25 are open across New to Negotiation, closing in the next 1 to 4 months, and 4 of them are late.
  - About 30 are won across the past 12 months, with a rising trend. 4 of them closed in the last 30 days.
  - About 15 are lost across the past 12 months. 3 of them closed in the last 30 days.
  - Each deal has stage move entries that match how it got to its stage, and its furthest stage is set to match.
- **Activities:** about 300 notes, calls and emails on contacts and deals over the past year. 5 follow-ups are overdue, 6 are due in the next 7 days, and the rest are done.
- **Board order:** each column starts in close date order.

`npm run seed` replaces everything in the database with the sample data. It works whether the app is running or not, and a refresh shows the result.

### 3.9 Commands

| Command | Does |
|---|---|
| `npm install` | once, on a new computer: installs the frontend packages, then runs `uv sync` for the Python ones |
| `npm run dev` | starts the backend and the frontend together with `concurrently` and opens the browser on the dashboard; Ctrl+C stops both |
| `npm test` | runs Vitest, then pytest, then Playwright, and fails if any test fails |
| `npm run seed` | resets the data to the sample data |

- Before the first `npm install`, a computer needs Node.js 24 or later, uv, and Chrome or Edge. The tests need Chrome.
- `docs/STATUS.md` gets an "Install and run" section with these steps, written for someone non-technical.

### 3.10 Testing

- **Vitest** covers:
  - the functions in `src/lib`: money format, late, the 30-day window, board figures and stage probabilities
  - the confirm-delete wording, the status filter, and when the close date question appears and what it says
- **pytest** runs against a temporary database with a fixed "today". It covers:
  - every rule in 2.2
  - the dashboard figures for a small hand-made data set
  - delete counts and cascades
  - validation errors
  - card order after moves
  - a speed check at the full size in Q3
- **Playwright Test** uses the installed Chrome (`channel: "chrome"`).
  - It starts its own backend and frontend on other ports, with its own freshly seeded database, so it never clashes with `npm run dev`.
  - It goes through every success criterion the way a salesperson would.
  - Any console error fails the test.
- No test touches `data/accountable.db`.

### 3.11 Chosen mockup

Three mockups were made in `docs/mockups/`:

- **A:** a sidebar workspace
- **B:** a top bar and a Midnight hero
- **C:** an icon rail, with today first

The project owner chose a mix of A and C:

- **From Mockup A:** the layout and the dashboard. That means the Midnight sidebar, the four figures, the revenue chart across the full width, and the three columns under it.
- **From Mockup C:** the tapering funnel for "Value reaching each stage", in place of A's horizontal bars.
- **From Mockup C:** the pipeline board, with column headings filled with the stage color and compact cards.

Mockup B wasn't used.

`docs/mockups/d-chosen.html` puts the choice together, and its screenshot `d-chosen.png` is beside it. The project owner reviewed Mockup D and chose it as the design for the MVP. The build follows it, and the Test stage compares the app with it. Mockups A to C stay for reference.

All four mockups load their fonts from Google Fonts for convenience. The app bundles them (3.5).

## 4. Where each success criterion is met

| Criterion in intent.md | Covered by |
|---|---|
| 1. Start with one command, land on the dashboard | 3.8, 3.9 |
| 2. Add, search, sort, edit, delete; kept after restart; reset | 2.1, 2.4, R13–R17, Q2, 3.8 |
| 3. Status filter, linked records on each page | 2.3 |
| 4. Pipeline drag, probability, order, figures, late, Won/Lost window | R1–R10, 2.3, 3.4 |
| 5. Timelines, stage entries, won makes a customer, follow-ups | R5, R6, R18–R23, 2.5 |
| 6. Dashboard figures match the data | 3.7, 3.10 |
| 7. Sharp, on brand, dashboard charts | 3.6 |
| 8. Used end to end in a browser, then signed off | 3.10, Q6 |

## 5. Later

The intent leaves sign-in, sharing data between people, a record of who did what, and hosting for later. Nothing in the MVP is built for users or permissions. Two choices keep those changes small: all data goes through the API, and SQLAlchemy Core makes moving to Supabase's Postgres mostly a change of connection.
