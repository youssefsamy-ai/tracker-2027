# Testing

Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.

The automated tests cover dates in several time zones, validation, settings, backup round trips for
every table, merge choices, undo, failed imports, damaged files, upgrades from version 1, daily records,
rates, weekly runs, pace, reading progress and dental dates.

## Check by hand (`npm run build`, then `npm run preview`)

To keep test entries away from real ones, run `node scripts/serve.mjs 4174` instead. A different port
has separate storage. Before the tracker year starts, set the year to the current one there.

- [ ] Every section opens from the sidebar, and from **More** at phone width
- [ ] Tab reaches every control, focus is visible, and Escape closes dialogs
- [ ] Settings save, survive a reload and a browser restart, and show errors beside invalid fields
- [ ] Light, dark and device themes work
- [ ] Export, delete all data, then import: everything returns
- [ ] Undo import restores the earlier state
- [ ] With the network off, a reload still opens every section
- [ ] Check-in choices save at once, survive a reload, and clear on a second tap
- [ ] A cleared day shows as not recorded, and future days can't be opened
- [ ] Taraweeh appears only between the Ramadan dates in Settings
- [ ] Gym sessions, runs, books, reading entries and dental cleanings can be added, edited and deleted
- [ ] Weekly runs follow the week-start setting, and planned runs don't count
- [ ] Overview cards can be hidden and reordered
