# Signing in, people and who added what

Part of the Accountable spec. Read [`docs/spec.md`](../spec.md) first: it has the summary, what holds in every area, and the index. Numbers such as 2.3 and R12 are the spec's own, so they're the same in every file. Section 2.2 is split by area, and this file has the part about people.

## 2.2 Rules

**Who added and changed a record**

- **R25.** Each organization, contact, deal and activity records who added it and when, and who last changed it and when. The person is always the one whose sign-in made the request, never a person named in the request (Q9).
  - A change counts when a save changes the record, including what a rule changes in it: the probability set from a stage (R3), a contact becoming a customer (R6), a main contact cleared (R11, R12), a card's place on the board (R9, R10) and a follow-up marked done or not done (R23).
  - A save that leaves every value as it was isn't a change, so who last changed the record, and when, stay as they were. Dropping a card where it already sits isn't a change either.
  - Moving a card changes only that deal's "last changed", even when other cards shift to make room.
  - Links that the database clears because another record was deleted (R14, R15) don't count as changes.
  - An automatic entry (R5, R6) is added by the person whose change made it. Its "when" is the moment of that change, the same as when it was added.
  - A record from before sign-in, in a database that already existed before this was built, has no one recorded as adding or changing it. It shows when it was added, but not by whom, until someone changes it.

**Names**

- **R26.** A person's name is the display name set for them in Supabase when they're added, or their email when none is set. A blank display name counts as none. Records show that name. The backend keeps each person's latest name and email from their sign-in, so a name changed in Supabase shows on every record they added or changed once their sign-in next renews, within the hour. A person removed from Supabase keeps their name on the records they added and changed. The made-up people's names come from the sample data (3.8).

## 2.8 Signing in

**The sign-in screen**

- Signed out, every address shows the sign-in screen instead of the page, with no sidebar or top bar. Once signed in, the page that was asked for shows.
- The screen is one panel in the middle of the page: the wordmark "Accountable", the heading "Sign in", then the form. It follows the theme saved in the browser (2.7).
- If the backend can't be reached to find out which sign-in to show, or Supabase can't be reached to renew a saved sign-in, the panel says "Couldn't reach Accountable. Check that it's running, then try again." with a Try again button. A saved sign-in stays saved, so Try again carries on with it once both answer.
- **On Render and with `npm run live`**, the form has Email and Password fields and a "Sign in" button.
  - An empty field says "Enter your email." or "Enter your password." under it, and nothing is sent.
  - A wrong email or password shows "Wrong email or password." under the fields. The email stays filled in, and the password is cleared.
  - Any other failure, such as no internet connection, shows "Couldn't sign in. Check your connection and try again."
  - While it's signing in, the button says "Signing in…" and can't be pressed again.
  - The fields work with the browser's password manager.
  - There's no sign-up and no password reset. The owner adds people in Supabase's dashboard (3.13).
- **With `npm run dev` and in the tests**, the local stand-in shows instead. It lists the made-up people from the sample data (3.8), each with their name and email, or their email alone when they have no name, and clicking one signs in as them. A line above the list says "This copy runs on this computer with made-up people. Choose who to sign in as." There's no password, and nothing reaches Supabase. If signing in fails, it says "Couldn't sign in. Check your connection and try again."

**Staying signed in**

- A sign-in lasts in that browser, through refreshes and restarts, until Sign out. Supabase renews it in the background.
- If Supabase can't be reached when the sign-in needs renewing, because of no internet connection or an outage at Supabase, the sign-in isn't ended. Requests fail as they do offline, and once Supabase answers again the sign-in carries on, with nothing to type again.
- If a sign-in ends some other way, such as when its renewal is refused, the next request is refused (Q9) and the sign-in screen shows. Anything typed and not yet saved is lost. After signing in again, the same page shows.
- A person removed in Supabase can keep using the app until their current sign-in runs out, within the hour, because the backend checks tokens itself (3.12).

**Signing out**

- "Sign out", in the menu under your initials (2.3), ends the sign-in in this browser and with Supabase, and shows the sign-in screen. It ends only this browser's sign-in: any other browser the person is signed in on stays signed in.
- Everything the app had loaded is cleared from the page, the Copilot's conversation included, so the next person to sign in on that browser sees none of it.
- The theme stays as it was chosen.

**Not built yet:** Sign out is in the menu under your initials, which comes in Phase 3 of the `multi-user` change. Until then there's no way to sign out on screen. A sign-in lasts in that browser until it ends some other way, as above, or until the browser's data for the site is cleared. So on Render, sign in only on a computer of your own (3.13).

**Your initials**

- The top bar shows your initials in a circle: the first letters of the first and last words of your name, such as "PS" for Priya Shah, or one letter for a name of one word.
- With no name set, they're the first two letters of your email, such as "JO" for jordan@accountable.example.
- Initials are always capitals. The circle's accessible name is "Account menu for" and your name.

**Not built yet:** the initials come with the menu in Phase 3 of the `multi-user` change, so they don't show anywhere so far. `/api/me` already sends the name and email they're made from (3.4).

## 3.12 Sign-in, built

**Which sign-in.** The command that starts the backend decides between Supabase Auth and the local stand-in, never which settings happen to be set (3.13). The frontend asks the backend which one to show (`GET /api/sign-in-settings`, 3.4).

**Supabase Auth**

- The browser signs in with Supabase Auth directly, with the email, the password and the publishable key. Supabase answers with an access token and a refresh token, and renews the access token before it runs out.
- The browser sends the access token with every API request, as `Authorization: Bearer <token>`.
- The backend checks each token itself, without a request to Supabase each time:
  - It's signed with one of the project's signing keys. The project signs tokens with asymmetric keys, so the backend checks them with the public keys Supabase publishes for the project and needs no secret. Only ES256 and RS256 count, so a project still on Supabase's legacy shared secret (HS256) can't sign anyone in.
  - It fetches those keys from `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`, which needs no key, and keeps them. A token check fetches them again when the token names a key that isn't kept, or when the kept keys are 10 minutes old, and either way at most once every 30 seconds. There's no timer, and no fetch on every request. A fetch replaces the kept keys entirely, so a key revoked in Supabase is refused within 10 minutes.
  - A fetch that fails keeps the old keys and tries again after 30 seconds, so a short outage at Supabase doesn't sign everyone out. The cost: during such an outage, a key revoked at the same time stays trusted until a fetch succeeds.
  - If the keys can't be fetched and the token names a key that isn't kept, the request gets 503 instead of 401 (3.4), so the browser doesn't sign the person out.
  - It hasn't expired, its audience is `authenticated`, and its issuer is `<SUPABASE_URL>/auth/v1`. It must have `exp`, `iat`, `iss`, `aud`, `sub` and an email. The expiry and issue time allow 30 seconds of difference between Supabase's clock and the backend's.
  - It isn't an anonymous sign-in: `is_anonymous` must be false, and a token without it is refused.
- From the token it takes the person's id (`sub`), email and display name, from `user_metadata.display_name`. It never reads a person from the request's body, query or other headers.
- Because the backend doesn't ask Supabase about each token, a token stays good until it runs out, even after the person is removed or signs out in another browser. With Supabase's default, that's at most an hour.

**The local stand-in**

- It exists only in the local setup. Its sign-in route isn't there at all when the backend runs against Supabase.
- Signing in as a made-up person gives the browser a token like Supabase's, which the browser keeps and sends the same way. Its issuer is `accountable-local-stand-in`, and it lasts 30 days.
- The stand-in signs its tokens with a P-256 key (ES256) made on that computer on first use and kept as `stand-in-key.pem` beside its local database, which git ignores. Where the system allows, only the computer's user can read the file. So its tokens work only with that copy, and a sign-in lasts through a restart of `npm run dev`. The backend checks them the same way as Supabase's.

**People**

- The `people` table (3.3) has everyone who has signed in, and the made-up people of the sample data.
- On each request, the backend makes sure the person is in it, with the name and email from their token (R26). It writes only when something has changed.
- The routes that save set who added and who last changed the record from the signed-in person (R25). They ignore any such field sent in the request.
