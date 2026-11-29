// settings.js — choices made by parents/teachers, and where each child stopped watching.
// Everything is saved in this browser only (localStorage). Nothing is sent to a server.

const DEFAULT_SETTINGS = {
  maxQuality: "auto",   // "auto", "480" or "360" (data saver)
  subtitles: true,      // subtitles on when a video starts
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
  try { localStorage.setItem("ll-settings", JSON.stringify(settings)); } catch (e) {}
}

// Progress = { time: seconds watched, duration: video length }  (FR2: continue where you stopped)
function loadProgress(id) {
  try { return JSON.parse(localStorage.getItem("ll-progress-" + id)) || null; } catch (e) { return null; }
}

function saveProgress(id, time, duration) {
  try {
    if (time < 3 || time > duration - 3) localStorage.removeItem("ll-progress-" + id);   // not started, or finished
    else localStorage.setItem("ll-progress-" + id, JSON.stringify({ time: Math.floor(time), duration: duration }));
  } catch (e) {}
}
