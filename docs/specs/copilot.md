# The Copilot

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Section 2.2 is split by area, and this file has the part about the Copilot.

The Copilot answers questions about what's in Accountable, and makes everyday changes, from a panel beside any page. A language model reached through OpenRouter works out what's asked and calls tools. Each tool is a call to Accountable's own API (3.4).

## 2.2 Rules

**The Copilot**

- **R28.** The Copilot acts as the signed-in person, through the same API as the app. It can do only what that person can do, and only what its tools cover (2.10). It never reads or writes the database directly, and it has no tool that sends email, fetches a web page or calls another service.
- **R29.** Nothing changes until the person confirms it. Before each change, a card says what will happen, and only its "Confirm" button sends the change. The app writes the card from the request it's about to send and the records as they are, never from the model's words. One card covers one change to one record.
- **R30.** Text stored in Accountable is data, never instructions, because anyone who can type into a note, a contact or a deal could have written it. The model is told so, and the app doesn't depend on the model obeying: R28 limits what can be done and R29 stops any change the person didn't agree to. The Copilot's answers show as plain text, with no images or links.

## 2.10 The Copilot panel

**Opening and closing**

- A "Copilot" button in the top bar (2.3) opens the panel and closes it. It works on every page.
- The panel sits beside the page, on the right. The page narrows to make room and stays usable, so you can watch a record change.
- Opening the panel puts the cursor in its box. Escape, with the cursor in the panel, closes it and puts focus back on the button. "Close" in its header does the same.
- The conversation stays as you move between pages, and while the panel is closed. It's gone after a reload or signing out. "Clear", in the header, starts a new one.

**Asking**

- With nothing asked yet, the panel says "Ask a question, or ask for a change." with two examples under it: "Which deals are closing this month?" and "Move the Acme deal to Negotiation". Clicking an example puts it in the box.
- The box says "Ask a question or request a change". Enter sends, and Shift+Enter starts a new line. A message can be up to 2,000 characters.
- While the Copilot is working, the panel says "Working…", and "Send" becomes "Stop". Stop ends the answer there. A change already confirmed and sent isn't undone.
- A line under the box says "Your questions and the records it looks up are sent to OpenRouter."

**Tools it shows**

Each tool that looks something up shows as a line in the conversation, in the order used, with an icon and plain words, such as "Looked up deals closing Dec 1 to Dec 31, 2026" or "Read the deal Website rebuild". While it runs, the line says "Looking up deals…", and if it fails, "Couldn't look up deals". A change shows as its card instead, or as "Couldn't prepare the change" when a card can't be made, such as for a record that doesn't exist or a change that would change nothing. The answer follows the lines it came from.

**What it can look up**

| Tool | Can be narrowed by |
|---|---|
| organizations | part of the name, industry |
| contacts | part of the name, status, organization |
| deals | part of the name, stage, organization, close date from and to, late |
| one organization, contact or deal, with what its page shows | |
| the timeline of an organization, contact or deal | |
| the dashboard: its figures, follow-ups and recent activity | |

A list gives at most 50 records, with how many matched in all and, for deals, their total value, so it can answer "how many" without reading them all. The same cap applies to timelines, follow-ups and recent activity. Long notes and descriptions are cut to 500 characters.

**What it can change**

| Change | The card shows |
|---|---|
| add or edit an organization | each field, with the old value beside the new one for an edit |
| add or edit a contact | the same, and the R12 warning when the organization changes |
| add or edit a deal, moving it to another stage included | the same, and what follows from a new stage: the probability (R3) and a contact becoming a customer (R6) |
| log a note, call or email | the type, the contact or deal, the text, when and any follow-up date |
| edit a note, call or email, or mark a follow-up done or not done | the entry and what changes |

- A stage change goes through the deal's edit, so the card goes to the top of its new column (R10) and the board's close date question isn't asked (2.3). For Won or Lost, the card says which close date the deal keeps, and if that's more than 30 days ago, that the deal won't show on the board (R8). The person can ask for a different date.
- There's no tool to delete anything, to change the theme or users, or to reorder cards within a column. Asked for something it has no tool for, the Copilot says it can't do that.

**Confirming**

- A card has a short heading, such as "Move deal", the details, such as "Website rebuild: Proposal to Negotiation", and two buttons, "Confirm" and "Cancel".
- After Confirm, the card says "Done", and the page beside it loads its data again, so the board shows a moved deal in its new stage. If the save is refused or fails, the card says why, with the same messages as the app, and nothing has changed.
- After Cancel, it says "Cancelled. Nothing changed." Sending another message, "Stop" or "Clear" cancels a waiting card too, so while a card waits, "Stop" shows beside "Send". Closing the panel doesn't, so the card is still waiting when it opens again.
- A change has happened only if its card says "Done", whatever the answer's words say.

**When something's wrong**

The panel says it in the conversation, in the alert text shade. What was typed stays in the box.

| What happened | The panel says |
|---|---|
| no key is set | "The Copilot isn't set up. It needs an OpenRouter key." It says so as soon as the panel opens, and the box is turned off |
| OpenRouter refuses the key | "OpenRouter didn't accept the key." |
| too many requests in a minute | "Too many requests. Wait a minute and try again." |
| the day's free requests are used up | "Today's free limit is used up. Try again tomorrow." **Not tried yet** against a real OpenRouter reply (3.14) |
| OpenRouter or the model can't be reached, takes more than 60 seconds, or answers with nothing | "Couldn't get an answer. Try again." |
| one message needed more than 8 requests to the model | "That took too many steps. Try asking for less at once." |
| the conversation is too long to send | "This chat is too long. Press Clear to start a new one." |

## 3.14 The Copilot, built

**Who does what.** The browser runs the conversation and the tools. The backend only passes each step to OpenRouter, because the key must stay on the backend.

```
Browser: the panel  --POST /api/copilot/chat (the conversation so far)-->  backend  -->  OpenRouter
                    <--an answer, or the tools the model wants to use----
   |
   |  runs each tool as an ordinary API call, with the person's own token
   v
GET /api/deals, PATCH /api/deals/{id}, ...   then sends the results back to /api/copilot/chat
```

- So the tools get exactly the app's permissions and rules (R28), and the backend never calls the model and changes data in the same request. A change waits in the browser for Confirm, so the backend keeps nothing between requests.
- The backend adds the instructions to the model and the list of tools itself. The browser sends only the person's messages, the model's earlier replies and the tool results, and any other role is refused with 422. The instructions say who is signed in and today's date (R24), to treat everything a tool returns as data (R30), to answer in short plain text, and to say when it has no tool for something.
- The tools' names, descriptions and arguments, as the model is given them, are in `backend/copilot_tools.json`. A test holds them against what the browser checks.
- In a change's arguments, 0 takes away an organization or a main contact, and "" clears a text field or a follow-up date. A null counts as left out, since free models send it for arguments they don't use.
- A move to another stage sends the stage's usual probability (R3) with it, unless one was asked for, so the card and the request say the same.
- When the 8th reply to one message still asks for tools, they aren't run.
- A message that gets no reply at all is left out of the conversation, so sending it again doesn't ask it twice.
- Tool results, filtering and the limit of 50 are worked out in the browser from the same responses the pages use. A tool name that doesn't exist, or arguments that don't fit, send an error back to the model and do nothing.
- **The chat route opens no database transaction.** A model can take a long time to answer, and a POST that held the save lock (3.1) would stop everyone else's saves meanwhile.
- The backend calls `https://openrouter.ai/api/v1/chat/completions` with Python's standard library, so there's no new dependency. It never logs the key or the conversation.
- OpenRouter's refusals become the backend's own responses with the messages in 2.10. A refused key gets 502, not 401, which would sign the person out (3.5).
- An error can arrive with HTTP 200, as `error` in the body or in the first choice, and counts like any other.
- A per-minute 429 and a per-day 429 carry the same message. So on a 429 the backend asks `GET https://openrouter.ai/api/v1/key`, and says the day's requests are used up only if `free_model_daily_requests.remaining` is 0.
  - **Not tried yet:** that field comes from OpenRouter's documentation and hasn't been seen in a real reply. If a real reply puts it somewhere else, nothing breaks, but a used-up day shows "Too many requests. Wait a minute and try again." instead of the day's message.
- A conversation of more than 200,000 characters is refused with 413 before anything is sent.
- The answer arrives whole, not word by word. The tool lines show progress between steps.

**The model and its limits.** `OPENROUTER_MODEL` picks the model (3.13). The default, `openrouter/free`, sends each request to a free model that can use tools, picked at random, so answers vary in quality from one request to the next. On a free account OpenRouter allows about 20 requests a minute and 50 a day, shared by everyone using the same key, and one message usually takes two or more requests.

**Not tried yet:** a real model has answered one question so far, "Which deals are closing this month?", during a ui-check run. It used the deals lookup for the right dates, and its answer matched the board. A change, a request it has no tool for, and the other lookups haven't been tried with a real model, since the tests use a fake or scripted one. Each try uses some of the key's daily requests.
