# Spec: Accountable

This spec describes Accountable as it stands today: the problem it solves, what it does, how it looks and how it's built. It is the authority on how the product behaves. It follows `docs/TECH_STACK.md` and the brand skill (`.claude/skills/BRAND/SKILL.md`).

This file is the short version of the spec: what the product is, what holds in every area, and an [index](#index) of the area files in `docs/specs/`, which hold the detail. Read this file first, then the area files a change touches.

Each change has its own folder, `docs/changes/<branch name>/`, with an `intent.md` that says what the change is for and a `plan.md` that says how it's built. A change updates the spec on its own branch, in this file and in every area file it affects, so that once the change merges, the spec describes the product with it.

Code comments and tests cite section numbers such as "3.7", rule numbers such as "R12" and quality numbers such as "Q7". Keep those numbers stable: a new rule, quality or section takes the next free number in its list instead of renumbering the others, and goes in the index. A number stays the same whichever file it's in.

## 1. The product

### 1.1 The problem

A small consulting and services business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### 1.2 What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for a small team, who share one copy of it on the web. Think of it as a private Salesforce that does the everyday CRM essentials really well. It feels sharp, modern and professional, and is a pleasure to use.

It has five sections:

- **Dashboard**, the landing page: how sales are going at a glance.
- **Organizations**: the companies we do business with.
- **Contacts**: the people we deal with, including leads and customers.
- **Deals**: the potential sales.
- **Pipeline**: the deals as cards on a board, one column per stage.

Everyone signs in, and every record shows who added it. A search box at the top of every page finds any organization, contact or deal, and a menu under your initials holds the theme and Sign out.

Beside any page, you can open the **Copilot** and ask in plain English, such as "Which deals are closing this month?" or "Move the Acme deal to Negotiation". It looks things up and makes everyday changes, showing each step, and changes nothing until you confirm (2.10).

**Not built yet.** The `multi-user` change is built in three phases, and only the first, sign-in and the database, is built so far. Search (R27, 2.9) comes in its second phase and the menu under your initials in its third. Until then the top bar holds only the Copilot button: there's no search box, no initials and no Sign out button. The theme is still the "Dark mode" switch at the bottom of the sidebar, with light and dark but no System (2.7). Each area file says so where it describes them.

It comes with realistic sample data for a consulting and services firm, so every screen looks alive the first time it starts (3.8).

### 1.3 Who uses it

A small sales team at a consulting and services firm, selling projects and retainers, uses Accountable every day. Each person signs in with their own email and password, and everyone works on the same organizations, contacts and deals. The owner adds people in Supabase's dashboard. There's no sign-up page.

A developer can also run a copy on their own computer, with its own database, made-up people and no internet connection. The one other system connected to Accountable is OpenRouter, which runs the Copilot's model. Without an OpenRouter key or an internet connection, everything but the Copilot works.

### 1.4 What it doesn't do yet

- roles and permissions: everyone who can sign in can do everything, deleting included
- signing up in the app, signing in with Google or a magic link, or resetting a password
- a history of changes: each record keeps only who added it and who last changed it
- showing other people's changes as they happen: they show when a page loads its data again, such as on opening the page or refreshing it
- warning when two people edit the same record at once: the later save wins, field by field
- a layout for phones
- through the Copilot: deleting records, changing the theme or users, keeping a conversation after a reload, voice, or attaching files
- email, calendar or phone integrations
- currencies other than US dollars
- reports beyond the dashboard
- tags or custom fields
- changing the pipeline stages
- importing or exporting data, including moving the data in a local copy to Supabase

### 1.5 Where it runs

- **On the web:** one copy on Render's free plan, at its onrender.com address. The data is in Postgres on Supabase, and people sign in through Supabase Auth.
- **On a computer, for development:** `npm run dev` runs a copy with a local SQLite database and a stand-in sign-in with made-up people. It needs no settings and no internet connection. The one thing it reads from `.env` is the Copilot's two OpenRouter settings, if they're there (3.13). The tests work the same way, with their own database, and read no settings.
- **On a computer, the way Render runs it:** `npm run live` builds the app and runs it against Supabase, with the settings in `.env`.

Section 3.13 has the detail.

## 2. Requirements

Most of this section is in the area files, as the index shows. What's here holds in every area.

### 2.1 Records

There are four kinds of record. An organization has many contacts and many deals.

Each record's fields are in its area's file: [`specs/organizations.md`](specs/organizations.md), [`specs/contacts.md`](specs/contacts.md), [`specs/deals.md`](specs/deals.md) and [`specs/activities.md`](specs/activities.md). Every record also keeps who added it and who last changed it ([`specs/sign-in.md`](specs/sign-in.md), R25).

### 2.2 Rules

These rules hold however a change is made: by dragging, through a form, through the Copilot, or through the API.

R1 to R23 and R25 to R30 are in the area files, as the index shows. R24 holds in every area:

**Today**

- **R24.** "Today" and "this month" mean the date in the team's time zone, set in Render as `TEAM_TIME_ZONE` (3.13). `npm run live` uses it too if `.env` sets it. Where it isn't set, as with `npm run dev`, they mean the date on the computer running the backend. The backend works out today, and the frontend takes it from the backend (3.5), so a person whose browser is in another time zone sees the same late deals and follow-ups as everyone else.

### 2.6 Quality

- **Q1. No outside requests.** The app loads nothing from other sites: no CDNs, web fonts or analytics. With `npm run dev` and in the tests, it makes no request beyond the computer it runs on, so it needs no internet connection. The one exception is the Copilot, below, and the tests never use it for real. The built app, on Render or through `npm run live`, also talks to Supabase: the backend for the database and for the public keys that sign people's tokens, and the browser for signing in. So it needs an internet connection. In any setup with an OpenRouter key, the backend also calls OpenRouter, and only when someone sends the Copilot a message (3.14). The browser never calls it.
- **Q2. Saved.** Every change is written to the database. It's still there after a refresh or a restart, and everyone else sees it the next time their page loads its data.
- **Q3. Quick.** With 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities, every screen is ready within a second on a typical laptop, and a card moves the moment it's dropped. This is measured on a computer against SQLite. On Render, each request also waits on the network between Render and Supabase, so the two are set up in the same region. Render's free plan stops the app after 15 minutes without a visit, and the first visit after that waits about a minute while it starts again, so that visit isn't quick.
- **Q4. Browsers and screens.** It works in current Chrome and Edge, on laptop and desktop screens 1280 by 720 and larger.
- **Q5. Commands.** `npm run dev`, `npm test`, `npm run seed`, `npm run live`, `npm run check` and `npm run format` work the same on Mac, Linux and Windows.
- **Q6. Clean console.** Normal use leaves no errors or warnings in the browser console. The one exception is the line Chrome itself writes for a refused request, which a page can't prevent: it shows when a password is wrong, when a sign-in has ended, or when the Copilot can't answer (2.10).
- **Q7. Local only on a computer.** On a computer, the backend listens only on 127.0.0.1, so other computers on the network can't reach it. It answers only requests addressed to 127.0.0.1 or localhost, on any port, and any other host gets 400. So a web page that points its own name at 127.0.0.1 (DNS rebinding) can't read the data either. That matters most with the local stand-in, where signing in needs no password. On Render, the backend listens on the port Render gives it and answers at its onrender.com address, where every route but the health check and the sign-in settings needs a sign-in (Q9).
- **Q8. Accessible basics.** Everything can be reached by keyboard, focus is visible, form fields have labels, and text has a contrast of at least 4.5:1, in light mode and in dark mode. That includes the sign-in screen, the search list, the menu under your initials and the Copilot panel.
- **Q9. Signed in.** Every API route refuses a request without a valid sign-in with 401. The only exceptions are the health check, the sign-in settings that the sign-in screen reads, and, with the local stand-in, its own sign-in route (3.4). The backend takes who is making a request from their token, never from the request's body, query or other headers. A valid token is signed with the project's keys, or with the stand-in's on a computer, hasn't expired, and belongs to a person who signed in, not to an anonymous visitor (3.12).
- **Q10. The data only through the API.** The browser holds only Supabase's publishable key, which is made to be public. The database's connection string and password stay in `.env` on a computer and in Render's settings, never in the repo or the built frontend. The OpenRouter key is kept the same way, and only the backend uses it. On Supabase, every table the app makes has row level security turned on with no policies, so Supabase's own Data API, which anyone with the publishable key can call, can't read or change them. New sign-ups are turned off in Supabase, so the publishable key can't make an account (3.13).
- **Q11. Quick unit tests.** Every Vitest and pytest test takes under a second on the owner's computer, old tests and new, because CI runs them on a much slower machine. A Vitest test's time is measured with its file run on its own, so it shows the test's own cost, not the load of other files running beside it (3.10).

## 3. Design

How it looks and how it's built. All of this section is in the area files, as the index shows.

## 4. Later

Roles and permissions, signing in with Google or a magic link, and resetting a password are expected later. Nothing is built for them yet: everyone who can sign in can do everything, and a person who forgets their password needs the owner to set them up again in Supabase's dashboard.

## Index

Each area file holds whole sections, apart from 2.1 to 2.3, which are split so that each area has its own part. To find a number that code or a test cites, such as 3.4 or R12, look for it in the last column.

| File | What it covers | Sections, rules and qualities |
|---|---|---|
| `docs/spec.md`, this file | the product, where it runs, and what holds in every area | 1, the opening of 2.1 and 2.2, R24, 2.6 (Q1 to Q11), 4 |
| [`specs/app.md`](specs/app.md) | across the app: the sidebar, the top bar and the menu under your initials, record pages, the delete confirm, every table, page not found | 2.3's opening and "Any other address", R13, 2.4 |
| [`specs/sign-in.md`](specs/sign-in.md) | signing in and out, the local stand-in, people's names and initials, who added and changed each record, and how sign-in is built | R25, R26, 2.8, 3.12 |
| [`specs/search.md`](specs/search.md) | the search box in the top bar and what it matches | R27, 2.9 |
| [`specs/copilot.md`](specs/copilot.md) | the Copilot: its panel, what it can look up and change, confirming, limits and errors, and how it's built | R28 to R30, 2.10, 3.14 |
| [`specs/dashboard.md`](specs/dashboard.md) | the dashboard and how each of its figures is worked out | 2.3 Dashboard, 3.7 |
| [`specs/organizations.md`](specs/organizations.md) | organizations: the record, deleting one, the list and its page | 2.1 Organization, R14, 2.3 Organizations |
| [`specs/contacts.md`](specs/contacts.md) | contacts, leads and customers: the record, changing their organization, deleting one, the list and their page | 2.1 Contact, R12, R15, 2.3 Contacts |
| [`specs/deals.md`](specs/deals.md) | deals: the record, stages and probability, late deals, the main contact, deleting one, the list and its page | 2.1 Deal, R1 to R7, R11, R16, 2.3 Deals |
| [`specs/pipeline.md`](specs/pipeline.md) | the board: which closed deals it shows, card order, dragging, the close date question | R8 to R10, 2.3 Pipeline |
| [`specs/activities.md`](specs/activities.md) | notes, calls and emails, timelines and follow-ups | 2.1 Activity, R17 to R23, 2.5 |
| [`specs/visual-design.md`](specs/visual-design.md) | the look: light, dark and system, colors, type, shapes, layout, charts, words and the mockups | 2.7, 3.6, 3.11 |
| [`specs/architecture.md`](specs/architecture.md) | how the parts fit together, the two databases, startup, and the repository layout | 3.1, 3.2 |
| [`specs/database.md`](specs/database.md) | tables, columns, cascades, indexes and migrations | 3.3 |
| [`specs/api.md`](specs/api.md) | every route, its errors, and which routes need no sign-in | 3.4 |
| [`specs/frontend.md`](specs/frontend.md) | libraries, routes, signing in, loading and saving data, light, dark and system, shared pieces | 3.5 |
| [`specs/sample-data.md`](specs/sample-data.md) | the sample data, its made-up people, and `npm run seed` | 3.8 |
| [`specs/commands.md`](specs/commands.md) | commands, checks, hooks, subagents and CI | 3.9 |
| [`specs/testing.md`](specs/testing.md) | what each test suite covers | 3.10 |
| [`specs/hosting.md`](specs/hosting.md) | where it runs: the settings, Supabase, Render, and serving the built app | 3.13 |
