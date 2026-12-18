# Live status bar

The box under the WhatsApp / Call Now buttons on the home page (`index.html`, `#deliveryStatus`). It tells customers how today's delivery is going: a status line, a progress bar and a glowing **Live update** badge. It never shows areas, customer names, delivery order or quantities, because customers are not always served in sequence and seeing that would upset them.

Decision record: [ADR-007](../.claude/context/decisions/ADR-007-public-delivery-status.md). Code: `delivery-status.js` (website), `WebsiteDeliveryStatusPublisher` and the Admin Tools screen in the MBros app (MBros_v3).

## Where the data comes from

Everything is in the **`delivery_status`** tab of the website spreadsheet (the same spreadsheet as the `stats` tab). The website reads only this tab, never the app's operations sheets, which hold balances and payments.

| Row `id` | Written by | Columns used | Meaning |
|---|---|---|---|
| `day-yyyy-MM-dd` (one per delivery day) | MBros app, after every delivery save, or **Publish now** | `status` (`in_progress` / `done`), `progressPercent`, `updatedAt` (the row also holds `deliveryDate`, `firstDeliveryTime`, `lastDeliveryTime`, which the site does not show) | That day's progress |
| same row | By hand, or the app's **Running late** switch | `note` = `late` | Show the "running late" message |
| `next_session` | By hand, `node scripts/set-next-delivery.js`, or the app's date picker | `deliveryDate` | Next delivery day, when there is a gap |
| `live_status_bar` | By hand, or the app's **Show on website** switch | `status` = `off` | Hide the whole box |

Notes on the values:

- Dates and times carry text (`day-`, ` IST`), e.g. `2026-12-10 IST`, `05:41 IST`. Without it Sheets turns them into date cells and the row can no longer be found.
- A date typed into `next_session` by hand still works: the site converts the date cell back to the IST date.
- `on`/`off`, `late` and the status words are matched ignoring case and surrounding spaces.
- The app never writes `note`, `next_session` or `live_status_bar` during deliveries, so hand edits are safe.

### How the app computes a day row

After every delivery save (single delivery, 1 Shot Delivery, complete delivery) the app writes the delivery day's row in the background. It uses the same numbers as its dashboard:

- **Progress % = pieces delivered ÷ pieces to deliver.** Pieces to deliver are the pieces loaded for us, or the day's orders when no load is entered. Mortality entries count as delivered, as on the dashboard.
- **Done** when the pieces delivered equal the pieces to deliver.
- **First / last delivery time**: the earliest and latest recorded delivery time of the day, mortality entries excluded. Shown only in the app's Admin Tools screen; the website never shows when delivery started or finished.
- **Updated**: when the row was written.
- The write is sent once, never retried, and never delays or blocks the delivery save. If it fails, the site shows the previous numbers until the next save.

## What customers see

All times are **India time (IST)**, whatever the visitor's phone is set to. "Today" means today's IST date.

The site picks the first rule that applies:

| # | Situation | Box shows |
|---|---|---|
| 0a | Page just opened, first read of the tab still running | **Loading…** (amber pulsing dot, Live update badge) |
| 0b | `live_status_bar` is `off`, or the tab could not be read (offline, engine error) | Nothing: the box hides (it may show **Loading…** for a moment first) |
| 1 | No row for today **and** `next_session` is a later date | 11:00 PM – 8:00 AM: **Good Night!** · otherwise: **We are accepting orders** |
| 2 | 11:30 PM – 2:00 AM | **Good Night!** |
| 3 | No row for today, 2:00 AM – 12:00 noon | **We are loading chickens as per your order** |
| 4 | No row for today, after noon | Nothing (box hidden) |
| 5 | Today's row is `done` | ✓ **Delivery done for today** + link **Now accepting orders for the next delivery →** (scrolls to the order form) |
| 6 | Today's row is running and `note` is `late` | **Running a little late today due to heavy demand** + progress bar |
| 7 | Today's row is running | **Today's deliveries are on the way** + progress bar. The start time is never shown |

The next delivery date itself is never shown.

### A normal day

| Time (IST) | Shows |
|---|---|
| 00:00 – 02:00 | Good Night! |
| 02:00 – first delivery saved | We are loading chickens as per your order |
| first delivery – last delivery | Today's deliveries are on the way, progress bar rising |
| all pieces delivered – 23:30 | ✓ Delivery done for today + order link |
| 23:30 – 24:00 | Good Night! |

### A gap (e.g. delivered on the 7th, no delivery on the 8th and 9th, next on the 10th)

Set `next_session` to the 10th.

| Day | Shows |
|---|---|
| 7th | Normal day; after 23:30 Good Night! |
| 8th, 9th | Good Night! until 8 AM, We are accepting orders 8 AM – 11 PM, Good Night! after 11 PM |
| 10th | Normal day again (Good Night! until 2 AM, then loading, …) |

If `next_session` is not set on a day without delivery, rule 3 applies and the box says "loading chickens" until noon. Set the next session whenever there is a gap.

### Parts of the box

| Part | Shown when |
|---|---|
| Status dot | Running (green, pulsing), late (amber, pulsing), loading and Loading… (amber, pulsing), accepting orders (green, steady). Hidden at night |
| ✓ tick | Done (replaces the dot) |
| **Live update** badge (red glowing dot), top left of the box above the status line | Every state except Good Night |
| Progress bar + "Today's deliveries: 58% complete" + "Updated 8:05 AM" | Running and late only |
| "Now accepting orders for the next delivery →" | Done only |

Animations stop for visitors whose phone asks for reduced motion.

Below the box, on one row: the **★ rate button** (`#deliveryRateBtn`), then the **Delivery / Order** call button with the contact name "Raju" in small text beside the label (`order_delivery_btn`, `order_delivery_contact`). Neither is part of the box; both stay visible when the box is hidden.

The rate button's text follows the box (`setDeliveryRateButton` in `delivery-status.js`). Tapping it opens the feedback form (`openDeliveryFeedback` in `feedback-form.js`, tracked as `feedback_open` / `status`) on that tab and date:

| Box state | Button says | Opens |
|---|---|---|
| Running or late | Got your chicken? Rate it | Delivery tab, today |
| Done, or Good Night after 11:30 PM with a row for today | Rate today's delivery | Delivery tab, today |
| Good Night before 2 AM, loading, or hidden after noon (no row for today) | Rate yesterday's delivery | Delivery tab, yesterday |
| No delivery today (`next_session` later: accepting orders / Good Night) | Rate our service | General tab |
| First read, live status off, or tab unreadable | Give feedback | Delivery tab, today |

"Yesterday" is just the previous date; after a gap there may have been no delivery that day, and the customer can change the date.

### Text in both languages

| Key (`lang.js`) | English | Bengali |
|---|---|---|
| `delivery_live` | Live update | লাইভ আপডেট |
| `delivery_good_night` | Good Night! | শুভ রাত্রি! |
| `delivery_checking` | Loading… | লোড হচ্ছে… |
| `delivery_loading` | We are loading chickens as per your order | আপনার অর্ডার অনুযায়ী মুরগি লোড করা হচ্ছে |
| `delivery_running` | Today's deliveries are on the way | আজকের ডেলিভারি চলছে |
| `delivery_late` | Running a little late today due to heavy demand | অতিরিক্ত চাহিদার কারণে আজ ডেলিভারিতে একটু দেরি হচ্ছে |
| `delivery_progress` | Today's deliveries: {percent}% complete | আজকের ডেলিভারি: {percent}% সম্পন্ন |
| `delivery_updated` | Updated {time} | আপডেট {time} |
| `delivery_done` | Delivery done for today | আজকের ডেলিভারি শেষ |
| `delivery_next_orders` | Now accepting orders for the next delivery | পরবর্তী ডেলিভারির অর্ডার নেওয়া হচ্ছে |
| `delivery_rate` | Rate today's delivery | আজকের ডেলিভারিকে রেটিং দিন |
| `delivery_rate_running` | Got your chicken? Rate it | মুরগি পেয়েছেন? রেটিং দিন |
| `delivery_rate_yesterday` | Rate yesterday's delivery | গতকালের ডেলিভারিকে রেটিং দিন |
| `delivery_rate_service` | Rate our service | আমাদের পরিষেবাকে রেটিং দিন |
| `delivery_rate_any` | Give feedback | মতামত দিন |
| `delivery_accepting_orders` | We are accepting orders | আমরা অর্ডার নিচ্ছি |

Times are shown as `5:41 AM` in both languages. Switching language re-renders the box at once.

## How often it updates

- The site reads the tab as soon as the page opens (`delivery-status.js` loads last in `index.html`, after `language.js`, because it needs `tr()` straight away), then while the page is open and on screen at most:
  - **once every 2 minutes**, normally;
  - **once every 8 minutes** once today's row is `done` (little changes after that).
- No reads while the tab is in the background or the phone is locked; coming back reads at once if the last read is older than that interval.
- The clock is re-checked every 15 seconds (no network), so the message changes at 23:00, 23:30, 02:00, 08:00 and noon without a reload.
- One read is three small lookups (today's row, `next_session`, `live_status_bar`) in a single request.
- In the browser's Network tab every read appears twice: the engine answers with a redirect to `script.googleusercontent.com`. Usage logging (`log-worker.js`) uses the same address; its requests are `INSERT` into `stats`.

So the box is at most about 2 minutes behind the sheet (8 minutes after delivery is done), and the sheet changes only when a delivery is saved in the app. A change made after "done" (e.g. setting the day back to running, or turning the box off) can take up to 8 minutes to show.

## Managing it

**From the MBros app:** Admin Tools → **Website Live Status**. Shows today's row and earlier days, and warns about repeated rows. Controls: Show on website, Running late, Next delivery session (set / change / clear) and **Publish now** (recalculates today's numbers, as a delivery save does). Each change is saved once, then the screen re-reads the tab.

**In the sheet** (`delivery_status` tab):

| To | Do |
|---|---|
| Hide the box | Row `live_status_bar`: `status` = `off` (back on: `on`) |
| Say "running late" | Today's `day-…` row: `note` = `late` (clear the cell to remove) |
| Set the next delivery after a gap | Row `next_session`: `deliveryDate` = the date |
| Fix a wrong number | Correct the cell; the next delivery save overwrites it again |

**From this repo:** `node scripts/set-next-delivery.js 2026-12-10` (or `--clear`).

## Things to know

- **Duplicate rows:** if a day appears twice, the site uses the first row. Delete the extra one. The app screen warns about duplicates. One appeared on 2026-12-08, probably from editing the sheet during a write.
- **No password:** anyone who reads the page source can also write to this tab (known issue #12, accepted risk).
- **Day boundary:** the site looks for today's IST date; the app writes the row for its delivery date. These are the same day in normal operation.
- **App release needed:** the app writes rows only in builds that include the publisher; until then, rows come only from the sheet or **Publish now**.

## Testing

1. Run `npx serve .` and open the page (or use the deployed site).
2. Change rows in the `delivery_status` tab and reload, or wait up to 2 minutes.
3. To try each state on the same day: set today's row `status` to `in_progress` / `done`, set `note` to `late`, delete today's row (with and without a later `next_session`), and switch `live_status_bar` to `off`.
