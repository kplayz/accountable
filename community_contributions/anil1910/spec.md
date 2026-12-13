# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design. The stack is in `docs/TECH_STACK.md` and the look is in `docs/BRAND.md`.

## Concerns

All concerns below were reviewed and accepted.

1. **Stage probabilities are 5/20/40/70.** These replace the 10/25/50/75 discussed earlier, and intent.md now says the same.
2. **Fonts must work offline.** Google Fonts needs the internet, so the fonts are bundled with the app through `@fontsource` packages.
3. **There are six stages but the brand has five colors**, and Raspberry is the alert color. So Raspberry is not given to a stage. It is kept for late deals, overdue follow-ups and delete. The stage colors are under Design below.
4. **The database sits in a OneDrive folder.** OneDrive can lock or conflict with a SQLite file while it syncs. The file goes in `backend/data/` and git ignores it. If you see errors, pause syncing or move the repo out of OneDrive.
5. **A non-technical user needs Node and uv installed first.** `docs/STATUS.md` will list both as prerequisites.
6. **"How much value reaches each stage" is open to reading.** In this spec, a deal counts at every stage it has reached, according to its stage history. A Lost deal counts at each stage up to the one it was lost from.
7. **"Everything that happened with a contact" is open to reading too.** In this spec, a contact's timeline shows its own activities, plus the activities and stage changes of the deals where it is the main contact.

## Requirements

### Records

| Record | Fields | Rules |
|---|---|---|
| Organization | name*, website, industry, notes | |
| Contact | name*, email, phone, job title, organization, status* (lead, qualified, customer) | New contacts start as lead |
| Deal | name*, organization, main contact, stage*, value* (USD), probability (0–100), close date, position | A new deal starts with its stage's probability |
| Activity | type* (note, call, email), contact **or** deal*, description*, occurred at*, follow-up date, done | Exactly one of contact or deal |
| Stage change | deal, from stage, to stage, changed at | Created by the app, never by hand |

\* required

**Stage probabilities:** New 5%, Qualified 20%, Proposal 40%, Negotiation 70%, Won 100%, Lost 0%.

- When a deal changes stage, it takes the new stage's probability. A probability set by hand stays until the next stage change.
- Won and Lost deals are closed. Their probability is fixed at 100% or 0%. Moving one into Won or Lost sets its close date to today, and the date can still be edited.
- Dragging a deal out of Won or Lost reopens it with that stage's probability, and clears its close date (the day it closed). A Won or Lost deal always has a close date.
- A deal is **late** when it is open and its close date is before today.
- A follow-up is **overdue** when it is not done and its date is before today. It is **upcoming** when it falls within the next 7 days.

### Deleting

Delete always asks first, and the dialog names what will happen. For example: "Delete Acme Corp? Its 4 contacts and 2 deals will be kept and unlinked."

- Deleting an organization keeps its contacts and deals, and clears their organization.
- Deleting a contact keeps the deals where it is the main contact, and clears that link.
- Deleting a contact or a deal also deletes its activities. Deleting a deal also deletes its stage changes.

### Screens

- **Dashboard** has four parts:
  - A header panel with today's date, three big figures (expected revenue, open pipeline value and revenue won this month), and a bar showing open value split by stage.
  - A line chart of revenue won per month, and a bar chart of deals won per month, both for the last 12 months.
  - A funnel of value by stage, drawn as one column per stage, with the share of value kept from one stage to the next.
  - A right-hand column with follow-ups, split into Overdue and Next 7 days with a count and a Done checkbox on each, and recent activity (the last 10 entries) shown as a timeline.
- **Organizations, Contacts, Deals** are tables. Each has search across its text columns, sorting by clicking a heading, an Add button, and edit and delete on every row. Contacts can also be filtered by status. Late deals show a "Late" tag.
- **Record pages** show:
  - Organization: its details, its contacts and its deals.
  - Contact: its details, its organization, its deals and its timeline.
  - Deal: its details, its organization and main contact, and its timeline.
  - Every contact and deal page has a "Log activity" button.
- **Timeline:** activities and stage changes, newest first. Activities can be edited, deleted and marked done.
- **Pipeline:**
  - One column per stage, and cards can be dragged between columns and within a column. A card stays where it is dropped.
  - Each column has a "+" that adds a deal at that stage.
  - The board shows the total value and expected revenue of open deals, and each column shows its own figures. They update as soon as a card is dropped.
  - A strip above the board shows the open value split by stage.
  - Each card shows its probability, value, expected value, main contact and close date.
  - Won and Lost sit to the right of the open stages, with a gap between them, and their cards are smaller.
  - While a card is dragged, the place it will land is marked.

### Running

- `npm run dev` starts both servers. Then open http://localhost:5173.
- `npm run seed` resets the data to the sample data.
- `npm test` runs every test.
- The app needs no internet connection. Every change is saved to SQLite straight away.

### Sample data

The sample data is built relative to the day it is seeded, so it always looks current:

- About 12 organizations across 6 industries.
- About 40 contacts across all three statuses.
- About 45 deals in every stage:
  - deals won and lost over the past 12 months, each with a realistic stage history
  - open deals expected to close over the next 3 months
  - 4 or 5 late deals
- About 120 activities, including some follow-ups due this week and some overdue.

## Design

### Architecture

```
frontend/  React + Vite + TS  ──/api (Vite proxy)──▶  backend/  FastAPI :8000  ──▶  SQLite (backend/data/accountable.db)
```

- **Backend:** FastAPI, Pydantic models, SQLAlchemy Core tables and queries. Foreign keys are enforced: `ON DELETE SET NULL` for unlinking and `ON DELETE CASCADE` for activities and stage changes. The database is created and seeded on first start if the file is missing. Tests use a temporary database.
- **Frontend libraries:**
  - React Router for pages, and TanStack Query for loading and saving data.
  - TanStack Table for tables, Recharts for charts and dnd-kit for the pipeline.
  - date-fns for dates, and @fontsource for the fonts.
- **Root scripts:** `concurrently` runs `uv run uvicorn ...` and `vite` together.

### API

All routes start with `/api`:

| Route | Purpose |
|---|---|
| `GET/POST /organizations`, `GET/PUT/DELETE /organizations/{id}` | `GET {id}` includes contacts and deals |
| `GET/POST /contacts`, `GET/PUT/DELETE /contacts/{id}` | `GET {id}` includes organization, deals, timeline |
| `GET/POST /deals`, `GET/PUT/DELETE /deals/{id}` | `GET {id}` includes organization, contact, timeline |
| `POST /deals/{id}/move` `{stage, position}` | Changes stage and order; logs the stage change and resets probability |
| `GET /{kind}/{id}/delete-impact` | Counts for the delete dialog |
| `POST/PUT/DELETE /activities`, `/activities/{id}` | |
| `GET /dashboard` | Every dashboard figure in one response |

The API returns whole lists, and the tables search and sort in the browser. That is fine at MVP size.

### Look

The chosen design is mockup B: [docs/mockups/mockup-b-topbar.html](mockups/mockup-b-topbar.html), with a screenshot in [mockup-b-topbar.png](mockups/mockup-b-topbar.png). Build to match it. Mockups A and C are kept only for reference.

The look follows the brand guidelines:

- **Surfaces:** the page is `#F0F4F5`, and panels and cards are white with rounded corners (18px for panels, 12px for cards), a soft shadow and no outline.
- **Navigation:** a white bar across the top has the wordmark, then round tabs for the five sections, with the current tab in Midnight `#073B4C` and white text. On the right are search, a Sea Green "+ New deal" button and the user's initials.
- **Type:** Instrument Sans for everything. Instrument Serif only for the dashboard's date heading and the one-line summary under a page title. JetBrains Mono for every number, amount and date in tables, cards and figures.
- **Stage colors:**
  - New: Sea Mist
  - Qualified: Cerulean
  - Proposal: Marigold
  - Negotiation: Coral
  - Won: Sea Green
  - Lost: Midnight at 40%
- **Chart series** use Sea Green, Marigold, Coral, then Cerulean.
- **Alerts:** Raspberry is only for "Late" tags, overdue follow-ups and delete buttons. A late card gets a Raspberry tag and date. It never gets a colored edge.
- **Small text:** Sea Green and Marigold are too bright for it, so a darker shade is used for text and the full color is kept for fills.
- **Money** always shows its currency: `$12,500 USD`. Charts put "USD" in the axis title once and use short values such as `$1.2M`.
- **Dates** look like `Dec 10, 2026`.
- **Tone:** plain short labels, no exclamation marks. Empty states say what to do: "No deals yet. Add one to start your pipeline."
- **Layout:** desktop only, light mode only. No gradients except, at most, a faint one on the funnel.

### Testing

- **pytest:**
  - the API for each record, including the delete rules
  - stage moves and their probabilities
  - the dashboard figures against known data
- **Vitest:** formatting of money, dates and late/overdue status, and the pipeline totals.
- **Playwright,** in Chrome:
  - add, search, sort, edit and delete in each table
  - dragging between columns and within a column, then refreshing
  - logging and completing a follow-up
  - the dashboard updating after a deal is won
- **Done also means** a manual run-through in a real browser with no console errors (intent, criterion 8).
