// Today's delivery status (day-level line + overall %) from the delivery_status tab (ADR-007).
// The MBros app writes one row per delivery day (totals only); `note` = "late" is typed by hand.
// Row `next_session` (deliveryDate) holds the next delivery date, set by hand or scripts/set-next-delivery.js;
// it only picks the message and is never shown.
// Order of checks, by IST clock:
//   1. No delivery today and the next session is later: 23:00-08:00 "Good Night!", else "accepting orders".
//   2. 23:30-02:00: "Good Night!".
//   3. Today's row: running / late / done.
//   4. From 02:00 until the day's first row (or noon): "loading chickens".
const DELIVERY_STATUS_WORKSHEET = "delivery_status";
const NEXT_SESSION_ID = "next_session";
const DELIVERY_STATUS_REFRESH_MS = 2 * 60 * 1000;
const NIGHT_FROM_MINUTE = 23 * 60 + 30;
const LOADING_FROM_MINUTE = 2 * 60;
const LOADING_UNTIL_MINUTE = 12 * 60;
const WAITING_NIGHT_FROM_MINUTE = 23 * 60;
const WAITING_NIGHT_UNTIL_MINUTE = 8 * 60;

let deliveryStatusRow = null;
let nextSessionDate = ""; // yyyy-mm-dd
let deliveryStatusReadOk = false;
let deliveryStatusFetchedAt = -Infinity;
let deliveryStatusInFlight = false;

function getMinuteOfDayInIndia() {
    const [hour, minute] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .format(new Date()).split(":").map(Number);
    return hour * 60 + minute;
}

function isNightInIndia(minute) {
    return minute >= NIGHT_FROM_MINUTE || minute < LOADING_FROM_MINUTE;
}

function getTodayInIndia() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()); // yyyy-mm-dd
}

// "2026-12-10 IST", "2026-12-10", or a date cell typed by hand ("2026-12-09T18:30:00.000Z") -> "2026-12-10"
function toIndiaDate(value) {
    const text = String(value || "").trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
        return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(text));
    }
    const match = /^\d{4}-\d{2}-\d{2}/.exec(text);
    return match ? match[0] : "";
}

// "05:41 IST" or "2026-12-08 05:41 IST" -> "5:41 AM"
function formatStatusTime(value) {
    const match = /(\d{1,2}):(\d{2})/.exec(String(value || ""));
    if (!match) return "";
    const hour = Number(match[1]);
    return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? "AM" : "PM"}`;
}

async function fetchDeliveryStatus() {
    const select = (id, rowId) => ({
        id,
        type: "SELECT",
        spreadsheetId: USAGE_SPREADSHEET_ID,
        worksheet: DELIVERY_STATUS_WORKSHEET,
        where: [{ column: "id", operator: "EQUALS", value: rowId }]
    });
    const response = await fetch(GRIDBASE_URL, {
        method: "POST",
        body: JSON.stringify({
            requestId: `status-${Date.now()}`,
            operations: [select("today", `day-${getTodayInIndia()}`), select("next", NEXT_SESSION_ID)]
        })
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.error || "delivery status read failed");
    return {
        today: data.results[0].rows[0] || null,
        nextSession: toIndiaDate(data.results[1].rows[0]?.deliveryDate)
    };
}

function showDeliveryMessage(box, mode, line) {
    ["is-night", "is-loading", "is-waiting", "is-done", "is-late"].forEach(name => box.classList.toggle(name, name === mode));
    document.getElementById("deliveryStatusText").textContent = line;
    box.hidden = false;
}

function renderDeliveryStatus() {
    const box = document.getElementById("deliveryStatus");
    if (!box) return;
    const row = deliveryStatusRow;
    const minute = getMinuteOfDayInIndia();
    const nextLater = nextSessionDate > getTodayInIndia();

    if (deliveryStatusReadOk && !row?.status && nextLater) {
        const waitingNight = minute >= WAITING_NIGHT_FROM_MINUTE || minute < WAITING_NIGHT_UNTIL_MINUTE;
        showDeliveryMessage(box, waitingNight ? "is-night" : "is-waiting",
            tr(waitingNight ? "delivery_good_night" : "delivery_accepting_orders"));
        return;
    }
    if (isNightInIndia(minute)) {
        showDeliveryMessage(box, "is-night", tr("delivery_good_night"));
        return;
    }
    if (!row?.status) {
        if (deliveryStatusReadOk && minute < LOADING_UNTIL_MINUTE) showDeliveryMessage(box, "is-loading", tr("delivery_loading"));
        else box.hidden = true;
        return;
    }
    if (row.status === "done") {
        showDeliveryMessage(box, "is-done", tr("delivery_done")); // no times once done: the box only invites the next order
        return;
    }

    const late = String(row.note || "").trim().toLowerCase() === "late";
    const percent = Math.max(0, Math.min(100, Number(row.progressPercent) || 0));
    const started = formatStatusTime(row.firstDeliveryTime);
    showDeliveryMessage(box, late ? "is-late" : "", late ? tr("delivery_late")
        : started ? tr("delivery_running_since", { time: started }) : tr("delivery_running"));
    document.getElementById("deliveryProgressLabel").textContent = tr("delivery_progress", { percent });
    document.getElementById("deliveryProgressFill").style.width = `${percent}%`;
    document.getElementById("deliveryProgress").setAttribute("aria-valuenow", percent);
    const updated = formatStatusTime(row.updatedAt);
    document.getElementById("deliveryStatusUpdated").textContent = updated ? tr("delivery_updated", { time: updated }) : "";
}

// At most one read per DELIVERY_STATUS_REFRESH_MS; none while hidden, at 23:30-02:00 or while a read is running
async function refreshDeliveryStatus() {
    if (document.visibilityState !== "visible" || deliveryStatusInFlight) return;
    if (isNightInIndia(getMinuteOfDayInIndia())) return; // "Good Night!" either way
    if (Date.now() - deliveryStatusFetchedAt < DELIVERY_STATUS_REFRESH_MS - 1000) return;
    deliveryStatusInFlight = true;
    deliveryStatusFetchedAt = Date.now();
    try {
        const status = await fetchDeliveryStatus();
        deliveryStatusRow = status.today;
        nextSessionDate = status.nextSession;
        deliveryStatusReadOk = true;
    } catch (error) {
        deliveryStatusRow = null; // offline or engine error: hide rather than show stale numbers
        nextSessionDate = "";
        deliveryStatusReadOk = false;
    }
    deliveryStatusInFlight = false;
    renderDeliveryStatus();
}

document.addEventListener("langchange", renderDeliveryStatus);
document.addEventListener("visibilitychange", refreshDeliveryStatus);
renderDeliveryStatus();
refreshDeliveryStatus();
setInterval(() => { renderDeliveryStatus(); refreshDeliveryStatus(); }, 15 * 1000); // re-checks the clock; reads only every 2 min
