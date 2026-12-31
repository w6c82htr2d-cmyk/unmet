# Unmet for iPhone

The app is the same code as the website, built with `--mode ios` and wrapped with Capacitor 9. The
parts that only the app has are in `src/native/`; a website build contains none of them.

| Part | Where |
|---|---|
| Screens, circles, calendar, journal, goals | `src/` (shared with the website) |
| Unmet+ screen and Apple purchases (StoreKit 2) | `src/native/plus.js`, `src/native/purchases.js` |
| Reminders that arrive with the app closed | `src/native/reminders.js` |
| Second copy of the data in the app's files | `src/native/mirror.js` |
| Beta note, minimum age, legal links | `src/native/config.js` |
| Xcode project, tests, test prices | `ios/App/` |

## State of the first beta
- **Data stays on the phone.** Text goes to the AI only after the person agrees (`src/native/api.js`).
  The live site has `/api/plan` but not `/api/split` yet, so "Break it down" uses the starter lists.
- **Login is built but off.** It turns on when a build gets `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY`. Before that: apply
  `supabase/migrations/20261231030000_delete_my_account.sql`, publish the privacy policy, decide the
  minimum age. Account sync is not connected: signing in does not copy data anywhere.
- **Unmet+ does not lock anything yet.** What it unlocks is still to be decided.
- No sync codes and no sample friends in the app.

## Products to create in App Store Connect
One subscription group, "Unmet+":

| Product ID | Length | Price (Saudi Arabia) |
|---|---|---|
| `unmet_plus_monthly` | 1 month | SAR 21.99 |
| `unmet_plus_yearly` | 1 year | SAR 149.99 |

The app shows whatever price Apple returns. `ios/App/UnmetPlus.storekit` is only for tests. Products
load in TestFlight only when the Paid Apps Agreement, bank and tax details are active.

## Tests
`.github/workflows/ios-test.yml` builds the app on a Mac at GitHub, runs it on a simulated iPhone,
and saves a recording, screenshots and results in `ios/preview/` on the branch (delete that folder
before merging) and logs as the `iphone-run-…` artifacts.

Last full pass: iOS 26.2 on 2026-12-31 (plans, purchase, refund, restore, failed purchase, data put
back, reminder with the app closed). On iOS 27 (same day)
a purchase by tapping, the reminder and data restore pass too. Refund, restore and failed purchase
are not confirmed there: the in-app purchase tests get no products from that simulator's test store
(cause not proven). One iOS 27 launch drew the top bar under the clock because CSS
`env(safe-area-inset-*)` stayed 0; `CapacitorView.swift` now sends the real values, and two tests
guard it (six launches in a row pass on both systems).

## Trying the app in a browser
Every Vercel preview of a branch with this code also has the app's screens at `/app` (sign in to
Vercel to open it). It is the app build with a pretend store (`src/native/trialPurchases.js`): no
Apple payment, no dependable reminders, and data stays in that browser. Never built for production.

## Sending a beta to TestFlight
1. App Store Connect: create the app with bundle ID `com.getunmet.app` (register the ID first under
   Certificates, Identifiers & Profiles) and the two products above.
2. App Store Connect, Users and Access, Integrations: create an API key with the Admin role (needed
   for automatic signing).
3. GitHub, repository Settings, Secrets and variables, Actions: add `APPLE_TEAM_ID`, `ASC_KEY_ID`,
   `ASC_ISSUER_ID` and `ASC_KEY_P8` (the whole text of the downloaded .p8 file). Never paste them in chat.
4. Change the number in `ios/BETA_BUILD` and push. `.github/workflows/ios-testflight.yml` uploads it.

This upload has not been run yet: it needs the Apple account.

Before the App Store: set `APP_BETA` to false, fill `PRIVACY_URL`, decide what Unmet+ unlocks.
