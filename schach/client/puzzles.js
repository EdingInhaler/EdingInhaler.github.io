// 126 curated, chess.js-verified tactical puzzles
// Themes: mate1, mate2, mate3, fork, pin, skewer, discovered, backrank, sacrifice, endgame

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
  },
  {
    "id": "br-02",
    "rating": 730,
    "theme": "backrank",
    "titleDe": "Grundreihenmatt C8",
    "titleEn": "Back-Rank Mate C8",
    "fen": "2k5/1ppp4/8/8/8/8/5PPP/R5K1 w - - 0 1",
    "solution": [
      "a1a8"
    ],
    "hintDe": "Der schwarze König hat kein Luftloch – spiel A8#!",
    "hintEn": "No escape square for Black – play A8#!"
  },
  {
    "id": "br-03",
    "rating": 755,
    "theme": "backrank",
    "titleDe": "Grundreihenmatt D8",
    "titleEn": "Back-Rank Mate D8",
    "fen": "3k4/2ppp3/8/8/8/8/5PPP/R5K1 w - - 0 1",
    "solution": [
      "a1a8"
    ],
    "hintDe": "Der schwarze König hat kein Luftloch – spiel A8#!",
    "hintEn": "No escape square for Black – play A8#!"
  },
  {
    "id": "br-04",
    "rating": 780,
    "theme": "backrank",
    "titleDe": "Grundreihenmatt E8",
    "titleEn": "Back-Rank Mate E8",
    "fen": "4k3/3ppp2/8/8/8/8/5PPP/R5K1 w - - 0 1",
    "solution": [
      "a1a8"
    ],
    "hintDe": "Der schwarze König hat kein Luftloch – spiel A8#!",
    "hintEn": "No escape square for Black – play A8#!"
  },
  {
    "id": "br-05",
    "rating": 805,
    "theme": "backrank",
    "titleDe": "Grundreihenmatt F8",
    "titleEn": "Back-Rank Mate F8",
    "fen": "5k2/4ppp1/8/8/8/8/5PPP/R5K1 w - - 0 1",
    "solution": [
      "a1a8"
    ],
    "hintDe": "Der schwarze König hat kein Luftloch – spiel A8#!",
    "hintEn": "No escape square for Black – play A8#!"
  },
  {
    "id": "br-06",
    "rating": 830,
    "theme": "backrank",
    "titleDe": "Grundreihenmatt G8",
    "titleEn": "Back-Rank Mate G8",
    "fen": "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
    "solution": [
      "a1a8"
    ],
    "hintDe": "Der schwarze König hat kein Luftloch – spiel A8#!",
    "hintEn": "No escape square for Black – play A8#!"
  },
  {
    "id": "br-10",
    "rating": 840,
    "theme": "backrank",
    "titleDe": "Schwarze Grundreihe E1",
    "titleEn": "Black Back-Rank E1",
    "fen": "r5k1/5ppp/8/8/8/8/3PPP2/4K3 b - - 0 1",
    "solution": [
      "a8a1"
    ],
    "hintDe": "Nutze die schwache weiße Grundreihe.",
    "hintEn": "Exploit White’s weak back rank."
  },
  {
    "id": "br-11",
    "rating": 865,
    "theme": "backrank",
    "titleDe": "Schwarze Grundreihe F1",
    "titleEn": "Black Back-Rank F1",
    "fen": "r5k1/5ppp/8/8/8/8/4PPP1/5K2 b - - 0 1",
    "solution": [
      "a8a1"
    ],
    "hintDe": "Nutze die schwache weiße Grundreihe.",
    "hintEn": "Exploit White’s weak back rank."
  },
  {
    "id": "br-12",
    "rating": 890,
    "theme": "backrank",
    "titleDe": "Schwarze Grundreihe G1",
    "titleEn": "Black Back-Rank G1",
    "fen": "r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1",
    "solution": [
      "a8a1"
    ],
    "hintDe": "Nutze die schwache weiße Grundreihe.",
    "hintEn": "Exploit White’s weak back rank."
  },
  {
    "id": "m1-qbr-1",
    "rating": 640,
    "theme": "mate1",
    "titleDe": "Damen-Grundreihe B8",
    "titleEn": "Queen Back Rank B8",
    "fen": "1k6/ppp5/8/8/8/8/7Q/6K1 w - - 0 1",
    "solution": [
      "h2h8"
    ],
    "hintDe": "Schlage mit der Dame auf der 8. Reihe Matt!",
    "hintEn": "Deliver queen mate on the 8th rank!"
  },
  {
    "id": "m1-qbr-2",
    "rating": 660,
    "theme": "mate1",
    "titleDe": "Damen-Grundreihe C8",
    "titleEn": "Queen Back Rank C8",
    "fen": "2k5/1ppp4/8/8/8/8/7Q/6K1 w - - 0 1",
    "solution": [
      "h2h8"
    ],
    "hintDe": "Schlage mit der Dame auf der 8. Reihe Matt!",
    "hintEn": "Deliver queen mate on the 8th rank!"
  },
  {
    "id": "m1-qbr-3",
    "rating": 680,
    "theme": "mate1",
    "titleDe": "Damen-Grundreihe D8",
    "titleEn": "Queen Back Rank D8",
    "fen": "3k4/2ppp3/8/8/8/8/Q7/6K1 w - - 0 1",
    "solution": [
      "a2a8"
    ],
    "hintDe": "Schlage mit der Dame auf der 8. Reihe Matt!",
    "hintEn": "Deliver queen mate on the 8th rank!"
  },
  {
    "id": "m1-qbr-4",
    "rating": 700,
    "theme": "mate1",
    "titleDe": "Damen-Grundreihe E8",
    "titleEn": "Queen Back Rank E8",
    "fen": "4k3/3ppp2/8/8/8/8/Q7/6K1 w - - 0 1",
    "solution": [
      "a2a8"
    ],
    "hintDe": "Schlage mit der Dame auf der 8. Reihe Matt!",
    "hintEn": "Deliver queen mate on the 8th rank!"
  },
  {
    "id": "m1-qbr-5",
    "rating": 720,
    "theme": "mate1",
    "titleDe": "Damen-Grundreihe F8",
    "titleEn": "Queen Back Rank F8",
    "fen": "5k2/4ppp1/8/8/8/8/Q7/6K1 w - - 0 1",
    "solution": [
      "a2a8"
    ],
    "hintDe": "Schlage mit der Dame auf der 8. Reihe Matt!",
    "hintEn": "Deliver queen mate on the 8th rank!"
  },
  {
    "id": "m1-qbr-6",
    "rating": 740,
    "theme": "mate1",
    "titleDe": "Damen-Grundreihe G8",
    "titleEn": "Queen Back Rank G8",
    "fen": "6k1/5ppp/8/8/8/8/Q7/6K1 w - - 0 1",
    "solution": [
      "a2a8"
    ],
    "hintDe": "Schlage mit der Dame auf der 8. Reihe Matt!",
    "hintEn": "Deliver queen mate on the 8th rank!"
  },
  {
    "id": "m1-kkq-1",
    "rating": 735,
    "theme": "mate1",
    "titleDe": "Damenkuss B7",
    "titleEn": "Queen Kiss B7",
    "fen": "1k6/6Q1/1K6/8/8/8/8/8 w - - 0 1",
    "solution": [
      "g7b7"
    ],
    "hintDe": "Dein König deckt das Mattfeld direkt vor dem Gegner.",
    "hintEn": "Your king protects the mating square directly."
  },
  {
    "id": "m1-kkq-2",
    "rating": 760,
    "theme": "mate1",
    "titleDe": "Damenkuss C7",
    "titleEn": "Queen Kiss C7",
    "fen": "2k5/Q7/2K5/8/8/8/8/8 w - - 0 1",
    "solution": [
      "a7c7"
    ],
    "hintDe": "Dein König deckt das Mattfeld direkt vor dem Gegner.",
    "hintEn": "Your king protects the mating square directly."
  },
  {
    "id": "m1-kkq-3",
    "rating": 785,
    "theme": "mate1",
    "titleDe": "Damenkuss D7",
    "titleEn": "Queen Kiss D7",
    "fen": "3k4/Q7/3K4/8/8/8/8/8 w - - 0 1",
    "solution": [
      "a7d7"
    ],
    "hintDe": "Dein König deckt das Mattfeld direkt vor dem Gegner.",
    "hintEn": "Your king protects the mating square directly."
  },
  {
    "id": "m1-kkq-4",
    "rating": 810,
    "theme": "mate1",
    "titleDe": "Damenkuss E7",
    "titleEn": "Queen Kiss E7",
    "fen": "4k3/Q7/4K3/8/8/8/8/8 w - - 0 1",
    "solution": [
      "a7e7"
    ],
    "hintDe": "Dein König deckt das Mattfeld direkt vor dem Gegner.",
    "hintEn": "Your king protects the mating square directly."
  },
  {
    "id": "m1-kkq-5",
    "rating": 835,
    "theme": "mate1",
    "titleDe": "Damenkuss F7",
    "titleEn": "Queen Kiss F7",
    "fen": "5k2/Q7/5K2/8/8/8/8/8 w - - 0 1",
    "solution": [
      "a7f7"
    ],
    "hintDe": "Dein König deckt das Mattfeld direkt vor dem Gegner.",
    "hintEn": "Your king protects the mating square directly."
  },
  {
    "id": "m1-kkq-6",
    "rating": 860,
    "theme": "mate1",
    "titleDe": "Damenkuss G7",
    "titleEn": "Queen Kiss G7",
    "fen": "6k1/Q7/6K1/8/8/8/8/8 w - - 0 1",
    "solution": [
      "a7g7"
    ],
    "hintDe": "Dein König deckt das Mattfeld direkt vor dem Gegner.",
    "hintEn": "Your king protects the mating square directly."
  },
  {
    "id": "m1-kr-1",
    "rating": 780,
    "theme": "mate1",
    "titleDe": "König & Turm Matt B8",
    "titleEn": "King & Rook Mate B8",
    "fen": "1k6/8/1K6/8/8/8/8/7R w - - 0 1",
    "solution": [
      "h1h8"
    ],
    "hintDe": "Die Opposition der Könige sperrt den Fluchtweg ab.",
    "hintEn": "King opposition cuts off every escape."
  },
  {
    "id": "m1-kr-2",
    "rating": 800,
    "theme": "mate1",
    "titleDe": "König & Turm Matt C8",
    "titleEn": "King & Rook Mate C8",
    "fen": "2k5/8/2K5/8/8/8/8/7R w - - 0 1",
    "solution": [
      "h1h8"
    ],
    "hintDe": "Die Opposition der Könige sperrt den Fluchtweg ab.",
    "hintEn": "King opposition cuts off every escape."
  },
  {
    "id": "m1-kr-3",
    "rating": 820,
    "theme": "mate1",
    "titleDe": "König & Turm Matt D8",
    "titleEn": "King & Rook Mate D8",
    "fen": "3k4/8/3K4/8/8/8/8/7R w - - 0 1",
    "solution": [
      "h1h8"
    ],
    "hintDe": "Die Opposition der Könige sperrt den Fluchtweg ab.",
    "hintEn": "King opposition cuts off every escape."
  },
  {
    "id": "m1-kr-5",
    "rating": 860,
    "theme": "mate1",
    "titleDe": "König & Turm Matt F8",
    "titleEn": "King & Rook Mate F8",
    "fen": "5k2/8/5K2/8/8/8/8/R7 w - - 0 1",
    "solution": [
      "a1a8"
    ],
    "hintDe": "Die Opposition der Könige sperrt den Fluchtweg ab.",
    "hintEn": "King opposition cuts off every escape."
  },
  {
    "id": "m1-kr-6",
    "rating": 880,
    "theme": "mate1",
    "titleDe": "König & Turm Matt G8",
    "titleEn": "King & Rook Mate G8",
    "fen": "6k1/8/6K1/8/8/8/8/R7 w - - 0 1",
    "solution": [
      "a1a8"
    ],
    "hintDe": "Die Opposition der Könige sperrt den Fluchtweg ab.",
    "hintEn": "King opposition cuts off every escape."
  },
  {
    "id": "m2-ex-1",
    "rating": 1180,
    "theme": "mate2",
    "titleDe": "Damenopfer C8",
    "titleEn": "Queen Sac C8",
    "fen": "4r1k1/5ppp/8/8/8/8/2Q2PPP/2R3K1 w - - 0 1",
    "solution": [
      "c2c8",
      "e8c8",
      "c1c8"
    ],
    "hintDe": "Opfere die Dame auf c8, dann setzt der Turm Matt.",
    "hintEn": "Sacrifice the queen on c8, then mate with the rook."
  },
  {
    "id": "m2-ex-2",
    "rating": 1220,
    "theme": "mate2",
    "titleDe": "Damenopfer D8",
    "titleEn": "Queen Sac D8",
    "fen": "5r1k/6pp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1",
    "solution": [
      "d2d8",
      "f8d8",
      "d1d8"
    ],
    "hintDe": "Opfere die Dame auf d8, dann setzt der Turm Matt.",
    "hintEn": "Sacrifice the queen on d8, then mate with the rook."
  },
  {
    "id": "m3-bt-1",
    "rating": 1420,
    "theme": "mate3",
    "titleDe": "Dreifach-Batterie E8",
    "titleEn": "Triple Battery E8",
    "fen": "rr4k1/5ppp/8/8/8/4Q3/4RPPP/4R1K1 w - - 0 1",
    "solution": [
      "e3e8",
      "b8e8",
      "e2e8",
      "a8e8",
      "e1e8"
    ],
    "hintDe": "Opfere Dame und Turm nacheinander auf e8.",
    "hintEn": "Sacrifice queen then rook on e8."
  },
  {
    "id": "m3-bt-2",
    "rating": 1460,
    "theme": "mate3",
    "titleDe": "Dreifach-Batterie E8",
    "titleEn": "Triple Battery E8",
    "fen": "1rr4k/6pp/8/8/8/4Q3/4RPPP/4R1K1 w - - 0 1",
    "solution": [
      "e3e8",
      "c8e8",
      "e2e8",
      "b8e8",
      "e1e8"
    ],
    "hintDe": "Opfere Dame und Turm nacheinander auf e8.",
    "hintEn": "Sacrifice queen then rook on e8."
  },
  {
    "id": "m3-bt-3",
    "rating": 1540,
    "theme": "mate3",
    "titleDe": "Dreifach-Batterie D8",
    "titleEn": "Triple Battery D8",
    "fen": "1k4rr/ppp5/8/8/8/3Q4/3R1PPP/3R2K1 w - - 0 1",
    "solution": [
      "d3d8",
      "g8d8",
      "d2d8",
      "h8d8",
      "d1d8"
    ],
    "hintDe": "Opfere Dame und Turm nacheinander auf d8.",
    "hintEn": "Sacrifice queen then rook on d8."
  },
  {
    "id": "m3-bt-4",
    "rating": 1580,
    "theme": "mate3",
    "titleDe": "Dreifach-Batterie C8",
    "titleEn": "Triple Battery C8",
    "fen": "k4rr1/pp6/8/8/8/2Q5/2R2PPP/2R3K1 w - - 0 1",
    "solution": [
      "c3c8",
      "f8c8",
      "c2c8",
      "g8c8",
      "c1c8"
    ],
    "hintDe": "Opfere Dame und Turm nacheinander auf c8.",
    "hintEn": "Sacrifice queen then rook on c8."
  },
  {
    "id": "m3-bt-5",
    "rating": 1620,
    "theme": "mate3",
    "titleDe": "Dreifach-Batterie E8",
    "titleEn": "Triple Battery E8",
    "fen": "2k3rr/1ppp4/8/8/8/4Q3/4RPPP/4R1K1 w - - 0 1",
    "solution": [
      "e3e8",
      "g8e8",
      "e2e8",
      "h8e8",
      "e1e8"
    ],
    "hintDe": "Opfere Dame und Turm nacheinander auf e8.",
    "hintEn": "Sacrifice queen then rook on e8."
  },
  {
    "id": "m3-bt-6",
    "rating": 1660,
    "theme": "mate3",
    "titleDe": "Dreifach-Batterie D8",
    "titleEn": "Triple Battery D8",
    "fen": "rr3k2/4ppp1/8/8/8/3Q4/3R1PPP/3R2K1 w - - 0 1",
    "solution": [
      "d3d8",
      "b8d8",
      "d2d8",
      "a8d8",
      "d1d8"
    ],
    "hintDe": "Opfere Dame und Turm nacheinander auf d8.",
    "hintEn": "Sacrifice queen then rook on d8."
  },
  {
    "id": "m3-bt-7",
    "rating": 1700,
    "theme": "mate3",
    "titleDe": "Dreifach-Batterie D8",
    "titleEn": "Triple Battery D8",
    "fen": "rr5k/6pp/8/8/8/3Q4/3R1PPP/3R2K1 w - - 0 1",
    "solution": [
      "d3d8",
      "b8d8",
      "d2d8",
      "a8d8",
      "d1d8"
    ],
    "hintDe": "Opfere Dame und Turm nacheinander auf d8.",
    "hintEn": "Sacrifice queen then rook on d8."
  },
  {
    "id": "fk-07",
    "rating": 880,
    "theme": "fork",
    "titleDe": "Springer-Gabel g7",
    "titleEn": "Knight Fork g7",
    "fen": "4k2r/8/8/5N2/8/8/8/6K1 w - - 0 1",
    "solution": [
      "f5g7"
    ],
    "hintDe": "Greife zwei wertvolle Figuren gleichzeitig an!",
    "hintEn": "Attack two valuable pieces simultaneously!"
  },
  {
    "id": "fk-08",
    "rating": 910,
    "theme": "fork",
    "titleDe": "Gabel f7",
    "titleEn": "Fork f7",
    "fen": "4k3/2q5/8/6N1/8/8/8/6K1 w - - 0 1",
    "solution": [
      "g5f7"
    ],
    "hintDe": "Greife zwei wertvolle Figuren gleichzeitig an!",
    "hintEn": "Attack two valuable pieces simultaneously!"
  },
  {
    "id": "fk-09",
    "rating": 940,
    "theme": "fork",
    "titleDe": "Springer-Gabel f6",
    "titleEn": "Knight Fork f6",
    "fen": "4k2r/8/8/8/4N3/8/8/6K1 w - - 0 1",
    "solution": [
      "e4f6"
    ],
    "hintDe": "Greife zwei wertvolle Figuren gleichzeitig an!",
    "hintEn": "Attack two valuable pieces simultaneously!"
  },
  {
    "id": "fk-10",
    "rating": 970,
    "theme": "fork",
    "titleDe": "Gabel c5",
    "titleEn": "Fork c5",
    "fen": "4k3/r7/8/8/4N3/8/8/6K1 w - - 0 1",
    "solution": [
      "e4c5"
    ],
    "hintDe": "Greife zwei wertvolle Figuren gleichzeitig an!",
    "hintEn": "Attack two valuable pieces simultaneously!"
  },
  {
    "id": "fk-11",
    "rating": 1000,
    "theme": "fork",
    "titleDe": "König-Turm-Gabel",
    "titleEn": "Royal Rook Fork",
    "fen": "4r1k1/8/8/3N4/8/8/8/6K1 w - - 0 1",
    "solution": [
      "d5f6"
    ],
    "hintDe": "Greife zwei wertvolle Figuren gleichzeitig an!",
    "hintEn": "Attack two valuable pieces simultaneously!"
  },
  {
    "id": "fk-12",
    "rating": 1030,
    "theme": "fork",
    "titleDe": "Gabel b6",
    "titleEn": "Fork b6",
    "fen": "r1k5/8/8/3N4/8/8/8/6K1 w - - 0 1",
    "solution": [
      "d5b6"
    ],
    "hintDe": "Greife zwei wertvolle Figuren gleichzeitig an!",
    "hintEn": "Attack two valuable pieces simultaneously!"
  },
  {
    "id": "fk-13",
    "rating": 1060,
    "theme": "fork",
    "titleDe": "Dame-Gabel e5",
    "titleEn": "Queen Fork e5",
    "fen": "6k1/3q4/8/8/2N5/8/8/6K1 w - - 0 1",
    "solution": [
      "c4e5"
    ],
    "hintDe": "Greife zwei wertvolle Figuren gleichzeitig an!",
    "hintEn": "Attack two valuable pieces simultaneously!"
  },
  {
    "id": "fk-14",
    "rating": 1090,
    "theme": "fork",
    "titleDe": "Bauern-Gabel e5",
    "titleEn": "Pawn Fork e5",
    "fen": "4k3/8/3n1b2/8/4P3/8/8/6K1 w - - 0 1",
    "solution": [
      "e4e5"
    ],
    "hintDe": "Greife zwei wertvolle Figuren gleichzeitig an!",
    "hintEn": "Attack two valuable pieces simultaneously!"
  },
  {
    "id": "fk-15",
    "rating": 1120,
    "theme": "fork",
    "titleDe": "Bauern-Gabel c5",
    "titleEn": "Pawn Fork c5",
    "fen": "4k3/8/1r1n4/8/2P5/8/8/6K1 w - - 0 1",
    "solution": [
      "c4c5"
    ],
    "hintDe": "Greife zwei wertvolle Figuren gleichzeitig an!",
    "hintEn": "Attack two valuable pieces simultaneously!"
  },
  {
    "id": "pn-06",
    "rating": 1040,
    "theme": "pin",
    "titleDe": "e-Linien-Fessel",
    "titleEn": "e-File Pin",
    "fen": "4k3/8/4r3/8/8/8/8/4R1K1 w - - 0 1",
    "solution": [
      "e1e6"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "pn-07",
    "rating": 1070,
    "theme": "pin",
    "titleDe": "Diagonal-Fessel Dame",
    "titleEn": "Diagonal Queen Pin",
    "fen": "8/7k/8/5q2/8/8/2B5/6K1 w - - 0 1",
    "solution": [
      "c2f5"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "pn-08",
    "rating": 1100,
    "theme": "pin",
    "titleDe": "Gefesselter Springer",
    "titleEn": "Pinned Knight",
    "fen": "6k1/8/4n3/8/2B5/8/8/6K1 w - - 0 1",
    "solution": [
      "c4e6"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "pn-09",
    "rating": 1140,
    "theme": "pin",
    "titleDe": "Turm holt Dame",
    "titleEn": "Rook Wins Queen",
    "fen": "4k3/8/8/4q3/8/8/8/4R1K1 w - - 0 1",
    "solution": [
      "e1e5"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "pn-10",
    "rating": 1180,
    "theme": "pin",
    "titleDe": "Läufer holt Turm",
    "titleEn": "Bishop Wins Rook",
    "fen": "k7/1r6/8/3B4/8/8/8/6K1 w - - 0 1",
    "solution": [
      "d5b7"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "pn-11",
    "rating": 1220,
    "theme": "pin",
    "titleDe": "d-Linien-Fessel",
    "titleEn": "d-File Pin",
    "fen": "3k4/8/8/3r4/8/8/3Q4/6K1 w - - 0 1",
    "solution": [
      "d2d5"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "pn-12",
    "rating": 1260,
    "theme": "pin",
    "titleDe": "Fesselung f7",
    "titleEn": "Pin on f7",
    "fen": "6k1/5r2/8/3B4/8/8/8/6K1 w - - 0 1",
    "solution": [
      "d5f7"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "pn-13",
    "rating": 1300,
    "theme": "pin",
    "titleDe": "b-Linien-Fessel",
    "titleEn": "b-File Pin",
    "fen": "1k6/8/8/1q6/8/8/8/1R4K1 w - - 0 1",
    "solution": [
      "b1b5"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "pn-14",
    "rating": 1340,
    "theme": "pin",
    "titleDe": "Eck-Fessel g7",
    "titleEn": "Corner Pin g7",
    "fen": "7k/6r1/8/4B3/8/8/8/6K1 w - - 0 1",
    "solution": [
      "e5g7"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "pn-15",
    "rating": 1380,
    "theme": "pin",
    "titleDe": "f-Linien-Fessel",
    "titleEn": "f-File Pin",
    "fen": "5k2/8/8/8/5q2/8/8/5RK1 w - - 0 1",
    "solution": [
      "f1f4"
    ],
    "hintDe": "Schlage die gefesselte Figur auf der Linie/Diagonale.",
    "hintEn": "Capture the pinned piece along the line or diagonal."
  },
  {
    "id": "sk-05",
    "rating": 1110,
    "theme": "skewer",
    "titleDe": "Reihen-Spieß",
    "titleEn": "Rank Skewer",
    "fen": "k7/8/8/8/r7/8/7R/6K1 w - - 0 1",
    "solution": [
      "h2h8"
    ],
    "hintDe": "Gib Schach und spieße die Figur dahinter auf.",
    "hintEn": "Give check and skewer the piece behind the king."
  },
  {
    "id": "sk-06",
    "rating": 1140,
    "theme": "skewer",
    "titleDe": "Spieß a8–g8",
    "titleEn": "Skewer a8–g8",
    "fen": "2q3k1/8/8/8/8/8/R7/6K1 w - - 0 1",
    "solution": [
      "a2a8"
    ],
    "hintDe": "Gib Schach und spieße die Figur dahinter auf.",
    "hintEn": "Give check and skewer the piece behind the king."
  },
  {
    "id": "sk-07",
    "rating": 1180,
    "theme": "skewer",
    "titleDe": "Turmspieß b8",
    "titleEn": "Rook Skewer b8",
    "fen": "2r4k/8/8/8/8/8/8/1R4K1 w - - 0 1",
    "solution": [
      "b1b8"
    ],
    "hintDe": "Gib Schach und spieße die Figur dahinter auf.",
    "hintEn": "Give check and skewer the piece behind the king."
  },
  {
    "id": "sk-09",
    "rating": 1260,
    "theme": "skewer",
    "titleDe": "Damenspieß",
    "titleEn": "Queen Skewer",
    "fen": "8/8/8/2k4q/8/8/8/1Q4K1 w - - 0 1",
    "solution": [
      "b1b5"
    ],
    "hintDe": "Gib Schach und spieße die Figur dahinter auf.",
    "hintEn": "Give check and skewer the piece behind the king."
  },
  {
    "id": "sk-10",
    "rating": 1300,
    "theme": "skewer",
    "titleDe": "Linien-Spieß g4",
    "titleEn": "Line Skewer g4",
    "fen": "6q1/8/8/8/6k1/8/8/R5K1 w - - 0 1",
    "solution": [
      "a1a4"
    ],
    "hintDe": "Gib Schach und spieße die Figur dahinter auf.",
    "hintEn": "Give check and skewer the piece behind the king."
  },
  {
    "id": "sk-13",
    "rating": 1420,
    "theme": "skewer",
    "titleDe": "Damen-Reihenspieß",
    "titleEn": "Queen Rank Skewer",
    "fen": "8/8/4k2r/8/8/8/8/2Q3K1 w - - 0 1",
    "solution": [
      "c1c6"
    ],
    "hintDe": "Gib Schach und spieße die Figur dahinter auf.",
    "hintEn": "Give check and skewer the piece behind the king."
  },
  {
    "id": "dc-01",
    "rating": 1170,
    "theme": "discovered",
    "titleDe": "Abzug mit Läufer",
    "titleEn": "Bishop Discovery",
    "fen": "4k3/8/8/7q/4B3/8/8/4R1K1 w - - 0 1",
    "solution": [
      "e4h7"
    ],
    "hintDe": "Zieh die vordere Figur weg und öffne das Abzugsschach.",
    "hintEn": "Move the front piece to unleash a discovered check."
  },
  {
    "id": "dc-03",
    "rating": 1240,
    "theme": "discovered",
    "titleDe": "Springer öffnet e-Linie",
    "titleEn": "Knight Uncovers e-File",
    "fen": "4k3/8/2r5/4N3/8/8/8/4Q1K1 w - - 0 1",
    "solution": [
      "e5c6"
    ],
    "hintDe": "Zieh die vordere Figur weg und öffne das Abzugsschach.",
    "hintEn": "Move the front piece to unleash a discovered check."
  },
  {
    "id": "dc-04",
    "rating": 1280,
    "theme": "discovered",
    "titleDe": "g-Linien-Abzug",
    "titleEn": "g-File Discovery",
    "fen": "3q2k1/8/8/6B1/8/8/8/1K4R1 w - - 0 1",
    "solution": [
      "g5f6"
    ],
    "hintDe": "Zieh die vordere Figur weg und öffne das Abzugsschach.",
    "hintEn": "Move the front piece to unleash a discovered check."
  },
  {
    "id": "dc-05",
    "rating": 1320,
    "theme": "discovered",
    "titleDe": "Diagonales Abzugsschach",
    "titleEn": "Diagonal Discovery",
    "fen": "7k/8/8/r3N3/8/2B5/8/6K1 w - - 0 1",
    "solution": [
      "e5f7"
    ],
    "hintDe": "Zieh die vordere Figur weg und öffne das Abzugsschach.",
    "hintEn": "Move the front piece to unleash a discovered check."
  },
  {
    "id": "dc-06",
    "rating": 1360,
    "theme": "discovered",
    "titleDe": "Abzug lange Diagonale",
    "titleEn": "Long Diagonal Discovery",
    "fen": "k7/8/7q/3N4/8/8/6B1/6K1 w - - 0 1",
    "solution": [
      "d5b6"
    ],
    "hintDe": "Zieh die vordere Figur weg und öffne das Abzugsschach.",
    "hintEn": "Move the front piece to unleash a discovered check."
  },
  {
    "id": "dc-07",
    "rating": 1400,
    "theme": "discovered",
    "titleDe": "f-Linien-Abzug",
    "titleEn": "f-File Discovery",
    "fen": "5k2/8/8/5N2/1q6/8/8/5RK1 w - - 0 1",
    "solution": [
      "f5d6"
    ],
    "hintDe": "Zieh die vordere Figur weg und öffne das Abzugsschach.",
    "hintEn": "Move the front piece to unleash a discovered check."
  },
  {
    "id": "dc-09",
    "rating": 1480,
    "theme": "discovered",
    "titleDe": "Doppeldrohung Abzug",
    "titleEn": "Double Discovery",
    "fen": "7k/8/5N2/8/1r1Q4/8/8/6K1 w - - 0 1",
    "solution": [
      "f6e8"
    ],
    "hintDe": "Zieh die vordere Figur weg und öffne das Abzugsschach.",
    "hintEn": "Move the front piece to unleash a discovered check."
  },
  {
    "id": "sc-01",
    "rating": 1360,
    "theme": "sacrifice",
    "titleDe": "Läuferopfer f7",
    "titleEn": "Bishop Sac f7",
    "fen": "6k1/5ppp/8/4N3/2B5/8/8/3QR1K1 w - - 0 1",
    "solution": [
      "c4f7"
    ],
    "hintDe": "Prüfe das durchschlagende Opfer!",
    "hintEn": "Find the decisive sacrifice!"
  },
  {
    "id": "sc-02",
    "rating": 1400,
    "theme": "sacrifice",
    "titleDe": "Damenopfer h7",
    "titleEn": "Queen Sac h7",
    "fen": "6rk/5ppp/8/7Q/8/3B4/8/6K1 w - - 0 1",
    "solution": [
      "h5h7"
    ],
    "hintDe": "Prüfe das durchschlagende Opfer!",
    "hintEn": "Find the decisive sacrifice!"
  },
  {
    "id": "sc-03",
    "rating": 1440,
    "theme": "sacrifice",
    "titleDe": "Opfer auf c8",
    "titleEn": "Sacrifice c8",
    "fen": "5rk1/5ppp/8/8/3N4/8/2Q5/3R2K1 w - - 0 1",
    "solution": [
      "c2c8"
    ],
    "hintDe": "Prüfe das durchschlagende Opfer!",
    "hintEn": "Find the decisive sacrifice!"
  },
  {
    "id": "sc-04",
    "rating": 1480,
    "theme": "sacrifice",
    "titleDe": "Springer-Ablenkung",
    "titleEn": "Knight Deflection",
    "fen": "3r2k1/5ppp/4N3/8/8/8/8/R2R2K1 w - - 0 1",
    "solution": [
      "e6f8"
    ],
    "hintDe": "Prüfe das durchschlagende Opfer!",
    "hintEn": "Find the decisive sacrifice!"
  },
  {
    "id": "sc-05",
    "rating": 1520,
    "theme": "sacrifice",
    "titleDe": "Angriff auf f7",
    "titleEn": "Strike on f7",
    "fen": "3qr1k1/5ppp/8/7Q/2B5/8/8/6K1 w - - 0 1",
    "solution": [
      "h5f7"
    ],
    "hintDe": "Prüfe das durchschlagende Opfer!",
    "hintEn": "Find the decisive sacrifice!"
  },
  {
    "id": "sc-06",
    "rating": 1560,
    "theme": "sacrifice",
    "titleDe": "Läufer bricht f7",
    "titleEn": "Bishop Smashes f7",
    "fen": "6k1/5ppp/7q/3B4/2R5/8/8/4R1K1 w - - 0 1",
    "solution": [
      "d5f7"
    ],
    "hintDe": "Prüfe das durchschlagende Opfer!",
    "hintEn": "Find the decisive sacrifice!"
  },
  {
    "id": "sc-08",
    "rating": 1640,
    "theme": "sacrifice",
    "titleDe": "Springeropfer f7",
    "titleEn": "Knight Sac f7",
    "fen": "5rk1/5ppp/8/6N1/2B5/5N2/8/6K1 w - - 0 1",
    "solution": [
      "g5f7"
    ],
    "hintDe": "Prüfe das durchschlagende Opfer!",
    "hintEn": "Find the decisive sacrifice!"
  },
  {
    "id": "sc-09",
    "rating": 1680,
    "theme": "sacrifice",
    "titleDe": "Dame bricht f7",
    "titleEn": "Queen Smashes f7",
    "fen": "3q2k1/5ppp/8/7Q/8/1B6/8/6K1 w - - 0 1",
    "solution": [
      "h5f7"
    ],
    "hintDe": "Prüfe das durchschlagende Opfer!",
    "hintEn": "Find the decisive sacrifice!"
  },
  {
    "id": "sc-10",
    "rating": 1720,
    "theme": "sacrifice",
    "titleDe": "Turmopfer f8",
    "titleEn": "Rook Sac f8",
    "fen": "2r4k/5Rpp/8/8/3B4/8/8/5RK1 w - - 0 1",
    "solution": [
      "f7f8"
    ],
    "hintDe": "Prüfe das durchschlagende Opfer!",
    "hintEn": "Find the decisive sacrifice!"
  },
  {
    "id": "eg-01",
    "rating": 900,
    "theme": "endgame",
    "titleDe": "Umwandlung zur Dame",
    "titleEn": "Pawn Promotion",
    "fen": "8/4P3/5K2/8/8/8/8/7k w - - 0 1",
    "solution": [
      "e7e8q"
    ],
    "hintDe": "Führe den Freibauern entscheidend nach vorn.",
    "hintEn": "Push your passed pawn decisively."
  },
  {
    "id": "eg-04",
    "rating": 1020,
    "theme": "endgame",
    "titleDe": "Freibauer vorwärts",
    "titleEn": "Advance Passed Pawn",
    "fen": "4k3/8/3PK3/8/8/8/8/8 w - - 0 1",
    "solution": [
      "d6d7"
    ],
    "hintDe": "Führe den Freibauern entscheidend nach vorn.",
    "hintEn": "Push your passed pawn decisively."
  },
  {
    "id": "eg-05",
    "rating": 1060,
    "theme": "endgame",
    "titleDe": "Gleich ist Dame!",
    "titleEn": "Almost Queening",
    "fen": "8/8/6P1/5K1k/8/8/8/8 w - - 0 1",
    "solution": [
      "g6g7"
    ],
    "hintDe": "Führe den Freibauern entscheidend nach vorn.",
    "hintEn": "Push your passed pawn decisively."
  },
  {
    "id": "eg-06",
    "rating": 1120,
    "theme": "endgame",
    "titleDe": "Schlüsselstellung",
    "titleEn": "Key Squares",
    "fen": "3k4/8/4K3/4P3/8/8/8/8 w - - 0 1",
    "solution": [
      "e6d6"
    ],
    "hintDe": "Führe den Freibauern entscheidend nach vorn.",
    "hintEn": "Push your passed pawn decisively."
  },
  {
    "id": "eg-07",
    "rating": 1180,
    "theme": "endgame",
    "titleDe": "Opposition halten",
    "titleEn": "Hold Opposition",
    "fen": "8/4k3/8/4K3/3P4/8/8/8 w - - 0 1",
    "solution": [
      "d4d5"
    ],
    "hintDe": "Führe den Freibauern entscheidend nach vorn.",
    "hintEn": "Push your passed pawn decisively."
  },
  {
    "id": "eg-08",
    "rating": 1240,
    "theme": "endgame",
    "titleDe": "Rennen gewonnen",
    "titleEn": "Won the Race",
    "fen": "7k/2P5/5K2/8/8/8/1r6/8 w - - 0 1",
    "solution": [
      "c7c8q"
    ],
    "hintDe": "Führe den Freibauern entscheidend nach vorn.",
    "hintEn": "Push your passed pawn decisively."
  },
  {
    "id": "eg-11",
    "rating": 1420,
    "theme": "endgame",
    "titleDe": "Durchbruch e7+",
    "titleEn": "Breakthrough e7+",
    "fen": "5k2/8/3KP3/8/6p1/8/8/8 w - - 0 1",
    "solution": [
      "e6e7"
    ],
    "hintDe": "Führe den Freibauern entscheidend nach vorn.",
    "hintEn": "Push your passed pawn decisively."
  },
  {
    "id": "eg-12",
    "rating": 1480,
    "theme": "endgame",
    "titleDe": "Endspiel-Triumph",
    "titleEn": "Endgame Triumph",
    "fen": "8/8/kP6/2K4p/8/8/8/8 w - - 0 1",
    "solution": [
      "b6b7"
    ],
    "hintDe": "Führe den Freibauern entscheidend nach vorn.",
    "hintEn": "Push your passed pawn decisively."
  }
];

export const PUZZLE_THEMES = Object.freeze({
  mate1: { de: 'Matt in 1', en: 'Mate in 1' },
  mate2: { de: 'Matt in 2', en: 'Mate in 2' },
  mate3: { de: 'Matt in 3', en: 'Mate in 3' },
  fork: { de: 'Gabel', en: 'Fork' },
  pin: { de: 'Fesselung', en: 'Pin' },
  skewer: { de: 'Spieß', en: 'Skewer' },
  discovered: { de: 'Abzugsschach', en: 'Discovered' },
  backrank: { de: 'Grundreihe', en: 'Back Rank' },
  sacrifice: { de: 'Opfer', en: 'Sacrifice' },
  endgame: { de: 'Endspiel', en: 'Endgame' }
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

const matchesUciMove = (candidateUci, played) => {
  if (!candidateUci || !played) return false;
  const target = String(candidateUci).toLowerCase();
  const base = `${played.from}${played.to}`.toLowerCase();
  if (target.length === 4) return base === target;
  return `${base}${String(played.promotion || '').toLowerCase()}` === target;
};

/**
 * Validates a player move in a tactical puzzle.
 * - Any legal move delivering immediate checkmate is ALWAYS accepted as solved.
 * - Supports primary puzzle.solution, optional puzzle.altMoves[stepIndex],
 *   and optional puzzle.altSolutions (array of alternative UCI lines).
 */
export const evaluatePuzzleMove = (chess, puzzle, stepIndex, moveInput, playedMoves = []) => {
  if (!chess || !puzzle || !moveInput?.from || !moveInput?.to) {
    return { status: 'illegal' };
  }
  const promotion = moveInput.promotion || 'q';
  const ChessCtor = chess.constructor;
  const probe = new ChessCtor(chess.fen());
  let moved = null;
  try {
    moved = probe.move({ from: moveInput.from, to: moveInput.to, promotion });
  } catch {
    return { status: 'illegal' };
  }
  if (!moved) return { status: 'illegal' };

  const played = { from: moved.from, to: moved.to, promotion: moved.promotion || '' };
  const playedUci = `${moved.from}${moved.to}${moved.promotion || ''}`;

  // Chess.com & Lichess rule: ANY immediate checkmate always solves the puzzle!
  if (probe.isCheckmate()) {
    return { status: 'solved', move: moved, uci: playedUci, reason: 'checkmate' };
  }

  // Check primary solution line
  const primary = puzzle.solution || [];
  if (matchesUciMove(primary[stepIndex], played)) {
    if (stepIndex + 1 >= primary.length) {
      return { status: 'solved', move: moved, uci: playedUci, reason: 'solution' };
    }
    return { status: 'correct_step', move: moved, uci: playedUci, reply: primary[stepIndex + 1] };
  }

  // Check per-step altMoves override (e.g. puzzle.altMoves = { 2: ['f7f8', 'f7g8'] })
  const stepAlts = puzzle.altMoves?.[stepIndex];
  if (Array.isArray(stepAlts) && stepAlts.some((uci) => matchesUciMove(uci, played))) {
    if (stepIndex + 1 >= primary.length) {
      return { status: 'solved', move: moved, uci: playedUci, reason: 'altMove' };
    }
    return { status: 'correct_step', move: moved, uci: playedUci, reply: primary[stepIndex + 1] };
  }

  // Check full alternative solution lines
  if (Array.isArray(puzzle.altSolutions)) {
    for (const line of puzzle.altSolutions) {
      if (!Array.isArray(line) || line.length <= stepIndex) continue;
      let prefixOk = true;
      for (let i = 0; i < stepIndex; i += 1) {
        if (playedMoves[i] && String(playedMoves[i]).slice(0, 4) !== String(line[i]).slice(0, 4)) {
          prefixOk = false;
          break;
        }
      }
      if (prefixOk && matchesUciMove(line[stepIndex], played)) {
        if (stepIndex + 1 >= line.length) {
          return { status: 'solved', move: moved, uci: playedUci, reason: 'altSolution' };
        }
        return { status: 'correct_step', move: moved, uci: playedUci, reply: line[stepIndex + 1] };
      }
    }
  }

  return { status: 'wrong', move: moved, uci: playedUci };
};

