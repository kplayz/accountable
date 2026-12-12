# API

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.4 API

All routes are under `/api` and use JSON.

- Every route needs a sign-in, sent as `Authorization: Bearer <token>` (3.12), apart from the three marked "no sign-in" below. Without a valid one, a route gets 401 with `{"detail": "Sign in to continue."}` and `WWW-Authenticate: Bearer`, before anything else is checked (Q9). The check runs before the address is matched to a route, so signed out, an `/api/...` address that isn't a route gets 401 too.
- Against Supabase, if the token names a key the backend doesn't have and the project's public keys can't be fetched, the request gets 503 with "Couldn't check your sign-in. Try again in a moment." instead of 401, so the browser doesn't sign the person out (3.12).
- An unknown record gets 404, and so does, signed in, an `/api/...` address that isn't a route. When the backend serves the built frontend, a request to such an address other than GET gets 405 (3.13).
- Invalid input gets 422, with a message for each field.
- A change that a rule refuses gets 409, such as editing an automatic entry.
- On a computer, a request addressed to any host but 127.0.0.1 or localhost gets 400 (Q7).
- `PATCH` changes only the fields it's sent.
- Every record and timeline entry the API sends includes `created_at`, `created_by`, `updated_at` and `updated_by`, with each person as `{ "id", "name" }`, or null for a record from before sign-in (R25). The name is the display name, or the email when there's none (R26). A request can't set them: any such field it sends is ignored.
- FastAPI's own pages, `/docs`, `/redoc` and `/openapi.json`, sit outside `/api`, so no sign-in is asked for them. They're on only in the local setup, at the backend's own address. Against Supabase they're off, and those addresses get the frontend like any other (3.13).

| Route | Does |
|---|---|
| `GET /health` | no sign-in. Answers `{"status": "ok"}`, so the dev command, the tests and Render's health check know the backend is up |
| `GET /sign-in-settings` | no sign-in. Which sign-in screen to show (2.8). Against Supabase: `{ "kind": "supabase", "url", "publishable_key" }`. With the local stand-in: `{ "kind": "local", "people": [{ "id", "name", "email" }] }`, the made-up people, where `name` is null for a person with no display name |
| `POST /local/sign-in` | no sign-in, and only with the local stand-in: it doesn't exist against Supabase. Body `{ "person_id" }`, one of the made-up people. Answers `{ "token" }`, a token for them (3.12). Any other id gets 422 with "Choose one of the made-up people." |
| `GET /me` | the signed-in person, `{ "id", "name", "email" }`, and `today`, the date the backend counts as today (R24). `name` is the display name, or null when there's none, so the menu can tell no name from a name and take the initials from the email (2.8) |
| `GET /search?q=` | R27, for the top bar's search (2.9): `organizations`, `contacts` and `deals`, each with its first 5 matches in order and `total`, how many matched in all. Each match has its `id`, `name` and the detail the list shows. An empty `q` gets empty groups. **Not built yet:** this route doesn't exist so far. It comes in Phase 2 of the `multi-user` change |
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
| `GET /copilot` | `{ "available" }`: whether an OpenRouter key is set, so the panel can say it isn't before anything is typed. It never sends the key or calls OpenRouter |
| `POST /copilot/chat` | body `{ "messages" }`, the conversation so far. Sends it to the model and answers with its next step: text, or the tools it wants to use (3.14). It reads and changes no data. No key: 503. Key refused, or no usable answer: 502. A limit reached: 429. Too long: 413. Each has its message from 2.10 as `detail` |

`move` uses `before_id` instead of a position number, so the hidden Won and Lost cards older than 30 days never throw out where a card lands.
