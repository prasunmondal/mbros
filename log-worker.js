/* --------------------------
   USAGE TRACKING → GridBase (ADR-006)
   One row per event in the `stats` worksheet; see .claude/context/domains/telemetry.md
--------------------------- */
const GRIDBASE_URL = "https://script.google.com/macros/s/AKfycbw1s0SXB6b6m6FcacgzinY4ha0tLoEBLwdG9Ie2ZV7mR88fybRlEL-YIw3laX5b80RJ/exec";
const USAGE_SPREADSHEET_ID = "1F7EzLTSr24iuGWkY15A0fmaqKOL9xeyM4-V-vFmlJJY";
const USAGE_WORKSHEET = "stats";
const USAGE_COLUMNS = [
    "eventTime", "eventDate", "event", "detail", "value", "page",
    "visitorId", "sessionId", "visitNumber", "isNewVisitor",
    "name", "shop", "location", "coords",
    "lang", "device", "os", "browser", "standalone", "screen", "source", "referrer"
];

const USAGE_QUEUE_KEY = "usageQueue";
const VISIT_EVENTS_KEY = "visitEventsLogged"; // events already logged this visit by trackOncePerVisit
const VISIT_SECONDS_KEY = "visitSeconds";      // visible seconds so far this visit, stored in the visit row's value
let visibleSince = document.visibilityState === "visible" ? Date.now() : null;
const MAX_QUEUED_EVENTS = 500;
const SESSION_IDLE_MS = 30 * 60 * 1000;
const userNameCacheKey = "customerName";
const userShopNameCacheKey = "shop_name";

localStorage.removeItem("eventQueue"); // queue of the old free-text tracker (ADR-004)

/* --------------------------
   VISITOR, SESSION, DEVICE
--------------------------- */
function getVisitorId() {
    let id = localStorage.getItem("visitorId");
    if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem("visitorId", id);
    }
    return id;
}

// A visit (session) ends after 30 min without page activity
function isSessionExpired() {
    const lastSeen = Number(localStorage.getItem("sessionLastSeen")) || 0;
    return !localStorage.getItem("sessionId") || Date.now() - lastSeen > SESSION_IDLE_MS;
}

// Starts a visit with one `visit` row if the last one expired, else keeps it alive
function ensureVisit() {
    if (isSessionExpired()) {
        localStorage.setItem("sessionId", crypto.randomUUID());
        localStorage.setItem("visitCount", String(getVisitNumber() + 1));
        localStorage.removeItem(VISIT_EVENTS_KEY);
        localStorage.setItem(VISIT_SECONDS_KEY, "0");
        if (visibleSince !== null) visibleSince = Date.now(); // time before this visit belongs to the last one
        localStorage.setItem("sessionLastSeen", String(Date.now()));
        queueEvent("visit", document.title, "");
    }
    localStorage.setItem("sessionLastSeen", String(Date.now()));
}

function getVisitNumber() {
    return Number(localStorage.getItem("visitCount")) || 0;
}

function getDeviceInfo() {
    const ua = navigator.userAgent;
    const os = /Android/i.test(ua) ? "Android"
        : /iPhone|iPad|iPod/i.test(ua) ? "iOS"
        : /Windows/i.test(ua) ? "Windows"
        : /Mac OS/i.test(ua) ? "macOS"
        : /Linux/i.test(ua) ? "Linux" : "Other";
    const browser = /FBAN|FBAV|Instagram|WhatsApp/i.test(ua) ? "In-app"
        : /EdgA?\//.test(ua) ? "Edge"
        : /SamsungBrowser/.test(ua) ? "Samsung"
        : /OPR\/|Opera/.test(ua) ? "Opera"
        : /Firefox|FxiOS/.test(ua) ? "Firefox"
        : /Chrome|CriOS/.test(ua) ? "Chrome"
        : /Safari/.test(ua) ? "Safari" : "Other";
    const device = /iPad|Tablet/i.test(ua) ? "tablet" : /Mobi|Android|iPhone/i.test(ua) ? "mobile" : "desktop";
    const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    return { device, os, browser, standalone, screen: `${screen.width}x${screen.height}` };
}

// Where this visit came from: ?utm_source= / ?src= first, then the referring site, else direct
function getTrafficSource() {
    const params = new URLSearchParams(location.search);
    const tagged = params.get("utm_source") || params.get("src");
    if (tagged) return tagged;
    if (!document.referrer) return "direct";
    const host = new URL(document.referrer).hostname;
    return host === location.hostname ? "internal" : host;
}

/* --------------------------
   GET USER LOCATION (ASYNC)
--------------------------- */
async function getCoordinates() {
    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                resolve({
                    lat: pos.coords.latitude,
                    lon: pos.coords.longitude,
                    accuracy: "GPS"
                });
            },
            async () => {
                try {
                    const res = await fetch("https://ipapi.co/json/");
                    const data = await res.json();
                    resolve({
                        lat: data.latitude,
                        lon: data.longitude,
                        accuracy: "IP",
                        city: data.city,
                        region: data.region,
                        country: data.country_name
                    });
                } catch {
                    resolve({ lat: null, lon: null, accuracy: "UNKNOWN" });
                }
            }
        );
    });
}

async function initLocation() {
    if (!localStorage.getItem("coords")) {
        const c = await getCoordinates();
        localStorage.setItem("coords", `${c.lat},${c.lon}`);
        localStorage.setItem("user_location", `${c.city || ""}, ${c.region || ""}, ${c.country || ""}`.trim());
    }
}
initLocation(); // start async silently

/* --------------------------
   TRACK EVENT
   event: snake_case name (see telemetry.md); detail: short text; value: a number to sum or average.
   trackEvent logs every call: use it for orders, payments and other rare or value-bearing events.
   trackOncePerVisit logs the first (event, detail) of a visit: use it for taps people repeat.
--------------------------- */
function trackEvent(event, detail = "", value = "") {
    ensureVisit();
    queueEvent(event, detail, value);
}

function trackOncePerVisit(event, detail = "", value = "") {
    ensureVisit();
    const key = `${event}|${detail}`;
    const logged = JSON.parse(localStorage.getItem(VISIT_EVENTS_KEY) || "[]");
    if (logged.includes(key)) return;
    localStorage.setItem(VISIT_EVENTS_KEY, JSON.stringify([...logged, key]));
    queueEvent(event, detail, value);
}

// Queues synchronously; location is whatever is cached so far
function queueEvent(event, detail, value) {
    const visitNumber = getVisitNumber();
    const istTime = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }); // yyyy-MM-dd HH:mm:ss

    const row = {
        eventTime: istTime,
        eventDate: istTime.substring(0, 10),
        event,
        detail: String(detail),
        value,
        page: location.pathname.split("/").pop() || "index.html",
        visitorId: getVisitorId(),
        sessionId: localStorage.getItem("sessionId"),
        visitNumber,
        isNewVisitor: visitNumber === 1,
        name: localStorage.getItem(userNameCacheKey) || "",
        shop: localStorage.getItem(userShopNameCacheKey) || "",
        location: localStorage.getItem("user_location") || "",
        coords: localStorage.getItem("coords") || "",
        lang: localStorage.getItem("siteLang") || "bn",
        ...getDeviceInfo(),
        source: getTrafficSource(),
        referrer: document.referrer
    };

    const queue = JSON.parse(localStorage.getItem(USAGE_QUEUE_KEY) || "[]");
    queue.push(row);
    localStorage.setItem(USAGE_QUEUE_KEY, JSON.stringify(queue.slice(-MAX_QUEUED_EVENTS)));
}

/* --------------------------
   SEND TO GRIDBASE
--------------------------- */
function buildOperation(type, extra) {
    return { id: `op-${type}`, type, spreadsheetId: USAGE_SPREADSHEET_ID, worksheet: USAGE_WORKSHEET, ...extra };
}

// text/plain keeps the POST a "simple" CORS request (no preflight), so the engine's JSON reply is readable
async function postToGridBase(operations) {
    const res = await fetch(GRIDBASE_URL, {
        method: "POST",
        body: JSON.stringify({ requestId: crypto.randomUUID(), operations })
    });
    const reply = await res.json();
    if (!reply.success) throw new Error(reply.error || "GridBase request failed");
    return reply;
}

// Creates the worksheet and any missing columns (skipExisting leaves present ones alone)
async function prepareUsageWorksheet(error) {
    if (/Worksheet not found/i.test(error.message)) {
        await postToGridBase([buildOperation("CREATE_WORKSHEET")]);
    }
    await postToGridBase([buildOperation("ADD_COLUMNS", { columns: USAGE_COLUMNS, skipExisting: true })]);
}

let flushInFlight = false; // an overlapping flush would send the same queued events twice

async function flushEvents() {
    if (flushInFlight) return;
    const queue = JSON.parse(localStorage.getItem(USAGE_QUEUE_KEY) || "[]");
    if (queue.length === 0) return;

    const insert = [buildOperation("INSERT", { rows: queue })];
    flushInFlight = true;
    try {
        try {
            await postToGridBase(insert);
        } catch (e) {
            if (!/Worksheet not found|Unknown column/i.test(e.message)) throw e;
            await prepareUsageWorksheet(e);
            await postToGridBase(insert);
        }
        removeSentEvents(queue.length);
    } catch (e) {
        console.warn("Usage events not sent, will retry:", e);
    } finally {
        flushInFlight = false;
    }
}

// Removes only the events that were sent; new ones may have been queued meanwhile
function removeSentEvents(count) {
    const latest = JSON.parse(localStorage.getItem(USAGE_QUEUE_KEY) || "[]");
    localStorage.setItem(USAGE_QUEUE_KEY, JSON.stringify(latest.slice(count)));
}

// Adds the visible time since the last check to this visit; an untouched screen counts at most 30 min
function recordVisibleTime() {
    if (visibleSince === null) return;
    const lastSeen = Number(localStorage.getItem("sessionLastSeen")) || Date.now();
    const end = Math.min(Date.now(), lastSeen + SESSION_IDLE_MS);
    if (end > visibleSince) {
        const total = (Number(localStorage.getItem(VISIT_SECONDS_KEY)) || 0) + Math.round((end - visibleSince) / 1000);
        localStorage.setItem(VISIT_SECONDS_KEY, String(total));
    }
    visibleSince = Date.now();
}

// Page hidden (or closing): one beacon with the queued events and this visit's time on site.
// The time goes into the visit row's value: set in the queue if the row is unsent, else UPDATEd in the sheet.
// A beacon's reply can't be read, so its events count as sent once the browser accepts it.
function sendOnPageHide() {
    recordVisibleTime();
    visibleSince = null;
    const sessionId = localStorage.getItem("sessionId");
    const seconds = Number(localStorage.getItem(VISIT_SECONDS_KEY)) || 0;

    const queue = JSON.parse(localStorage.getItem(USAGE_QUEUE_KEY) || "[]");
    const visitRow = queue.find(row => row.event === "visit" && row.sessionId === sessionId);
    if (visitRow) {
        visitRow.value = seconds;
        localStorage.setItem(USAGE_QUEUE_KEY, JSON.stringify(queue));
    }

    const sendQueue = queue.length > 0 && !flushInFlight;
    const operations = sendQueue ? [buildOperation("INSERT", { rows: queue })] : [];
    if (!(visitRow && sendQueue)) {
        operations.push(buildOperation("UPDATE", {
            where: [
                { column: "sessionId", operator: "EQUALS", value: sessionId },
                { column: "event", operator: "EQUALS", value: "visit" }
            ],
            values: { value: seconds }
        }));
    }
    const accepted = navigator.sendBeacon(GRIDBASE_URL, JSON.stringify({ requestId: crypto.randomUUID(), operations }));
    if (accepted && sendQueue) removeSentEvents(queue.length);
}

/* --------------------------
   AUTOMATIC EVENTS (kept few: one `visit` row per visit carrying time on site, repeated taps once per visit)
--------------------------- */
ensureVisit();

// Coming back to the tab after 30 min idle starts a new visit; leaving sends events and time on site
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
        visibleSince = Date.now();
        ensureVisit();
    } else {
        sendOnPageHide();
    }
});

// The order form scrolled into view: the funnel step between a visit and an order
const orderSection = document.getElementById("order");
if (orderSection) {
    const orderObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
            trackOncePerVisit("order_form_view");
            orderObserver.disconnect();
        }
    }, { threshold: 0.4 });
    orderObserver.observe(orderSection);
}

// Any tap keeps the visit alive; calls, WhatsApp links, language buttons and opened cards are logged
// once per visit, tagged with the area they are in (section id, else its last class, e.g. "hero")
document.addEventListener("click", e => {
    ensureVisit();
    const target = e.target.closest("a, .lang-opt, summary");
    if (!target) return;
    const where = target.closest("section, header, footer");
    const area = where ? where.id || where.classList[where.classList.length - 1] || where.tagName.toLowerCase() : "";
    const href = target.getAttribute("href") || "";

    if (target.tagName === "SUMMARY") {
        const details = target.parentElement;
        if (!details.open) trackOncePerVisit("expand", details.id || area); // about to open
    }
    else if (target.classList.contains("lang-opt")) trackOncePerVisit("lang_switch", target.dataset.lang);
    else if (href.startsWith("tel:")) trackOncePerVisit("call_click", area);
    else if (href.includes("wa.me")) trackOncePerVisit("whatsapp_click", target.id || area);
});

/* --------------------------
   BACKGROUND SEND TRIGGERS
--------------------------- */
setTimeout(() => flushEvents(), 15 * 1000);       // soon after load: sends this visit's first events and any left from earlier
setInterval(() => flushEvents(), 5 * 60 * 1000);  // then every 5 min
