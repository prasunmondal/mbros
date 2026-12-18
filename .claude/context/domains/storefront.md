---
status: VERIFIED
last_verified: 2026-12-18
sources: [index.html, delivery-status.js, lead-form.js, feedback-form.js, script.js, local-name-storage.js, style.css, lang.js, language.js]
---
# Storefront (index.html)

## Purpose
Single-page, mobile-first landing page where customers order, pre-book, pay, contact and refer. Professional redesign 2026-10-30 replaced the old accordion layout.

## Page structure (top → bottom)
| Section | Behaviour | Code |
|---|---|---|
| Sticky top bar | Logo, EN/বাং switch (`.lang-opt`, `.active`), call icon | `index.html`, `language.js` |
| Hero | Headline, "Order on WhatsApp" (scrolls to `#order`), call button | `index.html` |
| Page feel | Each section is a full-width tinted band (`style.css`); sections rise in on scroll (`data-reveal`, a data attribute so telemetry's class-based area names don't change; off for reduced motion); buttons and tiles shrink slightly when pressed. Phones get `#bottomBar` (Order / Pay / Call) once the hero is off screen; the install button and toast move up above it | `script.js`, `style.css` |
| Delivery status (`#deliveryStatus`, under the hero buttons, above the **Delivery / Order** button) | Live status box from the `delivery_status` tab. Full behaviour (states, times, sheet rows, refresh, controls): `docs/live-status-bar.md` (ADR-007) | `delivery-status.js` |
| Quick actions | 4 tiles: order, pre-book (opens occasion tab), pay, become a customer (`<button>`, opens the lead form). Calculator tile commented out (disabled 2026-11-25) | `index.html` |
| Why us | 4 feature cards. Copy limited to claims the business already makes (quality, fair price, on-time, computerised accounts) | `index.html` |
| `#order` | Tabbed card (`showOrderTab('tomorrow'|'occasion')`). Tomorrow: `#orderForm` requires kg or pieces (`#qtyError`), sends "Hello, I am {name}. I want to order {qty}." to `wa.me/{whatsappNumber}`. Occasion: `sendOccasionBooking()`; `#occDate` min = tomorrow | `script.js` |
| `#pay` | UPI card (QR, `payViaUpiSmart` builds the `upi://pay` link from `#upiID` / `#upiName` on the page, adds `am` when an amount is typed and the saved `customerName` to the note. `updatePayState`: phones only (`HAS_UPI_APPS`; on computers the amount row is hidden and `#payHint` says scan the QR with your phone); Pay Now `#payNowBtn` shows when blank (amount typed in the UPI app, hint says up to ₹2,000) or ₹1 – ₹2,000 (`UPI_LINK_MAX_AMOUNT`); above that it hides and the red `#qrAmountNote` says scan the QR. The "app did not open" toast shows only if the page never lost focus within 2 s. Reason: UPI apps refuse payment links to a personal UPI ID above ₹2,000 (owner, 2026-12-08)) + bank card; values copy via `.copyable` click or copy buttons | `script.js` |
| Calculator promo | Commented out (disabled 2026-11-25); links to `retail-calculator/` | `index.html` |
| `#pay` UPI card | UPI ID and number are folded in `<details id="upiDetails">` on phones (open at ≥720px, like `#bankCard`). QR + "Share QR" (`shareUpiQr`: shares QR image + details via `navigator.share` with files, falls back to text-only share, then WhatsApp; event `Click: Share UPI QR`). Each UPI account is a `.upi-account` inner card; share text is built from those cards, so edit details only in `index.html` | `index.html`, `script.js` |
| `#pay` Bank card | `<details id="bankCard" class="card card-collapse">`; `script.js` opens it on load only at ≥720px, so phones see it collapsed | `index.html`, `script.js` |
| Refer (third row of `.signup-card` in `#contact`, "Refer a shop" + **Share** → `openReferDialog()`, event `refer_open`) | `<dialog id="referDialog">` holds the share card: EN/বাংলা toggle (defaults to site language) + full message preview + WhatsApp / `navigator.share` buttons. Texts in `referMessages`; events still `Click: Refer <English\|Bengali> <Whatsapp\|Native>` | `script.js` |
| `#contact` | Avatar + name/number row; Call + WhatsApp side by side, Share Contact full width below (`.contact-actions` 2-col grid) (`shareContact` reads `#contactName`/`#contactNumber`; event `Click: Share Contact`) + one `.signup-card` with three rows (`.signup-row`): "New shop?" + **Become a customer** (lead form, see below), "How did we do?" + **Give feedback** (feedback form, see below), "Refer a shop" + **Share** (refer popup, see the Refer row). `showToast` moves the toast into any open `<dialog>` so it shows above the popup. Raju (delivery, +91 98328 48716) is reachable only from the hero **Delivery / Order** call button below the delivery status (`#callDeliveryHero`, key `order_delivery_btn`; tracked as `call_click` / `callDeliveryHero`) | `index.html`, `script.js` |

SEO: meta description, canonical, Open Graph + Twitter card tags, `LocalBusiness` JSON-LD in `<head>`. Link previews use `images/og-image.jpg` (1200×630); OG and JSON-LD image URLs must be absolute (`https://mbros.vercel.app/...`) or WhatsApp/Facebook show no image. Fonts: Poppins (Latin) + Hind Siliguri (Bengali).

WhatsApp order/pre-booking texts, alerts and toasts are built with `tr(key, vars)` and go out in the site language; `{name}` placeholders are filled from `vars`. Telemetry events that embed these texts are therefore in the site language too.

## Rules / constraints
- Strings: all labels via `lang.js`; home-page keys live in the first `translations` block. Keys must not collide with calculator keys (`kg_ph`, `footer`, `copied`, …) because the calculator block overrides them — hence `order_kg_ph`, `site_footer`.
- `data-translate` sets `innerHTML`, so put icons **outside** the translated `<span>`.
- Business WhatsApp number: `whatsappNumber` const in `script.js` and hardcoded in `index.html` / `language.js`. Change all together.
- UPI payee in `payViaUpiSmart` must match the displayed primary UPI details.
- Name fields `#name`, `#occName`, `#leadName`, `#fbName` sync via `customerName` key.
- Tracked actions: `Clicked Section: <order|prebook|payment>` (`trackSection`), order/pre-book/share events (see `telemetry.md`).
- Design tokens are CSS variables at the top of `style.css`. `style.css` is shared with the retail calculator page (which adds `retail-calculator.css`), so check both pages when changing shared classes (`.topbar`, `.btn*`, `.card`, `.footer`, form inputs).

## Related
`business.md`, `telemetry.md`, ADR-002

## Lead form (new customers)

`<dialog id="leadDialog">`, opened by `openLeadForm(source)` from two buttons: the quick-action tiles below the hero (source `quick`) and the contact card (source `contact`). Fields: name*, mobile* (Indian 10-digit, optional +91/0), address* + optional GPS ("Share my location", asks permission; the coordinates are reverse-geocoded by OpenStreetMap Nominatim, which fills the address box for the customer to check; if the lookup fails the coordinates are kept and they type the address), business type* (default Meat Shop; Other shows a text box and the typed text is saved), product* (default Broiler Chicken, or Culbird), order frequency* (Everyday / 1-2 or 3-5 times a week), quantity per order (kg)*, buying priority, current supplier (optional), notes. Split into 3 steps (`.lead-step`): 1 About you (name, mobile, address), 2 Your order (business type, product, frequency, quantity), 3 Anything more? (priority, supplier, notes). Next checks only the current step; Submit is only on step 3 and checks all steps, opening the step of the first bad field. Progress-bar segments are grouped by step and open the field's step on tap. Choices are tap chips (radio inputs); labels are translated, stored values are the English `value` attributes in `index.html`. Each field is coloured live (`data-state` on `.lead-field`): red = required and not valid yet, green = valid, light green = optional and empty; a bar counts required fields done. Mobile accepts 10 digits with optional +91 / 0 and spaces (`isValidMobile`). While saving, a spinner overlay (`#leadSaving`) covers the form.
On submit, one row goes to the `leads` tab of the usage spreadsheet through `insertRows` (log-worker.js), which creates the tab and columns on first use. Columns: `LEAD_COLUMNS` in `lead-form.js` (mobile saved as the last 10 digits, time in IST). On success a thank-you panel shows; on failure an error shows and the form keeps its data. No Telegram or WhatsApp alert yet (owner chose sheet only, 2026-12-18): someone has to check the tab.
Privacy: tapping Share my location sends the coordinates to nominatim.openstreetmap.org (free, no key, ~1 request per second limit). This stores customer phone numbers and addresses in the same spreadsheet the public GridBase URL writes to (ADR-006 risk).

## Feedback form

`<dialog id="feedbackDialog">` (`feedback-form.js`), opened by `openFeedbackForm(source)` from the "How did we do?" row of the contact section's `.signup-card` (source `contact`), and by `openDeliveryFeedback(button)` from the hero ★ rate button left of **Delivery / Order** (source `status`); its text, tab and date follow the live status (table in `docs/live-status-bar.md`). Two tabs via `selectTab` (script.js): **Delivery** (date, today by default, max today; "Rate the delivery") and **General** ("Rate our service"; date disabled). Both: 1-5 star rating* (radios, filled with CSS `:has`, word under the stars), feedback text (optional), name / shop (optional, synced via `customerName`). One row per submit to the `feedback` tab of the usage spreadsheet through `insertRows`; columns `FEEDBACK_COLUMNS`. Uses the shared `.form-dialog` / `.form-saving` / `.form-done` styles. Nobody is notified: someone has to check the tab.
