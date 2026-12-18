const whatsappNumber = "919734075801"

// Tabs inside root: marks the matching .tab active and shows only its .tab-panel
function selectTab(root, tab) {
  root.querySelectorAll(".tab").forEach(btn => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active);
  });
  root.querySelectorAll(".tab-panel").forEach(panel => {
    panel.hidden = panel.dataset.panel !== tab;
  });
}

// Order card tabs: "tomorrow" | "occasion"
function showOrderTab(tab) {
  selectTab(document.getElementById("order"), tab);
}

// Pre-booking only makes sense from tomorrow onwards
const occDate = document.getElementById("occDate");
if (occDate) {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  occDate.min = tomorrow.toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
}


document.getElementById("orderForm").addEventListener("submit", (e) => {
  e.preventDefault();

  const name = document.getElementById("name").value.trim();
  const pieces = document.getElementById("pieces").value.trim();
  const kg = document.getElementById("kg").value.trim();

  const qtyError = document.getElementById("qtyError");
  qtyError.hidden = Boolean(kg || pieces);
  if (!kg && !pieces) return;

  const qtyKey = pieces && kg ? "qty_both" : pieces ? "qty_pieces" : "qty_kg";
  const message = tr("order_msg", { name, qty: tr(qtyKey, { pieces, kg }) });
  trackEvent("order_sent", pieces ? `${pieces} pcs` : "", kg); // detail stays text so Sheets keeps one type per column

  window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`, "_blank");
});

// Referral message per language; the sender picks the language in the Refer card
const referMessages = {
  en: `Hi! If you're looking for a reliable fresh-chicken supplier for your shop, Mondal Brothers is a name you can trust.
You get good quality, fair prices, and on-time delivery - every day!
Computerised accounting, transaction messages, and statements - everything is at your fingertips.
Definitely try them out!

Mondal Brothers
Contact: 9734075801
Website: https://tinyurl.com/mondalbros`,
  bn: `দোকানের জন্য নির্ভরযোগ্য ফ্রেশ চিকেন সাপ্লায়ার চাইলে মন্ডল ব্রাদার্স ভরসাযোগ্য।
ভালো কোয়ালিটি, ঠিক দাম, সময়মতো ডেলিভারি।
কম্পিউটারাইজড হিসাব, লেনদেনের মেসেজ, আর স্টেটমেন্ট—সবকিছুই আপনার হাতে।

মন্ডল ব্রাদার্স
Contact: 9734075801
Website: https://tinyurl.com/mondalbros`
};

let referLang = localStorage.getItem("siteLang") === "en" ? "en" : "bn";

function setReferLang(lang) {
  referLang = lang;
  document.querySelectorAll("[data-refer-lang]").forEach(btn => {
    const active = btn.dataset.referLang === lang;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active);
  });
  document.getElementById("referPreview").textContent = referMessages[lang];
}
setReferLang(referLang);

function openReferDialog() {
  trackEvent("refer_open");
  document.getElementById("referDialog").showModal();
}

function shareReferOnWhatsApp() {
  trackEvent("refer_share", `whatsapp/${referLang}`);
  window.open(`https://wa.me/?text=${encodeURIComponent(referMessages[referLang])}`, "_blank");
}

function copyReferMessage() {
  trackEvent("refer_share", `copy/${referLang}`);
  navigator.clipboard.writeText(referMessages[referLang]).then(() => showToast(tr("copied")));
}

function shareReferNative() {
  trackEvent("refer_share", `native/${referLang}`);
  if (navigator.share) {
    navigator.share({ title: "Mondal Brothers", text: referMessages[referLang] });
  } else {
    alert(tr("share_unsupported"));
  }
}

// Loaded once up front so navigator.share still runs within the tap's user activation
const upiQrFile = fetch("images/payment-qr.jpeg")
  .then(res => res.blob())
  .then(blob => new File([blob], "mondal-brothers-upi-qr.jpeg", { type: blob.type || "image/jpeg" }))
  .catch(() => null);

// Builds the share text from the UPI account cards on the page, in the current language
function getUpiShareText() {
  const blocks = [...document.querySelectorAll(".upi-account")].map(account => {
    const heading = account.querySelector(".details-label").textContent.trim();
    const rows = [...account.querySelectorAll(".details-row")].map(row =>
      `${row.querySelector(".label").textContent.trim()}: ${row.querySelector(".value").textContent.trim()}`);
    return [heading, ...rows].join("\n");
  });
  return [`Mondal Brothers - ${tr("upi_title")}`, tr("scan_pay"), ...blocks].join("\n\n");
}

function openQrDialog() {
  trackEvent("upi_qr_enlarge");
  document.getElementById("qrDialog").showModal();
}

async function shareUpiQr() {
  trackEvent("upi_qr_share");
  const text = getUpiShareText();
  const file = await upiQrFile;

  if (file && navigator.canShare?.({ files: [file] })) {
    navigator.share({ title: "Mondal Brothers", text, files: [file] }).catch(() => {});
  } else if (navigator.share) {
    navigator.share({ title: "Mondal Brothers", text }).catch(() => {});
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }
}

// Bank details start collapsed on phones, open on wider screens (matches the 720px layout breakpoint)
const isWideScreen = window.matchMedia("(min-width: 720px)").matches;
document.getElementById("bankCard").open = isWideScreen;
document.getElementById("upiDetails").open = isWideScreen; // phones: QR first, details one tap away

// Shares the contact shown in the Contact card
function shareContact() {
  trackEvent("contact_share");
  const name = document.getElementById("contactName").textContent.trim();
  const number = document.getElementById("contactNumber").textContent.trim();
  const text = `Mondal Brothers\n${name}\n${number}`;

  if (navigator.share) {
    navigator.share({ title: "Mondal Brothers", text }).catch(() => {});
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }
}

function copyToClipboard(elementId) {
  const text = document.getElementById(elementId).innerText;
  trackEvent("copy_detail", elementId);
  navigator.clipboard.writeText(text).then(() => showToast(tr("copied_value", { text })));
}

function showToast(message, durationMs = 1500) {
  const toast = document.getElementById("copyToast");
  (document.querySelector("dialog[open]") || document.body).append(toast); // an open popup would cover it otherwise
  toast.innerText = message;  // Use innerText to avoid issues
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, durationMs);
}


document.addEventListener("DOMContentLoaded", () => {

  document.querySelectorAll(".copyable").forEach(item => {
    item.addEventListener("click", () => {
      const text = item.textContent.trim();
      trackEvent("copy_detail", item.id);
      navigator.clipboard.writeText(text).then(() => showToast(tr("copied_value", { text })));
    });
  });
});

const UPI_LINK_MAX_AMOUNT = 2000; // UPI apps refuse payment links to a personal UPI ID above this, even when the amount is typed in the app; the QR works
const UPI_APP_OPEN_WAIT_MS = 2000;
const HAS_UPI_APPS = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPadOS reports itself as a Mac

// "" when blank, else the amount rounded to paise (NaN for text the number box rejects)
function getEnteredAmount() {
    const text = document.getElementById("amt").value.trim();
    return text === "" ? "" : Math.round(Number(text) * 100) / 100;
}

// Pay button: on phones only, blank (amount typed in the app) or ₹1 - ₹2,000; above that the QR
function updatePayState() {
    const amount = getEnteredAmount();
    const overLimit = amount > UPI_LINK_MAX_AMOUNT;
    const hint = document.getElementById("payHint");
    document.querySelector(".pay-row").hidden = !HAS_UPI_APPS;
    document.getElementById("payNowBtn").hidden = !(amount === "" || (amount > 0 && !overLimit));
    document.getElementById("qrAmountNote").hidden = !overLimit;
    hint.hidden = HAS_UPI_APPS && amount !== "";
    hint.setAttribute("data-translate", HAS_UPI_APPS ? "pay_blank_hint" : "pay_on_phone");
    hint.textContent = tr(hint.getAttribute("data-translate"));
}

function payViaUpiSmart() {
    const amount = getEnteredAmount();
    const shopName = (localStorage.getItem("customerName") || "").trim();
    const params = new URLSearchParams({
        pa: document.getElementById("upiID").textContent.trim(),
        pn: document.getElementById("upiName").textContent.trim(),
        cu: "INR",
        tn: (shopName ? `Mondal Brothers - ${shopName}` : "Payment to Mondal Brothers").slice(0, 50)
    });
    if (amount !== "") params.set("am", amount.toFixed(2));

    trackEvent("upi_pay_click", "", amount);
    let appOpened = false;
    const markOpened = () => { appOpened = true; };
    document.addEventListener("visibilitychange", markOpened, { once: true });
    window.addEventListener("blur", markOpened, { once: true });
    window.location.href = `upi://pay?${params.toString().replaceAll("+", "%20")}`; // some UPI apps show "+" for spaces

    setTimeout(() => {
        document.removeEventListener("visibilitychange", markOpened);
        window.removeEventListener("blur", markOpened);
        if (!appOpened) showToast(tr("upi_fallback"), 4000);
    }, UPI_APP_OPEN_WAIT_MS);
}

const amountInput = document.getElementById("amt");
amountInput.addEventListener("input", updatePayState);
amountInput.addEventListener("keydown", e => {
    if (e.key === "Enter" && !document.getElementById("payNowBtn").hidden) payViaUpiSmart();
});
document.addEventListener("langchange", updatePayState);

// Sections rise in as they scroll into view (data attribute, so telemetry's class-based area names stay the same)
if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.dataset.reveal = "shown";
        revealObserver.unobserve(entry.target);
    }), { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll("main > section:not(.hero)").forEach(section => {
        section.dataset.reveal = "";
        revealObserver.observe(section);
    });
}

// Phone bottom bar (Order / Pay / Call): shown once the hero is off screen
const bottomBar = document.getElementById("bottomBar");
new IntersectionObserver(([hero]) => {
    const show = !hero.isIntersecting;
    bottomBar.classList.toggle("is-shown", show);
    bottomBar.inert = !show;
    document.body.classList.toggle("bottom-bar-shown", show);
}).observe(document.querySelector(".hero"));

// Pre-Order
function sendOccasionBooking() {
    const name  = document.getElementById("occName").value.trim();
    const title = document.getElementById("occTitle").value.trim();
    const date  = document.getElementById("occDate").value.trim();
    const qty   = document.getElementById("occQty").value.trim();

    let lines = [];
    lines.push(tr("prebook_msg_title") + "\n");

    if (name)  lines.push(tr("prebook_msg_name", { value: name }));
    if (title) lines.push(tr("prebook_msg_occasion", { value: title }));
    if (date)  lines.push(tr("prebook_msg_date", { value: date }));
    if (qty)   lines.push(tr("prebook_msg_qty", { value: qty }));

    lines.push("\n" + tr("prebook_msg_confirm"));

    const text = lines.join("\n");

    trackEvent("prebook_sent", date ? `on ${date}` : "", qty); // value = kg

    const url = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank");
}
