---
status: VERIFIED
last_verified: 2026-12-18
sources: [log-worker.js, scripts/setup-usage-sheet.js, script.js, pwa-installation.js, retail-calculator/retail-calculator-script.js, index.html]
---
# Telemetry (log-worker.js → GridBase)

## Purpose
Usage metrics for the owners — visitors and retention, order funnel, feature usage, traffic/devices — with no backend of our own (ADR-006, superseding ADR-004).

## Event contract
`trackEvent(event, detail = "", value = "")` queues one row synchronously in `localStorage.usageQueue` (max 500). Row = `USAGE_COLUMNS` in `log-worker.js`:
- when/what: `eventTime` (IST `yyyy-MM-dd HH:mm:ss`), `eventDate`, `event`, `detail` (always text), `value` (number to sum), `page`
- who: `visitorId` (per browser), `sessionId` (new after 30 min idle), `visitNumber`, `isNewVisitor`, `name`, `shop`, `location`, `coords`, `locationMethod` (`GPS` / `IP` / `UNKNOWN`; last column)
- context: `lang`, `device`, `os`, `browser`, `standalone` (installed app), `screen`, `source` (`?utm_source=`/`?src=`, else referrer host, else `direct`), `referrer`

| event | detail | value | fired by |
|---|---|---|---|
| `page_view` | page title | | load (log-worker) |
| `time_on_site` | | seconds the page was visible | one per page load, on close/reload/leave (`pagehide`); sum per session = time on site |
| `section_view` | section id (`order`, `pay`, `refer`, `contact`) | | first scroll into view per load |
| `nav_click` | `area→target` (`hero→order`, `quick→prebook`, `bottomBar→pay`) | | `#` links; `data-track-as` overrides target |
| `call_click`, `whatsapp_click` | area or link id (`callDeliveryHero`, `barCall`) | | `tel:` / `wa.me` links |
| `expand` | details id or area (`bankCard`, `upiDetails`, `altUpi`, `refer`) | | collapsible opened |
| `lang_switch` | `en` / `bn` | | language buttons |
| `lang_pick` | `en` / `bn` | | first-visit language picker |
| `order_sent` | `N pcs` | kg | order form |
| `prebook_sent` | `on yyyy-mm-dd` | kg | pre-booking form |
| `lead_open` | `quick` / `contact` | | lead form opened |
| `lead_sent` | business type | kg per order | lead form saved (contact details go only to the `leads` tab, never to `stats`) |
| `feedback_open` | `contact` / `status` | | feedback form opened |
| `feedback_sent` | `delivery` / `general` | rating 1-5 | feedback saved (text and name go only to the `feedback` tab) |
| `upi_pay_click` | | amount | Pay button |
| `upi_qr_share`, `contact_share` | | | share buttons |
| `upi_qr_enlarge` | | | QR tapped to open the enlarge dialog (`#qrDialog`) |
| `copy_detail` | element id | | copy icons / copyable values |
| `refer_open` | | | refer popup opened (contact card) |
| `refer_share` | `whatsapp\|copy\|native/en\|bn` | | refer popup |
| `pwa_prompt_available`, `pwa_install_click` (`accepted\|dismissed`), `pwa_installed`, `pwa_uninstalled` | | | pwa-installation.js |
| `rcalc_rates_set` (rates), `rcalc_sale_saved` (type, amount), `rcalc_cleared`, `rcalc_pdf_download` (type) | | | calculator |

## Time on site
Visible seconds are summed per page load; hiding the tab pauses the count and adds no row. `pagehide` (close, reload, leaving the page) queues one `time_on_site` row and sends it by beacon. Because phones can kill a background page without `pagehide`, every hide also saves the row so far in `localStorage.pendingTimeOnSite`, and the next load sends it. Two tabs open at once can produce an extra partial row (accepted). The count is not capped, so a screen left on untouched counts as visible.

## Transport
`INSERT` of the queue into the `stats` worksheet (`USAGE_WORKSHEET`) of the `USAGE_SPREADSHEET_ID` spreadsheet (GridBase wire format: `{requestId, operations:[{id, type, spreadsheetId, worksheet, rows}]}`), POSTed as text/plain to `GRIDBASE_URL`. Sends 15 s after load, every 5 min, and by `sendBeacon` when the page is hidden (beacon skipped while a fetch send is in flight). Queue is trimmed only after success (beacon: once queued). On `Worksheet not found` / `Unknown column` the client runs `CREATE_WORKSHEET` / `ADD_COLUMNS` (`skipExisting`) and retries.

## Reports
`node scripts/setup-usage-sheet.js` (re-runnable) creates the events worksheet and its columns. Only with `--reports` does it add formula tabs (not created yet; the owner allowed edits to `stats` only, plus `delivery_status` for ADR-007): `dashboard` (25 KPIs for today / 7 / 30 days, incl. conversion and time per visit), `daily` (events per day), `customers` (visits, last seen), `orders`, `features`, `traffic`. Formulas use column letters from `USAGE_COLUMNS`; re-run after changing it.

## Location
GPS via `navigator.geolocation` (prompts user); on denial falls back to `ipapi.co`. Cached in `coords` / `user_location` once, with the method in `locationMethod` (`GPS`, `IP`, or `UNKNOWN` when the IP lookup failed). Locations saved before that key existed get it once on load: `null` coords = `UNKNOWN`, a city in `user_location` = `IP` (only the IP lookup fills one), otherwise `GPS`. Events use whatever is cached.

## Constraints
- **Privacy / security:** sends name, shop, location. The endpoint URL is public in the page source and the engine has no allow-list — see ADR-006 accepted risk.
- Only the `stats` tab of the usage spreadsheet may be edited without asking the owner.
- Old `eventQueue` (ADR-004 shape) is deleted on load.

## Related
ADR-006, ADR-004 (superseded)
