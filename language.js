// Translate a key in the current language, for strings built in JS; fills {placeholders} from vars
function tr(key, vars = {}){
    const lang = localStorage.getItem("siteLang") || "bn";
    const text = translations[lang]?.[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (match, name) => vars[name] ?? match);
}

function switchLang(lang){
    localStorage.setItem("siteLang", lang);
    document.documentElement.lang = lang;

    document.querySelectorAll("[data-translate]").forEach(el => {
        let key = el.getAttribute("data-translate");
        el.innerHTML = translations[lang][key];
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

document.addEventListener("DOMContentLoaded", () => {

    let saved = localStorage.getItem("siteLang");

    if (!saved) {
        // Default first-time language = Bengali
        saved = "bn";
        localStorage.setItem("siteLang", "bn");
    }

    switchLang(saved);
});
