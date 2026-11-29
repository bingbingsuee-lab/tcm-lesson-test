// player.js — the video player.
//
// How our adaptive streaming works (from our MS1 report):
//   1. Each lesson is stored on the server in 3 compressed versions: 720p, 480p, 360p
//      (H.264 video + AAC audio; the audio is the same in all 3).
//   2. Each version is cut into 4-second pieces ("segments"), and every piece starts with a key frame (I-frame).
//   3. While the video plays, the player measures how fast the pieces arrive (network speed)
//      and chooses the version for the NEXT piece. Slow network -> smaller version, so the video does not stop.
//   The open-source library hls.js does steps 2-3. This file connects it to our page.

// ---------- 1. Which lesson, which mode ----------
const params = new URLSearchParams(location.search);
const lesson = lessonById(params.get("id")) || LESSONS[0];
const DEMO = params.get("demo") === "1";        // demo mode: shows the network simulator
const settings = loadSettings();
const $ = id => document.getElementById(id);
const video = $("video");
const SOURCE = lessonFolder(lesson) + "master.m3u8";

let hls = null;
let levels = [];            // the 3 versions, read from master.m3u8
let shownLevel = -1;        // version on screen now
let decidedLevel = -1;      // version chosen for the next pieces
let qualityChoice = "auto"; // "auto" or a version number chosen in the menu
let loadingStarted = false;
let startAt = -1;           // where to start: -1 = beginning, or the "continue" position
const stats = { startClick: 0, startup: null, stalls: 0, stalled: false, stallStart: 0, stallTime: 0,
                switches: 0, bytes: 0, lastPiece: "—" };

// ---------- 2. Network simulator (demo mode only) ----------
// It does not change the real internet. It makes each downloaded piece "arrive later",
// as if the connection were slower. hls.js sees this and reacts as on a real slow network.
const NETWORKS = [
  { name: "Real network", kbps: 0,    note: "no limit" },
  { name: "Good Wi-Fi",   kbps: 6000, note: "6 Mbit/s" },
  { name: "School Wi-Fi", kbps: 2000, note: "2 Mbit/s" },
  { name: "Weak mobile",  kbps: 800,  note: "0.8 Mbit/s" },
  { name: "Very weak",    kbps: 350,  note: "0.35 Mbit/s" },
];
let network = NETWORKS[0];

function makeThrottledLoader() {
  const BaseLoader = Hls.DefaultConfig.loader;   // the normal downloader of hls.js
  return class ThrottledLoader extends BaseLoader {
    load(context, config, callbacks) {
      const startedAt = performance.now();
      const self = this;
      const slowCallbacks = Object.assign({}, callbacks, {
        onSuccess(response, st, ctx, details) {
          if (!network.kbps) { callbacks.onSuccess(response, st, ctx, details); return; }
          const bytes = st.loaded || (response.data && response.data.byteLength) || 0;
          const neededMs = (bytes * 8) / network.kbps;             // time this piece needs at the simulated speed
          const waitMs = Math.max(0, neededMs - (performance.now() - startedAt));
          self.throttleTimer = setTimeout(function () {
            st.loading.end = performance.now();                    // tell hls.js when the piece "arrived"
            callbacks.onSuccess(response, st, ctx, details);
          }, waitMs);
        },
      });
      super.load(context, config, slowCallbacks);
    }
    abort() { clearTimeout(this.throttleTimer); super.abort(); }
    destroy() { clearTimeout(this.throttleTimer); super.destroy(); }
  };
}

function buildDemoPanel() {
  $("demo").hidden = false;
  NETWORKS.forEach(function (n, i) {
    const b = document.createElement("button");
    b.className = "net-btn";
    b.innerHTML = n.name + "<small>" + n.note + "</small>";
    b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
    b.onclick = function () {
      network = n;
      document.querySelectorAll(".net-btn").forEach(x => x.setAttribute("aria-pressed", "false"));
      b.setAttribute("aria-pressed", "true");
      log("Network changed to " + n.name + " (" + n.note + ")", "");
    };
    $("net-buttons").appendChild(b);
  });
}

// ---------- 3. Start the player ----------
function setupPlayer() {
  if (window.Hls && Hls.isSupported()) {
    hls = new Hls({
      fLoader: DEMO ? makeThrottledLoader() : Hls.DefaultConfig.loader,
      autoStartLoad: false,      // download nothing until the child presses Play
      maxBufferLength: 10,       // keep about 10 s of video ready ahead
      maxMaxBufferLength: 10,
    });
    hls.loadSource(SOURCE);
    hls.attachMedia(video);

    // master.m3u8 is read: now we know the 3 versions
    hls.on(Hls.Events.MANIFEST_PARSED, function () {
      levels = hls.levels.map((l, i) => ({ index: i, height: l.height, bitrate: l.bitrate }));
      hls.startLevel = lowestLevel();     // NFR1: start with the smallest version, so the video starts fast
      applyQualityLimit();                // limit set by parents/teachers (data saver)
      log("Versions on the server: " + levels.map(l => l.height + "p").join(", "), "");
      if (loadingStarted) hls.startLoad(startAt);
    });

    // The player DECIDES which version to use for the next pieces
    hls.on(Hls.Events.LEVEL_SWITCHING, function (e, data) {
      const l = hls.levels[data.level];
      if (decidedLevel === -1) log("Start with the smallest version: " + l.height + "p", "");
      else if (l.bitrate < hls.levels[decidedLevel].bitrate) log("Network slower → next pieces in " + l.height + "p", "down");
      else log("Network faster → next pieces in " + l.height + "p", "up");
      decidedLevel = data.level;
    });

    // A piece arrived from the server
    hls.on(Hls.Events.FRAG_LOADED, function (e, data) {
      const s = data.frag.stats;
      const seconds = (s.loading.end - s.loading.start) / 1000;
      stats.bytes += s.loaded;
      stats.lastPiece = Math.round(s.loaded / 1024) + " KB in " + seconds.toFixed(2) + " s";
      log("Piece " + (data.frag.sn + 1) + " · " + hls.levels[data.frag.level].height + "p · " + stats.lastPiece, "seg");
    });

    // The piece now on screen comes from another version (what the child actually sees)
    hls.on(Hls.Events.FRAG_CHANGED, function (e, data) {
      if (data.frag.level === shownLevel) return;
      const before = shownLevel;
      if (before !== -1) stats.switches++;
      shownLevel = data.frag.level;
      updateQualityLabels();
      // Friendly message when the network pushed us down to the smallest version
      if (before !== -1 && shownLevel === lowestLevel() && qualityChoice === "auto" && settings.maxQuality !== "360") {
        showToast("🐢 Slow internet: the picture is simpler now, but you can still hear everything.");
      }
    });

    hls.on(Hls.Events.ERROR, function (e, data) {
      if (data.fatal) { log("Error: " + data.details, "stall"); showToast("Sorry, the video could not load. Please try again."); }
    });
  } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
    video.src = SOURCE;     // some browsers (e.g. Safari on older iPhones) play HLS by themselves
  }

  // Subtitles (NFR2)
  const track = document.createElement("track");
  track.kind = "subtitles";
  track.src = lessonFolder(lesson) + "subtitles.vtt";
  track.srclang = "en";
  track.label = "English";
  video.appendChild(track);
  setSubtitles(settings.subtitles);
}

function lowestLevel() {
  return levels.reduce((a, b) => (b.bitrate < a.bitrate ? b : a)).index;
}

function startLoading(position) {
  if (!hls || loadingStarted) return;
  loadingStarted = true;
  startAt = position;
  if (levels.length) hls.startLoad(position);   // if master.m3u8 is not read yet, MANIFEST_PARSED starts it
}

// Parents/teachers can set a top quality (data saver)
function applyQualityLimit() {
  if (settings.maxQuality === "auto") { hls.autoLevelCapping = -1; return; }
  const allowed = levels.filter(l => l.height <= Number(settings.maxQuality));
  if (allowed.length) {
    hls.autoLevelCapping = allowed.reduce((a, b) => (b.bitrate > a.bitrate ? b : a)).index;
    log("Grown-ups' limit: up to " + settings.maxQuality + "p", "");
  }
}

// ---------- 4. Control bar ----------
function togglePlay() {
  if (video.paused) {
    if (!stats.startClick) stats.startClick = performance.now();
    const saved = loadProgress(lesson.id);
    if (!loadingStarted && saved) {                    // FR2: continue where you stopped
      startLoading(saved.time);
      if (!hls) video.currentTime = saved.time;
      showToast("Continuing from " + clock(saved.time) + ' <button id="restart">Start over</button>');
      const r = $("restart");
      if (r) r.onclick = function () { video.currentTime = 0; hideToast(); };
    } else {
      startLoading(-1);
    }
    video.play();
  } else {
    video.pause();
  }
}

$("big-play").onclick = togglePlay;
$("play-btn").onclick = togglePlay;
video.onclick = function () { if ($("menu").hidden) togglePlay(); else $("menu").hidden = true; };
$("back-btn").onclick = function () { video.currentTime = Math.max(0, video.currentTime - 10); };
$("fwd-btn").onclick = function () { if (video.duration) video.currentTime = Math.min(video.duration - 0.5, video.currentTime + 10); };
$("mute-btn").onclick = function () {
  video.muted = !video.muted;
  $("mute-btn").textContent = video.muted ? "🔇" : "🔊";
};
$("cc-btn").onclick = function () { setSubtitles($("cc-btn").getAttribute("aria-pressed") !== "true"); };
$("fs-btn").onclick = function () {
  const p = $("player");
  if (document.fullscreenElement) document.exitFullscreen();
  else if (p.requestFullscreen) p.requestFullscreen();
  else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();   // iPhone
};
$("track").onclick = function (event) {
  const r = this.getBoundingClientRect();
  if (video.duration) video.currentTime = ((event.clientX - r.left) / r.width) * video.duration;
};

// Keyboard: space = play/pause, arrows = 10 s, c = subtitles, f = full screen
document.addEventListener("keydown", function (e) {
  if (e.target.tagName === "INPUT") return;
  if (e.key === " " || e.key === "k") { e.preventDefault(); togglePlay(); }
  else if (e.key === "ArrowLeft") $("back-btn").click();
  else if (e.key === "ArrowRight") $("fwd-btn").click();
  else if (e.key === "c") $("cc-btn").click();
  else if (e.key === "f") $("fs-btn").click();
});

video.addEventListener("play", function () {
  $("play-btn").textContent = "❚❚";
  $("big-play").hidden = true;
});
video.addEventListener("pause", function () {
  $("play-btn").textContent = "▶";
  $("player").classList.remove("idle");
});

// Hide the control bar while watching; show it again when the mouse moves
let idleTimer = null;
$("player").addEventListener("mousemove", function () {
  $("player").classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(function () { if (!video.paused && $("menu").hidden) $("player").classList.add("idle"); }, 2500);
});

function setSubtitles(on) {
  const t = video.textTracks[0];
  if (t) t.mode = on ? "showing" : "hidden";
  $("cc-btn").setAttribute("aria-pressed", on ? "true" : "false");
  if (!$("menu").hidden) buildMenu("main");
}

// ---------- 5. Settings menu (gear): quality, speed, subtitles, stats ----------
$("gear-btn").onclick = function () {
  const menu = $("menu");
  menu.hidden = !menu.hidden;
  if (!menu.hidden) buildMenu("main");
};

function buildMenu(page) {
  const menu = $("menu");
  menu.innerHTML = "";
  const add = function (label, value, onclick, cls) {
    const b = document.createElement("button");
    b.className = "menu-item " + (cls || "");
    b.innerHTML = "<span>" + label + "</span><span class='menu-value'>" + (value || "") + "</span>";
    b.onclick = onclick;
    menu.appendChild(b);
  };
  if (page === "main") {
    add("Quality", qualityLabel() + " ›", () => buildMenu("quality"));
    add("Speed", (video.playbackRate === 1 ? "Normal" : video.playbackRate + "×") + " ›", () => buildMenu("speed"));
    add("Subtitles", $("cc-btn").getAttribute("aria-pressed") === "true" ? "On" : "Off",
        () => setSubtitles($("cc-btn").getAttribute("aria-pressed") !== "true"));
    add("Stats for nerds", "", () => { $("stats").hidden = false; menu.hidden = true; });
  } else if (page === "quality") {
    add("‹ Quality", "", () => buildMenu("main"), "menu-back");
    add((qualityChoice === "auto" ? "✓ " : "") + "Auto", shownLevel >= 0 ? hls.levels[shownLevel].height + "p" : "", () => setQuality("auto"));
    levels.slice().sort((a, b) => b.height - a.height).forEach(function (l) {
      const blocked = hls.autoLevelCapping !== -1 && l.bitrate > hls.levels[hls.autoLevelCapping].bitrate;
      add((qualityChoice === l.index ? "✓ " : "") + l.height + "p", blocked ? "limited by grown-ups" : "",
          blocked ? null : () => setQuality(l.index), blocked ? "disabled" : "");
    });
  } else if (page === "speed") {
    add("‹ Speed", "", () => buildMenu("main"), "menu-back");
    [0.5, 0.75, 1, 1.25, 1.5].forEach(function (r) {
      add((video.playbackRate === r ? "✓ " : "") + (r === 1 ? "Normal" : r + "×"), "", () => { video.playbackRate = r; buildMenu("speed"); });
    });
  }
}

function setQuality(choice) {
  qualityChoice = choice;
  if (hls) hls.currentLevel = choice === "auto" ? -1 : choice;   // -1 = automatic (adaptive)
  log(choice === "auto" ? "Quality set to Auto" : "Quality fixed by the user: " + hls.levels[choice].height + "p", "");
  buildMenu("quality");
}

function qualityLabel() {
  const now = shownLevel >= 0 && hls ? hls.levels[shownLevel].height + "p" : "";
  return qualityChoice === "auto" ? "Auto" + (now ? " (" + now + ")" : "") : now;
}

function updateQualityLabels() {
  const h = hls.levels[shownLevel].height;
  $("hd-badge").textContent = h >= 720 ? "HD" : h + "p";
  if (!$("menu").hidden) buildMenu("main");
}

// ---------- 6. Measure what the child experiences ----------
video.addEventListener("playing", function () {
  $("spinner").hidden = true;
  if (stats.startup === null && stats.startClick) {
    stats.startup = (performance.now() - stats.startClick) / 1000;
    log("Video started after " + stats.startup.toFixed(1) + " s", "up");
  }
  if (stats.stalled) {
    stats.stalled = false;
    stats.stallTime += (performance.now() - stats.stallStart) / 1000;
    log("Playing again", "up");
  }
});

// "waiting" = the next piece has not arrived yet, so the video must stop (a stall)
video.addEventListener("waiting", function () {
  $("spinner").hidden = false;
  if (stats.startup !== null && !video.seeking && !stats.stalled) {
    stats.stalled = true;
    stats.stalls++;
    stats.stallStart = performance.now();
    log("Stall: waiting for the next piece…", "stall");
  }
});

video.addEventListener("timeupdate", function () {
  $("time-now").textContent = clock(video.currentTime);
  if (video.duration) {
    $("bar-played").style.width = (100 * video.currentTime / video.duration) + "%";
    saveProgress(lesson.id, video.currentTime, video.duration);
  }
});
video.addEventListener("loadedmetadata", function () {
  $("time-total").textContent = clock(video.duration);
  setSubtitles(settings.subtitles);
});
video.addEventListener("ended", function () {
  saveProgress(lesson.id, 0, video.duration || 0);
  $("quiz").scrollIntoView({ behavior: "smooth" });
});

// ---------- 7. Stats for nerds ----------
$("stats-close").onclick = function () { $("stats").hidden = true; };
const timeline = [];

setInterval(function () {
  const buffer = bufferAhead();
  if (video.buffered.length && video.duration) {
    $("bar-buffered").style.width = (100 * video.buffered.end(video.buffered.length - 1) / video.duration) + "%";
  }
  if (!video.paused || stats.stalled) {
    timeline.push({ level: shownLevel, buffer: buffer, stalled: stats.stalled });
    if (timeline.length > 120) timeline.shift();
  }
  if (!$("stats").hidden) drawStats(buffer);
}, 500);

function drawStats(buffer) {
  const l = hls && shownLevel >= 0 ? hls.levels[shownLevel] : null;
  const q = video.getVideoPlaybackQuality ? video.getVideoPlaybackQuality() : null;
  const stallNow = stats.stalled ? (performance.now() - stats.stallStart) / 1000 : 0;
  const rows = [
    ["Lesson", lesson.id],
    ["Quality", l ? l.height + "p (" + l.width + "×" + l.height + ")" + (qualityChoice === "auto" ? " · auto" : " · fixed") : "—"],
    ["Versions", levels.map(x => x.height + "p").join(" / ") || "—"],
    ["Codecs", l ? codecName(l.videoCodec) + " + " + codecName(l.audioCodec) : "—"],
    ["Bitrate", l ? Math.round(l.bitrate / 1000) + " kbit/s (picture + sound)" : "—"],
    ["Connection speed", hls && hls.bandwidthEstimate ? (hls.bandwidthEstimate / 1e6).toFixed(1) + " Mbit/s" : "—"],
    ["Buffer health", buffer.toFixed(1) + " s"],
    ["Last piece", stats.lastPiece],
    ["Pieces", "4 s each · key frame every 2 s"],
    ["Start-up time", stats.startup === null ? "—" : stats.startup.toFixed(1) + " s"],
    ["Stalls", stats.stalls + " (" + (stats.stallTime + stallNow).toFixed(1) + " s)"],
    ["Quality switches", stats.switches],
    ["Data used", (stats.bytes / 1048576).toFixed(1) + " MB"],
    ["Dropped frames", q ? q.droppedVideoFrames + " / " + q.totalVideoFrames : "—"],
  ];
  $("stats-table").innerHTML = rows.map(r => "<tr><th>" + r[0] + "</th><td>" + r[1] + "</td></tr>").join("");

  // Small chart: quality (blue), buffer (green), stalls (red)
  const c = $("stats-chart"), ctx = c.getContext("2d"), W = c.width, H = c.height;
  ctx.clearRect(0, 0, W, H);
  const step = W / 120;
  const heights = levels.map(x => x.height).sort((a, b) => a - b);
  timeline.forEach(function (p, i) {
    const x = i * step;
    if (p.stalled) { ctx.fillStyle = "#ff6b6b"; ctx.fillRect(x, 0, step, H); return; }
    ctx.fillStyle = "#51cf66";
    const bh = Math.min(p.buffer, 12) / 12 * (H - 4);
    ctx.fillRect(x, H - bh, step * 0.5, bh);
    if (p.level >= 0 && hls) {
      const rank = heights.indexOf(hls.levels[p.level].height);
      ctx.fillStyle = "#4dabf7";
      ctx.fillRect(x, H - 8 - rank * (H - 16) / Math.max(1, heights.length - 1) - 3, step, 4);
    }
  });
}

function codecName(code) {
  if (!code) return "?";
  if (code.startsWith("avc1.42")) return "H.264 Baseline";
  if (code.startsWith("avc1.4d")) return "H.264 Main";
  if (code.startsWith("avc1.64")) return "H.264 High";
  if (code.startsWith("avc1")) return "H.264";
  if (code === "mp4a.40.2") return "AAC-LC";
  if (code.startsWith("mp4a")) return "AAC";
  return code;
}

function bufferAhead() {
  const t = video.currentTime;
  for (let i = 0; i < video.buffered.length; i++) {
    if (video.buffered.start(i) <= t + 0.2 && video.buffered.end(i) >= t) return video.buffered.end(i) - t;
  }
  return 0;
}

// ---------- 8. Small helpers ----------
let toastTimer = null;
function showToast(html) {
  $("toast").innerHTML = html;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 6000);
}
function hideToast() { $("toast").hidden = true; }

function log(text, kind) {
  if (!DEMO) return;
  const line = document.createElement("div");
  line.className = kind;
  line.textContent = "[" + clock(video.currentTime || 0) + "] " + text;
  $("log").appendChild(line);
  $("log").scrollTop = $("log").scrollHeight;
}
function clock(s) {
  s = Math.floor(s || 0);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

if (DEMO) buildDemoPanel();
setupPlayer();
