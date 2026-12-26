import { pieceDataUri, pieceNameDe, pieceNameEn } from './pieces.js';
import { getLang } from './i18n.js';

const FILES = 'abcdefgh';

export class ChessBoard {
  constructor(wrapper, {
    orientation = 'w',
    interactive = true,
    onMove = () => {},
    onPremove = () => {},
    onCancelPremove = () => {},
    canDragPiece = () => true,
    isMyTurn = () => true,
    getColor = () => 'w',
    premovesEnabled = () => true,
    autoQueenPremove = () => true,
    getPremoveTargets = () => [],
    hasPremoves = () => false
  } = {}) {
    this.wrapper = wrapper;
    this.orientation = orientation === 'b' ? 'b' : 'w';
    this.interactive = interactive;
    this.onMove = onMove;
    this.onPremove = onPremove;
    this.onCancelPremove = onCancelPremove;
    this.canDragPiece = canDragPiece;
    this.isMyTurn = isMyTurn;
    this.getColor = getColor;
    this.premovesEnabled = premovesEnabled;
    this.autoQueenPremove = autoQueenPremove;
    this.getPremoveTargets = getPremoveTargets;
    this.hasPremoves = hasPremoves;

    this.boardEl = document.createElement('div');
    this.boardEl.className = 'chess-board';
    this.boardEl.setAttribute('role', 'grid');

    this.svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svgEl.setAttribute('class', 'board-arrows');
    this.svgEl.setAttribute('viewBox', '0 0 100 100');
    this.svgEl.setAttribute('aria-hidden', 'true');

    this.promoEl = document.createElement('div');
    this.promoEl.className = 'inline-promotion';
    this.promoEl.hidden = true;

    this.wrapper.replaceChildren(this.boardEl, this.svgEl, this.promoEl);

    this.chess = null;
    this.projectedBoard = null;
    this.premoveQueue = [];
    this.selected = null;
    this.lastMove = null;
    this.premove = null;
    this.reviewBadge = null; // { square, symbol, color, title }
    this.hintSquare = null;
    this.engineArrows = []; // [{ from, to, color }]
    this.userArrows = new Map(); // "e2-e4" -> { from, to }
    this.userMarks = new Set(); // "e4"

    this.dragState = null;
    this.rightDragStart = null;
    this.suppressNextClick = false;
    this.ghostEl = null;
    this.prevPieceMap = null;
    this.prevOrientation = this.orientation;
    this.skipNextAnimation = false;

    this.bindEvents();
  }

  pieceAt(square) {
    if (!square) return null;
    if (this.projectedBoard) {
      return this.projectedBoard.get(square) || null;
    }
    return this.chess ? (this.chess.get(square) || null) : null;
  }

  bindEvents() {
    this.boardEl.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });

    this.boardEl.addEventListener('pointerdown', (event) => this.handlePointerDown(event));
    window.addEventListener('pointermove', (event) => this.handlePointerMove(event));
    window.addEventListener('pointerup', (event) => this.handlePointerUp(event));
    window.addEventListener('pointercancel', (event) => this.handlePointerCancel(event));
    this.boardEl.addEventListener('click', (event) => this.handleClick(event));
  }

  squareFromEvent(event) {
    const el = document.elementFromPoint(event.clientX, event.clientY);
    return el?.closest?.('.square')?.dataset?.square || null;
  }

  squareCoords(square) {
    const file = FILES.indexOf(square[0]);
    const rank = Number(square[1]) - 1;
    const col = this.orientation === 'b' ? 7 - file : file;
    const row = this.orientation === 'b' ? rank : 7 - rank;
    return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5, col, row };
  }

  setOrientation(orientation) {
    this.orientation = orientation === 'b' ? 'b' : 'w';
    if (this.chess) this.render(this.chess, this.lastOptions || {});
  }

  flip() {
    this.setOrientation(this.orientation === 'w' ? 'b' : 'w');
  }

  clearDrawings() {
    this.userArrows.clear();
    this.userMarks.clear();
    this.drawArrows();
    this.applyMarkClasses();
  }

  setEngineArrows(arrows) {
    this.engineArrows = Array.isArray(arrows) ? arrows.filter((a) => a?.from && a?.to) : [];
    this.drawArrows();
  }

  hidePromotion() {
    this.promoEl.hidden = true;
    this.promoEl.replaceChildren();
  }

  showInlinePromotion(from, to, color, isPremove = false) {
    const { col } = this.squareCoords(to);
    const isTop = (color === 'w' && this.orientation === 'w') || (color === 'b' && this.orientation === 'b');
    this.promoEl.replaceChildren();
    this.promoEl.style.left = `${col * 12.5}%`;
    this.promoEl.style.top = isTop ? '0' : 'auto';
    this.promoEl.style.bottom = isTop ? 'auto' : '0';

    const order = isTop ? ['q', 'r', 'b', 'n'] : ['n', 'b', 'r', 'q'];
    for (const type of order) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inline-promo-btn';
      btn.setAttribute('aria-label', getLang() === 'en' ? pieceNameEn(type) : pieceNameDe(type));
      const img = document.createElement('img');
      img.src = pieceDataUri(`${color}${type}`);
      img.alt = btn.getAttribute('aria-label');
      img.draggable = false;
      btn.append(img);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hidePromotion();
        if (isPremove) this.onPremove({ from, to, promotion: type });
        else this.onMove({ from, to, promotion: type });
      });
      this.promoEl.append(btn);
    }
    this.promoEl.hidden = false;
  }

  isOwnCastlingRookClick(from, to) {
    const myColor = this.getColor();
    const fromPiece = this.pieceAt(from);
    const toPiece = this.pieceAt(to);
    if (!fromPiece || !toPiece) return false;
    if (fromPiece.color !== myColor || fromPiece.type !== 'k') return false;
    if (toPiece.color !== myColor || toPiece.type !== 'r') return false;
    if (myColor === 'w' && from === 'e1' && (to === 'h1' || to === 'a1')) return true;
    if (myColor === 'b' && from === 'e8' && (to === 'h8' || to === 'a8')) return true;
    return false;
  }

  handlePointerDown(event) {
    if (!this.chess) return;
    if (!this.promoEl.hidden && !event.target.closest('.inline-promotion')) {
      this.hidePromotion();
    }

    const square = event.target.closest('.square')?.dataset?.square;
    if (!square) return;

    // Right click: cancels active premove queue immediately, or starts arrow/red mark
    if (event.button === 2) {
      this.rightDragStart = square;
      return;
    }

    if (event.button !== 0) return;

    // Clear drawings on left-click
    if (this.userArrows.size > 0 || this.userMarks.size > 0) {
      this.clearDrawings();
    }

    if (!this.interactive) return;

    const piece = this.pieceAt(square);
    if (!piece || !this.canDragPiece(piece, square)) return;
    if (!this.isMyTurn() && !this.premovesEnabled()) return;

    this.dragState = {
      from: square,
      piece,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      pointerId: event.pointerId
    };
  }

  handlePointerMove(event) {
    if (!this.dragState || event.pointerId !== this.dragState.pointerId) return;
    const dx = event.clientX - this.dragState.startX;
    const dy = event.clientY - this.dragState.startY;
    if (!this.dragState.moved && Math.hypot(dx, dy) < 6) return;

    if (!this.dragState.moved) {
      this.dragState.moved = true;
      this.selected = this.dragState.from;
      this.render(this.chess, this.lastOptions || {});
      const sourceSquare = this.boardEl.querySelector(`[data-square="${this.dragState.from}"] .piece-img`);
      if (sourceSquare) sourceSquare.classList.add('dragging-origin');

      this.ghostEl = document.createElement('img');
      this.ghostEl.className = 'drag-ghost';
      this.ghostEl.src = pieceDataUri(`${this.dragState.piece.color}${this.dragState.piece.type}`);
      const sqRect = this.boardEl.getBoundingClientRect();
      const sqSize = sqRect.width / 8;
      this.ghostEl.style.width = `${sqSize * 1.12}px`;
      this.ghostEl.style.height = `${sqSize * 1.12}px`;
      document.body.append(this.ghostEl);
    }

    if (this.ghostEl) {
      this.ghostEl.style.left = `${event.clientX}px`;
      this.ghostEl.style.top = `${event.clientY}px`;
    }
  }

  handlePointerCancel(event) {
    if (!this.dragState || event.pointerId !== this.dragState.pointerId) return;
    this.dragState = null;
    if (this.ghostEl) {
      this.ghostEl.remove();
      this.ghostEl = null;
    }
    if (this.chess) {
      this.skipNextAnimation = true;
      this.render(this.chess, this.lastOptions || {});
    }
  }

  handlePointerUp(event) {
    // Handle right-click release (instant premove cancel or arrow/mark)
    if (this.rightDragStart) {
      const start = this.rightDragStart;
      this.rightDragStart = null;
      const end = this.squareFromEvent(event) || start;
      if (start === end) {
        if (this.hasPremoves() || this.premoveQueue.length > 0 || this.premove) {
          this.selected = null;
          this.onCancelPremove();
          return;
        }
        if (this.userMarks.has(end)) this.userMarks.delete(end);
        else this.userMarks.add(end);
        this.applyMarkClasses();
      } else {
        const key = `${start}-${end}`;
        if (this.userArrows.has(key)) this.userArrows.delete(key);
        else this.userArrows.set(key, { from: start, to: end, color: '#f59e0b' });
        this.drawArrows();
      }
      return;
    }

    if (!this.dragState || event.pointerId !== this.dragState.pointerId) return;
    const { from, moved } = this.dragState;
    this.dragState = null;

    if (this.ghostEl) {
      this.ghostEl.remove();
      this.ghostEl = null;
    }

    if (!moved) return;
    this.suppressClickUntil = Date.now() + 300;

    const target = this.squareFromEvent(event);
    if (!target || target === from) {
      this.skipNextAnimation = true;
      this.render(this.chess, this.lastOptions || {});
      return;
    }
    this.skipNextAnimation = true;
    this.attemptMove(from, target);
  }

  handleClick(event) {
    if (this.suppressClickUntil && Date.now() < this.suppressClickUntil) return;
    if (!this.interactive || !this.chess) return;
    if (!this.promoEl.hidden) return;
    const square = event.target.closest('.square')?.dataset?.square;
    if (!square) return;

    const piece = this.pieceAt(square);
    const turnNow = this.isMyTurn();

    if (!this.selected) {
      if (piece && this.canDragPiece(piece, square) && (turnNow || this.premovesEnabled())) {
        this.selected = square;
        this.render(this.chess, this.lastOptions || {});
        return;
      }
      // Tap on empty/opponent square when premoves exist cancels the whole queue
      if (!turnNow && this.hasPremoves()) {
        this.selected = null;
        this.onCancelPremove();
      }
      return;
    }

    if (square === this.selected) {
      this.selected = null;
      this.render(this.chess, this.lastOptions || {});
      return;
    }

    // Castling by clicking own rook while king is selected (own turn or premove)
    if (this.isOwnCastlingRookClick(this.selected, square)) {
      if (turnNow) {
        const castleTarget = { h1: 'g1', a1: 'c1', h8: 'g8', a8: 'c8' }[square];
        const canCastle = castleTarget && this.chess.moves({ square: this.selected, verbose: true }).some((m) => m.to === castleTarget);
        if (canCastle) {
          const from = this.selected;
          this.attemptMove(from, square);
          return;
        }
      } else if (this.premovesEnabled()) {
        const from = this.selected;
        this.attemptMove(from, square);
        return;
      }
    }

    if (piece && this.canDragPiece(piece, square)) {
      this.selected = square;
      this.render(this.chess, this.lastOptions || {});
      return;
    }

    const from = this.selected;
    this.attemptMove(from, square);
  }

  attemptMove(from, to) {
    if (!this.chess) return;
    const turnNow = this.isMyTurn();
    const fromPiece = this.pieceAt(from);
    if (!fromPiece) {
      this.selected = null;
      this.render(this.chess, this.lastOptions || {});
      return;
    }

    if (!turnNow) {
      if (!this.premovesEnabled()) {
        this.selected = null;
        this.render(this.chess, this.lastOptions || {});
        return;
      }
      const allowedTargets = this.getPremoveTargets(from) || [];
      this.selected = null;
      if (!allowedTargets.includes(to)) {
        // Clicking/dropping on an unreachable empty square clears existing premoves
        if (!this.pieceAt(to) && this.hasPremoves()) {
          this.onCancelPremove();
        } else {
          this.render(this.chess, this.lastOptions || {});
        }
        return;
      }
      const reachesBackRank = fromPiece.type === 'p' && (to[1] === '1' || to[1] === '8');
      if (reachesBackRank && !this.autoQueenPremove()) {
        this.showInlinePromotion(from, to, this.getColor(), true);
        return;
      }
      this.onPremove({ from, to, promotion: 'q' });
      return;
    }

    const targetTo = this.isOwnCastlingRookClick(from, to)
      ? ({ h1: 'g1', a1: 'c1', h8: 'g8', a8: 'c8' }[to] || to)
      : to;
    const legal = this.chess.moves({ square: from, verbose: true }).filter((m) => m.to === targetTo);
    if (legal.length === 0) {
      this.selected = null;
      this.render(this.chess, this.lastOptions || {});
      return;
    }

    this.selected = null;
    if (legal.some((m) => m.promotion)) {
      this.showInlinePromotion(from, targetTo, fromPiece.color, false);
      return;
    }
    this.onMove({ from, to: targetTo, promotion: 'q' });
  }

  applyMarkClasses() {
    this.boardEl.querySelectorAll('.square').forEach((sqEl) => {
      sqEl.classList.toggle('mark-red', this.userMarks.has(sqEl.dataset.square));
    });
  }

  drawArrows() {
    this.svgEl.replaceChildren();
    const allArrows = [
      ...this.engineArrows.map((a) => ({ from: a.from, to: a.to, color: a.color || '#81b64c', opacity: a.opacity ?? 0.88 })),
      ...[...this.userArrows.values()].map((a) => ({ from: a.from, to: a.to, color: a.color || '#ffaa00', opacity: 0.85 }))
    ];
    if (allArrows.length === 0) return;

    const ns = 'http://www.w3.org/2000/svg';
    const defs = document.createElementNS(ns, 'defs');
    const filter = document.createElementNS(ns, 'filter');
    filter.setAttribute('id', 'arrow-shadow');
    filter.setAttribute('x', '-15%');
    filter.setAttribute('y', '-15%');
    filter.setAttribute('width', '130%');
    filter.setAttribute('height', '130%');
    const drop = document.createElementNS(ns, 'feDropShadow');
    drop.setAttribute('dx', '0');
    drop.setAttribute('dy', '0.6');
    drop.setAttribute('stdDeviation', '0.6');
    drop.setAttribute('flood-color', '#000');
    drop.setAttribute('flood-opacity', '0.35');
    filter.append(drop);
    defs.append(filter);
    this.svgEl.append(defs);

    const addArrow = (from, to, color, opacity) => {
      const s = this.squareCoords(from);
      const e = this.squareCoords(to);
      const dx = e.x - s.x;
      const dy = e.y - s.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;

      const isKnight = (Math.abs(e.col - s.col) === 1 && Math.abs(e.row - s.row) === 2)
        || (Math.abs(e.col - s.col) === 2 && Math.abs(e.row - s.row) === 1);

      const g = document.createElementNS(ns, 'g');
      g.setAttribute('opacity', String(opacity));
      g.setAttribute('filter', 'url(#arrow-shadow)');

      const headLen = 4.0;
      const headHalf = 2.8;
      const strokeW = 2.2;

      if (isKnight) {
        const elbow = Math.abs(e.col - s.col) === 2
          ? { x: e.x, y: s.y }
          : { x: s.x, y: e.y };
        const ldx = e.x - elbow.x;
        const ldy = e.y - elbow.y;
        const llen = Math.hypot(ldx, ldy) || 1;
        const ux = ldx / llen;
        const uy = ldy / llen;
        const ex = e.x - ux * (headLen - 0.5);
        const ey = e.y - uy * (headLen - 0.5);

        const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        poly.setAttribute('points', `${s.x},${s.y} ${elbow.x},${elbow.y} ${ex},${ey}`);
        poly.setAttribute('fill', 'none');
        poly.setAttribute('stroke', color);
        poly.setAttribute('stroke-width', String(strokeW));
        poly.setAttribute('stroke-linecap', 'round');
        poly.setAttribute('stroke-linejoin', 'round');
        g.append(poly);

        const px = -uy * headHalf;
        const py = ux * headHalf;
        const tip = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        tip.setAttribute('points', `${e.x},${e.y} ${ex + px},${ey + py} ${ex - px},${ey - py}`);
        tip.setAttribute('fill', color);
        g.append(tip);
      } else {
        const ux = dx / len;
        const uy = dy / len;
        const sx = s.x + ux * 1.4;
        const sy = s.y + uy * 1.4;
        const ex = e.x - ux * (headLen - 0.4);
        const ey = e.y - uy * (headLen - 0.4);

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(sx));
        line.setAttribute('y1', String(sy));
        line.setAttribute('x2', String(ex));
        line.setAttribute('y2', String(ey));
        line.setAttribute('stroke', color);
        line.setAttribute('stroke-width', String(strokeW));
        line.setAttribute('stroke-linecap', 'round');
        g.append(line);

        const px = -uy * headHalf;
        const py = ux * headHalf;
        const tip = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        tip.setAttribute('points', `${e.x},${e.y} ${ex + px},${ey + py} ${ex - px},${ey - py}`);
        tip.setAttribute('fill', color);
        g.append(tip);
      }

      this.svgEl.append(g);
    };

    for (const arrow of allArrows) {
      addArrow(arrow.from, arrow.to, arrow.color, arrow.opacity);
    }
  }

  render(chess, options = {}) {
    this.chess = chess;
    this.lastOptions = options;
    if ('orientation' in options && options.orientation) {
      this.orientation = options.orientation === 'b' ? 'b' : 'w';
    }
    this.lastMove = options.lastMove ?? null;
    this.premove = options.premove ?? null;
    this.premoveQueue = Array.isArray(options.premoveQueue) ? options.premoveQueue : (this.premove ? [this.premove] : []);
    this.projectedBoard = options.projectedBoard instanceof Map ? options.projectedBoard : null;
    this.reviewBadge = options.reviewBadge ?? null;
    this.hintSquare = options.hintSquare ?? null;
    if ('engineArrows' in options) {
      this.engineArrows = Array.isArray(options.engineArrows) ? options.engineArrows : [];
    }

    const inCheck = chess.isCheck();
    const checkedTurn = chess.turn();
    const turnNow = this.isMyTurn();

    const legalTargets = this.selected && turnNow
      ? chess.moves({ square: this.selected, verbose: true }).map((m) => m.to)
      : [];
    const premoveTargets = this.selected && !turnNow && this.premovesEnabled()
      ? (this.getPremoveTargets(this.selected) || [])
      : [];

    const premoveCounts = new Map();
    for (const pm of this.premoveQueue) {
      if (pm?.from) premoveCounts.set(pm.from, (premoveCounts.get(pm.from) || 0) + 1);
      if (pm?.to) premoveCounts.set(pm.to, (premoveCounts.get(pm.to) || 0) + 1);
    }

    const rows = this.orientation === 'b' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const cols = this.orientation === 'b' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const lang = getLang();

    const nextPieceMap = new Map();
    const fragment = document.createDocumentFragment();
    for (let rIdx = 0; rIdx < 8; rIdx += 1) {
      const row = rows[rIdx];
      for (let cIdx = 0; cIdx < 8; cIdx += 1) {
        const col = cols[cIdx];
        const sqName = `${FILES[col]}${8 - row}`;
        const realPiece = chess.get(sqName) || null;
        const piece = this.projectedBoard ? (this.projectedBoard.get(sqName) || null) : realPiece;
        if (piece) {
          nextPieceMap.set(sqName, `${piece.color}${piece.type}`);
        }
        const isProjectedMoved = Boolean(
          this.projectedBoard &&
          piece &&
          (!realPiece || realPiece.color !== piece.color || realPiece.type !== piece.type)
        );

        const sq = document.createElement('div');
        sq.className = `square ${(row + col) % 2 ? 'dark' : 'light'}`;
        sq.dataset.square = sqName;
        sq.setAttribute('role', 'gridcell');
        const pieceDesc = piece
          ? ` ${piece.color === 'w' ? (lang === 'en' ? 'white' : 'weiß') : (lang === 'en' ? 'black' : 'schwarz')} ${lang === 'en' ? pieceNameEn(piece.type) : pieceNameDe(piece.type)}`
          : '';
        sq.setAttribute('aria-label', `${sqName}${pieceDesc}`);

        if (this.lastMove && (this.lastMove[0] === sqName || this.lastMove[1] === sqName)) {
          sq.classList.add('last-move');
        }
        if (this.selected === sqName) sq.classList.add('selected');
        if (legalTargets.includes(sqName) && realPiece?.type !== 'k') sq.classList.add('legal');
        if (premoveTargets.includes(sqName)) sq.classList.add('premove-target');
        if (piece) sq.classList.add('has-piece');
        if (inCheck && realPiece?.type === 'k' && realPiece.color === checkedTurn) {
          sq.classList.add('in-check');
        }
        const pmCount = premoveCounts.get(sqName) || 0;
        if (pmCount > 0) {
          sq.classList.add('premove-square');
          if (pmCount > 1) sq.classList.add('premove-stacked');
        }
        if (this.userMarks.has(sqName)) sq.classList.add('mark-red');
        if (this.hintSquare === sqName) sq.classList.add('hint-square');

        if (cIdx === 0) {
          const rankLabel = document.createElement('span');
          rankLabel.className = 'coord coord-rank';
          rankLabel.textContent = sqName[1];
          sq.append(rankLabel);
        }
        if (rIdx === 7) {
          const fileLabel = document.createElement('span');
          fileLabel.className = 'coord coord-file';
          fileLabel.textContent = sqName[0];
          sq.append(fileLabel);
        }

        if (piece) {
          const img = document.createElement('img');
          img.className = isProjectedMoved ? 'piece-img premove-piece' : 'piece-img';
          img.src = pieceDataUri(`${piece.color}${piece.type}`);
          img.alt = '';
          img.draggable = false;
          sq.append(img);
        }

        if (this.reviewBadge && this.reviewBadge.square === sqName) {
          const badge = document.createElement('span');
          badge.className = `review-sq-badge badge-${this.reviewBadge.key || 'best'}`;
          badge.style.backgroundColor = this.reviewBadge.color;
          if (this.reviewBadge.key === 'book') {
            const ns = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(ns, 'svg');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('width', '13');
            svg.setAttribute('height', '13');
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', 'currentColor');
            svg.setAttribute('stroke-width', '2.4');
            svg.setAttribute('stroke-linecap', 'round');
            svg.setAttribute('stroke-linejoin', 'round');
            const p = document.createElementNS(ns, 'path');
            p.setAttribute('d', 'M2 5.5A2.5 2.5 0 0 1 4.5 3H12v18H4.5A2.5 2.5 0 0 1 2 18.5v-13ZM22 5.5A2.5 2.5 0 0 0 19.5 3H12v18h7.5a2.5 2.5 0 0 0 2.5-2.5v-13Z');
            svg.append(p);
            badge.append(svg);
          } else {
            badge.textContent = this.reviewBadge.symbol;
          }
          if (this.reviewBadge.title) badge.title = this.reviewBadge.title;
          sq.append(badge);
        }

        fragment.append(sq);
      }
    }

    const prevMap = this.prevPieceMap;
    const orientationChanged = this.prevOrientation !== this.orientation;
    const shouldAnimate = Boolean(
      prevMap &&
      !orientationChanged &&
      !this.skipNextAnimation &&
      !options.skipAnimation &&
      !this.projectedBoard &&
      this.premoveQueue.length === 0 &&
      !this.dragState?.moved
    );

    this.boardEl.replaceChildren(fragment);
    this.drawArrows();

    if (shouldAnimate) {
      this.animateDiff(prevMap, nextPieceMap);
    }

    this.prevPieceMap = nextPieceMap;
    this.prevOrientation = this.orientation;
    this.skipNextAnimation = false;
  }

  animateDiff(prevMap, nextMap) {
    // Compute disappeared and appeared/replaced squares
    const disappearedByCode = new Map();
    const appeared = [];

    for (const [sq, code] of prevMap.entries()) {
      if (nextMap.get(sq) !== code) {
        if (!disappearedByCode.has(code)) disappearedByCode.set(code, []);
        disappearedByCode.get(code).push(sq);
      }
    }
    for (const [sq, code] of nextMap.entries()) {
      if (prevMap.get(sq) !== code) {
        appeared.push({ sq, code });
      }
    }

    // Only animate normal moves, captures, en passant, promotions, and castling (<= 2 moving pieces)
    if (appeared.length === 0 || appeared.length > 2) return;

    const boardRect = this.boardEl.getBoundingClientRect();
    const sqSize = boardRect.width / 8;
    if (!sqSize || !Number.isFinite(sqSize)) return;

    const movesToAnimate = [];
    const usedFrom = new Set();

    for (const { sq: toSq, code } of appeared) {
      const candidates = (disappearedByCode.get(code) || []).filter((s) => !usedFrom.has(s));
      if (candidates.length === 1) {
        usedFrom.add(candidates[0]);
        movesToAnimate.push({ fromSq: candidates[0], toSq });
      } else if (candidates.length > 1) {
        // Pick nearest matching piece (handles ambiguous rook/knight moves cleanly)
        const toCoord = this.squareCoords(toSq);
        candidates.sort((a, b) => {
          const ac = this.squareCoords(a);
          const bc = this.squareCoords(b);
          return Math.hypot(ac.col - toCoord.col, ac.row - toCoord.row) - Math.hypot(bc.col - toCoord.col, bc.row - toCoord.row);
        });
        usedFrom.add(candidates[0]);
        movesToAnimate.push({ fromSq: candidates[0], toSq });
      } else if (code[1] !== 'p') {
        // Possible pawn promotion: match nearest pawn of same color that disappeared
        const pawnCode = `${code[0]}p`;
        const pawnCands = (disappearedByCode.get(pawnCode) || []).filter((s) => !usedFrom.has(s));
        if (pawnCands.length > 0) {
          usedFrom.add(pawnCands[0]);
          movesToAnimate.push({ fromSq: pawnCands[0], toSq });
        }
      }
    }

    if (movesToAnimate.length === 0) return;

    for (const { fromSq, toSq } of movesToAnimate) {
      const fromCoord = this.squareCoords(fromSq);
      const toCoord = this.squareCoords(toSq);
      const dx = (fromCoord.col - toCoord.col) * sqSize;
      const dy = (fromCoord.row - toCoord.row) * sqSize;
      const img = this.boardEl.querySelector(`[data-square="${toSq}"] .piece-img`);
      if (!img) continue;
      img.classList.add('piece-animating');
      img.style.transition = 'none';
      img.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      // Force layout once so the browser transitions smoothly back to origin
      void img.getBoundingClientRect();
      img.style.transition = 'transform 140ms cubic-bezier(0.22, 0.85, 0.36, 1)';
      img.style.transform = 'translate3d(0, 0, 0)';
      const cleanup = () => {
        img.classList.remove('piece-animating');
        img.style.transition = '';
        img.style.transform = '';
      };
      img.addEventListener('transitionend', cleanup, { once: true });
      setTimeout(cleanup, 190);
    }
  }
}
