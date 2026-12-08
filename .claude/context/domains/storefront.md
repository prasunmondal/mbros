---
status: VERIFIED
last_verified: 2026-12-07
sources: [index.html, delivery-status.js, script.js, local-name-storage.js, style.css, lang.js, language.js]
---
# Storefront (index.html)

## Purpose
Single-page, mobile-first landing page where customers order, pre-book, pay, contact and refer. Professional redesign 2026-10-30 replaced the old accordion layout.

## Page structure (top → bottom)
| Section | Behaviour | Code |
|---|---|---|
| Sticky top bar | Logo, EN/বাং switch (`.lang-opt`, `.active`), call icon | `index.html`, `language.js` |
| Hero | Headline, "Order on WhatsApp" (scrolls to `#order`), call button | `index.html` |
| Delivery status (`#deliveryStatus`, under the hero buttons) | Glowing "Live update" badge (hidden at night) + today's status line (running since / late / done) + overall % bar (pieces delivered vs. pieces to deliver) + "Updated" time. When done, it shows no times (no finish or "Updated" time) and the bar is replaced by "Now accepting orders for the next delivery", linking to `#order` (key `delivery_next_orders`), from today's `delivery_status` row written by the MBros app; when there is no row for today and the `next_session` date is later: 23:00–08:00 "Good Night!", otherwise "We are accepting orders" (the date is never shown); otherwise by IST clock, 23:30–02:00 shows only "Good Night!" (no read), and from 02:00 until the day's first row (cut-off 12:00) "We are loading chickens as per your order"; refreshed every 2 min while visible; hidden when there is no row or the read fails. Never areas or order (ADR-007) | `delivery-status.js` |
| Quick actions | 3 tiles: order, pre-book (opens occasion tab), pay. Calculator tile commented out (disabled 2026-11-25) | `index.html` |
| Why us | 4 feature cards. Copy limited to claims the business already makes (quality, fair price, on-time, computerised accounts) | `index.html` |
| `#order` | Tabbed card (`showOrderTab('tomorrow'|'occasion')`). Tomorrow: `#orderForm` requires kg or pieces (`#qtyError`), sends "Hello, I am {name}. I want to order {qty}." to `wa.me/{whatsappNumber}`. Occasion: `sendOccasionBooking()`; `#occDate` min = tomorrow | `script.js` |
| `#pay` | UPI card (QR, `payViaUpiSmart` with optional amount, rejects > ₹1,00,000) + bank card; values copy via `.copyable` click or copy buttons | `script.js` |
| Calculator promo | Commented out (disabled 2026-11-25); links to `retail-calculator/` | `index.html` |
| `#pay` UPI card | QR + "Share QR" (`shareUpiQr`: shares QR image + details via `navigator.share` with files, falls back to text-only share, then WhatsApp; event `Click: Share UPI QR`). Each UPI account is a `.upi-account` inner card; share text is built from those cards, so edit details only in `index.html` | `index.html`, `script.js` |
| `#pay` Bank card | `<details id="bankCard" class="card card-collapse">`; `script.js` opens it on load only at ≥720px, so phones see it collapsed | `index.html`, `script.js` |
| `#refer` | Collapsed by default (`<details class="section-collapse">`, title row toggles). One card: EN/বাংলা toggle (defaults to site language) + full message preview + WhatsApp / `navigator.share` buttons. Texts in `referMessages`; events still `Click: Refer <English\|Bengali> <Whatsapp\|Native>` | `script.js` |
| `#contact` | Avatar + name/number row; Call + WhatsApp side by side, Share Contact full width below (`.contact-actions` 2-col grid) (`shareContact` reads `#contactName`/`#contactNumber`; event `Click: Share Contact`) + new-shop sign-up (`#signupLink`, text set per language). Raju (delivery, +91 98328 48716) is reachable only from the hero **Delivery / Order** call button below the delivery status (`#callDeliveryHero`, key `order_delivery_btn`; tracked as `call_click` / `callDeliveryHero`) | `index.html`, `language.js` |

SEO: meta description, canonical, Open Graph + Twitter card tags, `LocalBusiness` JSON-LD in `<head>`. Link previews use `images/og-image.jpg` (1200×630); OG and JSON-LD image URLs must be absolute (`https://mbros.vercel.app/...`) or WhatsApp/Facebook show no image. Fonts: Poppins (Latin) + Hind Siliguri (Bengali).

WhatsApp order/pre-booking texts, alerts and toasts are built with `tr(key, vars)` and go out in the site language; `{name}` placeholders are filled from `vars`. Telemetry events that embed these texts are therefore in the site language too.

## Rules / constraints
- Strings: all labels via `lang.js`; home-page keys live in the first `translations` block. Keys must not collide with calculator keys (`kg_ph`, `footer`, `copied`, …) because the calculator block overrides them — hence `order_kg_ph`, `site_footer`.
- `data-translate` sets `innerHTML`, so put icons **outside** the translated `<span>`.
- Business WhatsApp number: `whatsappNumber` const in `script.js` and hardcoded in `index.html` / `language.js`. Change all together.
- UPI payee in `payViaUpiSmart` must match the displayed primary UPI details.
- Name fields `#name`, `#occName` sync via `customerName` key.
- Tracked actions: `Clicked Section: <order|prebook|payment>` (`trackSection`), order/pre-book/share events (see `telemetry.md`).
- Design tokens are CSS variables at the top of `style.css`. `style.css` is shared with the retail calculator page (which adds `retail-calculator.css`), so check both pages when changing shared classes (`.topbar`, `.btn*`, `.card`, `.footer`, form inputs).

## Related
`business.md`, `telemetry.md`, ADR-002
