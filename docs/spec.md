# Spec: Accountable

This spec describes Accountable as it stands today: the problem it solves, what it does, how it looks and how it's built. It is the authority on how the product behaves. It follows `docs/TECH_STACK.md` and the brand skill (`.claude/skills/BRAND/SKILL.md`).

This file is the short version of the spec: what the product is, what holds in every area, and an [index](#index) of the area files in `docs/specs/`, which hold the detail. Read this file first, then the area files a change touches.

Each change has its own folder, `docs/changes/<branch name>/`, with an `intent.md` that says what the change is for and a `plan.md` that says how it's built. A change updates the spec on its own branch, in this file and in every area file it affects, so that once the change merges, the spec describes the product with it.

Code comments and tests cite section numbers such as "3.7", rule numbers such as "R12" and quality numbers such as "Q7". Keep those numbers stable: a new rule, quality or section takes the next free number in its list instead of renumbering the others, and goes in the index. A number stays the same whichever file it's in.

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

Most of this section is in the area files, as the index shows. What's here holds in every area.

### 2.1 Records

There are four kinds of record. An organization has many contacts and many deals.

Each record's fields are in its area's file: [`specs/organizations.md`](specs/organizations.md), [`specs/contacts.md`](specs/contacts.md), [`specs/deals.md`](specs/deals.md) and [`specs/activities.md`](specs/activities.md).

### 2.2 Rules

These rules hold however a change is made: by dragging, through a form, or through the API.

R1 to R23 are in the area files, as the index shows. R24 holds in every area:

**Today**

- **R24.** "Today" and "this month" mean the date on the computer running Accountable.

### 2.6 Quality

- **Q1. Offline.** The app makes no requests beyond the computer it runs on: no CDNs, web fonts or analytics. It needs no internet connection to use.
- **Q2. Saved.** Every change is written to the database file. It's still there after a refresh or a restart.
- **Q3. Quick.** With 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities, every screen is ready within a second on a typical laptop, and a card moves the moment it's dropped.
- **Q4. Browsers and screens.** It works in current Chrome and Edge, on laptop and desktop screens 1280 by 720 and larger.
- **Q5. Commands.** `npm run dev`, `npm test`, `npm run seed`, `npm run check` and `npm run format` work the same on Mac, Linux and Windows.
- **Q6. Clean console.** Normal use leaves no errors or warnings in the browser console.
- **Q7. Local only.** The backend listens only on 127.0.0.1, so other computers on the network can't reach it. It answers only requests addressed to 127.0.0.1 or localhost, on any port, and any other host gets 400. So a web page that points its own name at 127.0.0.1 (DNS rebinding) can't read the data either.
- **Q8. Accessible basics.** Everything can be reached by keyboard, focus is visible, form fields have labels, and text has a contrast of at least 4.5:1, in light mode and in dark mode.

## 3. Design

How it looks and how it's built. All of this section is in the area files, as the index shows.

## 4. Later

Sign-in, several people sharing the same data, a record of who did what, and making Accountable available beyond the computer it runs on are expected later: Supabase for sign-in and the database, and Render for hosting (`docs/TECH_STACK.md`). Nothing is built for users or permissions yet. Two choices keep those changes small: all data goes through the API, and SQLAlchemy Core makes moving to Supabase's Postgres mostly a change of connection.

## Index

Each area file holds whole sections, apart from 2.1 to 2.3, which are split so that each area has its own part. To find a number that code or a test cites, such as 3.4 or R12, look for it in the last column.

| File | What it covers | Sections, rules and qualities |
|---|---|---|
| `docs/spec.md`, this file | the product, and what holds in every area | 1, the opening of 2.1 and 2.2, R24, 2.6 (Q1 to Q8), 4 |
| [`specs/app.md`](specs/app.md) | across the app: the sidebar, record pages, the delete confirm, every table, page not found | 2.3's opening and "Any other address", R13, 2.4 |
| [`specs/dashboard.md`](specs/dashboard.md) | the dashboard and how each of its figures is worked out | 2.3 Dashboard, 3.7 |
| [`specs/organizations.md`](specs/organizations.md) | organizations: the record, deleting one, the list and its page | 2.1 Organization, R14, 2.3 Organizations |
| [`specs/contacts.md`](specs/contacts.md) | contacts, leads and customers: the record, changing their organization, deleting one, the list and their page | 2.1 Contact, R12, R15, 2.3 Contacts |
| [`specs/deals.md`](specs/deals.md) | deals: the record, stages and probability, late deals, the main contact, deleting one, the list and its page | 2.1 Deal, R1 to R7, R11, R16, 2.3 Deals |
| [`specs/pipeline.md`](specs/pipeline.md) | the board: which closed deals it shows, card order, dragging, the close date question | R8 to R10, 2.3 Pipeline |
| [`specs/activities.md`](specs/activities.md) | notes, calls and emails, timelines and follow-ups | 2.1 Activity, R17 to R23, 2.5 |
| [`specs/visual-design.md`](specs/visual-design.md) | the look: dark mode, colors, type, shapes, layout, charts, words and the mockups | 2.7, 3.6, 3.11 |
| [`specs/architecture.md`](specs/architecture.md) | how the parts fit together, the database connection, and the repository layout | 3.1, 3.2 |
| [`specs/database.md`](specs/database.md) | tables, columns, cascades and indexes | 3.3 |
| [`specs/api.md`](specs/api.md) | every route and its errors | 3.4 |
| [`specs/frontend.md`](specs/frontend.md) | libraries, routes, loading and saving data, light and dark, shared pieces | 3.5 |
| [`specs/sample-data.md`](specs/sample-data.md) | the sample data and `npm run seed` | 3.8 |
| [`specs/commands.md`](specs/commands.md) | commands, checks, hooks, subagents and CI | 3.9 |
| [`specs/testing.md`](specs/testing.md) | what each test suite covers | 3.10 |
