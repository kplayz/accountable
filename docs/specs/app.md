# Across the app

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Sections 2.2 and 2.3 are split by area, and this file has the parts that hold across the app.

## 2.2 Rules

**Deleting**

- **R13.** Deleting always asks first. The dialog names the record and says what will happen to the linked records, with counts.

## 2.3 Screens

A sidebar links to the five sections. Every record name on any screen links to that record's page. The one exception is the organization on a pipeline card: the whole card links to its deal, and a link can't contain another link.

**The top bar** sits above every page, beside the sidebar:

- On the left, the search box, which finds any organization, contact or deal (2.9).
- On the right, the "Copilot" button, which opens and closes the Copilot panel beside the page (2.10).
- At the far right, your initials in a circle (2.8). Clicking them, or pressing Enter or Space on them, opens a menu with:
  - your name and email, or only your email when you have no name set (R26)
  - "Theme", with Light, Dark and System to choose from, and a tick by the current choice (2.7)
  - "Sign out" (2.8)
- The menu works by keyboard: the arrow keys move through it, Enter or Space chooses, and Escape closes it and puts focus back on your initials. Choosing a theme leaves the menu open, so you can see the change. Clicking anywhere else closes it.

**Not built yet:** the top bar holds only the Copilot button, so there's no search box, initials or menu. The search box comes in Phase 2 of the `multi-user` change and the menu in Phase 3. Until then the theme is the "Dark mode" switch at the bottom of the sidebar (2.7), and there's no Sign out on screen (2.8).

Each record's page has Edit and Delete in its header. Under its details, it says who added the record and when, and who last changed it and when (R25), such as "Added by Priya Shah on Dec 3, 2026" and "Last changed by Sam Okafor on Dec 4, 2026". "Last changed by" shows only once the record has changed since it was added. A record from before sign-in, in a database that already existed, says only "Added on Dec 3, 2026", and once someone changes it, "Last changed by" under that. The dates are the browser's local date of each time, as on timelines. Deleting a record from its own page goes back to its section's list.

**Signed out**, every address shows the sign-in screen instead, with no sidebar or top bar (2.8).

**Any other address** shows "Page not found" with a link to the dashboard.

## 2.4 Every table

- A search box filters the rows as you type, matching any text in the columns shown, whatever the case. A new search goes back to the first page. It filters only the table it sits on, while the top bar's search box finds records anywhere (2.9).
- Clicking a column heading sorts by it, and clicking again reverses the order. Tables start sorted by name, except Deals, which starts by close date with the soonest first.
- An "Add" button opens a dialog for the new record.
- Each row has Edit, which opens the same dialog, and Delete, which opens the confirm dialog. Clicking anywhere else on the row opens the record's page.
- Tables show 50 rows a page, with page controls when there are more. That keeps them quick with 2,000 contacts.
- When nothing matches, the table says so in a short line, for example "No deals match "acme"."
