# Testing

Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.

The automated tests cover dates in several time zones, validation, settings, backup round trips for
every table, merge choices, undo, failed imports, damaged files, upgrades from earlier versions, daily records,
rates, weekly runs, pace, reading progress, dental dates, course grades, GPA estimates, opportunity views,
calendar entries, review totals, planner tasks, goal progress, yearly totals, CSV exports and what happens to linked records after a delete.

## Check by hand (`npm run build`, then `npm run preview`)

To keep test entries away from real ones, run `node scripts/serve.mjs 4174` instead. A different port
has separate storage. Before the tracker year starts, set the year to the current one there.

- [ ] Every section opens from the sidebar, and from **More** at phone width
- [ ] Tab reaches every control, focus is visible, Escape closes dialogs, and focus returns to the button that opened them
- [ ] Settings save, survive a reload and a browser restart, and show errors beside invalid fields
- [ ] Light, dark and device themes work
- [ ] Export, delete all data, then import: everything returns
- [ ] Undo import restores the earlier state
- [ ] With the network off, a reload still opens every section
- [ ] Habits on My day save at once, survive a reload, and clear on a second tap
- [ ] A cleared day shows as not recorded, and future days can't be opened
- [ ] Taraweeh appears only between the Ramadan dates in Settings
- [ ] Gym sessions, runs, books, reading entries and dental cleanings can be added, edited and deleted
- [ ] Weekly runs follow the week-start setting, and planned runs don't count
- [ ] Every petal of the wheel opens its section, with a mouse and with Tab and Enter
- [ ] My 2027 matches the records, and a week can be chosen from the 52 squares
- [ ] Goals and their steps can be added, edited, completed, archived and sent to My day
- [ ] Tasks can be added, ticked, edited, moved to another day and deleted, and unfinished ones appear the next day
- [ ] The journal, energy, sleep, mood and affirmations save, and earlier entries can be searched
- [ ] Weekly and monthly answers save and return with the right period
- [ ] What's next cards can be hidden and reordered
- [ ] Courses, assessments and study items can be added, edited and deleted, and weights over 100% are refused
- [ ] The GPA estimate stays hidden until grade points and credits are entered
- [ ] Ticking Applied sets today's date, which can be edited, and never sets an outcome
- [ ] Opportunity views, filters, sorting, archive and the deadline calendar work
- [ ] Learning resources and sessions, experiences, applications, research projects, meetings and tasks can be added, edited and deleted
- [ ] The calendar shows dates from every section in day, week and month views, and the filters and habit overlay work
- [ ] Personal events can be added, edited and deleted, including events over several days
- [ ] Weekly, monthly and yearly reviews match the records, and a period that hasn't started shows no totals
- [ ] A CSV export opens correctly in a spreadsheet, including Arabic text
