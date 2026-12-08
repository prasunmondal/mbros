---
status: VERIFIED
last_verified: 2026-12-07
sources: [service-worker.js, language.js, log-worker.js, retail-calculator/retail-calculator.html, retail-calculator/retail-calculator-script.js, retail-calculator/sales-report.js, index.html]
---
# Known issues & technical debt

Keep entries short. Mark `FIXED (date)` rather than deleting for one cycle, then remove.

## Open bugs
| # | Issue | Where | Status |
|---|---|---|---|
| 1 | Missing comma in `urlsToCache` → SW syntax error, offline/PWA install broken; `lang.js`/`language.js` not precached. | `service-worker.js` | FIXED 2026-10-30 (cache v5) |
| 2 | `switchLang` queried non-existent `#btnLangEn/#btnLangBn`; `updateWhatsAppText` threw on calculator page (no `.btn-whatsapp`). | `language.js` | FIXED 2026-10-30 |
| 3 | Duplicate `initLocation`; beacon used undefined `url`; 1 s flush; queue cleared even on failure. Fixed 2026-10-30; server errors now readable too (GridBase CORS reply, ADR-006). | `log-worker.js` | FIXED 2026-12-07 |
| 12 | Usage endpoint (`GRIDBASE_URL`) is a GridBase engine with no allow-list: anyone with the page source can read/change/delete sheets the owner can open (incl. visitor names/locations). Anyone could also write a fake `delivery_status` row shown on the home page (ADR-007). Owner accepted the risk; fix = insert-only allow-list or a dedicated account (ADR-006). | `log-worker.js` | OPEN (accepted risk) |
| 4 | Root-absolute `/pwa-installation.js`. | `retail-calculator/retail-calculator.html` | FIXED 2026-10-30 |
| 5 | Per-transaction delete filtered on non-existent `entry.time`; defined twice. | `sales-report.js` `deleteTransaction` | FIXED 2026-10-30 |
| 6 | Duplicate `downloadPdf` stub and unused `downloadCsv` stub removed. | `retail-calculator-script.js` | FIXED 2026-12-07 |
| 8 | ~30 home-page labels rendered "undefined" (keys never added to `lang.js`). Fixed by redesign; all keys present in en + bn. | `lang.js` | FIXED 2026-10-30 |
| 7 | Orphan `retail-calc-lang.js` (outdated copy of `lang.js` keys) deleted. | `retail-calculator/` | FIXED 2026-10-30 |
| 9 | Settings and transactions dialogs were missing from the calculator HTML since `cd9b1c0` (2025-12-19): ⚙ threw, new users could not set rates. Restored in redesign. | `retail-calculator.html` | FIXED 2026-10-30 |
| 10 | Product tiles lacked `data-type`, so the selected tile was never highlighted; selection label was reset to "None" by `switchLang` on load. | `retail-calculator.html`, `retail-calculator-script.js` | FIXED 2026-10-30 |
| 11 | Editing the rate on the calculator card is not saved: `autoCalc` saves only when global `selectedType` is set, but nothing sets it (code uses `window.currentType`). Rates persist only via Settings. | `retail-calculator-script.js` `autoCalc` | OPEN |

## Data inconsistencies
- Daily report groups by `recordTimestamp` date, but transaction modal and `deleteEntireDate` filter by `saleTimestamp` date. Back-dated entries added via modal can appear under a different day than expected.
- `delivery_status` (ADR-007): an UPSERT once added a second `day-2026-12-07` row instead of updating it (2026-12-08). It could not be reproduced, so the likely cause is a hand edit of the sheet at the same moment. With duplicates the site shows the first matching row. Fix by deleting the extra row.

## Needs owner confirmation
- IFSC placeholder `CNRB0000000` replaced with owner-confirmed `CNRB0004400`. FIXED 2026-12-07
- Current deployment mechanism (see `architecture.md#deployment`).

## Technical debt
- Unused `header-style.css`, `header-style2.css`, `images/right-icon.png` deleted. FIXED 2026-12-07
- No tests or linter.
- WhatsApp messages, alerts and prompts built in JS are now translated (FIXED 2026-12-07). Still English: calculator PDF (jsPDF fonts lack Bengali) and transaction-time labels.
- Product types hardcoded in several places (settings modal, `rateKeys`, `preferredOrder`, `checkRatesAndToggleCalcCard`).
- Commented-out `openUPILink` and old `window.onload` removed. FIXED 2026-12-07
