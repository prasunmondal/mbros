// Translate a key in the current language, for strings built in JS; fills {placeholders} from vars
function tr(key, vars = {}){
    const lang = localStorage.getItem("siteLang") || "bn";
    const text = translations[lang]?.[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (match, name) => vars[name] ?? match);
}

function switchLang(lang){
    localStorage.setItem("siteLang", lang);
    applyLang(lang);
}

// Renders the page in lang without saving it (first visit shows Bengali behind the picker)
function applyLang(lang){
    document.documentElement.lang = lang;

    // {year} = this year, in the language's digits (footer copyright)
    const year = new Intl.NumberFormat(lang === "bn" ? "bn-IN" : "en-IN", { useGrouping: false }).format(new Date().getFullYear());
    document.querySelectorAll("[data-translate]").forEach(el => {
        let key = el.getAttribute("data-translate");
        el.innerHTML = translations[lang][key].replace("{year}", year);
    });

    document.querySelectorAll("[data-translate-placeholder]").forEach(el => {
        let key = el.getAttribute("data-translate-placeholder");
        el.placeholder = translations[lang][key];
    });

    updateWhatsAppText(lang);
    document.dispatchEvent(new Event("langchange")); // for text built in JS

    document.querySelectorAll(".lang-opt").forEach(el => {
        const active = el.dataset.lang === lang;
        el.classList.toggle("active", active);
        el.setAttribute("aria-pressed", active);
    });
}

function updateWhatsAppText(lang){
    const btn = document.getElementById("signupLink");
    if (!btn) return; // Not present on every page

    btn.href =
        lang === "bn" ?
        "https://wa.me/919734075801?text=আমি নতুন দোকান হিসেবে রেজিস্টার করতে চাই" :
        "https://wa.me/919734075801?text=I want to register as a new shop"
}

// First visit: nothing saved yet, so ask once; the choice is saved by switchLang
function showLangPicker(){
    const logo = document.querySelector(".brand-logo")?.getAttribute("src");
    const option = (lang, glyph, name) => `
        <button type="button" class="lang-pick" data-lang="${lang}" lang="${lang}">
            <span class="lang-pick-glyph" aria-hidden="true">${glyph}</span>
            <span class="lang-pick-name">${name}</span>
            <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </button>`;
    const picker = document.createElement("div");
    picker.className = "lang-picker";
    picker.setAttribute("role", "dialog");
    picker.setAttribute("aria-modal", "true");
    picker.setAttribute("aria-labelledby", "langPickerTitle");
    picker.innerHTML = `
        <div class="lang-picker-card">
            ${logo ? `<img src="${logo}" alt="" class="lang-picker-logo" width="56" height="56" />` : ""}
            <h2 id="langPickerTitle" class="lang-picker-title">
                <span lang="bn">${translations.bn.lang_picker_title}</span>
                <span lang="en">${translations.en.lang_picker_title}</span>
            </h2>
            <div class="lang-picker-options">${option("bn", "অ", "বাংলা")}${option("en", "A", "English")}</div>
            <p class="lang-picker-note">
                <span lang="bn">${translations.bn.lang_picker_note}</span>
                <span lang="en">${translations.en.lang_picker_note}</span>
            </p>
        </div>`;

    const buttons = [...picker.querySelectorAll(".lang-pick")];
    buttons.forEach(button => button.addEventListener("click", () => {
        switchLang(button.dataset.lang);
        picker.classList.add("is-closing");
        document.body.classList.remove("lang-picker-open");
        setTimeout(() => picker.remove(), 200);
    }));
    picker.addEventListener("keydown", e => { // keep focus on the two choices; a choice is required
        if (e.key !== "Tab") return;
        e.preventDefault();
        const next = (buttons.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        buttons[next].focus();
    });

    document.body.appendChild(picker);
    document.body.classList.add("lang-picker-open");
    buttons[0].focus();
}

document.addEventListener("DOMContentLoaded", () => {
    const saved = localStorage.getItem("siteLang");
    applyLang(saved || "bn");
    if (!saved) showLangPicker();
});
