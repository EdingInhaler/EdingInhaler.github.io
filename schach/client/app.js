import { Chess } from '/vendor/chess.js';
import { playSound } from './audio.js';
import { ChessBoard } from './board.js';
import { BOTS, BotEngine, getBotById } from './bots.js';
import { getLang, localizeSan, setLang, t } from './i18n.js';
import { detectOpening } from './openings.js';
import { pieceDataUri } from './pieces.js';
import { PremoveQueue, getPremoveTargets as computePremoveTargets } from './premove.js';
import { PUZZLES, PUZZLE_THEMES, computePuzzleElo } from './puzzles.js';
import {
  CLASSIFICATION_ORDER,
  CLASSIFICATIONS,
  PIECE_VALUES,
  formatEvalScore
} from './scoring.js';
import { analyzePgnLocally } from './stockfish-analysis.js';
import {
  ANALYSIS_PRESETS,
  AnalysisCancelledError,
  StockfishWorkerController,
  detectDeviceProfile
} from './stockfish-uci.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const socket = window.io({ autoConnect: true });

const SAMPLE_PGN = `[Event "Terfens Schach Beispiel"]
[White "Anna"]
[Black "Lukas"]
[WhiteElo "1450"]
[BlackElo "1420"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 6. Bg5 h6 7. Bh4 g5 8. Bg3 h5 9. Nxg5 h4 10. Nxf7 Qe7 11. Nxh8 hxg3 12. hxg3 Qh7 13. Nf7 Ng4 14. Qxg4 Bxg4 15. Ng5 1-0`;

const deviceProfile = detectDeviceProfile();
const botEngine = new BotEngine();
const premoveQueue = new PremoveQueue({ maxLength: 10 });

const state = {
  user: null,
  token: localStorage.getItem('schach-session'),
  name: localStorage.getItem('schach-name') || '',
  soundEnabled: localStorage.getItem('schach-sound') !== 'off',
  premovesEnabled: localStorage.getItem('schach-premoves') !== 'off',
  premoveAutoQueen: localStorage.getItem('schach-premove-autoqueen') !== 'off',
  theme: localStorage.getItem('schach-board-theme') || 'green',
  lang: getLang(),
  selectedTimeControl: '3+2',
  playTab: 'play',

  // Active game (online, watch, or bot)
  mode: null, // 'online' | 'watch' | 'bot' | null
  game: null,
  botChess: null,
  activeBot: null,
  botThinking: false,
  color: 'w',
  flipped: false,
  browsePly: null,
  lastPly: 0,
  lastLowTickSec: null,
  clockReceivedAt: Date.now(),
  renderedMovesSig: '',
  queueing: false,
  pendingRoom: null,
  autoJoinedRoom: false,
  autoWatchedRoom: false,

  // Review / Game Review
  review: null,
  reviewIndex: 0,
  reviewFlipped: false,
  showBestArrow: true,
  keyMomentsOnly: false,
  analysisController: null,
  analysisRunId: 0,
  linePlaybackTimer: null,
  retryActive: false,
  exploreChess: null,
  exploreController: null,
  exploreRunId: 0,

  // Puzzles
  puzzleFilter: 'all',
  puzzleIndex: 0,
  puzzleStep: 0,
  puzzleChess: null,
  puzzleHintStage: 0,
  puzzleCompleted: false,
  puzzleElo: Number(localStorage.getItem('schach-puzzle-elo') || 1200),
  puzzleStreak: Number(localStorage.getItem('schach-puzzle-streak') || 0),
  puzzleBest: Number(localStorage.getItem('schach-puzzle-best') || 0),

  // Leaderboard / Archive
  lbCategory: 'blitz',
  archiveTab: 'recent',
  toastTimer: null
};

// -------------------- Utilities --------------------
const showToast = (msg) => {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.remove('visible'), 3200);
};

const formatClock = (ms) => {
  const totalSec = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const playerDisplayName = () => {
  if (state.user?.username) return state.user.username;
  return $('#player-name')?.value?.trim() || state.name || t('guest');
};

const updateProfileChip = () => {
  const name = state.user?.username || state.name || t('guest');
  const initial = name.slice(0, 1).toUpperCase();
  const eloText = state.user ? `Blitz ${state.user.eloBlitz}` : (state.lang === 'en' ? 'Guest mode' : 'Gast-Modus');

  if ($('#profile-name')) $('#profile-name').textContent = name;
  if ($('#avatar')) $('#avatar').textContent = initial;
  if ($('#profile-elo')) $('#profile-elo').textContent = eloText;

  if ($('#sidebar-profile-name')) $('#sidebar-profile-name').textContent = name;
  if ($('#sidebar-avatar')) $('#sidebar-avatar').textContent = initial;
  if ($('#sidebar-profile-elo')) $('#sidebar-profile-elo').textContent = eloText;
};

const setName = (value) => {
  const clean = String(value || '').trim().slice(0, 24);
  state.name = clean;
  localStorage.setItem('schach-name', clean);
  if ($('#player-name')) $('#player-name').value = clean;
  if ($('#settings-name')) $('#settings-name').value = clean;
  updateProfileChip();
};

const applyTheme = (theme) => {
  const valid = ['green', 'wood', 'slate', 'blue'].includes(theme) ? theme : 'green';
  state.theme = valid;
  document.documentElement.dataset.boardTheme = valid;
  localStorage.setItem('schach-board-theme', valid);
  if ($('#board-theme')) $('#board-theme').value = valid;
};

// -------------------- Mobile Drawer --------------------
const openDrawer = () => {
  $('#app-sidebar')?.classList.add('drawer-open');
  if ($('#drawer-backdrop')) $('#drawer-backdrop').hidden = false;
  $('#hamburger-btn')?.setAttribute('aria-expanded', 'true');
  $('#bottom-more-btn')?.setAttribute('aria-expanded', 'true');
};

const closeDrawer = () => {
  $('#app-sidebar')?.classList.remove('drawer-open');
  if ($('#drawer-backdrop')) $('#drawer-backdrop').hidden = true;
  $('#hamburger-btn')?.setAttribute('aria-expanded', 'false');
  $('#bottom-more-btn')?.setAttribute('aria-expanded', 'false');
};

const TC_META = {
  '1+0': { label: '1 Min', group: 'Bullet', icon: 'bullet' },
  '3+0': { label: '3 Min', group: 'Blitz', icon: 'blitz' },
  '3+2': { label: '3 | 2', group: 'Blitz', icon: 'blitz' },
  '5+0': { label: '5 Min', group: 'Blitz', icon: 'blitz' },
  '10+0': { label: '10 Min', group: 'Rapid', icon: 'rapid' },
  '15+10': { label: '15 | 10', group: 'Rapid', icon: 'rapid' }
};

const TC_ICON_SVG = {
  bullet: '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8Z"/></svg>',
  blitz: '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8Z"/></svg>',
  rapid: '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm1 11H7v-2h4V6h2Z"/></svg>'
};

const setClockDisplay = (clockEl, text) => {
  if (!clockEl) return;
  const span = clockEl.querySelector('.clock-time');
  if (span) span.textContent = text;
  else clockEl.textContent = text;
};

const closeTcDropdown = () => {
  const menu = $('#tc-dropdown-menu');
  const btn = $('#tc-dropdown-btn');
  if (menu) menu.hidden = true;
  if (btn) {
    btn.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
  }
};

const updateTcDropdownUI = () => {
  const meta = TC_META[state.selectedTimeControl] || TC_META['3+2'];
  const labelEl = $('#tc-dropdown-label');
  const iconEl = $('#tc-dropdown-icon');
  if (labelEl) labelEl.textContent = `${meta.label}  ${meta.group}`;
  if (iconEl) {
    iconEl.innerHTML = TC_ICON_SVG[meta.icon];
    iconEl.dataset.group = meta.icon;
  }
  $$('.tc-option').forEach((opt) => opt.classList.toggle('active', opt.dataset.control === state.selectedTimeControl));
};

const applyI18n = () => {
  document.documentElement.lang = state.lang;
  $$('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  if ($('#sidebar-lang-toggle')) {
    $('#sidebar-lang-toggle').textContent = state.lang === 'de' ? 'DE / English' : 'EN / Deutsch';
  }
  if ($('#lang-select')) $('#lang-select').value = state.lang;
  if ($('#chat-input')) $('#chat-input').placeholder = t('chat_placeholder');
  if ($('#invite-code')) $('#invite-code').placeholder = t('join_code');

  const depthSel = $('#analysis-strength');
  if (depthSel) {
    for (const opt of depthSel.options) {
      const preset = ANALYSIS_PRESETS[opt.value];
      if (preset) opt.textContent = state.lang === 'en' ? preset.labelEn : preset.labelDe;
    }
  }
  updateTcDropdownUI();
  updateProfileChip();
  updatePremoveBar();
  renderBotsGrid();
  renderLiveBoard();
  renderHomeHub();
  if (state.review) renderReview();
  if (state.puzzleChess) renderPuzzle();
};

const getDailyPuzzleIndex = () => {
  const key = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return PUZZLES.length ? hash % PUZZLES.length : 0;
};

const getRecommendedBot = () => {
  const targetElo = state.user?.eloBlitz || 1000;
  let best = BOTS[2] || BOTS[0];
  let bestDiff = Infinity;
  for (const bot of BOTS) {
    const diff = Math.abs(bot.elo - targetElo);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = bot;
    }
  }
  return best;
};

const sanitizeMiniPgn = (pgn) => {
  const cleaned = String(pgn || '').trim();
  if (!cleaned) return '';
  return cleaned.replace(/\s+\*\s+(1-0|0-1|1\/2-1\/2)\s*$/, ' $1');
};

const buildMiniBoardEl = ({ fen = null, pgn = null, orientation = 'w' } = {}) => {
  const chess = new Chess();
  if (fen) {
    try { chess.load(fen); } catch { /* fallback startpos */ }
  } else if (pgn) {
    try { chess.loadPgn(sanitizeMiniPgn(pgn)); } catch { /* fallback startpos */ }
  }

  const board = chess.board();
  const wrap = document.createElement('div');
  wrap.className = 'mini-board';
  const rows = orientation === 'b' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = orientation === 'b' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  for (const row of rows) {
    for (const col of cols) {
      const sq = document.createElement('div');
      sq.className = `mini-sq ${(row + col) % 2 ? 'dark' : 'light'}`;
      const piece = board[row]?.[col];
      if (piece) {
        const img = document.createElement('img');
        img.src = pieceDataUri(`${piece.color}${piece.type}`);
        img.alt = '';
        img.draggable = false;
        sq.append(img);
      }
      wrap.append(sq);
    }
  }
  return wrap;
};

const renderHomeGames = () => {
  const rowEl = $('#home-games-row');
  const countEl = $('#home-games-count');
  if (!rowEl) return;

  const cards = [];
  if (state.game?.status === 'active') {
    const oppColor = state.color === 'b' ? 'w' : 'b';
    const oppName = state.game.players?.[oppColor]?.name || (state.lang === 'en' ? 'Opponent' : 'Gegner');
    cards.push({
      type: 'live',
      fen: state.game.fen,
      orientation: state.color || 'w',
      title: oppName,
      subtitle: `${state.lang === 'en' ? 'Live' : 'Läuft'} · ${state.game.timeControl || '3+2'}`,
      onClick: () => setView('play')
    });
  }

  const archived = Array.isArray(state.homeGames) ? state.homeGames : [];
  for (const g of archived.slice(0, 8)) {
    const myName = state.user?.username?.toLowerCase();
    const whiteName = g.whiteName || 'Weiß';
    const blackName = g.blackName || 'Schwarz';
    const isBlack = myName && blackName.toLowerCase() === myName;
    const oppName = isBlack ? whiteName : blackName;

    let resLabel = state.lang === 'en' ? 'Draw' : 'Remis';
    if (g.result === '1-0') {
      resLabel = isBlack ? (state.lang === 'en' ? 'Loss' : 'Niederlage') : (state.lang === 'en' ? 'Win' : 'Sieg');
    } else if (g.result === '0-1') {
      resLabel = isBlack ? (state.lang === 'en' ? 'Win' : 'Sieg') : (state.lang === 'en' ? 'Loss' : 'Niederlage');
    }

    cards.push({
      type: 'archive',
      pgn: g.pgn,
      orientation: isBlack ? 'b' : 'w',
      title: oppName,
      subtitle: `${resLabel} · ${g.timeControl || 'Blitz'}`,
      onClick: () => beginAnalysis(g.pgn)
    });
  }

  if (countEl) countEl.textContent = String(cards.length);

  if (cards.length === 0) {
    cards.push({
      type: 'empty',
      fen: null,
      orientation: 'w',
      title: t('home_first_game_title'),
      subtitle: t('home_first_game_sub'),
      onClick: () => setView('play')
    });
  }

  const frag = document.createDocumentFragment();
  for (const c of cards) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mini-game-card mini-game-${c.type}`;
    btn.append(buildMiniBoardEl({ fen: c.fen, pgn: c.pgn, orientation: c.orientation }));

    const meta = document.createElement('div');
    meta.className = 'mini-game-meta';
    const strong = document.createElement('strong');
    strong.textContent = c.title;
    const small = document.createElement('small');
    small.textContent = c.subtitle;
    meta.append(strong, small);
    btn.append(meta);
    btn.addEventListener('click', c.onClick);
    frag.append(btn);
  }
  rowEl.replaceChildren(frag);
};

const loadHomeGames = async () => {
  try {
    const res = await fetch('/api/games');
    if (!res.ok) return;
    const data = await res.json();
    state.homeGames = data.items || [];
    renderHomeGames();
  } catch {
    // Keep existing starter or cached preview cards
  }
};

const renderHomeHub = () => {
  const streak = state.puzzleStreak || 0;
  const puzElo = state.puzzleElo || 1200;
  if ($('#top-streak-count')) $('#top-streak-count').textContent = String(streak);
  if ($('#home-puzzle-elo')) $('#home-puzzle-elo').textContent = String(puzElo);
  if ($('#home-puzzle-streak')) $('#home-puzzle-streak').textContent = String(streak);
  if ($('#home-puzzle-progress')) {
    const pct = Math.min(100, Math.max(18, (streak % 10) * 10 || (puzElo % 100)));
    $('#home-puzzle-progress').style.width = `${pct}%`;
  }

  const daily = PUZZLES[getDailyPuzzleIndex()];
  if ($('#home-daily-title') && daily) {
    const title = state.lang === 'en' ? daily.titleEn : daily.titleDe;
    $('#home-daily-title').textContent = `${title} · ${daily.rating}`;
  }

  const bot = getRecommendedBot();
  if (bot) {
    if ($('#home-rec-avatar')) {
      $('#home-rec-avatar').textContent = bot.avatar;
      $('#home-rec-avatar').style.background = bot.color;
    }
    if ($('#home-rec-name')) $('#home-rec-name').textContent = `${bot.name} · ${bot.elo} Elo`;
    if ($('#home-rec-play-btn')) $('#home-rec-play-btn').dataset.botId = bot.id;
  }

  if ($('#home-elo-bullet')) $('#home-elo-bullet').textContent = String(state.user?.eloBullet ?? 1200);
  if ($('#home-elo-blitz')) $('#home-elo-blitz').textContent = String(state.user?.eloBlitz ?? 1200);
  if ($('#home-elo-rapid')) $('#home-elo-rapid').textContent = String(state.user?.eloRapid ?? 1200);
  if ($('#home-elo-puzzle')) $('#home-elo-puzzle').textContent = String(puzElo);

  const greetingEl = $('#home-greeting');
  if (greetingEl) {
    const name = state.user?.username || state.name;
    if (state.lang === 'en') greetingEl.textContent = name ? `Welcome back, ${name}` : 'Welcome back';
    else greetingEl.textContent = name ? `Willkommen zurück, ${name}` : 'Willkommen zurück';
  }

  renderHomeGames();
};

const setPlayTab = (tab) => {
  state.playTab = tab;
  $$('[data-play-tab]').forEach((btn) => btn.classList.toggle('active', btn.dataset.playTab === tab));
  $('#play-pane-play').classList.toggle('active', tab === 'play');
  $('#play-pane-friend').classList.toggle('active', tab === 'friend');
  $('#play-pane-archive').classList.toggle('active', tab === 'archive');
  if (tab === 'archive') loadPlayArchive();
};

const setView = (name) => {
  closeDrawer();
  document.body.dataset.activeView = name;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  $$('.nav-link').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $$('[data-bottom-view]').forEach((b) => b.classList.toggle('active', b.dataset.bottomView === name));

  if (name === 'home') {
    renderHomeHub();
    loadHomeGames();
  }
  if (name === 'play') renderLiveBoard();
  if (name === 'analysis' && state.review) renderReview();
  if (name === 'puzzles' && !state.puzzleChess) loadPuzzle(0);
  if (name === 'leaderboard') {
    loadLeaderboard();
    loadArchive();
  }
  if (name === 'bots') renderBotsGrid();
};

const copyText = async (text, toastOk) => {
  try {
    await navigator.clipboard.writeText(text);
    showToast(toastOk);
  } catch {
    window.prompt('Link kopieren:', text);
  }
};

const downloadPgn = (pgn, filename = 'terfens-schach.pgn') => {
  const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
};

// -------------------- Material Calculation --------------------
const renderMaterialStrip = (el, history, capturedBy) => {
  if (!el) return;
  const victim = capturedBy === 'w' ? 'b' : 'w';
  const order = { q: 0, r: 1, b: 2, n: 3, p: 4 };
  const captured = history
    .filter((m) => m.color === capturedBy && m.captured)
    .sort((a, b) => (order[a.captured] ?? 9) - (order[b.captured] ?? 9));
  const lost = history.filter((m) => m.color !== capturedBy && m.captured);
  const adv = captured.reduce((s, m) => s + (PIECE_VALUES[m.captured] || 0), 0)
    - lost.reduce((s, m) => s + (PIECE_VALUES[m.captured] || 0), 0);

  const frag = document.createDocumentFragment();
  for (const m of captured) {
    const img = document.createElement('img');
    img.src = pieceDataUri(`${victim}${m.captured}`);
    img.alt = '';
    frag.append(img);
  }
  if (adv > 0) {
    const sp = document.createElement('span');
    sp.className = 'mat-adv';
    sp.textContent = `+${adv}`;
    frag.append(sp);
  }
  el.replaceChildren(frag);
};

// -------------------- Premove Helpers --------------------
const updatePremoveBar = () => {
  const bar = $('#premove-bar');
  const label = $('#clear-premoves-label');
  if (!bar || !label) return;
  const count = premoveQueue.length;
  bar.hidden = count === 0;
  label.textContent = `${t('clear_premoves')} (${count})`;
};

const clearAllPremoves = ({ silent = false } = {}) => {
  if (premoveQueue.isEmpty()) return;
  premoveQueue.clear();
  updatePremoveBar();
  renderLiveBoard();
  if (!silent) {
    showToast(state.lang === 'en' ? 'Premoves cleared.' : 'Premoves gelöscht.');
  }
};

const liveRealChess = () => {
  if (!state.game) return new Chess();
  return new Chess(state.game.fen);
};

// -------------------- Boards --------------------
const liveBoard = new ChessBoard($('#live-board-wrap'), {
  interactive: true,
  premovesEnabled: () => state.premovesEnabled && state.mode !== 'watch' && Boolean(state.game && state.game.status === 'active'),
  autoQueenPremove: () => state.premoveAutoQueen,
  hasPremoves: () => !premoveQueue.isEmpty(),
  getPremoveTargets: (fromSq) => {
    if (!state.game || state.game.status !== 'active' || !state.premovesEnabled) return [];
    const projected = premoveQueue.projectBoard(liveRealChess(), state.color || 'w');
    return computePremoveTargets(projected, fromSq, state.color || 'w');
  },
  canDragPiece: (piece) => {
    if (!state.game || state.game.status !== 'active' || state.mode === 'watch') return false;
    if (state.browsePly !== null) return false;
    return piece.color === state.color;
  },
  isMyTurn: () => {
    if (!state.game || state.game.status !== 'active' || state.mode === 'watch') return false;
    if (state.browsePly !== null) return false;
    return state.game.turn === state.color;
  },
  getColor: () => state.color || 'w',
  onMove: ({ from, to, promotion }) => submitMove(from, to, promotion),
  onPremove: ({ from, to, promotion }) => {
    if (!state.premovesEnabled || !state.game || state.game.status !== 'active') return;
    const res = premoveQueue.enqueue(liveRealChess(), state.color || 'w', { from, to, promotion });
    if (res.ok) {
      updatePremoveBar();
      renderLiveBoard();
    } else if (res.reason === 'max_length') {
      showToast(state.lang === 'en' ? 'Premove queue is full.' : 'Maximale Anzahl Premoves erreicht.');
    }
  },
  onCancelPremove: () => clearAllPremoves({ silent: true })
});

const reviewBoard = new ChessBoard($('#review-board-wrap'), {
  interactive: true,
  premovesEnabled: () => false,
  canDragPiece: (piece) => {
    if (!state.review) return false;
    if (state.linePlaybackTimer) return false;
    return piece.color === activeReviewChess().turn();
  },
  isMyTurn: () => Boolean(state.review && !state.linePlaybackTimer),
  getColor: () => activeReviewChess().turn(),
  onMove: ({ from, to, promotion }) => handleReviewMove(from, to, promotion)
});

const puzzleBoard = new ChessBoard($('#puzzle-board-wrap'), {
  interactive: true,
  premovesEnabled: () => false,
  canDragPiece: (piece) => Boolean(state.puzzleChess && !state.puzzleCompleted && piece.color === state.puzzleChess.turn()),
  isMyTurn: () => Boolean(state.puzzleChess && !state.puzzleCompleted),
  getColor: () => state.puzzleChess?.turn() || 'w',
  onMove: ({ from, to, promotion }) => handlePuzzleMove(from, to, promotion)
});

// -------------------- Live Game / Idle Board-First Screen --------------------
const currentClocks = () => {
  if (!state.game) {
    const [baseMin] = state.selectedTimeControl.split('+').map(Number);
    const ms = (baseMin || 3) * 60 * 1000;
    return { w: ms, b: ms };
  }
  const clocks = { ...state.game.clocks };
  if (state.game.status === 'active' && state.game.turn && !state.game.noClock) {
    clocks[state.game.turn] = Math.max(0, clocks[state.game.turn] - (Date.now() - state.clockReceivedAt));
  }
  return clocks;
};

const chessAtHistoryPly = (history, ply) => {
  const c = new Chess();
  const limit = Math.max(0, Math.min(history.length, ply));
  for (let i = 0; i < limit; i += 1) {
    const m = history[i];
    c.move({ from: m.from, to: m.to, promotion: m.promotion || 'q' });
  }
  return c;
};

const renderLiveBoard = () => {
  const inGame = Boolean(state.game);
  $('#play-panel').hidden = inGame;
  $('#active-game-panel').hidden = !inGame;
  document.body.classList.toggle('in-active-game', Boolean(state.game && state.game.status === 'active'));

  if (!inGame) {
    const startChess = new Chess();
    liveBoard.render(startChess, {
      orientation: 'w',
      lastMove: null,
      premoveQueue: [],
      projectedBoard: null
    });
    const clocks = currentClocks();
    $('#opponent-name').textContent = state.lang === 'en' ? 'Opponent' : 'Gegner';
    $('#opponent-avatar').textContent = '?';
    $('#opponent-elo').hidden = true;
    $('#opponent-delta').hidden = true;
    $('#opponent-material').replaceChildren();
    setClockDisplay($('#opponent-clock'), formatClock(clocks.b));
    $('#opponent-clock').classList.remove('active-clock', 'low-time');

    const ownLabel = playerDisplayName();
    $('#own-name').textContent = ownLabel;
    $('#own-avatar').textContent = ownLabel.slice(0, 1).toUpperCase();
    $('#own-elo').hidden = !state.user;
    if (state.user) $('#own-elo').textContent = String(state.user.eloBlitz);
    $('#own-delta').hidden = true;
    $('#own-material').replaceChildren();
    setClockDisplay($('#own-clock'), formatClock(clocks.w));
    $('#own-clock').classList.add('active-clock');
    $('#own-clock').classList.remove('low-time');
    $('#premove-bar').hidden = true;
    return;
  }

  const history = state.game.history || [];
  const viewPly = state.browsePly === null ? history.length : state.browsePly;
  const chess = state.browsePly === null ? new Chess(state.game.fen) : chessAtHistoryPly(history, viewPly);
  const lastMove = viewPly > 0 ? [history[viewPly - 1].from, history[viewPly - 1].to] : null;
  const baseOrientation = state.mode === 'watch' ? 'w' : (state.color || 'w');
  const orientation = state.flipped ? (baseOrientation === 'w' ? 'b' : 'w') : baseOrientation;
  const showPremoves = state.browsePly === null && state.game.status === 'active' && !premoveQueue.isEmpty();

  liveBoard.render(chess, {
    orientation,
    lastMove,
    premoveQueue: showPremoves ? premoveQueue.items : [],
    projectedBoard: showPremoves ? premoveQueue.projectBoard(chess, state.color || 'w') : null
  });
  updatePremoveBar();
  renderLiveDetails(history);
};

const renderLiveDetails = (history = state.game?.history || []) => {
  const game = state.game;
  if (!game) {
    document.body.classList.remove('in-active-game');
    return;
  }
  document.body.classList.toggle('in-active-game', game.status === 'active');
  const ownColor = state.mode === 'watch' ? 'w' : (state.color || 'w');
  const oppColor = ownColor === 'w' ? 'b' : 'w';
  const own = game.players[ownColor];
  const opp = game.players[oppColor];

  $('#own-name').textContent = own?.name || playerDisplayName();
  $('#opponent-name').textContent = opp?.name || (state.lang === 'en' ? 'Waiting…' : 'Warte auf Gegner …');
  $('#own-avatar').textContent = (own?.name || 'G').slice(0, 1).toUpperCase();
  $('#opponent-avatar').textContent = state.mode === 'bot' && state.activeBot
    ? state.activeBot.avatar
    : (opp?.name || '?').slice(0, 1).toUpperCase();
  $('#opponent-avatar').style.background = state.mode === 'bot' && state.activeBot ? state.activeBot.color : '';

  $('#own-elo').hidden = !own?.elo;
  if (own?.elo) $('#own-elo').textContent = String(own.elo);
  $('#opponent-elo').hidden = !opp?.elo;
  if (opp?.elo) $('#opponent-elo').textContent = String(opp.elo);

  const showDelta = (el, val) => {
    if (!val) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = val > 0 ? `+${val}` : String(val);
    el.className = `delta-pill ${val > 0 ? 'pos' : 'neg'}`;
  };
  showDelta($('#own-delta'), game.eloDelta?.[ownColor]);
  showDelta($('#opponent-delta'), game.eloDelta?.[oppColor]);

  renderMaterialStrip($('#own-material'), history, ownColor);
  renderMaterialStrip($('#opponent-material'), history, oppColor);

  const clocks = currentClocks();
  if (game.noClock) {
    setClockDisplay($('#own-clock'), '∞');
    setClockDisplay($('#opponent-clock'), '∞');
    $('#own-clock').classList.remove('active-clock', 'low-time');
    $('#opponent-clock').classList.remove('active-clock', 'low-time');
  } else {
    setClockDisplay($('#own-clock'), formatClock(clocks[ownColor]));
    setClockDisplay($('#opponent-clock'), formatClock(clocks[oppColor]));
    $('#own-clock').classList.toggle('active-clock', game.status === 'active' && game.turn === ownColor);
    $('#opponent-clock').classList.toggle('active-clock', game.status === 'active' && game.turn === oppColor);
    $('#own-clock').classList.toggle('low-time', game.status === 'active' && clocks[ownColor] < 20000 && clocks[ownColor] > 0);
    $('#opponent-clock').classList.toggle('low-time', game.status === 'active' && clocks[oppColor] < 20000 && clocks[oppColor] > 0);

    if (game.status === 'active' && state.mode !== 'watch' && game.turn === ownColor && clocks[ownColor] < 10000) {
      const sec = Math.ceil(clocks[ownColor] / 1000);
      if (sec !== state.lastLowTickSec && sec > 0) {
        state.lastLowTickSec = sec;
        playSound('lowtime', state.soundEnabled);
      }
    }
  }

  // Opening badge
  const ucis = history.map((m) => m.uci || `${m.from}${m.to}${m.promotion || ''}`);
  const opening = detectOpening(ucis, state.lang);
  const opEl = $('#live-opening-pill');
  if (opening) {
    opEl.hidden = false;
    opEl.textContent = `${opening.eco} · ${opening.name}`;
  } else {
    opEl.hidden = true;
  }

  // Status text
  const statusEl = $('#game-status');
  const subEl = $('#game-substatus');
  if (game.status === 'waiting') {
    statusEl.textContent = t('waiting_friend');
    subEl.textContent = t('waiting_friend_sub');
  } else if (game.status === 'finished') {
    const won = (game.result === '1-0' && ownColor === 'w') || (game.result === '0-1' && ownColor === 'b');
    statusEl.textContent = game.result === '1/2-1/2'
      ? t('game_drawn')
      : (state.mode === 'watch' ? `${game.result}` : (won ? t('game_won') : t('game_lost')));
    subEl.textContent = t(`reason_${game.reason}`) || game.reason || '';
  } else if (state.mode === 'watch') {
    statusEl.textContent = t('spectator_mode');
    subEl.textContent = game.turn === 'w' ? t('white_to_move') : t('black_to_move');
  } else if (state.mode === 'bot' && state.botThinking) {
    statusEl.textContent = `${state.activeBot?.name || 'Bot'} ${t('bot_thinking')}`;
    subEl.textContent = '';
  } else if (game.inCheck && game.turn === ownColor) {
    statusEl.textContent = t('in_check');
    subEl.textContent = t('in_check_sub');
  } else {
    statusEl.textContent = game.turn === ownColor ? t('your_move') : t('opponent_move');
    subEl.textContent = state.browsePly !== null ? (state.lang === 'en' ? 'Viewing history' : 'Verlauf') : '';
  }

  $('#game-mode-label').textContent = state.mode === 'bot'
    ? `BOT · ${state.activeBot?.name || ''} (${state.activeBot?.elo || ''})`
    : (game.timeControl?.label || 'LIVE');
  const specCount = game.spectatorCount || 0;
  $('#spectator-pill').hidden = state.mode === 'bot' || specCount === 0;
  $('#spectator-pill').textContent = `${specCount} ${t('spectators')}`;

  $('#copy-invite-btn').hidden = state.mode !== 'online' || game.status !== 'waiting';
  $('#copy-watch-btn').hidden = state.mode === 'bot';
  $('#offer-draw').hidden = state.mode === 'bot' || state.mode === 'watch';
  $('#game-actions').hidden = game.status !== 'active' || state.mode === 'watch';
  $('#finished-actions').hidden = game.status !== 'finished';
  $('#rematch').hidden = state.mode === 'watch';
  $('#analyze-game').hidden = history.length === 0 || (game.status !== 'finished' && state.mode !== 'bot');
  $('#chat-card').hidden = state.mode === 'bot';
  $('#draw-notice').hidden = state.mode !== 'online' || !game.drawOffer || game.drawOffer === ownColor || game.status !== 'active';

  const sig = `${game.id}:${history.length}:${state.browsePly}:${state.lang}`;
  if (sig !== state.renderedMovesSig) {
    state.renderedMovesSig = sig;
    renderLiveMoveList(history);
  }
};

const renderLiveMoveList = (history) => {
  const list = $('#move-list');
  const activePly = state.browsePly === null ? history.length : state.browsePly;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < history.length; i += 2) {
    const row = document.createElement('li');
    row.className = 'move-row';
    const num = document.createElement('span');
    num.className = 'move-num';
    num.textContent = `${Math.floor(i / 2) + 1}.`;
    const makeCell = (m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `move-cell ${m && m.ply === activePly ? 'current' : ''}`;
      btn.textContent = m ? localizeSan(m.san, state.lang) : '';
      if (m) {
        btn.addEventListener('click', () => {
          state.browsePly = m.ply === history.length ? null : m.ply;
          renderLiveBoard();
        });
      }
      return btn;
    };
    row.append(num, makeCell(history[i]), makeCell(history[i + 1]));
    frag.append(row);
  }
  list.replaceChildren(frag);
  if (state.browsePly === null) list.scrollTop = list.scrollHeight;
};

const renderChat = (messages = []) => {
  const el = $('#chat-messages');
  if (!el) return;
  const frag = document.createDocumentFragment();
  for (const m of messages) {
    const div = document.createElement('div');
    div.className = 'chat-msg';
    const b = document.createElement('b');
    b.textContent = `${m.sender}:`;
    const sp = document.createElement('span');
    sp.textContent = ` ${m.text}`;
    div.append(b, sp);
    frag.append(div);
  }
  el.replaceChildren(frag);
  el.scrollTop = el.scrollHeight;
};

const showGamePanel = () => {
  setView('play');
};

const soundForMove = (chess, moveObj) => {
  if (chess.isCheckmate() || chess.isDraw()) return 'gameover';
  if (chess.isCheck()) return 'check';
  if (moveObj?.promotion) return 'promote';
  if (moveObj?.flags?.includes('k') || moveObj?.flags?.includes('q') || moveObj?.san?.startsWith('O-O')) return 'castle';
  if (moveObj?.captured) return 'capture';
  return 'move';
};

const executeQueuedPremoveIfReady = (realChess, submitFn) => {
  if (premoveQueue.isEmpty()) return false;
  const step = premoveQueue.dequeueForExecution(realChess);
  updatePremoveBar();
  if (step.status === 'execute') {
    submitFn(step.move.from, step.move.to, step.move.promotion, true);
    return true;
  }
  if (step.status === 'cleared') {
    showToast(state.lang === 'en' ? 'Premove cleared (illegal).' : 'Premoves gelöscht (nicht legal).');
    renderLiveBoard();
  }
  return false;
};

const loadOnlineGame = (game, color, mode = 'online') => {
  if (!game) return;
  const prev = state.game;
  if (prev && prev.id !== game.id) {
    premoveQueue.clear();
    state.browsePly = null;
    state.lastLowTickSec = null;
    liveBoard.clearDrawings();
  }
  const prevPly = state.lastPly;
  const prevTurn = prev?.turn;
  const nextPly = game.history?.length || 0;

  state.mode = mode;
  state.game = game;
  if (color) state.color = color;
  state.clockReceivedAt = Date.now();
  state.lastPly = nextPly;
  $('#bot-quip-bar').hidden = true;

  if (prev?.id === game.id && nextPly > prevPly) {
    const latest = game.history[nextPly - 1];
    playSound(game.status === 'finished' ? 'gameover' : (game.inCheck ? 'check' : (latest?.captured ? 'capture' : (latest?.promotion ? 'promote' : (latest?.san?.startsWith('O-O') ? 'castle' : 'move')))), state.soundEnabled);
  }
  renderChat(game.chat || []);
  showGamePanel();

  // Execute next queued premove immediately (0 ms delay) when our turn begins
  if (mode === 'online' && prevTurn && prevTurn !== state.color && game.turn === state.color && game.status === 'active') {
    executeQueuedPremoveIfReady(new Chess(game.fen), submitMove);
  }
};

const submitMove = (from, to, promotion = 'q', fromPremove = false) => {
  if (!state.game || state.game.status !== 'active') return;
  if (state.mode === 'bot') {
    submitBotPlayerMove(from, to, promotion, fromPremove);
    return;
  }
  if (state.mode !== 'online') return;

  const chess = new Chess(state.game.fen);
  if (chess.turn() !== state.color) {
    if (!fromPremove && state.premovesEnabled) {
      premoveQueue.enqueue(chess, state.color, { from, to, promotion });
      updatePremoveBar();
    }
    renderLiveBoard();
    return;
  }
  try {
    const m = chess.move({ from, to, promotion });
    if (!m) throw new Error('Illegal');
    socket.emit('game:move', { gameId: state.game.id, from, to, promotion });
    state.browsePly = null;
    state.game.fen = chess.fen();
    state.game.turn = chess.turn();
    renderLiveBoard();
  } catch {
    if (fromPremove) {
      premoveQueue.clear();
      updatePremoveBar();
      showToast(state.lang === 'en' ? 'Premove was no longer legal.' : 'Premove war nicht mehr regelkonform.');
    }
    renderLiveBoard();
  }
};

// -------------------- Bots --------------------
const renderBotsGrid = () => {
  const grid = $('#bots-grid');
  if (!grid) return;
  const frag = document.createDocumentFragment();
  for (const bot of BOTS) {
    const card = document.createElement('article');
    card.className = 'bot-card';
    const head = document.createElement('div');
    head.className = 'bot-card-head';
    const av = document.createElement('span');
    av.className = 'bot-avatar';
    av.style.background = bot.color;
    av.textContent = bot.avatar;
    const titleBox = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.textContent = bot.name;
    const elo = document.createElement('div');
    elo.className = 'bot-elo';
    elo.textContent = `${bot.elo} Elo`;
    titleBox.append(h3, elo);
    head.append(av, titleBox);
    const p = document.createElement('p');
    p.textContent = state.lang === 'en' ? bot.taglineEn : bot.taglineDe;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary';
    btn.textContent = t('play_bot');
    btn.addEventListener('click', () => startBotGame(bot.id));
    card.append(head, p, btn);
    frag.append(card);
  }
  grid.replaceChildren(frag);
};

const buildBotPgn = () => {
  const chess = state.botChess;
  if (!chess) return '*';
  const bot = state.activeBot;
  const pName = playerDisplayName();
  const wName = state.color === 'w' ? pName : (bot?.name || 'Bot');
  const bName = state.color === 'b' ? pName : (bot?.name || 'Bot');
  const res = state.game?.result || '*';
  const headers = [
    '[Event "Terfens Schach Bot-Partie"]',
    `[White "${wName}"]`,
    `[Black "${bName}"]`,
    `[Result "${res}"]`
  ];
  if (state.color === 'w' && bot?.elo) headers.push(`[BlackElo "${bot.elo}"]`);
  if (state.color === 'b' && bot?.elo) headers.push(`[WhiteElo "${bot.elo}"]`);
  const movesText = chess.pgn({ maxWidth: 0 })
    .replace(/^\[[^\]]+\]\s*/gm, '')
    .replace(/(?:\s+(?:1-0|0-1|1\/2-1\/2|\*))+$/g, '')
    .trim();
  const cleanMoves = /^(?:1-0|0-1|1\/2-1\/2|\*)$/.test(movesText) ? '' : movesText;
  return `${headers.join('\n')}\n\n${cleanMoves ? `${cleanMoves} ` : ''}${res}`;
};

const syncBotGameState = () => {
  const c = state.botChess;
  if (!c || !state.game) return;
  const history = c.history({ verbose: true }).map((m, idx) => ({
    ply: idx + 1,
    color: m.color,
    san: m.san,
    uci: `${m.from}${m.to}${m.promotion || ''}`,
    from: m.from,
    to: m.to,
    promotion: m.promotion || null,
    captured: m.captured || null
  }));
  state.game.fen = c.fen();
  state.game.turn = c.turn();
  state.game.inCheck = c.isCheck();
  state.game.history = history;
  state.game.pgn = buildBotPgn();
};

const showBotQuip = () => {
  const bot = state.activeBot;
  if (!bot) return;
  const list = state.lang === 'en' ? bot.quipsEn : bot.quipsDe;
  const text = list[Math.floor(Math.random() * list.length)];
  const el = $('#bot-quip-bar');
  el.hidden = false;
  el.textContent = `${bot.name}: „${text}“`;
};

const startBotGame = (botId) => {
  const bot = getBotById(botId);
  const colorSel = $('#bot-color').value;
  const color = colorSel === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorSel;
  const tcVal = $('#bot-tc').value;
  const noClock = tcVal === '0+0';
  const [baseMin, incSec] = tcVal.split('+').map(Number);
  const baseMs = noClock ? 0 : (baseMin || 10) * 60 * 1000;

  premoveQueue.clear();
  state.mode = 'bot';
  state.activeBot = bot;
  state.color = color;
  state.flipped = false;
  state.browsePly = null;
  state.botThinking = false;
  state.botChess = new Chess();
  state.clockReceivedAt = Date.now();
  liveBoard.clearDrawings();

  const pName = playerDisplayName();
  const oppColor = color === 'w' ? 'b' : 'w';
  state.game = {
    id: `BOT-${Date.now()}`,
    status: 'active',
    fen: state.botChess.fen(),
    pgn: '*',
    history: [],
    turn: 'w',
    inCheck: false,
    noClock,
    incrementMs: (incSec || 0) * 1000,
    clocks: { w: baseMs, b: baseMs },
    players: {
      [color]: { name: pName, elo: state.user?.eloRapid || null, connected: true },
      [oppColor]: { name: bot.name, elo: bot.elo, connected: true }
    },
    result: null,
    reason: null,
    spectatorCount: 0,
    chat: []
  };

  showBotQuip();
  showGamePanel();
  if (color === 'b') triggerBotTurn();
};

const finishBotGame = (result, reason) => {
  if (!state.game || state.game.status === 'finished') return;
  premoveQueue.clear();
  updatePremoveBar();
  state.game.status = 'finished';
  state.game.result = result;
  state.game.reason = reason;
  state.botThinking = false;
  syncBotGameState();
  playSound('gameover', state.soundEnabled);
  renderLiveBoard();

  if (state.user) {
    const history = state.game.history || [];
    const opening = detectOpening(history.map((m) => m.uci), state.lang);
    fetch('/api/games/bot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerColor: state.color,
        botName: state.activeBot?.name || 'Bot',
        botElo: state.activeBot?.elo || 1200,
        timeControl: state.game.noClock ? '∞' : $('#bot-tc').value,
        result,
        reason,
        pgn: state.game.pgn,
        opening: opening ? `${opening.eco} ${opening.name}` : '',
        movesCount: history.length
      })
    }).catch(() => {});
  }
};

const submitBotPlayerMove = (from, to, promotion = 'q', fromPremove = false) => {
  if (!state.botChess || state.game?.status !== 'active') return;
  if (state.botChess.turn() !== state.color) {
    if (!fromPremove && state.premovesEnabled) {
      premoveQueue.enqueue(state.botChess, state.color, { from, to, promotion });
      updatePremoveBar();
    }
    renderLiveBoard();
    return;
  }
  try {
    const now = Date.now();
    if (!state.game.noClock) {
      state.game.clocks[state.color] = Math.max(0, state.game.clocks[state.color] - (now - state.clockReceivedAt)) + (state.game.incrementMs || 0);
    }
    const moved = state.botChess.move({ from, to, promotion });
    if (!moved) throw new Error('Illegal');
    state.clockReceivedAt = now;
    state.browsePly = null;
    playSound(soundForMove(state.botChess, moved), state.soundEnabled);
    syncBotGameState();
    renderLiveBoard();

    if (state.botChess.isCheckmate()) return finishBotGame(state.color === 'w' ? '1-0' : '0-1', 'checkmate');
    if (state.botChess.isDraw()) return finishBotGame('1/2-1/2', state.botChess.isStalemate() ? 'stalemate' : 'draw');
    triggerBotTurn();
  } catch {
    if (fromPremove) {
      premoveQueue.clear();
      updatePremoveBar();
      showToast(state.lang === 'en' ? 'Premove was no longer legal.' : 'Premove war nicht mehr regelkonform.');
    }
    renderLiveBoard();
  }
};

const triggerBotTurn = async () => {
  if (!state.botChess || state.game?.status !== 'active') return;
  const bot = state.activeBot;
  const botColor = state.color === 'w' ? 'b' : 'w';
  if (state.botChess.turn() !== botColor) return;

  state.botThinking = true;
  renderLiveDetails();
  const thinkStart = Date.now();
  try {
    const choice = await botEngine.pickMove(new Chess(state.botChess.fen()), bot);
    const elapsed = Date.now() - thinkStart;
    if (elapsed < 380) await new Promise((r) => setTimeout(r, 380 - elapsed));
    if (!state.game || state.game.status !== 'active' || state.mode !== 'bot') return;
    if (!choice) return;

    const moved = state.botChess.move({ from: choice.from, to: choice.to, promotion: choice.promotion || 'q' });
    if (!state.game.noClock) {
      state.game.clocks[botColor] = Math.max(0, state.game.clocks[botColor] - (Date.now() - state.clockReceivedAt)) + (state.game.incrementMs || 0);
    }
    state.clockReceivedAt = Date.now();
    state.botThinking = false;
    playSound(soundForMove(state.botChess, moved), state.soundEnabled);
    syncBotGameState();
    if (Math.random() < 0.35) showBotQuip();
    renderLiveBoard();

    if (state.botChess.isCheckmate()) return finishBotGame(botColor === 'w' ? '1-0' : '0-1', 'checkmate');
    if (state.botChess.isDraw()) return finishBotGame('1/2-1/2', state.botChess.isStalemate() ? 'stalemate' : 'draw');

    // Execute queued premove immediately (0 ms delay)
    executeQueuedPremoveIfReady(state.botChess, submitBotPlayerMove);
  } catch (err) {
    state.botThinking = false;
    renderLiveDetails();
    showToast(err.message || 'Bot-Fehler');
  }
};

// -------------------- Game Review / Analysis --------------------
const stopLinePlayback = () => {
  if (state.linePlaybackTimer) {
    clearInterval(state.linePlaybackTimer);
    state.linePlaybackTimer = null;
    $('#coach-show-line').textContent = t('show_line');
  }
};

const stopExploreEngine = () => {
  state.exploreRunId += 1;
  state.exploreController?.terminate();
  state.exploreController = null;
};

const activeReviewChess = () => {
  if (state.exploreChess) return state.exploreChess;
  if (state.retryActive && state.review && state.reviewIndex > 0) {
    return new Chess(state.review.moves[state.reviewIndex - 1].fenBefore);
  }
  if (!state.review) return new Chess();
  const c = new Chess();
  for (let i = 0; i < state.reviewIndex; i += 1) {
    const uci = state.review.moves[i].uci;
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
  }
  return c;
};

const beginAnalysis = (pgn) => {
  if (!pgn?.trim()) {
    showToast(state.lang === 'en' ? 'Paste a PGN first.' : 'Bitte zuerst ein PGN einfügen.');
    return;
  }
  stopLinePlayback();
  stopExploreEngine();
  state.analysisController?.cancel();
  const runId = ++state.analysisRunId;
  const controller = new StockfishWorkerController();
  state.analysisController = controller;

  const presetKey = $('#analysis-strength').value || deviceProfile.defaultPreset;
  const preset = ANALYSIS_PRESETS[presetKey] || ANALYSIS_PRESETS.balanced;

  $('#pgn-input').value = pgn;
  $('#analysis-empty').hidden = false;
  $('#analysis-results').hidden = true;
  $('#analysis-progress-wrap').hidden = false;
  $('#analysis-progress').style.width = '4%';
  $('#analysis-progress-label').textContent = `Starte Stockfish WASM (${deviceProfile.hashMb} MB Hash · MultiPV=2) …`;
  $('#cancel-analysis').hidden = false;
  state.review = null;
  setView('analysis');

  analyzePgnLocally(pgn, {
    Chess,
    controller,
    depth: preset.depth,
    hashMb: deviceProfile.hashMb,
    lang: state.lang,
    onProgress({ positionsDone, totalPositions, depth }) {
      if (runId !== state.analysisRunId) return;
      const pct = totalPositions ? Math.min(99, Math.round((positionsDone / totalPositions) * 100)) : 5;
      $('#analysis-progress').style.width = `${pct}%`;
      $('#analysis-progress-label').textContent = state.lang === 'en'
        ? `Local Stockfish WASM · ${positionsDone}/${totalPositions} positions · depth ${depth}`
        : `Lokal per Stockfish WASM · ${positionsDone}/${totalPositions} Stellungen · Tiefe ${depth}`;
    }
  }).then((result) => {
    if (runId !== state.analysisRunId) return;
    completeAnalysis(result);
  }).catch((error) => {
    if (runId !== state.analysisRunId || error instanceof AnalysisCancelledError) return;
    $('#analysis-progress-label').textContent = error.message || 'Analyse fehlgeschlagen.';
    showToast(error.message || 'Analyse fehlgeschlagen.');
  }).finally(() => {
    if (runId !== state.analysisRunId) return;
    controller.terminate();
    state.analysisController = null;
    $('#cancel-analysis').hidden = true;
  });
};

const completeAnalysis = (result) => {
  state.review = result;
  state.reviewIndex = 0;
  state.retryActive = false;
  state.exploreChess = null;
  state.showBestArrow = true;
  state.keyMomentsOnly = false;
  $('#review-key-moments').classList.remove('active');

  $('#analysis-empty').hidden = true;
  $('#analysis-results').hidden = false;
  $('#analysis-progress-wrap').hidden = true;

  $('#sum-white-name').textContent = result.headers?.White || t('white');
  $('#sum-black-name').textContent = result.headers?.Black || t('black');
  $('#white-accuracy').textContent = `${result.accuracy.white}%`;
  $('#black-accuracy').textContent = `${result.accuracy.black}%`;
  $('#white-game-rating').textContent = `Rating ~${result.gameRating.white}`;
  $('#black-game-rating').textContent = `Rating ~${result.gameRating.black}`;
  $('#review-engine-badge').textContent = `Stockfish WASM · T${result.depth} · MultiPV=2`;

  const opEl = $('#review-opening-pill');
  if (result.opening) {
    opEl.hidden = false;
    opEl.textContent = `${result.opening.eco} · ${result.opening.name}`;
  } else {
    opEl.hidden = true;
  }

  renderCountsTable(result.counts);
  renderPhasesGrid(result.phases);
  renderReviewMoveList();
  renderEvalGraph();
  renderReview();
};

const updateEvalBar = (evalObj) => {
  const cp = evalObj?.mate !== null && evalObj?.mate !== undefined
    ? (evalObj.mate > 0 ? 1500 : -1500)
    : (evalObj?.cp || 0);
  const whiteShare = Math.max(4, Math.min(96, 50 + 46 * Math.tanh(cp / 420)));
  const fill = $('#review-eval-fill');
  const bar = $('#review-eval-bar');
  fill.style.height = `${whiteShare}%`;
  bar.classList.toggle('flipped', state.reviewFlipped);
  bar.classList.toggle('black-winning', whiteShare < 48);
  $('#review-eval-label').textContent = formatEvalScore(evalObj);
};

const renderCountsTable = (counts) => {
  const table = $('#review-counts-table');
  const frag = document.createDocumentFragment();
  for (const key of CLASSIFICATION_ORDER) {
    const meta = CLASSIFICATIONS[key];
    const w = counts.w[key] || 0;
    const b = counts.b[key] || 0;
    const row = document.createElement('div');
    row.className = 'count-row';
    const label = document.createElement('span');
    label.className = 'count-label';
    const dot = document.createElement('span');
    dot.className = 'class-dot';
    dot.style.background = meta.color;
    dot.textContent = meta.symbol;
    const txt = document.createElement('span');
    txt.textContent = state.lang === 'en' ? meta.labelEn : meta.labelDe;
    label.append(dot, txt);
    const wEl = document.createElement('span');
    wEl.className = 'count-num';
    wEl.textContent = String(w);
    const bEl = document.createElement('span');
    bEl.className = 'count-num';
    bEl.textContent = String(b);
    row.append(label, wEl, bEl);
    frag.append(row);
  }
  table.replaceChildren(frag);
};

const renderPhasesGrid = (phases) => {
  const grid = $('#review-phases-grid');
  const defs = [
    ['opening', t('phase_opening')],
    ['middlegame', t('phase_middlegame')],
    ['endgame', t('phase_endgame')]
  ];
  const frag = document.createDocumentFragment();
  for (const [k, label] of defs) {
    const box = document.createElement('div');
    box.className = 'phase-box';
    const st = document.createElement('strong');
    st.textContent = label;
    const p = phases?.[k];
    const wTxt = document.createElement('span');
    wTxt.textContent = `W: ${p?.w ? `${p.w.accuracy}%` : '—'}`;
    const bTxt = document.createElement('span');
    bTxt.textContent = `S: ${p?.b ? `${p.b.accuracy}%` : '—'}`;
    box.append(st, wTxt, bTxt);
    frag.append(box);
  }
  grid.replaceChildren(frag);
};

const renderEvalGraph = () => {
  const svg = $('#eval-graph');
  if (!svg || !state.review) return;
  const evals = state.review.evaluations;
  const moves = state.review.moves;
  const W = 360;
  const H = 110;
  const n = Math.max(1, evals.length - 1);
  const toX = (i) => (i / n) * W;
  const toY = (ev) => {
    const cp = ev?.mate !== null && ev?.mate !== undefined
      ? (ev.mate > 0 ? 1200 : -1200)
      : (ev?.cp || 0);
    const share = 0.5 + 0.46 * Math.tanh(cp / 450);
    return H - share * H;
  };

  svg.replaceChildren();
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };

  svg.append(make('rect', { x: 0, y: 0, width: W, height: H, fill: '#2c2926' }));
  const pts = evals.map((ev, i) => `${toX(i).toFixed(1)},${toY(ev).toFixed(1)}`);
  svg.append(make('path', { d: `M0,${H} L${pts.join(' L')} L${W},${H} Z`, fill: '#e8e6e1' }));
  svg.append(make('line', { x1: 0, y1: H / 2, x2: W, y2: H / 2, stroke: 'rgba(128,128,128,0.5)', 'stroke-dasharray': '3,3', 'stroke-width': 1 }));
  const cx = toX(state.reviewIndex);
  svg.append(make('line', { x1: cx, y1: 0, x2: cx, y2: H, stroke: '#81b64c', 'stroke-width': 2 }));

  for (const m of moves) {
    if (!['brilliant', 'great', 'miss', 'mistake', 'blunder'].includes(m.classification)) continue;
    const meta = CLASSIFICATIONS[m.classification];
    svg.append(make('circle', {
      cx: toX(m.ply).toFixed(1),
      cy: toY(evals[m.ply]).toFixed(1),
      r: 3.4,
      fill: meta.color,
      stroke: '#fff',
      'stroke-width': 1
    }));
  }
};

const renderReviewMoveList = () => {
  const list = $('#review-move-list');
  if (!state.review) return;
  const moves = state.review.moves;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < moves.length; i += 2) {
    const row = document.createElement('li');
    row.className = 'move-row';
    const num = document.createElement('span');
    num.className = 'move-num';
    num.textContent = `${Math.floor(i / 2) + 1}.`;

    const cell = (m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `move-cell ${m && m.ply === state.reviewIndex ? 'current' : ''}`;
      if (m) {
        const meta = CLASSIFICATIONS[m.classification] || CLASSIFICATIONS.good;
        const dot = document.createElement('span');
        dot.className = 'class-dot';
        dot.style.background = meta.color;
        dot.textContent = meta.symbol;
        const txt = document.createElement('span');
        txt.textContent = localizeSan(m.san, state.lang);
        btn.append(dot, txt);
        btn.addEventListener('click', () => jumpToReviewPly(m.ply));
      }
      return btn;
    };
    row.append(num, cell(moves[i]), cell(moves[i + 1]));
    frag.append(row);
  }
  list.replaceChildren(frag);
};

const jumpToReviewPly = (ply) => {
  stopLinePlayback();
  stopExploreEngine();
  state.exploreChess = null;
  state.retryActive = false;
  $('#explore-bar').hidden = true;
  state.reviewIndex = Math.max(0, Math.min(state.review?.moves.length || 0, ply));
  renderReview();
};

const renderReview = () => {
  if (!state.review) return;
  const { moves, evaluations } = state.review;
  const count = state.reviewIndex;
  const move = count > 0 ? moves[count - 1] : null;
  const chess = activeReviewChess();

  const arrows = [];
  if (!state.exploreChess && !state.retryActive && state.showBestArrow && move?.bestMove && move.bestMove !== move.uci) {
    arrows.push({ from: move.bestMove.slice(0, 2), to: move.bestMove.slice(2, 4), color: '#81b64c' });
  } else if (!state.exploreChess && !state.retryActive && state.showBestArrow && count === 0 && moves[0]?.bestMove) {
    arrows.push({ from: moves[0].bestMove.slice(0, 2), to: moves[0].bestMove.slice(2, 4), color: '#81b64c' });
  }

  let badge = null;
  if (!state.exploreChess && move && !state.retryActive) {
    const meta = CLASSIFICATIONS[move.classification] || CLASSIFICATIONS.good;
    badge = {
      square: move.to,
      symbol: meta.symbol,
      color: meta.color,
      key: meta.key,
      title: state.lang === 'en' ? meta.labelEn : meta.labelDe
    };
  }

  const lastMove = state.exploreChess
    ? (() => {
      const h = state.exploreChess.history({ verbose: true });
      return h.length ? [h.at(-1).from, h.at(-1).to] : null;
    })()
    : (move ? [move.from, move.to] : null);

  reviewBoard.render(chess, {
    orientation: state.reviewFlipped ? 'b' : 'w',
    lastMove,
    reviewBadge: badge,
    engineArrows: arrows
  });

  updateEvalBar(evaluations[count] || evaluations.at(-1));
  $('#review-position').textContent = count === 0 ? 'Start' : `${Math.ceil(count / 2)}.${count % 2 ? ' Weiß' : ' Schwarz'}`;

  if (state.exploreChess) {
    $('#coach-badge').textContent = 'PV';
    $('#coach-badge').style.background = '#1baca6';
    $('#coach-title').textContent = t('free_explore');
    $('#coach-body').textContent = state.lang === 'en'
      ? 'Trying custom moves with live Stockfish WASM evaluation.'
      : 'Eigene Varianten mit Live-Stockfish-WASM.';
    $('#coach-show-line').hidden = true;
    $('#coach-retry').hidden = true;
  } else if (state.retryActive && move) {
    $('#coach-badge').textContent = '?';
    $('#coach-badge').style.background = '#e6912c';
    $('#coach-title').textContent = t('retry_prompt');
    $('#coach-body').textContent = state.lang === 'en'
      ? 'Play a stronger move directly on the board.'
      : 'Ziehe den besseren Zug direkt auf dem Brett!';
    $('#coach-show-line').hidden = true;
    $('#coach-retry').hidden = true;
  } else if (move) {
    const c = move.coach || { badge: '★', color: '#81b64c', title: move.san, body: '' };
    $('#coach-badge').textContent = c.badge;
    $('#coach-badge').style.background = c.color;
    $('#coach-title').textContent = c.title;
    $('#coach-body').textContent = c.body;
    $('#coach-show-line').hidden = !(move.bestLine && move.bestLine.length > 0 && move.bestMove !== move.uci);
    $('#coach-retry').hidden = !['inaccuracy', 'mistake', 'miss', 'blunder'].includes(move.classification);
  } else {
    $('#coach-badge').textContent = '★';
    $('#coach-badge').style.background = '#81b64c';
    $('#coach-title').textContent = state.lang === 'en' ? 'Game Review ready!' : 'Game Review fertig!';
    $('#coach-body').textContent = state.lang === 'en'
      ? `White ${state.review.accuracy.white}% vs Black ${state.review.accuracy.black}%. Click Next to review every move.`
      : `Weiß ${state.review.accuracy.white} % vs. Schwarz ${state.review.accuracy.black} %. Klicke auf „Weiter“ für jeden Zug.`;
    $('#coach-show-line').hidden = true;
    $('#coach-retry').hidden = true;
  }

  renderEvalGraph();
  renderReviewMoveList();
  $('#coach-best-arrow').classList.toggle('active', state.showBestArrow);
};

const handleReviewMove = (from, to, promotion = 'q') => {
  if (!state.review) return;

  if (state.retryActive && state.reviewIndex > 0) {
    const move = state.review.moves[state.reviewIndex - 1];
    const uci = `${from}${to}${promotion === 'q' && move.bestMove?.length === 4 ? '' : (promotion || '')}`;
    if (uci.slice(0, 4) === (move.bestMove || '').slice(0, 4)) {
      state.retryActive = false;
      playSound('puzzleCorrect', state.soundEnabled);
      showToast(t('retry_success'));
      renderReview();
    } else {
      playSound('puzzleWrong', state.soundEnabled);
      showToast(t('retry_fail'));
      renderReview();
    }
    return;
  }

  if (!state.exploreChess) {
    state.exploreChess = activeReviewChess();
  }
  try {
    const m = state.exploreChess.move({ from, to, promotion });
    if (!m) return;
    playSound(soundForMove(state.exploreChess, m), state.soundEnabled);
    $('#explore-bar').hidden = false;
    renderReview();
    runLiveExplore(state.exploreChess.fen());
  } catch {
    renderReview();
  }
};

const runLiveExplore = async (fen) => {
  stopExploreEngine();
  const runId = state.exploreRunId;
  $('#explore-depth').textContent = 'Stockfish WASM …';
  $('#explore-lines').replaceChildren();
  const ctrl = new StockfishWorkerController();
  state.exploreController = ctrl;
  const turn = new Chess(fen).turn();
  const toWhiteScore = (sc) => ({
    cp: turn === 'w' ? sc.cp : -sc.cp,
    mate: sc.mate === null || sc.mate === undefined ? null : (turn === 'w' ? sc.mate : -sc.mate)
  });
  try {
    await ctrl.initialize({ hashMb: 16, multiPv: 2 });
    const res = await ctrl.search(fen, {
      depth: 12,
      multiPv: 2,
      onInfo({ depth, multipv, score }) {
        if (runId !== state.exploreRunId) return;
        $('#explore-depth').textContent = `Live Stockfish WASM · T${depth}`;
        if ((multipv || 1) === 1 && score) updateEvalBar(toWhiteScore(score));
      }
    });
    if (runId !== state.exploreRunId) return;
    if (res.lines?.[0]?.score) updateEvalBar(toWhiteScore(res.lines[0].score));
    const linesFrag = document.createDocumentFragment();
    for (const ln of res.lines || []) {
      const div = document.createElement('div');
      div.textContent = `${formatEvalScore(toWhiteScore(ln.score))}  ${ln.pv.slice(0, 6).join(' ')}`;
      linesFrag.append(div);
    }
    $('#explore-lines').replaceChildren(linesFrag);
  } catch (err) {
    if (runId === state.exploreRunId && !(err instanceof AnalysisCancelledError)) {
      $('#explore-depth').textContent = err.message;
    }
  } finally {
    if (runId === state.exploreRunId) {
      ctrl.terminate();
      state.exploreController = null;
    }
  }
};

const playBestLineAnimation = () => {
  if (state.linePlaybackTimer) {
    stopLinePlayback();
    renderReview();
    return;
  }
  const move = state.review?.moves[state.reviewIndex - 1];
  if (!move?.bestLine?.length) return;
  const animChess = new Chess(move.fenBefore);
  const line = move.bestLine.slice(0, 6);
  let step = 0;
  $('#coach-show-line').textContent = t('stop_line');

  const tick = () => {
    if (step >= line.length) {
      setTimeout(() => { stopLinePlayback(); renderReview(); }, 900);
      return;
    }
    const uci = line[step];
    try {
      const m = animChess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
      if (m) {
        playSound(soundForMove(animChess, m), state.soundEnabled);
        reviewBoard.render(animChess, {
          orientation: state.reviewFlipped ? 'b' : 'w',
          lastMove: [m.from, m.to],
          engineArrows: [{ from: m.from, to: m.to, color: '#1baca6' }]
        });
      }
    } catch {
      stopLinePlayback();
      return;
    }
    step += 1;
  };
  tick();
  state.linePlaybackTimer = setInterval(tick, 750);
};

// -------------------- Puzzles --------------------
const filteredPuzzles = () => state.puzzleFilter === 'all' ? PUZZLES : PUZZLES.filter((p) => p.theme === state.puzzleFilter);

const loadPuzzle = (idx) => {
  const pool = filteredPuzzles();
  if (pool.length === 0) return;
  state.puzzleIndex = ((idx % pool.length) + pool.length) % pool.length;
  const p = pool[state.puzzleIndex];
  state.puzzleChess = new Chess(p.fen);
  state.puzzleStep = 0;
  state.puzzleHintStage = 0;
  state.puzzleCompleted = false;
  puzzleBoard.clearDrawings();
  renderPuzzle();
};

const renderPuzzle = () => {
  const pool = filteredPuzzles();
  const p = pool[state.puzzleIndex];
  if (!p || !state.puzzleChess) return;

  $('#puzzle-title').textContent = `${state.lang === 'en' ? p.titleEn : p.titleDe} (${p.rating})`;
  const themeMeta = PUZZLE_THEMES[p.theme] || { de: p.theme, en: p.theme };
  $('#puzzle-theme-badge').textContent = state.lang === 'en' ? themeMeta.en : themeMeta.de;
  $('#puzzle-elo-val').textContent = String(state.puzzleElo);
  $('#puzzle-streak-val').textContent = String(state.puzzleStreak);
  $('#puzzle-best-val').textContent = String(state.puzzleBest);

  const hintUci = p.solution[state.puzzleStep];
  const hintSquare = state.puzzleHintStage >= 1 && hintUci ? hintUci.slice(0, 2) : null;
  const arrows = state.puzzleHintStage >= 2 && hintUci
    ? [{ from: hintUci.slice(0, 2), to: hintUci.slice(2, 4), color: '#1baca6' }]
    : [];

  const history = state.puzzleChess.history({ verbose: true });
  const lastMove = history.length ? [history.at(-1).from, history.at(-1).to] : null;
  puzzleBoard.render(state.puzzleChess, {
    orientation: new Chess(p.fen).turn(),
    lastMove,
    hintSquare,
    engineArrows: arrows
  });

  const fb = $('#puzzle-feedback-card');
  fb.classList.remove('solved', 'wrong');
  if (state.puzzleCompleted) {
    fb.classList.add('solved');
    $('#puzzle-feedback-title').textContent = t('puzzle_solved');
    $('#puzzle-feedback-body').textContent = state.lang === 'en' ? 'Great find! Move on to the next puzzle.' : 'Stark gefunden! Weiter zur nächsten Aufgabe.';
  } else {
    $('#puzzle-feedback-title').textContent = state.puzzleChess.turn() === 'w' ? t('white_to_move') : t('black_to_move');
    $('#puzzle-feedback-body').textContent = state.puzzleHintStage > 0
      ? (state.lang === 'en' ? p.hintEn : p.hintDe)
      : (state.lang === 'en' ? 'Find the best tactical move!' : 'Finde den besten taktischen Zug!');
  }
};

const syncPuzzleStats = (solved, puzzleRating) => {
  const updated = computePuzzleElo(state.puzzleElo, puzzleRating, solved);
  state.puzzleElo = updated.rating;
  if (solved) {
    state.puzzleStreak += 1;
    state.puzzleBest = Math.max(state.puzzleBest, state.puzzleStreak);
  } else {
    state.puzzleStreak = 0;
  }
  localStorage.setItem('schach-puzzle-elo', String(state.puzzleElo));
  localStorage.setItem('schach-puzzle-streak', String(state.puzzleStreak));
  localStorage.setItem('schach-puzzle-best', String(state.puzzleBest));
  if (state.user) {
    fetch('/api/puzzles/stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        puzzleElo: state.puzzleElo,
        puzzleStreak: state.puzzleStreak,
        puzzleBestStreak: state.puzzleBest
      })
    }).catch(() => {});
  }
  renderHomeHub();
};

const handlePuzzleMove = (from, to, promotion = 'q') => {
  const pool = filteredPuzzles();
  const p = pool[state.puzzleIndex];
  if (!p || !state.puzzleChess || state.puzzleCompleted) return;
  const expected = p.solution[state.puzzleStep];
  const played = `${from}${to}${expected?.length === 5 ? promotion : ''}`;

  if (played === expected) {
    const m = state.puzzleChess.move({ from, to, promotion });
    playSound(soundForMove(state.puzzleChess, m), state.soundEnabled);
    state.puzzleStep += 1;
    state.puzzleHintStage = 0;

    if (state.puzzleStep >= p.solution.length) {
      state.puzzleCompleted = true;
      playSound('puzzleCorrect', state.soundEnabled);
      syncPuzzleStats(true, p.rating);
      renderPuzzle();
      return;
    }

    const reply = p.solution[state.puzzleStep];
    renderPuzzle();
    setTimeout(() => {
      if (!state.puzzleChess || state.puzzleCompleted) return;
      state.puzzleChess.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] || 'q' });
      state.puzzleStep += 1;
      playSound('move', state.soundEnabled);
      renderPuzzle();
    }, 360);
  } else {
    playSound('puzzleWrong', state.soundEnabled);
    const fb = $('#puzzle-feedback-card');
    fb.classList.add('wrong');
    $('#puzzle-feedback-title').textContent = t('puzzle_wrong');
    syncPuzzleStats(false, p.rating);
    $('#puzzle-elo-val').textContent = String(state.puzzleElo);
    $('#puzzle-streak-val').textContent = String(state.puzzleStreak);
  }
};

const showPuzzleSolution = () => {
  const pool = filteredPuzzles();
  const p = pool[state.puzzleIndex];
  if (!p) return;
  state.puzzleChess = new Chess(p.fen);
  state.puzzleStep = 0;
  let idx = 0;
  const step = () => {
    if (idx >= p.solution.length) {
      state.puzzleCompleted = true;
      renderPuzzle();
      return;
    }
    const u = p.solution[idx];
    const m = state.puzzleChess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' });
    playSound(soundForMove(state.puzzleChess, m), state.soundEnabled);
    idx += 1;
    renderPuzzle();
    if (idx < p.solution.length) setTimeout(step, 620);
    else { state.puzzleCompleted = true; renderPuzzle(); }
  };
  step();
};

// -------------------- Leaderboard & Archive --------------------
const renderArchiveInto = (el, items) => {
  if (!el) return;
  if (items.length === 0) {
    el.textContent = t('no_games_yet');
    return;
  }
  const frag = document.createDocumentFragment();
  for (const g of items) {
    const row = document.createElement('div');
    row.className = 'archive-item';
    const meta = document.createElement('div');
    meta.className = 'archive-meta';
    const title = document.createElement('strong');
    title.textContent = `${g.whiteName} vs. ${g.blackName} · ${g.result}`;
    const sub = document.createElement('small');
    sub.textContent = `${g.timeControl} · ${g.movesCount} Halbzüge · ${g.mode === 'bot' ? 'Bot' : 'Online'}`;
    meta.append(title, sub);
    const actions = document.createElement('div');
    actions.className = 'archive-actions';
    const revBtn = document.createElement('button');
    revBtn.type = 'button';
    revBtn.className = 'btn btn-primary btn-sm';
    revBtn.textContent = t('open_review');
    revBtn.addEventListener('click', () => beginAnalysis(g.pgn));
    const pgnBtn = document.createElement('button');
    pgnBtn.type = 'button';
    pgnBtn.className = 'btn btn-secondary btn-sm';
    pgnBtn.textContent = 'PGN';
    pgnBtn.addEventListener('click', () => downloadPgn(g.pgn, `${g.id}.pgn`));
    actions.append(revBtn, pgnBtn);
    row.append(meta, actions);
    frag.append(row);
  }
  el.replaceChildren(frag);
};

const loadPlayArchive = async () => {
  const el = $('#play-archive-list');
  if (!el) return;
  el.textContent = '…';
  try {
    const res = await fetch('/api/games');
    const data = await res.json();
    renderArchiveInto(el, data.items || []);
  } catch {
    el.textContent = 'Fehler beim Laden.';
  }
};

const loadLeaderboard = async () => {
  const el = $('#leaderboard-list');
  el.textContent = '…';
  try {
    const res = await fetch(`/api/leaderboard?category=${encodeURIComponent(state.lbCategory)}`);
    const data = await res.json();
    const items = data.items || [];
    if (items.length === 0) {
      el.textContent = state.lang === 'en' ? 'No ranked players yet.' : 'Noch keine Spieler in der Rangliste.';
      return;
    }
    const frag = document.createDocumentFragment();
    for (const row of items) {
      const div = document.createElement('div');
      div.className = 'lb-row';
      const r = document.createElement('span');
      r.className = 'lb-rank';
      r.textContent = `#${row.rank}`;
      const name = document.createElement('strong');
      name.textContent = row.username;
      const rec = document.createElement('span');
      rec.className = 'lb-rec';
      rec.textContent = `${row.wins}S/${row.draws}U/${row.losses}N`;
      const elo = document.createElement('span');
      elo.className = 'lb-elo';
      elo.textContent = String(row.elo);
      div.append(r, name, rec, elo);
      frag.append(div);
    }
    el.replaceChildren(frag);
  } catch {
    el.textContent = 'Fehler beim Laden.';
  }
};

const loadArchive = async () => {
  const el = $('#archive-list');
  el.textContent = '…';
  try {
    const mine = state.archiveTab === 'mine' ? '?mine=1' : '';
    const res = await fetch(`/api/games${mine}`);
    const data = await res.json();
    if (data.requiresAuth) {
      el.textContent = t('login_for_my_games');
      return;
    }
    renderArchiveInto(el, data.items || []);
  } catch {
    el.textContent = 'Fehler beim Laden.';
  }
};

// -------------------- Auth --------------------
const renderAccountState = () => {
  const loggedIn = Boolean(state.user);
  $('#auth-logged-out').hidden = loggedIn;
  $('#auth-logged-in').hidden = !loggedIn;
  if (state.user) {
    $('#acct-username').textContent = state.user.username;
    $('#acct-elo-bullet').textContent = String(state.user.eloBullet);
    $('#acct-elo-blitz').textContent = String(state.user.eloBlitz);
    $('#acct-elo-rapid').textContent = String(state.user.eloRapid);
    $('#acct-record').textContent = `${state.user.gamesPlayed} Partien · ${state.user.wins} S / ${state.user.draws} U / ${state.user.losses} N`;
    if (state.user.puzzleElo) {
      state.puzzleElo = state.user.puzzleElo;
      state.puzzleBest = Math.max(state.puzzleBest, state.user.puzzleBestStreak || 0);
    }
  }
  updateProfileChip();
  renderHomeHub();
};

const fetchMe = async () => {
  try {
    const res = await fetch('/api/auth/me');
    const data = await res.json();
    state.user = data.user || null;
    renderAccountState();
  } catch {
    // Silent retry next time.
  }
};

const submitAuth = async (mode) => {
  const username = $('#auth-username').value.trim();
  const password = $('#auth-password').value;
  if (!username || !password) return showToast('Bitte Benutzername und Passwort eingeben.');
  try {
    const res = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Anmeldung fehlgeschlagen.');
      return;
    }
    state.user = data.user;
    renderAccountState();
    $('#auth-password').value = '';
    showToast(mode === 'register' ? 'Konto erstellt und angemeldet!' : 'Erfolgreich angemeldet!');
    socket.disconnect().connect();
  } catch {
    showToast('Netzwerkfehler.');
  }
};

// -------------------- Event Bindings --------------------
$$('.nav-link').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.view)));
$$('[data-nav]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); setView(el.dataset.nav); }));
$$('[data-bottom-view]').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.bottomView)));
$('#profile-chip-btn')?.addEventListener('click', () => setView('settings'));
$('#sidebar-account-btn')?.addEventListener('click', () => setView('settings'));

// Mobile app topbar & Home Hub controls
$('#top-avatar-btn')?.addEventListener('click', () => setView('settings'));
$('#top-streak-btn')?.addEventListener('click', () => setView('puzzles'));
$('#top-social-btn')?.addEventListener('click', () => setView('leaderboard'));
$('#home-solve-btn')?.addEventListener('click', () => setView('puzzles'));
$('#home-analyze-btn')?.addEventListener('click', () => setView('analysis'));
$('#home-daily-btn')?.addEventListener('click', () => {
  state.puzzleTheme = 'all';
  if ($('#puzzle-theme')) $('#puzzle-theme').value = 'all';
  loadPuzzle(getDailyPuzzleIndex());
  setView('puzzles');
});
$('#home-all-games-btn')?.addEventListener('click', () => {
  setView('play');
  setPlayTab('archive');
});
$('#home-rec-play-btn')?.addEventListener('click', () => {
  const bot = getRecommendedBot();
  if (bot) startBotGame(bot.id);
});
$('#home-all-ratings-btn')?.addEventListener('click', () => setView('leaderboard'));
$$('.rating-card').forEach((card) => card.addEventListener('click', () => {
  const cat = card.dataset.ratingCat;
  if (cat === 'puzzles') setView('puzzles');
  else {
    state.lbCategory = ['bullet', 'blitz', 'rapid'].includes(cat) ? cat : 'blitz';
    setView('leaderboard');
  }
}));
$('#home-fixed-play-btn')?.addEventListener('click', () => setView('play'));
$('#home-desktop-play-btn')?.addEventListener('click', () => setView('play'));

// Mobile drawer
const toggleDrawer = () => {
  const isOpen = $('#app-sidebar')?.classList.contains('drawer-open');
  if (isOpen) closeDrawer();
  else openDrawer();
};
$('#hamburger-btn')?.addEventListener('click', toggleDrawer);
$('#bottom-more-btn')?.addEventListener('click', toggleDrawer);
$('#drawer-close-btn')?.addEventListener('click', closeDrawer);
$('#drawer-backdrop')?.addEventListener('click', closeDrawer);

// Play panel tabs
$$('[data-play-tab]').forEach((btn) => btn.addEventListener('click', () => setPlayTab(btn.dataset.playTab)));
$('#jump-bots-btn').addEventListener('click', () => setView('bots'));
$('#jump-friend-tab-btn').addEventListener('click', () => setPlayTab('friend'));

// Time control dropdown picker
$('#tc-dropdown-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  const menu = $('#tc-dropdown-menu');
  const btn = $('#tc-dropdown-btn');
  const willOpen = menu.hidden;
  menu.hidden = !willOpen;
  btn.classList.toggle('open', willOpen);
  btn.setAttribute('aria-expanded', String(willOpen));
});

$$('.tc-option').forEach((btn) => btn.addEventListener('click', (e) => {
  e.stopPropagation();
  state.selectedTimeControl = btn.dataset.control;
  updateTcDropdownUI();
  closeTcDropdown();
  if (!state.game) renderLiveBoard();
}));

document.addEventListener('click', (e) => {
  const menu = $('#tc-dropdown-menu');
  if (menu && !menu.hidden && !e.target.closest('.tc-picker')) {
    closeTcDropdown();
  }
});

$('#play-now-btn').addEventListener('click', () => {
  setName(playerDisplayName());
  state.queueing = true;
  $('#queue-notice').hidden = false;
  socket.emit('game:queue', { timeControl: state.selectedTimeControl, name: playerDisplayName() });
});
$('#cancel-queue').addEventListener('click', () => {
  socket.emit('game:queue:leave');
  state.queueing = false;
  $('#queue-notice').hidden = true;
});

$('#clear-premoves-btn').addEventListener('click', () => clearAllPremoves());

const toggleLang = () => {
  state.lang = setLang(state.lang === 'de' ? 'en' : 'de');
  applyI18n();
};
$('#sidebar-lang-toggle').addEventListener('click', toggleLang);
$('#lang-select').addEventListener('change', (e) => {
  state.lang = setLang(e.target.value);
  applyI18n();
});

$('#board-theme').addEventListener('change', (e) => applyTheme(e.target.value));
$('#sound-toggle').addEventListener('change', (e) => {
  state.soundEnabled = e.target.checked;
  localStorage.setItem('schach-sound', state.soundEnabled ? 'on' : 'off');
});
$('#premoves-toggle').addEventListener('change', (e) => {
  state.premovesEnabled = e.target.checked;
  localStorage.setItem('schach-premoves', state.premovesEnabled ? 'on' : 'off');
  if (!state.premovesEnabled) clearAllPremoves({ silent: true });
});
$('#premove-autoqueen-toggle').addEventListener('change', (e) => {
  state.premoveAutoQueen = e.target.checked;
  localStorage.setItem('schach-premove-autoqueen', state.premoveAutoQueen ? 'on' : 'off');
});
$('#player-name').addEventListener('change', (e) => setName(e.target.value));
$('#settings-name').addEventListener('change', (e) => setName(e.target.value));

// Friend rooms
$('#create-room').addEventListener('click', () => {
  setName(playerDisplayName());
  socket.emit('room:create', {
    timeControl: $('#room-tc').value || '3+2',
    colorPreference: $('#room-color').value || 'random',
    name: playerDisplayName()
  });
});
$('#join-room').addEventListener('click', () => {
  const code = $('#invite-code').value.trim();
  if (!code) return showToast('Bitte Einladungscode eingeben.');
  setName(playerDisplayName());
  socket.emit('room:join', { gameId: code, name: playerDisplayName() });
});
$('#watch-room').addEventListener('click', () => {
  const code = $('#invite-code').value.trim();
  if (!code) return showToast('Bitte Raum-Code eingeben.');
  socket.emit('room:watch', { gameId: code });
});

// Live board controls & actions
$('#flip-board').addEventListener('click', () => { state.flipped = !state.flipped; renderLiveBoard(); });
$('#live-prev').addEventListener('click', () => {
  if (!state.game?.history?.length) return;
  const cur = state.browsePly === null ? state.game.history.length : state.browsePly;
  state.browsePly = Math.max(0, cur - 1);
  renderLiveBoard();
});
$('#live-next').addEventListener('click', () => {
  if (!state.game?.history?.length || state.browsePly === null) return;
  const next = state.browsePly + 1;
  state.browsePly = next >= state.game.history.length ? null : next;
  renderLiveBoard();
});
$('#copy-invite-btn').addEventListener('click', () => {
  if (state.game?.id) copyText(`${location.origin}/?room=${state.game.id}`, 'Einladungslink kopiert!');
});
$('#copy-watch-btn').addEventListener('click', () => {
  if (state.game?.id) copyText(`${location.origin}/?watch=${state.game.id}`, 'Zuschauer-Link kopiert!');
});
$('#export-pgn').addEventListener('click', () => {
  if (state.mode === 'bot' && state.game?.pgn) downloadPgn(state.game.pgn, 'bot-partie.pgn');
  else socket.emit('game:pgn:request');
});
$('#analyze-game').addEventListener('click', () => {
  if (state.game?.pgn) beginAnalysis(state.game.pgn);
});
$('#offer-draw').addEventListener('click', () => socket.emit('game:draw:offer'));
$('#accept-draw').addEventListener('click', () => socket.emit('game:draw:respond', { accept: true }));
$('#decline-draw').addEventListener('click', () => socket.emit('game:draw:respond', { accept: false }));
$('#resign').addEventListener('click', () => {
  if (!window.confirm(t('confirm_resign'))) return;
  if (state.mode === 'bot') finishBotGame(state.color === 'w' ? '0-1' : '1-0', 'resignation');
  else socket.emit('game:resign');
});
$('#rematch').addEventListener('click', () => {
  if (state.mode === 'bot' && state.activeBot) startBotGame(state.activeBot.id);
  else socket.emit('game:rematch');
});
$('#back-lobby').addEventListener('click', () => {
  premoveQueue.clear();
  state.game = null;
  state.mode = null;
  state.browsePly = null;
  state.flipped = false;
  updatePremoveBar();
  renderLiveBoard();
});

$('#chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('#chat-input').value.trim();
  if (!text || !state.game) return;
  socket.emit('chat:send', { gameId: state.game.id, text });
  $('#chat-input').value = '';
});

// Analysis & Game Review
$('#load-sample-pgn').addEventListener('click', () => { $('#pgn-input').value = SAMPLE_PGN; });
$('#start-analysis').addEventListener('click', () => beginAnalysis($('#pgn-input').value));
$('#cancel-analysis').addEventListener('click', () => {
  state.analysisRunId += 1;
  state.analysisController?.cancel();
  state.analysisController = null;
  $('#cancel-analysis').hidden = true;
  $('#analysis-progress-label').textContent = 'Analyse abgebrochen.';
});
$('#new-analysis').addEventListener('click', () => {
  stopLinePlayback();
  stopExploreEngine();
  state.review = null;
  state.exploreChess = null;
  $('#analysis-results').hidden = true;
  $('#analysis-empty').hidden = false;
});
$('#review-first').addEventListener('click', () => jumpToReviewPly(0));
$('#review-prev').addEventListener('click', () => jumpToReviewPly(state.reviewIndex - 1));
$('#review-next').addEventListener('click', () => {
  if (!state.review) return;
  if (state.keyMomentsOnly && state.review.keyMoments.length) {
    const nextKm = state.review.keyMoments.find((p) => p > state.reviewIndex);
    if (nextKm !== undefined) return jumpToReviewPly(nextKm);
  }
  jumpToReviewPly(state.reviewIndex + 1);
});
$('#coach-next').addEventListener('click', () => $('#review-next').click());
$('#review-last').addEventListener('click', () => jumpToReviewPly(state.review?.moves.length || 0));
$('#review-flip').addEventListener('click', () => { state.reviewFlipped = !state.reviewFlipped; renderReview(); });
$('#review-key-moments').addEventListener('click', () => {
  state.keyMomentsOnly = !state.keyMomentsOnly;
  $('#review-key-moments').classList.toggle('active', state.keyMomentsOnly);
  showToast(state.keyMomentsOnly ? 'Schlüsselmomente-Modus aktiv' : 'Alle Züge');
});
$('#coach-best-arrow').addEventListener('click', () => { state.showBestArrow = !state.showBestArrow; renderReview(); });
$('#coach-show-line').addEventListener('click', playBestLineAnimation);
$('#coach-retry').addEventListener('click', () => {
  if (!state.review || state.reviewIndex === 0) return;
  state.retryActive = true;
  renderReview();
});
$('#exit-explore').addEventListener('click', () => {
  stopExploreEngine();
  state.exploreChess = null;
  $('#explore-bar').hidden = true;
  renderReview();
});

$('#eval-graph').addEventListener('click', (event) => {
  if (!state.review) return;
  const rect = event.currentTarget.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  jumpToReviewPly(Math.round(ratio * state.review.moves.length));
});

$$('[data-review-tab]').forEach((btn) => btn.addEventListener('click', () => {
  const tab = btn.dataset.reviewTab;
  $$('[data-review-tab]').forEach((b) => b.classList.toggle('active', b === btn));
  $('#review-pane-summary').classList.toggle('active', tab === 'summary');
  $('#review-pane-moves').classList.toggle('active', tab === 'moves');
}));

// Keyboard navigation & Escape cancels premoves / closes drawer
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if ($('#tc-dropdown-menu') && !$('#tc-dropdown-menu').hidden) {
      closeTcDropdown();
      return;
    }
    if ($('#app-sidebar').classList.contains('drawer-open')) {
      closeDrawer();
      return;
    }
    if (!premoveQueue.isEmpty()) {
      clearAllPremoves();
      return;
    }
  }
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
  const view = $('.view.active')?.id;
  if (view === 'view-analysis' && state.review) {
    if (e.key === 'ArrowLeft') jumpToReviewPly(state.reviewIndex - 1);
    else if (e.key === 'ArrowRight') $('#review-next').click();
  } else if (view === 'view-play' && state.game) {
    if (e.key === 'ArrowLeft') $('#live-prev').click();
    else if (e.key === 'ArrowRight') $('#live-next').click();
  }
});

// Puzzles
$('#puzzle-hint-btn').addEventListener('click', () => {
  state.puzzleHintStage = Math.min(2, state.puzzleHintStage + 1);
  renderPuzzle();
});
$('#puzzle-solution-btn').addEventListener('click', showPuzzleSolution);
$('#puzzle-next-btn').addEventListener('click', () => loadPuzzle(state.puzzleIndex + 1));
$('#puzzle-theme-filter').addEventListener('change', (e) => {
  state.puzzleFilter = e.target.value;
  loadPuzzle(0);
});

// Leaderboard & Archive tabs
$$('[data-lb-cat]').forEach((btn) => btn.addEventListener('click', () => {
  state.lbCategory = btn.dataset.lbCat;
  $$('[data-lb-cat]').forEach((b) => b.classList.toggle('active', b === btn));
  loadLeaderboard();
}));
$$('[data-arch-tab]').forEach((btn) => btn.addEventListener('click', () => {
  state.archiveTab = btn.dataset.archTab;
  $$('[data-arch-tab]').forEach((b) => b.classList.toggle('active', b === btn));
  loadArchive();
}));

// Auth
$('#auth-form').addEventListener('submit', (e) => { e.preventDefault(); submitAuth('login'); });
$('#auth-register-btn').addEventListener('click', () => submitAuth('register'));
$('#auth-logout-btn').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
  state.user = null;
  renderAccountState();
  showToast('Abgemeldet.');
  socket.disconnect().connect();
});

// -------------------- Socket.IO Events --------------------
const updateConnection = (label, online) => {
  $('#connection-label').textContent = label;
  $('#online-dot').style.background = online ? '#81b64c' : '#ca3431';
};

socket.on('connect', () => {
  updateConnection(t('online'), true);
  socket.emit('lobby:stats:request');
  const params = new URLSearchParams(location.search);
  const roomId = params.get('room');
  const watchId = params.get('watch');
  if (watchId && !state.autoWatchedRoom) {
    state.autoWatchedRoom = true;
    socket.emit('room:watch', { gameId: watchId });
    return;
  }
  if (state.token) {
    state.pendingRoom = roomId;
    socket.emit('session:resume', { token: state.token });
  } else if (roomId && !state.autoJoinedRoom) {
    state.autoJoinedRoom = true;
    socket.emit('room:join', { gameId: roomId, name: playerDisplayName() });
  }
});
socket.on('disconnect', () => updateConnection(t('reconnecting'), false));
socket.on('connect_error', () => updateConnection(t('connection_issue'), false));
socket.on('lobby:stats', ({ onlinePlayers, activeGames }) => {
  $('#lobby-live-stats').textContent = `${onlinePlayers} Online · ${activeGames} Partien`;
});
socket.on('session:ready', ({ token, game, color, queued }) => {
  if (token) {
    state.token = token;
    localStorage.setItem('schach-session', token);
  }
  if (color) state.color = color;
  if (game && state.mode !== 'bot') loadOnlineGame(game, color, 'online');
  if (queued) { state.queueing = true; $('#queue-notice').hidden = false; }
  const roomId = state.pendingRoom;
  if (roomId) {
    state.pendingRoom = null;
    if (game?.status === 'active') showToast('Beende zuerst deine laufende Partie.');
    else if (game?.id !== roomId) {
      state.autoJoinedRoom = true;
      socket.emit('room:join', { gameId: roomId, name: playerDisplayName() });
    }
  }
});
socket.on('session:expired', ({ message }) => {
  localStorage.removeItem('schach-session');
  state.token = null;
  if (message) showToast(message);
});
socket.on('queue:status', ({ status }) => {
  state.queueing = status === 'searching';
  $('#queue-notice').hidden = !state.queueing;
});
socket.on('match:found', ({ game }) => {
  state.queueing = false;
  $('#queue-notice').hidden = true;
  loadOnlineGame(game, state.color, 'online');
  showToast('Gegner gefunden! Viel Erfolg.');
});
socket.on('room:created', ({ gameId, inviteUrl, color }) => {
  state.mode = 'online';
  state.color = color || 'w';
  copyText(new URL(inviteUrl, location.origin).href, `Raum ${gameId} bereit – Link kopiert!`);
});
socket.on('watch:joined', ({ game }) => {
  loadOnlineGame(game, 'w', 'watch');
  showToast(t('spectator_mode'));
});
socket.on('game:update', ({ game }) => {
  if (state.mode === 'bot') return;
  loadOnlineGame(game, state.mode === 'watch' ? 'w' : state.color, state.mode || 'online');
});
socket.on('game:over', ({ result, game }) => {
  if (state.mode === 'bot') return;
  premoveQueue.clear();
  updatePremoveBar();
  if (game) state.game = game;
  playSound('gameover', state.soundEnabled);
  if (state.game) renderLiveBoard();
  showToast(result === '1/2-1/2' ? t('game_drawn') : `Partie beendet: ${result}`);
  fetchMe();
});
socket.on('game:error', ({ message }) => {
  state.queueing = false;
  $('#queue-notice').hidden = true;
  showToast(message);
});
socket.on('draw:offered', ({ color }) => {
  if (state.game) {
    state.game.drawOffer = color;
    renderLiveDetails();
  }
  if (color !== state.color) showToast('Dein Gegner bietet Remis an.');
});
socket.on('draw:declined', () => {
  if (state.game) {
    state.game.drawOffer = null;
    renderLiveDetails();
  }
  showToast('Remis-Angebot abgelehnt.');
});
socket.on('rematch:offered', ({ color }) => {
  showToast(color === state.color ? 'Revanche angefragt …' : 'Dein Gegner möchte eine Revanche!');
});
socket.on('rematch:started', ({ game }) => {
  premoveQueue.clear();
  state.color = state.color === 'w' ? 'b' : 'w';
  loadOnlineGame(game, state.color, 'online');
  showToast('Revanche gestartet!');
});
socket.on('chat:message', ({ gameId, message }) => {
  if (state.game?.id === gameId) {
    state.game.chat = [...(state.game.chat || []), message].slice(-50);
    renderChat(state.game.chat);
  }
});
socket.on('game:pgn', ({ pgn }) => downloadPgn(pgn));

setInterval(() => {
  if (state.game?.status === 'active' && !state.game.noClock) renderLiveDetails();
}, 250);
setInterval(() => {
  if (socket.connected) socket.emit('lobby:stats:request');
}, 15000);

// -------------------- Initialization --------------------
applyTheme(state.theme);
$('#sound-toggle').checked = state.soundEnabled;
$('#premoves-toggle').checked = state.premovesEnabled;
$('#premove-autoqueen-toggle').checked = state.premoveAutoQueen;
const storedPreset = localStorage.getItem('schach-analysis-strength');
$('#analysis-strength').value = ['mobile', 'balanced', 'deep'].includes(storedPreset) ? storedPreset : deviceProfile.defaultPreset;
$('#analysis-strength').addEventListener('change', (e) => localStorage.setItem('schach-analysis-strength', e.target.value));

setName(state.name);
applyI18n();
fetchMe();

const urlParams = new URLSearchParams(location.search);
if (urlParams.get('room')) {
  $('#invite-code').value = urlParams.get('room');
  setView('play');
  setPlayTab('friend');
} else if (urlParams.get('watch')) {
  $('#invite-code').value = urlParams.get('watch');
  setView('play');
  setPlayTab('friend');
} else {
  setView('home');
}
