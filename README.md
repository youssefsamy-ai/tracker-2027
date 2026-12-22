# 2027 | My Year of Growth

A private, local-first vision board and life planner for one year of study, growth, worship, health and habits.
There is no account, server, analytics or advertising.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

| Command | What it does |
|---|---|
| `npm ci` | Installs the exact package versions |
| `npm run dev` | Starts the development app at http://localhost:3000 |
| `npm run build` | Builds the static site into `out/` |
| `npm run preview` | Serves that build at http://localhost:4173 |
| `npm test` | Runs the tests |
| `npm run typecheck` / `npm run lint` | Checks types and code style |

## Finding your way

- **Home:** a wheel with the seven parts of life. Each opens its own section and shows how far its goals have come.
- **My 2027:** the year in numbers, the 52 weeks, habits, life balance, goals and what's next.
- **My day:** the day's plan, journal and every habit. Any day of the year can be planned ahead.
- **Goals:** each goal with its steps. A step can be sent to My day.
- **Reviews:** written answers beside the week's, month's or year's numbers.

## How tracking works

- **One record per day.** My day and every section edit the same daily record, so nothing is entered twice.
- **Tap to choose, tap again to clear.** A cleared or empty entry is "not recorded", never "missed" or "not done".
- **Rates use recorded entries only** and show the count beside them. Future days are never counted.
- **Reading entries move a book's current page.** A book counts as completed only when you confirm it.
- Unfinished tasks from earlier days wait under **Still open from before** until you do, move or delete them.
- A goal's percentage is the share of its steps that are done.
- Daily entries open on 1 January of the tracker year, which you can change in Settings.

## Grades and GPA

- A course percentage appears once its weights total 100%. It averages the components scored so far and never predicts a final grade.
- The app ships without grade points. Enter AUC's official ones in Settings to get a GPA estimate.
- If you enter an official GPA, tick "My official GPA already includes this course" on the courses it covers, so they aren't counted twice.

## Calendar and reviews

- The calendar reads dates from the section that owns them. Only personal events are added on the calendar itself.
- Habit overlays are off until you choose one.
- Reviews say what each number was measured from. Days without an entry and future days never count against you.
- For weekly targets, a week counts in the month it ends in.
- GPA, course percentages and opportunity outcomes are shown as they stand today, whichever period you open.

## Your data

- Records are stored in IndexedDB, in one browser on one device. They **do not sync**.
- Clearing site data deletes them. Private windows discard them on close.
- Each address has separate storage. Data entered on `localhost` won't appear on the deployed site.
- All GitHub Pages sites under one account share an origin, so don't publish code you don't trust under the same account.

### Back up

Settings & Data → **Export backup**. The JSON file isn't encrypted, so keep it somewhere private and out of this folder.

### Restore or move device

Settings & Data → **Import backup**. The file is checked and summarised before anything changes. Then choose:

- **Merge, keep my version:** adds new records only.
- **Merge, use the backup's version:** adds new records and overwrites the ones that differ.
- **Replace everything:** restores the backup exactly.

An import either finishes completely or changes nothing, and the latest one can be undone.

### Export to a spreadsheet

Settings & Data → **Export CSV** saves one kind of record at a time. It can't be imported back. Blank means not recorded.
Text that starts with `=`, `+`, `-` or `@` gets a leading apostrophe so a spreadsheet can't run it as a formula.

## How it's built

Next.js static export, TypeScript, Tailwind CSS, Dexie (IndexedDB) and Zod.

| File | Purpose |
|---|---|
| `src/lib/schema.ts` | Every record type, its validation and its defaults |
| `src/lib/db.ts` | Database tables and validated writes |
| `src/lib/backup.ts` | Export, import, undo and version upgrades |
| `src/lib/daily.ts` | Changes to daily records and reading entries |
| `src/lib/stats.ts` | Every total, rate and trend |
| `src/lib/grades.ts` | Course percentages and GPA estimates |
| `src/lib/opportunities.ts` | Opportunity views, sorting and deadlines |
| `src/lib/year.ts` | The year's totals, streak, weeks and life balance |
| `src/lib/goals.ts` | Goal progress |
| `src/lib/planner.ts` | Daily tasks and written reviews |
| `src/lib/areas.ts` | The seven parts of life and their colours |
| `src/lib/calendar.ts` | Collects calendar entries from every section |
| `src/lib/reports.ts` | Every number in the reviews and their charts |
| `src/lib/csv.ts` | Spreadsheet exports |
| `src/components/record-form.tsx` | One add, edit and delete form for all record types |
| `src/lib/dates.ts` | Time-zone-safe calendar dates |
| `src/lib/sections.ts` | Navigation |

To change a stored shape, bump `SCHEMA_VERSION`, add a Dexie version in `db.ts` and add a step to `migrations` in `backup.ts`.

## Publish

`.github/workflows/publish.yml` checks, builds and publishes every push to `main` on GitHub Pages. It works out the site's
address by itself, and a failed check stops the update, so the live site keeps its last good version.

First time only:

1. Create an empty GitHub repository, without a README, licence or .gitignore.
2. In its **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Connect this folder and push:

   ```
   git remote add origin https://github.com/<account>/<repository>.git
   git push -u origin main
   ```

If the first run fails at `configure-pages`, step 2 was missed. Set it, then choose **Re-run all jobs** in the **Actions** tab.

### Update the site

```
git add -A
git status
git commit -m "Describe the change"
git push
```

Read the `git status` list before committing: it should never include a backup, a CSV file or `CLAUDE.md`.
The site updates in a few minutes. Open tabs then offer **Update now**, and your records stay in place.

**Before changing the site's address** (a new repository name, account or custom domain), export a backup.
A new account or domain starts with empty storage, so import the backup there.

See [TESTING.md](TESTING.md) for the test checklist.
