// ------------------------------
// GLOBALS
// ------------------------------
let deferredPrompt = null;

// ------------------------------
// Detect installation mode
// ------------------------------
function isPwaInstalled() {
    return (
        window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true || // iOS
        localStorage.getItem("pwaInstalled") === "yes"
    );
}

// ------------------------------
// Hide or show install button
// ------------------------------
function updateInstallButton() {
    const installBtn = document.getElementById("installBtn");
    if (!installBtn) return; // No button on this page

    if (isPwaInstalled()) {
        installBtn.style.display = "none";
    }
}

// ------------------------------
// Handle beforeinstallprompt
// ------------------------------
// The browser fires this only when the app is NOT installed, so a saved
// "installed" flag here means the user uninstalled it: clear the flag.
window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    trackOncePerVisit("pwa_prompt_available");

    if (localStorage.getItem("pwaInstalled") === "yes") {
        localStorage.removeItem("pwaInstalled");
        trackEvent("pwa_uninstalled"); // was installed, now offered again
    }

    const installBtn = document.getElementById("installBtn");
    if (installBtn) installBtn.style.display = "inline-flex"; // matches .install-btn, keeps icon and text aligned
});

// ------------------------------
// Handle user clicking install button
// ------------------------------
async function installPwa() {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const result = await deferredPrompt.userChoice;
    trackEvent("pwa_install_click", result.outcome); // accepted | dismissed

    if (result.outcome === "accepted") {
        localStorage.setItem("pwaInstalled", "yes");
    }
    deferredPrompt = null;

    updateInstallButton();
}

// ------------------------------
// Handle install event
// ------------------------------
window.addEventListener("appinstalled", () => {
    trackEvent("pwa_installed");
    localStorage.setItem("pwaInstalled", "yes");
    updateInstallButton();
});

// ------------------------------
// Reload once when an updated service worker takes over,
// so the page never runs a mix of old and new files.
// Skipped on the very first install (nothing stale to replace).
// ------------------------------
if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloading) return;
        reloading = true;
        window.location.reload();
    });
}

// ------------------------------
// Initialize on page load
// ------------------------------
window.addEventListener("DOMContentLoaded", () => {
    updateInstallButton();
});
