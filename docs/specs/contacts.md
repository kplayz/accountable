# Contacts

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Sections 2.1 to 2.3 are split by area, and this file has the contacts part of each.

## 2.1 Records

**Contact**: a person we deal with. A lead is a contact with the lead status, so there's no separate list of leads.

| Field | Kind | Required | Rules |
|---|---|---|---|
| Name | text | yes | up to 200 characters |
| Email | text | no | must look like an email address |
| Phone | text | no | |
| Job title | text | no | |
| Organization | link | no | someone like a freelancer has none |
| Status | lead, qualified or customer | yes | starts as lead unless another is chosen |

## 2.2 Rules

**Main contact**

- **R12.** Changing a contact's organization removes them as main contact from deals at their old organization. Before saving, the edit dialog warns, for example "Dana Reyes will be removed as main contact from 2 deals at Harbor Health."

**Deleting**

- **R15.** Deleting a contact deletes the activities logged on them, including automatic entries. The deals where they're main contact are kept with no main contact.

## 2.3 Screens

**Contacts** (`/contacts`)

- Above the table there's a status filter (All, Leads, Qualified, Customers) with a count on each. The filter is kept in the URL.
- The table has columns for name, organization, job title, email, phone and status.
- "Add contact" starts with the status the filter is showing.
- In the contact form, the organization can be left empty. Changing it shows the R12 warning before saving.
- A contact's page (`/contacts/:id`) shows:
  - their details and organization
  - the deals where they're main contact
  - their timeline, with "Log activity"
  - Edit and Delete
