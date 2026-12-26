(() => {
  const BEST_KEY = "terfens_quiz_best_v1";
  const LETTERS = ["A", "B", "C", "D"];

  const QUESTIONS = [
    {
      category: "Geschichte",
      question: "Unter welchem Namen wird Terfens zwischen 1085 und 1097 erstmals urkundlich erwähnt?",
      options: ["Teruanes", "Tervanna", "Inntalhof", "Vompberg"],
      answer: 0,
      explanation: "Die erste urkundliche Erwähnung aus dem späten 11. Jahrhundert lautet „Teruanes“."
    },
    {
      category: "Wappen",
      question: "Was zeigt das Terfener Gemeindewappen auf rotem Schild?",
      options: ["Drei silberne Tannen", "Fünf goldene Eicheln", "Zwei weiße Wellen", "Einen schwarzen Adler"],
      answer: 1,
      explanation: "Das 1975 verliehene Wappen zeigt fünf paarweise angeordnete goldene Eicheln auf rotem Schild – als Erinnerung an den einstigen Eichenhain („Eichat“)."
    },
    {
      category: "Geografie",
      question: "In welchem Tiroler Bezirk liegt die Gemeinde Terfens?",
      options: ["Innsbruck-Land", "Kufstein", "Schwaz", "Imst"],
      answer: 2,
      explanation: "Terfens (PLZ 6123) liegt im Bezirk Schwaz auf der sonnigen Mittelgebirgsterrasse am Nordufer des Inns."
    },
    {
      category: "Seehöhe",
      question: "Auf welcher Seehöhe liegt der Ortskern von Terfens Dorf?",
      options: ["420 m ü. A.", "591 m ü. A.", "820 m ü. A.", "1.045 m ü. A."],
      answer: 1,
      explanation: "Terfens Dorf liegt auf rund 591 m ü. A.; höher gelegene Weiler wie Umlberg erreichen rund 820 m ü. A."
    },
    {
      category: "Ortsteile",
      question: "Welcher ist der größte Ortsteil der Gemeinde Terfens?",
      options: ["Umlberg", "Vomperbach", "Eggen", "Schlögelsbach"],
      answer: 1,
      explanation: "Vomperbach ist der bevölkerungsreichste Ortsteil von Terfens und Ausgangspunkt des Planetenlehrpfads."
    },
    {
      category: "Kultur & Glaube",
      question: "Welches bekannte Ausflugs- und Pilgerziel liegt am Lärchenwald oberhalb von Terfens?",
      options: ["Stift Stams", "Wallfahrtskirche Maria Larch", "Burg Freundsberg", "Schloss Ambras"],
      answer: 1,
      explanation: "Die barocke Wallfahrtskirche Maria Larch mit ihrem historischen Gnadenbrunnen zieht seit dem 17. Jahrhundert Besucher an."
    },
    {
      category: "Natur & Freizeit",
      question: "Wie groß ist der Naturbadesee Weißlahn im Talboden von Terfens ungefähr?",
      options: ["0,8 Hektar", "4,4 Hektar", "18 Hektar", "45 Hektar"],
      answer: 1,
      explanation: "Der Badesee Weißlahn misst rund 4,4 Hektar und bietet Liegewiesen sowie direkten Anschluss an den Innradweg."
    },
    {
      category: "Gebirge",
      question: "Welches Gebirgsmassiv erhebt sich nördlich von Terfens mit dem bekannten Vomper Loch?",
      options: ["Zillertaler Alpen", "Ötztaler Alpen", "Karwendelgebirge", "Kaisergebirge"],
      answer: 2,
      explanation: "Das Vomper Loch ist das längste Tal des Karwendels und als „Grand Canyon Tirols“ bekannt."
    },
    {
      category: "Kirchen",
      question: "Wem ist die katholische Pfarrkirche in Terfens Dorf geweiht?",
      options: ["Hl. Juliana", "Hl. Nikolaus", "Hl. Jakobus", "Hl. Martin"],
      answer: 0,
      explanation: "Die Pfarrkirche in Terfens Dorf ist der heiligen Juliana geweiht."
    },
    {
      category: "Sehenswürdigkeit",
      question: "Wofür ist das 2012 eröffnete „Haus steht Kopf“ in Terfens berühmt?",
      options: ["Es steht auf einer Insel", "Es ist komplett auf dem Dach gebaut", "Es ist ein Eisenbahnmuseum", "Es besitzt den höchsten Turm Tirols"],
      answer: 1,
      explanation: "Im „Haus steht Kopf“ steht tatsächlich alles auf dem Kopf – inklusive Einrichtung."
    },
    {
      category: "Fläche",
      question: "Wie groß ist die gesamte Gemeindefläche von Terfens?",
      options: ["4,8 km²", "15,22 km²", "38,5 km²", "72,1 km²"],
      answer: 1,
      explanation: "Terfens umfasst eine Fläche von rund 15,22 km²."
    },
    {
      category: "Mobilität",
      question: "Welche zwei S-Bahn-Haltestellen erschließen Terfens?",
      options: [
        "Terfens-Weer und Pill-Vomperbach",
        "Terfens-Nord und Maria Larch",
        "Umlberg und Weißlahn",
        "Schwaz-West und Fritzens"
      ],
      answer: 0,
      explanation: "Über Terfens-Weer im Westen und Pill-Vomperbach im Osten ist die Gemeinde optimal im Halbstundentakt an Innsbruck und Schwaz angebunden."
    },
    {
      category: "Wanderziel",
      question: "Welcher sonnige Bergweiler liegt auf rund 820 m Höhe und dient als Startpunkt Richtung Ganalm?",
      options: ["Neu-Terfens", "Forchat", "Umlberg", "Weißlahn"],
      answer: 2,
      explanation: "Von Umlberg bietet sich ein weiter Blick ins Inntal und ein guter Ausgangspunkt Richtung Ganalm."
    },
    {
      category: "Lehrpfad",
      question: "Welcher Themenweg startet im Ortsteil Vomperbach?",
      options: ["Kräuterpfad", "Planetenlehrpfad", "Gletscherpfad", "Salzweg"],
      answer: 1,
      explanation: "Der Planetenlehrpfad startet in Vomperbach und vermittelt anschaulich die Dimensionen unseres Sonnensystems."
    },
    {
      category: "Postleitzahl",
      question: "Welche Postleitzahl hat die Gemeinde Terfens?",
      options: ["6112", "6123", "6130", "6142"],
      answer: 1,
      explanation: "Terfens trägt die Postleitzahl 6123."
    },
    {
      category: "Brauchtum",
      question: "Welcher traditionelle Tiroler Frühlingsbrauch wird in Terfens rund um den 23. April mit großen Kuhglocken gefeiert?",
      options: ["Grasausläuten", "Törggelen", "Almabtrieb", "Krampuslauf"],
      answer: 0,
      explanation: "Beim Grasausläuten ziehen Jugendliche mit großen Kuhglocken durch das Dorf, um den Winter zu verabschieden."
    },
    {
      category: "Tiroler Brauchtum",
      question: "An welchem Sonntag leuchten traditionell die berühmten Tiroler Bergfeuer über dem Inntal?",
      options: ["Palmsonntag", "Herz-Jesu-Sonntag", "Erntedanksonntag", "1. Adventsonntag"],
      answer: 1,
      explanation: "Am Herz-Jesu-Sonntag (3. Sonntag nach Pfingsten) erhellen Bergfeuer die Hänge rund um Karwendel und Kellerjoch."
    },
    {
      category: "Almwelt",
      question: "Auf welcher Seehöhe liegt die beliebte Ganalm oberhalb von Terfens ungefähr?",
      options: ["760 m ü. A.", "1.190 m ü. A.", "1.850 m ü. A.", "2.340 m ü. A."],
      answer: 1,
      explanation: "Die Ganalm liegt auf rund 1.190 m ü. A. am Eingang ins wilde Vomper Loch."
    },
    {
      category: "Panorama",
      question: "Welche markanten Gipfel liegen südlich gegenüber von Terfens in den Tuxer Alpen?",
      options: ["Kellerjoch & Gilfert", "Zugspitze & Ehrwalder Sonnenspitze", "Großglockner & Hochkönig", "Wildspitze & Similaun"],
      answer: 0,
      explanation: "Von der Terfner Sonnenterrasse blickt man direkt über den Inn hinüber zu Kellerjoch und Gilfert."
    },
    {
      category: "Auszeichnung",
      question: "Welche besondere Auszeichnung erhielt Terfens 1985 beim europäischen Wettbewerb „Entente Florale Europe“?",
      options: ["Schönstes Blumendorf Europas", "Grünste Gemeinde der Alpen", "Tiroler Wanderdorf des Jahres", "Silberdorf im Inntal"],
      answer: 0,
      explanation: "1985 wurde Terfens im Rahmen von „Entente Florale Europe“ als „Schönstes Blumendorf Europas“ ausgezeichnet."
    }
  ];

  const startSec = document.getElementById("quiz-start");
  const playSec = document.getElementById("quiz-play");
  const resultSec = document.getElementById("quiz-result");
  const bestStartEl = document.getElementById("quiz-best-start");
  const progressLabelEl = document.getElementById("quiz-progress-label");
  const streakLabelEl = document.getElementById("quiz-streak-label");
  const scoreLabelEl = document.getElementById("quiz-score-label");
  const progressFillEl = document.getElementById("quiz-progress-fill");
  const categoryEl = document.getElementById("quiz-category");
  const questionEl = document.getElementById("quiz-question");
  const optionsEl = document.getElementById("quiz-options");
  const feedbackEl = document.getElementById("quiz-feedback");
  const feedbackTitleEl = document.getElementById("quiz-feedback-title");
  const feedbackTextEl = document.getElementById("quiz-feedback-text");
  const nextBtn = document.getElementById("quiz-next-btn");
  const resultTitleEl = document.getElementById("quiz-result-title");
  const resultScoreEl = document.getElementById("quiz-result-score");
  const resultSummaryEl = document.getElementById("quiz-result-summary");
  const resultEmojiEl = document.getElementById("quiz-result-emoji");
  const shareStatusEl = document.getElementById("quiz-share-status");

  let deck = QUESTIONS.slice();
  let mode = "classic"; // "classic" | "quick"
  let index = 0;
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let answered = false;
  let results = [];

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function readBest() {
    try {
      const val = Number.parseInt(localStorage.getItem(BEST_KEY) || "", 10);
      return Number.isFinite(val) && val >= 0 ? Math.min(val, QUESTIONS.length) : null;
    } catch (_) {
      return null;
    }
  }

  function writeBest(val) {
    try {
      const prev = readBest();
      if (prev === null || val > prev) {
        localStorage.setItem(BEST_KEY, String(val));
      }
    } catch (_) {}
  }

  function updateStartBest() {
    const best = readBest();
    if (bestStartEl) {
      bestStartEl.textContent = best === null ? "–" : `${best} / ${QUESTIONS.length}`;
    }
  }

  function updateStreakPill() {
    if (!streakLabelEl) return;
    if (streak >= 2) {
      streakLabelEl.hidden = false;
      streakLabelEl.textContent = `Serie: ${streak}`;
    } else {
      streakLabelEl.hidden = true;
    }
  }

  function renderQuestion() {
    answered = false;
    const q = deck[index];
    progressLabelEl.textContent = `Frage ${index + 1} von ${deck.length}`;
    scoreLabelEl.textContent = `${score} ${score === 1 ? "Punkt" : "Punkte"}`;
    progressFillEl.style.width = `${(index / deck.length) * 100}%`;
    updateStreakPill();
    categoryEl.textContent = q.category;
    questionEl.textContent = q.question;
    feedbackEl.hidden = true;
    feedbackEl.className = "quiz-feedback";
    nextBtn.hidden = true;
    nextBtn.textContent = index === deck.length - 1 ? "Ergebnis anzeigen →" : "Nächste Frage →";

    optionsEl.textContent = "";
    q.options.forEach((opt, optIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-option-btn";
      const key = document.createElement("span");
      key.className = "quiz-option-key";
      key.textContent = LETTERS[optIdx] || String(optIdx + 1);
      const label = document.createElement("span");
      label.textContent = opt;
      btn.append(key, label);
      btn.addEventListener("click", () => handleAnswer(optIdx));
      optionsEl.appendChild(btn);
    });
  }

  function handleAnswer(selectedIdx) {
    if (answered) return;
    answered = true;
    const q = deck[index];
    const isCorrect = selectedIdx === q.answer;
    if (isCorrect) {
      score += 1;
      streak += 1;
      if (streak > bestStreak) bestStreak = streak;
    } else {
      streak = 0;
    }
    results.push(isCorrect);

    const buttons = optionsEl.querySelectorAll(".quiz-option-btn");
    buttons.forEach((btn, i) => {
      btn.disabled = true;
      if (i === q.answer) btn.classList.add("is-correct");
      else if (i === selectedIdx && !isCorrect) btn.classList.add("is-wrong");
    });

    scoreLabelEl.textContent = `${score} ${score === 1 ? "Punkt" : "Punkte"}`;
    progressFillEl.style.width = `${((index + 1) / deck.length) * 100}%`;
    updateStreakPill();
    feedbackTitleEl.textContent = isCorrect ? (streak >= 3 ? `Richtig! (Serie: ${streak})` : "Richtig!") : "Leider nicht ganz.";
    feedbackTextEl.textContent = q.explanation;
    feedbackEl.className = `quiz-feedback ${isCorrect ? "is-correct" : "is-wrong"}`;
    feedbackEl.hidden = false;
    nextBtn.hidden = false;
    nextBtn.focus();
  }

  function showResults() {
    writeBest(score);
    updateStartBest();
    playSec.hidden = true;
    resultSec.hidden = false;
    shareStatusEl.textContent = "";

    const ratio = deck.length > 0 ? score / deck.length : 0;
    let title = "Guter Start!";
    let summary = "Schau gerne bei Geschichte & Ortsteilen vorbei und versuch es gleich nochmal.";
    if (ratio >= 0.9) {
      title = "Echter Terfens-Profi!";
      summary = "Hervorragend – du kennst die Gemeinde wie deine Westentasche.";
    } else if (ratio >= 0.7) {
      title = "Richtig stark!";
      summary = "Fast perfekt – nur wenige Details haben gefehlt.";
    } else if (ratio >= 0.45) {
      title = "Solides Terfens-Wissen!";
      summary = "Du weißt schon einiges über die Sonnenterrasse des Inntals.";
    }

    if (bestStreak >= 3) {
      summary += ` Beste Antwort-Serie: ${bestStreak} in Folge.`;
    }

    resultTitleEl.textContent = title;
    resultScoreEl.textContent = `${score} / ${deck.length}`;
    resultSummaryEl.textContent = summary;
    resultEmojiEl.textContent = results.map((ok) => (ok ? "🟩" : "⬜")).join("");
  }

  function startQuiz(selectedMode = "classic") {
    mode = selectedMode === "quick" ? "quick" : "classic";
    const shuffled = shuffle(QUESTIONS);
    deck = mode === "quick" ? shuffled.slice(0, 10) : shuffled;
    index = 0;
    score = 0;
    streak = 0;
    bestStreak = 0;
    results = [];
    startSec.hidden = true;
    resultSec.hidden = true;
    playSec.hidden = false;
    renderQuestion();
  }

  function advanceQuiz() {
    if (!answered) return;
    if (index < deck.length - 1) {
      index += 1;
      renderQuestion();
    } else {
      showResults();
    }
  }

  async function shareResults() {
    const grid = results.map((ok) => (ok ? "🟩" : "⬜")).join("");
    const modeLabel = mode === "quick" ? "Schnellrunde" : "Klassik";
    const text = `Terfens Quiz (${modeLabel}): ${score}/${deck.length} Punkte!\n${grid}\nhttps://terfens.me/quiz.html`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Terfens Quiz", text });
        shareStatusEl.textContent = "Ergebnis geteilt!";
        return;
      }
      await navigator.clipboard.writeText(text);
      shareStatusEl.textContent = "In die Zwischenablage kopiert!";
    } catch (_) {
      shareStatusEl.textContent = "Teilen abgebrochen – kopiere einfach deinen Punktestand.";
    }
  }

  document.getElementById("quiz-start-btn")?.addEventListener("click", () => startQuiz("classic"));
  document.getElementById("quiz-start-quick-btn")?.addEventListener("click", () => startQuiz("quick"));
  document.getElementById("quiz-retry-btn")?.addEventListener("click", () => startQuiz(mode));
  document.getElementById("quiz-mode-btn")?.addEventListener("click", () => {
    playSec.hidden = true;
    resultSec.hidden = true;
    startSec.hidden = false;
    updateStartBest();
  });
  document.getElementById("quiz-share-btn")?.addEventListener("click", shareResults);
  nextBtn?.addEventListener("click", advanceQuiz);

  document.addEventListener("keydown", (evt) => {
    if (!playSec || playSec.hidden) return;
    if (evt.metaKey || evt.ctrlKey || evt.altKey) return;
    const searchModal = document.getElementById("site-search-modal");
    if (searchModal && !searchModal.hidden) return;
    const tag = evt.target && evt.target.tagName ? evt.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") return;

    const key = evt.key.toLowerCase();
    if (!answered) {
      const idxMap = { "1": 0, "2": 1, "3": 2, "4": 3, a: 0, b: 1, c: 2, d: 3 };
      if (Object.prototype.hasOwnProperty.call(idxMap, key)) {
        evt.preventDefault();
        handleAnswer(idxMap[key]);
      }
    } else if (key === "enter" || key === " ") {
      if (evt.target && evt.target.closest && evt.target.closest("a, button, summary") && evt.target !== nextBtn) return;
      evt.preventDefault();
      advanceQuiz();
    }
  });

  updateStartBest();
})();
