// catalog.js — everything on our media server: subjects and lessons.
// To add a lesson: compress it with tools/encode.sh, then add one entry to LESSONS.

const SUBJECTS = [
  { id: "portuguese", name: "Portuguese",            icon: "📖", color: "#e8590c" },
  { id: "math",       name: "Math",                  icon: "🔢", color: "#1c7ed6" },
  { id: "env",        name: "Environmental Studies", icon: "🌱", color: "#2b8a3e" },
  { id: "english",    name: "English",               icon: "💬", color: "#ae3ec9" },
  { id: "arts",       name: "Arts",                  icon: "🎨", color: "#f08c00" },
  { id: "citizenship",name: "Citizenship",           icon: "🤝", color: "#0c8599" },
];

const LESSONS = [
  {
    id: "water-cycle",
    title: "Where does rain come from?",
    subject: "env", year: 3, length: "0:51",
    description: "Follow a drop of water from the sea to the sky and back again: evaporation, condensation, precipitation, and collection.",
    learn: ["The four steps of the water cycle", "Why clouds form", "Where rain water goes"],
    quiz: [
      { q: "What heats the water in the sea?", options: ["The moon", "The sun", "The wind"], answer: 1 },
      { q: "What do tiny drops of water in the sky make?", options: ["Clouds", "Rivers", "Rocks"], answer: 0 },
      { q: "What is it called when rain falls?", options: ["Evaporation", "Collection", "Precipitation"], answer: 2 },
    ],
  },
  {
    id: "counting-to-10",
    title: "Let's count to 10!",
    subject: "math", year: 1, length: "0:37",
    description: "Count apples from one to ten and learn the number words.",
    learn: ["Numbers from 1 to 10", "Number words", "Counting objects"],
    quiz: [
      { q: "What comes after 6?", options: ["5", "7", "9"], answer: 1 },
      { q: "How many apples are in ‘five apples’?", options: ["5", "3", "10"], answer: 0 },
      { q: "Which is the biggest number?", options: ["4", "8", "10"], answer: 2 },
    ],
  },
  {
    id: "fractions-halves",
    title: "Halves and quarters with pizza",
    subject: "math", year: 4, length: "0:37",
    description: "Share a pizza to understand one half, one quarter, and why two quarters make a half.",
    learn: ["What 1/2 and 1/4 mean", "Equal parts", "2/4 is the same as 1/2"],
    quiz: [
      { q: "A half is one of how many equal parts?", options: ["2", "3", "4"], answer: 0 },
      { q: "A quarter is one of how many equal parts?", options: ["2", "4", "8"], answer: 1 },
      { q: "Two quarters are the same as…", options: ["one whole", "one third", "one half"], answer: 2 },
    ],
  },
  {
    id: "animal-words",
    title: "Animal words: cat, dog, cow, duck, sheep",
    subject: "english", year: 3, length: "0:31",
    description: "Learn five animal names in English and the sounds they make.",
    learn: ["Five animal words", "How to spell them", "Animal sounds"],
    quiz: [
      { q: "Which animal says ‘moo’?", options: ["Cat", "Cow", "Duck"], answer: 1 },
      { q: "How do you spell the animal that says ‘woof’?", options: ["D-O-G", "C-A-T", "S-H-E-E-P"], answer: 0 },
      { q: "What does a duck say?", options: ["Baa", "Meow", "Quack"], answer: 2 },
    ],
  },
];

function subjectById(id) { return SUBJECTS.find(s => s.id === id); }
function lessonById(id) { return LESSONS.find(l => l.id === id); }
function lessonFolder(lesson) { return "media/" + lesson.id + "/"; }

// The year the child picked (saved in this browser). 0 = all years.
function loadYear() { try { return Number(localStorage.getItem("ll-year")) || 0; } catch (e) { return 0; } }
function saveYear(y) { try { localStorage.setItem("ll-year", String(y)); } catch (e) {} }
