# Visual design, light and dark

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 2.7 Light, dark and system

- The menu under your initials (2.3) has "Theme", with three choices: Light, Dark and System. System follows the device's own light or dark setting, and it's the choice until someone picks another.
- A choice changes the whole app at once, without a reload: every section, and the dialogs, menus, pickers, search list, tooltips, charts and messages. With System, the app changes as soon as the device does, while it's open.
- The app remembers the choice in this browser, after a refresh and after a restart. Chrome and Edge each keep their own. It's a display setting, so it isn't in the database: it doesn't follow a person to another browser, signing out leaves it as it is, and `npm run seed` leaves it alone. The sign-in screen follows it too.
- A reload in dark mode is dark from the start, with no flash of light mode first, whether Dark was chosen or System found the device dark.

**Not built yet:** the menu and System come in Phase 3 of the `multi-user` change. Until then the theme is the "Dark mode" switch at the bottom of the sidebar, with only light and dark. The switch saves `light` or `dark`, and anything else, nothing saved included, means light. The rest holds already: the choice changes the whole app, it's remembered in the browser, the sign-in screen follows it, and a reload in dark mode is dark from the start.

## 3.6 Visual design

The brand comes before any general design advice. The app has a light mode and a dark mode, and System picks between them from the device's setting (2.7). Each section below describes light mode and then what changes in dark mode. The brand sets dark mode's surfaces: a `#04232E` page with black panels and cards, and Sea Mist ink.

**Colors**

| Token | Light | Dark | Used for |
|---|---|---|---|
| page | `#F0F4F5` | `#04232E` | page background |
| panel | `#FFFFFF` | black `#000000` | panels and cards |
| raised | `#FFFFFF` | Midnight `#073B4C` | dialogs, tooltips, messages, the menu under your initials and the search list |
| popover | `#FFFFFF` | black `#000000` | pickers and selects inside dialogs |
| ink | Midnight `#073B4C` | Sea Mist `#CDD8DB` | text and headings |
| ink-muted | `#4E6E78` | `#8FA9B1` | secondary text, table headings, axis labels |
| sidebar | Midnight, with Sea Mist `#CDD8DB` text | the same | navigation |
| primary | Sea Green `#06D6A0`, Midnight text | the same | main buttons, the active link, Won, the main chart series |
| secondary | Marigold `#FFC145`, Midnight text | the same | second chart series, Qualified |
| tertiary | Coral `#F78C6B`, Midnight text | the same | third chart series, Proposal |
| information | Cerulean `#118AB2` | the same | New, leads, the focus ring in light mode (Sea Green in the sidebar) |
| alert | Raspberry `#EF476F` | the same | late deals, overdue follow-ups, deleting |

- In dark mode, things that float above the page are Midnight instead of black. Shadows don't show on black, so a black dialog over a black panel would have no visible edge. The menu under your initials and the search list float over the page and its black panels, so they're Midnight too. Pickers and selects only open inside dialogs, so they go the other way, to black: a Midnight list on a Midnight dialog would have no edge either.
- The smaller tokens have dark values too: grid lines `#12323C`, row hover `#0E2730`, and `#163A45` for the drag slot and for hover on controls filled with the page color. Shadows are black in dark mode, and stronger than in light mode, since a faint Midnight shadow doesn't show on the dark page. Each shadow's color is a token, because Tailwind copies a shadow's color into its CSS when it builds.

**Text shades.** These are for small text, and each has a contrast of at least 4.5:1 on every surface it sits on. In light mode, the brand darkens Sea Green and Marigold for small text on white, and Coral, Cerulean and Raspberry are too light on white as well, so all five have a darker shade. In dark mode, the brand lightens them for small text on black, the dark page and Midnight. Labels and pills use a tint of the color behind text in its shade: a light tint in light mode and a dark one in dark mode.

| Color | Light mode text shade | Dark mode text shade | Dark mode tint |
|---|---|---|---|
| Sea Green | `#037A5C` | `#4FE3BC` | `#023C2D` |
| Marigold | `#946200` | `#FFD27A` | `#473613` |
| Coral | `#B4492A` | `#FFA88D` | `#45271E` |
| Cerulean | `#0B6E8F`, also used for links | `#5CC3E6`, also used for links and the focus ring | `#06303E` |
| Raspberry | `#C8234F`, also the fill for delete buttons, with white text | `#FF7C9A`; delete buttons keep the `#C8234F` fill with white text | `#43141F` |

**Stages and statuses.** Six stages share the five brand colors, with grey for Lost. Raspberry isn't a stage color: it's kept for things that need attention. These colors are the same everywhere: pills, column headings, the funnel.

| Stage | Color | | Status | Color |
|---|---|---|---|---|
| New | Cerulean | | Lead | Cerulean |
| Qualified | Marigold | | Qualified | Marigold |
| Proposal | Coral | | Customer | Sea Green |
| Negotiation | Midnight | | | |
| Won | Sea Green | | | |
| Lost | grey `#9DB0B6` | | | |

In dark mode two stages change, because Midnight barely shows on the dark page and black panels. Negotiation becomes Sea Mist `#CDD8DB`, and Lost becomes the darker grey `#4E6E78`, so the two greys don't look alike. The other stages and the statuses keep their colors. Negotiation's pill is Sea Mist text on a dark grey `#393C3D`, and Lost's is ink-muted text on `#2C3133`.

On the board, each column heading is filled with its stage color. New's heading uses the darker Cerulean `#0B6E8F`, so its white text is readable. Negotiation's heading has white text on Midnight, and the others have Midnight text. In dark mode, Negotiation's heading has Midnight text on Sea Mist, and Lost's has white text on its darker grey.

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

- Panels are white on the grey page, or black on the dark page in dark mode, with 16px corners and no outline or shadow.
- Board cards are compact, with 10px corners, a small shadow and 6px between cards.
  - A late card has its "Late" label in its top right corner and its close date in the darker Raspberry.
  - A card being dragged lifts and tilts slightly, with a larger shadow. Its old place fades, and a grey slot shows where it will land.
- Column headings on the board are 42px tall with 12px corners.
- Buttons and inputs have 10px corners. Inputs are filled with the page color and have no border. The top bar's search box is the one exception: it sits on the page itself, so it's filled with the panel color, white or black, to stand out from it. Focus shows as a 2px Cerulean ring. In the sidebar the ring is Sea Green in both modes, because Cerulean on Midnight only reaches about 3:1. For the same reason, dark mode's ring is the lighter Cerulean `#5CC3E6`, since its dialogs are Midnight.
- Your initials sit in a 32px circle of Sea Green, with Midnight text at 12px semibold, in both modes.
- The chosen option in the status filter and in the activity type is filled with ink: white text on Midnight, or Midnight text on Sea Mist in dark mode. The status filter's count beside it is Sea Mist in light mode and the muted Midnight `#3A5B65` in dark mode.
- Dialogs sit over a backdrop that dims the page: Midnight at 40% in light mode, black at 60% in dark mode.
- Pills are fully rounded.
- Timeline icons are Midnight on light grey for notes, calls and emails, or Sea Mist on dark grey in dark mode.

**Avoid**

- Borders on one edge. That means no colored stripe down the side of a card or panel, no line under the top of the page, and no lines between table rows. Rows are separated by spacing and a grey fill on hover.
- Gradient fills. The area under the line chart is a flat Sea Green wash.

**Layout**

- **Sidebar:** 224px of Midnight in both modes, with the wordmark at the top and the five sections with icons below it. The brand has no logo, so the wordmark is the name "Accountable". The active section sits on a Sea Green pill with Midnight text.
- **Top bar:** 64px tall across the main area, with the same 32px padding at each side. It's part of the page, on the page background, with no fill of its own and no line under it. The search box is on the left, 400px wide and 40px tall. On the right are the Copilot button and then your initials, 12px apart. The button is 40px tall, with an icon and the word "Copilot", filled with the panel color like the search box, and filled with ink while the panel is open. The search list opens under the box, as wide as it, as a raised panel with 12px corners and the larger shadow. Its group headings are small labels in ink-muted, and the chosen result has the row hover fill. The menu under your initials opens under the circle, lined up with its right edge, 240px wide, as a raised panel with the same corners and shadow. Its name is 14px semibold, with the email under it in ink-muted at 12px, and the theme choice has a tick by the current one.
  - **Not built yet:** the search box comes in Phase 2 of the `multi-user` change, and the initials and their menu in Phase 3. Until then the top bar holds only the Copilot button, and the sidebar has the "Dark mode" switch at its foot (2.7).
- **Copilot panel:** 360px wide, under the top bar on the right, as tall as the window below the bar, with 16px of space to the right and below. It's a panel like any other, white or black, with 16px corners and no outline, shadow or edge line. It stays put while the page scrolls, and so does the top bar while the panel is open, so there's no blank strip above the panel and the Copilot button stays in reach. The conversation scrolls inside it.
  - The header has "Copilot" as a section heading, then "Clear" and "Close". The box and "Send", a primary button, sit at the bottom, with the line about OpenRouter under them in ink-muted at 12px.
  - Your messages sit to the right, filled with the page color, with 10px corners. Answers are plain ink text on the panel.
  - Tool lines are ink-muted at 12px with a 14px icon.
  - A confirm card is filled with the page color, with 12px corners: its heading at 14px semibold, the details at 14px with money and percentages in JetBrains Mono, "Confirm" as a primary button and "Cancel" as a plain one. "Done" is in the Sea Green text shade.
  - The empty line is in Instrument Serif, like other empty states.
  - Short messages, such as "Added Harbor Health", never cover the panel.
- **With the panel open**, the page lays out in the width that's left, and never scrolls sideways. Tables and the board scroll sideways inside their own panels, page headers wrap, on the dashboard the four figures go two by two and the three columns stack, and a record page's two columns stack. The page goes by its own width, so on a wide screen with room to spare it keeps its columns.
- **Main area:** 32px padding, starting under the top bar instead of at the top of the window. Each page has a header row with the title and its main button, and the content sits in panels 20px apart, as in the chosen mockup.
- **Sign-in screen:** no sidebar or top bar. A panel 400px wide in the middle of the page, with 32px padding: the wordmark "Accountable" in ink at 18px semibold, the title "Sign in" at 28px, then the fields and a full-width primary "Sign in" button. An error shows under the fields in the alert text shade. The local stand-in's people are rows with the name in 14px and the email in ink-muted at 12px, with the row hover fill.
- **Who added it:** on a record's page, the "Added by" and "Last changed by" lines sit at the bottom of its details in ink-muted at 12px. In a timeline, the person's name follows the time, after a "·".
- **Screen sizes:** the layout is designed for screens 1280 to 1920px wide. If the window is too narrow for six columns, the board scrolls sideways inside its own area, and the page itself never does. The page keeps the scrollbar's space even when it doesn't scroll, so a column that grows during a drag can't shift the board sideways.
- **Tables:** cells have 10px of space on each side. In the Contacts table, names and phone numbers stay on one line, and an email address breaks only before the @ when space is short.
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
- **Reference:** `docs/mockups/d-chosen.html` shows the dashboard and the pipeline as they look in light mode (3.11).

**Charts**

- **General:** the brand fonts, faint horizontal grid lines only, no frame, and axis labels in ink-muted at 12px. Money axes use short amounts such as $50k. Tooltips are raised panels with the full amounts. Charts take every color from the tokens, so they follow the mode like the rest of the page.
- **Line chart:** a 2px Sea Green line over a flat Sea Green wash, light in light mode and dark in dark mode, with points on hover. Only the best month and the current month ("So far") have labels.
- **Bar chart:** Sea Green bars, at most 24px wide, with 4px rounded tops. The current month is fainter because it isn't over yet. Only the best month and the current month show their numbers.
- **Funnel:** a tapering funnel with one band per stage, from New to Won, in the stage colors and with 3px gaps between bands. Beside each band are the stage name, its value, its number of deals and the share carried on from the stage before. A note under the funnel explains the percentages.
- **Brand colors in charts:** the brand's colors are light against white, and Marigold and Coral are close to each other. So every band and highlighted point has a text label, and color is never the only way to tell stages apart.

**Words**

- Labels are short and plain, in sentence case: "Add deal", "Log activity", "Mark done", "Delete organization". There are no exclamation marks.
- Money always shows its currency: `$125,000`. Short forms such as `$1.2M` appear only on chart axes and in the dashboard's figures, with the full amount on hover.
- Dates look like `Dec 3, 2026`, and times like `2:15 PM`.
- Delete dialogs spell things out:
  - "Delete Harbor Health? This also deletes its 4 deals and the 23 activities on them. Its 6 contacts are kept, with no organization. This can't be undone."
  - "Delete Dana Reyes? The 9 activities logged on this contact are deleted. The 2 deals where they're main contact are kept, with no main contact. This can't be undone."
- A short message confirms each save and delete, such as "Added Harbor Health" or "Deleted Website rebuild".
- Errors say what failed and what to do: "Couldn't save the deal. Try again."
- Signing in and the top bar use the same plain words: "Sign in", "Sign out", "Theme", "Light", "Dark", "System", "Wrong email or password.", "Added by Priya Shah on Dec 3, 2026".

## 3.11 Mockups

`docs/mockups/d-chosen.html`, with its screenshot `d-chosen.png` beside it, is the design the app follows: Mockup A's layout and dashboard (the Midnight sidebar, the four figures, the revenue chart across the full width and the three columns under it), with Mockup C's tapering funnel and its pipeline board, where column headings are filled with the stage color and cards are compact.

Mockups A (a sidebar workspace), B (a top bar and a Midnight hero) and C (an icon rail, with today first) were the options it was chosen from, and they stay for reference.

All the mockups load their fonts from Google Fonts for convenience. The app bundles them (3.5).

The mockups show light mode only. Dark mode follows the tokens in 3.6.

The mockups came before sign-in and the Copilot, so they have no top bar, menu, sign-in screen or Copilot panel. Those follow 3.6's layout, and there's no mockup of them yet.
