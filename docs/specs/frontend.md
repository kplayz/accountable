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
| Dialogs, menus, selects | Radix UI, through shadcn/ui components restyled to the brand. The menu under your initials is Radix's dropdown menu, at 2.2.1 to match the other Radix packages: 2.2.2 would split Radix's shared internals into two copies |
| Searchable pickers for organization and contact, and the top bar's search list | cmdk |
| Signing in with Supabase Auth | `@supabase/auth-js` 2.x, Supabase's own auth client: the auth part of `supabase-js`, without its database, storage and realtime clients. It's loaded with a dynamic `import()`, in a file of its own, only when the backend says Supabase, so it never loads with the stand-in (Q1) |
| Forms and validation | React Hook Form with Zod |
| Messages | Sonner |
| Dates | date-fns |
| Icons | Lucide |
| Styling | Tailwind CSS, with the brand's colors and fonts as its theme |
| Fonts, bundled so they work offline (Q1) | Fontsource: Instrument Sans, Instrument Serif, JetBrains Mono |

**Routes.** The routes are those in 2.3. Signed out, every route shows the sign-in screen instead, and signing in shows the route that was asked for (2.8).

**Signing in.**
- On start, the app reads `/api/sign-in-settings` and shows the matching sign-in screen: Supabase's email and password, or the local stand-in's list of made-up people (2.8, 3.12). If it can't be read, or a saved Supabase sign-in needs renewing and Supabase can't be reached, the screen says Accountable couldn't be reached, with Try again (2.8).
- The sign-in is kept in the browser's `localStorage`, so it lasts through refreshes and restarts until Sign out. The stand-in's is kept as `accountable-session`, holding `{ "token" }`. Supabase's client keeps its own, and renews the access token before it runs out. It sends Supabase only the publishable key, as the `apikey` header.
- While the app reads a saved sign-in, it shows only the page background, so neither the sign-in screen nor a page flashes up first.
  - The one exception, which the owner accepts, is a saved sign-in that the backend refuses. The app checks only that a sign-in is saved, not that the backend still accepts it. So the page, with its sidebar and a loading state, shows for a moment until the first 401 brings the sign-in screen. With Supabase that's rare, because a renewal Supabase refuses signs out before anything shows. Checking first would put a `/api/me` request in front of every load.
- The API client adds the token to every request. A 401 from any request ends the sign-in in this browser and shows the sign-in screen.
  - When the token needs renewing and Supabase can't be reached, `accessToken()` throws instead of giving no token, as auth-js's `isAuthRetryableFetchError` tells a network error or a 502, 503 or 504 from a refusal. The request then fails as it does offline, and isn't sent without its token, so no 401 ends a sign-in that's still good. auth-js keeps the saved sign-in, and renews it once Supabase answers.
- Signing out forgets the sign-in, ends it with Supabase too, and clears TanStack Query's cache, so nothing loaded for one person is left for the next. With Supabase it ends only this browser's sign-in (Supabase's `local` scope), so the person's other browsers stay signed in.
- `/api/me` gives the signed-in person, for the menu and the initials, and today's date (R24). Late labels, the board's 30-day window, follow-up labels and the dashboard's date all use that date, never the browser's own.
- Each page that needs today gets it once, through `QueryStateWithToday`, and passes it down to its timeline, board, follow-ups and record lists, which never read it themselves. The page waits for `/api/me` as well as its own data, and if `/api/me` fails, it says it couldn't load, with Try again.

**Data.**
- Pages load their data through query hooks. If a page's data fails to load, it says so, such as "Couldn't load deals. Try again.", with a Try again button.
- After a change, the data that depends on it is reloaded. For example, moving a deal reloads deals, the dashboard and the timelines.
- Board moves update the screen first and then save. If the save fails, the screen goes back to how it was and a message explains.
- A form shows the backend's 422 messages on the fields they're about. An edit sends only the fields that changed.

**Light, dark and system.** The theme (2.7) needs no library.
- Every color is a token: a CSS variable in `src/styles/index.css`. The light values sit in Tailwind's `@theme`, and the dark values in one block that applies when `<html>` has the `dark` class. Components, stage colors and charts only name tokens, never a color value, so a color changes in that file alone. Recharts gets them as `var(--color-…)`, so the charts switch with the rest of the page.
- The `dark` class also sets the browser's `color-scheme` to dark, so the scrollbars and the date and time pickers turn dark too.
- The choice is saved in the browser's `localStorage` under `accountable-theme`, as `light`, `dark` or `system`. A missing or unknown value, or storage that can't be read, means system, with nothing in the console. A `light` or `dark` saved before this change keeps working.
- System reads the device's setting through `prefers-color-scheme`, and listens for it to change, so the page follows the device at once while it's open.
- A few lines of script in `index.html` read the saved choice, and the device's setting for system, and set the class before the page draws, so a reload in dark mode doesn't flash light first. The menu sets the class and saves the choice.
- **Not built yet:** the menu and System come in Phase 3 of the `multi-user` change. Until then `ThemeToggle`, the "Dark mode" switch at the bottom of the sidebar, sets the class and saves `light` or `dark`. The script in `index.html` turns dark mode on only for a saved `dark`, and nothing follows the device's setting.

**The Copilot** (2.10, 3.14) needs no library.
- The conversation is held in the app's layout, so it lasts across pages and is gone after a reload or signing out.
- Each tool is an entry with its arguments, the words for its line, and how to run it through the API client. A change also says how to write its card. Only the card's Confirm calls the API for a change, and a confirmed change reloads the data as any other does.
- Answers are put on the page as text, never as HTML or Markdown, with line breaks kept (R30).

**Shared pieces.**
- `DataTable` and one record dialog per kind of record (`OrganizationDialog`, `ContactDialog`, `DealDialog`), used for both adding and editing.
- `ConfirmDelete`, which fetches the delete impact and writes the sentence.
- `Timeline` and `ActivityForm`. In `Timeline.tsx`, `EntryWhen` gives an entry's time and who added it (2.5), on timelines and in the dashboard's recent activity.
- `RecordLink`, which every record name goes through, and `RecordPicker`, the searchable picker for an organization or contact.
- `StatusFilter`, `StagePill`, `StatusPill`, `LateLabel`, `Money` and `DateText`.
- `Panel`, `PageHeader`, `EmptyState` and `QueryState`, which shows the loading failure above. `QueryStateWithToday` does the same and also waits for today from `/api/me`.
- `TopBar`, which holds `Search`, the search box and its list, and `UserMenu`, the menu under your initials with the theme and Sign out. `TopBar` also holds the Copilot button. **Not built yet:** `Search` comes in Phase 2 of the `multi-user` change, and `UserMenu` in Phase 3. `signOut()` in `src/api/session.ts` is built, but no button calls it yet.
- `SessionGate`, which shows the sign-in screen or the app, and `SignInScreen`, in its Supabase and local stand-in forms.
- `AddedBy`, the lines under a record page's details that say who added the record and who last changed it (2.3).
