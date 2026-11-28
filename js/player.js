// player.js — plays one lesson with adaptive streaming and shows what happens inside.
//
// The big idea (from our MS1 report):
//   1. Each lesson is stored on the server in 3 compressed versions (720p, 480p, 360p).
//   2. Each version is cut into 4-second pieces ("segments").
//   3. While playing, the player measures how fast the pieces arrive (network speed)
//      and picks the version for the NEXT piece. Slow network -> smaller version.
//   The library hls.js does steps 2-3 for us. This file connects it to our page.

// ---------- 1. Which lesson? (from the address, e.g. watch.html?id=water-cycle) ----------
const lessonId = new URLSearchParams(location.search).get("id");
const lesson = LESSONS.find(l => l.id === lessonId) || LESSONS[0];
const settings = loadSettings();

document.getElementById("title").textContent = lesson.title;
document.title = "Little Lessons · " + lesson.title;
document.getElementById("back").href = "grade.html?grade=" + lesson.grade;
document.getElementById("back").textContent = "← Grade " + lesson.grade;

const $ = id => document.getElementById(id);
const video = $("video");
const sourceUrl = lessonFolder(lesson) + "master.m3u8";

// ---------- 2. Network simulator (for the demo) ----------
// It does not change the real internet. It makes each downloaded piece "arrive later",
// as if the connection were slower. hls.js sees the slow arrival and reacts like on a real slow network.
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
        onSuccess(response, stats, ctx, details) {
          if (!network.kbps) {                    // "Real network": no delay
            callbacks.onSuccess(response, stats, ctx, details);
            return;
          }
          const bytes = stats.loaded || (response.data && response.data.byteLength) || 0;
          const neededMs = (bytes * 8) / network.kbps;      // time this piece needs at the simulated speed
          const waitMs = Math.max(0, neededMs - (performance.now() - startedAt));
          self.throttleTimer = setTimeout(function () {
            stats.loading.end = performance.now();          // tell hls.js when the piece "arrived"
            callbacks.onSuccess(response, stats, ctx, details);
          }, waitMs);
        },
      });
      super.load(context, config, slowCallbacks);
    }
    abort() { clearTimeout(this.throttleTimer); super.abort(); }
    destroy() { clearTimeout(this.throttleTimer); super.destroy(); }
  };
}

function buildNetworkButtons() {
  const box = $("net-buttons");
  NETWORKS.forEach(function (n, i) {
    const b = document.createElement("button");
    b.className = "net-btn";
    b.innerHTML = n.name + "<small>" + n.note + "</small>";
    b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
    b.onclick = function () {
      network = n;
      box.querySelectorAll(".net-btn").forEach(x => x.setAttribute("aria-pressed", "false"));
      b.setAttribute("aria-pressed", "true");
      log("Network changed to: " + n.name + " (" + n.note + ")", "");
    };
    box.appendChild(b);
  });
}

// ---------- 3. Start the player ----------
let hls = null;
let levels = [];          // the 3 versions, from the master playlist
let shownLevel = -1;      // the version on screen now
const stats = { startClick: 0, startup: null, stalls: 0, stallStart: 0, stallTime: 0, switches: 0, bytes: 0, stalled: false };

function setupPlayer() {
  if (window.Hls && Hls.isSupported()) {
    hls = new Hls({
      fLoader: makeThrottledLoader(),  // download video pieces through our simulator
      autoStartLoad: false,            // we start loading ourselves, after choosing the first version
      maxBufferLength: 10,             // keep about 10 s ready ahead (so quality changes show quickly)
      maxMaxBufferLength: 20,
      abrEwmaFastVoD: 3,               // how quickly the speed measurement reacts...
      abrEwmaSlowVoD: 9,               // ...and how much it smooths, to avoid jumping up and down
    });
    hls.loadSource(sourceUrl);
    hls.attachMedia(video);

    // The master playlist is read: we now know the 3 versions
    hls.on(Hls.Events.MANIFEST_PARSED, function () {
      levels = hls.levels.map((l, i) => ({ index: i, height: l.height, bitrate: l.bitrate }));
      const lowest = levels.reduce((a, b) => (b.bitrate < a.bitrate ? b : a));
      hls.startLevel = lowest.index;   // NFR1: start with the smallest version, so the video starts fast
      applyQualityLimit();             // the limit set by parents/teachers
      buildLadder();
      log("Read the list of versions: " + levels.map(l => l.height + "p").join(", "), "");
      hls.startLoad();
    });

    // The player DECIDES to use another version for the next pieces
    hls.on(Hls.Events.LEVEL_SWITCHING, function (e, data) {
      const l = hls.levels[data.level];
      if (shownLevel === -1) return;
      const down = l.bitrate < hls.levels[shownLevel].bitrate;
      log((down ? "Network slower → next pieces in " : "Network faster → next pieces in ") + l.height + "p", down ? "down" : "up");
    });

    // A piece arrived from the server
    hls.on(Hls.Events.FRAG_LOADED, function (e, data) {
      const f = data.frag;
      const s = f.stats;
      stats.bytes += s.loaded;
      const seconds = (s.loading.end - s.loading.start) / 1000;
      log("Downloaded piece " + (f.sn + 1) + " · " + hls.levels[f.level].height + "p · " +
          Math.round(s.loaded / 1024) + " KB in " + seconds.toFixed(1) + " s", "seg");
    });

    // The piece now on screen comes from another version (what the child actually sees)
    hls.on(Hls.Events.FRAG_CHANGED, function (e, data) {
      if (data.frag.level !== shownLevel) {
        if (shownLevel !== -1) stats.switches++;
        shownLevel = data.frag.level;
        updateQualityView();
      }
    });

    hls.on(Hls.Events.ERROR, function (e, data) {
      if (data.fatal) log("Error: " + data.details, "stall");
    });
  } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
    // Some browsers (e.g. Safari on older iPhones) play HLS by themselves
    video.src = sourceUrl;
    log("This browser plays the stream by itself, so details are not shown.", "");
  } else {
    log("Sorry, this browser cannot play the video.", "stall");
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

// Parents/teachers can set a top quality (data saver)
function applyQualityLimit() {
  if (settings.maxQuality === "auto") { hls.autoLevelCapping = -1; return; }
  const max = Number(settings.maxQuality);
  const allowed = levels.filter(l => l.height <= max);
  if (allowed.length) {
    hls.autoLevelCapping = allowed.reduce((a, b) => (b.bitrate > a.bitrate ? b : a)).index;
    log("Grown-ups set a limit: up to " + max + "p", "");
  }
}

// ---------- 4. Buttons for children ----------
function togglePlay() {
  if (video.paused) {
    if (!stats.startClick) stats.startClick = performance.now();
    video.play();
  } else {
    video.pause();
  }
}
$("big-play").onclick = togglePlay;
$("play-btn").onclick = togglePlay;
video.onclick = togglePlay;

video.addEventListener("play", function () {
  $("play-btn").textContent = "⏸ Pause";
  $("big-play").hidden = true;
  $("resume").hidden = true;
});
video.addEventListener("pause", function () {
  $("play-btn").textContent = "▶ Play";
  $("big-play").hidden = false;
});

// Subtitles on/off
function setSubtitles(on) {
  const t = video.textTracks[0];
  if (t) t.mode = on ? "showing" : "hidden";
  $("cc-btn").setAttribute("aria-pressed", on ? "true" : "false");
}
$("cc-btn").onclick = function () {
  setSubtitles($("cc-btn").getAttribute("aria-pressed") !== "true");
};

// Full screen
$("fs-btn").onclick = function () {
  const p = $("player");
  if (document.fullscreenElement) document.exitFullscreen();
  else if (p.requestFullscreen) p.requestFullscreen();
  else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();   // iPhone
};

// Tap on the bar to jump
$("track").onclick = function (event) {
  const r = this.getBoundingClientRect();
  if (video.duration) video.currentTime = ((event.clientX - r.left) / r.width) * video.duration;
};

// Continue where you stopped (FR2)
const savedAt = loadProgress(lesson.id);
if (savedAt > 3) {
  $("resume").hidden = false;
  $("resume-text").textContent = "You stopped at " + clock(savedAt) + ".";
  $("resume-btn").onclick = function () {
    video.currentTime = savedAt;
    togglePlay();
  };
}

// ---------- 5. Measure what the child experiences ----------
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

// "waiting" = the video had to stop because the next piece has not arrived (a stall)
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
  if (video.duration) $("bar-played").style.width = (100 * video.currentTime / video.duration) + "%";
  if (video.currentTime > 3) saveProgress(lesson.id, video.currentTime);
});
video.addEventListener("loadedmetadata", function () {
  $("time-total").textContent = clock(video.duration);
  setSubtitles(settings.subtitles);
});
video.addEventListener("ended", function () {
  saveProgress(lesson.id, 0);
  log("The end. Well done!", "up");
});

// ---------- 6. The "How it works" panel ----------
$("panel").hidden = !settings.showPanel;

function buildLadder() {
  const box = $("ladder");
  const top = Math.max(...levels.map(l => l.bitrate));
  box.innerHTML = "";
  levels.slice().sort((a, b) => b.bitrate - a.bitrate).forEach(function (l) {
    const row = document.createElement("div");
    row.className = "rung";
    row.id = "rung-" + l.index;
    row.innerHTML = "<span>" + l.height + "p</span>" +
      '<div class="bar" style="width:' + Math.round(100 * l.bitrate / top) + '%"></div>' +
      "<span>" + kbit(l.bitrate) + "</span>";
    box.appendChild(row);
  });
}

function updateQualityView() {
  const l = hls.levels[shownLevel];
  $("badge").textContent = l.height + "p";
  $("s-quality").textContent = l.height + "p";
  $("s-bitrate").textContent = kbit(l.bitrate);
  document.querySelectorAll(".rung").forEach(r => r.classList.remove("active"));
  const rung = $("rung-" + shownLevel);
  if (rung) rung.classList.add("active");
  // Friendly note when we are on the smallest version because of the network
  const lowest = levels.reduce((a, b) => (b.bitrate < a.bitrate ? b : a)).index;
  $("note").hidden = !(shownLevel === lowest && settings.maxQuality !== "360" && levels.length > 1);
}

// Update the numbers twice a second, and draw the chart
const qualityHistory = [];
setInterval(function () {
  if (hls) {
    const bw = hls.bandwidthEstimate;
    $("s-bw").textContent = bw ? mbit(bw) : "—";
  }
  $("s-buffer").textContent = bufferAhead().toFixed(1) + " s";
  if (video.buffered.length && video.duration) {
    const end = video.buffered.end(video.buffered.length - 1);
    $("bar-buffered").style.width = (100 * end / video.duration) + "%";
  }
  $("s-startup").textContent = stats.startup === null ? "—" : stats.startup.toFixed(1) + " s";
  const stallNow = stats.stalled ? (performance.now() - stats.stallStart) / 1000 : 0;
  $("s-stalls").textContent = stats.stalls + " (" + (stats.stallTime + stallNow).toFixed(1) + " s)";
  $("s-switches").textContent = stats.switches;
  $("s-data").textContent = (stats.bytes / 1048576).toFixed(1) + " MB";

  if (!video.paused || stats.stalled) {
    qualityHistory.push({ height: shownLevel >= 0 && hls ? hls.levels[shownLevel].height : 0, stalled: stats.stalled });
    drawChart();
  }
}, 500);

function bufferAhead() {
  const t = video.currentTime;
  for (let i = 0; i < video.buffered.length; i++) {
    if (video.buffered.start(i) <= t + 0.2 && video.buffered.end(i) >= t) return video.buffered.end(i) - t;
  }
  return 0;
}

function drawChart() {
  const c = $("chart");
  const ctx = c.getContext("2d");
  const W = c.width, H = c.height, left = 60;
  ctx.clearRect(0, 0, W, H);
  const heights = levels.map(l => l.height).sort((a, b) => b - a);
  const y = h => 16 + (heights.indexOf(h) / Math.max(1, heights.length - 1)) * (H - 40);
  ctx.font = "bold 14px sans-serif";
  ctx.fillStyle = "#6b6f80";
  ctx.strokeStyle = "#ece3d3";
  heights.forEach(function (h) {
    ctx.fillText(h + "p", 8, y(h) + 5);
    ctx.beginPath(); ctx.moveTo(left, y(h)); ctx.lineTo(W - 10, y(h)); ctx.stroke();
  });
  const step = (W - left - 10) / Math.max(qualityHistory.length, 120);
  qualityHistory.forEach(function (p, i) {
    const x = left + i * step;
    if (p.stalled) {
      ctx.fillStyle = "#ff6b5b";
      ctx.fillRect(x, 8, Math.max(step, 2), H - 24);
    } else if (p.height) {
      ctx.fillStyle = "#4a90e2";
      ctx.fillRect(x, y(p.height) - 5, Math.max(step, 2), 10);
    }
  });
}

// ---------- 7. Small helpers ----------
function log(text, kind) {
  const line = document.createElement("div");
  line.className = kind;
  line.textContent = "[" + clock(video.currentTime || 0) + "] " + text;
  const box = $("log");
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}
function clock(s) {
  s = Math.floor(s || 0);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function kbit(bps) { return Math.round(bps / 1000) + " kbit/s"; }
function mbit(bps) { return (bps / 1e6).toFixed(1) + " Mbit/s"; }

buildNetworkButtons();
setupPlayer();
