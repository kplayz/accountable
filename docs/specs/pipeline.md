# Pipeline

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Sections 2.2 and 2.3 are split by area, and this file has the pipeline part of each.

## 2.2 Rules

**Late and closed deals**

- **R8.** The Won and Lost columns show only deals whose close date is no more than 30 days before today. That includes close dates in the future. Every deal stays in the Deals table.

**Order on the board**

- **R9.** Each column keeps its own order. A dropped card stays exactly where it was dropped, in a new column or its own, after a refresh and after a restart.
- **R10.** A new deal goes to the top of its stage's column. So does a deal whose stage changes through the deal form.

## 2.3 Screens

**Pipeline** (`/pipeline`)

- Above the board: the total value and the expected revenue of all open deals, and how many there are.
- Six columns, one per stage. Each column's heading shows the stage, the number of deals and their total value. Open columns also show their expected revenue. Won and Lost show figures for the deals they're showing, the last 30 days.
- Each card shows the deal's name, organization, value and close date, and a "Late" label if it's late. Clicking a card opens the deal's page.
- A card can be dragged to any place in any column:
  - by mouse: a drag starts once the pointer has moved 5px, so a click still opens the deal
  - by keyboard: Space picks the card up, the arrow keys move it, and Space drops it
  - a screen reader hears which card was picked up, where it is as it moves, and where it lands
- All figures update as soon as the card is dropped. If saving fails, the card goes back and a message says so.
- When a card is dropped in Won or Lost from another column, and its close date isn't today, the board asks about the close date. Without this, a late deal dragged to Won would leave the board at once, and a deal won early wouldn't show on the charts until its expected month.
  - The move is saved straight away, like any other move, and a dialog asks "Set the close date to today?" It shows the current date and has two buttons, such as "Set to Dec 3, 2026" and "Keep Oct 2, 2026".
  - If the current date is more than 30 days ago, the dialog also says that keeping it takes the deal off the board.
  - Closing the dialog keeps the date.
  - The deal form doesn't ask, because its close date can be changed in the same edit.
- The header's "Add deal" starts the deal at New. Each column also has an "Add deal" button, and the new deal starts at that column's stage.
