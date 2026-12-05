# Across the app

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Sections 2.2 and 2.3 are split by area, and this file has the parts that hold across the app.

## 2.2 Rules

**Deleting**

- **R13.** Deleting always asks first. The dialog names the record and says what will happen to the linked records, with counts.

## 2.3 Screens

A sidebar links to the five sections, with the dark mode switch at its bottom (2.7). Every record name on any screen links to that record's page. The one exception is the organization on a pipeline card: the whole card links to its deal, and a link can't contain another link.

Each record's page has Edit and Delete in its header. Deleting a record from its own page goes back to its section's list.

**Any other address** shows "Page not found" with a link to the dashboard.

## 2.4 Every table

- A search box filters the rows as you type, matching any text in the columns shown, whatever the case. A new search goes back to the first page.
- Clicking a column heading sorts by it, and clicking again reverses the order. Tables start sorted by name, except Deals, which starts by close date with the soonest first.
- An "Add" button opens a dialog for the new record.
- Each row has Edit, which opens the same dialog, and Delete, which opens the confirm dialog. Clicking anywhere else on the row opens the record's page.
- Tables show 50 rows a page, with page controls when there are more. That keeps them quick with 2,000 contacts.
- When nothing matches, the table says so in a short line, for example "No deals match "acme"."
