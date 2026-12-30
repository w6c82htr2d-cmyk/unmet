# Friends and comparing circles (design, for review)

> **Status: screens only, with made-up people.** They appear in local, test and Vercel Preview builds
> and are left out of production (`src/lib/features.js`). No friend data is saved or sent. No database change has
> been made.

## Rules
- **Both people agree.** An invite code works once and ends after 7 days. Using it only sends a request; the
  person who made the code still has to accept. Nobody can be searched for by name or email.
- **What a friend sees:** first name, when it was last updated, and three percentages (Today, Consistency over
  7 days, Momentum over 30 days). Nothing to show appears as "–", never 0%.
- **Never shared:** journals, calendar, tasks and goals. **Habit names** are off until someone turns them on for
  that one friend.
- **Pausing works both ways:** while either person has circles off, neither sees the other's.
- **Removing** takes effect at once for both people, without a notification.
- **No ranking.** People are compared one to one, as a share of their own plan.

## What has to be finished first
1. **Sign-in on the test project** works with real emails.
2. **Account sync (Phase C)**, or at least a step that sends the three percentages from the device. Without it a
   friend's circles have nowhere to come from.
3. **Account deletion** also removes friendships, invites and shared circles.
4. The **privacy policy** says what friends can see.

## Database, to be reviewed with Phase C
Existing tables stay readable by their owner only. Friends must never get a policy on `habits`,
`habit_completions` or `journal_entries`.

| Table | Holds | Who can read it |
|---|---|---|
| `friend_invites` | hash of the code, who made it, expiry, used or not | its maker |
| `friendships` | the pair, status (asked, accepted), each person's own sharing switches | the two people |
| `shared_circles` | one row per person: three percentages (0–100 or empty), the person's local date, updated time | its owner, and accepted friends while both have circles on |

- Using a code, accepting and removing go through database functions, so a browser can't mark a friendship as
  accepted by itself. Code attempts are rate-limited.
- Shared habit names need their own small table. They must not be read from `habits`.
- "Today" expires when the owner's local day ends, so yesterday's number is never shown as today's.
- Add checks to `tests/db/rls.test.sql`: a stranger, a pending request, a paused friend and a removed friend
  each read nothing.

## Code
`src/lib/friends.js` (rules), `src/lib/sampleFriends.js` (made-up people, to be replaced),
`src/pages/friends.js` (screens). `sharedCircles()` is the only path for a person's numbers to leave the device.
