# ADR-006: Structured usage events through GridBase

- **Status:** accepted
- **Date:** 2026-12-07

## Context
ADR-004's tracker sent one free-text `action` per event to a custom Apps Script (`INSERT_BATCH` into `webTrack`). Free text can't be counted or charted, and `no-cors` meant failures were invisible. The owner wants usage metrics: visitors and retention, the order funnel, feature usage, and traffic/devices.

## Decision
`log-worker.js` sends one structured row per event (`USAGE_COLUMNS`) to the owner's **GridBase** engine (Apps Script, Google Sheets as a database) with `INSERT` into the `stats` worksheet of spreadsheet `1F7EzLTSr24iuGWkY15A0fmaqKOL9xeyM4-V-vFmlJJY` (columns created 2026-12-07 with `ADD_COLUMNS`; the owner allowed edits to that tab only). The client repairs a missing worksheet/column itself. `scripts/setup-usage-sheet.js` recreates the columns; with `--reports` it also adds formula tabs (`dashboard`, `daily`, `customers`, `orders`, `features`, `traffic`), which have not been created in this spreadsheet. The old `webTrack` tracker is removed; its rows stay as history.

## Alternatives considered
- Keep ADR-004's script, add columns — still a one-off script with no reads, and no error replies.
- Google Analytics — anonymous, no per-customer view (as in ADR-004).

## Consequences
+ Metrics are plain formulas over typed columns; events are documented in `domains/telemetry.md`.
+ POST as text/plain is a simple CORS request and the engine sends `Access-Control-Allow-Origin: *`, so failures are seen and events are kept for retry.
− **Accepted risk (owner decision, 2026-12-07):** the GridBase engine runs as the owner with anonymous access and has no allow-list. The owner first chose the integration-test deployment, then set `GRIDBASE_URL` to another deployment (`AKfycbw1s0SX…`); unless that copy of the engine is restricted, the risk is the same: anyone reading the page source can read, change or delete any spreadsheet the owner's account can open, if they know its id — including this one, whose id is public in `log-worker.js`, with visitors' names and locations. Mitigations offered and declined for now: an insert-only allow-list in the engine, or a deployment from an account that can open only this spreadsheet.
− Report formulas use column letters derived from `USAGE_COLUMNS` order at setup time; columns added later by the client's self-repair land at the end and are not in the reports until the setup script is updated.

## Constraints for future work
- Add an event field: append it to `USAGE_COLUMNS` (end of list), then re-run the setup script.
- Keep volume low (owner, 2026-12-07): repeatable taps go through `trackOncePerVisit`; no per-load or per-scroll events.
- `detail` must stay text (Sheets would turn "5" or a date into another type, and QUERY drops minority types). Numbers to sum go in `value`.
- New personal fields or recipients still need owner sign-off (ADR-004 rule).
- Moving to a safer deployment: change `GRIDBASE_URL` only.

## Related
`log-worker.js`, `scripts/setup-usage-sheet.js`, `domains/telemetry.md`, ADR-004 (superseded), GridBase repo `C:\Projects\GridBase` (`appscript/` engine, wire contract in its `.claude/context/domains/wire-contract.md`).
