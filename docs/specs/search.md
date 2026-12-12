# Search

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Section 2.2 is split by area, and this file has the part about search.

**Not built yet:** nothing in this file is built so far. There's no search box and no `GET /api/search`. The top bar is there, with only the Copilot button (2.3). Search comes in Phase 2 of the `multi-user` change, once the owner has checked how Supabase's `lower()` treats accented letters (step 2.0 of its plan).

## 2.2 Rules

**Search**

- **R27.** Search finds the organizations, contacts and deals whose name contains the text typed, anywhere in the name and whatever the case. Case is ignored for letters with accents too: "zoë" finds "Zoë" and "ZOË", but "zoe" doesn't. Spaces at either end of the text don't count, and every character, `%` and `_` included, matches only itself. It works the same on SQLite and on Postgres.

## 2.9 Search

- The search box is in the top bar on every page (2.3), with a magnifying glass icon and the placeholder "Search organizations, contacts and deals". Ctrl+K, or Cmd+K on a Mac, puts the cursor in it from anywhere in the app, unless a dialog is open. A small "Ctrl K" hint, or "⌘K" on a Mac, sits at its right end.
- As you type, a list opens under the box with what matches (R27), in three groups: Organizations, Contacts and Deals. A group with no matches is left out.
  - Each group shows its first 5, and its heading says how many matched in all, such as "Contacts 12". Typing more of the name narrows it down.
  - Within a group, names that start with the text come first, then the rest, each in alphabetical order.
- Each result shows its name, with the part that matches in semibold, and a detail in muted text: an organization's industry, a contact's organization, and a deal's organization and stage.
- Clicking a result, or moving to it with the arrow keys and pressing Enter, opens its record's page, clears the box and closes the list.
- Escape closes the list, and pressing it again clears the box. Clicking anywhere else closes the list.
- When nothing matches, the list says, for example, "No organizations, contacts or deals match "acme"."
- If the search fails, the list says "Couldn't search. Try again."
- A screen reader hears how many results there are as they change.
- The list keeps up with typing: it shows the results for the latest text, never an earlier one that came back late.
