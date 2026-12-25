// Curated ECO Opening Book (UCI move sequences)
const RAW_OPENINGS = [
  { eco: 'A00', de: 'Polnische Eröffnung', en: 'Polish Opening', moves: 'b2b4' },
  { eco: 'A00', de: 'Larsen-Eröffnung', en: 'Larsen Opening', moves: 'b2b3' },
  { eco: 'A00', de: 'Bird-Eröffnung', en: 'Bird Opening', moves: 'f2f4' },
  { eco: 'A04', de: 'Réti-Eröffnung', en: 'Réti Opening', moves: 'g1f3' },
  { eco: 'A05', de: 'Réti-Eröffnung: Königsindischer Angriff', en: 'Réti: King’s Indian Attack', moves: 'g1f3 g8f6 g2g3' },
  { eco: 'A06', de: 'Zukertort-Eröffnung', en: 'Zukertort Opening', moves: 'g1f3 d7d5' },
  { eco: 'A10', de: 'Englische Eröffnung', en: 'English Opening', moves: 'c2c4' },
  { eco: 'A15', de: 'Englische Eröffnung: Anglo-Indisch', en: 'English: Anglo-Indian', moves: 'c2c4 g8f6' },
  { eco: 'A20', de: 'Englische Eröffnung: Umgekehrter Sizilianer', en: 'English: Reversed Sicilian', moves: 'c2c4 e7e5' },
  { eco: 'A22', de: 'Englisch: Zwei-Springer-Variante', en: 'English: Two Knights', moves: 'c2c4 e7e5 b1c3 g8f6' },
  { eco: 'A30', de: 'Englisch: Symmetrische Variante', en: 'English: Symmetrical', moves: 'c2c4 c7c5' },
  { eco: 'A40', de: 'Damenbauernspiel', en: 'Queen’s Pawn Game', moves: 'd2d4' },
  { eco: 'A43', de: 'Alte Benoni-Verteidigung', en: 'Old Benoni Defense', moves: 'd2d4 c7c5' },
  { eco: 'A45', de: 'Trompowsky-Angriff', en: 'Trompowsky Attack', moves: 'd2d4 g8f6 c1g5' },
  { eco: 'A46', de: 'Torre-Angriff', en: 'Torre Attack', moves: 'd2d4 g8f6 g1f3 e7e6 c1g5' },
  { eco: 'A52', de: 'Budapester Gambit', en: 'Budapest Gambit', moves: 'd2d4 g8f6 c2c4 e7e5' },
  { eco: 'A57', de: 'Wolga-Gambit (Benko)', en: 'Benko Gambit', moves: 'd2d4 g8f6 c2c4 c7c5 d4d5 b7b5' },
  { eco: 'A60', de: 'Moderne Benoni-Verteidigung', en: 'Modern Benoni', moves: 'd2d4 g8f6 c2c4 c7c5 d4d5 e7e6' },
  { eco: 'A80', de: 'Holländische Verteidigung', en: 'Dutch Defense', moves: 'd2d4 f7f5' },
  { eco: 'A87', de: 'Holländisch: Leningrad-Variante', en: 'Dutch: Leningrad', moves: 'd2d4 f7f5 g2g3 g8f6 f1g2 g7g6' },
  { eco: 'B00', de: 'Königsbauernspiel', en: 'King’s Pawn Game', moves: 'e2e4' },
  { eco: 'B01', de: 'Skandinavische Verteidigung', en: 'Scandinavian Defense', moves: 'e2e4 d7d5' },
  { eco: 'B01', de: 'Skandinavisch: Abtauschvariante', en: 'Scandinavian: Main Line', moves: 'e2e4 d7d5 e4d5 d8d5 b1c3' },
  { eco: 'B02', de: 'Aljechin-Verteidigung', en: 'Alekhine’s Defense', moves: 'e2e4 g8f6' },
  { eco: 'B03', de: 'Aljechin: Vierbauernangriff', en: 'Alekhine: Four Pawns Attack', moves: 'e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 c2c4 d5b6 f2f4' },
  { eco: 'B06', de: 'Moderne Verteidigung', en: 'Modern Defense', moves: 'e2e4 g7g6' },
  { eco: 'B07', de: 'Pirc-Verteidigung', en: 'Pirc Defense', moves: 'e2e4 d7d6 d2d4 g8f6 b1c3' },
  { eco: 'B09', de: 'Pirc: Österreichischer Angriff', en: 'Pirc: Austrian Attack', moves: 'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 f2f4' },
  { eco: 'B10', de: 'Caro-Kann-Verteidigung', en: 'Caro-Kann Defense', moves: 'e2e4 c7c6' },
  { eco: 'B12', de: 'Caro-Kann: Vorstoßvariante', en: 'Caro-Kann: Advance Variation', moves: 'e2e4 c7c6 d2d4 d7d5 e4e5' },
  { eco: 'B13', de: 'Caro-Kann: Abtauschvariante', en: 'Caro-Kann: Exchange Variation', moves: 'e2e4 c7c6 d2d4 d7d5 e4d5 c6d5' },
  { eco: 'B14', de: 'Caro-Kann: Panow-Angriff', en: 'Caro-Kann: Panov Attack', moves: 'e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 c2c4' },
  { eco: 'B15', de: 'Caro-Kann: Hauptvariante', en: 'Caro-Kann: Main Line', moves: 'e2e4 c7c6 d2d4 d7d5 b1c3' },
  { eco: 'B18', de: 'Caro-Kann: Klassische Variante', en: 'Caro-Kann: Classical', moves: 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5' },
  { eco: 'B20', de: 'Sizilianische Verteidigung', en: 'Sicilian Defense', moves: 'e2e4 c7c5' },
  { eco: 'B21', de: 'Sizilianisch: Smith-Morra-Gambit', en: 'Sicilian: Smith-Morra Gambit', moves: 'e2e4 c7c5 d2d4 c5d4 c2c3' },
  { eco: 'B22', de: 'Sizilianisch: Alapin-Variante', en: 'Sicilian: Alapin Variation', moves: 'e2e4 c7c5 c2c3' },
  { eco: 'B23', de: 'Geschlossener Sizilianer', en: 'Closed Sicilian', moves: 'e2e4 c7c5 b1c3' },
  { eco: 'B27', de: 'Sizilianisch: Offene Variante', en: 'Open Sicilian', moves: 'e2e4 c7c5 g1f3' },
  { eco: 'B30', de: 'Sizilianisch: Rossolimo-Angriff', en: 'Sicilian: Rossolimo', moves: 'e2e4 c7c5 g1f3 b8c6 f1b5' },
  { eco: 'B32', de: 'Sizilianisch: Offener Sizilianer', en: 'Open Sicilian', moves: 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4' },
  { eco: 'B33', de: 'Sizilianisch: Sweschnikow-Variante', en: 'Sicilian: Sveshnikov', moves: 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5' },
  { eco: 'B35', de: 'Sizilianisch: Beschleunigter Drache', en: 'Sicilian: Accelerated Dragon', moves: 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6' },
  { eco: 'B40', de: 'Sizilianisch: Französische Variante', en: 'Sicilian: French Variation', moves: 'e2e4 c7c5 g1f3 e7e6' },
  { eco: 'B44', de: 'Sizilianisch: Taimanow-Variante', en: 'Sicilian: Taimanov', moves: 'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 b8c6' },
  { eco: 'B50', de: 'Sizilianisch: 2...d6', en: 'Sicilian: 2...d6', moves: 'e2e4 c7c5 g1f3 d7d6' },
  { eco: 'B52', de: 'Sizilianisch: Moskauer Variante', en: 'Sicilian: Moscow', moves: 'e2e4 c7c5 g1f3 d7d6 f1b5' },
  { eco: 'B70', de: 'Sizilianisch: Drachenvariante', en: 'Sicilian: Dragon Variation', moves: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6' },
  { eco: 'B76', de: 'Sizilianisch: Drache (Jugoslawischer Angriff)', en: 'Sicilian: Yugoslav Attack', moves: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 c1e3 f8g7 f2f3' },
  { eco: 'B80', de: 'Sizilianisch: Scheveninger Variante', en: 'Sicilian: Scheveningen', moves: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e6' },
  { eco: 'B90', de: 'Sizilianisch: Najdorf-Variante', en: 'Sicilian: Najdorf Variation', moves: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6' },
  { eco: 'C00', de: 'Französische Verteidigung', en: 'French Defense', moves: 'e2e4 e7e6' },
  { eco: 'C01', de: 'Französisch: Abtauschvariante', en: 'French: Exchange Variation', moves: 'e2e4 e7e6 d2d4 d7d5 e4d5 e6d5' },
  { eco: 'C02', de: 'Französisch: Vorstoßvariante', en: 'French: Advance Variation', moves: 'e2e4 e7e6 d2d4 d7d5 e4e5' },
  { eco: 'C03', de: 'Französisch: Tarrasch-Variante', en: 'French: Tarrasch', moves: 'e2e4 e7e6 d2d4 d7d5 b1d2' },
  { eco: 'C10', de: 'Französisch: Rubinstein/Paulsen', en: 'French: Classical Setup', moves: 'e2e4 e7e6 d2d4 d7d5 b1c3' },
  { eco: 'C11', de: 'Französisch: Klassische Variante', en: 'French: Classical', moves: 'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6' },
  { eco: 'C15', de: 'Französisch: Winawer-Variante', en: 'French: Winawer', moves: 'e2e4 e7e6 d2d4 d7d5 b1c3 f8b4' },
  { eco: 'C20', de: 'Offenes Spiel', en: 'Open Game', moves: 'e2e4 e7e5' },
  { eco: 'C21', de: 'Mittelgambit / Dänisches Gambit', en: 'Center Game', moves: 'e2e4 e7e5 d2d4 e5d4' },
  { eco: 'C23', de: 'Läuferspiel', en: 'Bishop’s Opening', moves: 'e2e4 e7e5 f1c4' },
  { eco: 'C25', de: 'Wiener Partie', en: 'Vienna Game', moves: 'e2e4 e7e5 b1c3' },
  { eco: 'C29', de: 'Wiener Gambit', en: 'Vienna Gambit', moves: 'e2e4 e7e5 b1c3 g8f6 f2f4' },
  { eco: 'C30', de: 'Königsgambit', en: 'King’s Gambit', moves: 'e2e4 e7e5 f2f4' },
  { eco: 'C33', de: 'Angenommenes Königsgambit', en: 'King’s Gambit Accepted', moves: 'e2e4 e7e5 f2f4 e5f4' },
  { eco: 'C40', de: 'Königsspringerspiel', en: 'King’s Knight Opening', moves: 'e2e4 e7e5 g1f3' },
  { eco: 'C41', de: 'Philidor-Verteidigung', en: 'Philidor Defense', moves: 'e2e4 e7e5 g1f3 d7d6' },
  { eco: 'C42', de: 'Russische Verteidigung (Petrow)', en: 'Petrov’s Defense', moves: 'e2e4 e7e5 g1f3 g8f6' },
  { eco: 'C44', de: 'Schottische Partie', en: 'Scotch Game', moves: 'e2e4 e7e5 g1f3 b8c6 d2d4' },
  { eco: 'C45', de: 'Schottisch: Hauptvariante', en: 'Scotch: Main Line', moves: 'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4' },
  { eco: 'C46', de: 'Dreispringerspiel', en: 'Three Knights Opening', moves: 'e2e4 e7e5 g1f3 b8c6 b1c3' },
  { eco: 'C47', de: 'Vierspringerspiel', en: 'Four Knights Game', moves: 'e2e4 e7e5 g1f3 b8c6 b1c3 g8f6' },
  { eco: 'C50', de: 'Italienische Partie', en: 'Italian Game', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4' },
  { eco: 'C51', de: 'Evans-Gambit', en: 'Evans Gambit', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4' },
  { eco: 'C53', de: 'Italienisch: Giuoco Piano', en: 'Giuoco Piano', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5' },
  { eco: 'C54', de: 'Italienisch: Giuoco Pianissimo', en: 'Giuoco Pianissimo', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3' },
  { eco: 'C55', de: 'Zweispringerspiel im Nachzuge', en: 'Two Knights Defense', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6' },
  { eco: 'C57', de: 'Fried-Liver-Angriff (Fegatello)', en: 'Fried Liver Attack', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5' },
  { eco: 'C58', de: 'Zweispringerspiel: Polerio', en: 'Two Knights: Polerio', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 c6a5' },
  { eco: 'C60', de: 'Spanische Partie (Ruy López)', en: 'Ruy López', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5' },
  { eco: 'C65', de: 'Spanisch: Berliner Verteidigung', en: 'Ruy López: Berlin Defense', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6' },
  { eco: 'C68', de: 'Spanisch: Abtauschvariante', en: 'Ruy López: Exchange', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6' },
  { eco: 'C70', de: 'Spanisch: Morphy-Verteidigung', en: 'Ruy López: Morphy Defense', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6' },
  { eco: 'C78', de: 'Spanisch: Archangelsk/Møller', en: 'Ruy López: Closed Setup', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1' },
  { eco: 'C84', de: 'Spanisch: Geschlossene Verteidigung', en: 'Ruy López: Closed', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7' },
  { eco: 'C89', de: 'Spanisch: Marshall-Angriff', en: 'Ruy López: Marshall Attack', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 e8g8 c2c3 d7d5' },
  { eco: 'D00', de: 'Damenbauernspiel: 1...d5', en: 'Queen’s Pawn Game: 1...d5', moves: 'd2d4 d7d5' },
  { eco: 'D01', de: 'Londoner System', en: 'London System', moves: 'd2d4 d7d5 c1f4' },
  { eco: 'D02', de: 'Londoner System', en: 'London System', moves: 'd2d4 d7d5 g1f3 g8f6 c1f4' },
  { eco: 'D02', de: 'Londoner System (Klassisch)', en: 'London System (Classical)', moves: 'd2d4 g8f6 c1f4' },
  { eco: 'D05', de: 'Colle-System', en: 'Colle System', moves: 'd2d4 d7d5 g1f3 g8f6 e2e3' },
  { eco: 'D06', de: 'Damengambit', en: 'Queen’s Gambit', moves: 'd2d4 d7d5 c2c4' },
  { eco: 'D10', de: 'Slawische Verteidigung', en: 'Slav Defense', moves: 'd2d4 d7d5 c2c4 c7c6' },
  { eco: 'D15', de: 'Slawisch: Hauptvariante', en: 'Slav: Main Line', moves: 'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3' },
  { eco: 'D20', de: 'Angenommenes Damengambit', en: 'Queen’s Gambit Accepted', moves: 'd2d4 d7d5 c2c4 d5c4' },
  { eco: 'D30', de: 'Abgelehntes Damengambit', en: 'Queen’s Gambit Declined', moves: 'd2d4 d7d5 c2c4 e7e6' },
  { eco: 'D32', de: 'Tarrasch-Verteidigung', en: 'Tarrasch Defense', moves: 'd2d4 d7d5 c2c4 e7e6 b1c3 c7c5' },
  { eco: 'D35', de: 'Damengambit: Abtauschvariante', en: 'QGD: Exchange Variation', moves: 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c4d5 e6d5' },
  { eco: 'D37', de: 'Abgelehntes Damengambit: Hauptvariante', en: 'QGD: Main Line', moves: 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 g1f3' },
  { eco: 'D43', de: 'Halbslawische Verteidigung', en: 'Semi-Slav Defense', moves: 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 g1f3 c7c6' },
  { eco: 'D70', de: 'Grünfeld-Indische Verteidigung', en: 'Grünfeld Defense', moves: 'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5' },
  { eco: 'D85', de: 'Grünfeld: Abtauschvariante', en: 'Grünfeld: Exchange', moves: 'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5 e2e4' },
  { eco: 'E00', de: 'Katalanische Eröffnung', en: 'Catalan Opening', moves: 'd2d4 g8f6 c2c4 e7e6 g2g3' },
  { eco: 'E12', de: 'Damenindische Verteidigung', en: 'Queen’s Indian Defense', moves: 'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6' },
  { eco: 'E15', de: 'Bogo-Indische Verteidigung', en: 'Bogo-Indian Defense', moves: 'd2d4 g8f6 c2c4 e7e6 g1f3 f8b4' },
  { eco: 'E20', de: 'Nimzo-Indische Verteidigung', en: 'Nimzo-Indian Defense', moves: 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4' },
  { eco: 'E32', de: 'Nimzo-Indisch: Klassisch', en: 'Nimzo-Indian: Classical', moves: 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 d1c2' },
  { eco: 'E46', de: 'Nimzo-Indisch: Rubinstein', en: 'Nimzo-Indian: Rubinstein', moves: 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3' },
  { eco: 'E60', de: 'Königsindische Verteidigung', en: 'King’s Indian Defense', moves: 'd2d4 g8f6 c2c4 g7g6' },
  { eco: 'E70', de: 'Königsindisch: Klassisch', en: 'King’s Indian: Classical', moves: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6' },
  { eco: 'E80', de: 'Königsindisch: Sämisch-Variante', en: 'King’s Indian: Sämisch', moves: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 f2f3' },
  { eco: 'E97', de: 'Königsindisch: Mar-del-Plata', en: 'King’s Indian: Mar del Plata', moves: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5 e1g1 b8c6' }
];

const OPENING_MAP = new Map();
const BOOK_PREFIXES = new Set();

for (const entry of RAW_OPENINGS) {
  const parts = entry.moves.split(' ').filter(Boolean);
  const key = parts.join(' ');
  OPENING_MAP.set(key, { ...entry, plyMatched: parts.length });
  for (let i = 1; i <= parts.length; i += 1) {
    BOOK_PREFIXES.add(parts.slice(0, i).join(' '));
  }
}

export const detectOpening = (uciMoves, lang = 'de') => {
  if (!Array.isArray(uciMoves) || uciMoves.length === 0) return null;
  const maxCheck = Math.min(uciMoves.length, 16);
  for (let len = maxCheck; len >= 1; len -= 1) {
    const key = uciMoves.slice(0, len).join(' ');
    const match = OPENING_MAP.get(key);
    if (match) {
      return {
        eco: match.eco,
        name: lang === 'en' ? match.en : match.de,
        plyMatched: match.plyMatched
      };
    }
  }
  return null;
};

export const isBookMove = (uciMovesUpToPly) => {
  if (!Array.isArray(uciMovesUpToPly) || uciMovesUpToPly.length === 0) return false;
  return BOOK_PREFIXES.has(uciMovesUpToPly.join(' '));
};

export const getAllOpenings = (lang = 'de') =>
  RAW_OPENINGS.map((entry) => ({
    eco: entry.eco,
    name: lang === 'en' ? entry.en : entry.de,
    moves: entry.moves
  }));

export const OPENING_COUNT = RAW_OPENINGS.length;
