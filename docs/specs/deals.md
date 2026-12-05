# Deals

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Sections 2.1 to 2.3 are split by area, and this file has the deals part of each.

## 2.1 Records

**Deal**: a potential sale, such as a project or a retainer.

| Field | Kind | Required | Rules |
|---|---|---|---|
| Name | text | yes | up to 200 characters |
| Organization | link | yes | |
| Main contact | link | no | must belong to the deal's organization |
| Stage | New, Qualified, Proposal, Negotiation, Won, Lost | yes | |
| Value | whole US dollars | yes | 0 to 100,000,000 |
| Probability of close | whole percent | yes | 0 to 100; set from the stage, can be changed by hand |
| Close date | date | yes | expected while the deal is open, actual once it's won or lost; it changes only when someone edits it, which includes answering the board's close date question (2.3) |

## 2.2 Rules

**Stages and probability**

- **R1.** The stages, in order, are New, Qualified, Proposal, Negotiation, Won and Lost. The first four are open.
- **R2.** Each stage has a usual probability of close: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%.
- **R3.** When a deal's stage changes, its probability becomes the new stage's usual probability, unless the same change sets a probability by hand. In the deal form, choosing a stage fills in its probability, which the user can then change.
- **R4.** A new deal gets its stage's usual probability unless one is set by hand.
- **R5.** Every change of stage adds an automatic entry to the deal's timeline, such as "Moved from Proposal to Negotiation". Moving a card within its own column only changes its place.
- **R6.** When a deal moves to Won, or is created at Won, and its main contact isn't a customer, the contact becomes a customer. An automatic entry goes on the contact's timeline: "Became a customer when Website rebuild was won." Moving the deal out of Won doesn't change the contact back.

**Late and closed deals**

- **R7.** A deal is late when it's open and its close date is before today.

**Main contact**

- **R11.** A deal's main contact must belong to the deal's organization. Changing a deal's organization clears the main contact unless a contact from the new organization is chosen.

**Deleting**

- **R16.** Deleting a deal deletes the activities logged on it.

## 2.3 Screens

**Deals** (`/deals`)

- The table has columns for name, organization, main contact, stage, value, probability and close date. A late deal's close date shows in the alert color with a "Late" label.
- There's an "Add deal" button.
- In the deal form, choosing a stage fills in its probability (R3), and the main contact picker lists only people at the chosen organization (R11).
- A deal's page (`/deals/:id`) shows:
  - its details, including its expected revenue (value times probability), and a "Late" label if it's late
  - its timeline, with "Log activity"
  - Edit and Delete
