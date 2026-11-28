// catalog.js — the list of everything on our media server.
// To add a lesson: encode it with tools/encode.sh, then add one line to LESSONS.

const GRADES = [
  { number: 1, color: "coral",  emoji: "🍎" },
  { number: 2, color: "sky",    emoji: "🐱" },
  { number: 3, color: "teal",   emoji: "🌧️" },
  { number: 4, color: "purple", emoji: "🍕" },
];

const SUBJECTS = [
  { name: "Math",    emoji: "➕" },
  { name: "English", emoji: "🔤" },
  { name: "Science", emoji: "🔬" },
];

const LESSONS = [
  { id: "counting-to-10",   title: "Counting to 10",    grade: 1, subject: "Math",    length: "0:37" },
  { id: "animal-words",     title: "Animal Words",      grade: 2, subject: "English", length: "0:31" },
  { id: "water-cycle",      title: "The Water Cycle",   grade: 3, subject: "Science", length: "0:51" },
  { id: "fractions-halves", title: "Halves and Quarters", grade: 4, subject: "Math",  length: "0:37" },
];

// Where the files of one lesson live on the server
function lessonFolder(lesson) {
  return "media/" + lesson.id + "/";
}
