# UNMET Privacy Policy: DRAFT FOR OWNER REVIEW

> **Not published.** This draft describes the final version being prepared (optional accounts, account
> sync, no sync codes), written on 2026-12-31. Sync and account deletion are still being built, so check
> every statement marked **[check ...]** against the finished version. Items in **[brackets]** need the
> owner's input. It follows the headings of Saudi Arabia's Personal Data Protection Law (PDPL), Articles
> 12 and 13. It is not legal advice; have it reviewed before publishing.

**Effective date:** [date]
**Who we are:** UNMET ("we") is operated by [legal name], [city], [country: Saudi Arabia?]. We decide how and why your personal data is used (the "controller"). Contact: [public contact email].

## 1. The short version

- **An account is optional.** You can use UNMET as a guest, with every feature except syncing between devices.
- **As a guest,** your habits, calendar, goals and journals stay in your own browser, on your device.
- **With an account,** we store your email address, and we keep a copy of your habits, calendar and goals in our database so they appear on your other devices. **Your journals are not synced.** They stay on the device where you wrote them.
- Whether or not you have an account, some data leaves your device when **you** use:
  - **AI planning** ("Turn into a plan") or the **AI Task Splitter** ("Break it down"): the text is sent to Anthropic.
  - **Voice dictation:** your browser's speech service processes the audio.
- Our database is in **Germany** and some of our providers are in other countries, so using these features sends data outside Saudi Arabia (§7).
- UNMET uses no analytics, advertising trackers or advertising cookies, and we don't sell personal data.

## 2. Data stored on your device

UNMET saves the following in your browser's local storage, for guests and account holders:
- your first name and chosen goals
- habits and their completion history
- calendar routines and events
- morning intentions, evening reflections and free-form journal entries (including any AI-generated plans)
- Task Splitter goals and steps
- display and reminder preferences, and whether you've seen the intro tour
- one backup copy, made before an import or a restore so you can undo it
- if you sign in, your sign-in session and any changes waiting to sync

**Who can see it:** anyone who uses the same browser profile on your device, and browser extensions with access to web pages, may be able to read it. If you share a device, use a separate browser profile.

**Signing out** ends your session. It does not by itself delete the data on that device. [check: match the final sign-out screen]

**How to delete it:** Settings → "Reset all data", or clear your browser's site data for UNMET. [check: say what a reset does to the account copy when you're signed in]

**How to export it:** Settings → "Export my data" downloads a copy as a file.

## 3. AI planning and the AI Task Splitter

When you choose "Turn into a plan" in the free-form journal:

- **What we send:** the text of that entry (up to its first 4,000 characters) goes from your browser to our server function and then to **Anthropic** (the provider of the Claude AI models), which returns a suggested plan.
- **What we keep:**
  - Our server does **not** store the text.
  - Our logs record only technical details, such as whether the request succeeded, how long it took and how much AI processing it used. They never include your text.
  - The resulting plan is saved on your device with the entry.
- **How Anthropic handles it:** Anthropic processes the text under its commercial terms. By default it deletes API inputs and outputs within 30 days, except where the law or enforcing its usage policy requires longer, and does not use them to train its models. [Link Anthropic's commercial terms and privacy pages.] Anthropic is in the United States.
- **If you don't want this:** don't use AI planning. "Save entry" keeps a free-form entry on your device only, and the rest of the journal works entirely on your device.

**AI Task Splitter.** When you choose "Break it down" in the Task Splitter:

- **What we send:** the task text (up to 300 characters), the "what gets in the way" options you selected (if any), your optional note (up to 300 characters) and the app language. These go from your browser to our server function and then to **Anthropic**, which returns suggested steps.
- **What we keep:** the same as AI planning above. Our server does not store the text, and our logs never include it. The steps are saved on your device, and in your account if you're signed in (§4). Your selected options and note are also remembered **on your device** for next time.
- **If it isn't available:** the app shows general starter steps created on your device, and nothing is sent.

**Abuse prevention:** to limit misuse, our server counts AI requests per visitor, using a one-way
scrambled ("hashed") form of your IP address combined with a secret value. We do not store your IP
address itself. These counters expire within about a day. We also keep daily totals (number of
requests and amount of AI processing, with no personal information) for up to 90 days to monitor
costs and reliability.

## 4. Accounts and sync

**Creating an account.** You give us your email address and we email you a one-time 6-digit code. There is no password.

**What we collect with an account:**

| Data | Why | Required? |
|---|---|---|
| Email address | To sign you in and send your code | Required for an account. Without it you can still use UNMET as a guest. |
| Account records (creation and sign-in times, technical sign-in logs) | To run and protect your account | Created automatically with an account |
| First name, chosen goals, theme, language and calendar view | To show UNMET the same way on your devices | Part of sync |
| Habits and completions, calendar events and routines, goals and steps | To sync them between your devices | Part of sync |

**What we don't collect:** your journals (morning, evening and free-form) and "What matters today" are not uploaded to your account, and neither are your reminder settings or unfinished drafts. This means the Today circle can look different on another device.

**Signing in on a device that already has data:** we ask you before adding that data to your account.

**Sensitive information.** What you name a habit or event is up to you, but it can reveal things such as your health or religion (for example medication, therapy or prayer). We don't ask for this and never use it for advertising. If you'd rather not have it stored in an account, use UNMET as a guest or choose a neutral name.

**Who can access it:** each account can only read its own data, and this is enforced by the database. The data is encrypted in transit and at rest, but it is **not end-to-end encrypted**: people who administer our database can technically access it.

**Staying signed in:** your browser keeps a session so you stay signed in. Signing out ends it in that browser. "Sign out everywhere" ends your sessions on all devices.

**Deleting your account:** Settings → "Delete account" [check the final label] deletes your account and its synced data from our database. Provider backups may keep a copy for a limited time: [owner to confirm the Supabase plan's backup period]. The copy on your device stays unless you erase it too.

**Emails:** we use your email address only for sign-in codes and essential messages about your account or this policy. We won't send marketing without asking for your permission first.

**Old sync codes** have been removed and are no longer needed.

## 5. Reminders, recap and voice

- **Reminders** are optional and off by default. They are created by your browser on your device, with no server.
- **Your Week, Unmet** and **Insights** are calculated on your device. A shared recap image contains only what it shows (habit names only if you turn that on), and UNMET uploads nothing when you share it.
- **Voice dictation** uses your browser's own speech recognition. UNMET never receives or stores audio. Your browser may send it to its maker's service (Google for Chrome, Microsoft for Edge, Apple for Safari), under that company's privacy policy. You can deny or revoke microphone permission at any time.

## 6. Why we're allowed to use your data (legal basis)

- **Account, sync and AI features:** your consent, which you give when you create an account or choose to send text to an AI feature. You can withdraw it at any time by deleting your account or no longer using the feature. Withdrawing doesn't affect what was done before.
- **Security and preventing misuse** (rate limits, technical logs): our legitimate interest in keeping UNMET safe and available. We don't rely on this for sensitive data.
- [Legal review: confirm these bases, and that the consent wording in the app matches.]

## 7. Who receives your data, and where

| Provider | What it does | Data | Location |
|---|---|---|---|
| Supabase | Accounts and database | Email, account records, synced data | Frankfurt, Germany [confirm for the live project] |
| Resend | Sends sign-in codes | Email address, the code email | Ireland is the sending region; [confirm where Resend stores its records] |
| Vercel | Hosts the site and server functions | IP address, browser type, page requested; AI text passes through without being stored by us | [confirm region and log retention] |
| Anthropic | AI features | The text you choose to send | United States |
| Upstash | Counts AI requests to prevent misuse [only if connected] | Hashed IP counters | [region] |
| Google Fonts | Fonts | IP address and browser details | Google's servers, may be outside Saudi Arabia |

**Transfers outside Saudi Arabia.** These providers process data outside the Kingdom. We send only what each one needs. [Legal review: confirm the PDPL transfer condition relied on (Article 29 and the Transfer Regulation), the safeguard, such as SDAIA's standard contractual clauses with each provider, and the risk assessment.]

We don't share your data with anyone else, unless the law requires it.

## 8. How long we keep it, and how it's destroyed

- **Data on your device:** until you delete it.
- **Account and synced data:** until you delete your account. Items you delete are hidden straight away and removed from the database [period to confirm].
- **AI text:** not stored by us. Anthropic deletes it as described in §3.
- **AI request counters:** about a day. Daily totals contain no personal data and are kept up to 90 days.
- **Technical logs:** [Vercel, Supabase and Resend log periods].

## 9. Security

We use encrypted connections, database rules that keep each account's data separate, one-time codes instead of passwords, validation of imported data, rate limits and browser security headers. No method is completely secure, and we can't guarantee absolute security. If a breach could harm your data or your rights, we will notify you and the Saudi Data and AI Authority (SDAIA) as the law requires.

## 10. Your rights

Under the PDPL you can:
- **be informed** about why and how we use your data (this policy)
- **access** your data and get a **copy** in a readable format (Settings → "Export my data", or ask us)
- **correct** or update it
- **ask us to destroy** it (delete your account, or ask us)
- **withdraw your consent** at any time

To use a right we can't cover in Settings, email [public contact email]. We answer within 30 days, and may extend this by up to 30 more if a request needs unusual effort. We may need to confirm it's you, usually by replying from your account's email address. If you're not satisfied, you can complain to SDAIA. [Add the link to SDAIA's complaint service.]

## 11. Age

UNMET is for people aged **[18]** and over. We don't knowingly create accounts for anyone younger. If you think a younger person has an account, contact us and we'll delete it.

## 12. Subscriptions

UNMET doesn't offer paid subscriptions. This policy will be updated before that changes.

## 13. Changes and contact

We'll update this page and its effective date when how UNMET handles data changes. For significant changes we'll show a notice in the app or email account holders before they take effect.

Contact: [public contact email]

---

### Owner review checklist (remove before publishing)

**Only the owner can answer**
- [ ] Legal name, city and country
- [ ] Public contact email (one used only for UNMET)
- [ ] Minimum age (18 suggested: under 18 is a minor in Saudi Arabia, and a guardian's verified consent would be needed)

**Before launch, in the app**
- [ ] The policy is published in Arabic (`docs/privacy-policy-draft-ar.md`) and English at `/privacy`, and linked from the sign-in screen and Settings (PDPL Article 12: available *before* data is collected)
- [ ] An unticked box when an account is created: over the minimum age, agrees to the policy, to syncing habits that may reveal health or religion, and to storage outside Saudi Arabia
- [ ] Account deletion works
- [ ] Every **[check ...]** above matches the finished version

**Compliance, for a lawyer or SDAIA's own guidance**
- [ ] Whether UNMET must register on SDAIA's National Data Governance Platform (individuals can be covered; triggers include processing personal data as a main activity, or sensitive data)
- [ ] The basis, safeguards and risk assessment for storing data outside the Kingdom
- [ ] Follow SDAIA's draft amendments of October 2026, which would require storing personal data in the Kingdom. No report found that they were adopted as of 27 November 2026.
- [ ] Keep a record of processing activities (PDPL Article 31) and a breach plan (SDAIA within 72 hours)

**Provider facts**
- [ ] Live Supabase project region and backups; Resend, Vercel and Upstash regions and log periods
