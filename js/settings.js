// settings.js — the choices parents and teachers make on the Grown-ups page.
// They are saved in this browser only (localStorage), nothing is sent anywhere.

const DEFAULT_SETTINGS = {
  maxQuality: "auto",   // "auto", "480", or "360" (data saver)
  subtitles: true,      // subtitles on when a video starts
  showPanel: true,      // show the "How it works" panel under the video
};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("ll-settings") || "{}");
    return Object.assign({}, DEFAULT_SETTINGS, saved);
  } catch (e) {
    return Object.assign({}, DEFAULT_SETTINGS);
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem("ll-settings", JSON.stringify(settings));
  } catch (e) { /* storage blocked: settings last until the page closes */ }
}

// Remember where a child stopped watching, so the video can continue there (FR2)
function loadProgress(id) {
  try { return parseFloat(localStorage.getItem("ll-progress-" + id)) || 0; } catch (e) { return 0; }
}

function saveProgress(id, seconds) {
  try { localStorage.setItem("ll-progress-" + id, String(Math.floor(seconds))); } catch (e) {}
}
