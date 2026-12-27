import { Chess } from '/vendor/chess.js';
import { playSound, triggerHaptic, unlockAudio } from './audio.js';
import { ChessBoard } from './board.js';
import { BOTS, BotEngine, botAvatarUri, getBotById } from './bots.js';
import { generateChess960Fen } from './chess960.js';
import { getLang, localizeSan, setLang, t } from './i18n.js';
import { detectOpening, getAllOpenings } from './openings.js';
import { pieceDataUri } from './pieces.js';
import { PremoveQueue, getPremoveTargets as computePremoveTargets } from './premove.js';
import { PuzzleRushSession, getDailyDateKey, getDailyPuzzle } from './puzzle-rush.js';
import { PUZZLES, PUZZLE_THEMES, computePuzzleElo, evaluatePuzzleMove } from './puzzles.js';
import {
  CLASSIFICATION_ORDER,
  CLASSIFICATIONS,
  PIECE_VALUES,
  evalToBarMetrics,
  formatEvalScore,
  generateCoachComment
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
const socket = window.io({ autoConnect: false });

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

const storageGet = (key, fallback = null) => {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
};
const storageSet = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode access errors.
  }
};
const storageRemove = (key) => {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore private-mode access errors.
  }
};

const state = {
  user: null,
  token: storageGet('schach-session'),
  name: storageGet('schach-name', ''),
  soundEnabled: storageGet('schach-sound') !== 'off',
  hapticsEnabled: storageGet('schach-haptics') !== 'off',
  premovesEnabled: storageGet('schach-premoves') !== 'off',
  premoveAutoQueen: storageGet('schach-premove-autoqueen') !== 'off',
  theme: storageGet('schach-board-theme', 'green'),
  lang: getLang(),
  selectedTimeControl: '3+2',
  playTab: 'play',

  // Active game (online, watch, or bot)
  mode: null, // 'online' | 'watch' | 'bot' | null
  game: null,
  watchId: null,
  botChess: null,
  botStartFen: null,
  activeBot: null,
  botThinking: false,
  botRunId: 0,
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
  gameoverShownFor: null,
  openChallenges: [],
  myChallengeId: null,
  onlinePlayers: [],
  incomingChallenge: null,
  arenaState: { title: 'Terfens Blitz-Arena', timeControl: '3+2', joined: false, waiting: false, standings: [] },
  emoteTimers: { w: null, b: null },

  // Review / Game Review / Free Analysis Sandbox
  analysisMode: 'review', // 'review' | 'sandbox'
  review: null,
  reviewIndex: 0,
  reviewFlipped: false,
  showBestArrow: true,
  keyMomentsOnly: false,
  analysisController: null,
  analysisRunId: 0,
  linePlaybackTimer: null,
  linePlaybackEndTimer: null,
  retryActive: false,
  exploreChess: null,
  exploreController: null,
  exploreRunId: 0,
  exploreSearchPromise: null,
  threatActive: false,
  threatArrow: null,
  threatSan: '',
  threatController: null,
  threatRunId: 0,
  sandboxChess: new Chess(),
  sandboxFlipped: false,
  sandboxEngineOn: true,
  sandboxController: null,
  sandboxRunId: 0,
  sandboxSearchPromise: null,
  sandboxLastLines: [],
  sandboxPreviewArrow: null,
  sandboxThreatActive: false,
  sandboxThreatArrow: null,
  sandboxThreatController: null,
  sandboxThreatRunId: 0,

  // Puzzles (Classic / Rush / Daily)
  puzzleMode: 'classic', // 'classic' | 'rush' | 'daily'
  puzzleFilter: 'all',
  puzzleIndex: 0,
  puzzleStep: 0,
  puzzleChess: null,
  puzzleHintStage: 0,
  puzzleCompleted: false,
  puzzlePlayedMoves: [],
  puzzleBadge: null,
  puzzleBadgeTimer: null,
  puzzleActionTimer: null,
  puzzleRunId: 0,
  puzzleLastDelta: null,
  puzzleWrongState: false,
  puzzleElo: Number(storageGet('schach-puzzle-elo', 1200)),
  puzzleStreak: Number(storageGet('schach-puzzle-streak', 0)),
  puzzleBest: Number(storageGet('schach-puzzle-best', 0)),
  dailyStreak: Number(storageGet('schach-daily-streak', 0)),
  dailySolvedDate: storageGet('schach-daily-solved-date', ''),
  rushMode: '3min',
  rushSession: null,
  rushTimerId: null,
  rushBest3m: Number(storageGet('schach-rush-best-3min', 0)),
  rushBestSurvival: Number(storageGet('schach-rush-best-survival', 0)),

  // Leaderboard / Archive / Profile Modal
  lbCategory: 'blitz',
  archiveTab: 'recent',
  profileData: null,
  profileChartCat: 'blitz',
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
  storageSet('schach-name', clean);
  if ($('#player-name')) $('#player-name').value = clean;
  if ($('#settings-name')) $('#settings-name').value = clean;
  updateProfileChip();
};

const applyTheme = (theme) => {
  const valid = ['green', 'wood', 'slate', 'blue'].includes(theme) ? theme : 'green';
  state.theme = valid;
  document.documentElement.dataset.boardTheme = valid;
  storageSet('schach-board-theme', valid);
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

const notifyMoveFeedback = (kind) => {
  playSound(kind, state.soundEnabled);
  triggerHaptic(kind, state.hapticsEnabled);
};

const TC_META = {
  '1+0': { label: '1 Min', group: 'Bullet', icon: 'bullet' },
  '1+1': { label: '1 | 1', group: 'Bullet', icon: 'bullet' },
  '2+1': { label: '2 | 1', group: 'Bullet', icon: 'bullet' },
  '3+0': { label: '3 Min', group: 'Blitz', icon: 'blitz' },
  '3+2': { label: '3 | 2', group: 'Blitz', icon: 'blitz' },
  '5+0': { label: '5 Min', group: 'Blitz', icon: 'blitz' },
  '5+3': { label: '5 | 3', group: 'Blitz', icon: 'blitz' },
  '10+0': { label: '10 Min', group: 'Rapid', icon: 'rapid' },
  '15+10': { label: '15 | 10', group: 'Rapid', icon: 'rapid' },
  '30+0': { label: '30 Min', group: 'Rapid', icon: 'rapid' }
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
  populatePuzzleThemeFilter();
  updateTcDropdownUI();
  updateProfileChip();
  updatePremoveBar();
  renderBotsGrid();
  renderLiveBoard();
  renderHomeHub();
  renderChallengesList();
  if (state.review) {
    state.review.moves.forEach((m) => {
      m.coach = generateCoachComment(m, state.lang);
    });
    if ($('#white-game-rating')) $('#white-game-rating').textContent = `${t('game_rating')} ~${state.review.gameRating.white}`;
    if ($('#black-game-rating')) $('#black-game-rating').textContent = `${t('game_rating')} ~${state.review.gameRating.black}`;
    if ($('#review-engine-badge')) {
      $('#review-engine-badge').textContent = `Stockfish WASM · ${t('depth_word')} ${state.review.depth} · MultiPV=2`;
    }
    renderCountsTable(state.review.counts);
    renderPhasesGrid(state.review.phases);
    renderReview();
  }
  if (state.puzzleChess) renderPuzzle();
  if (state.analysisMode === 'sandbox') renderSandbox();
};

const getDailyPuzzleIndex = () => {
  const info = getDailyPuzzle(PUZZLES);
  return info ? info.index : 0;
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
    const isWhite = Boolean(myName && whiteName.toLowerCase() === myName);
    const isBlack = Boolean(myName && blackName.toLowerCase() === myName);
    const oppName = isBlack ? whiteName : (isWhite ? blackName : `${whiteName} – ${blackName}`);

    let resLabel = state.lang === 'en' ? 'Draw' : 'Remis';
    if (isWhite || isBlack) {
      if (g.result === '1-0') {
        resLabel = isBlack ? (state.lang === 'en' ? 'Loss' : 'Niederlage') : (state.lang === 'en' ? 'Win' : 'Sieg');
      } else if (g.result === '0-1') {
        resLabel = isBlack ? (state.lang === 'en' ? 'Win' : 'Sieg') : (state.lang === 'en' ? 'Loss' : 'Niederlage');
      }
    } else if (g.result === '1-0' || g.result === '0-1') {
      resLabel = g.result;
    } else if (g.result === '1/2-1/2') {
      resLabel = '½-½';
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
    const res = await fetch(state.user ? '/api/games?mine=1' : '/api/games');
    if (!res.ok) return;
    const data = await res.json();
    state.homeGames = data.items || [];
    renderHomeGames();
  } catch {
    // Keep existing starter or cached preview cards
  }
};

const setBotAvatarEl = (el, bot) => {
  if (!el || !bot) return;
  const img = document.createElement('img');
  img.src = botAvatarUri(bot);
  img.alt = bot.name || '';
  img.className = 'bot-avatar-img';
  img.draggable = false;
  el.style.background = 'transparent';
  el.replaceChildren(img);
};

const renderHomeHub = () => {
  const streak = Math.max(state.puzzleStreak || 0, state.dailyStreak || 0);
  const puzElo = state.puzzleElo || 1200;
  if ($('#top-streak-count')) $('#top-streak-count').textContent = String(streak);
  if ($('#home-puzzle-elo')) $('#home-puzzle-elo').textContent = String(puzElo);
  if ($('#home-puzzle-streak')) $('#home-puzzle-streak').textContent = String(state.puzzleStreak || 0);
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
    setBotAvatarEl($('#home-rec-avatar'), bot);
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
  if (name === 'analysis' && state.mode === 'online' && state.game && state.game.status === 'active') {
    showToast('Fair-Play-Schutz: Die lokale Stockfish-Analyse ist während einer aktiven Online-Partie deaktiviert.');
    return;
  }
  closeDrawer();
  document.body.dataset.activeView = name;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  $$('.nav-link').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $$('[data-bottom-view]').forEach((b) => b.classList.toggle('active', b.dataset.bottomView === name));

  if (name !== 'analysis') {
    stopSandboxEngine();
    stopThreatEngine();
    stopSandboxThreatEngine();
  }
  if (name === 'home') {
    renderHomeHub();
    loadHomeGames();
  }
  if (name === 'play') {
    renderLiveBoard();
    if (socket.connected) {
      socket.emit('lobby:stats:request');
      socket.emit('lobby:challenges:request');
    }
  }
  if (name === 'analysis') {
    if (state.analysisMode === 'sandbox') {
      renderSandbox();
      if (state.sandboxEngineOn) runSandboxEngine();
    } else if (state.review) {
      renderReview();
    }
  }
  if (name === 'puzzles') {
    if (state.puzzleMode === 'rush') {
      loadRushLeaderboard();
      renderRushHud();
    } else if (!state.puzzleChess) {
      loadPuzzle(state.puzzleMode === 'daily' ? getDailyPuzzleIndex() : 0);
    }
    updateDailyBanner();
  }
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

const sandboxBoard = new ChessBoard($('#sandbox-board-wrap'), {
  interactive: true,
  premovesEnabled: () => false,
  canDragPiece: (piece) => Boolean(state.sandboxChess && piece.color === state.sandboxChess.turn()),
  isMyTurn: () => Boolean(state.sandboxChess),
  getColor: () => state.sandboxChess?.turn() || 'w',
  onMove: ({ from, to, promotion }) => handleSandboxMove(from, to, promotion)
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

const chessAtHistoryPly = (history, ply, startFen = null) => {
  const c = startFen ? new Chess(startFen) : new Chess();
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
  const startFen = state.game.startFen || (state.mode === 'bot' ? state.botStartFen : null);
  const chess = state.browsePly === null ? new Chess(state.game.fen) : chessAtHistoryPly(history, viewPly, startFen);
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
  if (state.mode === 'bot' && state.activeBot) {
    setBotAvatarEl($('#opponent-avatar'), state.activeBot);
  } else {
    $('#opponent-avatar').style.background = '';
    $('#opponent-avatar').textContent = (opp?.name || '?').slice(0, 1).toUpperCase();
  }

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
  const opening = game.variant === 'chess960' ? null : detectOpening(ucis, state.lang);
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
    subEl.textContent = formatGameReason(game.reason);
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

  const varTag = game.variant === 'chess960' ? ' · 960' : '';
  $('#game-mode-label').textContent = state.mode === 'bot'
    ? `BOT · ${state.activeBot?.name || ''} (${state.activeBot?.elo || ''})${varTag}`
    : `${game.timeControl?.label || 'LIVE'}${varTag}`;
  const specCount = game.spectatorCount || 0;
  $('#spectator-pill').hidden = state.mode === 'bot' || specCount === 0;
  $('#spectator-pill').textContent = `${specCount} ${t('spectators')}`;

  $('#copy-invite-btn').hidden = state.mode !== 'online' || game.status !== 'waiting';
  $('#copy-watch-btn').hidden = state.mode === 'bot';
  $('#offer-draw').hidden = state.mode === 'bot' || state.mode === 'watch';
  if ($('#takeback-btn')) {
    $('#takeback-btn').hidden = state.mode === 'watch' || history.length === 0;
  }
  $('#game-actions').hidden = game.status !== 'active' || state.mode === 'watch';
  $('#finished-actions').hidden = game.status !== 'finished';
  $('#rematch').hidden = state.mode === 'watch';
  $('#analyze-game').hidden = history.length === 0 || (game.status !== 'finished' && state.mode !== 'bot');
  $('#chat-card').hidden = state.mode === 'bot';
  if ($('#emote-bar')) $('#emote-bar').hidden = state.mode === 'watch' || game.status === 'waiting';
  $('#draw-notice').hidden = state.mode !== 'online' || !game.drawOffer || game.drawOffer === ownColor || game.status !== 'active';
  if ($('#takeback-notice')) {
    $('#takeback-notice').hidden = state.mode !== 'online' || !game.takebackOffer || game.takebackOffer === ownColor || game.status !== 'active';
  }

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

const formatGameReason = (reason) => {
  if (!reason) return '';
  const map = {
    checkmate: 'reason_checkmate',
    resignation: 'reason_resignation',
    timeout: 'reason_timeout',
    stalemate: 'reason_stalemate',
    agreement: 'reason_agreement',
    disconnect: 'reason_disconnect',
    draw: 'reason_draw',
    repetition: 'gameover_reason_repetition',
    insufficient: 'gameover_reason_insufficient',
    fifty: 'gameover_reason_fifty'
  };
  return t(map[reason] || `reason_${reason}`) || reason;
};

const openGameOverModal = (game) => {
  if (!game || state.gameoverShownFor === game.id) return;
  state.gameoverShownFor = game.id;
  const modal = $('#gameover-modal');
  if (!modal) return;
  const ownColor = state.mode === 'watch' ? 'w' : (state.color || 'w');
  const won = (game.result === '1-0' && ownColor === 'w') || (game.result === '0-1' && ownColor === 'b');
  const isDraw = game.result === '1/2-1/2';

  const header = $('#gameover-header');
  if (header) {
    header.classList.toggle('lost', !isDraw && !won && state.mode !== 'watch');
    header.classList.toggle('draw', isDraw);
  }
  if ($('#gameover-title')) {
    $('#gameover-title').textContent = isDraw
      ? t('game_drawn')
      : (state.mode === 'watch' ? `${game.result}` : (won ? t('game_won') : t('game_lost')));
  }
  if ($('#gameover-reason')) {
    $('#gameover-reason').textContent = formatGameReason(game.reason);
  }
  const reportBtn = $('#gameover-report-btn');
  if (reportBtn) {
    const canReport = state.mode === 'online' && Boolean(game.id) && Boolean(state.user);
    reportBtn.hidden = !canReport;
    reportBtn.disabled = false;
    reportBtn.textContent = 'Fair-Play melden';
    reportBtn.dataset.gameId = canReport ? game.id : '';
  }

  const setPlayerBox = (prefix, side) => {
    const p = game.players?.[side];
    const name = p?.name || (side === 'w' ? t('white') : t('black'));
    const elo = p?.elo;
    const delta = game.eloDelta?.[side];
    $(`#${prefix}-name`).textContent = name;
    const avEl = $(`#${prefix}-avatar`);
    if (side !== ownColor && state.mode === 'bot' && state.activeBot) {
      setBotAvatarEl(avEl, state.activeBot);
    } else {
      avEl.style.background = '';
      avEl.textContent = name.slice(0, 1).toUpperCase();
    }
    const eloText = elo ? `${elo}${delta ? ` (${delta > 0 ? '+' : ''}${delta})` : ''}` : '—';
    $(`#${prefix}-elo`).textContent = eloText;
    const isWinner = (game.result === '1-0' && side === 'w') || (game.result === '0-1' && side === 'b');
    $(`#${prefix}-box`).classList.toggle('winner', isWinner);
  };

  setPlayerBox('go-white', 'w');
  setPlayerBox('go-black', 'b');
  const seriesBadge = $('#gameover-series-badge');
  if (seriesBadge) {
    if (game.series && game.series.gameNumber > 1) {
      const wScore = game.series.whiteWins + (game.result === '1-0' ? 1 : 0);
      const bScore = game.series.blackWins + (game.result === '0-1' ? 1 : 0);
      const draws = game.series.draws + (game.result === '1/2-1/2' ? 1 : 0);
      seriesBadge.textContent = `Serie (Partie ${game.series.gameNumber}): ${wScore} – ${bScore}${draws ? ` (${draws} Remis)` : ''}`;
      seriesBadge.hidden = false;
    } else {
      seriesBadge.hidden = true;
    }
  }
  if ($('#gameover-rematch-btn')) $('#gameover-rematch-btn').hidden = state.mode === 'watch';
  if ($('#gameover-analyze-btn')) $('#gameover-analyze-btn').hidden = !(game.history?.length > 0);
  modal.hidden = false;
};

const closeGameOverModal = () => {
  const modal = $('#gameover-modal');
  if (modal) modal.hidden = true;
};

const showEmoteBubble = (color, text) => {
  const ownColor = state.mode === 'watch' ? 'w' : (state.color || 'w');
  const el = color === ownColor ? $('#own-emote-bubble') : $('#opponent-emote-bubble');
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(state.emoteTimers[color]);
  state.emoteTimers[color] = setTimeout(() => { el.hidden = true; }, 3200);
};

const loadOnlineGame = (game, color, mode = 'online') => {
  if (!game) return;
  const prev = state.game;
  if (prev && prev.id !== game.id) {
    premoveQueue.clear();
    state.browsePly = null;
    state.lastLowTickSec = null;
    state.gameoverShownFor = null;
    closeGameOverModal();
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
    notifyMoveFeedback(game.status === 'finished' ? 'gameover' : (game.inCheck ? 'check' : (latest?.captured ? 'capture' : (latest?.promotion ? 'promote' : (latest?.san?.startsWith('O-O') ? 'castle' : 'move')))));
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
    setBotAvatarEl(av, bot);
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
  if (state.botStartFen) {
    headers.push('[SetUp "1"]', `[FEN "${state.botStartFen}"]`);
  }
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

const startBotGame = (botId, { customStartFen = null, variant = null } = {}) => {
  const bot = getBotById(botId);
  const colorSel = $('#bot-color')?.value || 'w';
  const color = colorSel === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorSel;
  const tcVal = $('#bot-tc')?.value || '10+0';
  const noClock = tcVal === '0+0';
  const [baseMin, incSec] = tcVal.split('+').map(Number);
  const baseMs = noClock ? 0 : (baseMin || 10) * 60 * 1000;
  const pickedVariant = variant || $('#bot-variant')?.value || 'standard';

  let startFen = null;
  if (customStartFen) {
    startFen = customStartFen;
  } else if (pickedVariant === 'chess960') {
    startFen = generateChess960Fen().fen;
  }

  premoveQueue.clear();
  closeGameOverModal();
  state.botRunId += 1;
  state.gameoverShownFor = null;
  state.mode = 'bot';
  state.activeBot = bot;
  state.color = color;
  state.flipped = false;
  state.browsePly = null;
  state.botThinking = false;
  state.botStartFen = startFen;
  state.botChess = startFen ? new Chess(startFen) : new Chess();
  state.clockReceivedAt = Date.now();
  liveBoard.clearDrawings();

  const pName = playerDisplayName();
  const oppColor = color === 'w' ? 'b' : 'w';
  state.game = {
    id: `BOT-${Date.now()}`,
    status: 'active',
    variant: pickedVariant,
    startFen,
    fen: state.botChess.fen(),
    pgn: '*',
    history: [],
    turn: state.botChess.turn(),
    inCheck: state.botChess.isCheck(),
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
  if (state.botChess.turn() !== color) triggerBotTurn();
};

const finishBotGame = (result, reason) => {
  if (!state.game || state.game.status === 'finished') return;
  state.botRunId += 1;
  premoveQueue.clear();
  updatePremoveBar();
  state.game.status = 'finished';
  state.game.result = result;
  state.game.reason = reason;
  state.botThinking = false;
  syncBotGameState();
  notifyMoveFeedback('gameover');
  renderLiveBoard();
  openGameOverModal(state.game);

  if (state.user) {
    const history = state.game.history || [];
    const opening = state.game.variant === 'chess960' ? null : detectOpening(history.map((m) => m.uci), state.lang);
    fetch('/api/games/bot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerColor: state.color,
        botName: state.activeBot?.name || 'Bot',
        botElo: state.activeBot?.elo || 1200,
        timeControl: state.game.noClock ? '∞' : ($('#bot-tc')?.value || '10+0'),
        result,
        reason,
        pgn: state.game.pgn,
        opening: opening ? `${opening.eco} ${opening.name}` : (state.game.variant === 'chess960' ? 'Chess960' : ''),
        movesCount: history.length
      })
    }).catch(() => {});
  }
};

const takebackBotMove = () => {
  if (!state.botChess || state.mode !== 'bot' || state.game?.status !== 'active') return;
  if (state.botThinking) return;
  const hist = state.botChess.history();
  if (hist.length === 0) return;
  // Undo up to 2 plies so it is the player's turn again
  state.botChess.undo();
  if (state.botChess.turn() !== state.color && state.botChess.history().length > 0) {
    state.botChess.undo();
  }
  premoveQueue.clear();
  updatePremoveBar();
  state.browsePly = null;
  syncBotGameState();
  renderLiveBoard();
  showToast(state.lang === 'en' ? 'Move taken back.' : 'Zug zurückgenommen.');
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
    notifyMoveFeedback(soundForMove(state.botChess, moved));
    syncBotGameState();
    renderLiveBoard();

    if (state.botChess.isCheckmate()) return finishBotGame(state.color === 'w' ? '1-0' : '0-1', 'checkmate');
    if (state.botChess.isDraw()) {
      const reason = state.botChess.isStalemate()
        ? 'stalemate'
        : (state.botChess.isThreefoldRepetition() ? 'repetition' : (state.botChess.isInsufficientMaterial() ? 'insufficient' : 'draw'));
      return finishBotGame('1/2-1/2', reason);
    }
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

  const runId = ++state.botRunId;
  state.botThinking = true;
  renderLiveDetails();
  const thinkStart = Date.now();
  try {
    const choice = await botEngine.pickMove(new Chess(state.botChess.fen()), bot);
    const elapsed = Date.now() - thinkStart;
    if (elapsed < 380) await new Promise((r) => setTimeout(r, 380 - elapsed));
    if (runId !== state.botRunId || !state.game || state.game.status !== 'active' || state.mode !== 'bot') return;
    if (!choice) return;

    const moved = state.botChess.move({ from: choice.from, to: choice.to, promotion: choice.promotion || 'q' });
    if (!state.game.noClock) {
      state.game.clocks[botColor] = Math.max(0, state.game.clocks[botColor] - (Date.now() - state.clockReceivedAt)) + (state.game.incrementMs || 0);
    }
    state.clockReceivedAt = Date.now();
    state.botThinking = false;
    notifyMoveFeedback(soundForMove(state.botChess, moved));
    syncBotGameState();
    if (Math.random() < 0.35) showBotQuip();
    renderLiveBoard();

    if (state.botChess.isCheckmate()) return finishBotGame(botColor === 'w' ? '1-0' : '0-1', 'checkmate');
    if (state.botChess.isDraw()) {
      const reason = state.botChess.isStalemate()
        ? 'stalemate'
        : (state.botChess.isThreefoldRepetition() ? 'repetition' : (state.botChess.isInsufficientMaterial() ? 'insufficient' : 'draw'));
      return finishBotGame('1/2-1/2', reason);
    }

    // Execute queued premove immediately (0 ms delay)
    executeQueuedPremoveIfReady(state.botChess, submitBotPlayerMove);
  } catch (err) {
    if (runId !== state.botRunId) return;
    state.botThinking = false;
    renderLiveDetails();
    showToast(err.message || 'Bot-Fehler');
  }
};

// -------------------- Game Review / Analysis --------------------
const makeBookIconSvg = () => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '11');
  svg.setAttribute('height', '11');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M2 5.5A2.5 2.5 0 0 1 4.5 3H12v18H4.5A2.5 2.5 0 0 1 2 18.5v-13ZM22 5.5A2.5 2.5 0 0 0 19.5 3H12v18h7.5a2.5 2.5 0 0 0 2.5-2.5v-13Z');
  svg.append(path);
  return svg;
};

const fillClassDot = (dot, meta) => {
  dot.style.background = meta.color;
  if (meta.key === 'book') {
    dot.replaceChildren(makeBookIconSvg());
  } else {
    dot.textContent = meta.symbol;
  }
};

const flipFenTurn = (fen) => {
  if (!fen) return null;
  const parts = String(fen).trim().split(/\s+/);
  if (parts.length < 4) return null;
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  const candidate = parts.join(' ');
  try {
    const check = new Chess(candidate);
    if (check.isCheck()) return null;
    return check.fen();
  } catch {
    return null;
  }
};

const formatPvSan = (fen, pvUcis, lang = state.lang, maxPlies = 6) => {
  if (!fen || !Array.isArray(pvUcis) || pvUcis.length === 0) return '';
  let temp;
  try {
    temp = new Chess(fen);
  } catch {
    return pvUcis.slice(0, maxPlies).join(' ');
  }
  const tokens = [];
  const startTurn = temp.turn();
  const baseMoveNum = Number(fen.split(/\s+/)[5]) || 1;
  let plyOffset = 0;

  for (const uci of pvUcis.slice(0, maxPlies)) {
    if (!uci || uci.length < 4) break;
    const isWhite = temp.turn() === 'w';
    try {
      const m = temp.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
      if (!m) break;
      const moveNum = baseMoveNum + Math.floor((plyOffset + (startTurn === 'b' ? 1 : 0)) / 2);
      const san = localizeSan(m.san, lang);
      if (isWhite) {
        tokens.push(`${moveNum}. ${san}`);
      } else if (plyOffset === 0) {
        tokens.push(`${moveNum}... ${san}`);
      } else {
        tokens.push(san);
      }
      plyOffset += 1;
    } catch {
      break;
    }
  }
  return tokens.join(' ');
};

const stopLinePlayback = () => {
  if (state.linePlaybackEndTimer) {
    clearTimeout(state.linePlaybackEndTimer);
    state.linePlaybackEndTimer = null;
  }
  if (state.linePlaybackTimer) {
    clearInterval(state.linePlaybackTimer);
    state.linePlaybackTimer = null;
    if ($('#coach-show-line')) $('#coach-show-line').textContent = t('show_line');
  }
};

const stopExploreEngine = ({ terminate = true } = {}) => {
  state.exploreRunId += 1;
  if (terminate) {
    state.exploreController?.terminate();
    state.exploreController = null;
    state.exploreSearchPromise = null;
  } else {
    state.exploreController?.stop();
  }
};

const stopThreatEngine = () => {
  state.threatRunId += 1;
  state.threatController?.terminate();
  state.threatController = null;
  state.threatActive = false;
  state.threatArrow = null;
  state.threatSan = '';
  if ($('#coach-threat')) {
    $('#coach-threat').classList.remove('active');
    $('#coach-threat').textContent = t('show_threat');
  }
  if ($('#coach-threat-note')) {
    $('#coach-threat-note').hidden = true;
    $('#coach-threat-note').textContent = '';
  }
};

const stopSandboxThreatEngine = () => {
  state.sandboxThreatRunId += 1;
  state.sandboxThreatController?.terminate();
  state.sandboxThreatController = null;
  state.sandboxThreatActive = false;
  state.sandboxThreatArrow = null;
  if ($('#sandbox-threat')) {
    $('#sandbox-threat').classList.remove('active');
    $('#sandbox-threat').textContent = t('show_threat');
  }
};

const activeReviewChess = () => {
  if (state.exploreChess) return state.exploreChess;
  if (state.retryActive && state.review && state.reviewIndex > 0) {
    return new Chess(state.review.moves[state.reviewIndex - 1].fenBefore);
  }
  if (!state.review) return new Chess();
  const c = state.review.headers?.FEN ? new Chess(state.review.headers.FEN) : new Chess();
  for (let i = 0; i < state.reviewIndex; i += 1) {
    const uci = state.review.moves[i].uci;
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
  }
  return c;
};

const beginAnalysis = (pgn) => {
  if (!pgn?.trim()) {
    showToast(t('paste_pgn_first'));
    return;
  }
  stopLinePlayback();
  stopExploreEngine();
  stopThreatEngine();
  stopSandboxEngine();
  stopSandboxThreatEngine();
  state.analysisMode = 'review';
  $$('[data-analysis-mode]').forEach((b) => b.classList.toggle('active', b.dataset.analysisMode === 'review'));
  if ($('#analysis-sandbox')) $('#analysis-sandbox').hidden = true;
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
  $('#analysis-progress-label').textContent = state.lang === 'en'
    ? `Starting Stockfish WASM (${deviceProfile.hashMb} MB hash · MultiPV=2)…`
    : `Starte Stockfish WASM (${deviceProfile.hashMb} MB Speicher · MultiPV=2) …`;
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
    $('#analysis-progress-label').textContent = error.message || t('analysis_failed');
    showToast(error.message || t('analysis_failed'));
  }).finally(() => {
    if (runId !== state.analysisRunId) return;
    controller.terminate();
    state.analysisController = null;
    $('#cancel-analysis').hidden = true;
  });
};

const syncKeyMomentsUI = () => {
  const count = state.review?.keyMoments?.length || 0;
  if ($('#coach-km-count')) $('#coach-km-count').textContent = String(count);
  $('#review-key-moments')?.classList.toggle('active', state.keyMomentsOnly);
  $('#coach-key-moments')?.classList.toggle('active', state.keyMomentsOnly);
};

const completeAnalysis = (result) => {
  state.review = result;
  state.reviewIndex = 0;
  state.retryActive = false;
  state.exploreChess = null;
  state.showBestArrow = true;
  state.keyMomentsOnly = false;
  stopThreatEngine();
  syncKeyMomentsUI();

  $('#analysis-empty').hidden = true;
  $('#analysis-results').hidden = false;
  $('#analysis-progress-wrap').hidden = true;

  $('#sum-white-name').textContent = result.headers?.White || t('white');
  $('#sum-black-name').textContent = result.headers?.Black || t('black');
  $('#white-accuracy').textContent = `${result.accuracy.white}%`;
  $('#black-accuracy').textContent = `${result.accuracy.black}%`;
  $('#white-game-rating').textContent = `${t('game_rating')} ~${result.gameRating.white}`;
  $('#black-game-rating').textContent = `${t('game_rating')} ~${result.gameRating.black}`;
  $('#review-engine-badge').textContent = `Stockfish WASM · ${t('depth_word')} ${result.depth} · MultiPV=2`;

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

const applyEvalBarMetrics = (bar, fill, label, evalObj, flipped) => {
  const m = evalToBarMetrics(evalObj);
  if (fill) fill.style.height = `${m.whiteShare}%`;
  if (bar) {
    bar.classList.toggle('flipped', Boolean(flipped));
    bar.classList.toggle('black-winning', m.isBlackWinning);
    bar.classList.toggle('is-checkmate', m.isCheckmate);
  }
  if (label) label.textContent = m.label;
};

const updateEvalBar = (evalObj) => {
  applyEvalBarMetrics(
    $('#review-eval-bar'),
    $('#review-eval-fill'),
    $('#review-eval-label'),
    evalObj,
    state.reviewFlipped
  );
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
    fillClassDot(dot, meta);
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
  const wAbbr = state.lang === 'en' ? 'W' : 'W';
  const bAbbr = state.lang === 'en' ? 'B' : 'S';
  const frag = document.createDocumentFragment();
  for (const [k, label] of defs) {
    const box = document.createElement('div');
    box.className = 'phase-box';
    const st = document.createElement('strong');
    st.textContent = label;
    const p = phases?.[k];
    const wTxt = document.createElement('span');
    wTxt.textContent = `${wAbbr}: ${p?.w ? `${p.w.accuracy}%` : '—'}`;
    const bTxt = document.createElement('span');
    bTxt.textContent = `${bAbbr}: ${p?.b ? `${p.b.accuracy}%` : '—'}`;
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
    const share = evalToBarMetrics(ev).whiteShare / 100;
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
      cy: Math.max(4, Math.min(H - 4, toY(evals[m.ply]))).toFixed(1),
      r: 3.6,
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
        fillClassDot(dot, meta);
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
  stopThreatEngine();
  state.exploreChess = null;
  state.retryActive = false;
  $('#explore-bar').hidden = true;
  state.reviewIndex = Math.max(0, Math.min(state.review?.moves.length || 0, ply));
  renderReview();
};

const toggleReviewThreat = async () => {
  if (!state.review) return;
  if (state.threatActive) {
    stopThreatEngine();
    renderReview();
    return;
  }
  const chess = activeReviewChess();
  const flippedFen = flipFenTurn(chess.fen());
  if (!flippedFen) {
    showToast(t('threat_unavailable'));
    return;
  }
  state.threatActive = true;
  state.threatArrow = null;
  state.threatSan = '';
  const runId = ++state.threatRunId;
  if ($('#coach-threat')) {
    $('#coach-threat').classList.add('active');
    $('#coach-threat').textContent = t('hide_threat');
  }
  if ($('#coach-threat-note')) {
    $('#coach-threat-note').hidden = false;
    $('#coach-threat-note').textContent = t('calculating_threat');
  }
  const ctrl = new StockfishWorkerController();
  state.threatController = ctrl;
  try {
    await ctrl.initialize({ hashMb: 16, multiPv: 1 });
    const res = await ctrl.search(flippedFen, { depth: 10, multiPv: 1 });
    if (runId !== state.threatRunId) return;
    const best = res?.bestMove || res?.pv?.[0];
    if (!best || best.length < 4) {
      if ($('#coach-threat-note')) $('#coach-threat-note').textContent = t('no_threat');
      return;
    }
    let san = best;
    try {
      const tmp = new Chess(flippedFen);
      const mv = tmp.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] || 'q' });
      if (mv) san = localizeSan(mv.san, state.lang);
    } catch {
      // Keep UCI fallback
    }
    state.threatArrow = { from: best.slice(0, 2), to: best.slice(2, 4), color: '#ca3431' };
    state.threatSan = san;
    if ($('#coach-threat-note')) {
      $('#coach-threat-note').textContent = `${t('threat_prefix')}: ${san}`;
    }
    renderReview();
  } catch (err) {
    if (runId === state.threatRunId && !(err instanceof AnalysisCancelledError)) {
      stopThreatEngine();
      showToast(err.message || t('engine_error'));
      renderReview();
    }
  } finally {
    if (runId === state.threatRunId) {
      ctrl.terminate();
      state.threatController = null;
    }
  }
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
  if (state.threatActive && state.threatArrow) {
    arrows.push(state.threatArrow);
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

  if (!state.exploreChess) {
    updateEvalBar(evaluations[count] || evaluations.at(-1));
  }
  $('#review-position').textContent = count === 0
    ? t('review_start_label')
    : `${Math.ceil(count / 2)}. ${count % 2 ? t('white') : t('black')}`;

  const coachBadge = $('#coach-badge');
  if (state.exploreChess) {
    coachBadge.textContent = 'PV';
    coachBadge.style.background = '#1baca6';
    $('#coach-title').textContent = t('free_explore');
    $('#coach-body').textContent = t('free_explore_hint');
    $('#coach-show-line').hidden = true;
    $('#coach-retry').hidden = true;
  } else if (state.retryActive && move) {
    coachBadge.textContent = '?';
    coachBadge.style.background = '#e6912c';
    $('#coach-title').textContent = t('retry_prompt');
    $('#coach-body').textContent = state.lang === 'en'
      ? 'Play a stronger move directly on the board.'
      : 'Ziehe den besseren Zug direkt auf dem Brett!';
    $('#coach-show-line').hidden = true;
    $('#coach-retry').hidden = true;
  } else if (move) {
    const c = move.coach || generateCoachComment(move, state.lang);
    const meta = CLASSIFICATIONS[move.classification] || CLASSIFICATIONS.good;
    coachBadge.style.background = c.color || meta.color;
    if (move.classification === 'book') coachBadge.replaceChildren(makeBookIconSvg());
    else coachBadge.textContent = c.badge;
    $('#coach-title').textContent = c.title;
    $('#coach-body').textContent = c.body;
    $('#coach-show-line').hidden = !(move.bestLine && move.bestLine.length > 0 && move.bestMove !== move.uci);
    $('#coach-retry').hidden = !['inaccuracy', 'mistake', 'miss', 'blunder'].includes(move.classification);
  } else {
    coachBadge.textContent = '★';
    coachBadge.style.background = '#81b64c';
    $('#coach-title').textContent = t('review_ready');
    $('#coach-body').textContent = state.lang === 'en'
      ? `White ${state.review.accuracy.white}% vs Black ${state.review.accuracy.black}%. Click Next to review every move.`
      : `Weiß ${state.review.accuracy.white} % vs. Schwarz ${state.review.accuracy.black} %. Klicke auf „Weiter“ für jeden Zug.`;
    $('#coach-show-line').hidden = true;
    $('#coach-retry').hidden = true;
  }

  renderEvalGraph();
  renderReviewMoveList();
  syncKeyMomentsUI();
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

  stopThreatEngine();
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

const renderExploreLines = (fen, lines, toWhiteScore) => {
  const wrap = $('#explore-lines');
  if (!wrap) return;
  const frag = document.createDocumentFragment();
  (lines || []).slice(0, 3).forEach((ln, idx) => {
    const sc = ln.score ? toWhiteScore(ln.score) : { cp: 0, mate: null };
    const first = ln.pv?.[0];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `explore-line-row line-${idx + 1}`;
    const scoreEl = document.createElement('span');
    scoreEl.className = 'line-score';
    scoreEl.textContent = formatEvalScore(sc);
    const pvEl = document.createElement('span');
    pvEl.className = 'line-pv';
    pvEl.textContent = formatPvSan(fen, ln.pv || [], state.lang, 6);
    btn.append(scoreEl, pvEl);
    if (first && first.length >= 4) {
      btn.addEventListener('click', () => handleReviewMove(first.slice(0, 2), first.slice(2, 4), first[4] || 'q'));
    }
    frag.append(btn);
  });
  wrap.replaceChildren(frag);
};

const runLiveExplore = async (fen) => {
  stopExploreEngine({ terminate: false });
  const runId = state.exploreRunId;
  const posChess = new Chess(fen);
  const turn = posChess.turn();
  const toWhiteScore = (sc) => ({
    cp: turn === 'w' ? sc.cp : -sc.cp,
    mate: sc.mate === null || sc.mate === undefined ? null : (sc.mate === 0 ? 0 : (turn === 'w' ? sc.mate : -sc.mate)),
    winner: sc.winner || null
  });

  if (posChess.isCheckmate()) {
    const winner = turn === 'w' ? 'b' : 'w';
    updateEvalBar({ cp: winner === 'w' ? 30000 : -30000, mate: 0, winner });
    $('#explore-depth').textContent = t('mate_word');
    $('#explore-lines').replaceChildren();
    return;
  }
  if (posChess.isDraw() || posChess.isStalemate()) {
    updateEvalBar({ cp: 0, mate: null, winner: 'draw' });
    $('#explore-depth').textContent = t('draw_word');
    $('#explore-lines').replaceChildren();
    return;
  }

  $('#explore-depth').textContent = t('starting_short');
  $('#explore-lines').replaceChildren();
  if (state.exploreSearchPromise) {
    try { await state.exploreSearchPromise; } catch { /* ignore */ }
    if (runId !== state.exploreRunId) return;
  }
  if (!state.exploreController || state.exploreController.cancelled || state.exploreController.activeSearch) {
    state.exploreController?.terminate();
    state.exploreController = new StockfishWorkerController();
  }
  const ctrl = state.exploreController;
  const liveLines = new Map();
  const task = (async () => {
    await ctrl.initialize({ hashMb: 16, multiPv: 3 });
    if (runId !== state.exploreRunId) return;
    const res = await ctrl.search(fen, {
      depth: 12,
      multiPv: 3,
      onInfo({ depth, multipv, score, pv }) {
        if (runId !== state.exploreRunId) return;
        const idx = Math.max(1, Number(multipv) || 1);
        liveLines.set(idx, { multipv: idx, score, pv });
        $('#explore-depth').textContent = `${t('live_engine')} · ${t('depth_word')} ${depth}`;
        if (idx === 1 && score) updateEvalBar(toWhiteScore(score));
        const ordered = [1, 2, 3].map((k) => liveLines.get(k)).filter(Boolean);
        renderExploreLines(fen, ordered, toWhiteScore);
      }
    });
    if (runId !== state.exploreRunId) return;
    if (res.lines?.[0]?.score) updateEvalBar(toWhiteScore(res.lines[0].score));
    if (res.lines?.length) renderExploreLines(fen, res.lines, toWhiteScore);
  })();
  state.exploreSearchPromise = task;
  try {
    await task;
  } catch (err) {
    if (runId === state.exploreRunId && !(err instanceof AnalysisCancelledError)) {
      $('#explore-depth').textContent = err.message || t('engine_error');
      ctrl.terminate();
      if (state.exploreController === ctrl) state.exploreController = null;
    }
  } finally {
    if (state.exploreSearchPromise === task) state.exploreSearchPromise = null;
  }
};

const playBestLineAnimation = () => {
  if (state.linePlaybackTimer || state.linePlaybackEndTimer) {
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
      if (state.linePlaybackTimer) {
        clearInterval(state.linePlaybackTimer);
        state.linePlaybackTimer = null;
      }
      state.linePlaybackEndTimer = setTimeout(() => {
        state.linePlaybackEndTimer = null;
        stopLinePlayback();
        renderReview();
      }, 900);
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

// -------------------- Free Analysis Sandbox (MultiPV=3) --------------------
const SANDBOX_LINE_COLORS = ['#81b64c', '#1baca6', '#f28c28'];

const stopSandboxEngine = ({ terminate = true } = {}) => {
  state.sandboxRunId += 1;
  if (terminate) {
    state.sandboxController?.terminate();
    state.sandboxController = null;
    state.sandboxSearchPromise = null;
  } else {
    state.sandboxController?.stop();
  }
};

const setAnalysisMode = (mode) => {
  state.analysisMode = mode === 'sandbox' ? 'sandbox' : 'review';
  $$('[data-analysis-mode]').forEach((b) => b.classList.toggle('active', b.dataset.analysisMode === state.analysisMode));
  const isSandbox = state.analysisMode === 'sandbox';
  if ($('#analysis-sandbox')) $('#analysis-sandbox').hidden = !isSandbox;
  if (isSandbox) {
    stopLinePlayback();
    stopExploreEngine();
    stopThreatEngine();
    state.analysisRunId += 1;
    state.analysisController?.cancel();
    state.analysisController = null;
    if ($('#analysis-empty')) $('#analysis-empty').hidden = true;
    if ($('#analysis-results')) $('#analysis-results').hidden = true;
    renderSandbox();
    if (state.sandboxEngineOn) runSandboxEngine();
  } else {
    stopSandboxEngine();
    stopSandboxThreatEngine();
    if (state.review) {
      if ($('#analysis-empty')) $('#analysis-empty').hidden = true;
      if ($('#analysis-results')) $('#analysis-results').hidden = false;
      renderReview();
    } else {
      if ($('#analysis-empty')) $('#analysis-empty').hidden = false;
      if ($('#analysis-results')) $('#analysis-results').hidden = true;
    }
  }
};

const updateSandboxEvalBar = (evalObj) => {
  applyEvalBarMetrics(
    $('#sandbox-eval-bar'),
    $('#sandbox-eval-fill'),
    $('#sandbox-eval-label'),
    evalObj,
    state.sandboxFlipped
  );
};

const getSandboxArrows = (baseArrows = []) => {
  const arrows = [...baseArrows];
  if (state.sandboxPreviewArrow) arrows.push(state.sandboxPreviewArrow);
  if (state.sandboxThreatActive && state.sandboxThreatArrow) arrows.push(state.sandboxThreatArrow);
  return arrows;
};

const renderSandbox = (arrows = null) => {
  if (!$('#sandbox-board-wrap')) return;
  const hist = state.sandboxChess.history({ verbose: true });
  const lastMove = hist.length ? [hist.at(-1).from, hist.at(-1).to] : null;
  const lineArrows = arrows !== null
    ? arrows
    : state.sandboxLastLines
      .slice(0, 3)
      .map((ln, idx) => {
        const first = ln.pv?.[0];
        return first && first.length >= 4
          ? { from: first.slice(0, 2), to: first.slice(2, 4), color: SANDBOX_LINE_COLORS[idx] || '#81b64c' }
          : null;
      })
      .filter(Boolean);

  sandboxBoard.render(state.sandboxChess, {
    orientation: state.sandboxFlipped ? 'b' : 'w',
    lastMove,
    engineArrows: getSandboxArrows(lineArrows)
  });
  const fenEl = $('#sandbox-fen-input');
  if (fenEl && document.activeElement !== fenEl) fenEl.value = state.sandboxChess.fen();
  const ucis = hist.map((m) => `${m.from}${m.to}${m.promotion || ''}`);
  const op = detectOpening(ucis, state.lang);
  const opEl = $('#sandbox-opening-pill');
  if (opEl) {
    if (op) { opEl.hidden = false; opEl.textContent = `${op.eco} · ${op.name}`; }
    else opEl.hidden = true;
  }
};

const renderSandboxLines = (lines, turn, fen = state.sandboxChess.fen()) => {
  const wrap = $('#sandbox-lines');
  if (!wrap) return;
  state.sandboxLastLines = (lines || []).slice(0, 3);
  const toWhite = (sc) => ({
    cp: turn === 'w' ? sc.cp : -sc.cp,
    mate: sc.mate === null || sc.mate === undefined ? null : (sc.mate === 0 ? 0 : (turn === 'w' ? sc.mate : -sc.mate)),
    winner: sc.winner || null
  });
  const frag = document.createDocumentFragment();
  const arrows = [];
  state.sandboxLastLines.forEach((ln, idx) => {
    const sc = ln.score ? toWhite(ln.score) : { cp: 0, mate: null };
    if (idx === 0) updateSandboxEvalBar(sc);
    const first = ln.pv?.[0];
    const lineColor = SANDBOX_LINE_COLORS[idx] || '#81b64c';
    if (first && first.length >= 4) {
      arrows.push({ from: first.slice(0, 2), to: first.slice(2, 4), color: lineColor });
    }
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `sandbox-line-row line-${idx + 1}`;
    const scoreEl = document.createElement('span');
    scoreEl.className = 'line-score';
    scoreEl.textContent = formatEvalScore(sc);
    const pvEl = document.createElement('span');
    pvEl.className = 'line-pv';
    pvEl.textContent = formatPvSan(fen, ln.pv || [], state.lang, 7);
    row.append(scoreEl, pvEl);
    if (first && first.length >= 4) {
      const preview = { from: first.slice(0, 2), to: first.slice(2, 4), color: lineColor };
      row.addEventListener('mouseenter', () => {
        state.sandboxPreviewArrow = preview;
        renderSandbox([preview]);
      });
      row.addEventListener('mouseleave', () => {
        state.sandboxPreviewArrow = null;
        renderSandbox();
      });
      row.addEventListener('click', () => {
        state.sandboxPreviewArrow = null;
        handleSandboxMove(first.slice(0, 2), first.slice(2, 4), first[4] || 'q');
      });
    }
    frag.append(row);
  });
  wrap.replaceChildren(frag);
  renderSandbox(arrows);
};

const toggleSandboxThreat = async () => {
  if (state.sandboxThreatActive) {
    stopSandboxThreatEngine();
    renderSandbox();
    return;
  }
  const flippedFen = flipFenTurn(state.sandboxChess.fen());
  if (!flippedFen) {
    showToast(t('threat_unavailable'));
    return;
  }
  state.sandboxThreatActive = true;
  state.sandboxThreatArrow = null;
  const runId = ++state.sandboxThreatRunId;
  if ($('#sandbox-threat')) {
    $('#sandbox-threat').classList.add('active');
    $('#sandbox-threat').textContent = t('hide_threat');
  }
  const ctrl = new StockfishWorkerController();
  state.sandboxThreatController = ctrl;
  try {
    await ctrl.initialize({ hashMb: 16, multiPv: 1 });
    const res = await ctrl.search(flippedFen, { depth: 10, multiPv: 1 });
    if (runId !== state.sandboxThreatRunId) return;
    const best = res?.bestMove || res?.pv?.[0];
    if (!best || best.length < 4) {
      showToast(t('no_threat'));
      return;
    }
    let san = best;
    try {
      const tmp = new Chess(flippedFen);
      const mv = tmp.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] || 'q' });
      if (mv) san = localizeSan(mv.san, state.lang);
    } catch {
      // Keep UCI fallback
    }
    state.sandboxThreatArrow = { from: best.slice(0, 2), to: best.slice(2, 4), color: '#ca3431' };
    showToast(`${t('threat_prefix')}: ${san}`);
    renderSandbox();
  } catch (err) {
    if (runId === state.sandboxThreatRunId && !(err instanceof AnalysisCancelledError)) {
      stopSandboxThreatEngine();
      showToast(err.message || t('engine_error'));
      renderSandbox();
    }
  } finally {
    if (runId === state.sandboxThreatRunId) {
      ctrl.terminate();
      state.sandboxThreatController = null;
    }
  }
};

const runSandboxEngine = async () => {
  stopSandboxEngine({ terminate: false });
  state.sandboxPreviewArrow = null;
  if (!state.sandboxEngineOn || state.analysisMode !== 'sandbox') {
    if ($('#sandbox-depth-pill')) $('#sandbox-depth-pill').textContent = state.sandboxEngineOn ? `${t('depth_word')} —` : t('off_word');
    state.sandboxLastLines = [];
    renderSandbox([]);
    return;
  }
  const runId = state.sandboxRunId;
  const fen = state.sandboxChess.fen();
  const turn = state.sandboxChess.turn();
  const statusEl = $('#sandbox-engine-status');
  const depthEl = $('#sandbox-depth-pill');
  if (state.sandboxChess.isCheckmate()) {
    const winner = turn === 'w' ? 'b' : 'w';
    updateSandboxEvalBar({ cp: winner === 'w' ? 30000 : -30000, mate: 0, winner });
    if (depthEl) depthEl.textContent = t('mate_word');
    state.sandboxLastLines = [];
    $('#sandbox-lines').replaceChildren();
    renderSandbox([]);
    return;
  }
  if (state.sandboxChess.isDraw() || state.sandboxChess.isStalemate()) {
    updateSandboxEvalBar({ cp: 0, mate: null, winner: 'draw' });
    if (depthEl) depthEl.textContent = t('draw_word');
    state.sandboxLastLines = [];
    $('#sandbox-lines').replaceChildren();
    renderSandbox([]);
    return;
  }

  if (depthEl) depthEl.textContent = t('starting_short');
  if (statusEl) statusEl.textContent = 'Stockfish WASM · MultiPV=3';

  if (state.sandboxSearchPromise) {
    try { await state.sandboxSearchPromise; } catch { /* ignore */ }
    if (runId !== state.sandboxRunId) return;
  }
  if (!state.sandboxController || state.sandboxController.cancelled || state.sandboxController.activeSearch) {
    state.sandboxController?.terminate();
    state.sandboxController = new StockfishWorkerController();
  }
  const ctrl = state.sandboxController;
  const liveLines = new Map();
  const task = (async () => {
    await ctrl.initialize({ hashMb: deviceProfile.isMobile ? 16 : 32, multiPv: 3 });
    if (runId !== state.sandboxRunId) return;
    const res = await ctrl.search(fen, {
      depth: deviceProfile.isMobile ? 11 : 13,
      multiPv: 3,
      onInfo({ depth, multipv, score, pv }) {
        if (runId !== state.sandboxRunId) return;
        const idx = Math.max(1, Number(multipv) || 1);
        liveLines.set(idx, { multipv: idx, score, pv });
        if (depthEl) depthEl.textContent = `${t('depth_word')} ${depth}`;
        const ordered = [1, 2, 3].map((k) => liveLines.get(k)).filter(Boolean);
        renderSandboxLines(ordered, turn, fen);
      }
    });
    if (runId !== state.sandboxRunId) return;
    if (res.lines?.length) renderSandboxLines(res.lines, turn, fen);
  })();
  state.sandboxSearchPromise = task;
  try {
    await task;
  } catch (err) {
    if (runId === state.sandboxRunId && !(err instanceof AnalysisCancelledError)) {
      if (statusEl) statusEl.textContent = err.message || t('engine_error');
      ctrl.terminate();
      if (state.sandboxController === ctrl) state.sandboxController = null;
    }
  } finally {
    if (state.sandboxSearchPromise === task) state.sandboxSearchPromise = null;
  }
};

const handleSandboxMove = (from, to, promotion = 'q') => {
  try {
    const m = state.sandboxChess.move({ from, to, promotion });
    if (!m) return;
    stopSandboxThreatEngine();
    state.sandboxPreviewArrow = null;
    state.sandboxLastLines = [];
    notifyMoveFeedback(soundForMove(state.sandboxChess, m));
    renderSandbox([]);
    if (state.sandboxEngineOn) runSandboxEngine();
  } catch {
    renderSandbox([]);
  }
};

// -------------------- Puzzles (Classic / Rush / Daily) --------------------
const populatePuzzleThemeFilter = () => {
  const sel = $('#puzzle-theme-filter');
  if (!sel) return;
  const current = state.puzzleFilter || 'all';
  const counts = new Map();
  for (const p of PUZZLES) counts.set(p.theme, (counts.get(p.theme) || 0) + 1);
  const frag = document.createDocumentFragment();
  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = state.lang === 'en' ? `All themes (${PUZZLES.length})` : `Alle Themen (${PUZZLES.length})`;
  frag.append(allOpt);
  for (const [key, meta] of Object.entries(PUZZLE_THEMES)) {
    const c = counts.get(key) || 0;
    if (c === 0) continue;
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = `${state.lang === 'en' ? meta.en : meta.de} (${c})`;
    frag.append(opt);
  }
  sel.replaceChildren(frag);
  sel.value = [...sel.options].some((o) => o.value === current) ? current : 'all';
};

const activePuzzleObj = () => {
  if (state.puzzleMode === 'rush') {
    return state.rushSession?.currentPuzzle() || null;
  }
  if (state.puzzleMode === 'daily') {
    return getDailyPuzzle(PUZZLES)?.puzzle || PUZZLES[0] || null;
  }
  const pool = filteredPuzzles();
  return pool[state.puzzleIndex] || null;
};

const filteredPuzzles = () => state.puzzleFilter === 'all' ? PUZZLES : PUZZLES.filter((p) => p.theme === state.puzzleFilter);

const stopRushTimer = () => {
  if (state.rushTimerId) {
    clearInterval(state.rushTimerId);
    state.rushTimerId = null;
  }
};

const formatRushTime = (ms) => {
  if (ms === null || ms === undefined) return '∞';
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const renderRushHud = () => {
  const bestVal = state.rushMode === 'survival' ? state.rushBestSurvival : state.rushBest3m;
  if ($('#rush-best')) $('#rush-best').textContent = String(bestVal);
  const session = state.rushSession;
  if (!session) {
    if ($('#rush-timer')) $('#rush-timer').textContent = state.rushMode === 'survival' ? '∞' : '03:00';
    if ($('#rush-score')) $('#rush-score').textContent = '0';
    $$('#rush-strikes .strike-box').forEach((el) => el.classList.remove('struck'));
    if ($('#rush-start-btn')) $('#rush-start-btn').hidden = false;
    if ($('#rush-stop-btn')) $('#rush-stop-btn').hidden = true;
    return;
  }
  const snap = session.snapshot();
  if ($('#rush-timer')) $('#rush-timer').textContent = formatRushTime(snap.remainingMs);
  if ($('#rush-score')) $('#rush-score').textContent = String(snap.score);
  $$('#rush-strikes .strike-box').forEach((el, idx) => el.classList.toggle('struck', idx < snap.strikes));
  const active = snap.status === 'active';
  if ($('#rush-start-btn')) $('#rush-start-btn').hidden = active;
  if ($('#rush-stop-btn')) $('#rush-stop-btn').hidden = !active;
};

const finishRushRun = (reason = null) => {
  stopRushTimer();
  const session = state.rushSession;
  if (!session) return;
  const snap = session.status === 'finished' ? session.snapshot() : session.finish(reason || 'manual');
  renderRushHud();

  const bestKey = snap.mode === 'survival' ? 'schach-rush-best-survival' : 'schach-rush-best-3min';
  if (snap.mode === 'survival' && snap.score > state.rushBestSurvival) {
    state.rushBestSurvival = snap.score;
    storageSet(bestKey, String(snap.score));
  } else if (snap.mode === '3min' && snap.score > state.rushBest3m) {
    state.rushBest3m = snap.score;
    storageSet(bestKey, String(snap.score));
  }
  if ($('#rush-best')) {
    $('#rush-best').textContent = String(snap.mode === 'survival' ? state.rushBestSurvival : state.rushBest3m);
  }

  const reasonKey = snap.endReason === 'timeout'
    ? 'rush_reason_timeout'
    : (snap.endReason === 'strikes' ? 'rush_reason_strikes' : 'rush_reason_manual');
  if ($('#rush-summary')) $('#rush-summary').hidden = false;
  if ($('#rush-summary-text')) {
    $('#rush-summary-text').textContent = `${t(reasonKey)} · ${snap.score} ${t('rush_score')}`;
  }
  notifyMoveFeedback('gameover');

  fetch('/api/puzzle-rush/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: snap.mode,
      score: snap.score,
      playerName: playerDisplayName()
    })
  }).then((r) => r.ok ? r.json() : null).then((data) => {
    if (data?.user) {
      state.user = data.user;
      renderAccountState();
    }
    loadRushLeaderboard();
  }).catch(() => {});
};

const loadRushLeaderboard = async () => {
  const el = $('#rush-leaderboard-list');
  if (!el) return;
  el.textContent = '…';
  try {
    const res = await fetch(`/api/puzzle-rush/leaderboard?mode=${encodeURIComponent(state.rushMode)}`);
    if (!res.ok) throw new Error();
    const data = await res.json();
    const items = data.items || [];
    if (items.length === 0) {
      el.textContent = state.lang === 'en' ? 'No runs yet.' : 'Noch keine Einträge.';
      return;
    }
    const frag = document.createDocumentFragment();
    for (const row of items) {
      const div = document.createElement('div');
      div.className = 'lb-row';
      const r = document.createElement('span');
      r.className = 'lb-rank';
      r.textContent = `#${row.rank}`;
      const nameBtn = document.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'lb-name-btn';
      nameBtn.textContent = row.username;
      nameBtn.addEventListener('click', () => openPlayerProfile(row.username));
      const modeEl = document.createElement('span');
      modeEl.className = 'lb-rec';
      modeEl.textContent = row.mode === 'survival' ? t('rush_survival') : t('rush_3min');
      const sc = document.createElement('span');
      sc.className = 'lb-elo';
      sc.textContent = String(row.score);
      div.append(r, nameBtn, modeEl, sc);
      frag.append(div);
    }
    el.replaceChildren(frag);
  } catch {
    el.textContent = state.lang === 'en' ? 'Failed to load.' : 'Fehler beim Laden.';
  }
};

const clearPuzzleActionTimer = () => {
  if (state.puzzleActionTimer) {
    clearTimeout(state.puzzleActionTimer);
    state.puzzleActionTimer = null;
  }
};

const loadCurrentRushPuzzle = () => {
  const p = state.rushSession?.currentPuzzle();
  if (!p) return;
  state.puzzleRunId += 1;
  clearPuzzleActionTimer();
  clearPuzzleBadge();
  state.puzzlePlayedMoves = [];
  state.puzzleLastDelta = null;
  state.puzzleChess = new Chess(p.fen);
  state.puzzleStep = 0;
  state.puzzleHintStage = 0;
  state.puzzleCompleted = false;
  puzzleBoard.clearDrawings();
  renderPuzzle();
};

const startRushSession = () => {
  stopRushTimer();
  state.rushSession = new PuzzleRushSession(PUZZLES, { mode: state.rushMode });
  if ($('#rush-summary')) $('#rush-summary').hidden = true;
  loadCurrentRushPuzzle();
  renderRushHud();
  if (state.rushMode === '3min') {
    state.rushTimerId = setInterval(() => {
      if (!state.rushSession) return stopRushTimer();
      const rem = state.rushSession.remainingMs();
      renderRushHud();
      if (rem === 0) finishRushRun('timeout');
    }, 250);
  }
};

const updateDailyBanner = () => {
  const banner = $('#daily-puzzle-banner');
  if (!banner) return;
  const info = getDailyPuzzle(PUZZLES);
  const isDaily = state.puzzleMode === 'daily';
  banner.hidden = !isDaily;
  if (!isDaily || !info) return;
  if ($('#daily-date-label')) $('#daily-date-label').textContent = info.dateKey;
  if ($('#daily-streak-val')) $('#daily-streak-val').textContent = String(state.dailyStreak || 0);
  if ($('#daily-solved-badge')) $('#daily-solved-badge').hidden = state.dailySolvedDate !== info.dateKey;
};

const setPuzzleMode = (mode) => {
  if (mode !== 'rush') stopRushTimer();
  state.puzzleMode = ['classic', 'rush', 'daily'].includes(mode) ? mode : 'classic';
  $$('[data-puzzle-mode]').forEach((b) => b.classList.toggle('active', b.dataset.puzzleMode === state.puzzleMode));
  if ($('#puzzle-classic-panel')) $('#puzzle-classic-panel').hidden = state.puzzleMode === 'rush';
  if ($('#puzzle-filter-row')) $('#puzzle-filter-row').hidden = state.puzzleMode !== 'classic';
  if ($('#puzzle-rush-panel')) $('#puzzle-rush-panel').hidden = state.puzzleMode !== 'rush';
  updateDailyBanner();

  if (state.puzzleMode === 'rush') {
    renderRushHud();
    loadRushLeaderboard();
    if (state.rushSession?.status === 'active') loadCurrentRushPuzzle();
    else {
      const preview = PUZZLES[0];
      if (preview) {
        state.puzzleChess = new Chess(preview.fen);
        state.puzzleCompleted = true;
        renderPuzzle();
      }
    }
  } else if (state.puzzleMode === 'daily') {
    loadPuzzle(getDailyPuzzleIndex());
  } else {
    loadPuzzle(state.puzzleIndex);
  }
};

const clearPuzzleBadge = () => {
  if (state.puzzleBadgeTimer) {
    clearTimeout(state.puzzleBadgeTimer);
    state.puzzleBadgeTimer = null;
  }
  state.puzzleBadge = null;
  state.puzzleWrongState = false;
};

const triggerPuzzleShake = () => {
  const wrap = $('#puzzle-board-wrap');
  if (!wrap) return;
  wrap.classList.remove('board-shake');
  void wrap.offsetWidth;
  wrap.classList.add('board-shake');
  setTimeout(() => wrap.classList.remove('board-shake'), 360);
};

const updatePuzzleDeltaPill = (delta) => {
  const el = $('#puzzle-elo-delta');
  if (!el) return;
  if (!delta) {
    el.hidden = true;
    return;
  }
  el.textContent = delta > 0 ? `+${delta}` : String(delta);
  el.className = `pstat-delta ${delta > 0 ? 'pos' : 'neg'}`;
  el.hidden = false;
};

const loadPuzzle = (idx) => {
  const pool = filteredPuzzles();
  if (pool.length === 0) return;
  const target = state.puzzleMode === 'daily'
    ? (getDailyPuzzle(PUZZLES)?.puzzle || pool[0])
    : pool[((idx % pool.length) + pool.length) % pool.length];
  if (state.puzzleMode !== 'daily') {
    state.puzzleIndex = ((idx % pool.length) + pool.length) % pool.length;
  }
  state.puzzleRunId += 1;
  clearPuzzleActionTimer();
  clearPuzzleBadge();
  state.puzzleLastDelta = null;
  state.puzzlePlayedMoves = [];
  state.puzzleChess = new Chess(target.fen);
  state.puzzleStep = 0;
  state.puzzleHintStage = 0;
  state.puzzleCompleted = false;
  puzzleBoard.clearDrawings();
  renderPuzzle();
};

const renderPuzzle = () => {
  const p = activePuzzleObj();
  if (!p || !state.puzzleChess) return;

  $('#puzzle-title').textContent = `${state.lang === 'en' ? p.titleEn : p.titleDe} (${p.rating})`;
  const themeMeta = PUZZLE_THEMES[p.theme] || { de: p.theme, en: p.theme };
  $('#puzzle-theme-badge').textContent = state.lang === 'en' ? themeMeta.en : themeMeta.de;
  if ($('#puzzle-elo-val')) $('#puzzle-elo-val').textContent = String(state.puzzleElo);
  if ($('#puzzle-streak-val')) $('#puzzle-streak-val').textContent = String(state.puzzleStreak);
  if ($('#puzzle-best-val')) $('#puzzle-best-val').textContent = String(state.puzzleBest);
  updatePuzzleDeltaPill(state.puzzleLastDelta);

  const hintUci = p.solution[state.puzzleStep];
  const hintSquare = state.puzzleHintStage >= 1 && hintUci ? hintUci.slice(0, 2) : null;
  const arrows = state.puzzleHintStage >= 2 && hintUci
    ? [{ from: hintUci.slice(0, 2), to: hintUci.slice(2, 4), color: 'rgba(255, 170, 0, 0.88)', opacity: 0.94 }]
    : [];

  const history = state.puzzleChess.history({ verbose: true });
  const lastMove = history.length ? [history.at(-1).from, history.at(-1).to] : null;
  puzzleBoard.render(state.puzzleChess, {
    orientation: new Chess(p.fen).turn(),
    lastMove,
    hintSquare,
    reviewBadge: state.puzzleBadge,
    engineArrows: arrows
  });

  const fb = $('#puzzle-feedback-card');
  if (fb) {
    fb.classList.remove('solved', 'wrong');
    if (state.puzzleCompleted) {
      fb.classList.add('solved');
      const deltaStr = state.puzzleLastDelta ? ` (${state.puzzleLastDelta > 0 ? '+' : ''}${state.puzzleLastDelta})` : '';
      $('#puzzle-feedback-title').textContent = `${t('puzzle_solved')}${deltaStr}`;
      $('#puzzle-feedback-body').textContent = state.lang === 'en' ? 'Tap Next for the next tactic.' : 'Tippe auf „Weiter“ für die nächste Aufgabe.';
    } else if (state.puzzleWrongState) {
      fb.classList.add('wrong');
      $('#puzzle-feedback-title').textContent = t('puzzle_wrong');
      $('#puzzle-feedback-body').textContent = state.lang === 'en' ? 'Try another move or tap Hint.' : 'Probiere einen anderen Zug oder nutze „Tipp“.';
    } else {
      $('#puzzle-feedback-title').textContent = state.puzzleChess.turn() === 'w' ? t('white_to_move') : t('black_to_move');
      $('#puzzle-feedback-body').textContent = state.puzzleHintStage > 0
        ? (state.lang === 'en' ? p.hintEn : p.hintDe)
        : (state.lang === 'en' ? 'Find the best tactical move!' : 'Finde den besten taktischen Zug!');
    }
  }
};

const syncPuzzleStats = (solved, puzzleRating) => {
  const updated = computePuzzleElo(state.puzzleElo, puzzleRating, solved);
  state.puzzleElo = updated.rating;
  state.puzzleLastDelta = updated.delta;
  if (solved) {
    state.puzzleStreak += 1;
    state.puzzleBest = Math.max(state.puzzleBest, state.puzzleStreak);
  } else {
    state.puzzleStreak = 0;
  }
  storageSet('schach-puzzle-elo', String(state.puzzleElo));
  storageSet('schach-puzzle-streak', String(state.puzzleStreak));
  storageSet('schach-puzzle-best', String(state.puzzleBest));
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
  return updated;
};

const markDailySolved = () => {
  const today = getDailyDateKey();
  if (state.dailySolvedDate !== today) {
    const yesterdayDate = new Date();
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterday = getDailyDateKey(yesterdayDate);
    state.dailyStreak = state.dailySolvedDate === yesterday ? (state.dailyStreak || 0) + 1 : 1;
    state.dailySolvedDate = today;
    storageSet('schach-daily-streak', String(state.dailyStreak));
    storageSet('schach-daily-solved-date', today);
  }
  if (state.user) {
    fetch('/api/puzzles/daily-complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: today })
    }).then((r) => r.ok ? r.json() : null).then((data) => {
      if (data?.user) {
        state.user = data.user;
        state.dailyStreak = data.user.dailyStreak || state.dailyStreak;
        state.dailySolvedDate = data.user.dailyLastDate || state.dailySolvedDate;
        renderAccountState();
        updateDailyBanner();
      }
    }).catch(() => {});
  }
  updateDailyBanner();
  renderHomeHub();
};

const handlePuzzleMove = (from, to, promotion = 'q') => {
  const p = activePuzzleObj();
  if (!p || !state.puzzleChess || state.puzzleCompleted) return;
  const runId = state.puzzleRunId;

  const evalRes = evaluatePuzzleMove(
    state.puzzleChess,
    p,
    state.puzzleStep,
    { from, to, promotion },
    state.puzzlePlayedMoves
  );
  if (evalRes.status === 'illegal') return;

  if (evalRes.status === 'solved' || evalRes.status === 'correct_step') {
    clearPuzzleActionTimer();
    clearPuzzleBadge();
    const m = state.puzzleChess.move({ from, to, promotion });
    state.puzzlePlayedMoves.push(evalRes.uci);
    state.puzzleStep += 1;
    state.puzzleHintStage = 0;
    state.puzzleBadge = {
      square: to,
      symbol: '✓',
      color: '#81b64c',
      key: 'best',
      title: state.lang === 'en' ? 'Correct!' : 'Richtig!'
    };
    notifyMoveFeedback(soundForMove(state.puzzleChess, m));

    if (evalRes.status === 'solved') {
      state.puzzleCompleted = true;
      notifyMoveFeedback('puzzleCorrect');
      if (state.puzzleMode === 'rush' && state.rushSession?.status === 'active') {
        state.rushSession.recordSolve();
        renderRushHud();
        renderPuzzle();
        state.puzzleActionTimer = setTimeout(() => {
          state.puzzleActionTimer = null;
          if (runId === state.puzzleRunId && state.rushSession?.status === 'active') loadCurrentRushPuzzle();
        }, 320);
        return;
      }
      syncPuzzleStats(true, p.rating);
      if (state.puzzleMode === 'daily') markDailySolved();
      renderPuzzle();
      return;
    }

    const reply = evalRes.reply || p.solution[state.puzzleStep];
    renderPuzzle();
    state.puzzleActionTimer = setTimeout(() => {
      state.puzzleActionTimer = null;
      if (runId !== state.puzzleRunId || !state.puzzleChess || state.puzzleCompleted || !reply) return;
      state.puzzleBadge = null;
      state.puzzleChess.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] || 'q' });
      state.puzzlePlayedMoves.push(reply);
      state.puzzleStep += 1;
      notifyMoveFeedback('move');
      renderPuzzle();
    }, state.puzzleMode === 'rush' ? 220 : 360);
    return;
  }

  // Wrong move: flash red ✕ badge on target square + gentle shake (piece stays on original square)
  clearPuzzleActionTimer();
  clearPuzzleBadge();
  state.puzzleWrongState = true;
  state.puzzleBadge = {
    square: to,
    symbol: '✕',
    color: '#ca3431',
    key: 'blunder',
    title: state.lang === 'en' ? 'Wrong move' : 'Falscher Zug'
  };
  notifyMoveFeedback('puzzleWrong');
  triggerPuzzleShake();

  if (state.puzzleMode === 'rush' && state.rushSession?.status === 'active') {
    const snap = state.rushSession.recordStrike();
    renderRushHud();
    renderPuzzle();
    if (snap.status === 'finished') {
      finishRushRun('strikes');
    } else {
      state.puzzleActionTimer = setTimeout(() => {
        state.puzzleActionTimer = null;
        if (runId === state.puzzleRunId && state.rushSession?.status === 'active') loadCurrentRushPuzzle();
      }, 340);
    }
    return;
  }

  syncPuzzleStats(false, p.rating);
  renderPuzzle();
  state.puzzleBadgeTimer = setTimeout(() => {
    if (runId !== state.puzzleRunId) return;
    state.puzzleBadge = null;
    state.puzzleWrongState = false;
    state.puzzleBadgeTimer = null;
    if (!state.puzzleCompleted) renderPuzzle();
  }, 950);
};

const showPuzzleSolution = () => {
  const p = activePuzzleObj();
  if (!p) return;
  clearPuzzleBadge();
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
    notifyMoveFeedback(soundForMove(state.puzzleChess, m));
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

const renderChallengesList = () => {
  const el = $('#lobby-challenges-list');
  if (!el) return;
  const items = state.openChallenges || [];
  const mine = state.myChallengeId ? items.find((c) => c.id === state.myChallengeId) : null;
  if ($('#create-challenge-btn')) $('#create-challenge-btn').hidden = Boolean(mine);
  if ($('#cancel-challenge-btn')) $('#cancel-challenge-btn').hidden = !mine;

  if (items.length === 0) {
    const p = document.createElement('p');
    p.className = 'challenges-empty';
    p.textContent = t('no_challenges');
    el.replaceChildren(p);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const ch of items) {
    const row = document.createElement('div');
    row.className = 'challenge-row';
    const meta = document.createElement('div');
    meta.className = 'challenge-meta';
    const st = document.createElement('strong');
    st.textContent = ch.creatorElo ? `${ch.creatorName} (${ch.creatorElo})` : ch.creatorName;
    const sm = document.createElement('small');
    sm.textContent = `${ch.timeControl}${ch.variant === 'chess960' ? ' · Chess960' : ''}`;
    meta.append(st, sm);
    const btn = document.createElement('button');
    btn.type = 'button';
    const isMine = Boolean(state.myChallengeId && ch.id === state.myChallengeId);
    btn.className = isMine ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm';
    btn.textContent = isMine ? t('cancel') : t('accept_challenge');
    btn.addEventListener('click', () => {
      if (isMine) socket.emit('challenge:cancel');
      else socket.emit('challenge:accept', { id: ch.id, name: playerDisplayName() });
    });
    row.append(meta, btn);
    frag.append(row);
  }
  el.replaceChildren(frag);
};

const renderIncomingChallenge = () => {
  const banner = $('#direct-challenge-banner');
  const text = $('#direct-challenge-text');
  if (!banner || !text) return;
  const ch = state.incomingChallenge;
  if (!ch) {
    banner.hidden = true;
    return;
  }
  const eloTxt = ch.fromElo ? ` (${ch.fromElo})` : '';
  text.textContent = `⚔️ ${ch.fromName}${eloTxt} fordert dich heraus (${ch.timeControl}${ch.variant === 'chess960' ? ' · Chess960' : ''})`;
  banner.hidden = false;
};

const renderOnlinePlayers = () => {
  const el = $('#lobby-online-players');
  if (!el) return;
  const myId = state.user?.id ?? null;
  const list = (state.onlinePlayers || []).filter((p) => myId == null || String(p.id) !== String(myId));
  if (list.length === 0) {
    const p = document.createElement('p');
    p.className = 'challenges-empty';
    p.textContent = 'Gerade keine weiteren Spieler online.';
    el.replaceChildren(p);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const player of list) {
    const row = document.createElement('div');
    row.className = 'challenge-row';
    const meta = document.createElement('div');
    meta.className = 'challenge-meta';
    const st = document.createElement('strong');
    st.textContent = player.eloBlitz ? `${player.username} (${player.eloBlitz})` : player.username;
    const sm = document.createElement('small');
    sm.textContent = player.inGame ? 'Spielt gerade' : 'Bereit';
    meta.append(st, sm);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary btn-sm';
    btn.textContent = '⚔️ Fordern';
    btn.disabled = Boolean(player.inGame);
    btn.addEventListener('click', () => {
      socket.emit('challenge:direct', {
        targetUserId: player.id,
        timeControl: state.selectedTimeControl || '3+2'
      });
    });
    row.append(meta, btn);
    frag.append(row);
  }
  el.replaceChildren(frag);
};

const renderArenaState = () => {
  const st = state.arenaState || { title: 'Terfens Blitz-Arena', timeControl: '3+2', joined: false, waiting: false, standings: [] };
  const tcBadge = $('#arena-tc-badge');
  if (tcBadge) tcBadge.textContent = st.timeControl || '3+2';
  const joinBtn = $('#arena-join-btn');
  const pairBtn = $('#arena-pair-btn');
  const leaveBtn = $('#arena-leave-btn');
  const resetBtn = $('#arena-reset-btn');
  const statusEl = $('#arena-status-text');
  if (joinBtn) joinBtn.hidden = Boolean(st.joined);
  if (pairBtn) {
    pairBtn.hidden = !st.joined;
    pairBtn.textContent = st.waiting ? 'Suche Gegner …' : 'Gegner suchen';
    pairBtn.disabled = Boolean(st.waiting);
  }
  if (leaveBtn) leaveBtn.hidden = !st.joined;
  if (resetBtn) resetBtn.hidden = !Boolean(state.user?.isAdmin);
  if (statusEl) {
    statusEl.textContent = st.waiting
      ? 'Du wartest auf einen Arena-Gegner (3+2) …'
      : 'Sieg +2 Pkt. (Serie +4) · Remis +1 Pkt.';
  }
  const el = $('#arena-standings');
  if (!el) return;
  const rows = Array.isArray(st.standings) ? st.standings : [];
  if (rows.length === 0) {
    const p = document.createElement('p');
    p.className = 'challenges-empty';
    p.textContent = 'Noch niemand in der Arena.';
    el.replaceChildren(p);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const item of rows) {
    const row = document.createElement('div');
    row.className = 'challenge-row';
    const meta = document.createElement('div');
    meta.className = 'challenge-meta';
    const nameEl = document.createElement('strong');
    const rankSpan = document.createElement('span');
    rankSpan.className = 'arena-standing-rank';
    rankSpan.textContent = item.rank === 1 && item.points > 0 ? '👑' : `#${item.rank}`;
    nameEl.append(rankSpan, document.createTextNode(item.name));
    const sub = document.createElement('small');
    const statusTxt = item.inGame ? ' · spielt' : (item.waiting ? ' · sucht' : '');
    const streakTxt = item.streak >= 2 ? ` · 🔥${item.streak}` : '';
    sub.textContent = `${item.wins}S/${item.draws}U/${item.losses}N${streakTxt}${statusTxt}`;
    meta.append(nameEl, sub);
    const pts = document.createElement('span');
    pts.className = 'arena-standing-pts';
    pts.textContent = `${item.points} Pkt.`;
    row.append(meta, pts);
    frag.append(row);
  }
  const winners = Array.isArray(st.winners) ? st.winners : [];
  if (winners.length > 0) {
    const wNote = document.createElement('p');
    wNote.className = 'challenges-empty';
    wNote.textContent = `🏆 Letzte Sieger: ${winners.slice(0, 3).map((w) => `${w.name} (${w.points})`).join(' · ')}`;
    frag.append(wNote);
  }
  el.replaceChildren(frag);
};

const renderProfileEloChart = () => {
  const svg = $('#profile-elo-svg');
  const data = state.profileData;
  if (!svg || !data) return;
  const pts = data.ratingHistory?.[state.profileChartCat] || [];
  const W = 360;
  const H = 120;
  const padX = 36;
  const padY = 14;
  svg.replaceChildren();
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  if (pts.length === 0) {
    const txt = make('text', { x: W / 2, y: H / 2, fill: '#b0aca6', 'font-size': 12, 'text-anchor': 'middle' });
    txt.textContent = t('profile_no_history');
    svg.append(txt);
    return;
  }
  const elos = pts.map((p) => Number(p.elo) || 1200);
  const minVal = Math.min(...elos) - 20;
  const maxVal = Math.max(...elos) + 20;
  const span = Math.max(40, maxVal - minVal);
  const toX = (i) => pts.length === 1 ? (padX + W - 12) / 2 : padX + (i / (pts.length - 1)) * (W - padX - 12);
  const toY = (v) => padY + (1 - (v - minVal) / span) * (H - padY * 2);

  for (let g = 0; g <= 2; g += 1) {
    const val = Math.round(minVal + (span * g) / 2);
    const y = toY(val);
    svg.append(make('line', { x1: padX, y1: y, x2: W - 12, y2: y, stroke: 'rgba(255,255,255,0.08)', 'stroke-width': 1 }));
    const lbl = make('text', { x: padX - 6, y: y + 4, fill: '#9b9894', 'font-size': 10, 'text-anchor': 'end' });
    lbl.textContent = String(val);
    svg.append(lbl);
  }

  if (pts.length > 1) {
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.elo).toFixed(1)}`).join(' ');
    const areaD = `${d} L${toX(pts.length - 1).toFixed(1)},${H - padY} L${toX(0).toFixed(1)},${H - padY} Z`;
    svg.append(make('path', { d: areaD, fill: 'rgba(129,182,76,0.18)' }));
    svg.append(make('path', { d, fill: 'none', stroke: '#81b64c', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  }
  pts.forEach((p, i) => {
    svg.append(make('circle', { cx: toX(i).toFixed(1), cy: toY(p.elo).toFixed(1), r: pts.length > 1 ? 3 : 5, fill: '#81b64c', stroke: '#21201d', 'stroke-width': 1.5 }));
  });
};

const openPlayerProfile = async (username) => {
  const clean = String(username || '').trim();
  if (!clean || clean === t('guest') || clean === 'Gast' || clean === 'Guest') return;
  const modal = $('#profile-modal');
  if (!modal) return;
  modal.hidden = false;
  $('#profile-modal-name').textContent = clean;
  $('#profile-modal-avatar').textContent = clean.slice(0, 1).toUpperCase();
  $('#profile-modal-sub').textContent = '…';
  $('#profile-ratings-grid').replaceChildren();
  $('#profile-wdl-bar').replaceChildren();
  $('#profile-wdl-legend').replaceChildren();
  $('#profile-games-list').replaceChildren();
  state.profileData = null;

  try {
    const res = await fetch(`/api/profile/${encodeURIComponent(clean)}`);
    if (!res.ok) {
      $('#profile-modal-sub').textContent = t('profile_not_found');
      return;
    }
    const data = await res.json();
    state.profileData = data;
    const u = data.user;
    $('#profile-modal-name').textContent = u.username;
    $('#profile-modal-avatar').textContent = u.username.slice(0, 1).toUpperCase();
    $('#profile-modal-sub').textContent = `${u.gamesPlayed} Partien`;

    const tiles = [
      ['Bullet', u.eloBullet],
      ['Blitz', u.eloBlitz],
      ['Rapid', u.eloRapid],
      [t('nav_puzzles'), u.puzzleElo || 1200],
      [t('profile_rush_3m'), u.puzzleRushBest3m || 0]
    ];
    const tFrag = document.createDocumentFragment();
    for (const [label, val] of tiles) {
      const box = document.createElement('div');
      box.className = 'prof-stat-tile';
      const sm = document.createElement('small');
      sm.textContent = label;
      const st = document.createElement('strong');
      st.textContent = String(val);
      box.append(sm, st);
      tFrag.append(box);
    }
    $('#profile-ratings-grid').replaceChildren(tFrag);

    const realTotal = (u.wins || 0) + (u.draws || 0) + (u.losses || 0);
    const wPct = realTotal > 0 ? Math.round(((u.wins || 0) / realTotal) * 100) : 0;
    const dPct = realTotal > 0 ? Math.round(((u.draws || 0) / realTotal) * 100) : 0;
    const lPct = realTotal > 0 ? Math.max(0, 100 - wPct - dPct) : 0;
    const bar = $('#profile-wdl-bar');
    const makeSeg = (cls, pct) => {
      const s = document.createElement('span');
      s.className = cls;
      s.style.width = `${pct}%`;
      return s;
    };
    bar.replaceChildren(makeSeg('wdl-w', wPct), makeSeg('wdl-d', dPct), makeSeg('wdl-l', lPct));
    $('#profile-wdl-legend').textContent = `${u.wins || 0} ${t('profile_wins')} · ${u.draws || 0} ${t('profile_draws')} · ${u.losses || 0} ${t('profile_losses')}`;

    renderProfileEloChart();
    renderArchiveInto($('#profile-games-list'), data.recentGames || []);
  } catch {
    $('#profile-modal-sub').textContent = t('profile_not_found');
  }
};

const closePlayerProfile = () => {
  if ($('#profile-modal')) $('#profile-modal').hidden = true;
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
      const nameBtn = document.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'lb-name-btn';
      nameBtn.textContent = row.username;
      nameBtn.addEventListener('click', () => openPlayerProfile(row.username));
      const rec = document.createElement('span');
      rec.className = 'lb-rec';
      rec.textContent = `${row.wins}S/${row.draws}U/${row.losses}N`;
      const elo = document.createElement('span');
      elo.className = 'lb-elo';
      elo.textContent = String(row.elo);
      div.append(r, nameBtn, rec, elo);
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
  const authGate = $('#auth-gate');
  if (authGate) authGate.hidden = loggedIn;
  const adminBadge = $('#acct-admin-badge');
  const openModBtn = $('#open-mod-panel-btn');
  if (adminBadge) adminBadge.hidden = !(state.user && state.user.isAdmin);
  if (openModBtn) openModBtn.hidden = !(state.user && state.user.isAdmin);
  const fpBadge = $('#acct-fairplay-status');
  if (state.user) {
    $('#acct-username').textContent = state.user.username;
    $('#acct-elo-bullet').textContent = String(state.user.eloBullet);
    $('#acct-elo-blitz').textContent = String(state.user.eloBlitz);
    $('#acct-elo-rapid').textContent = String(state.user.eloRapid);
    $('#acct-record').textContent = `${state.user.gamesPlayed} Partien · ${state.user.wins} S / ${state.user.draws} U / ${state.user.losses} N`;
    if (fpBadge) {
      fpBadge.classList.remove('is-ok', 'is-warn', 'is-restricted');
      if (state.user.fairplayRestricted) {
        fpBadge.classList.add('is-restricted');
        fpBadge.textContent = 'Fair-Play-Status: Für Matches gesperrt';
      } else if ((state.user.fairplayWarnings || 0) > 0) {
        fpBadge.classList.add('is-warn');
        fpBadge.textContent = `Fair-Play-Status: ${state.user.fairplayWarnings} Hinweis(e)`;
      } else {
        fpBadge.classList.add('is-ok');
        fpBadge.textContent = 'Fair-Play-Status: Einwandfrei ✓';
      }
    }
    if (state.user.puzzleElo) {
      state.puzzleElo = state.user.puzzleElo;
      state.puzzleBest = Math.max(state.puzzleBest, state.user.puzzleBestStreak || 0);
    }
    state.rushBest3m = Math.max(state.rushBest3m, state.user.puzzleRushBest3m || 0);
    state.rushBestSurvival = Math.max(state.rushBestSurvival, state.user.puzzleRushBestSurvival || 0);
    state.dailyStreak = Math.max(state.dailyStreak, state.user.dailyStreak || 0);
    if (state.user.dailyLastDate) state.dailySolvedDate = state.user.dailyLastDate;
  }
  updateProfileChip();
  renderHomeHub();
  renderRushHud();
  updateDailyBanner();
};

const fetchMe = async () => {
  try {
    const res = await fetch('/api/auth/me');
    const data = await res.json();
    state.user = data.user || null;
    renderAccountState();
    if (state.user && !socket.connected) {
      socket.connect();
    } else if (!state.user && socket.connected) {
      socket.disconnect();
    }
  } catch {
    renderAccountState();
  }
};

const submitAuth = async (mode, source = 'settings') => {
  const userEl = source === 'gate' ? $('#auth-gate-username') : $('#auth-username');
  const passEl = source === 'gate' ? $('#auth-gate-password') : $('#auth-password');
  const errEl = $('#auth-gate-error');
  const username = userEl?.value.trim() || '';
  const password = passEl?.value || '';
  if (errEl && source === 'gate') errEl.textContent = '';
  if (!username || !password) {
    if (errEl && source === 'gate') errEl.textContent = 'Bitte Benutzername und Passwort eingeben.';
    return showToast('Bitte Benutzername und Passwort eingeben.');
  }
  try {
    const res = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) {
      const msg = data.error || 'Anmeldung fehlgeschlagen.';
      if (errEl && source === 'gate') errEl.textContent = msg;
      showToast(msg);
      return;
    }
    state.user = data.user;
    state.token = null;
    storageRemove('schach-session');
    renderAccountState();
    if (passEl) passEl.value = '';
    if (errEl) errEl.textContent = '';
    showToast(mode === 'register' ? 'Konto erstellt und angemeldet!' : 'Erfolgreich angemeldet!');
    socket.disconnect().connect();
  } catch {
    if (errEl && source === 'gate') errEl.textContent = 'Netzwerkfehler.';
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
  setView('puzzles');
  setPuzzleMode('daily');
});
$('#opponent-name')?.addEventListener('click', () => {
  const name = $('#opponent-name')?.textContent?.trim();
  if (state.mode === 'online' && name) openPlayerProfile(name);
});
$('#own-name')?.addEventListener('click', () => {
  if (state.user?.username) openPlayerProfile(state.user.username);
  else setView('settings');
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
    $$('[data-lb-cat]').forEach((b) => b.classList.toggle('active', b.dataset.lbCat === state.lbCategory));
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
  storageSet('schach-sound', state.soundEnabled ? 'on' : 'off');
});
$('#haptics-toggle')?.addEventListener('change', (e) => {
  state.hapticsEnabled = e.target.checked;
  storageSet('schach-haptics', state.hapticsEnabled ? 'on' : 'off');
});
$('#premoves-toggle').addEventListener('change', (e) => {
  state.premovesEnabled = e.target.checked;
  storageSet('schach-premoves', state.premovesEnabled ? 'on' : 'off');
  if (!state.premovesEnabled) clearAllPremoves({ silent: true });
});
$('#premove-autoqueen-toggle').addEventListener('change', (e) => {
  state.premoveAutoQueen = e.target.checked;
  storageSet('schach-premove-autoqueen', state.premoveAutoQueen ? 'on' : 'off');
});
$('#player-name').addEventListener('change', (e) => setName(e.target.value));
$('#settings-name').addEventListener('change', (e) => setName(e.target.value));

// Open Lobby Challenges
$('#create-challenge-btn')?.addEventListener('click', () => {
  setName(playerDisplayName());
  socket.emit('challenge:create', {
    timeControl: state.selectedTimeControl,
    variant: $('#room-variant')?.value || 'standard',
    name: playerDisplayName()
  });
});
$('#cancel-challenge-btn')?.addEventListener('click', () => {
  state.myChallengeId = null;
  socket.emit('challenge:cancel');
});
$('#direct-challenge-accept')?.addEventListener('click', () => {
  if (!state.incomingChallenge) return;
  socket.emit('challenge:direct:respond', { id: state.incomingChallenge.id, accept: true });
  state.incomingChallenge = null;
  renderIncomingChallenge();
});
$('#direct-challenge-decline')?.addEventListener('click', () => {
  if (!state.incomingChallenge) return;
  socket.emit('challenge:direct:respond', { id: state.incomingChallenge.id, accept: false });
  state.incomingChallenge = null;
  renderIncomingChallenge();
});
$('#arena-join-btn')?.addEventListener('click', () => socket.emit('arena:join'));
$('#arena-pair-btn')?.addEventListener('click', () => socket.emit('arena:pair'));
$('#arena-leave-btn')?.addEventListener('click', () => socket.emit('arena:leave'));
$('#arena-reset-btn')?.addEventListener('click', () => {
  if (!window.confirm('Blitz-Arena-Rangliste wirklich für alle zurücksetzen?')) return;
  socket.emit('arena:reset');
});

// Friend rooms
$('#create-room').addEventListener('click', () => {
  setName(playerDisplayName());
  socket.emit('room:create', {
    timeControl: $('#room-tc').value || '3+2',
    colorPreference: $('#room-color').value || 'random',
    variant: $('#room-variant')?.value || 'standard',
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
  state.watchId = code.toUpperCase();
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
$('#takeback-btn')?.addEventListener('click', () => {
  if (state.mode === 'bot') takebackBotMove();
  else if (state.mode === 'online') {
    socket.emit('game:takeback:offer');
    showToast(t('takeback_offered'));
  }
});
$('#accept-takeback')?.addEventListener('click', () => socket.emit('game:takeback:respond', { accept: true }));
$('#decline-takeback')?.addEventListener('click', () => socket.emit('game:takeback:respond', { accept: false }));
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
  if (state.mode === 'online' && state.game) socket.emit('room:leave');
  else if (state.mode === 'watch') socket.emit('watch:leave');
  state.botRunId += 1;
  state.watchId = null;
  closeGameOverModal();
  premoveQueue.clear();
  state.game = null;
  state.mode = null;
  state.botStartFen = null;
  state.browsePly = null;
  state.flipped = false;
  state.gameoverShownFor = null;
  updatePremoveBar();
  renderLiveBoard();
});

// Quick-Emotes
$$('.emote-btn').forEach((btn) => btn.addEventListener('click', () => {
  const key = btn.dataset.emote;
  if (!key || !state.game) return;
  const label = t(`emote_${key}`);
  if (state.mode === 'online') {
    socket.emit('game:emote', { emote: key });
  } else if (state.mode === 'bot') {
    showEmoteBubble(state.color || 'w', label);
  }
}));

// Game-Over Modal controls
$('#gameover-close-btn')?.addEventListener('click', closeGameOverModal);
$('#gameover-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'gameover-modal') closeGameOverModal();
});
$('#gameover-analyze-btn')?.addEventListener('click', () => {
  closeGameOverModal();
  if (state.game?.pgn) beginAnalysis(state.game.pgn);
});
$('#gameover-rematch-btn')?.addEventListener('click', () => {
  closeGameOverModal();
  if (state.mode === 'bot' && state.activeBot) startBotGame(state.activeBot.id);
  else socket.emit('game:rematch');
});
$('#gameover-new-btn')?.addEventListener('click', () => {
  $('#back-lobby').click();
});

// Player Profile Modal controls
$('#profile-close-btn')?.addEventListener('click', closePlayerProfile);
$('#profile-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'profile-modal') closePlayerProfile();
});
$$('[data-prof-cat]').forEach((btn) => btn.addEventListener('click', () => {
  state.profileChartCat = btn.dataset.profCat;
  $$('[data-prof-cat]').forEach((b) => b.classList.toggle('active', b === btn));
  renderProfileEloChart();
}));

$('#chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('#chat-input').value.trim();
  if (!text || !state.game) return;
  socket.emit('chat:send', { gameId: state.game.id, text });
  $('#chat-input').value = '';
});

// Analysis & Game Review + Free Analysis Sandbox
$$('[data-analysis-mode]').forEach((btn) => btn.addEventListener('click', () => {
  setAnalysisMode(btn.dataset.analysisMode);
}));
$('#sandbox-undo')?.addEventListener('click', () => {
  if (state.sandboxChess.history().length === 0) return;
  state.sandboxChess.undo();
  renderSandbox([]);
  if (state.sandboxEngineOn) runSandboxEngine();
});
$('#sandbox-reset')?.addEventListener('click', () => {
  state.sandboxChess = new Chess();
  renderSandbox([]);
  if (state.sandboxEngineOn) runSandboxEngine();
});
$('#sandbox-flip')?.addEventListener('click', () => {
  state.sandboxFlipped = !state.sandboxFlipped;
  renderSandbox([]);
  updateSandboxEvalBar({ cp: 0, mate: null });
  if (state.sandboxEngineOn) runSandboxEngine();
});
$('#sandbox-engine-toggle')?.addEventListener('click', () => {
  state.sandboxEngineOn = !state.sandboxEngineOn;
  const btn = $('#sandbox-engine-toggle');
  if (btn) {
    btn.classList.toggle('active', state.sandboxEngineOn);
    btn.textContent = state.sandboxEngineOn ? t('sandbox_engine_on') : t('sandbox_engine_off');
  }
  runSandboxEngine();
});
$('#sandbox-load-fen-btn')?.addEventListener('click', () => {
  const fen = $('#sandbox-fen-input')?.value?.trim();
  if (!fen) return;
  try {
    state.sandboxChess = new Chess(fen);
    renderSandbox([]);
    if (state.sandboxEngineOn) runSandboxEngine();
  } catch {
    showToast(state.lang === 'en' ? 'Invalid FEN.' : 'Ungültige FEN.');
  }
});
$('#sandbox-load-pgn-btn')?.addEventListener('click', () => {
  const pgn = $('#sandbox-pgn-input')?.value?.trim();
  if (!pgn) return;
  try {
    const c = new Chess();
    c.loadPgn(sanitizeMiniPgn(pgn));
    state.sandboxChess = c;
    renderSandbox([]);
    if (state.sandboxEngineOn) runSandboxEngine();
  } catch {
    showToast(state.lang === 'en' ? 'Invalid PGN.' : 'Ungültiges PGN.');
  }
});
$('#sandbox-play-bot-btn')?.addEventListener('click', () => {
  const fen = state.sandboxChess.fen();
  const bot = getRecommendedBot();
  stopSandboxEngine();
  stopSandboxThreatEngine();
  startBotGame(bot.id, { customStartFen: fen, variant: 'standard' });
});
$('#sandbox-threat')?.addEventListener('click', toggleSandboxThreat);

$('#load-sample-pgn').addEventListener('click', () => { $('#pgn-input').value = SAMPLE_PGN; });
$('#start-analysis').addEventListener('click', () => beginAnalysis($('#pgn-input').value));
$('#cancel-analysis').addEventListener('click', () => {
  state.analysisRunId += 1;
  state.analysisController?.cancel();
  state.analysisController = null;
  $('#cancel-analysis').hidden = true;
  $('#analysis-progress-label').textContent = t('analysis_cancelled');
});
$('#new-analysis').addEventListener('click', () => {
  stopLinePlayback();
  stopExploreEngine();
  stopThreatEngine();
  state.review = null;
  state.exploreChess = null;
  $('#analysis-results').hidden = true;
  $('#analysis-empty').hidden = false;
});
$('#review-copy-pgn')?.addEventListener('click', async () => {
  if (!state.review?.pgn) return;
  try {
    await navigator.clipboard.writeText(state.review.pgn);
    showToast(t('pgn_copied'));
  } catch {
    showToast(state.lang === 'en' ? 'Could not copy PGN.' : 'PGN konnte nicht kopiert werden.');
  }
});
$('#review-play-bot')?.addEventListener('click', () => {
  if (!state.review) return;
  const chess = activeReviewChess();
  if (chess.isGameOver()) {
    showToast(state.lang === 'en' ? 'Position is already over.' : 'Diese Partie ist bereits beendet.');
    return;
  }
  const bot = getRecommendedBot();
  stopLinePlayback();
  stopExploreEngine();
  stopThreatEngine();
  startBotGame(bot.id, { customStartFen: chess.fen(), variant: 'standard' });
});
$('#review-first').addEventListener('click', () => jumpToReviewPly(0));
$('#review-prev').addEventListener('click', () => {
  if (!state.review) return;
  if (state.keyMomentsOnly && state.review.keyMoments.length) {
    const prevKm = [...state.review.keyMoments].reverse().find((p) => p < state.reviewIndex);
    if (prevKm !== undefined) return jumpToReviewPly(prevKm);
  }
  jumpToReviewPly(state.reviewIndex - 1);
});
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
const toggleKeyMoments = () => {
  state.keyMomentsOnly = !state.keyMomentsOnly;
  syncKeyMomentsUI();
  showToast(state.keyMomentsOnly ? t('key_moments_on') : t('all_moves'));
  if (state.keyMomentsOnly && state.review?.keyMoments?.length) {
    const nextKm = state.review.keyMoments.find((p) => p > state.reviewIndex) ?? state.review.keyMoments[0];
    if (nextKm !== undefined) jumpToReviewPly(nextKm);
  }
};
$('#review-key-moments').addEventListener('click', toggleKeyMoments);
$('#coach-key-moments')?.addEventListener('click', toggleKeyMoments);
$('#coach-threat')?.addEventListener('click', toggleReviewThreat);
$('#coach-best-arrow').addEventListener('click', () => { state.showBestArrow = !state.showBestArrow; renderReview(); });
$('#coach-show-line').addEventListener('click', playBestLineAnimation);
$('#coach-retry').addEventListener('click', () => {
  if (!state.review || state.reviewIndex === 0) return;
  stopThreatEngine();
  state.retryActive = true;
  renderReview();
});
$('#exit-explore').addEventListener('click', () => {
  stopExploreEngine();
  stopThreatEngine();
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

// Keyboard navigation & Escape cancels premoves / closes drawer or modals
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if ($('#openings-modal') && !$('#openings-modal').hidden) { $('#openings-modal').hidden = true; return; }
    if ($('#gameover-modal') && !$('#gameover-modal').hidden) { closeGameOverModal(); return; }
    if ($('#profile-modal') && !$('#profile-modal').hidden) { closePlayerProfile(); return; }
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
  if (view === 'view-analysis' && state.review && state.analysisMode === 'review') {
    if (e.key === 'ArrowLeft') jumpToReviewPly(state.reviewIndex - 1);
    else if (e.key === 'ArrowRight') $('#review-next').click();
  } else if (view === 'view-play' && state.game) {
    if (e.key === 'ArrowLeft') $('#live-prev').click();
    else if (e.key === 'ArrowRight') $('#live-next').click();
  }
});

// Puzzles & Puzzle Rush
$$('[data-puzzle-mode]').forEach((btn) => btn.addEventListener('click', () => setPuzzleMode(btn.dataset.puzzleMode)));
$$('[data-rush-mode]').forEach((btn) => btn.addEventListener('click', () => {
  state.rushMode = btn.dataset.rushMode === 'survival' ? 'survival' : '3min';
  $$('[data-rush-mode]').forEach((b) => b.classList.toggle('active', b === btn));
  if (state.rushSession?.status !== 'active') state.rushSession = null;
  renderRushHud();
  loadRushLeaderboard();
}));
$('#rush-start-btn')?.addEventListener('click', startRushSession);
$('#rush-stop-btn')?.addEventListener('click', () => finishRushRun('manual'));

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
$('#auth-form').addEventListener('submit', (e) => { e.preventDefault(); submitAuth('login', 'settings'); });
$('#auth-register-btn').addEventListener('click', () => submitAuth('register', 'settings'));
$('#auth-gate-form')?.addEventListener('submit', (e) => { e.preventDefault(); submitAuth('login', 'gate'); });
$('#auth-gate-register-btn')?.addEventListener('click', () => submitAuth('register', 'gate'));
$('#gameover-report-btn')?.addEventListener('click', async () => {
  const btn = $('#gameover-report-btn');
  const gameId = btn?.dataset?.gameId;
  if (!gameId) return;
  btn.disabled = true;
  try {
    const res = await fetch('/api/fairplay/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId, reason: 'engine' })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Meldung konnte nicht gesendet werden.');
      if (res.status === 409) btn.textContent = 'Bereits gemeldet ✓';
      else btn.disabled = false;
      return;
    }
    btn.textContent = 'Gemeldet ✓';
    showToast('Fair-Play-Meldung gespeichert. Danke für deinen Hinweis!');
  } catch {
    btn.disabled = false;
    showToast('Netzwerkfehler beim Melden.');
  }
});
$('#auth-logout-btn').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
  state.user = null;
  state.token = null;
  storageRemove('schach-session');
  socket.disconnect();
  renderAccountState();
  showToast('Abgemeldet.');
});

// Fair-Play Telemetry during active online games
const emitFairPlayEvent = (type) => {
  if (!socket.connected) return;
  if (state.mode !== 'online' || !state.game || state.game.status !== 'active') return;
  socket.emit('fairplay:telemetry', { type });
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) emitFairPlayEvent('visibility_hidden');
  else emitFairPlayEvent('focus');
});
window.addEventListener('blur', () => emitFairPlayEvent('blur'));
window.addEventListener('focus', () => emitFairPlayEvent('focus'));

// -------------------- Socket.IO Events --------------------
const updateConnection = (label, online) => {
  $('#connection-label').textContent = label;
  $('#online-dot').style.background = online ? '#81b64c' : '#ca3431';
};

socket.on('fairplay:warning', ({ message }) => {
  if (message) showToast(message);
});

socket.on('connect', () => {
  updateConnection(t('online'), true);
  socket.emit('lobby:stats:request');
  socket.emit('lobby:challenges:request');
  socket.emit('lobby:players:request');
  socket.emit('arena:state:request');
  if (state.mode === 'watch' && state.watchId) {
    socket.emit('room:watch', { gameId: state.watchId });
    return;
  }
  const params = new URLSearchParams(location.search);
  const roomId = params.get('room');
  const watchId = params.get('watch');
  if (watchId && !state.autoWatchedRoom) {
    state.autoWatchedRoom = true;
    state.watchId = watchId.toUpperCase();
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
socket.on('disconnect', () => {
  state.myChallengeId = null;
  updateConnection(t('reconnecting'), false);
});
socket.on('connect_error', (err) => {
  if (err && err.message === 'IP_BANNED') {
    state.user = null;
    try { socket.disconnect(); } catch {}
    renderAccountState();
    const statusEl = $('#auth-gate-status');
    if (statusEl) {
      statusEl.textContent = 'Diese IP-Adresse wurde gesperrt.';
      statusEl.className = 'status-note error';
    }
    showToast('Diese IP-Adresse wurde gesperrt.', 'error');
    updateConnection(t('connection_issue'), false);
    return;
  }
  if (err && err.message === 'MAINTENANCE_MODE') {
    showToast('Wartungsmodus aktiv — bitte versuche es später erneut.', 'error');
    updateConnection('Wartungsmodus', false);
    return;
  }
  if (err && err.message === 'AUTH_REQUIRED') {
    state.user = null;
    renderAccountState();
    updateConnection(t('reconnecting'), false);
    return;
  }
  updateConnection(t('connection_issue'), false);
});
socket.on('lobby:stats', ({ onlinePlayers, activeGames }) => {
  $('#lobby-live-stats').textContent = `${onlinePlayers} Online · ${activeGames} Partien`;
  if ($('#play-online-pill')) $('#play-online-pill').textContent = `${onlinePlayers} ${t('online_now')}`;
});
socket.on('lobby:players', ({ players }) => {
  state.onlinePlayers = Array.isArray(players) ? players : [];
  renderOnlinePlayers();
});
socket.on('challenge:incoming', (payload) => {
  state.incomingChallenge = payload || null;
  renderIncomingChallenge();
  if (payload?.fromName) showToast(`⚔️ ${payload.fromName} fordert dich heraus (${payload.timeControl})!`);
});
socket.on('challenge:direct:sent', ({ targetName, timeControl }) => {
  showToast(`Herausforderung (${timeControl}) an ${targetName} gesendet.`);
});
socket.on('challenge:direct:declined', ({ byName }) => {
  showToast(`${byName || 'Spieler'} hat deine Herausforderung abgelehnt.`);
});
socket.on('arena:state', (payload) => {
  if (!payload || typeof payload !== 'object') return;
  state.arenaState = payload;
  renderArenaState();
});
socket.on('challenge:created', ({ id }) => {
  state.myChallengeId = id || null;
  renderChallengesList();
});
socket.on('lobby:challenges', ({ items }) => {
  state.openChallenges = Array.isArray(items) ? items : [];
  if (state.myChallengeId && !state.openChallenges.some((c) => c.id === state.myChallengeId)) {
    state.myChallengeId = null;
  }
  renderChallengesList();
});
socket.on('session:ready', ({ token, game, color, queued }) => {
  if (token) {
    state.token = token;
    storageSet('schach-session', token);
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
  storageRemove('schach-session');
  state.token = null;
  if (message) showToast(message);
});
socket.on('queue:status', ({ status }) => {
  state.queueing = status === 'searching';
  $('#queue-notice').hidden = !state.queueing;
});
socket.on('match:found', ({ game }) => {
  state.queueing = false;
  state.myChallengeId = null;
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
  state.watchId = game?.id || state.watchId;
  loadOnlineGame(game, 'w', 'watch');
  showToast(t('spectator_mode'));
});
socket.on('game:update', ({ game }) => {
  if (!game || state.mode === 'bot' || !state.game || state.game.id !== game.id) return;
  loadOnlineGame(game, state.mode === 'watch' ? 'w' : state.color, state.mode || 'online');
});
socket.on('game:over', ({ result, game }) => {
  if (state.mode === 'bot') return;
  premoveQueue.clear();
  updatePremoveBar();
  if (game) state.game = game;
  notifyMoveFeedback('gameover');
  if (state.game) {
    renderLiveBoard();
    openGameOverModal(state.game);
  }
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
socket.on('takeback:offered', ({ color }) => {
  if (state.game) {
    state.game.takebackOffer = color;
    renderLiveDetails();
  }
  if (color !== state.color) showToast(t('takeback_offered'));
});
socket.on('takeback:accepted', () => {
  if (state.game) {
    state.game.takebackOffer = null;
    premoveQueue.clear();
    updatePremoveBar();
    renderLiveDetails();
  }
  showToast(state.lang === 'en' ? 'Takeback accepted.' : 'Rücknahme angenommen.');
});
socket.on('takeback:declined', () => {
  if (state.game) {
    state.game.takebackOffer = null;
    renderLiveDetails();
  }
  showToast(t('takeback_declined'));
});
socket.on('game:emote', ({ color, emote, text }) => {
  if (!state.game) return;
  const localized = emote ? t(`emote_${emote}`) : text;
  showEmoteBubble(color, localized || text || '');
});
socket.on('rematch:offered', ({ color }) => {
  showToast(color === state.color ? 'Revanche angefragt …' : 'Dein Gegner möchte eine Revanche!');
});
socket.on('rematch:started', ({ game }) => {
  premoveQueue.clear();
  closeGameOverModal();
  state.gameoverShownFor = null;
  loadOnlineGame(game, state.color, 'online');
  showToast('Revanche gestartet!');
});
socket.on('chat:message', ({ gameId, message }) => {
  if (state.game?.id === gameId) {
    state.game.chat = [...(state.game.chat || []), message].slice(-50);
    renderChat(state.game.chat);
  }
});
socket.on('chat:cleared', ({ gameId }) => {
  if (state.game?.id === gameId) {
    state.game.chat = [];
    renderChat([]);
    showToast('Der Chat wurde von einem Administrator geleert.');
  }
});
socket.on('admin:warning', ({ reason, issuedBy }) => {
  showToast(`⚠ Admin-Verwarnung (${issuedBy || 'Admin'}): ${reason || 'Bitte Regeln beachten.'}`, 'error');
});
socket.on('game:pgn', ({ pgn }) => downloadPgn(pgn));

setInterval(() => {
  if (state.game?.status !== 'active' || state.game.noClock) return;
  if (state.mode === 'bot' && state.game.turn) {
    const turn = state.game.turn;
    const rem = Math.max(0, (state.game.clocks?.[turn] ?? 0) - (Date.now() - state.clockReceivedAt));
    if (rem <= 0) {
      state.game.clocks[turn] = 0;
      finishBotGame(turn === 'w' ? '0-1' : '1-0', 'timeout');
      return;
    }
  }
  renderLiveDetails();
}, 250);
setInterval(() => {
  if (socket.connected) {
    socket.emit('lobby:stats:request');
    socket.emit('lobby:challenges:request');
    socket.emit('lobby:players:request');
    socket.emit('arena:state:request');
  }
}, 15000);

// Unlock Web Audio on first user gesture (iOS Safari / Android Chrome)
const onFirstGesture = () => {
  unlockAudio();
  window.removeEventListener('pointerdown', onFirstGesture);
  window.removeEventListener('keydown', onFirstGesture);
};
window.addEventListener('pointerdown', onFirstGesture, { passive: true });
window.addEventListener('keydown', onFirstGesture, { passive: true });

// Register PWA Service Worker (UI + Stockfish WASM offline cache, never /api/* or /socket.io/*)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// -------------------- Initialization --------------------
applyTheme(state.theme);
$('#sound-toggle').checked = state.soundEnabled;
if ($('#haptics-toggle')) $('#haptics-toggle').checked = state.hapticsEnabled;
$('#premoves-toggle').checked = state.premovesEnabled;
$('#premove-autoqueen-toggle').checked = state.premoveAutoQueen;
const storedPreset = storageGet('schach-analysis-strength');
$('#analysis-strength').value = ['mobile', 'balanced', 'deep'].includes(storedPreset) ? storedPreset : deviceProfile.defaultPreset;
$('#analysis-strength').addEventListener('change', (e) => storageSet('schach-analysis-strength', e.target.value));

setName(state.name);
applyI18n();
fetchMe();
renderRushHud();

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

// Opening Explorer Modal
const openingsModal = $('#openings-modal');
const openingsList = $('#openings-list');
const openingsSearch = $('#openings-search');
const renderOpeningsList = (query = '') => {
  if (!openingsList) return;
  const q = String(query || '').trim().toLowerCase();
  const lang = getLang();
  const items = getAllOpenings(lang).filter((o) =>
    !q ||
    o.eco.toLowerCase().includes(q) ||
    o.name.toLowerCase().includes(q) ||
    o.moves.toLowerCase().includes(q)
  );
  openingsList.textContent = '';
  for (const o of items.slice(0, 80)) {
    const li = document.createElement('li');
    li.className = 'opening-row';
    const top = document.createElement('div');
    top.className = 'opening-row-top';
    const eco = document.createElement('span');
    eco.className = 'opening-eco';
    eco.textContent = o.eco;
    const name = document.createElement('span');
    name.className = 'opening-name';
    name.textContent = o.name;
    top.append(eco, name);
    const moves = document.createElement('span');
    moves.className = 'opening-moves';
    moves.textContent = o.moves;
    li.append(top, moves);
    openingsList.appendChild(li);
  }
};
$('#open-openings-btn')?.addEventListener('click', () => {
  if (!openingsModal) return;
  if (openingsSearch) openingsSearch.value = '';
  renderOpeningsList('');
  openingsModal.hidden = false;
  openingsSearch?.focus();
});
$('#openings-close-btn')?.addEventListener('click', () => {
  if (openingsModal) openingsModal.hidden = true;
});
openingsModal?.addEventListener('click', (e) => {
  if (e.target === openingsModal) openingsModal.hidden = true;
});
openingsSearch?.addEventListener('input', () => renderOpeningsList(openingsSearch.value));

// -------------------- In-App Admin Moderation Modal (/api/mod/*) --------------------
(() => {
  const openBtn = $('#open-mod-panel-btn');
  const modal = $('#mod-panel-modal');
  const closeBtn = $('#mod-panel-close');
  const refreshBtn = $('#mod-refresh-btn');
  const statusMsg = $('#mod-status-msg');
  const usersList = $('#mod-users-list');
  const userSearch = $('#mod-user-search');
  const userSort = $('#mod-user-sort');
  const userFilterChips = $('#mod-user-filter-chips');
  const userSearchBtn = $('#mod-user-search-btn');
  const ipBansList = $('#mod-ipbans-list');
  const ipBanForm = $('#mod-ip-ban-form');
  const ipInput = $('#mod-ip-input');
  const ipReason = $('#mod-ip-reason');
  const ipDuration = $('#mod-ip-duration');
  const ipWlForm = $('#mod-ip-wl-form');
  const ipWlInput = $('#mod-ip-wl-input');
  const ipWlNote = $('#mod-ip-wl-note');
  const ipWlList = $('#mod-ipwl-list');
  const gamesSearch = $('#mod-games-search');
  const gamesSearchBtn = $('#mod-games-search-btn');
  const gamesList = $('#mod-games-list');
  const fairplayList = $('#mod-fairplay-list');
  const roomsList = $('#mod-rooms-list');
  const tabsWrap = $('#mod-tabs');
  if (!openBtn || !modal) return;

  let activeTab = 'users';
  let activeFilter = 'all';

  const makeEl = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  };

  const setModStatus = (text, isErr = false) => {
    if (!statusMsg) return;
    if (!text) {
      statusMsg.hidden = true;
      return;
    }
    statusMsg.hidden = false;
    statusMsg.textContent = text;
    statusMsg.className = isErr ? 'status-note error' : 'status-note ok';
  };

  const modFetch = async (path, opts = {}) => {
    const res = await fetch(`/api/mod${path}`, {
      credentials: 'same-origin',
      headers: {
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.headers || {})
      },
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Fehler (${res.status})`);
    return data;
  };

  const mkBtn = (label, cls, onClick) => {
    const b = makeEl('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };

  const renderPgnInto = (host, pgnText) => {
    const text = pgnText || '*';
    const pre = makeEl('pre', 'mod-pgn-pre', text);
    const copyBtn = mkBtn('PGN kopieren', 'btn btn-secondary btn-sm', async () => {
      try {
        await navigator.clipboard.writeText(text);
        setModStatus('PGN kopiert.');
      } catch {
        setModStatus('Kopieren fehlgeschlagen.', true);
      }
    });
    host.replaceChildren(pre, copyBtn);
  };

  const toggleGamePgn = async (host, gameId) => {
    if (host.childNodes.length > 0) {
      host.replaceChildren();
      return;
    }
    host.replaceChildren(makeEl('p', 'mod-item-meta', 'Lädt PGN…'));
    try {
      const data = await modFetch(`/games/${encodeURIComponent(gameId)}`);
      renderPgnInto(host, data.game?.pgn || '*');
    } catch (err) {
      host.replaceChildren(makeEl('p', 'mod-item-meta', err.message));
    }
  };

  const toggleUserDetailDrawer = async (drawer, user) => {
    if (!drawer.hidden) {
      drawer.hidden = true;
      return;
    }
    drawer.hidden = false;
    drawer.replaceChildren(makeEl('p', 'mod-item-meta', 'Lädt Details…'));
    try {
      const det = await modFetch(`/users/${user.id}/detail`);
      const u = det.user || user;
      drawer.replaceChildren();

      const shared = (det.sharedIpUsers || []).map((s) => s.username).join(', ');
      if (shared) {
        drawer.appendChild(makeEl('div', 'mod-item-meta', `⚠ Multi-Account-Hinweis: Gleiche IP wie ${shared}`));
      }

      // Admin Notes
      const notesLabel = makeEl('label', 'mod-item-meta', 'Interne Admin-Notizen');
      const notesArea = document.createElement('textarea');
      notesArea.rows = 2;
      notesArea.maxLength = 1000;
      notesArea.placeholder = 'Interne Notiz (nur für Admins)…';
      notesArea.value = u.adminNotes || '';
      drawer.appendChild(notesLabel);
      drawer.appendChild(notesArea);
      drawer.appendChild(mkBtn('Notiz speichern', 'btn btn-primary btn-sm', async () => {
        try {
          await modFetch(`/users/${u.id}/notes`, { method: 'POST', body: JSON.stringify({ notes: notesArea.value.trim() }) });
          setModStatus(`Notiz für ${u.username} gespeichert.`);
        } catch (err) { setModStatus(err.message, true); }
      }));

      // Rename user
      const renLabel = makeEl('label', 'mod-item-meta', 'Benutzer umbenennen');
      const renRow = makeEl('div', 'mod-item-actions');
      const renIn = document.createElement('input');
      renIn.type = 'text';
      renIn.maxLength = 20;
      renIn.value = u.username;
      renIn.setAttribute('aria-label', 'Neuer Benutzername');
      renRow.appendChild(renIn);
      renRow.appendChild(mkBtn('Umbenennen', 'btn btn-secondary btn-sm', async () => {
        const nextName = renIn.value.trim();
        if (!nextName || nextName === u.username) return;
        try {
          const res = await modFetch(`/users/${u.id}/rename`, { method: 'POST', body: JSON.stringify({ username: nextName }) });
          setModStatus(`${res.oldUsername} umbenannt zu ${res.user.username}.`);
          await loadModUsers();
        } catch (err) { setModStatus(err.message, true); }
      }));
      drawer.appendChild(renLabel);
      drawer.appendChild(renRow);

      // Admin Warnings
      const warnings = Array.isArray(det.warnings) ? det.warnings : [];
      drawer.appendChild(makeEl('div', 'mod-item-meta', `Admin-Verwarnungen (${warnings.length}):`));
      for (const w of warnings.slice(0, 5)) {
        drawer.appendChild(makeEl('div', 'mod-item-meta', `• ${w.issuedBy}: ${w.reason}`));
      }
      if (!u.isAdmin) {
        const warnRow = makeEl('div', 'mod-item-actions');
        warnRow.appendChild(mkBtn('Verwarnen', 'btn btn-secondary btn-sm', async () => {
          const reason = window.prompt(`Verwarnungsgrund für "${u.username}":`, 'Bitte Fair-Play & Chat-Regeln beachten.');
          if (!reason || !reason.trim()) return;
          try {
            await modFetch(`/users/${u.id}/warn`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) });
            setModStatus(`${u.username}: verwarnt.`);
            drawer.hidden = true;
            await toggleUserDetailDrawer(drawer, u);
          } catch (err) { setModStatus(err.message, true); }
        }));
        warnRow.appendChild(mkBtn('Elo erstatten (30T)', 'btn btn-secondary btn-sm', async () => {
          if (!window.confirm(`Verlorene Elo von Gegnern gegen "${u.username}" (30 Tage) zurückerstatten?`)) return;
          try {
            const res = await modFetch(`/users/${u.id}/refund-elo`, { method: 'POST', body: JSON.stringify({ days: 30 }) });
            setModStatus(res.gamesRefunded > 0
              ? `${res.totalPointsRefunded} Elo an ${res.playersRefunded} Gegner erstattet.`
              : 'Keine offenen Elo-Verluste.');
            await loadModUsers();
          } catch (err) { setModStatus(err.message, true); }
        }));
        drawer.appendChild(warnRow);
      }

      // Elo adjustment
      const eloLabel = makeEl('label', 'mod-item-meta', 'Elo anpassen (Bullet / Blitz / Rapid)');
      const eloRow = makeEl('div', 'mod-elo-row');
      const buIn = document.createElement('input'); buIn.type = 'text'; buIn.value = String(u.eloBullet); buIn.setAttribute('aria-label', 'Bullet Elo');
      const blIn = document.createElement('input'); blIn.type = 'text'; blIn.value = String(u.eloBlitz); blIn.setAttribute('aria-label', 'Blitz Elo');
      const raIn = document.createElement('input'); raIn.type = 'text'; raIn.value = String(u.eloRapid); raIn.setAttribute('aria-label', 'Rapid Elo');
      eloRow.appendChild(buIn);
      eloRow.appendChild(blIn);
      eloRow.appendChild(raIn);
      eloRow.appendChild(mkBtn('Speichern', 'btn btn-secondary btn-sm', async () => {
        try {
          await modFetch(`/users/${u.id}/elo`, {
            method: 'POST',
            body: JSON.stringify({ eloBullet: Number(buIn.value), eloBlitz: Number(blIn.value), eloRapid: Number(raIn.value) })
          });
          setModStatus(`Elo für ${u.username} gespeichert.`);
          await loadModUsers();
        } catch (err) { setModStatus(err.message, true); }
      }));
      drawer.appendChild(eloLabel);
      drawer.appendChild(eloRow);

      // Password Reset (non-admin accounts)
      if (!u.isAdmin) {
        const passHost = makeEl('div', '');
        drawer.appendChild(mkBtn('Passwort zurücksetzen', 'btn btn-secondary btn-sm', async () => {
          if (!window.confirm(`Einmal-Passwort für "${u.username}" generieren?`)) return;
          try {
            const res = await modFetch(`/users/${u.id}/reset-password`, { method: 'POST' });
            const row = makeEl('div', 'mod-item-actions');
            row.appendChild(makeEl('strong', '', `Passwort: ${res.tempPassword}`));
            row.appendChild(mkBtn('Kopieren', 'btn btn-primary btn-sm', async () => {
              try {
                await navigator.clipboard.writeText(res.tempPassword);
                setModStatus('Einmal-Passwort kopiert.');
              } catch {
                setModStatus('Kopieren fehlgeschlagen.', true);
              }
            }));
            passHost.replaceChildren(row);
            setModStatus(`Passwort für ${u.username} zurückgesetzt.`);
          } catch (err) { setModStatus(err.message, true); }
        }));
        drawer.appendChild(passHost);
      }

      // Recent games with PGN toggle
      const games = det.recentGames || [];
      drawer.appendChild(makeEl('div', 'mod-item-meta', `Letzte Partien (${games.length}):`));
      for (const g of games.slice(0, 5)) {
        const gWrap = makeEl('div', '');
        const gRow = makeEl('div', 'mod-item-top');
        const pgnHost = makeEl('div', '');
        gRow.appendChild(makeEl('span', 'mod-item-meta', `${g.whiteName} vs ${g.blackName} (${g.result}, ${g.timeControl})`));
        gRow.appendChild(mkBtn('PGN', 'btn btn-secondary btn-sm', () => {
          if (pgnHost.childNodes.length > 0) pgnHost.replaceChildren();
          else renderPgnInto(pgnHost, g.pgn || '*');
        }));
        gWrap.appendChild(gRow);
        gWrap.appendChild(pgnHost);
        drawer.appendChild(gWrap);
      }
    } catch (err) {
      drawer.replaceChildren(makeEl('p', 'mod-item-meta', err.message));
    }
  };

  const loadModUsers = async () => {
    const params = new URLSearchParams();
    const qVal = (userSearch?.value || '').trim();
    if (qVal) params.set('q', qVal);
    if (activeFilter && activeFilter !== 'all') params.set('filter', activeFilter);
    if (userSort && userSort.value && userSort.value !== 'default') params.set('sort', userSort.value);
    const qs = params.toString();
    const data = await modFetch(`/users${qs ? `?${qs}` : ''}`);
    const items = data.items || [];
    usersList.replaceChildren();
    if (!items.length) {
      usersList.appendChild(makeEl('p', 'mod-item-meta', 'Keine Benutzer gefunden.'));
      return;
    }
    for (const u of items) {
      const card = makeEl('div', 'mod-item');
      const top = makeEl('div', 'mod-item-top');
      const title = makeEl('div');
      if (u.online) {
        const dot = makeEl('span', 'mod-online-dot', '');
        dot.title = 'Gerade online';
        title.appendChild(dot);
      }
      title.appendChild(makeEl('strong', '', u.username));
      if (u.isAdmin) {
        const b = makeEl('span', 'admin-role-badge', 'ADMIN');
        b.style.marginLeft = '6px';
        title.appendChild(b);
      }
      top.appendChild(title);
      const statusText = `${u.banned ? 'Gesperrt' : u.fairplayRestricted ? 'Eingeschränkt' : 'OK'}${u.isChatMuted ? ' · Muted' : ''}`;
      top.appendChild(makeEl('span', 'mod-item-meta', statusText));
      card.appendChild(top);
      card.appendChild(makeEl('div', 'mod-item-meta', `Elo ${u.eloBullet}/${u.eloBlitz}/${u.eloRapid} · IP: ${u.lastIp || u.registeredIp || '–'} · Warn: ${u.fairplayWarnings}`));

      const drawer = makeEl('div', 'mod-detail-drawer');
      drawer.hidden = true;

      const actions = makeEl('div', 'mod-item-actions');
      actions.appendChild(mkBtn('Details', 'btn btn-secondary btn-sm', () => toggleUserDetailDrawer(drawer, u)));

      if (u.isAdmin) {
        actions.appendChild(makeEl('span', 'mod-item-meta', 'Geschützt vor Ban/Kick/Löschen'));
      } else {
        actions.appendChild(mkBtn(u.banned ? 'Entsperren' : 'Sperren', 'btn btn-danger btn-sm', async () => {
          let reason = '';
          if (!u.banned) {
            const inp = window.prompt(`Sperrgrund für "${u.username}":`, 'Fair-Play-Verstoß');
            if (inp === null) return;
            reason = inp.trim();
          }
          try {
            await modFetch(`/users/${u.id}/ban`, { method: 'POST', body: JSON.stringify({ banned: !u.banned, reason }) });
            setModStatus(`${u.username}: ${u.banned ? 'entsperrt' : 'gesperrt'}.`);
            await loadModUsers();
          } catch (err) { setModStatus(err.message, true); }
        }));

        const menu = document.createElement('details');
        menu.className = 'mod-action-menu';
        const sum = makeEl('summary', 'btn btn-secondary btn-sm', '⋯');
        sum.setAttribute('aria-label', `Weitere Aktionen für ${u.username}`);
        const menuList = makeEl('div', 'mod-action-menu-list');
        const closeThen = (fn) => async () => { menu.open = false; await fn(); };

        menuList.appendChild(mkBtn('Verwarnen', 'btn btn-secondary btn-sm', closeThen(async () => {
          const reason = window.prompt(`Verwarnungsgrund für "${u.username}":`, 'Bitte Fair-Play & Chat-Regeln beachten.');
          if (!reason || !reason.trim()) return;
          try {
            await modFetch(`/users/${u.id}/warn`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) });
            setModStatus(`${u.username}: verwarnt.`);
            await loadModUsers();
          } catch (err) { setModStatus(err.message, true); }
        })));
        menuList.appendChild(mkBtn(u.fairplayRestricted ? 'Freigeben' : 'Einschränken', 'btn btn-secondary btn-sm', closeThen(async () => {
          try {
            await modFetch(`/users/${u.id}/restrict`, { method: 'POST', body: JSON.stringify({ restricted: !u.fairplayRestricted }) });
            setModStatus(`${u.username}: aktualisiert.`);
            await loadModUsers();
          } catch (err) { setModStatus(err.message, true); }
        })));
        menuList.appendChild(mkBtn(u.isChatMuted ? 'Entmuten' : 'Mute (24h)', 'btn btn-secondary btn-sm', closeThen(async () => {
          try {
            await modFetch(`/users/${u.id}/mute`, { method: 'POST', body: JSON.stringify({ muted: !u.isChatMuted, durationHours: u.isChatMuted ? null : 24 }) });
            setModStatus(`${u.username}: ${u.isChatMuted ? 'entmutet' : 'für 24h stummgeschaltet'}.`);
            await loadModUsers();
          } catch (err) { setModStatus(err.message, true); }
        })));
        if (!u.banned && (u.lastIp || u.registeredIp)) {
          menuList.appendChild(mkBtn('IP bannen', 'btn btn-danger btn-sm', closeThen(async () => {
            const inp = window.prompt(`Konto "${u.username}" + IP sperren — Grund:`, 'Fair-Play-Verstoß');
            if (inp === null) return;
            try {
              const r = await modFetch(`/users/${u.id}/ban`, { method: 'POST', body: JSON.stringify({ banned: true, banIp: true, reason: inp.trim() }) });
              setModStatus(`${u.username} gesperrt${r.bannedIp ? ` (+ IP ${r.bannedIp.ip})` : ''}.`);
              await loadModUsers();
            } catch (err) { setModStatus(err.message, true); }
          })));
        }
        menuList.appendChild(mkBtn('Kick', 'btn btn-secondary btn-sm', closeThen(async () => {
          try {
            await modFetch(`/users/${u.id}/kick`, { method: 'POST' });
            setModStatus(`${u.username}: gekickt.`);
          } catch (err) { setModStatus(err.message, true); }
        })));
        if (u.flagCount > 0 || u.fairplayWarnings > 0) {
          menuList.appendChild(mkBtn('Flags löschen', 'btn btn-secondary btn-sm', closeThen(async () => {
            try {
              await modFetch(`/users/${u.id}/clear-flags`, { method: 'POST' });
              setModStatus(`${u.username}: Flags zurückgesetzt.`);
              await loadModUsers();
            } catch (err) { setModStatus(err.message, true); }
          })));
        }
        menu.appendChild(sum);
        menu.appendChild(menuList);
        actions.appendChild(menu);
      }
      card.appendChild(actions);
      card.appendChild(drawer);
      usersList.appendChild(card);
    }
  };

  const loadModIpBans = async () => {
    const data = await modFetch('/ip-bans');
    const items = data.items || [];
    ipBansList.replaceChildren();
    if (!items.length) {
      ipBansList.appendChild(makeEl('p', 'mod-item-meta', 'Keine aktiven IP-Bans.'));
    } else {
      for (const ban of items) {
        const card = makeEl('div', 'mod-item');
        const top = makeEl('div', 'mod-item-top');
        top.appendChild(makeEl('strong', '', ban.ip));
        top.appendChild(mkBtn('Entbannen', 'btn btn-secondary btn-sm', async () => {
          try {
            await modFetch(`/ip-bans/${ban.id}`, { method: 'DELETE' });
            setModStatus(`IP ${ban.ip} entbannt.`);
            await loadModIpBans();
          } catch (err) { setModStatus(err.message, true); }
        }));
        card.appendChild(top);
        card.appendChild(makeEl('div', 'mod-item-meta', `Grund: ${ban.reason || '–'} · Ablauf: ${ban.expiresAt ? new Date(ban.expiresAt).toLocaleString('de-AT') : 'Permanent'}`));
        ipBansList.appendChild(card);
      }
    }

    if (ipWlList) {
      const wl = Array.isArray(data.whitelist) ? data.whitelist : [];
      ipWlList.replaceChildren();
      if (!wl.length) {
        ipWlList.appendChild(makeEl('p', 'mod-item-meta', 'Keine IP-Ausnahmen eingetragen.'));
      } else {
        for (const entry of wl) {
          const card = makeEl('div', 'mod-item');
          const top = makeEl('div', 'mod-item-top');
          top.appendChild(makeEl('strong', '', entry.ip));
          top.appendChild(mkBtn('Entfernen', 'btn btn-danger btn-sm', async () => {
            try {
              await modFetch(`/ip-whitelist/${entry.id}`, { method: 'DELETE' });
              setModStatus(`IP ${entry.ip} von Whitelist entfernt.`);
              await loadModIpBans();
            } catch (err) { setModStatus(err.message, true); }
          }));
          card.appendChild(top);
          if (entry.note) card.appendChild(makeEl('div', 'mod-item-meta', entry.note));
          ipWlList.appendChild(card);
        }
      }
    }
  };

  const loadModFairPlay = async () => {
    const data = await modFetch('/fairplay');
    fairplayList.replaceChildren();
    const reports = data.reports || [];
    const flags = data.flags || [];
    if (!reports.length && !flags.length) {
      fairplayList.appendChild(makeEl('p', 'mod-item-meta', 'Keine Meldungen oder Anti-Cheat-Flags.'));
      return;
    }
    for (const r of reports) {
      const card = makeEl('div', 'mod-item');
      card.appendChild(makeEl('strong', '', `Meldung #${r.id} · ${r.reason} (${r.status})`));
      card.appendChild(makeEl('div', 'mod-item-meta', `${r.reporterName} → ${r.reportedName || '–'} · Partie ${r.gameId}${r.details ? ` · ${r.details}` : ''}`));
      const actions = makeEl('div', 'mod-item-actions');
      const pgnHost = makeEl('div', '');
      actions.appendChild(mkBtn('PGN', 'btn btn-secondary btn-sm', () => toggleGamePgn(pgnHost, r.gameId)));
      if (r.status !== 'reviewed') {
        actions.appendChild(mkBtn('Geprüft', 'btn btn-secondary btn-sm', async () => {
          try { await modFetch(`/reports/${r.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'reviewed' }) }); await loadModFairPlay(); } catch (err) { setModStatus(err.message, true); }
        }));
      }
      if (r.status !== 'dismissed') {
        actions.appendChild(mkBtn('Verwerfen', 'btn btn-secondary btn-sm', async () => {
          try { await modFetch(`/reports/${r.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'dismissed' }) }); await loadModFairPlay(); } catch (err) { setModStatus(err.message, true); }
        }));
      }
      if (r.reportedUserId && !r.reportedBanned) {
        actions.appendChild(mkBtn('Sperren', 'btn btn-danger btn-sm', async () => {
          try { await modFetch(`/users/${r.reportedUserId}/ban`, { method: 'POST', body: JSON.stringify({ banned: true, reason: r.reason || 'Fair-Play-Verstoß' }) }); setModStatus(`${r.reportedName || 'Spieler'} gesperrt.`); await loadModFairPlay(); } catch (err) { setModStatus(err.message, true); }
        }));
      }
      card.appendChild(actions);
      card.appendChild(pgnHost);
      fairplayList.appendChild(card);
    }
    for (const f of flags) {
      const card = makeEl('div', 'mod-item');
      card.appendChild(makeEl('strong', '', `Flag: ${f.username} (Score ${f.score})`));
      card.appendChild(makeEl('div', 'mod-item-meta', `Partie ${f.gameId} · ${(f.reasons || []).join(', ')}`));
      const actions = makeEl('div', 'mod-item-actions');
      const pgnHost = makeEl('div', '');
      actions.appendChild(mkBtn('PGN', 'btn btn-secondary btn-sm', () => toggleGamePgn(pgnHost, f.gameId)));
      if (!f.userBanned) {
        actions.appendChild(mkBtn('Sperren', 'btn btn-danger btn-sm', async () => {
          try { await modFetch(`/users/${f.userId}/ban`, { method: 'POST', body: JSON.stringify({ banned: true, reason: 'Engine-Nutzung' }) }); setModStatus(`${f.username} gesperrt.`); await loadModFairPlay(); } catch (err) { setModStatus(err.message, true); }
        }));
      }
      actions.appendChild(mkBtn('Flags löschen', 'btn btn-secondary btn-sm', async () => {
        try { await modFetch(`/users/${f.userId}/clear-flags`, { method: 'POST' }); setModStatus(`${f.username}: Flags gelöscht.`); await loadModFairPlay(); } catch (err) { setModStatus(err.message, true); }
      }));
      card.appendChild(actions);
      card.appendChild(pgnHost);
      fairplayList.appendChild(card);
    }
  };

  const loadModRooms = async () => {
    const data = await modFetch('/overview');
    const rooms = data.rooms || [];
    roomsList.replaceChildren();
    if (!rooms.length) {
      roomsList.appendChild(makeEl('p', 'mod-item-meta', 'Keine aktiven oder wartenden Räume.'));
      return;
    }
    for (const r of rooms) {
      const card = makeEl('div', 'mod-item');
      const top = makeEl('div', 'mod-item-top');
      top.appendChild(makeEl('strong', '', `${r.id} (${r.status})`));
      card.appendChild(top);
      card.appendChild(makeEl('div', 'mod-item-meta', `${r.white?.name || '–'} vs ${r.black?.name || '–'} · ${r.timeControl} · ${r.movesCount} Züge`));
      if (r.status !== 'finished') {
        const actions = makeEl('div', 'mod-item-actions');
        actions.appendChild(mkBtn('Zuschauen', 'btn btn-primary btn-sm', () => {
          state.watchId = r.id;
          socket.emit('room:watch', { gameId: r.id });
          modal.hidden = true;
        }));
        actions.appendChild(mkBtn('Nachricht', 'btn btn-secondary btn-sm', async () => {
          const text = window.prompt(`Admin-Nachricht an Raum ${r.id}:`);
          if (!text || !text.trim()) return;
          try {
            await modFetch(`/rooms/${encodeURIComponent(r.id)}/message`, { method: 'POST', body: JSON.stringify({ text: text.trim() }) });
            setModStatus(`Nachricht in Raum ${r.id} gesendet.`);
          } catch (err) { setModStatus(err.message, true); }
        }));
        actions.appendChild(mkBtn('Chat leeren', 'btn btn-secondary btn-sm', async () => {
          try {
            await modFetch(`/rooms/${encodeURIComponent(r.id)}/clear-chat`, { method: 'POST' });
            setModStatus(`Chat in Raum ${r.id} geleert.`);
          } catch (err) { setModStatus(err.message, true); }
        }));
        actions.appendChild(mkBtn('Abbrechen', 'btn btn-danger btn-sm', async () => {
          try {
            await modFetch(`/rooms/${encodeURIComponent(r.id)}/abort`, { method: 'POST' });
            setModStatus(`Raum ${r.id} abgebrochen.`);
            await loadModRooms();
          } catch (err) { setModStatus(err.message, true); }
        }));
        card.appendChild(actions);
      }
      roomsList.appendChild(card);
    }
  };

  const settingsForm = $('#mod-settings-form');
  const setAnnouncement = $('#mod-setting-announcement');
  const setRegPaused = $('#mod-setting-reg-paused');
  const setMaintenance = $('#mod-setting-maintenance');
  const setChatDisabled = $('#mod-setting-chat-disabled');
  const setAnticheatLevel = $('#mod-setting-anticheat-level');
  const setMaxAcc = $('#mod-setting-max-acc');
  const clearAnnBtn = $('#mod-clear-announcement-btn');
  const cleanupBtn = $('#mod-cleanup-btn');
  const seasonResetBtn = $('#mod-season-reset-btn');
  const badgeFp = $('#mod-badge-fp');
  const badgeRooms = $('#mod-badge-rooms');

  const updateModBadges = (ov) => {
    const fp = Number(ov?.stats?.openReports || 0);
    const rm = Number(ov?.live?.activeRooms || 0);
    if (badgeFp) { badgeFp.textContent = String(fp); badgeFp.hidden = fp <= 0; }
    if (badgeRooms) { badgeRooms.textContent = String(rm); badgeRooms.hidden = rm <= 0; }
  };

  const loadModSettings = async () => {
    const s = await modFetch('/settings');
    if (setAnnouncement) setAnnouncement.value = s.announcement || '';
    if (setRegPaused) setRegPaused.checked = Boolean(s.registrationsPaused);
    if (setMaintenance) setMaintenance.checked = Boolean(s.maintenanceMode);
    if (setChatDisabled) setChatDisabled.checked = Boolean(s.globalChatDisabled);
    if (setAnticheatLevel) setAnticheatLevel.value = s.antiCheatLevel || 'normal';
    if (setMaxAcc) setMaxAcc.value = String(s.maxAccountsPerIp ?? 1);
  };

  settingsForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await modFetch('/settings', {
        method: 'POST',
        body: JSON.stringify({
          announcement: (setAnnouncement?.value || '').trim(),
          registrationsPaused: Boolean(setRegPaused?.checked),
          maintenanceMode: Boolean(setMaintenance?.checked),
          globalChatDisabled: Boolean(setChatDisabled?.checked),
          antiCheatLevel: setAnticheatLevel?.value || 'normal',
          maxAccountsPerIp: Number(setMaxAcc?.value || 1)
        })
      });
      setModStatus(`Einstellungen gespeichert${res.disconnected ? ` (${res.disconnected} Socket(s) getrennt)` : ''}.`);
    } catch (err) { setModStatus(err.message, true); }
  });

  cleanupBtn?.addEventListener('click', async () => {
    if (!window.confirm('Alle Nicht-Admin-Accounts mit 0 Partien, die älter als 30 Tage sind, löschen?')) return;
    try {
      const res = await modFetch('/users/cleanup-inactive', { method: 'POST', body: JSON.stringify({ minAgeDays: 30 }) });
      setModStatus(`${res.deletedCount} inaktive Accounts gelöscht.`);
    } catch (err) { setModStatus(err.message, true); }
  });

  seasonResetBtn?.addEventListener('click', async () => {
    const conf = window.prompt('Alle Elos auf 1200 zurücksetzen? Tippe "RESET" zum Bestätigen:');
    if (conf !== 'RESET') return;
    try {
      const res = await modFetch('/season-reset', { method: 'POST', body: JSON.stringify({ confirm: 'RESET' }) });
      setModStatus(`Saison-Reset abgeschlossen (${res.usersReset} Accounts).`);
    } catch (err) { setModStatus(err.message, true); }
  });

  clearAnnBtn?.addEventListener('click', async () => {
    if (setAnnouncement) setAnnouncement.value = '';
    try {
      await modFetch('/settings', { method: 'POST', body: JSON.stringify({ announcement: '' }) });
      setModStatus('Ankündigungs-Banner entfernt.');
    } catch (err) { setModStatus(err.message, true); }
  });

  const loadModGames = async () => {
    if (!gamesList) return;
    const q = (gamesSearch?.value || '').trim();
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    const data = await modFetch(`/games${qs}`);
    const items = Array.isArray(data.items) ? data.items : [];
    gamesList.replaceChildren();
    if (!items.length) {
      gamesList.appendChild(makeEl('p', 'mod-item-meta', 'Keine passenden Partien gefunden.'));
      return;
    }
    for (const g of items) {
      const card = makeEl('div', 'mod-item');
      const top = makeEl('div', 'mod-item-top');
      top.appendChild(makeEl('strong', '', `${g.whiteName || 'Weiß'} vs ${g.blackName || 'Schwarz'}`));
      top.appendChild(makeEl('span', 'mod-item-meta', `${g.result || '*'} · ${g.timeControl || g.category || '–'}`));
      card.appendChild(top);
      card.appendChild(makeEl('div', 'mod-item-meta', `${g.id} · ${g.mode === 'bot' ? 'Bot' : 'Online'} · ${g.movesCount ?? 0} Züge${g.eloRefunded ? ' · Elo erstattet' : ''}`));
      const pgnHost = makeEl('div', '');
      const actions = makeEl('div', 'mod-item-actions');
      actions.appendChild(mkBtn('PGN', 'btn btn-secondary btn-sm', () => toggleGamePgn(pgnHost, g.id)));
      actions.appendChild(mkBtn('Löschen', 'btn btn-danger btn-sm', async () => {
        if (!window.confirm(`Partie "${g.id}" unwiderruflich löschen?`)) return;
        try {
          await modFetch(`/games/${encodeURIComponent(g.id)}`, { method: 'DELETE' });
          setModStatus(`Partie ${g.id} gelöscht.`);
          await loadModGames();
        } catch (err) { setModStatus(err.message, true); }
      }));
      card.appendChild(actions);
      card.appendChild(pgnHost);
      gamesList.appendChild(card);
    }
  };

  const refreshModTab = async () => {
    setModStatus('');
    try {
      const ov = await modFetch('/overview');
      updateModBadges(ov);
      if (activeTab === 'users') await loadModUsers();
      else if (activeTab === 'games') await loadModGames();
      else if (activeTab === 'ipbans') await loadModIpBans();
      else if (activeTab === 'fairplay') await loadModFairPlay();
      else if (activeTab === 'rooms') await loadModRooms();
      else if (activeTab === 'settings') await loadModSettings();
    } catch (err) {
      setModStatus(err.message, true);
    }
  };

  openBtn.addEventListener('click', () => {
    modal.hidden = false;
    refreshModTab();
  });
  closeBtn?.addEventListener('click', () => { modal.hidden = true; });
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });
  refreshBtn?.addEventListener('click', refreshModTab);
  userSearchBtn?.addEventListener('click', refreshModTab);
  userSearch?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); refreshModTab(); } });
  gamesSearchBtn?.addEventListener('click', () => loadModGames().catch((err) => setModStatus(err.message, true)));
  gamesSearch?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); loadModGames().catch((err) => setModStatus(err.message, true)); }
  });
  userSort?.addEventListener('change', () => loadModUsers().catch((err) => setModStatus(err.message, true)));
  userFilterChips?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-mod-filter]');
    if (!chip) return;
    activeFilter = chip.dataset.modFilter || 'all';
    userFilterChips.querySelectorAll('.mod-chip').forEach((b) => b.classList.toggle('active', b === chip));
    loadModUsers().catch((err) => setModStatus(err.message, true));
  });
  tabsWrap?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mod-tab]');
    if (!btn) return;
    activeTab = btn.dataset.modTab;
    tabsWrap.querySelectorAll('[data-mod-tab]').forEach((b) => b.classList.toggle('active', b === btn));
    modal.querySelectorAll('[data-mod-panel]').forEach((p) => { p.hidden = p.dataset.modPanel !== activeTab; });
    refreshModTab();
  });
  ipBanForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ip = ipInput.value.trim();
    if (!ip) return;
    try {
      await modFetch('/ip-bans', {
        method: 'POST',
        body: JSON.stringify({
          ip,
          reason: ipReason.value.trim(),
          durationHours: ipDuration.value ? Number(ipDuration.value) : null
        })
      });
      ipInput.value = '';
      ipReason.value = '';
      ipDuration.value = '';
      setModStatus(`IP ${ip} gesperrt.`);
      await loadModIpBans();
    } catch (err) {
      setModStatus(err.message, true);
    }
  });
  ipWlForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ip = ipWlInput.value.trim();
    if (!ip) return;
    try {
      await modFetch('/ip-whitelist', {
        method: 'POST',
        body: JSON.stringify({ ip, note: (ipWlNote?.value || '').trim() })
      });
      ipWlInput.value = '';
      if (ipWlNote) ipWlNote.value = '';
      setModStatus(`IP ${ip} zur Whitelist hinzugefügt.`);
      await loadModIpBans();
    } catch (err) {
      setModStatus(err.message, true);
    }
  });
})();

// -------------------- Live Server Announcement Bar --------------------
(() => {
  const bar = $('#server-announcement-bar');
  const textEl = $('#server-announcement-text');
  if (!bar || !textEl) return;

  const renderAnnouncement = (msg, maintenanceMode = false) => {
    const clean = String(msg || '').trim();
    if (!clean && !maintenanceMode) {
      bar.hidden = true;
      textEl.textContent = '';
      return;
    }
    textEl.textContent = maintenanceMode
      ? `Wartungsmodus aktiv${clean ? ` — ${clean}` : ''}`
      : clean;
    bar.hidden = false;
  };

  fetch('/api/announcement')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data) renderAnnouncement(data.announcement || '', Boolean(data.maintenanceMode));
    })
    .catch(() => {});

  if (typeof socket !== 'undefined' && socket && typeof socket.on === 'function') {
    socket.on('server:announcement', (payload) => {
      renderAnnouncement(payload?.announcement || '', Boolean(payload?.maintenanceMode));
    });
  }
})();
