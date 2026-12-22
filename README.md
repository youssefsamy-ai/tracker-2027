# 2027 Personal Tracker

A private, local-first dashboard for one year of study, growth, worship, health and habits.
There is no account, server, analytics or advertising.

**Status:** phase 3 of 5. Every section works except Calendar & Reports, which says so in the app.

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

## How tracking works

- **One record per day.** The Overview check-in and every section edit the same daily record, so nothing is entered twice.
- **Tap to choose, tap again to clear.** A cleared or empty entry is "not recorded", never "missed" or "not done".
- **Rates use recorded entries only** and show the count beside them. Future days are never counted.
- **Reading entries move a book's current page.** A book counts as completed only when you confirm it.
- Daily entries open on 1 January of the tracker year, which you can change in Settings.

## Grades and GPA

- A course percentage appears once its weights total 100%. It averages the components scored so far and never predicts a final grade.
- The app ships without grade points. Enter AUC's official ones in Settings to get a GPA estimate.
- If you enter an official GPA, tick "My official GPA already includes this course" on the courses it covers, so they aren't counted twice.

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
| `src/components/record-form.tsx` | One add, edit and delete form for all record types |
| `src/lib/dates.ts` | Time-zone-safe calendar dates |
| `src/lib/sections.ts` | Navigation |

To change a stored shape, bump `SCHEMA_VERSION`, add a Dexie version in `db.ts` and add a step to `migrations` in `backup.ts`.

## Deployment

Planned for phase 5 on GitHub Pages. Set `NEXT_PUBLIC_BASE_PATH=/<repository>` when building for a project site.

See [TESTING.md](TESTING.md) for the test checklist.
