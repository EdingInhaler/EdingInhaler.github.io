import { Chess } from '/vendor/chess.js';
import { AnalysisCancelledError, StockfishWorkerController } from './stockfish-uci.js';
import { analyzePgnLocally } from './stockfish-analysis.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const socket = window.io({ autoConnect: true });
const pieceSymbols = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
};
const pieceValues = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const files = 'abcdefgh';
const state = {
  game: null,
  color: null,
  token: localStorage.getItem('schach-session'),
  name: localStorage.getItem('schach-name') || '',
  queueing: false,
  flipped: false,
  selected: null,
  premove: null,
  pendingPromotion: null,
  drawOfferFrom: null,
  lastPly: 0,
  clockReceivedAt: Date.now(),
  review: null,
  reviewIndex: 0,
  analysisController: null,
  analysisRunId: 0,
  renderedMoves: '',
  toastTimer: null
};

const playerName = () => $('#player-name').value.trim() || state.name || 'Guest';
const viewName = () => $('.view.active')?.id?.replace('view-', '') || 'play';
const showToast = (message) => {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
};

const setView = (name) => {
  $$('.view').forEach((view) => view.classList.toggle('active', view.id === `view-${name}`));
  $$('.nav-link').forEach((button) => button.classList.toggle('active', button.dataset.view === name));
  $('#topbar-title').textContent = ({ play: 'Play chess', analysis: 'Game review', settings: 'Settings' })[name];
  if (name === 'analysis' && state.review) renderReview();
};

const setName = (value) => {
  const name = String(value || '').trim().slice(0, 24);
  state.name = name;
  localStorage.setItem('schach-name', name);
  $('#player-name').value = name;
  $('#settings-name').value = name;
  $('#profile-name').textContent = name || 'Guest';
  $('#avatar').textContent = (name || 'G').slice(0, 1).toUpperCase();
};

const playSound = (type) => {
  if ($('#sound-toggle')?.checked === false) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const context = new AudioContext();
    const now = context.currentTime;
    const notes = {
      move: [[570, 0.045, 0.045]],
      capture: [[410, 0.08, 0.05], [280, 0.1, 0.025]],
      check: [[740, 0.07, 0.05], [960, 0.11, 0.03]],
      gameover: [[520, 0.12, 0.05], [390, 0.16, 0.035], [330, 0.2, 0.025]]
    }[type] || [];
    notes.forEach(([frequency, duration, volume], index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, now + index * 0.075);
      gain.gain.exponentialRampToValueAtTime(0.001, now + index * 0.075 + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(now + index * 0.075);
      oscillator.stop(now + index * 0.075 + duration);
    });
    setTimeout(() => context.close(), 700);
  } catch {
    // Audio is an enhancement; browsers may block it until the first interaction.
  }
};

const formatClock = (milliseconds) => {
  const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const currentClocks = () => {
  if (!state.game) return { w: 0, b: 0 };
  const clocks = { ...state.game.clocks };
  if (state.game.status === 'active' && state.game.turn) {
    clocks[state.game.turn] = Math.max(0, clocks[state.game.turn] - (Date.now() - state.clockReceivedAt));
  }
  return clocks;
};

const materialInfo = (history, capturedBy) => {
  const captured = history.filter((move) => move.color === capturedBy && move.captured);
  const lost = history.filter((move) => move.color !== capturedBy && move.captured);
  const victim = capturedBy === 'w' ? 'b' : 'w';
  const pieces = captured.map((move) => pieceSymbols[`${victim}${move.captured}`]);
  const advantage = captured.reduce((sum, move) => sum + pieceValues[move.captured], 0)
    - lost.reduce((sum, move) => sum + pieceValues[move.captured], 0);
  return `${pieces.join(' ')}${advantage > 0 ? `  +${advantage}` : ''}`.trim();
};

const gameChess = () => state.game ? new Chess(state.game.fen) : new Chess();
const squareName = (row, column) => `${files[column]}${8 - row}`;

const createArrow = (svg, uci, orientation) => {
  svg.replaceChildren();
  if (!uci || uci.length < 4) return;
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
  marker.setAttribute('id', 'arrow-head');
  marker.setAttribute('markerWidth', '8');
  marker.setAttribute('markerHeight', '8');
  marker.setAttribute('refX', '5');
  marker.setAttribute('refY', '3');
  marker.setAttribute('orient', 'auto');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M0,0 L0,6 L6,3 z');
  path.setAttribute('fill', '#f0d343');
  marker.append(path);
  defs.append(marker);
  svg.append(defs);
  const point = (square) => {
    const file = files.indexOf(square[0]);
    const rank = Number(square[1]) - 1;
    const column = orientation === 'b' ? 7 - file : file;
    const row = orientation === 'b' ? rank : 7 - rank;
    return { x: (column + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
  };
  const start = point(uci.slice(0, 2));
  const end = point(uci.slice(2, 4));
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('x1', `${start.x}%`);
  line.setAttribute('y1', `${start.y}%`);
  line.setAttribute('x2', `${end.x}%`);
  line.setAttribute('y2', `${end.y}%`);
  svg.append(line);
};

const renderBoard = (element, chess, options = {}) => {
  const { orientation = state.color || 'w', selected = null, legalTargets = [], lastMove = null } = options;
  const board = chess.board();
  const inCheck = chess.isCheck();
  const checkedKing = inCheck ? board.flat().findIndex((piece) => piece?.type === 'k' && piece.color === chess.turn()) : -1;
  const rows = orientation === 'b' ? [...Array(8).keys()].reverse() : [...Array(8).keys()];
  const cols = orientation === 'b' ? [...Array(8).keys()].reverse() : [...Array(8).keys()];
  element.replaceChildren();
  for (const row of rows) {
    for (const column of cols) {
      const square = squareName(row, column);
      const piece = board[row][column];
      const squareElement = document.createElement('div');
      squareElement.className = `square ${(row + column) % 2 ? 'dark' : 'light'}`;
      squareElement.dataset.square = square;
      squareElement.setAttribute('role', 'gridcell');
      squareElement.setAttribute('aria-label', `${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`);
      if (lastMove?.includes(square)) squareElement.classList.add('last-move');
      if (selected === square) squareElement.classList.add('selected');
      if (legalTargets.includes(square)) squareElement.classList.add('legal');
      if (piece) squareElement.classList.add('has-piece');
      if (checkedKing === row * 8 + column) squareElement.classList.add('in-check');
      if (piece) {
        const pieceElement = document.createElement('span');
        pieceElement.className = `piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`;
        pieceElement.textContent = pieceSymbols[`${piece.color}${piece.type}`];
        pieceElement.draggable = Boolean(state.game && state.game.status === 'active' && piece.color === state.color);
        pieceElement.dataset.from = square;
        squareElement.append(pieceElement);
      }
      if (row === 7 || row === 0) {
        const coordinate = document.createElement('span');
        coordinate.className = 'square-coordinate';
        coordinate.textContent = square[0];
        squareElement.append(coordinate);
      }
      element.append(squareElement);
    }
  }
};

const legalTargets = (chess, from) => chess.moves({ square: from, verbose: true }).map((move) => move.to);

const renderLiveBoard = () => {
  if (!state.game) return;
  const chess = gameChess();
  renderBoard($('#board'), chess, {
    orientation: state.flipped ? (state.color === 'w' ? 'b' : 'w') : (state.color || 'w'),
    selected: state.selected,
    legalTargets: state.selected ? legalTargets(chess, state.selected) : [],
    lastMove: state.game.history.at(-1) ? [state.game.history.at(-1).from, state.game.history.at(-1).to] : null
  });
  renderGameDetails(chess);
};

const renderGameDetails = (chess) => {
  const game = state.game;
  if (!game) return;
  const color = state.color || 'w';
  const opponent = color === 'w' ? 'b' : 'w';
  const own = game.players[color];
  const other = game.players[opponent];
  $('#own-name').textContent = own?.name || state.name || 'You';
  $('#opponent-name').textContent = other?.name || 'Waiting for opponent';
  $('#own-avatar').textContent = (own?.name || state.name || 'G').slice(0, 1).toUpperCase();
  $('#opponent-avatar').textContent = (other?.name || '?').slice(0, 1).toUpperCase();
  $('#own-material').textContent = materialInfo(game.history || [], color);
  $('#opponent-material').textContent = materialInfo(game.history || [], opponent);
  const clocks = currentClocks();
  $('#own-clock').textContent = formatClock(clocks[color]);
  $('#opponent-clock').textContent = formatClock(clocks[opponent]);
  $('#own-clock').classList.toggle('active-clock', game.status === 'active' && game.turn === color);
  $('#opponent-clock').classList.toggle('active-clock', game.status === 'active' && game.turn === opponent);
  const status = $('#game-status');
  const substatus = $('#game-substatus');
  if (game.status === 'waiting') {
    status.textContent = 'Waiting for a friend';
    substatus.textContent = 'Share the invite link to start playing.';
  } else if (game.status === 'finished') {
    const won = (game.result === '1-0' && color === 'w') || (game.result === '0-1' && color === 'b');
    status.textContent = game.result === '1/2-1/2' ? 'Game drawn' : (won ? 'You won' : 'Game over');
    substatus.textContent = game.reason === 'checkmate' ? 'Checkmate.' : (game.reason === 'resignation' ? 'A player resigned.' : (game.reason === 'timeout' ? 'Time ran out.' : 'Thanks for playing.'));
  } else if (game.inCheck && game.turn === color) {
    status.textContent = 'You are in check';
    substatus.textContent = 'Find a safe square for your king.';
  } else {
    status.textContent = game.turn === color ? 'Your move' : 'Opponent’s turn';
    substatus.textContent = game.turn === color ? 'Make it count.' : 'Take a moment to plan.';
  }
  $('#game-mode-label').textContent = game.timeControl?.label || 'LIVE GAME';
  $('#game-actions').hidden = game.status !== 'active';
  $('#analyze-game').hidden = game.status !== 'finished';
  $('#rematch').hidden = game.status !== 'finished';
  $('#back-lobby').hidden = game.status !== 'finished';
  $('#draw-notice').hidden = !game.drawOffer || game.drawOffer === color || game.status !== 'active';
  const signature = `${game.id}:${game.history?.length || 0}`;
  if (signature !== state.renderedMoves) {
    state.renderedMoves = signature;
    renderMoveList(game.history || []);
  }
};

const renderMoveList = (history) => {
  const list = $('#move-list');
  list.replaceChildren();
  for (let index = 0; index < history.length; index += 2) {
    const row = document.createElement('li');
    row.className = 'move-row';
    const number = document.createElement('span');
    number.className = 'move-number';
    number.textContent = `${Math.floor(index / 2) + 1}.`;
    const white = document.createElement('span');
    white.textContent = history[index]?.san || '';
    const black = document.createElement('span');
    black.textContent = history[index + 1]?.san || '';
    row.append(number, white, black);
    list.append(row);
  }
  list.scrollTop = list.scrollHeight;
};

const showGame = () => {
  $('#lobby-layout').hidden = true;
  $('#game-layout').hidden = false;
  setView('play');
  renderLiveBoard();
};

const loadGame = (game, color) => {
  if (!game) return;
  const priorGame = state.game;
  if (priorGame && priorGame.id !== game.id) {
    state.premove = null;
    state.selected = null;
  }
  const priorPly = state.lastPly;
  const priorTurn = priorGame?.turn;
  const nextPly = game.history?.length || 0;
  state.game = game;
  if (color) state.color = color;
  state.clockReceivedAt = Date.now();
  state.lastPly = nextPly;
  if (priorGame?.id === game.id && nextPly > priorPly) {
    const latest = game.history[nextPly - 1];
    playSound(game.inCheck ? 'check' : (latest?.captured ? 'capture' : 'move'));
  }
  showGame();
  if (state.premove && priorTurn && priorTurn !== state.color && game.turn === state.color) {
    const premove = state.premove;
    state.premove = null;
    setTimeout(() => submitMove(premove.from, premove.to, premove.promotion, true), 0);
  }
};

const updateConnection = (text, online) => {
  $('#connection-label').textContent = text;
  $('.online-dot').style.background = online ? '#82c95b' : '#dc716e';
};

const requestPromotion = (from, to, premove = false) => {
  state.pendingPromotion = { from, to, premove };
  const options = $('#promotion-options');
  options.replaceChildren();
  const color = state.color || 'w';
  for (const type of ['q', 'r', 'b', 'n']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = pieceSymbols[`${color}${type}`];
    button.setAttribute('aria-label', ({ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' })[type]);
    button.addEventListener('click', () => {
      const pending = state.pendingPromotion;
      $('#promotion-overlay').hidden = true;
      state.pendingPromotion = null;
      if (pending?.premove) state.premove = { from: pending.from, to: pending.to, promotion: type };
      else submitMove(pending.from, pending.to, type);
    });
    options.append(button);
  }
  $('#promotion-overlay').hidden = false;
};

const submitMove = (from, to, promotion = 'q', fromPremove = false) => {
  if (!state.game || state.game.status !== 'active') return;
  const chess = gameChess();
  if (chess.turn() !== state.color) {
    if (!fromPremove) state.premove = { from, to, promotion };
    showToast('Premove queued. It will play if the move is legal.');
    state.selected = null;
    renderLiveBoard();
    return;
  }
  try {
    const move = chess.move({ from, to, promotion });
    if (!move) throw new Error('Illegal move');
    socket.emit('game:move', { gameId: state.game.id, from, to, promotion });
    state.selected = null;
    renderBoard($('#board'), chess, {
      orientation: state.flipped ? (state.color === 'w' ? 'b' : 'w') : (state.color || 'w'),
      lastMove: [from, to]
    });
  } catch {
    if (fromPremove) showToast('Premove was no longer legal.');
    state.selected = null;
    renderLiveBoard();
  }
};

const handleSquare = (square) => {
  if (!state.game || state.game.status !== 'active') return;
  const chess = gameChess();
  const piece = chess.get(square);
  if (!state.selected) {
    if (piece?.color === state.color) {
      state.selected = square;
      renderLiveBoard();
    }
    return;
  }
  if (square === state.selected) {
    state.selected = null;
    renderLiveBoard();
    return;
  }
  if (piece?.color === state.color) {
    state.selected = square;
    renderLiveBoard();
    return;
  }

  const from = state.selected;
  const turnIsOurs = chess.turn() === state.color;
  const possible = turnIsOurs ? chess.moves({ square: from, verbose: true }).filter((move) => move.to === square) : [];
  const isPromotion = possible.some((move) => move.promotion);
  if (isPromotion) return requestPromotion(from, square);
  if (!turnIsOurs) {
    const fromPiece = chess.get(from);
    const reachesBackRank = fromPiece?.type === 'p' && (square[1] === '1' || square[1] === '8');
    if (reachesBackRank) return requestPromotion(from, square, true);
    return submitMove(from, square, 'q');
  }
  if (possible.length > 0) return submitMove(from, square, 'q');
  state.selected = null;
  renderLiveBoard();
};

const handleDrop = (event) => {
  const square = event.target.closest('.square')?.dataset.square;
  const from = event.dataTransfer?.getData('text/plain') || state.selected;
  if (!square || !from) return;
  state.selected = from;
  const chess = gameChess();
  const promotions = chess.moves({ square: from, verbose: true }).filter((move) => move.to === square && move.promotion);
  if (promotions.length) requestPromotion(from, square);
  else handleSquare(square);
};

const showQueue = (visible) => {
  state.queueing = visible;
  $('#queue-notice').hidden = !visible;
  $$('.time-card').forEach((button) => { button.disabled = visible; });
  $$('.time-card').forEach((button) => { button.style.opacity = visible ? '.55' : ''; });
};

const beginAnalysis = (pgn) => {
  if (!pgn?.trim()) return showToast('Paste a PGN game to analyze.');
  state.analysisController?.cancel();
  const runId = ++state.analysisRunId;
  const controller = new StockfishWorkerController();
  state.analysisController = controller;
  const depths = { fast: 8, balanced: 12, deep: 14 };
  const depth = depths[$('#analysis-strength').value] || depths.balanced;
  $('#pgn-input').value = pgn;
  $('#analysis-empty').hidden = false;
  $('#analysis-results').hidden = true;
  $('#accuracy-cards').hidden = true;
  $('#analysis-progress-label').textContent = 'Starting Stockfish on your device…';
  $('#analysis-progress').style.width = '0%';
  $('#cancel-analysis').hidden = false;
  state.review = null;
  setView('analysis');
  analyzePgnLocally(pgn, {
    Chess,
    controller,
    depth,
    onProgress({ ply, total, stage, depth: searchedDepth }) {
      if (runId !== state.analysisRunId) return;
      const fraction = stage === 'done' ? ply : ply - 1 + (stage === 'played' ? 0.75 : 0.35);
      const percent = total ? Math.min(99, Math.floor((fraction / total) * 100)) : 0;
      $('#analysis-progress').style.width = `${percent}%`;
      $('#analysis-progress-label').textContent = `Local analysis · move ${ply} of ${total}${searchedDepth ? ` · depth ${searchedDepth}` : ''}`;
    }
  }).then((result) => {
    if (runId === state.analysisRunId) completeAnalysis(result);
  }).catch((error) => {
    if (runId !== state.analysisRunId || error instanceof AnalysisCancelledError) return;
    $('#analysis-progress-label').textContent = 'Analysis could not be completed.';
    showToast(error.message);
  }).finally(() => {
    if (runId !== state.analysisRunId) return;
    controller.terminate();
    state.analysisController = null;
    $('#cancel-analysis').hidden = true;
  });
};

const cancelAnalysis = () => {
  if (!state.analysisController) return;
  state.analysisRunId += 1;
  state.analysisController.cancel();
  state.analysisController = null;
  $('#cancel-analysis').hidden = true;
  $('#analysis-progress-label').textContent = 'Analysis cancelled.';
};

const evaluationText = (evaluation) => {
  if (!evaluation) return '0.0';
  if (evaluation.mate !== null) return `M${evaluation.mate > 0 ? '+' : ''}${evaluation.mate}`;
  const pawns = evaluation.cp / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
};

const setEvaluationBar = (evaluation) => {
  const score = evaluation?.cp || 0;
  const whiteShare = Math.max(5, Math.min(95, 50 + 45 * Math.tanh(score / 500)));
  const bar = $('#review-eval-bar');
  bar.querySelector('span').style.inset = `0 0 ${whiteShare}%`;
  $('#review-eval-label').textContent = evaluationText(evaluation);
  $('#review-eval-label').style.color = whiteShare < 49 ? '#f2f4ef' : '#252b27';
};

const renderReview = () => {
  if (!state.review) return;
  const { moves, evaluations } = state.review;
  const count = Math.max(0, Math.min(state.reviewIndex, moves.length));
  const chess = new Chess();
  for (let index = 0; index < count; index += 1) {
    const uci = moves[index].uci;
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
  }
  renderBoard($('#review-board'), chess, {
    orientation: 'w',
    lastMove: count > 0 ? [moves[count - 1].uci.slice(0, 2), moves[count - 1].uci.slice(2, 4)] : null
  });
  const evaluatedPosition = evaluations[count] || evaluations.at(-1);
  setEvaluationBar(evaluatedPosition);
  createArrow($('#review-arrows'), count < moves.length ? moves[count].bestMove : null, 'w');
  $('#review-position').textContent = count === 0 ? 'Start' : `${Math.ceil(count / 2)}${count % 2 ? '…' : '.'}`;
  $$('#review-move-list .review-move').forEach((row) => row.classList.toggle('current', Number(row.dataset.ply) === count));
};

const fillReviewMoves = (moves) => {
  const list = $('#review-move-list');
  list.replaceChildren();
  moves.forEach((move) => {
    const row = document.createElement('li');
    row.className = 'review-move';
    row.dataset.ply = String(move.ply);
    const number = document.createElement('span');
    number.className = 'move-number';
    number.textContent = move.color === 'w' ? `${Math.ceil(move.ply / 2)}.` : '';
    const san = document.createElement('span');
    san.textContent = move.san;
    const classification = document.createElement('span');
    classification.className = `move-classification classification-${move.classification}`;
    classification.textContent = move.classification;
    row.append(number, san, classification);
    row.addEventListener('click', () => {
      state.reviewIndex = move.ply;
      renderReview();
    });
    list.append(row);
  });
};

const completeAnalysis = (result) => {
  state.review = result;
  state.reviewIndex = 0;
  $('#analysis-results').hidden = false;
  $('#analysis-empty').hidden = true;
  $('#accuracy-cards').hidden = false;
  $('#white-accuracy').textContent = `${result.accuracy.white}%`;
  $('#black-accuracy').textContent = `${result.accuracy.black}%`;
  $('#analysis-progress').style.width = '100%';
  $('#analysis-progress-label').textContent = `${result.moves.length} moves reviewed`;
  fillReviewMoves(result.moves);
  renderReview();
};

const downloadPgn = (pgn, name = 'schach-game.pgn') => {
  const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
};

const setTheme = (theme) => {
  document.documentElement.dataset.boardTheme = theme;
  localStorage.setItem('schach-board-theme', theme);
};

for (const button of $$('.nav-link')) button.addEventListener('click', () => setView(button.dataset.view));
$$('.time-card').forEach((button) => button.addEventListener('click', () => {
  setName(playerName());
  showQueue(true);
  socket.emit('game:queue', { timeControl: button.dataset.control, name: playerName() });
}));
$('#cancel-queue').addEventListener('click', () => {
  socket.emit('game:queue:leave');
  showQueue(false);
});
$('#create-room').addEventListener('click', () => {
  setName(playerName());
  socket.emit('room:create', { timeControl: '3+2', name: playerName() });
});
$('#join-room').addEventListener('click', () => {
  const code = $('#invite-code').value.trim();
  if (!code) return showToast('Enter an invite code.');
  setName(playerName());
  socket.emit('room:join', { gameId: code, name: playerName() });
});
$('#invite-code').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('#join-room').click();
});
$('#player-name').addEventListener('change', (event) => setName(event.target.value));
$('#settings-name').addEventListener('change', (event) => setName(event.target.value));
$('#board-theme').addEventListener('change', (event) => setTheme(event.target.value));
$('#flip-board').addEventListener('click', () => {
  state.flipped = !state.flipped;
  renderLiveBoard();
});
$('#offer-draw').addEventListener('click', () => socket.emit('game:draw:offer'));
$('#accept-draw').addEventListener('click', () => socket.emit('game:draw:respond', { accept: true }));
$('#decline-draw').addEventListener('click', () => socket.emit('game:draw:respond', { accept: false }));
$('#resign').addEventListener('click', () => {
  if (window.confirm('Resign this game?')) socket.emit('game:resign');
});
$('#rematch').addEventListener('click', () => socket.emit('game:rematch'));
$('#back-lobby').addEventListener('click', () => {
  $('#game-layout').hidden = true;
  $('#lobby-layout').hidden = false;
  state.game = null;
  setView('play');
});
$('#export-pgn').addEventListener('click', () => socket.emit('game:pgn:request'));
$('#analyze-game').addEventListener('click', () => {
  if (state.game?.pgn) beginAnalysis(state.game.pgn);
  else showToast('This game has no moves to analyze yet.');
});
$('#start-analysis').addEventListener('click', () => beginAnalysis($('#pgn-input').value));
$('#cancel-analysis').addEventListener('click', cancelAnalysis);
$('#new-analysis').addEventListener('click', () => {
  cancelAnalysis();
  state.review = null;
  $('#analysis-results').hidden = true;
  $('#analysis-empty').hidden = false;
});
$('#review-first').addEventListener('click', () => { state.reviewIndex = 0; renderReview(); });
$('#review-next').addEventListener('click', () => { state.reviewIndex = Math.min(state.review?.moves.length || 0, state.reviewIndex + 1); renderReview(); });
$('#review-last').addEventListener('click', () => { state.reviewIndex = state.review?.moves.length || 0; renderReview(); });
$('#cancel-promotion').addEventListener('click', () => {
  $('#promotion-overlay').hidden = true;
  state.pendingPromotion = null;
});
$('#board').addEventListener('click', (event) => {
  const square = event.target.closest('.square')?.dataset.square;
  if (square) handleSquare(square);
});
$('#board').addEventListener('dragstart', (event) => {
  const piece = event.target.closest('.piece');
  if (!piece) return event.preventDefault();
  state.selected = piece.dataset.from;
  event.dataTransfer.setData('text/plain', piece.dataset.from);
  event.dataTransfer.effectAllowed = 'move';
});
$('#board').addEventListener('dragover', (event) => {
  if (event.target.closest('.square')) event.preventDefault();
});
$('#board').addEventListener('drop', (event) => {
  if (event.target.closest('.square')) {
    event.preventDefault();
    handleDrop(event);
  }
});
$('#review-prev').addEventListener('click', () => { state.reviewIndex = Math.max(0, state.reviewIndex - 1); renderReview(); });
document.addEventListener('keydown', (event) => {
  if (viewName() !== 'analysis' || !state.review) return;
  if (event.key === 'ArrowLeft') {
    state.reviewIndex = Math.max(0, state.reviewIndex - 1);
    renderReview();
  } else if (event.key === 'ArrowRight') {
    state.reviewIndex = Math.min(state.review.moves.length, state.reviewIndex + 1);
    renderReview();
  }
});

socket.on('connect', () => {
  updateConnection('Online', true);
  const roomId = new URLSearchParams(location.search).get('room');
  if (state.token) {
    state.pendingRoom = roomId;
    socket.emit('session:resume', { token: state.token });
  } else if (roomId && !state.autoJoinedRoom) {
    state.autoJoinedRoom = true;
    socket.emit('room:join', { gameId: roomId, name: playerName() });
  }
});
socket.on('disconnect', () => updateConnection('Reconnecting…', false));
socket.on('connect_error', () => updateConnection('Connection issue', false));
socket.on('session:ready', ({ token, game, color, queued }) => {
  if (token) {
    state.token = token;
    localStorage.setItem('schach-session', token);
  }
  if (color) state.color = color;
  if (game) loadGame(game, color);
  if (queued) showQueue(true);
  const roomId = state.pendingRoom;
  if (roomId) {
    state.pendingRoom = null;
    if (game?.status === 'active') {
      showToast('Finish your active game before joining another room.');
    } else if (game?.id !== roomId) {
      state.autoJoinedRoom = true;
      socket.emit('room:join', { gameId: roomId, name: playerName() });
    }
  }
});
socket.on('session:expired', ({ message }) => {
  localStorage.removeItem('schach-session');
  state.token = null;
  showToast(message);
  const roomId = new URLSearchParams(location.search).get('room');
  if (roomId && !state.autoJoinedRoom) {
    state.autoJoinedRoom = true;
    socket.emit('room:join', { gameId: roomId, name: playerName() });
  }
});
socket.on('queue:status', ({ status }) => showQueue(status === 'searching'));
socket.on('match:found', ({ game }) => {
  showQueue(false);
  loadGame(game, state.color || null);
  showToast('Opponent found. Good luck!');
});
socket.on('room:created', async ({ gameId, inviteUrl }) => {
  $('#lobby-layout').hidden = true;
  $('#game-layout').hidden = false;
  state.color = 'w';
  const shareUrl = new URL(inviteUrl, location.origin).href;
  try {
    await navigator.clipboard.writeText(shareUrl);
    showToast(`Invite link copied. Room ${gameId} is ready.`);
  } catch {
    window.prompt('Share this invite link:', shareUrl);
  }
});
socket.on('game:update', ({ game }) => loadGame(game, state.color));
socket.on('game:error', ({ message }) => {
  showQueue(false);
  showToast(message);
});
socket.on('game:over', ({ result, pgn, game }) => {
  if (game) state.game = game;
  if (pgn) state.completedPgn = pgn;
  playSound('gameover');
  if (state.game) renderLiveBoard();
  showToast(result === '1/2-1/2' ? 'Game drawn.' : `Game finished: ${result}`);
});
socket.on('draw:offered', ({ color }) => {
  state.drawOfferFrom = color;
  if (state.game) state.game.drawOffer = color;
  if (state.game) renderGameDetails(gameChess());
  if (color !== state.color) showToast('Your opponent offered a draw.');
});
socket.on('draw:declined', () => {
  state.drawOfferFrom = null;
  if (state.game) state.game.drawOffer = null;
  if (state.game) renderGameDetails(gameChess());
  showToast('Draw offer declined.');
});
socket.on('rematch:offered', ({ color }) => showToast(color === state.color ? 'Rematch requested. Waiting for your opponent…' : 'Your opponent wants a rematch.'));
socket.on('rematch:started', ({ game }) => {
  state.color = state.color === 'w' ? 'b' : 'w';
  loadGame(game, state.color);
  showToast('Rematch started!');
});
socket.on('game:pgn', ({ pgn }) => {
  downloadPgn(pgn);
});
setInterval(() => {
  if (state.game?.status === 'active') renderGameDetails(gameChess());
}, 250);
$('#board-theme').value = localStorage.getItem('schach-board-theme') || 'classic';
setTheme($('#board-theme').value);
const storedStrength = localStorage.getItem('schach-analysis-strength');
$('#analysis-strength').value = ['fast', 'balanced', 'deep'].includes(storedStrength) ? storedStrength : 'balanced';
$('#analysis-strength').addEventListener('change', (event) => localStorage.setItem('schach-analysis-strength', event.target.value));
$('#sound-toggle').checked = localStorage.getItem('schach-sound') !== 'off';
$('#sound-toggle').addEventListener('change', (event) => localStorage.setItem('schach-sound', event.target.checked ? 'on' : 'off'));
setName(state.name);

const roomFromUrl = new URLSearchParams(location.search).get('room');
if (roomFromUrl) $('#invite-code').value = roomFromUrl;
if (!roomFromUrl) renderBoard($('#board'), new Chess());
