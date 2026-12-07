---
status: VERIFIED
last_verified: 2026-12-07
sources: [log-worker.js, scripts/setup-usage-sheet.js, script.js, pwa-installation.js, retail-calculator/retail-calculator-script.js, index.html]
---
# Telemetry (log-worker.js → GridBase)

## Purpose
Usage metrics for the owners — visitors and retention, order funnel, feature usage, traffic/devices — with no backend of our own (ADR-006, superseding ADR-004).

## Event contract
Two loggers, both queue one row synchronously in `localStorage.usageQueue` (max 500):
- `trackEvent(event, detail = "", value = "")` logs every call. For orders, payments and rare events.
- `trackOncePerVisit(event, detail = "", value = "")` logs only the first (event, detail) of a visit (keys in `visitEventsLogged`). For taps people repeat.

Rows are kept few on purpose (owner request 2026-12-07): about 1–3 per visit. Don't add per-load, per-scroll or per-tap events without a reason.

Row = `USAGE_COLUMNS` in `log-worker.js`:
- when/what: `eventTime` (IST `yyyy-MM-dd HH:mm:ss`), `eventDate`, `event`, `detail` (always text), `value` (number to sum), `page`
- who: `visitorId` (per browser), `sessionId` (one visit; ends after 30 min with no taps or tab focus), `visitNumber`, `isNewVisitor`, `name`, `shop`, `location`, `coords`
- context: `lang`, `device`, `os`, `browser`, `standalone` (installed app), `screen`, `source` (`?utm_source=`/`?src=`, else referrer host, else `direct`), `referrer`

| event | logged | detail | value | fired by |
|---|---|---|---|---|
| `visit` | once per visit | page title | **time on site** in visible seconds (blank until first hide) | first activity of a visit (`ensureVisit`: load, tab shown, tap, any event) |
| `expand` | once per visit per detail | details id or area (`bankCard`, `altUpi`, `refer`) | | collapsible card opened |
| `order_form_view` | once per visit | | | `#order` scrolled into view (funnel step) |
| `order_sent` | every | `N pcs` | kg | order form |
| `prebook_sent` | every | `on yyyy-mm-dd` | kg | pre-booking form |
| `upi_pay_click` | every | | amount | Pay button |
| `call_click`, `whatsapp_click` | once per visit per detail | area or link id (`contact`, `hero`, `signupLink`) | | `tel:` / `wa.me` links |
| `lang_switch` | once per visit per detail | `en` / `bn` | | language buttons |
| `copy_detail` | once per visit per detail | element id | | copy icons / copyable values |
| `upi_qr_share`, `contact_share` | once per visit | | | share buttons |
| `refer_share` | once per visit per detail | `whatsapp|copy|native/en|bn` | | referral card |
| `pwa_prompt_available` | once per visit | | | browser offers install (not installed yet) |
| `pwa_install_click` (`accepted|dismissed`), `pwa_installed`, `pwa_uninstalled` | every | | | pwa-installation.js |
| `rcalc_rates_set` (rates) | every | | | calculator |
| `rcalc_sale_saved` (type, amount), `rcalc_pdf_download` (type) | once per visit per detail | | | calculator |

Not logged (removed 2026-12-07 to cut volume): page views per reload, per-hide time rows, other section views, in-page navigation, calculator clear.

Time on site: visible time is summed in `visitSeconds` (an interval counts at most 30 min after the last tap/focus, so an untouched screen doesn't inflate it). On each page hide the total goes into the visit row's `value`: set in the queue if the row is unsent, otherwise one GridBase `UPDATE` (where `sessionId` and `event = visit`). No extra rows.

## Transport
`INSERT` of the queue into the `stats` worksheet (`USAGE_WORKSHEET`) of the `USAGE_SPREADSHEET_ID` spreadsheet (GridBase wire format: `{requestId, operations:[{id, type, spreadsheetId, worksheet, rows}]}`), POSTed as text/plain to `GRIDBASE_URL`. Sends 15 s after load and every 5 min (`flushEvents`, fetch: errors readable, queue trimmed only after success; on `Worksheet not found` / `Unknown column` it runs `CREATE_WORKSHEET` / `ADD_COLUMNS` (`skipExisting`) and retries). On page hide `sendOnPageHide` sends one beacon with the queue (unless a fetch is in flight) plus the time-on-site update; beacon replies can't be read, so those events count as sent once accepted and get no self-repair.

## Reports
`node scripts/setup-usage-sheet.js` (re-runnable) creates the events worksheet and its columns. Only with `--reports` does it add formula tabs (not created yet; the owner allowed edits to `stats` only): `dashboard` (25 KPIs for today / 7 / 30 days, incl. conversion, avg and total minutes on site), `daily` (events per day), `customers` (visits, last seen), `orders`, `features`, `traffic`. Formulas use column letters from `USAGE_COLUMNS`; re-run after changing it.

## Location
GPS via `navigator.geolocation` (prompts user); on denial falls back to `ipapi.co`. Cached in `coords` / `user_location` once; events use whatever is cached.

## Constraints
- **Privacy / security:** sends name, shop, location. The endpoint URL is public in the page source and the engine has no allow-list — see ADR-006 accepted risk.
- Only the `stats` tab of the usage spreadsheet may be edited without asking the owner.
- Old `eventQueue` (ADR-004 shape) is deleted on load.

## Related
ADR-006, ADR-004 (superseded)
