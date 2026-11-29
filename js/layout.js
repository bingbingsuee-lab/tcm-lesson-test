// layout.js — parts that every page shares: the top bar, the footer, and the video card.

function renderHeader() {
  const year = loadYear();
  const header = document.createElement("header");
  header.className = "topbar";
  header.innerHTML =
    '<a class="logo" href="index.html"><span class="logo-mark">▶</span><span>Little Lessons</span></a>' +
    '<form class="search" action="search.html" role="search">' +
      '<input name="q" type="search" placeholder="Search videos…" aria-label="Search videos">' +
    '</form>' +
    '<nav class="years" aria-label="Choose your year">' +
      [0, 1, 2, 3, 4].map(y =>
        '<button data-year="' + y + '" aria-pressed="' + (y === year) + '">' + (y === 0 ? "All" : "Year " + y) + '</button>'
      ).join("") +
    '</nav>' +
    '<a class="grownups" href="grown-ups.html">For grown-ups</a>';
  document.body.prepend(header);

  // Changing the year saves it and reloads the page with the new filter
  header.querySelectorAll("[data-year]").forEach(function (b) {
    b.onclick = function () { saveYear(Number(b.dataset.year)); location.reload(); };
  });
  const q = new URLSearchParams(location.search).get("q");
  if (q) header.querySelector("input").value = q;
}

function renderFooter() {
  const footer = document.createElement("footer");
  footer.innerHTML = "Little Lessons · student prototype · placeholder videos";
  document.body.appendChild(footer);
}

// One video card: picture, length, title, subject and year, and a progress bar if started
function lessonCard(lesson) {
  const subject = subjectById(lesson.subject);
  const progress = loadProgress(lesson.id);
  const a = document.createElement("a");
  a.className = "card";
  a.href = "watch.html?id=" + lesson.id;
  a.innerHTML =
    '<div class="thumb">' +
      '<img src="' + lessonFolder(lesson) + 'thumb.jpg" alt="" loading="lazy">' +
      '<span class="length">' + lesson.length + '</span>' +
      (progress ? '<span class="progress"><span style="width:' + Math.round(100 * progress.time / progress.duration) + '%"></span></span>' : '') +
    '</div>' +
    '<div class="card-body">' +
      '<div class="card-title">' + lesson.title + '</div>' +
      '<div class="card-meta"><span class="dot" style="background:' + subject.color + '"></span>' +
        subject.name + ' · Year ' + lesson.year + '</div>' +
    '</div>';
  return a;
}

// Lessons for the year the child picked (all years if none)
function lessonsForYear() {
  const year = loadYear();
  return LESSONS.filter(l => year === 0 || l.year === year);
}
