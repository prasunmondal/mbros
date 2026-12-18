/* --------------------------
   USAGE TRACKING → GridBase (ADR-006)
   One row per event in the `stats` worksheet; see .claude/context/domains/telemetry.md
--------------------------- */
const GRIDBASE_URL = "https://script.google.com/macros/s/AKfycbw1s0SXB6b6m6FcacgzinY4ha0tLoEBLwdG9Ie2ZV7mR88fybRlEL-YIw3laX5b80RJ/exec";
const USAGE_SPREADSHEET_ID = "1F7EzLTSr24iuGWkY15A0fmaqKOL9xeyM4-V-vFmlJJY";
const USAGE_WORKSHEET = "stats";
// New columns go at the end, so existing sheet columns keep their order (no comments inside: scripts read it as JSON)
const USAGE_COLUMNS = [
    "eventTime", "eventDate", "event", "detail", "value", "page",
    "visitorId", "sessionId", "visitNumber", "isNewVisitor",
    "name", "shop", "location", "coords",
    "lang", "device", "os", "browser", "standalone", "screen", "source", "referrer",
    "locationMethod"
];

const USAGE_QUEUE_KEY = "usageQueue";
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

// A session ends after 30 min without events; each new session counts as one visit
function getSessionId() {
    const now = Date.now();
    let id = localStorage.getItem("sessionId");
    const lastSeen = Number(localStorage.getItem("sessionLastSeen")) || 0;
    if (!id || now - lastSeen > SESSION_IDLE_MS) {
        id = crypto.randomUUID();
        localStorage.setItem("sessionId", id);
        localStorage.setItem("visitCount", String(getVisitNumber() + 1));
    }
    localStorage.setItem("sessionLastSeen", String(now));
    return id;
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
        localStorage.setItem("locationMethod", c.accuracy); // GPS | IP | UNKNOWN
    } else if (!localStorage.getItem("locationMethod")) {
        // Saved before the method was recorded: only the IP lookup fills a city, a failed lookup saves "null,null"
        const method = localStorage.getItem("coords").startsWith("null") ? "UNKNOWN"
            : /[A-Za-z]/.test(localStorage.getItem("user_location") || "") ? "IP" : "GPS";
        localStorage.setItem("locationMethod", method);
    }
}
initLocation(); // start async silently

/* --------------------------
   TRACK EVENT
   event: snake_case name (see telemetry.md); detail: short text; value: a number to sum or average.
   Queues synchronously, so an event logged as the page hides is in that flush; location is whatever is cached so far.
--------------------------- */
function trackEvent(event, detail = "", value = "") {
    queueRow(buildEventRow(event, detail, value));
}

function buildEventRow(event, detail, value) {
    const sessionId = getSessionId();
    const visitNumber = getVisitNumber();
    const istTime = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }); // yyyy-MM-dd HH:mm:ss

    return {
        eventTime: istTime,
        eventDate: istTime.substring(0, 10),
        event,
        detail: String(detail),
        value,
        page: location.pathname.split("/").pop() || "index.html",
        visitorId: getVisitorId(),
        sessionId,
        visitNumber,
        isNewVisitor: visitNumber === 1,
        name: localStorage.getItem(userNameCacheKey) || "",
        shop: localStorage.getItem(userShopNameCacheKey) || "",
        location: localStorage.getItem("user_location") || "",
        coords: localStorage.getItem("coords") || "",
        locationMethod: localStorage.getItem("locationMethod") || "",
        lang: localStorage.getItem("siteLang") || "bn",
        ...getDeviceInfo(),
        source: getTrafficSource(),
        referrer: document.referrer
    };
}

function queueRow(row) {
    const queue = JSON.parse(localStorage.getItem(USAGE_QUEUE_KEY) || "[]");
    queue.push(row);
    localStorage.setItem(USAGE_QUEUE_KEY, JSON.stringify(queue.slice(-MAX_QUEUED_EVENTS)));
}

/* --------------------------
   SEND TO GRIDBASE
--------------------------- */
function buildOperation(type, worksheet, extra) {
    return { id: `op-${type}`, type, spreadsheetId: USAGE_SPREADSHEET_ID, worksheet, ...extra };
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

// Inserts rows into a usage-spreadsheet tab; on first use creates the tab and any missing columns (skipExisting leaves present ones alone)
async function insertRows(worksheet, columns, rows) {
    const insert = [buildOperation("INSERT", worksheet, { rows })];
    try {
        await postToGridBase(insert);
    } catch (e) {
        if (!/Worksheet not found|Unknown column/i.test(e.message)) throw e;
        if (/Worksheet not found/i.test(e.message)) {
            await postToGridBase([buildOperation("CREATE_WORKSHEET", worksheet)]);
        }
        await postToGridBase([buildOperation("ADD_COLUMNS", worksheet, { columns, skipExisting: true })]);
        await postToGridBase(insert);
    }
}

let flushInFlight = false; // an overlapping flush would send the same queued events twice

async function flushEvents(useBeacon = false) {
    if (flushInFlight) return;
    const queue = JSON.parse(localStorage.getItem(USAGE_QUEUE_KEY) || "[]");
    if (queue.length === 0) return;

    try {
        if (useBeacon) {
            // Page is going away: the reply can't be read, so the batch counts as sent once queued
            const insert = [buildOperation("INSERT", USAGE_WORKSHEET, { rows: queue })];
            if (!navigator.sendBeacon(GRIDBASE_URL, JSON.stringify({ requestId: crypto.randomUUID(), operations: insert }))) {
                return;
            }
        } else {
            flushInFlight = true;
            await insertRows(USAGE_WORKSHEET, USAGE_COLUMNS, queue);
        }
        // Remove only the events that were sent; new ones may have been queued meanwhile
        const latest = JSON.parse(localStorage.getItem(USAGE_QUEUE_KEY) || "[]");
        localStorage.setItem(USAGE_QUEUE_KEY, JSON.stringify(latest.slice(queue.length)));
    } catch (e) {
        console.warn("Usage events not sent, will retry:", e);
    } finally {
        flushInFlight = false;
    }
}

/* --------------------------
   AUTOMATIC EVENTS
--------------------------- */
trackEvent("page_view", document.title);

/* Time on site: one `time_on_site` row per page load, value = seconds the page was visible.
   Leaving the tab (e.g. to WhatsApp) only pauses the count. The row is sent when the page is closed,
   reloaded or left (pagehide). Phones may kill a background page without pagehide, so the row is
   saved at every hide and sent on the next load instead. */
const PENDING_TIME_KEY = "pendingTimeOnSite";
let visibleSince = document.visibilityState === "visible" ? Date.now() : null;
let visibleSeconds = 0;

function addVisibleTime() {
    if (visibleSince === null) return;
    visibleSeconds += (Date.now() - visibleSince) / 1000;
    visibleSince = Date.now();
}

const pendingTime = localStorage.getItem(PENDING_TIME_KEY); // left by a page that was killed in the background
if (pendingTime) {
    queueRow(JSON.parse(pendingTime));
    localStorage.removeItem(PENDING_TIME_KEY);
}

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
        visibleSince = Date.now();
        return;
    }
    addVisibleTime();
    visibleSince = null;
    localStorage.setItem(PENDING_TIME_KEY, JSON.stringify(buildEventRow("time_on_site", "", Math.round(visibleSeconds))));
    flushEvents(true);
});

window.addEventListener("pagehide", () => {
    addVisibleTime();
    localStorage.removeItem(PENDING_TIME_KEY);
    if (visibleSeconds >= 1) trackEvent("time_on_site", "", Math.round(visibleSeconds));
    visibleSeconds = 0; // a page restored from the back/forward cache starts a new count
    flushEvents(true);
});

// First time each section scrolls into view in this page load: the funnel's "saw the order form" step
const seenSections = new Set();
const sectionObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        const id = entry.target.id;
        if (entry.isIntersecting && !seenSections.has(id)) {
            seenSections.add(id);
            trackEvent("section_view", id);
            sectionObserver.unobserve(entry.target);
        }
    });
}, { threshold: 0.4 });
document.querySelectorAll("main section[id]").forEach(section => sectionObserver.observe(section));

// Calls, WhatsApp links, in-page navigation, language buttons (top bar and first-visit picker) and opened collapsible cards,
// tagged with the area they are in (section id, else its last class, e.g. "hero", "quick")
document.addEventListener("click", e => {
    const target = e.target.closest("a, .lang-opt, .lang-pick, summary");
    if (!target) return;
    const where = target.closest("section, header, footer, .bottom-bar");
    const area = where ? where.id || where.classList[where.classList.length - 1] || where.tagName.toLowerCase() : "";
    const href = target.getAttribute("href") || "";

    if (target.tagName === "SUMMARY") {
        const details = target.parentElement;
        if (!details.open) trackEvent("expand", details.id || area); // about to open
    }
    else if (target.classList.contains("lang-opt")) trackEvent("lang_switch", target.dataset.lang);
    else if (target.classList.contains("lang-pick")) trackEvent("lang_pick", target.dataset.lang); // first-visit picker
    else if (href.startsWith("tel:")) trackEvent("call_click", target.id || area);
    else if (href.includes("wa.me")) trackEvent("whatsapp_click", target.id || area);
    else if (href.startsWith("#")) trackEvent("nav_click", `${area}→${target.dataset.trackAs || href.slice(1)}`);
});

/* --------------------------
   BACKGROUND SEND TRIGGERS
--------------------------- */
setTimeout(() => flushEvents(), 15 * 1000);       // soon after load: sends this visit's first events and any left from earlier
setInterval(() => flushEvents(), 5 * 60 * 1000);  // then every 5 min
