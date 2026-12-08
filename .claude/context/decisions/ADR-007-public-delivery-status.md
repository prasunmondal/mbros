# ADR-007: Public delivery status written by the MBros app

- **Status:** accepted
- **Date:** 2026-12-07

## Context
The owner wants customers to see how today's deliveries are going (a day-level status line and an overall %), using the same load/delivery numbers as the MBros app (MBros_v3). A live location or area list was rejected: customers are not always served in sequence, and seeing that would offend them (owner, 2026-12-07). The operations spreadsheet holds names, balances and payments, and the GridBase engine answers any read without a password, so the site must never read it.

## Decision
- The MBros_v3 app computes the totals after every delivery save (`WebsiteDeliveryStatusPublisher`, same calculations as its dashboard: pieces delivered vs. birds to deliver) and upserts one row per day into the `delivery_status` tab of the website spreadsheet (`USAGE_SPREADSHEET_ID`, the same one as `stats`). It runs on its own thread, is not retried, and writes only totals and times.
- `delivery-status.js` reads only today's row (`id = day-yyyy-MM-dd`, IST) and shows the status line + progress bar under the hero buttons; no row → nothing is shown.
- `note` is typed by hand in the sheet; `late` shows "running a little late due to heavy demand". The app never writes that column.
- Row `id = next_session` holds the next delivery date in `deliveryDate` (owner, 2026-12-08). It is set by hand in the sheet or with `node scripts/set-next-delivery.js <yyyy-mm-dd> | --clear`; the app never writes it. While there is no row for today and that date is later, the site shows "Good Night!" at 23:00–08:00 IST and "We are accepting orders" otherwise. The date itself is never shown (owner, 2026-12-08). A date typed by hand becomes a date cell; the site converts it back to the IST date.
- Row `id = live_status_bar`: `status` `off` hides the whole box, anything else shows it (owner, 2026-12-08). Typed by hand in the sheet; the app never writes it. Because of this switch the box appears only after a successful read, night included.
- Values carry text (`day-`, ` IST`) because Sheets turns bare dates/times into date cells, which breaks the key match.

## Alternatives considered
- Site reads the operations tabs through GridBase — rejected: publishes the ops spreadsheet ID and every customer's data.
- A timed Apps Script that reads the ops tabs — rejected by the owner in favour of the app writing it.

## Consequences
- First data the site reads (not only writes); the site still has no backend.
- Updates arrive only when someone saves a delivery in the app (an app release is needed for this to start).
- Anyone with the page source can also write a fake row (known issue #12).

## Constraints for future work
- Never add names, areas, delivery order or amounts to `delivery_status`.
- Columns are a contract with `WebsiteDeliveryStatusModel` in MBros_v3.

## Related
`docs/live-status-bar.md` (full behaviour), `delivery-status.js`, `index.html` (`#deliveryStatus`), `domains/storefront.md`, ADR-006.
