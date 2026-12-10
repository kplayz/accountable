# Dashboard

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Section 2.3 is split by area, and this file has the dashboard's part.

## 2.3 Screens

**Dashboard** (`/`), the landing page

- Today's date, under the title, as the backend counts it (R24).
- Four figures:
  - open pipeline, as value and number of deals
  - expected revenue
  - won this month, as value and number, with last month's figure beside it
  - win rate over the last 12 months, with the numbers won and lost under it, or "No closed deals yet" when there are none
- A line chart of revenue won per month over the last 12 months, including this one.
- A bar chart of deals won per month over the same months.
- A funnel showing the value that reached each stage, from New to Won.
- Follow-ups in two lists, Overdue and Coming up. Each item shows its description, the contact or deal it's for, its date and a box to mark it done.
- Recent activity: the latest 10 timeline entries from anywhere, automatic ones included, each with who added it (2.5).
- Section 3.7 defines every figure.

## 3.7 Dashboard figures

"The last 12 months" means this calendar month and the 11 before it. All of these come from `GET /api/dashboard`.

| Figure | Definition |
|---|---|
| Open pipeline | total value and number of open deals |
| Expected revenue | total of value × probability ÷ 100 over open deals, rounded to whole dollars |
| Won this month | total value and number of Won deals with a close date this month; last month's total beside it |
| Win rate | Won ÷ (Won + Lost), counting deals with a close date in the last 12 months |
| Revenue won (line) | total value of Won deals per month of close date, over the last 12 months |
| Deals won (bars) | number of Won deals per month of close date, over the same months |
| Funnel | over open deals and deals with a close date in the last 12 months: for each of New, Qualified, Proposal, Negotiation and Won, the total value of deals whose furthest stage is that one or later. So lost deals still show how far they got |
| Follow-ups | R22: overdue ones oldest first, then coming up ones soonest first |
| Recent activity | the latest 10 timeline entries by "when" |

Expected revenue is worked out in the backend for the dashboard and in the frontend for the board. Both round once, on the total, so the two always agree. The backend multiplies value by probability as a 64-bit number, because on Postgres two 32-bit columns multiply as 32 bits, which stop at 2,147,483,647: a $30,000,000 deal at 75% would stop the whole dashboard loading.
