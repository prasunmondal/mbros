/* --------------------------
   NEW-CUSTOMER LEAD FORM → `leads` tab of the usage spreadsheet (insertRows in log-worker.js)
--------------------------- */
const LEAD_WORKSHEET = "leads";
const LEAD_COLUMNS = [
    "submittedAt", "name", "mobile", "address", "latitude", "longitude",
    "businessType", "product", "orderFrequency", "orderQuantityKg", "buyingPriority",
    "currentSupplier", "regularSupply", "additionalNotes", "source", "lang", "visitorId"
];

const leadDialog = document.getElementById("leadDialog");
const leadForm = document.getElementById("leadForm");
let leadCoords = null; // { lat, lon } once the customer shares GPS
let leadSource = "";

function openLeadForm(source) {
    leadSource = source;
    leadForm.hidden = false;
    document.getElementById("leadDone").hidden = true;
    leadDialog.showModal();
    trackEvent("lead_open", source);
}

function closeLeadForm() {
    leadDialog.close();
}

function captureLeadLocation() {
    const status = document.getElementById("leadGpsStatus");
    if (!navigator.geolocation) {
        status.textContent = tr("lead_gps_failed");
        return;
    }
    status.textContent = tr("lead_gps_wait");
    navigator.geolocation.getCurrentPosition(
        pos => {
            leadCoords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
            status.textContent = tr("lead_gps_done");
        },
        () => { status.textContent = tr("lead_gps_failed"); },
        { enableHighAccuracy: true, timeout: 15000 }
    );
}

leadForm.addEventListener("submit", async e => {
    e.preventDefault();
    const error = document.getElementById("leadError");
    if (!leadForm.checkValidity()) {
        error.textContent = tr("lead_invalid");
        error.hidden = false;
        leadForm.reportValidity();
        return;
    }
    error.hidden = true;

    const data = Object.fromEntries(new FormData(leadForm));
    const row = {
        submittedAt: new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }), // yyyy-MM-dd HH:mm:ss IST
        name: data.name.trim(),
        mobile: data.mobile.replace(/\D/g, "").slice(-10),
        address: data.address.trim(),
        latitude: leadCoords ? leadCoords.lat : "",
        longitude: leadCoords ? leadCoords.lon : "",
        businessType: data.businessType,
        product: data.product,
        orderFrequency: data.orderFrequency,
        orderQuantityKg: data.orderQuantityKg === "" ? "" : Number(data.orderQuantityKg),
        buyingPriority: data.buyingPriority,
        currentSupplier: data.currentSupplier.trim(),
        regularSupply: data.regularSupply || "",
        additionalNotes: data.additionalNotes.trim(),
        source: leadSource,
        lang: localStorage.getItem("siteLang") || "bn",
        visitorId: getVisitorId()
    };

    const submit = document.getElementById("leadSubmit");
    submit.disabled = true;
    try {
        await insertRows(LEAD_WORKSHEET, LEAD_COLUMNS, [row]);
        trackEvent("lead_sent", row.businessType, row.orderQuantityKg); // no contact details in telemetry
        leadForm.reset();
        leadCoords = null;
        document.getElementById("leadGpsStatus").textContent = "";
        leadForm.hidden = true;
        document.getElementById("leadDone").hidden = false;
    } catch {
        error.textContent = tr("lead_send_failed");
        error.hidden = false;
    } finally {
        submit.disabled = false;
    }
});

function translateLeadCloseLabel() {
    document.querySelector("#leadDialog .lead-close").setAttribute("aria-label", tr("lead_close"));
}
document.addEventListener("langchange", translateLeadCloseLabel);
translateLeadCloseLabel();
