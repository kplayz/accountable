# Activities, timelines and follow-ups

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Sections 2.1 and 2.2 are split by area, and this file has the activities part of each.

## 2.1 Records

**Activity**: something that happened, or needs to happen, with a contact or deal.

| Field | Kind | Required | Rules |
|---|---|---|---|
| Type | note, call or email | yes | the app also adds two automatic kinds: stage move and became a customer |
| Relates to | one contact or one deal | yes | exactly one of the two |
| Description | long text | yes | |
| When | date and time | yes | defaults to now |
| Follow-up date | date | no | |
| Done | yes or no | | only applies when there's a follow-up date |

## 2.2 Rules

**Deleting**

- **R17.** A note, call or email can be edited, and deleted after confirming. Automatic entries can't be edited or deleted. They go only when their deal or contact is deleted.

**Timelines**

- **R18.** A deal's timeline shows the activities on that deal.
- **R19.** A contact's timeline shows the activities on that contact, plus the activities on deals where they're the current main contact. If a deal's main contact changes, the deal's past activity moves to the new contact's timeline.
- **R20.** An organization's timeline shows the activities on its contacts and its deals.
- **R21.** Timelines are newest first by "when", and an entry added later comes first when two times match. On a contact's or organization's timeline, each entry says which contact or deal it's on.

**Follow-ups**

- **R22.** A follow-up that isn't done is overdue when its date is before today. It's coming up when its date is today or in the 7 days after today.
- **R23.** A follow-up shows on the dashboard until it's marked done, either on the dashboard or on the timeline. It can be marked not done again on the timeline. Clearing a follow-up's date also clears "done".

## 2.5 Logging activity

- Contact and deal pages have "Log activity". It takes a type (Note, Call or Email), a description, when it happened (defaulting to now) and an optional follow-up date.
- Each entry in a timeline has an icon for its kind: note, call, email, stage move or became a customer.
- Each entry says who added it, after its time, such as "Dec 3, 2:15 PM · Priya Shah" (R25). For a stage move or a contact becoming a customer, that's the person whose change made it.
- Each note, call or email in a timeline has Edit and Delete. A follow-up shows its date, in the alert color if it's overdue, and a box to mark it done.
