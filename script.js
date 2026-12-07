const whatsappNumber = "919734075801"

// Order card tabs: "tomorrow" | "occasion"
function showOrderTab(tab) {
  document.querySelectorAll(".tab").forEach(btn => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active);
  });
  document.querySelectorAll(".tab-panel").forEach(panel => {
    panel.hidden = panel.dataset.panel !== tab;
  });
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

function shareReferOnWhatsApp() {
  trackOncePerVisit("refer_share", `whatsapp/${referLang}`);
  window.open(`https://wa.me/?text=${encodeURIComponent(referMessages[referLang])}`, "_blank");
}

function copyReferMessage() {
  trackOncePerVisit("refer_share", `copy/${referLang}`);
  navigator.clipboard.writeText(referMessages[referLang]).then(() => showToast(tr("copied")));
}

function shareReferNative() {
  trackOncePerVisit("refer_share", `native/${referLang}`);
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

async function shareUpiQr() {
  trackOncePerVisit("upi_qr_share");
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
document.getElementById("bankCard").open = window.matchMedia("(min-width: 720px)").matches;

// Shares the contact shown in the Contact card
function shareContact() {
  trackOncePerVisit("contact_share");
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
  trackOncePerVisit("copy_detail", elementId);
  navigator.clipboard.writeText(text).then(() => showToast(tr("copied_value", { text })));
}

function showToast(message) {
  const toast = document.getElementById("copyToast");
  toast.innerText = message;  // Use innerText to avoid issues
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 1500);
}


document.addEventListener("DOMContentLoaded", () => {

  document.querySelectorAll(".copyable").forEach(item => {
    item.addEventListener("click", () => {
      const text = item.textContent.trim();
      trackOncePerVisit("copy_detail", item.id);
      navigator.clipboard.writeText(text).then(() => showToast(tr("copied_value", { text })));
    });
  });
});

function payViaUpiSmart() {
    const upiId = "prsnmondal@ybl";
    const payeeName = "Prasun Mondal";
    const note = "Payment to Mondal Brothers";

    const amountVal = Number(document.getElementById("amt")?.value);

    let upiUrl =
        `upi://pay` +
        `?pa=${encodeURIComponent(upiId)}` +
        `&pn=${encodeURIComponent(payeeName)}` +
        `&cu=INR` +
        `&tn=${encodeURIComponent(note)}`;

    // Amount OPTIONAL
    if (amountVal && amountVal > 0) {
        if (amountVal > 100000) {
            alert(tr("upi_limit"));
            return;
        }
        upiUrl += `&am=${amountVal.toFixed(2)}`;
    }

    trackEvent("upi_pay_click", "", amountVal || "");
    window.location.href = upiUrl;

    // Fallback message (for desktop / no UPI apps)
    setTimeout(() => {
        alert(tr("upi_fallback"));
    }, 1200);
}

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
