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

const BOT_AVATAR_SVG = {
  sepp: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#96bc4b"/><stop offset="1" stop-color="#5d8331"/></linearGradient></defs><rect width="64" height="64" rx="10" fill="url(#g)"/><circle cx="32" cy="36" r="14" fill="#f3d2b3"/><path d="M12 64c2-11 10-16 20-16s18 5 20 16Z" fill="#2f5233"/><path d="M17 28c0-9 7-14 15-14s15 5 15 14Z" fill="#2b4f2b"/><rect x="13" y="25" width="38" height="4.5" rx="2.2" fill="#1e3a1f"/><path d="M41 21c3-8 7-11 11-11-1 6-5 11-10 13Z" fill="#f5e6c8"/><circle cx="27" cy="36" r="2" fill="#2d241e"/><circle cx="37" cy="36" r="2" fill="#2d241e"/><path d="M27 42c3 3 7 3 10 0" stroke="#7a4e36" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  leni: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f2a241"/><stop offset="1" stop-color="#c96b1b"/></linearGradient></defs><rect width="64" height="64" rx="10" fill="url(#g)"/><circle cx="48" cy="24" r="9" fill="#5b3421"/><path d="M12 64c2-11 10-16 20-16s18 5 20 16Z" fill="#3b2820"/><circle cx="32" cy="35" r="14" fill="#f6d5b8"/><path d="M17 33c0-11 6-18 15-18s15 7 15 18c-4-7-10-10-15-10s-11 3-15 10Z" fill="#5b3421"/><circle cx="26.5" cy="36" r="4.8" fill="none" stroke="#2c2420" stroke-width="2"/><circle cx="37.5" cy="36" r="4.8" fill="none" stroke="#2c2420" stroke-width="2"/><line x1="31.3" y1="36" x2="32.7" y2="36" stroke="#2c2420" stroke-width="2"/><circle cx="26.5" cy="36" r="1.6" fill="#2c2420"/><circle cx="37.5" cy="36" r="1.6" fill="#2c2420"/><path d="M28 43c2.5 2 5.5 2 8 0" stroke="#8a4b32" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`,
  hannes: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6fa0c7"/><stop offset="1" stop-color="#3b6385"/></linearGradient></defs><rect width="64" height="64" rx="10" fill="url(#g)"/><path d="M11 64c2-11 10-16 21-16s19 5 21 16Z" fill="#233747"/><path d="M27 48l5 9 5-9Z" fill="#eef3f7"/><circle cx="32" cy="33" r="14" fill="#ebc6a2"/><path d="M18 30c1-10 7-15 14-15s13 5 14 15c-4-5-9-7-14-7s-10 2-14 7Z" fill="#4f3728"/><path d="M19 37c1 9 6 14 13 14s12-5 13-14c-3 3-7 5-13 5s-10-2-13-5Z" fill="#4f3728"/><circle cx="27" cy="33" r="1.9" fill="#231c18"/><circle cx="37" cy="33" r="1.9" fill="#231c18"/><path d="M27 42h10" stroke="#8c5a44" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  klara: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f07c5f"/><stop offset="1" stop-color="#b8422b"/></linearGradient></defs><rect width="64" height="64" rx="10" fill="url(#g)"/><path d="M15 36c0-13 7-22 17-22s17 9 17 22v12H15Z" fill="#2c1d24"/><path d="M12 64c2-11 10-16 20-16s18 5 20 16Z" fill="#212529"/><polygon points="32,48 29,55 33,55 31,61 36,53 32,53" fill="#f7c631"/><circle cx="32" cy="34" r="13.2" fill="#f5d7c4"/><path d="M19 30c4-6 9-9 17-9 4 0 8 2 10 6-3-2-7-2-12 0-6 2-10 3-15 3Z" fill="#2c1d24"/><circle cx="27" cy="35" r="1.9" fill="#261c18"/><circle cx="37" cy="35" r="1.9" fill="#261c18"/><path d="M27 41.5c3 1.8 7 1.2 9.5-.8" stroke="#99423a" stroke-width="1.9" fill="none" stroke-linecap="round"/></svg>`,
  markus: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#22bfb9"/><stop offset="1" stop-color="#137571"/></linearGradient></defs><rect width="64" height="64" rx="10" fill="url(#g)"/><path d="M12 64c2-11 10-16 20-16s18 5 20 16Z" fill="#1b2629"/><rect x="26" y="45" width="12" height="7" rx="3" fill="#28363a"/><circle cx="32" cy="33" r="13.5" fill="#edd0b2"/><path d="M18 28c1-9 7-14 14-14s13 5 14 14l-5-2-9-2-9 2Z" fill="#2b2623"/><rect x="22" y="31" width="9" height="6.5" rx="2" fill="rgba(255,255,255,0.22)" stroke="#1e1b18" stroke-width="1.8"/><rect x="33" y="31" width="9" height="6.5" rx="2" fill="rgba(255,255,255,0.22)" stroke="#1e1b18" stroke-width="1.8"/><line x1="31" y1="34" x2="33" y2="34" stroke="#1e1b18" stroke-width="1.8"/><circle cx="26.5" cy="34.2" r="1.4" fill="#1e1b18"/><circle cx="37.5" cy="34.2" r="1.4" fill="#1e1b18"/><path d="M28 41.5h8" stroke="#7d523c" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  sofia: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#df6493"/><stop offset="1" stop-color="#8c264e"/></linearGradient></defs><rect width="64" height="64" rx="10" fill="url(#g)"/><path d="M14 38c0-14 8-24 18-24s18 10 18 24v16H14Z" fill="#23161e"/><path d="M12 64c2-11 10-16 20-16s18 5 20 16Z" fill="#2b1723"/><path d="M20 50c4 5 20 5 24 0l-3 8H23Z" fill="#f2c94c" opacity="0.88"/><circle cx="32" cy="34" r="13" fill="#f5d4bd"/><path d="M23 20l4-6 5 5 5-5 4 6Z" fill="#f7c631"/><circle cx="27" cy="34.5" r="1.9" fill="#22171b"/><circle cx="37" cy="34.5" r="1.9" fill="#22171b"/><path d="M27.5 41c3 2.2 6.5 2.2 9 0" stroke="#9e2a4c" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  karl: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c2a17b"/><stop offset="1" stop-color="#785e40"/></linearGradient></defs><rect width="64" height="64" rx="10" fill="url(#g)"/><path d="M12 64c2-11 10-16 20-16s18 5 20 16Z" fill="#262421"/><path d="M25 49l7 6 7-6-3-3h-8Z" fill="#fff"/><polygon points="27,54 32,56.5 27,59" fill="#ca3431"/><polygon points="37,54 32,56.5 37,59" fill="#ca3431"/><circle cx="32" cy="33" r="13.5" fill="#ebd0b5"/><path d="M18 31c1-11 6-16 14-16s13 5 14 16c-3-6-8-9-14-9s-11 3-14 9Z" fill="#cfd4da"/><circle cx="37.5" cy="34" r="5" fill="rgba(255,255,255,0.22)" stroke="#f7c631" stroke-width="1.8"/><line x1="42.5" y1="34" x2="45" y2="44" stroke="#f7c631" stroke-width="1.2"/><circle cx="26.5" cy="34" r="1.8" fill="#222"/><circle cx="37.5" cy="34" r="1.8" fill="#222"/><path d="M25 41c4-2 10-2 14 0" stroke="#9ea4ab" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`,
  'tyrol-gm': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#3c3420"/><stop offset="1" stop-color="#1a1814"/></linearGradient></defs><rect width="64" height="64" rx="10" fill="url(#g)"/><rect x="2" y="2" width="60" height="60" rx="8" fill="none" stroke="#f7c631" stroke-width="2" opacity="0.65"/><path d="M6 50l14-20 8 11 9-16 21 25Z" fill="#2c353d" opacity="0.7"/><path d="M18 46L16 27l9 7 7-13 7 13 9-7-2 19Z" fill="#f7c631"/><path d="M18 46h28v5H18Z" fill="#d9a51d"/><circle cx="25" cy="39" r="2.1" fill="#3c2800"/><circle cx="32" cy="39" r="2.1" fill="#ca3431"/><circle cx="39" cy="39" r="2.1" fill="#3c2800"/><path d="M20 56h24" stroke="#f7c631" stroke-width="2.5" stroke-linecap="round"/></svg>`
};

export const botAvatarUri = (bot) => {
  const id = typeof bot === 'string' ? bot : bot?.id;
  const svg = BOT_AVATAR_SVG[id] || BOT_AVATAR_SVG.hannes;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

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
