# API

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.4 API

All routes are under `/api` and use JSON.

- An unknown record gets 404.
- Invalid input gets 422, with a message for each field.
- A change that a rule refuses gets 409, such as editing an automatic entry.
- A request addressed to any host but 127.0.0.1 or localhost gets 400 (Q7).
- `PATCH` changes only the fields it's sent.

| Route | Does |
|---|---|
| `GET /health` | answers `{"status": "ok"}`, so the dev command and the tests know the backend is up |
| `GET /organizations` | all organizations, with numbers of contacts and open deals |
| `POST /organizations` | adds one |
| `GET /organizations/{id}` | one organization, with its contacts and deals |
| `PATCH /organizations/{id}` | edits it |
| `DELETE /organizations/{id}` | deletes it (R14) |
| `GET /organizations/{id}/delete-impact` | counts for the confirm dialog: deals and activities deleted, contacts kept |
| `GET /organizations/{id}/timeline` | R20 |
| `GET /contacts?status=` | all contacts, or those with one status, with their organization's name |
| `POST`, `GET`, `PATCH`, `DELETE /contacts/{id}`, plus `/delete-impact` and `/timeline` | as for organizations; `GET` includes the deals where they're main contact, which the edit dialog uses to warn about R12 |
| `GET /deals` | all deals, with organization and main contact names |
| `POST /deals` | adds one (R4, R6, R10) |
| `GET`, `PATCH`, `DELETE /deals/{id}`, plus `/delete-impact` and `/timeline` | `PATCH` applies R3, R5, R6, R10 and R11 |
| `POST /deals/{id}/move` | body `{ stage, before_id }`: puts the deal just above `before_id` in that column, or at the bottom when it's null; applies R3, R5 and R6 when the stage changes; a `before_id` that isn't in that column gets 422 |
| `POST /activities` | logs a note, call or email on a contact or a deal; automatic entries can't be created this way |
| `PATCH /activities/{id}` | edits one, including marking its follow-up done |
| `DELETE /activities/{id}` | deletes one; 409 for automatic entries |
| `GET /dashboard` | every figure on the dashboard (3.7) |

`move` uses `before_id` instead of a position number, so the hidden Won and Lost cards older than 30 days never throw out where a card lands.
