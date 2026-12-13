# Accountable MVP specification

## Concerns

- The brand guide names Google Fonts, while the app must work offline. Bundle the chosen font files locally rather than fetching them at runtime; confirm font licensing before distribution.
- No logo or wordmark is specified. Use a simple text “Accountable” wordmark unless a proper brand asset is supplied; `assets/accountable.jpg` is not defined as a logo.
- The reporting period and date basis are unspecified. This draft uses the computer’s local dates, the current calendar month for headline figures, and the trailing 12 calendar months for the revenue chart.
- Requiredness of organization and main-contact links is unspecified. This draft treats them as optional, consistent with records remaining after links are cleared.

## Product and audience

Accountable is a local, single-user sales CRM for a salesperson at a small B2B business. The MVP runs on a laptop or desktop, with Google Chrome as the supported browser. It replaces spreadsheet- and inbox-based tracking with a clear view of organizations, contacts, deals, activity, and next steps.

## Requirements

### Navigation and screens

Provide five main sections, in a persistent desktop navigation: Dashboard, Organizations, Contacts, Deals, and Pipeline. Each section must include useful loading, empty, and error states, and a way to open a record’s detail view.

- **Dashboard:** Show won revenue, open pipeline value, weighted expected revenue, follow-ups, recent activity, and a sales funnel. Include a line chart of deals won and revenue won by month over the trailing 12 calendar months, a bar chart of deal value by stage, and a visual pipeline summary. Keep figures consistent with saved records and refresh them when data changes.
- **Organizations:** Searchable, sortable table with add, edit, and delete actions. Detail view lists linked contacts and deals.
- **Contacts:** Searchable, sortable table, filterable by Lead, Qualified, or Customer, with add, edit, and delete actions. Detail view shows its organization, deals where it is the main contact, and newest-first activity timeline.
- **Deals:** Searchable, sortable table with add, edit, and delete actions. Show stage, value, probability, close date, and an overdue indicator. Detail view shows its organization, main contact, and newest-first timeline.
- **Pipeline:** Board with one column for each fixed stage, in this order: New, Qualified, Proposal, Negotiation, Won, Lost. Cards can be dragged between columns to change stage and within a column to reorder. Dropped order persists across reloads. Add a deal directly to a column at that stage. Show open-deal value and expected revenue for the board and open-stage totals per column; exclude Won and Lost deals from open-pipeline totals.

### Records and business rules

- **Organization:** Name, website, industry, and notes. Has many contacts and deals. Deleting requires confirmation, preserves linked contacts and deals, and clears their organization links.
- **Contact:** Name, email, phone, job title, optional organization, and status (Lead, Qualified, Customer). A lead is a contact with Lead status. Deleting requires confirmation and is blocked while any deal names the contact as its main contact. Once unlinked from those deals, deleting the contact also deletes its activities.
- **Deal:** Name, optional organization and main contact, stage, value in USD, probability, and expected or actual close date. Probability is 10% at New, 25% at Qualified, 50% at Proposal, 75% at Negotiation, 100% at Won, and 0% at Lost. A stage change sets the new stage’s default probability, even if the old probability was edited manually; editing probability alone is retained until the next stage change. New deals created on the board use that column’s stage and probability. Moving or reordering a card persists immediately. A stage change creates a timeline/recent-activity entry; reordering within a stage does not.
- **Activity:** A note, call, or email associated with a contact or deal, with a description, occurrence date/time, optional follow-up date, and completion state. Activities can be added, edited, and deleted. Show newest first in the relevant timeline. An open follow-up appears on the dashboard until completed; distinguish overdue from due today and upcoming.

All records and changes persist in the local database across browser refreshes and app restarts. Confirm deletions and explain their effects before applying them. Deleting a deal deletes its activities and stage-change history. Provide a documented command to reset the database to sample data and documented manual backup/restore steps for the database file.

### Dashboard calculations

- Open pipeline value is the sum of deal values in New, Qualified, Proposal, and Negotiation. Expected revenue is the sum of `value × probability` for those deals.
- Deals won in a month are deals in Won whose close date falls in that local calendar month; won revenue is the sum of their values. Show the current month in the headline figure.
- Stage bars show the sum of deal values currently assigned to each stage. The pipeline summary reflects current open deals; Won and Lost remain visible as closed stages, not part of the open forecast.
- Follow-ups are incomplete activities with a follow-up date. Mark dates before today overdue, today due today, and later dates upcoming. Recent activity includes manual activities and automatic stage-change entries, newest first.

### Scope and constraints

Support US dollars only, light mode only, and desktop/laptop layouts. No sign-in, multi-user access, phone layout, AI, integrations, additional reports, tags, custom fields, editable stages, or import/export in the MVP. The app must run locally on macOS, Linux, and Windows with no internet required during use. Include realistic sample data across organizations, contact statuses, all deal stages, recent and historical close dates, and follow-ups due soon and overdue.

## Design direction

Follow the Accountable brand guide in `.claude/skills/brand/SKILL.md`:

- Use Mockup 2, Northstar (`docs/mockups/02-northstar.html` and `docs/mockups/02-northstar.png`), as the selected visual direction for the dashboard and pipeline. Treat it as the design reference while preserving the functional requirements and brand constraints in this specification.

- Use Instrument Sans for headings and body, Instrument Serif sparingly for accents, and JetBrains Mono for numbers and identifiers. Bundle fonts locally for offline use.
- Use a light page background (`#F0F4F5`), white rounded panels/cards without outlines, and Midnight ink (`#073B4C`). Use Sea Green (`#06D6A0`), Marigold (`#FFC145`), and Coral (`#F78C6B`) for adjacent chart series or stages; add Cerulean (`#118AB2`) and Raspberry (`#EF476F`) for further series. Use appropriate darkened/lightened variants for readable text and preserve contrast.
- Keep the presentation sharp, modern, professional, and visually striking on the dashboard. Avoid one-edge panel borders, top-only rules, and overused gradients. Use plain business English, short labels, no exclamation marks, and always include currency with money values.

## Technical design

Use the stack defined in `docs/TECH_STACK.md`: TypeScript, React, and Vite in `frontend/`; Kotlin with Spring Boot 4.2 and Spring Web MVC in `backend/`; Gradle with Kotlin DSL for backend dependency management; and a JSON REST API between frontend and backend. Persist data in a local H2 database file using Spring Data JPA, and seed sample data when the database is first created. Keep the application usable without external network access.

Root commands: `npm run dev` starts the app, `npm test` runs the full test suite, and `npm run seed` resets sample data. Tests use an isolated database and cover frontend behavior with Vitest, backend behavior with Kotlin unit tests, and end-to-end flows in installed Google Chrome through Playwright Test (`@playwright/test`) in `e2e/`.

## Acceptance

The MVP is complete when a non-technical user can start it with the documented command, land on a populated dashboard, and use every section to create, search, sort, edit, and delete records under the rules above. Verify persistence after refresh and restart, reset and manual backup/restore instructions, contact status filtering and relationships, pipeline stage/probability/reordering behavior, timelines and follow-ups, and dashboard calculations. Finally, personally complete the end-to-end workflow in Chrome, inspect every screen, and confirm the browser console has no errors; passing automated tests alone is insufficient.