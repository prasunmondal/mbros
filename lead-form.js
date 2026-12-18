/* --------------------------
   NEW-CUSTOMER LEAD FORM → `leads` tab of the usage spreadsheet (insertRows in log-worker.js)
--------------------------- */
const LEAD_WORKSHEET = "leads";
const LEAD_COLUMNS = [
    "submittedAt", "name", "mobile", "address", "latitude", "longitude",
    "businessType", "product", "orderFrequency", "orderQuantityKg", "buyingPriority",
    "currentSupplier", "additionalNotes", "source", "lang", "visitorId"
];
const LEAD_MOBILE_DIGITS = /^(91|0)?[6-9]\d{9}$/; // 10-digit Indian mobile, optional +91 / 0

const leadDialog = document.getElementById("leadDialog");
const leadForm = document.getElementById("leadForm");
const leadFields = [...leadForm.querySelectorAll(".lead-field")];
const leadSteps = [...leadForm.querySelectorAll(".lead-step")];
const leadMobile = document.getElementById("leadMobile");
const leadBusinessOther = document.getElementById("leadBusinessOther");
let leadCoords = null; // { lat, lon } once the customer shares GPS
let leadSource = "";
let leadStep = 0;

function openLeadForm(source) {
    leadSource = source;
    leadForm.hidden = false;
    document.getElementById("leadDone").hidden = true;
    updateLeadFieldStates();
    leadDialog.showModal();
    trackEvent("lead_open", source);
}

// Shows one step; Next on steps 1-2, Submit only on the last
function showLeadStep(index) {
    leadStep = index;
    leadSteps.forEach((step, i) => { step.hidden = i !== index; });
    const isLast = index === leadSteps.length - 1;
    document.getElementById("leadBack").hidden = index === 0;
    document.getElementById("leadNext").hidden = isLast;
    document.getElementById("leadSubmit").hidden = !isLast;
    document.getElementById("leadError").hidden = true;
    leadSegments.forEach((segment, i) => segment.classList.toggle("is-current", leadSteps[index].contains(leadFields[i])));
    leadDialog.scrollTop = 0;
}

// Points the customer at a field that still needs fixing, opening its step first
function showLeadFieldError(field) {
    showLeadStep(leadSteps.findIndex(step => step.contains(field)));
    const error = document.getElementById("leadError");
    error.textContent = tr("lead_invalid");
    error.hidden = false;
    scrollToLeadField(field);
}

function goToNextLeadStep() {
    updateLeadFieldStates();
    const firstBad = leadFields.find(f => leadSteps[leadStep].contains(f) && f.dataset.state === "bad");
    if (firstBad) showLeadFieldError(firstBad);
    else showLeadStep(leadStep + 1);
}

function closeLeadForm() {
    leadDialog.close();
}

// "Other" business type asks for a typed one; disabled keeps the hidden box out of validation and FormData
function toggleLeadBusinessOther() {
    const isOther = leadForm.elements.businessType.value === "Other";
    const wasHidden = leadBusinessOther.hidden;
    leadBusinessOther.hidden = !isOther;
    leadBusinessOther.disabled = !isOther;
    if (isOther && wasHidden) leadBusinessOther.focus();
}

function validateLeadMobile() {
    const digits = leadMobile.value.replace(/\D/g, "");
    leadMobile.setCustomValidity(LEAD_MOBILE_DIGITS.test(digits) ? "" : tr("lead_mobile_hint"));
}

// ok = filled and accepted (green), optional = optional and empty (light green), bad = not accepted yet (red)
function getLeadFieldState(field) {
    const controls = [...field.querySelectorAll("input, textarea")].filter(c => !c.disabled);
    const isEmpty = controls.every(c => (c.type === "radio" ? !c.checked : c.value.trim() === ""));
    if (isEmpty && !("required" in field.dataset)) return "optional";
    return !isEmpty && controls.every(c => c.checkValidity()) ? "ok" : "bad";
}

// One progress segment per field, coloured like the field; tapping it scrolls to that field
const leadSegments = leadFields.map(field => {
    const segment = document.createElement("button");
    segment.type = "button";
    segment.addEventListener("click", () => {
        showLeadStep(leadSteps.findIndex(step => step.contains(field)));
        scrollToLeadField(field);
    });
    return segment;
});
leadSegments.forEach((segment, i) => {
    const stepOf = field => leadSteps.findIndex(step => step.contains(field));
    if (i > 0 && stepOf(leadFields[i]) !== stepOf(leadFields[i - 1])) segment.classList.add("is-step-start");
});
document.getElementById("leadProgressBar").append(...leadSegments);
showLeadStep(0);

function scrollToLeadField(field) {
    field.scrollIntoView({ behavior: "smooth", block: "center" });
    const control = field.querySelector("input:checked, input:not([type=radio]):not(:disabled), textarea") || field.querySelector("input");
    control.focus({ preventScroll: true });
}

function updateLeadFieldStates() {
    validateLeadMobile();
    leadFields.forEach(field => { field.dataset.state = getLeadFieldState(field); });

    leadSegments.forEach((segment, i) => {
        const field = leadFields[i];
        segment.dataset.state = field.dataset.state;
        segment.setAttribute("aria-label", field.querySelector(".field-label").textContent.replace("*", "").trim());
    });

    const required = leadFields.filter(f => "required" in f.dataset);
    const optional = leadFields.filter(f => !("required" in f.dataset));
    const countFilled = fields => fields.filter(f => f.dataset.state === "ok").length;
    const requiredDone = countFilled(required);
    document.getElementById("leadProgressText").textContent = tr(
        requiredDone === required.length ? "lead_progress_ready" : "lead_progress",
        { done: requiredDone, total: required.length, optionalDone: countFilled(optional), optionalTotal: optional.length }
    );
}

leadForm.addEventListener("input", () => {
    toggleLeadBusinessOther();
    updateLeadFieldStates();
    document.getElementById("leadError").hidden = true;
});

// Enter on a one-line box moves to the next box of the step, then to the next step; never submits
leadForm.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.target.tagName !== "INPUT" || e.target.type === "radio") return;
    e.preventDefault();
    const boxes = [...leadSteps[leadStep].querySelectorAll("input:not([type=radio]):not(:disabled), textarea")];
    const next = boxes[boxes.indexOf(e.target) + 1];
    if (next) next.focus();
    else if (leadStep < leadSteps.length - 1) goToNextLeadStep();
});

// GPS → coordinates, then OpenStreetMap Nominatim turns them into an address for the address box
function captureLeadLocation() {
    const status = document.getElementById("leadGpsStatus");
    const button = document.getElementById("leadGpsBtn");
    if (!navigator.geolocation) {
        status.textContent = tr("lead_gps_failed");
        return;
    }
    status.textContent = tr("lead_gps_wait");
    button.disabled = true;
    navigator.geolocation.getCurrentPosition(
        async pos => {
            leadCoords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
            const address = await getAddressFromCoords(leadCoords);
            if (address) {
                document.getElementById("leadAddress").value = address;
                updateLeadFieldStates();
                status.textContent = tr("lead_gps_done");
            } else {
                status.textContent = tr("lead_gps_no_address");
            }
            button.disabled = false;
        },
        () => {
            status.textContent = tr("lead_gps_failed");
            button.disabled = false;
        },
        { enableHighAccuracy: true, timeout: 15000 }
    );
}

// Short address (house/road, locality, village/town, PIN) in the site language; "" when the lookup fails
async function getAddressFromCoords({ lat, lon }) {
    try {
        const lang = localStorage.getItem("siteLang") || "bn";
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lon}&accept-language=${lang},en`);
        if (!res.ok) return "";
        const { address = {} } = await res.json();
        const parts = [
            [address.house_number, address.road].filter(Boolean).join(" "),
            address.neighbourhood || address.suburb || address.hamlet,
            address.village || address.town || address.city || address.county,
            address.postcode
        ];
        return [...new Set(parts.filter(Boolean))].join(", ");
    } catch {
        return "";
    }
}

function showLeadSaving(isSaving) {
    document.getElementById("leadSaving").hidden = !isSaving;
    document.getElementById("leadSubmit").disabled = isSaving;
}

leadForm.addEventListener("submit", async e => {
    e.preventDefault();
    updateLeadFieldStates();
    const error = document.getElementById("leadError");
    const firstBad = leadFields.find(f => f.dataset.state === "bad");
    if (firstBad) {
        showLeadFieldError(firstBad);
        return;
    }

    const data = Object.fromEntries(new FormData(leadForm));
    const row = {
        submittedAt: new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }), // yyyy-MM-dd HH:mm:ss IST
        name: data.name.trim(),
        mobile: data.mobile.replace(/\D/g, "").slice(-10),
        address: data.address.trim(),
        latitude: leadCoords ? leadCoords.lat : "",
        longitude: leadCoords ? leadCoords.lon : "",
        businessType: data.businessType === "Other" ? data.businessTypeOther.trim() : data.businessType,
        product: data.product,
        orderFrequency: data.orderFrequency || "",
        orderQuantityKg: data.orderQuantityKg === "" ? "" : Number(data.orderQuantityKg),
        buyingPriority: data.buyingPriority || "",
        currentSupplier: data.currentSupplier.trim(),
        additionalNotes: data.additionalNotes.trim(),
        source: leadSource,
        lang: localStorage.getItem("siteLang") || "bn",
        visitorId: getVisitorId()
    };

    showLeadSaving(true);
    try {
        await insertRows(LEAD_WORKSHEET, LEAD_COLUMNS, [row]);
        trackEvent("lead_sent", row.businessType, row.orderQuantityKg); // no contact details in telemetry
        leadForm.reset();
        toggleLeadBusinessOther();
        leadCoords = null;
        document.getElementById("leadGpsStatus").textContent = "";
        showLeadStep(0);
        leadForm.hidden = true;
        document.getElementById("leadDone").hidden = false;
    } catch {
        error.textContent = tr("lead_send_failed");
        error.hidden = false;
    } finally {
        showLeadSaving(false);
    }
});

function translateLeadDynamicText() {
    document.querySelector("#leadDialog .lead-close").setAttribute("aria-label", tr("lead_close"));
    leadSteps.forEach((step, i) => {
        step.querySelector(".lead-step-count").textContent = tr("lead_step_count", { n: i + 1, total: leadSteps.length });
    });
    updateLeadFieldStates();
}
document.addEventListener("langchange", translateLeadDynamicText);
translateLeadDynamicText();
