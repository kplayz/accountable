# Organizations

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Sections 2.1 to 2.3 are split by area, and this file has the organizations part of each.

## 2.1 Records

**Organization**: a company we do business with.

| Field | Kind | Required | Rules |
|---|---|---|---|
| Name | text | yes | up to 200 characters |
| Website | text | no | shown as a link; `https://` is added if it's left off |
| Industry | text | no | free text; the form suggests industries already in use |
| Notes | long text | no | |

## 2.2 Rules

**Deleting**

- **R14.** Deleting an organization deletes its deals and every activity on those deals. Its contacts are kept with no organization, along with their own activities.

## 2.3 Screens

**Organizations** (`/organizations`)

- The table has columns for name, industry, website, number of contacts and number of open deals, and an "Add organization" button. Websites show without their `https://` and open in a new tab.
- An organization's page (`/organizations/:id`) shows:
  - its details and notes
  - its contacts, with "Add contact" set to this organization
  - its deals, with "Add deal" set to this organization
  - its timeline
  - Edit and Delete
