# Frontend

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.5 Frontend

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
