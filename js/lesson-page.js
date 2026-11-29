// lesson-page.js — everything on the watch page around the player:
// title, subject and year, description, "you will learn", the quiz, and "Up next".

renderHeader();
renderFooter();

(function () {
  const subject = subjectById(lesson.subject);
  document.title = lesson.title + " · Little Lessons";
  $("title").textContent = lesson.title;
  $("meta").innerHTML =
    '<a class="tag" style="background:' + subject.color + '" href="subject.html?s=' + subject.id + '">' + subject.icon + " " + subject.name + "</a>" +
    '<span class="tag light">Year ' + lesson.year + "</span>" +
    '<span class="tag light">⏱ ' + lesson.length + "</span>";
  $("description").textContent = lesson.description;
  $("learn").innerHTML = lesson.learn.map(x => "<li>" + x + "</li>").join("");

  // Quiz: tap an answer, see right away if it is correct
  let correct = 0, answered = 0;
  lesson.quiz.forEach(function (item, qi) {
    const box = document.createElement("div");
    box.className = "question";
    box.innerHTML = "<p><strong>" + (qi + 1) + ".</strong> " + item.q + "</p>";
    const options = document.createElement("div");
    options.className = "options";
    item.options.forEach(function (text, oi) {
      const b = document.createElement("button");
      b.textContent = text;
      b.onclick = function () {
        if (box.dataset.done) return;
        box.dataset.done = "1";
        answered++;
        if (oi === item.answer) { correct++; b.classList.add("right"); }
        else { b.classList.add("wrong"); options.children[item.answer].classList.add("right"); }
        if (answered === lesson.quiz.length) {
          $("quiz-score").textContent = correct === lesson.quiz.length
            ? "🌟 " + correct + " / " + correct + " — Amazing!"
            : "You got " + correct + " / " + lesson.quiz.length + ". Watch again and try once more!";
        }
      };
      options.appendChild(b);
    });
    box.appendChild(options);
    $("quiz-questions").appendChild(box);
  });

  // Up next: other lessons, same subject first
  const others = LESSONS.filter(l => l.id !== lesson.id)
    .sort((a, b) => (b.subject === lesson.subject) - (a.subject === lesson.subject));
  others.forEach(function (l) {
    const card = lessonCard(l);
    card.classList.add("card-small");
    if (DEMO) card.href += "&demo=1";
    $("next-list").appendChild(card);
  });
})();
