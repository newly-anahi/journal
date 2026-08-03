---
paths:
  - "packages/client/**/*.vue"
---

Writing Vue components in `packages/client`. API conventions: `client-api.md`. Package overview: `packages/client/CLAUDE.md`.

## One component per file

`components/` holds single-responsibility pieces. A page (`pages/HomePage.vue`) orchestrates them and owns shared state, not one monolithic component.

## Call `api.ts`, never `hc<AppType>` directly

`api.entry.list()` / `.create()` / `.update()` / `.remove()`. See `client-api.md`.

## `entry_date` is a civil date string, not a `Date`

`"YYYY-MM-DD"` end to end, no time component. Never `new Date(isoString)` to touch it, it parses as UTC midnight and can show a day off outside UTC-adjacent timezones once formatted locally.

## Manipulating a date goes through Luxon's `DateTime`

Same convention `packages/server` already follows everywhere. Raw `Date` math/formatting is easy to get subtly wrong (the `entry_date` gotcha above is one example); `DateTime` makes the zone explicit instead of implicit.

- Parse a civil date pinned to UTC so formatting can't shift a day: `DateTime.fromISO(entry.entry_date, { zone: "utc" }).toFormat("MMM d, yyyy")`
- `luxon` is a normal dependency of this workspace (declared in its own `package.json`, not hoisted from `server`)
