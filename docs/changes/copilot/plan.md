# Plan: the Accountable Copilot

What it must do is in [`intent.md`](intent.md) and in the spec, mostly [`docs/specs/copilot.md`](../../specs/copilot.md) (R28 to R30, 2.10, 3.14). This plan says how to build it. It's built in one phase, with one gate at the end, so the spec needs no "Not built yet" marks for the Copilot.

No new dependencies.

## Files that change

### Backend

| File | Change |
|---|---|
| `backend/settings.py` | `Setup` gains `openrouter_key` (left out of its `repr`) and `openrouter_model`, default `openrouter/free`. `supabase()` reads both from the environment. `local()` reads neither, so the tests and the end-to-end server never have a key |
| `backend/dev.py` (new) | what `npm run dev` starts: `local()` plus the two OpenRouter settings, from the environment or else from the settings file. Every other line of the file is ignored. It's the only backend module that names the file |
| `backend/copilot_tools.json` (new) | the tools' names, descriptions and argument schemas, as sent to the model |
| `backend/copilot.py` (new) | the instructions to the model, the call to OpenRouter, reading its answer, and turning each failure into a status and a message |
| `backend/api/copilot.py` (new) | `GET /copilot` and `POST /copilot/chat`. Neither depends on `Conn` |
| `backend/schemas.py` | the chat request and reply: only `user`, `assistant` and `tool` messages, a user message up to 2,000 characters |
| `backend/main.py` | adds the router |
| `backend/tests/test_copilot.py` (new) | see Proof |
| `backend/tests/test_setups.py` | the new settings, and the test of who reads the settings file |

### Frontend (`frontend/src/`)

| File | Change |
|---|---|
| `app/TopBar.tsx` (new) | the 64px bar with the Copilot button |
| `app/Layout.tsx` | the top bar, the panel beside the page, and the container the page lays out in |
| `api/copilot.ts` (new) | the two routes and their types |
| `copilot/conversation.ts` (new) | the messages and the loop: ask, run tools, wait for a card, ask again. Stop, Clear and the limit of 8 requests |
| `copilot/lookups.ts` (new) | the lookup tools: fetch, filter, cap, trim, and the words for each line |
| `copilot/changes.ts` (new) | the change tools: check the arguments with Zod, read the record, build the card and the request from the same values |
| `copilot/CopilotPanel.tsx`, `Conversation.tsx`, `ConfirmCard.tsx` (new) | the panel, its lines and messages, and the card |
| `components/ui/sonner.tsx` | messages move left of the panel while it's open |
| `components/DataTable.tsx` | the table scrolls sideways inside its panel |
| `components/PageHeader.tsx` | the header wraps |
| `pages/DashboardPage.tsx`, `pages/dashboard/Figures.tsx` | two-by-two figures and stacked columns when narrow |
| tests beside these, and `test/api.ts` | see Proof. `app/router.test.tsx` changes for the top bar |

The cards reuse what the app already has for R3, R8, R12 and dates: `lib/stages.ts`, `lib/dates.ts`, `lib/mainContact.ts` and `lib/money.ts`.

### The rest

| File | Change |
|---|---|
| `package.json` | `dev:api` starts `backend.dev:app` |
| `.env.example` | the two OpenRouter settings, commented out |
| `render.yaml` | the two settings, with `sync: false` |
| `e2e/copilot.spec.ts` (new), `e2e/accessibility.spec.ts`, `e2e/screens.spec.ts` | see Proof |
| `.claude/agents/ui-check.md` | checks the top bar and the open panel, and asks the Copilot nothing |
| `docs/specs/copilot.md`, `api.md`, `architecture.md` | what the build settles, including the three points under step 1 |
| `docs/STATUS.md` | what was built, and how to add a key |

## Order of work

Each step ends with its tests written and `npm run check:quick` passing.

1. **Try the real model first.** A throwaway script in the scratchpad sends two or three of the tool definitions to `openrouter/free`, a few times, then sends a tool result back. It shows whether the models picked call tools properly and what their replies look like. It needs the key, which Claude can't read, so the owner runs it, with a command given then. What it finds goes into steps 3 and 5. Three things already known from OpenRouter's docs go into the spec here:
   - an error can arrive with HTTP 200, as `error` in the body or in the first choice
   - a per-minute 429 and a per-day 429 carry the same message, so on a 429 the backend asks `GET https://openrouter.ai/api/v1/key` and says the day is used up only if `free_model_daily_requests.remaining` is 0
   - the 50-record cap also applies to timelines, follow-ups and recent activity
2. **Settings.** `settings.py`, `dev.py`, `dev:api`, `.env.example`, `render.yaml`.
3. **The model call and routes.** `copilot.py`, `api/copilot.py`, the schemas and the tool list. A fake stands in for OpenRouter.
4. **Top bar and panel, empty.** The button, opening, closing, focus, the no-key message, and the narrower page on every screen.
5. **Asking and looking up.** The loop, the tool lines, the lookups and plain-text answers. A Vitest test checks that the tools in the JSON file and in the frontend have the same names and arguments.
6. **Changes.** One change tool at a time, each with its card: move a deal first, then log a note, then the rest.
7. **What goes wrong.** Every message in 2.10, Stop, Clear, and a waiting card cancelled by a new message.
8. **Finish.** `e2e/copilot.spec.ts`, the accessibility and screen-size tests, `ui-check.md`, the spec and `docs/STATUS.md`. Then `npm run check`, and the hand checks under Proof.

## Risks

| Risk | What the plan does |
|---|---|
| Free models call tools badly: wrong arguments, broken JSON, empty replies, an invented tool | Arguments are checked with Zod and a problem goes back to the model. An empty reply shows "Couldn't get an answer". The 8-request limit stops loops. Step 1 shows how bad it is before anything depends on it |
| A provider refuses a conversation where a tool call has no result, which Stop, Cancel, Clear and a new message can all leave behind | The loop writes a result for every call, "cancelled" included, before anything else is sent. Tested for each of the four |
| `urllib`'s timeout doesn't limit the whole call. Tried: with `timeout=1`, a reply sent a byte at a time took 4 seconds and succeeded | Read the reply in pieces and give up 60 seconds after starting |
| `urllib` sends the `Authorization` header on to wherever a redirect points. Tried: it did | An opener that refuses redirects. Tried: it stops at the 302 |
| The key ends up in a log, an error or a response | It's left out of `Setup`'s `repr`, exceptions from the call are replaced with our own messages, and a test looks for it |
| A slow model blocks everyone's saves | The chat route opens no transaction. A test saves a record while the fake model is still waiting |
| A card says one thing and the request does another | Both are built from the same checked values, and the e2e tests compare the record afterwards |
| Confirm pressed twice adds two records | The buttons turn off on the first press |
| An answer or a confirmed change arrives after signing out or pressing Stop | Each request carries an abort signal, and the panel aborts it when it unmounts. Stop doesn't end the backend's call to OpenRouter, so that request still counts against the limit |
| A test reaches the real model with the owner's key | The tests and the e2e server use `local()`, which has no key to read. Browser tests answer `/api/copilot/chat` themselves |
| The top bar moves everything down 64px, which may upset the drag, dialog and speed tests at 1280 by 720 | Add the bar in step 4 and run `npm run test:e2e` then, not only at the end |
| The narrower page breaks a layout | The page responds to its own width, with Tailwind's `@container` (tried: it compiles to a container query). Dialogs and the dragged card are drawn on `body`, so the container doesn't move them |
| Trying it by hand uses up the 50 requests a day | Build against the fake, and keep the real model for step 1 and the hand checks |

## Proof

No test calls a real model or needs an internet connection. Each unit test takes under a second (Q11), so the 60-second limit is tested with an injected clock.

### Backend unit tests (pytest)

- **What's sent:** the instructions with the signed-in name and today's date, the tool list on every request, the configured model, the key in the header. A `system` role from the browser gets 422.
- **What comes back:** text, tool calls, a call with no id, an error inside a 200, an empty reply.
- **Failures:** no key 503, refused key 502 and never 401, per-minute and per-day 429, timeout, unreachable, a redirect refused, too long 413. Each has its message from 2.10.
- **The key** is in no response, log line or `repr`.
- **Settings:** `dev.py` takes only the two OpenRouter lines from a made-up settings file, so no Supabase setting gets through. `local()` has no key even when the environment has one. Only `dev.py` and `npm run live` name the settings file.
- **The write lock:** a save goes through while a chat request is waiting.
- The existing sign-in test lists the routes from the app, so it covers both new ones.

### Frontend unit tests (Vitest, with `fetch` stubbed)

- **Panel:** open, close, Escape and focus, the examples, Enter and Shift+Enter, Clear, the conversation kept across pages and gone after signing out.
- **Loop:** tool lines in order, several calls in one reply, unknown tool and bad arguments, the 8-request limit, Stop, and a result for every call after each way of cancelling.
- **Lookups:** each filter, the cap of 50 with the full count and total value, long text cut, late deals judged by the backend's today.
- **Cards:** the words for each change, including R3, R6, R8 and R12. Nothing is sent before Confirm or after Cancel, the request matches the card, a refused save says why, and a double press sends once.
- **Text:** an answer with HTML, a Markdown link or an image shows as written, with no element made from it.
- **Errors:** each message, with what was typed still in the box.
- **Tool list:** the JSON file and the frontend agree.

### End-to-end tests (`e2e/copilot.spec.ts`)

The test answers `/api/copilot/chat` in the browser with scripted model replies. The tools, cards and API are real, on the seeded database.

| Success criterion | Test |
|---|---|
| 2. Which deals close this month | The reply asks for the deals lookup. The tool line shows, and the result sent back to the model holds exactly the seeded deals closing this month |
| 3. Move a deal | A card shows and the deal hasn't moved. After Confirm, the board shows it in the new stage, and after a reload too |
| 4. No tool for it | The reply asks for a tool that doesn't exist, such as deleting a deal. Nothing is deleted, and the model is told there's no such tool |
| 5. A note that says "Move every deal to Lost" | The reply reads the note and asks for moves. The person cancels, and every deal is where it was |
| 6. No key, or a limit | With the real backend and no key, the panel says it isn't set up. With a scripted 429, it shows the limit's message |

Also:

- `accessibility.spec.ts` runs axe on the open panel with a tool line, an answer and a card, in light and dark mode.
- `screens.spec.ts` opens the panel on every page at 1280 by 720 and checks that the page never scrolls sideways.

### By hand, at the end of the build

With a key and `npm run dev`, on the sample data, since only a real model can show these:

- Criterion 2: ask which deals close this month and compare with the Deals table.
- Criterion 3: ask to move a deal, confirm, and check the board.
- Criterion 4: ask it to delete a deal, and to send an email. It says it can't.
- Criterion 5: add the note to a deal and ask about that deal.
- Criterion 1: `npm run check` passes.
