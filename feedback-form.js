/* --------------------------
   FEEDBACK FORM → `feedback` tab of the usage spreadsheet (insertRows in log-worker.js)
   Tabs: "delivery" (a date's delivery, today by default) | "general" (our service)
--------------------------- */
const FEEDBACK_WORKSHEET = "feedback";
const FEEDBACK_COLUMNS = ["submittedAt", "type", "deliveryDate", "rating", "feedback", "name", "source", "lang", "visitorId"];
const FEEDBACK_RATING_KEYS = ["fb_rating_1", "fb_rating_2", "fb_rating_3", "fb_rating_4", "fb_rating_5"];

const feedbackDialog = document.getElementById("feedbackDialog");
const feedbackForm = document.getElementById("feedbackForm");
const feedbackDate = document.getElementById("fbDate");
let feedbackType = "delivery";
let feedbackSource = "";

// Local date as yyyy-mm-dd, the value format of <input type="date">
function getTodayDateValue() {
    return new Date().toLocaleDateString("sv-SE");
}

function openFeedbackForm(source) {
    feedbackSource = source;
    feedbackForm.hidden = false;
    document.getElementById("fbDone").hidden = true;
    feedbackDate.max = getTodayDateValue();
    if (!feedbackDate.value) feedbackDate.value = feedbackDate.max;
    feedbackDialog.showModal();
    trackEvent("feedback_open", source);
}

// Hero rate button: tab and date are set by delivery-status.js to match the live status
function openDeliveryFeedback(button) {
    showFeedbackTab(button.dataset.tab);
    if (button.dataset.date) feedbackDate.value = button.dataset.date;
    openFeedbackForm("status");
}

function closeFeedbackForm() {
    feedbackDialog.close();
}

// The date only applies to delivery feedback; disabled keeps it out of validation for "general"
function showFeedbackTab(type) {
    feedbackType = type;
    selectTab(feedbackForm, type);
    feedbackDate.disabled = type !== "delivery";
    document.getElementById("fbError").hidden = true;
}

function getFeedbackRating() {
    const checked = feedbackForm.querySelector("input[name=rating]:checked");
    return checked ? Number(checked.value) : 0;
}

function updateFeedbackRatingWord() {
    const rating = getFeedbackRating();
    document.getElementById("fbRatingWord").textContent = rating ? tr(FEEDBACK_RATING_KEYS[rating - 1]) : tr("fb_rating_pick");
}

feedbackForm.addEventListener("input", () => {
    updateFeedbackRatingWord();
    document.getElementById("fbError").hidden = true;
});

function showFeedbackSaving(isSaving) {
    document.getElementById("fbSaving").hidden = !isSaving;
    document.getElementById("fbSubmit").disabled = isSaving;
}

feedbackForm.addEventListener("submit", async e => {
    e.preventDefault();
    const error = document.getElementById("fbError");
    const rating = getFeedbackRating();
    const isDateValid = feedbackDate.disabled || feedbackDate.checkValidity();
    if (!rating || !isDateValid) {
        error.textContent = tr(rating ? "fb_date_invalid" : "fb_rating_missing");
        error.hidden = false;
        (rating ? feedbackDate : feedbackForm.querySelector("input[name=rating]")).focus();
        return;
    }

    const row = {
        submittedAt: new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }), // yyyy-MM-dd HH:mm:ss IST
        type: feedbackType,
        deliveryDate: feedbackType === "delivery" ? feedbackDate.value : "",
        rating,
        feedback: document.getElementById("fbText").value.trim(),
        name: document.getElementById("fbName").value.trim(),
        source: feedbackSource,
        lang: localStorage.getItem("siteLang") || "bn",
        visitorId: getVisitorId()
    };

    showFeedbackSaving(true);
    try {
        await insertRows(FEEDBACK_WORKSHEET, FEEDBACK_COLUMNS, [row]);
        trackEvent("feedback_sent", row.type, row.rating);
        const name = row.name;
        feedbackForm.reset();
        document.getElementById("fbName").value = name; // keep the synced customer name
        feedbackDate.value = "";
        showFeedbackTab("delivery");
        updateFeedbackRatingWord();
        feedbackForm.hidden = true;
        document.getElementById("fbDone").hidden = false;
    } catch {
        error.textContent = tr("lead_send_failed");
        error.hidden = false;
    } finally {
        showFeedbackSaving(false);
    }
});

document.addEventListener("langchange", updateFeedbackRatingWord);
updateFeedbackRatingWord();
