---
status: VERIFIED
last_verified: 2026-12-18
sources: [index.html, style.css, fonts/, retail-calculator/retail-calculator.html, service-worker.js, icons.css, manifest.json, pwa-installation.js, lang.js, language.js, log-worker.js, delivery-status.js, lead-form.js, feedback-form.js, local-name-storage.js, vercel.json, .vercelignore]
---
# Architecture

## Shape
Two static pages, no build, no framework (ADR-001). Each page loads shared global scripts via `<script>` tags at the end of `<body>`. Functions are global and wired with inline `onclick=`. Later scripts can override earlier functions of the same name.

### Script load order
- `index.html`: `script.js` → `local-name-storage.js` → `log-worker.js` → `pwa-installation.js` → `lang.js` → `language.js` → `delivery-status.js` → `lead-form.js` → `feedback-form.js` (these use `selectTab` from script.js, `GRIDBASE_URL` / `USAGE_SPREADSHEET_ID` / `insertRows` from log-worker and `tr()` from language.js)
- `retail-calculator.html`: `../local-name-storage.js` → jsPDF (CDN) → `retail-calculator-script.js` → `../log-worker.js` → `../pwa-installation.js` → `sales-report.js` → `../lang.js` → `../language.js`

`trackEvent` (log-worker.js) is called from scripts loaded before it; that works only because calls happen on user events after load. `log-worker.js` itself logs `page_view` and wires its observers when it loads, so it must stay after the page markup.

## i18n
- `lang.js` defines global `translations = { en: {...}, bn: {...} }` holding keys for **both** pages.
- `language.js` `switchLang(lang)` saves `siteLang` and calls `applyLang(lang)`, which sets `<html lang>` and `translate` (`no` while Bengali so Chrome does not offer Google Translate; both pages also ship `translate="no"` for the default `bn`), `innerHTML` of every `[data-translate]` and `placeholder` of every `[data-translate-placeholder]`, `aria-label` of every `[data-translate-aria]`, then fires a `langchange` event on `document` so text built in JS (e.g. delivery status) re-renders. On `DOMContentLoaded` it applies the saved language; with none saved (first visit) it renders `bn` without saving and opens the language picker (`showLangPicker`, built in JS on both pages; a choice is required and is saved via `switchLang`) (owner, 2026-12-08).
- Both pages have the top-bar EN/বাং switcher (`.lang-opt`).
- Strings built in JS (WhatsApp messages, alerts, report table, PDF) are **not** translated.

## PWA
- `manifest.json`: standalone, theme `#f8b400`, start `./index.html`.
- `service-worker.js`: precaches `urlsToCache` on install, **network-first** fetch for same-origin GETs (cache is only the offline fallback) except `fonts/`, which is cache-first, deletes old caches on activate. Bump `CACHE_NAME` (`mb-poultry-cache-vN`) when the `urlsToCache` list changes.
- `script.js` reloads the page on `controllerchange` so a new SW takes effect.
- `pwa-installation.js`: captures `beforeinstallprompt`, shows `#installBtn`, remembers `pwaInstalled`.

## localStorage key registry
| Key | Written by | Meaning |
|---|---|---|
| `siteLang` | language.js | `en` / `bn` |
| `customerName` | local-name-storage.js | Name prefilled into order forms; also sent with telemetry |
| `shop_name` | retail-calculator-script.js | Shop name on calculator header / PDF; sent with telemetry |
| `rate_<type>` | retail-calculator-script.js | Rate per product type (4 types) |
| `selectedType` | retail-calculator-script.js | Last chosen product type |
| `salesLog` | sales-report.js | Array of sale records (schema in `domains/retail-calculator.md`) |
| `usageQueue` | log-worker.js | Pending usage events (ADR-006); old `eventQueue` is deleted on load |
| `visitorId`, `visitCount`, `sessionId`, `sessionLastSeen` | log-worker.js | Visitor and session identity for usage metrics |
| `pendingTimeOnSite` | log-worker.js | `time_on_site` row of a page that was hidden and may be killed; sent on next load |
| `coords`, `user_location`, `locationMethod` | log-worker.js | Cached GPS/IP location and how it was obtained (`GPS` / `IP` / `UNKNOWN`) |
| `pwaInstalled` | pwa-installation.js | `yes` once installed; cleared (and `PWA: reinstall available` tracked) when `beforeinstallprompt` fires, since that means it was uninstalled |

## External dependencies
| Dependency | Use |
|---|---|
| `wa.me` WhatsApp links | Orders, pre-bookings, sign-up, referrals |
| `upi://pay` deep link | Payments |
| GridBase Apps Script engine → Google Sheet | Usage events (ADR-006) |
| `ipapi.co/json` | IP geolocation fallback |
| cdnjs: jsPDF 2.5.1 | PDF export (calculator) |

Fonts are self-hosted in `fonts/` (2026-12-08; faster first view, works offline, no Google request): Poppins latin + latin-ext (latin-ext holds ₹) and Hind Siliguri bengali, weights 400/600/700, declared at the top of `style.css`; `hind-siliguri-400-bengali` is preloaded. `vercel.json` serves `fonts/` as immutable for a year, so a changed font needs a new file name.

Icons are self-hosted in `icons.css`: the Font Awesome Free 6.5.1 SVGs the site uses, as CSS masks on the usual `<i class="fa-solid fa-x">` markup. A new icon must be added there (copy the SVG from the `@fortawesome/fontawesome-free@6.5.1` package). CDN assets (fonts, jsPDF) are not precached → PDF export may fail offline.

## Deployment
<!-- status: VERIFIED 2026-11-25 -->
Vercel project `mbros` (static, no build) → production `https://mbros.vercel.app`. Deploy with `npx vercel deploy --prod` from the repo root (linked via git-ignored `.vercel/`). Pushing to git does not auto-deploy unless the GitHub repo is connected in the Vercel dashboard. `vercel.json` sets `Cache-Control: no-cache` on `service-worker.js` so cache bumps reach clients; `vercel.json` also redirects `/retail-calculator/*` to `/` (temporary, calculator disabled 2026-11-25). `.vercelignore` keeps `.claude`, `.idea`, `code-sync`, `scripts`, `CLAUDE.md`, `README.md`, `docs` off the site. Repo: `github.com/prasunmondal/mbros`. The old GitHub Pages workflow was deleted in `4c9eeaf` (2025-12-14). Public short link: `https://tinyurl.com/mondalbros`.

## Related
ADR-001, ADR-003, ADR-005, `known-issues.md`
