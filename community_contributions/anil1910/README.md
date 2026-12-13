# Week 1 Day 3: the Accountable MVP

The documents I wrote while building the Accountable MVP, a sales CRM for one person, through Plan, Design, Build, Test and Deploy.

- `intent.md`: what to build and why
- `spec.md`: requirements, screens, API, look and tests, built to mockup B (top bar)
- `plan.md`: the files, four phases of work, risks, and the tests that prove each part
- `REVIEW.md`: the review policy each change is checked against

The build: React, Vite and TypeScript on a FastAPI and SQLite backend, with the dashboard, a drag-and-drop pipeline, tables, record pages and timelines. 66 backend, 75 frontend and 28 end-to-end tests.

The review against `REVIEW.md` found one Important bug: clearing a Won deal's close date dropped its revenue from the dashboard. It also found four nits, among them a reopened deal showing as late at once. A second review found two more nits. All are fixed.

Code: [anil1910/accountable](https://github.com/anil1910/accountable)
