# JARVIS Life OS

A personal command centre that runs in the browser and installs on Android as an app. No frameworks, no build step, no dependencies. Plain HTML, CSS and JavaScript modules.

Start with **docs/SETUP-GUIDE.md**.

## Features

- Command centre: live clock, level and XP, daily completion ring, missions, goals, habits, deadlines, countdowns, weekly chart. Sections can be hidden and reordered; compact and expanded layouts; dark and light themes.
- Goals: 8 categories, short, medium and long term, deadlines, milestones, progress history, linked action tasks, archive.
- Missions: 4 priorities, due dates, reminders, daily, weekly and monthly repeats, daily score.
- Habits: daily, N-times-per-week and chosen-weekday schedules, calendar, streaks, missed days, consistency, weekly and monthly charts.
- XP engine, achievements, streaks, daily challenge, milestone rewards, level-up animation.
- Statistics with tappable charts, period comparison, strongest and weakest areas, and insights computed from your real data.
- Calendar (month and week), events, exams, deadlines, countdowns, tasks and goal dates shown on the calendar.
- Journal and notes: tags, mood, search, filters, autosaved drafts.
- AI assistant through a private proxy: plans, analysis, goal breakdown. It only proposes; you approve.
- IndexedDB storage, JSON export and import (merge or replace), restore points, offline support.

## XP rules

Each rewardable action has one ledger entry with a fixed id, so XP can never be collected twice. Undo marks the entry as revoked; redo restores the same entry.

| Action | XP |
|---|---|
| Mission: Low / Medium / High / Critical | 10 / 20 / 35 / 50 |
| Habit check-in (today or yesterday only) | 15 |
| Goal milestone | 40 |
| Goal achieved (asks for confirmation) | 150 |
| Journal entry of 30+ words dated today (once per day) | 20 |
| Daily challenge | 50 |

Maximum 500 XP per day. Level N needs N x 100 XP.

## Structure

```
app/
  index.html  styles.css  manifest.webmanifest  sw.js  icon-*.png
  app.js        router, nav, level-up and achievement feedback, reminders
  core.js       state, dates, schedules, XP ledger, levels, streaks, achievements
  db.js         IndexedDB layer (atomic bulk writes)
  ui.js         icons, modal forms, confirm dialogs, toasts
  home.js tasks.js goals.js habits.js stats.js calendar.js journal.js settings.js ai.js
worker/         Cloudflare Worker proxy that keeps the AI key secret
docs/           SETUP-GUIDE.md
tests/          Playwright and Node test scripts (optional; developers only)
```

## Known limits

- No cloud sync. Data lives in one browser on one device; use backups to move it.
- Reminders are shown while the app is open or recently used. There is no push server, so use a phone alarm for anything critical.
- Voice dictation in the AI screen uses the browser's speech recognition. It appears only where the browser supports it and was not testable in the automated tests.
