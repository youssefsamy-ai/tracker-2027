# 2027 Personal Tracker

A private, local-first dashboard for one year of study, growth, worship, health and habits.
There is no account, server, analytics or advertising.

**Status:** phase 1 of 5, the foundation. Navigation, settings, themes, storage and backups work.
Sections that aren't built yet say so in the app.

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
| `src/lib/dates.ts` | Time-zone-safe calendar dates |
| `src/lib/sections.ts` | Navigation |

To change a stored shape, bump `SCHEMA_VERSION`, add a Dexie version in `db.ts` and add a step to `migrations` in `backup.ts`.

## Deployment

Planned for phase 5 on GitHub Pages. Set `NEXT_PUBLIC_BASE_PATH=/<repository>` when building for a project site.

See [TESTING.md](TESTING.md) for the test checklist.
