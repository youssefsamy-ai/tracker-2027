# Testing

Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.

The automated tests cover dates in several time zones, validation, settings, backup round trips for
every table, merge choices, undo, failed imports and damaged files.

## Check by hand (`npm run build`, then `npm run preview`)

- [ ] Every section opens from the sidebar, and from **More** at phone width
- [ ] Tab reaches every control, focus is visible, and Escape closes dialogs
- [ ] Settings save, survive a reload and a browser restart, and show errors beside invalid fields
- [ ] Light, dark and device themes work
- [ ] Export, delete all data, then import: everything returns
- [ ] Undo import restores the earlier state
- [ ] With the network off, a reload still opens every section
