// Today's delivery status (day-level line + overall %) from the delivery_status tab.
// The MBros app writes one row per day (totals only); `note` = "late" is typed by hand in the sheet.
const DELIVERY_STATUS_WORKSHEET = "delivery_status";
const DELIVERY_STATUS_REFRESH_MS = 2 * 60 * 1000;
let deliveryStatusRow = null;
let deliveryStatusFetchedAt = -Infinity;
let deliveryStatusInFlight = false;

function getTodayInIndia() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()); // yyyy-mm-dd
}

// "05:41 IST" or "2026-12-08 05:41 IST" -> "5:41 AM"
function formatStatusTime(value) {
    const match = /(\d{1,2}):(\d{2})/.exec(String(value || ""));
    if (!match) return "";
    const hour = Number(match[1]);
    return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? "AM" : "PM"}`;
}

async function fetchDeliveryStatus() {
    const response = await fetch(GRIDBASE_URL, {
        method: "POST",
        body: JSON.stringify({
            requestId: `status-${Date.now()}`,
            operations: [{
                id: "delivery-status",
                type: "SELECT",
                spreadsheetId: USAGE_SPREADSHEET_ID,
                worksheet: DELIVERY_STATUS_WORKSHEET,
                where: [{ column: "id", operator: "EQUALS", value: `day-${getTodayInIndia()}` }]
            }]
        })
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.error || "delivery status read failed");
    return data.results[0].rows[0] || null;
}

function renderDeliveryStatus() {
    const box = document.getElementById("deliveryStatus");
    if (!box) return;
    const row = deliveryStatusRow;
    if (!row || !row.status) { box.hidden = true; return; }

    const done = row.status === "done";
    const percent = done ? 100 : Math.max(0, Math.min(100, Number(row.progressPercent) || 0));
    const started = formatStatusTime(row.firstDeliveryTime);
    const finished = formatStatusTime(row.lastDeliveryTime) || formatStatusTime(row.updatedAt);
    const late = String(row.note || "").trim().toLowerCase() === "late";

    let line;
    if (done) line = finished ? tr("delivery_done_by", { time: finished }) : tr("delivery_done");
    else if (late) line = tr("delivery_late");
    else line = started ? tr("delivery_running_since", { time: started }) : tr("delivery_running");

    box.classList.toggle("is-done", done);
    box.classList.toggle("is-late", late && !done);
    document.getElementById("deliveryStatusText").textContent = line;
    document.getElementById("deliveryProgressLabel").textContent = tr("delivery_progress", { percent });
    document.getElementById("deliveryProgressFill").style.width = `${percent}%`;
    document.getElementById("deliveryProgress").setAttribute("aria-valuenow", percent);
    const updated = formatStatusTime(row.updatedAt);
    document.getElementById("deliveryStatusUpdated").textContent = updated ? tr("delivery_updated", { time: updated }) : "";
    box.hidden = false;
}

// At most one read per DELIVERY_STATUS_REFRESH_MS, none while hidden or while a read is running
async function refreshDeliveryStatus() {
    if (document.visibilityState !== "visible" || deliveryStatusInFlight) return;
    if (Date.now() - deliveryStatusFetchedAt < DELIVERY_STATUS_REFRESH_MS - 1000) return;
    deliveryStatusInFlight = true;
    deliveryStatusFetchedAt = Date.now();
    try {
        deliveryStatusRow = await fetchDeliveryStatus();
    } catch (error) {
        deliveryStatusRow = null; // offline or engine error: hide rather than show stale numbers
    }
    deliveryStatusInFlight = false;
    renderDeliveryStatus();
}

document.addEventListener("langchange", renderDeliveryStatus);
document.addEventListener("visibilitychange", refreshDeliveryStatus);
refreshDeliveryStatus();
setInterval(refreshDeliveryStatus, 15 * 1000); // checks often, reads only when the last read is 2 min old
