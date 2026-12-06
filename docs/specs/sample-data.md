# Sample data

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file.

## 3.8 Sample data

`backend/seed.py` builds the data from a fixed random seed, with every date counted from today. It's the same data each time, kept current: `npm run seed` brings the dates up to date again.

- **People:** four made-up people on the sales team, with emails at the reserved `accountable.example` domain: Priya Shah (priya@), Sam Okafor (sam@), Lena Ortiz (lena@), and jordan@accountable.example, who has no display name, so their records show their email and their initials come from it (R26). Their ids are fixed, `00000000-0000-4000-8000-000000000001` to `…004` in that order (`seed.MADE_UP_PEOPLE`). These are the people the local stand-in signs in as (2.8).
- **Who added and changed it:** every record and activity names one of the four as who added it and who last changed it, spread across them. They're picked with a random seed of their own, so the rest of the sample data is the same as it was before sign-in. Each automatic entry names the person who made the change (R25): a deal's stage moves are by whoever added it, apart from its last move, which is by whoever last changed it. A "became a customer" entry, and that contact's last change, are by whoever won the deal.
- **Organizations:** about 30, fictional, across about 10 industries, such as healthcare, retail, finance, manufacturing, education, logistics, hospitality, non-profit, software and energy. Websites use the reserved `.example` domain, so no link leads to a real company.
- **Contacts:** about 90, at every status. Three are freelancers with no organization. Every main contact of a won deal is a customer.
- **Deals:** about 70 projects and retainers, such as "Website rebuild", "Data platform migration" and "IT support retainer". Values run from $10,000 to $250,000 in steps of $500.
  - About 25 are open across New to Negotiation, closing in the next 1 to 4 months, and 4 of them are late.
  - About 30 are won across the past 12 months, with a rising trend. 4 of them closed in the last 30 days, and at least one closed this month.
  - About 15 are lost across the past 12 months. 3 of them closed in the last 30 days.
  - Each deal has stage move entries that match how it got to its stage, and its furthest stage is set to match.
- **Activities:** about 300 notes, calls and emails on contacts and deals over the past year. 5 follow-ups are overdue, 6 are due in the next 7 days, and the rest are done.
- **Board order:** each column starts in close date order.

`npm run seed` replaces everything in the local database with the sample data. It works whether the app is running or not, and a refresh shows the result. A person who is signed in stays signed in, since the made-up people keep their ids. It never touches Supabase (3.13).

Supabase gets the same sample data, made-up people included, on the backend's first start against its empty database (3.1). There, the made-up people only show as who added and changed the sample records: they can't sign in, because they aren't people in Supabase.
