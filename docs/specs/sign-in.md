# Signing in, people and who added what

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Section 2.2 is split by area, and this file has the part about people.

## 2.2 Rules

**Who added and changed a record**

- **R25.** Each organization, contact, deal and activity records who added it and when, and who last changed it and when. The person is always the one whose sign-in made the request, never a person named in the request (Q9).
  - A change counts when a save changes the record, including what a rule changes in it: the probability set from a stage (R3), a contact becoming a customer (R6), a main contact cleared (R11, R12), a card's place on the board (R9, R10) and a follow-up marked done or not done (R23).
  - Moving a card changes only that deal's "last changed", even when other cards shift to make room.
  - Links that the database clears because another record was deleted (R14, R15) don't count as changes.
  - An automatic entry (R5, R6) is added by the person whose change made it.
  - A record from before sign-in, in a database that already existed before this was built, has no one recorded as adding or changing it. It shows when it was added, but not by whom, until someone changes it.

**Names**

- **R26.** A person's name is the display name set for them in Supabase when they're added, or their email when none is set. Records show that name. The backend keeps each person's latest name and email from their sign-in, so a name changed in Supabase shows on every record they added or changed once their sign-in next renews, within the hour. A person removed from Supabase keeps their name on the records they added and changed. The made-up people's names come from the sample data (3.8).

## 2.8 Signing in

**The sign-in screen**

- Signed out, every address shows the sign-in screen instead of the page, with no sidebar or top bar. Once signed in, the page that was asked for shows.
- The screen is one panel in the middle of the page: the wordmark "Accountable", the heading "Sign in", then the form. It follows the theme saved in the browser (2.7).
- **On Render and with `npm run live`**, the form has Email and Password fields and a "Sign in" button.
  - A wrong email or password shows "Wrong email or password." under the fields. The email stays filled in, and the password is cleared.
  - Any other failure, such as no internet connection, shows "Couldn't sign in. Check your connection and try again."
  - While it's signing in, the button says "Signing in…" and can't be pressed again.
  - The fields work with the browser's password manager.
  - There's no sign-up and no password reset. The owner adds people in Supabase's dashboard (3.13).
- **With `npm run dev` and in the tests**, the local stand-in shows instead. It lists the made-up people from the sample data (3.8), each with their name and email, and clicking one signs in as them. A line above the list says "This copy runs on this computer with made-up people. Choose who to sign in as." There's no password, and nothing reaches Supabase.

**Staying signed in**

- A sign-in lasts in that browser, through refreshes and restarts, until Sign out. Supabase renews it in the background.
- If a sign-in ends some other way, such as when its renewal is refused, the next request is refused (Q9) and the sign-in screen shows. Anything typed and not yet saved is lost. After signing in again, the same page shows.
- A person removed in Supabase can keep using the app until their current sign-in runs out, within the hour, because the backend checks tokens itself (3.12).

**Signing out**

- "Sign out", in the menu under your initials (2.3), ends the sign-in in this browser and with Supabase, and shows the sign-in screen.
- Everything the app had loaded is cleared from the page, so the next person to sign in on that browser sees none of it.
- The theme stays as it was chosen.

**Your initials**

- The top bar shows your initials in a circle: the first letters of the first and last words of your name, such as "PS" for Priya Shah, or one letter for a name of one word.
- With no name set, they're the first two letters of your email, such as "JO" for jordan@accountable.example.
- Initials are always capitals. The circle's accessible name is "Account menu for" and your name.

## 3.12 Sign-in, built

**Which sign-in.** The command that starts the backend decides between Supabase Auth and the local stand-in, never which settings happen to be set (3.13). The frontend asks the backend which one to show (`GET /api/sign-in-settings`, 3.4).

**Supabase Auth**

- The browser signs in with Supabase Auth directly, with the email, the password and the publishable key. Supabase answers with an access token and a refresh token, and renews the access token before it runs out.
- The browser sends the access token with every API request, as `Authorization: Bearer <token>`.
- The backend checks each token itself, without a request to Supabase each time:
  - It's signed with one of the project's signing keys. The project signs tokens with asymmetric keys, so the backend checks them with the public keys Supabase publishes for the project and needs no secret. It fetches those keys and keeps them, and fetches them again when a token names a key it doesn't have.
  - It hasn't expired, and its audience is `authenticated`.
  - It isn't an anonymous sign-in.
- From the token it takes the person's id, email and display name. It never reads a person from the request's body, query or other headers.
- Because the backend doesn't ask Supabase about each token, a token stays good until it runs out, even after the person is removed or signs out in another browser. With Supabase's default, that's at most an hour.

**The local stand-in**

- It exists only in the local setup. Its sign-in route isn't there at all when the backend runs against Supabase.
- Signing in as a made-up person gives the browser a token like Supabase's, which the browser keeps and sends the same way.
- The stand-in signs its tokens with a key made on that computer and kept beside its local database, which git ignores. So its tokens work only with that copy, and a sign-in lasts through a restart of `npm run dev`. The backend checks them the same way as Supabase's.

**People**

- The `people` table (3.3) has everyone who has signed in, and the made-up people of the sample data.
- On each request, the backend makes sure the person is in it, with the name and email from their token (R26). It writes only when something has changed.
- The routes that save set who added and who last changed the record from the signed-in person (R25). They ignore any such field sent in the request.
