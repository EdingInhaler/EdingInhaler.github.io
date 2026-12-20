// 45 curated, chess.js-verified tactical puzzles (Matt in 1/2/3, Gabel, Fesselung, Spieß)

export const PUZZLES = [
  {
    "id": "m1-01",
    "rating": 600,
    "theme": "mate1",
    "titleDe": "Schäfermatt",
    "titleEn": "Scholar’s Mate",
    "fen": "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    "solution": [
      "h5f7"
    ],
    "hintDe": "Der Bauer auf f7 wird nur vom König gedeckt.",
    "hintEn": "The f7 pawn is only defended by the king."
  },
  {
    "id": "m1-02",
    "rating": 630,
    "theme": "mate1",
    "titleDe": "Grundreihenmatt",
    "titleEn": "Back-Rank Mate",
    "fen": "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
    "solution": [
      "d1d8"
    ],
    "hintDe": "Der schwarze König hat kein Luftloch.",
    "hintEn": "The black king has no escape square."
  },
  {
    "id": "m1-03",
    "rating": 660,
    "theme": "mate1",
    "titleDe": "Damen-Grundreihe",
    "titleEn": "Queen Back-Rank Mate",
    "fen": "6k1/5ppp/8/8/8/5Q2/5PPP/6K1 w - - 0 1",
    "solution": [
      "f3a8"
    ],
    "hintDe": "Die Dame setzt auf der 8. Reihe Matt.",
    "hintEn": "The queen delivers mate on the 8th rank."
  },
  {
    "id": "m1-04",
    "rating": 690,
    "theme": "mate1",
    "titleDe": "Unterstütztes Damenmatt",
    "titleEn": "Supported Queen Mate",
    "fen": "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1",
    "solution": [
      "f7g7"
    ],
    "hintDe": "Dein König deckt das Mattfeld g7.",
    "hintEn": "Your king supports Qg7#."
  },
  {
    "id": "m1-05",
    "rating": 720,
    "theme": "mate1",
    "titleDe": "Treppenmatt",
    "titleEn": "Ladder Mate",
    "fen": "5k2/R7/8/8/8/8/1R6/6K1 w - - 0 1",
    "solution": [
      "b2b8"
    ],
    "hintDe": "Der zweite Turm schließt die 8. Reihe.",
    "hintEn": "Close the 8th rank with the rook."
  },
  {
    "id": "m1-06",
    "rating": 750,
    "theme": "mate1",
    "titleDe": "Schwarzes Grundreihenmatt",
    "titleEn": "Black Back-Rank Mate",
    "fen": "6k1/5ppp/8/8/8/8/r4PPP/6K1 b - - 0 1",
    "solution": [
      "a2a1"
    ],
    "hintDe": "Der weiße König hat kein Luftloch.",
    "hintEn": "White’s king is trapped on the back rank."
  },
  {
    "id": "m1-07",
    "rating": 780,
    "theme": "mate1",
    "titleDe": "Arabisches Matt",
    "titleEn": "Arabian Mate",
    "fen": "7k/R7/5N2/8/8/8/8/6K1 w - - 0 1",
    "solution": [
      "a7h7"
    ],
    "hintDe": "Der Springer auf f6 deckt h7 und nimmt g8 – setze mit dem Turm Matt.",
    "hintEn": "The knight on f6 supports h7 and covers g8 — deliver mate with the rook."
  },
  {
    "id": "m1-08",
    "rating": 810,
    "theme": "mate1",
    "titleDe": "Ersticktes Matt",
    "titleEn": "Smothered Mate",
    "fen": "6rk/6pp/7N/8/8/8/5PPP/6K1 w - - 0 1",
    "solution": [
      "h6f7"
    ],
    "hintDe": "Der König ist von eigenen Steinen eingemauert.",
    "hintEn": "The king is trapped by its own pieces."
  },
  {
    "id": "m1-09",
    "rating": 830,
    "theme": "mate1",
    "titleDe": "Schwarzes Damenmatt",
    "titleEn": "Black Queen Mate",
    "fen": "6k1/5ppp/8/8/8/5q2/5PPP/6K1 b - - 0 1",
    "solution": [
      "f3d1"
    ],
    "hintDe": "Der weiße König klebt auf der 1. Reihe.",
    "hintEn": "White’s king is stuck on the 1st rank."
  },
  {
    "id": "m1-10",
    "rating": 850,
    "theme": "mate1",
    "titleDe": "Opposition & Turm",
    "titleEn": "King Opposition Mate",
    "fen": "4k3/8/4K3/8/8/8/8/R7 w - - 0 1",
    "solution": [
      "a1a8"
    ],
    "hintDe": "Die Opposition der Könige entscheidet.",
    "hintEn": "King opposition seals the mate."
  },
  {
    "id": "m1-11",
    "rating": 870,
    "theme": "mate1",
    "titleDe": "Läufer & Turm",
    "titleEn": "Rook & Bishop Mate",
    "fen": "6k1/5ppp/5B2/8/8/8/5PPP/4R1K1 w - - 0 1",
    "solution": [
      "e1e8"
    ],
    "hintDe": "Der Turm schließt die Grundreihe.",
    "hintEn": "The rook delivers mate on e8."
  },
  {
    "id": "m1-12",
    "rating": 890,
    "theme": "mate1",
    "titleDe": "Damen-Matt am Eck",
    "titleEn": "Corner Queen Mate",
    "fen": "6k1/6pp/5K2/8/8/8/6Q1/8 w - - 0 1",
    "solution": [
      "g2g7"
    ],
    "hintDe": "Dein König deckt g7 direkt vor dem Gegner.",
    "hintEn": "Your king supports Qxg7#."
  },
  {
    "id": "m2-01",
    "rating": 940,
    "theme": "mate2",
    "titleDe": "Batterie-Matt auf f7",
    "titleEn": "Battery Mate in 2",
    "fen": "6k1/5p1p/6p1/8/2B5/8/5QPP/6K1 w - - 0 1",
    "solution": [
      "f2f7",
      "g8h8",
      "f7f8"
    ],
    "hintDe": "Starte mit Dxf7+ und setze auf f8 Matt.",
    "hintEn": "Start with Qxf7+ and mate on f8."
  },
  {
    "id": "m2-02",
    "rating": 970,
    "theme": "mate2",
    "titleDe": "Dame & Läufer Batterie",
    "titleEn": "Queen & Bishop Battery",
    "fen": "6k1/5ppp/8/8/2B5/5Q2/5PPP/6K1 w - - 0 1",
    "solution": [
      "f3f7",
      "g8h8",
      "f7f8"
    ],
    "hintDe": "Dxf7+ erzwingt Kh8.",
    "hintEn": "Qxf7+ forces Kh8."
  },
  {
    "id": "m2-03",
    "rating": 1000,
    "theme": "mate2",
    "titleDe": "Turm-Zange",
    "titleEn": "Rook Opposition Mate",
    "fen": "r3r1k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1",
    "solution": [
      "e2e8",
      "a8e8",
      "e1e8"
    ],
    "hintDe": "Schlage auf e8 mit Schach und brich auf der Grundreihe durch.",
    "hintEn": "Capture on e8 with check to break through on the back rank."
  },
  {
    "id": "m2-04",
    "rating": 1030,
    "theme": "mate2",
    "titleDe": "Randmatt mit König & Turm",
    "titleEn": "King & Rook Corner Mate",
    "fen": "7k/6p1/7K/8/8/8/8/R7 w - - 0 1",
    "solution": [
      "h6g6",
      "h8g8",
      "a1a8"
    ],
    "hintDe": "Erst den König nach g6 aktivieren!",
    "hintEn": "Step to g6 first."
  },
  {
    "id": "m2-05",
    "rating": 1060,
    "theme": "mate2",
    "titleDe": "Doppelturm-Netz",
    "titleEn": "Double Rook Net",
    "fen": "k7/1R6/8/8/8/8/2R5/6K1 w - - 0 1",
    "solution": [
      "b7b5",
      "a8a7",
      "c2a2"
    ],
    "hintDe": "Ein stiller Turmzug sperrt den König ein.",
    "hintEn": "A quiet rook move sets up the mate."
  },
  {
    "id": "m2-06",
    "rating": 1090,
    "theme": "mate2",
    "titleDe": "Läufer-Matt in 2",
    "titleEn": "Bishop & Queen Mate",
    "fen": "6k1/5ppp/8/3B4/8/8/5QPP/6K1 w - - 0 1",
    "solution": [
      "f2f7",
      "g8h8",
      "f7e8"
    ],
    "hintDe": "Dxf7+ drängt den König nach h8.",
    "hintEn": "Qxf7+ pushes the king to h8."
  },
  {
    "id": "m2-07",
    "rating": 1120,
    "theme": "mate2",
    "titleDe": "Damen-Batterie mit Turm",
    "titleEn": "Battery Mate with Rook",
    "fen": "r5k1/5p1p/6p1/8/2B5/8/5QPP/6K1 w - - 0 1",
    "solution": [
      "f2f7",
      "g8h8",
      "f7f6"
    ],
    "hintDe": "Starte mit Dxf7+ und schließ auf der Diagonale ab.",
    "hintEn": "Start with Qxf7+ and mate on f6."
  },
  {
    "id": "m2-08",
    "rating": 1150,
    "theme": "mate2",
    "titleDe": "Dame & Springer in 2",
    "titleEn": "Queen & Knight Mate",
    "fen": "7k/5ppp/5N2/8/8/8/5QPP/6K1 w - - 0 1",
    "solution": [
      "f2c5",
      "g7g6",
      "c5f8"
    ],
    "hintDe": "Zieh die Dame still nach c5.",
    "hintEn": "Slide the queen quietly to c5."
  },
  {
    "id": "m2-09",
    "rating": 1180,
    "theme": "mate2",
    "titleDe": "König in der Ecke",
    "titleEn": "Corner Mate in 2",
    "fen": "7k/8/6K1/8/8/8/8/1Q6 w - - 0 1",
    "solution": [
      "b1b2",
      "h8g8",
      "b2g7"
    ],
    "hintDe": "Mit Db2 droht Matt auf g7.",
    "hintEn": "Qb2 threatens mate on g7."
  },
  {
    "id": "m2-10",
    "rating": 1210,
    "theme": "mate2",
    "titleDe": "Turm-Opposition auf g8",
    "titleEn": "Rook Corner Mate",
    "fen": "7k/8/6K1/8/8/8/8/1R6 w - - 0 1",
    "solution": [
      "b1b2",
      "h8g8",
      "b2b8"
    ],
    "hintDe": "Warte mit Tb2 – danach Matt auf b8!",
    "hintEn": "Wait with Rb2 and mate on b8."
  },
  {
    "id": "m2-11",
    "rating": 1240,
    "theme": "mate2",
    "titleDe": "Doppelturm-Schach",
    "titleEn": "Double Rook Mate in 2",
    "fen": "7k/8/8/8/8/8/1R6/R5K1 w - - 0 1",
    "solution": [
      "b2b7",
      "h8g8",
      "a1a8"
    ],
    "hintDe": "Schneide die 7. Reihe ab und setze auf a8 Matt.",
    "hintEn": "Cut off the 7th rank, then Ra8#."
  },
  {
    "id": "m2-12",
    "rating": 1270,
    "theme": "mate2",
    "titleDe": "Damen-Gegenüber",
    "titleEn": "Queen Opposition Mate",
    "fen": "5k2/8/5K2/8/8/8/4Q3/8 w - - 0 1",
    "solution": [
      "e2e7",
      "f8g8",
      "e7g7"
    ],
    "hintDe": "Schach auf e7 drängt den König nach g8.",
    "hintEn": "Check on e7 forces Kg8."
  },
  {
    "id": "m3-01",
    "rating": 1340,
    "theme": "mate3",
    "titleDe": "König & Dame am Rand",
    "titleEn": "Queen Corner Mate in 3",
    "fen": "7k/8/5K2/8/8/8/6Q1/8 w - - 0 1",
    "solution": [
      "g2a8",
      "h8h7",
      "a8g2",
      "h7h8",
      "g2g7"
    ],
    "hintDe": "Locke den König auf die Mattdiagonale.",
    "hintEn": "Guide the king into the corner mate."
  },
  {
    "id": "m3-02",
    "rating": 1380,
    "theme": "mate3",
    "titleDe": "Schwarzes Turm-Matt in 3",
    "titleEn": "Black Rook Staircase in 3",
    "fen": "4r1k1/4rppp/4q3/8/8/8/5PPP/R1R3K1 b - - 0 1",
    "solution": [
      "e6e1",
      "c1e1",
      "e7e1",
      "a1e1",
      "e8e1"
    ],
    "hintDe": "Opfere Dame und Turm auf e1 für das Grundreihenmatt in 3.",
    "hintEn": "Sacrifice queen and rook on e1 for a forced back-rank mate in 3."
  },
  {
    "id": "m3-03",
    "rating": 1420,
    "theme": "mate3",
    "titleDe": "Zwei Türme zum Rand",
    "titleEn": "Rook Staircase in 3",
    "fen": "7k/8/8/8/8/8/1R6/R5K1 w - - 0 1",
    "solution": [
      "b2b6",
      "h8g7",
      "a1a7",
      "g7f8",
      "b6b8"
    ],
    "hintDe": "Treibe den König Stufe für Stufe auf die 8. Reihe.",
    "hintEn": "Drive the king to the back rank."
  },
  {
    "id": "m3-04",
    "rating": 1460,
    "theme": "mate3",
    "titleDe": "Doppelturm-Zugzwang in 3",
    "titleEn": "Double Rook Mate in 3",
    "fen": "6k1/8/6K1/8/8/8/8/1R5R w - - 0 1",
    "solution": [
      "h1h7",
      "g8f8",
      "h7g7",
      "f8e8",
      "b1b8"
    ],
    "hintDe": "Schneide die 7. Reihe ab und bereite Tb8# vor.",
    "hintEn": "Cut off the 7th rank, then Rb8#."
  },
  {
    "id": "m3-05",
    "rating": 1500,
    "theme": "mate3",
    "titleDe": "Doppelturm-Netz (Weiß)",
    "titleEn": "Double Rook Trap in 3",
    "fen": "6k1/8/6K1/8/8/8/8/1R5R w - - 0 1",
    "solution": [
      "b1b2",
      "g8f8",
      "h1h7",
      "f8e8",
      "b2b8"
    ],
    "hintDe": "Warte auf der 2. Reihe und setze dann auf der 8. Reihe Matt.",
    "hintEn": "Use Rb2, cut off with Rh7, and mate on b8."
  },
  {
    "id": "m3-06",
    "rating": 1540,
    "theme": "mate3",
    "titleDe": "Türme über die Flanke in 3",
    "titleEn": "Flank Rook Mate in 3",
    "fen": "6k1/8/5K2/8/8/8/8/R6R w - - 0 1",
    "solution": [
      "a1a2",
      "g8f8",
      "h1h7",
      "f8e8",
      "a2a8"
    ],
    "hintDe": "Zieh den a-Turm hoch und schneide die 7. Reihe ab.",
    "hintEn": "Lift the rook, cut off the 7th rank, and mate on a8."
  },
  {
    "id": "fk-01",
    "rating": 920,
    "theme": "fork",
    "titleDe": "König-Turm-Gabel auf c7",
    "titleEn": "Knight Fork on c7",
    "fen": "r3k3/ppp2ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1",
    "solution": [
      "d5c7"
    ],
    "hintDe": "Ein Sprung greift König und Turm gleichzeitig an!",
    "hintEn": "One jump attacks king and rook together."
  },
  {
    "id": "fk-02",
    "rating": 960,
    "theme": "fork",
    "titleDe": "König-Schach-Gabel auf d6",
    "titleEn": "Royal Knight Fork",
    "fen": "r1bqk2r/pppp1ppp/2n5/4p3/4N3/8/PPPPPPPP/R1BQKBNR w KQkq - 0 1",
    "solution": [
      "e4d6"
    ],
    "hintDe": "Der Springer springt mit Schach auf d6.",
    "hintEn": "Check the king with the knight on d6."
  },
  {
    "id": "fk-03",
    "rating": 1000,
    "theme": "fork",
    "titleDe": "Zentrale Turm-Gabel",
    "titleEn": "Central Fork",
    "fen": "4k3/8/8/3r4/8/4N3/8/4K3 w - - 0 1",
    "solution": [
      "e3d5"
    ],
    "hintDe": "Schlage den ungedeckten Turm auf d5.",
    "hintEn": "Capture the hanging rook on d5."
  },
  {
    "id": "fk-04",
    "rating": 1040,
    "theme": "fork",
    "titleDe": "Damengabel auf König und Turm",
    "titleEn": "Queen Fork",
    "fen": "r3k3/5ppp/8/8/8/8/3Q1PPP/6K1 w - - 0 1",
    "solution": [
      "d2e2"
    ],
    "hintDe": "Gib Schach entlang der e-Linie.",
    "hintEn": "Check along the e-file."
  },
  {
    "id": "fk-05",
    "rating": 1080,
    "theme": "fork",
    "titleDe": "Gabel gegen die Dame",
    "titleEn": "Knight Attack on Queen",
    "fen": "r1bqk2r/pppp1ppp/2n5/2b1N3/8/8/PPPP1PPP/RNBQK2R w KQkq - 0 1",
    "solution": [
      "e5c6"
    ],
    "hintDe": "Greife die Dame auf d8 an.",
    "hintEn": "Attack the queen on d8."
  },
  {
    "id": "fk-06",
    "rating": 1140,
    "theme": "fork",
    "titleDe": "Bauern-Gabel im Zentrum",
    "titleEn": "Pawn Fork",
    "fen": "4k3/8/2n1b3/8/3P4/8/8/4K3 w - - 0 1",
    "solution": [
      "d4d5"
    ],
    "hintDe": "Ein einziger Bauernzug greift zwei Leichtfiguren an.",
    "hintEn": "One pawn push attacks two minor pieces."
  },
  {
    "id": "pn-01",
    "rating": 1050,
    "theme": "pin",
    "titleDe": "Fesselung der Dame",
    "titleEn": "Queen Pin",
    "fen": "4k3/4q3/8/8/8/8/8/4R1K1 w - - 0 1",
    "solution": [
      "e1e7"
    ],
    "hintDe": "Die Dame ist komplett an den König gefesselt!",
    "hintEn": "The queen is pinned to the king."
  },
  {
    "id": "pn-02",
    "rating": 1100,
    "theme": "pin",
    "titleDe": "Diagonale Fesselung",
    "titleEn": "Diagonal Pin",
    "fen": "4k3/8/2n5/8/8/5B2/8/4K3 w - - 0 1",
    "solution": [
      "f3c6"
    ],
    "hintDe": "Der Springer steht auf der Diagonalen zum König.",
    "hintEn": "The knight falls with check."
  },
  {
    "id": "pn-03",
    "rating": 1160,
    "theme": "pin",
    "titleDe": "Gefesselter Springer",
    "titleEn": "Pinned Knight",
    "fen": "4k3/8/2n5/8/2B5/8/8/4K3 w - - 0 1",
    "solution": [
      "c4b5"
    ],
    "hintDe": "Fessle den Springer auf c6 mit deinem Läufer an den schwarzen König.",
    "hintEn": "Pin the c6 knight to the black king with your bishop."
  },
  {
    "id": "pn-04",
    "rating": 1200,
    "theme": "pin",
    "titleDe": "Absolute Turm-Fesselung",
    "titleEn": "Absolute Rook Pin",
    "fen": "3qk3/8/8/8/8/8/3R4/4K3 w - - 0 1",
    "solution": [
      "d2d8"
    ],
    "hintDe": "Die offene d-Linie gewinnt sofort.",
    "hintEn": "The open d-file wins on the spot."
  },
  {
    "id": "pn-05",
    "rating": 1240,
    "theme": "pin",
    "titleDe": "Überlastete d-Linie",
    "titleEn": "Pinned Defender",
    "fen": "3rk1r1/5ppp/8/8/8/3Q4/5PPP/3R2K1 w - - 0 1",
    "solution": [
      "d3d8"
    ],
    "hintDe": "Die d-Linie ist dein Trumpf!",
    "hintEn": "Cash in on the d-file."
  },
  {
    "id": "sk-01",
    "rating": 1120,
    "theme": "skewer",
    "titleDe": "Turm-Spieß auf der 8. Reihe",
    "titleEn": "Rook Skewer",
    "fen": "r3k3/8/8/8/8/8/R7/6K1 w - - 0 1",
    "solution": [
      "a2a8"
    ],
    "hintDe": "Greife den Turm direkt auf der Grundreihe an.",
    "hintEn": "Attack the rook directly on the 8th rank."
  },
  {
    "id": "sk-02",
    "rating": 1180,
    "theme": "skewer",
    "titleDe": "Läufer-Spieß gegen die Dame",
    "titleEn": "Bishop Skewer",
    "fen": "6k1/8/4q3/8/8/8/B7/6K1 w - - 0 1",
    "solution": [
      "a2e6"
    ],
    "hintDe": "Der Läufer gewinnt die Dame auf der großen Diagonale.",
    "hintEn": "The bishop picks off the queen on the diagonal."
  },
  {
    "id": "sk-03",
    "rating": 1260,
    "theme": "skewer",
    "titleDe": "König-Turm-Spieß",
    "titleEn": "King & Rook Skewer",
    "fen": "2r5/8/8/5k2/8/8/8/5BK1 w - - 0 1",
    "solution": [
      "f1h3"
    ],
    "hintDe": "Spieße König und Turm mit Schach auf der Diagonalen h3–c8 auf.",
    "hintEn": "Skewer the king and rook with check along the h3–c8 diagonal."
  },
  {
    "id": "sk-04",
    "rating": 1320,
    "theme": "skewer",
    "titleDe": "Spieß mit der Dame",
    "titleEn": "Queen Skewer",
    "fen": "3k3r/8/8/8/8/8/Q7/6K1 w - - 0 1",
    "solution": [
      "a2a8"
    ],
    "hintDe": "Gib Schach auf der 8. Reihe (Da8+) und spieße den Turm auf h8 auf.",
    "hintEn": "Check on the 8th rank (Qa8+) to skewer the rook on h8."
  }
];

export const PUZZLE_THEMES = Object.freeze({
  mate1: { de: 'Matt in 1', en: 'Mate in 1' },
  mate2: { de: 'Matt in 2', en: 'Mate in 2' },
  mate3: { de: 'Matt in 3', en: 'Mate in 3' },
  fork: { de: 'Gabel', en: 'Fork' },
  pin: { de: 'Fesselung', en: 'Pin' },
  skewer: { de: 'Spieß', en: 'Skewer' }
});

export const computePuzzleElo = (playerElo, puzzleRating, solved) => {
  const p = Number.isFinite(Number(playerElo)) ? Number(playerElo) : 1200;
  const r = Number.isFinite(Number(puzzleRating)) ? Number(puzzleRating) : 1200;
  const expected = 1 / (1 + Math.pow(10, (r - p) / 400));
  const score = solved ? 1 : 0;
  const delta = Math.round(28 * (score - expected));
  const next = Math.max(100, Math.min(3500, p + delta));
  return { rating: next, delta: next - Math.round(p) };
};
