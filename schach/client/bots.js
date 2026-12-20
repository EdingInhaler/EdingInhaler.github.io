import { StockfishWorkerController } from './stockfish-uci.js';

export const BOTS = Object.freeze([
  {
    id: 'sepp',
    name: 'Sepp',
    elo: 250,
    avatar: 'SE',
    color: '#96bc4b',
    taglineDe: 'Gerade erst mit Schach angefangen. Spielt gemütlich aus dem Bauch.',
    taglineEn: 'Just started learning chess. Plays relaxed, casual moves.',
    quipsDe: ['Ui, interessanter Zug!', 'Oh, den habe ich nicht gesehen!', 'Hauptsache es macht Spaß!'],
    quipsEn: ['Whoa, interesting move!', 'Oh, I didn’t see that one!', 'As long as it’s fun!'],
    depth: 1,
    skillLevel: 0,
    uciElo: null,
    blunderChance: 0.45
  },
  {
    id: 'leni',
    name: 'Leni',
    elo: 600,
    avatar: 'LE',
    color: '#e6912c',
    taglineDe: 'Kennt die Grundregeln und mag überraschende Bauernvorstöße.',
    taglineEn: 'Knows the basics and enjoys cheeky pawn pushes.',
    quipsDe: ['Schöner Plan!', 'Ich probiere mal was Neues.', 'Achtung auf meine Dame!'],
    quipsEn: ['Nice plan!', 'Let me try something tricky.', 'Watch out for my queen!'],
    depth: 2,
    skillLevel: 2,
    uciElo: null,
    blunderChance: 0.28
  },
  {
    id: 'hannes',
    name: 'Hannes',
    elo: 1000,
    avatar: 'HA',
    color: '#5c8bb0',
    taglineDe: 'Solider Vereinsspieler aus dem Inntal mit Blick für Gabeln.',
    taglineEn: 'Steady club beginner from the Inn Valley who loves forks.',
    quipsDe: ['Guter Kampf auf dem Brett.', 'Rochade nicht vergessen!', 'Das sieht taktisch spannend aus.'],
    quipsEn: ['Good fight on the board.', 'Don’t forget to castle!', 'Things are getting tactical.'],
    depth: 4,
    skillLevel: 5,
    uciElo: null,
    blunderChance: 0.14
  },
  {
    id: 'klara',
    name: 'Klara',
    elo: 1350,
    avatar: 'KL',
    color: '#ee6c4d',
    taglineDe: 'Aktiv, scharf im Mittelspiel und stark bei taktischen Drohungen.',
    taglineEn: 'Active, sharp in the middlegame, and dangerous with tactics.',
    quipsDe: ['Zeit für ein bisschen Druck!', 'Mein Läufer mag diese Diagonale.', 'Rechne genau nach!'],
    quipsEn: ['Time to add some pressure!', 'My bishop loves this diagonal.', 'Calculate carefully!'],
    depth: 6,
    skillLevel: 9,
    uciElo: 1350,
    blunderChance: 0.04
  },
  {
    id: 'markus',
    name: 'Markus',
    elo: 1650,
    avatar: 'MA',
    color: '#1baca6',
    taglineDe: 'Positionssicher, geduldig und nutzt Ungenauigkeiten sofort aus.',
    taglineEn: 'Positional, patient, and quick to punish inaccuracies.',
    quipsDe: ['Das Zentrum gehört mir.', 'Kleiner Vorteil, weiter Druck machen.', 'Stark verteidigt!'],
    quipsEn: ['The center belongs to me.', 'Small edge, keeping up the pressure.', 'Well defended!'],
    depth: 8,
    skillLevel: 12,
    uciElo: 1650,
    blunderChance: 0.0
  },
  {
    id: 'sofia',
    name: 'Sofia',
    elo: 1950,
    avatar: 'SO',
    color: '#c94f7c',
    taglineDe: 'Kompromisslose Angriffsspielerin mit starker Endspieltechnik.',
    taglineEn: 'Relentless attacker with crisp endgame technique.',
    quipsDe: ['Auf geht’s in den Angriff!', 'Ein Fehler kann hier alles entscheiden.', 'Saubere Technik.'],
    quipsEn: ['Let’s launch the attack!', 'One slip could decide this game.', 'Clean technique.'],
    depth: 10,
    skillLevel: 15,
    uciElo: 1950,
    blunderChance: 0.0
  },
  {
    id: 'karl',
    name: 'Karl (IM)',
    elo: 2150,
    avatar: 'IM',
    color: '#a88865',
    taglineDe: 'Internationaler Meister-Stil: tief strategisch und eiskalt präzise.',
    taglineEn: 'IM-style play: deeply strategic and coldly accurate.',
    quipsDe: ['Spannende Stellung!', 'Präzision ist jetzt alles.', 'Hut ab vor diesem Zug!'],
    quipsEn: ['Fascinating position!', 'Precision is everything now.', 'Respect for that move!'],
    depth: 12,
    skillLevel: 18,
    uciElo: 2150,
    blunderChance: 0.0
  },
  {
    id: 'tyrol-gm',
    name: 'Karwendel GM',
    elo: 2350,
    avatar: 'GM',
    color: '#f7c631',
    taglineDe: 'Großmeister-Herausforderung direkt aus dem Karwendel. Fast fehlerfrei.',
    taglineEn: 'Grandmaster challenge straight from the Karwendel peaks.',
    quipsDe: ['Zeig mir deine beste Variante!', 'Kein Raum für Ungenauigkeiten.', 'Eine würdige Partie.'],
    quipsEn: ['Show me your best line!', 'No room for inaccuracies.', 'A worthy game.'],
    depth: 13,
    skillLevel: 20,
    uciElo: 2350,
    blunderChance: 0.0
  }
]);

export const getBotById = (id) => BOTS.find((b) => b.id === id) || BOTS[2];

export class BotEngine {
  constructor() {
    this.controller = null;
    this.activeBotId = null;
  }

  async ensureReady(bot) {
    if (!this.controller || this.controller.cancelled) {
      this.controller = new StockfishWorkerController();
      await this.controller.initialize({ hashMb: 16, multiPv: 1 });
      this.activeBotId = null;
    }
    if (this.activeBotId !== bot.id) {
      this.activeBotId = bot.id;
      if (bot.uciElo && bot.uciElo >= 1320) {
        await this.controller.setOption('UCI_LimitStrength', 'true');
        await this.controller.setOption('UCI_Elo', String(Math.min(3190, Math.max(1320, bot.uciElo))));
      } else {
        await this.controller.setOption('UCI_LimitStrength', 'false');
        await this.controller.setOption('Skill Level', String(bot.skillLevel ?? 5));
      }
    }
  }

  async pickMove(chess, bot) {
    const legal = chess.moves({ verbose: true });
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0];

    if (bot.blunderChance > 0 && Math.random() < bot.blunderChance) {
      return legal[Math.floor(Math.random() * legal.length)];
    }

    await this.ensureReady(bot);
    const search = await this.controller.search(chess.fen(), {
      depth: bot.depth || 4,
      moveTimeMs: bot.depth <= 2 ? 250 : (bot.depth <= 6 ? 450 : 900)
    });
    const uci = search?.bestMove;
    if (uci && uci.length >= 4) {
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promo = uci[4] || undefined;
      const found = legal.find((m) => m.from === from && m.to === to && (!promo || m.promotion === promo));
      if (found) return found;
    }
    return legal[Math.floor(Math.random() * legal.length)];
  }

  terminate() {
    this.controller?.terminate();
    this.controller = null;
    this.activeBotId = null;
  }
}
