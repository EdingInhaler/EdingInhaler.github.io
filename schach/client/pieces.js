// Sculpted Chess.com "Neo"-style SVG chess pieces (unified 100x100 viewBox)
const WHITE_DEFS = `<defs><linearGradient id="wg" x1="15%" y1="10%" x2="88%" y2="90%"><stop offset="0%" stop-color="#ffffff"/><stop offset="56%" stop-color="#f5f3ed"/><stop offset="100%" stop-color="#dfd9cc"/></linearGradient></defs>`;
const BLACK_DEFS = `<defs><linearGradient id="bg" x1="12%" y1="8%" x2="88%" y2="92%"><stop offset="0%" stop-color="#4d4a45"/><stop offset="48%" stop-color="#2c2a27"/><stop offset="100%" stop-color="#1a1917"/></linearGradient><linearGradient id="bs" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="rgba(255,255,255,0.22)"/><stop offset="100%" stop-color="rgba(255,255,255,0)"/></linearGradient></defs>`;

const svg = (defs, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" shape-rendering="geometricPrecision">${defs}${body}</svg>`;

const PIECE_SVGS = {
  // ===== WHITE PIECES =====
  wp: svg(WHITE_DEFS, `
    <g fill="url(#wg)" stroke="#3a3835" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M50 18a12.5 12.5 0 1 0 0 25 12.5 12.5 0 1 0 0-25Z"/>
      <path d="M35.5 46.5c0-3.2 2.6-5.2 6.2-5.2h16.6c3.6 0 6.2 2 6.2 5.2 0 2.7-1.9 4.7-4.8 5.2 3.2 8.2 7.8 14.5 13.8 21.3 2.5 2.8 4.2 6.5 4.2 10.6 0 2.9-2.2 4.9-5.3 4.9H27.6c-3.1 0-5.3-2-5.3-4.9 0-4.1 1.7-7.8 4.2-10.6 6-6.8 10.6-13.1 13.8-21.3-2.9-.5-4.8-2.5-4.8-5.2Z"/>
    </g>
    <path d="M29 81.5h42" stroke="#b9b2a5" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M40.5 47.2h19" stroke="#c5bfb2" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M43.5 25.5a6.5 6.5 0 0 1 4.2-3.3" fill="none" stroke="rgba(255,255,255,0.9)" stroke-width="2.2" stroke-linecap="round"/>
  `),

  wr: svg(WHITE_DEFS, `
    <g fill="url(#wg)" stroke="#3a3835" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M24 16h11v9.5h8.5V16h13v9.5H65V16h11v17.2c0 2.5-1.1 4.7-3 6.2l-5 3.9V68l5.5 5.2c2.1 2 3.3 4.6 3.3 7.5v3.5c0 2.4-1.9 4.3-4.4 4.3H27.6c-2.5 0-4.4-1.9-4.4-4.3v-3.5c0-2.9 1.2-5.5 3.3-7.5L32 68V43.3l-5-3.9c-1.9-1.5-3-3.7-3-6.2V16Z"/>
    </g>
    <path d="M26.5 35.5h47M33 43.3h34M31.5 68.2h37M26.5 80.5h47" fill="none" stroke="#9e978b" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M35.5 47v17.5" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="2.4" stroke-linecap="round"/>
  `),

  wn: svg(WHITE_DEFS, `
    <g fill="url(#wg)" stroke="#3a3835" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M23.5 88.5c-2.6 0-4.5-2-4.5-4.7 0-4.2 1.8-8.1 5.2-10.7 1.4-1.1 2.9-2.2 4.5-3.3 5.2-3.5 11.4-7.8 14.2-15.6.7-2 .9-4.1.6-6.2-3.7 2.8-8.3 5.1-13.2 6.2-3.5.8-7.4-1.1-8.5-4.5-.8-2.4-.2-5 1.4-6.9l6.3-7.4c2.4-2.8 4.4-6 5.9-9.4 1.6-3.7 4-7.2 7.5-9.5l-2.3-4.6c-.4-.9.4-1.9 1.3-1.6l7.5 2.4c1.3.4 2.7.5 4 .2l5.7-1.2c.9-.2 1.7.7 1.4 1.6l-1.3 3.9c8.6 2.8 15.1 9.6 18.4 18.7 3.7 10.2 4.3 22.1 2.2 35.1 2.8 2.8 4.3 6.3 4.3 10.3 0 2.7-1.9 4.7-4.5 4.7H23.5Z"/>
    </g>
    <path d="M26 78.2h51" fill="none" stroke="#9e978b" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M51 22c9.8 3.2 16.5 11.2 18.6 21.8 1.5 7.4 1.3 15.6-.3 24.4" fill="none" stroke="#a8a296" stroke-width="2.1" stroke-linecap="round"/>
    <circle cx="38.5" cy="30.5" r="2.6" fill="#3a3835"/>
    <path d="M26.5 44.5c1.6.4 3.2-.2 4.1-1.5" fill="none" stroke="#3a3835" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M35.5 41.5c3.2-.4 6.1-1.7 8.4-3.7" fill="none" stroke="#a8a296" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M46.5 18.5c-4.5 4.2-7.3 9.2-9 13.5" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="2.2" stroke-linecap="round"/>
  `),

  wb: svg(WHITE_DEFS, `
    <g fill="url(#wg)" stroke="#3a3835" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="50" cy="15.5" r="5.5"/>
      <path d="M50 21.5c-11.5 8-19 20.5-19 31.8 0 6.5 3.3 11.7 8.4 14.5l-1.9 4.7H62.5l-1.9-4.7c5.1-2.8 8.4-8 8.4-14.5 0-11.3-7.5-23.8-19-31.8Z"/>
      <path d="M24.5 88.5c-2.6 0-4.5-1.9-4.5-4.5 0-5.3 3.9-9.5 11.2-11.2 4.6-1.1 11.1-1.5 18.8-1.5s14.2.4 18.8 1.5c7.3 1.7 11.2 5.9 11.2 11.2 0 2.6-1.9 4.5-4.5 4.5H24.5Z"/>
    </g>
    <path d="M55.5 31.5 45.2 45.2" fill="none" stroke="#3a3835" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M39.5 64.5h21" fill="none" stroke="#9e978b" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M50 45.5v11.5M44.2 51.2h11.6" fill="none" stroke="#3a3835" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M28 81.2h44" fill="none" stroke="#9e978b" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M44 29c-4.8 4.8-8.2 11.4-8.8 18.2" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="2.2" stroke-linecap="round"/>
  `),

  wq: svg(WHITE_DEFS, `
    <g fill="url(#wg)" stroke="#3a3835" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M16 32.5 27.5 66.5 30 74.5c1.6 4.7-.2 7.2-.2 9.2 0 2.6 2 4.8 4.9 4.8h30.6c2.9 0 4.9-2.2 4.9-4.8 0-2-1.8-4.5-.2-9.2l2.5-8L84 32.5 67.8 50.2 65.5 24 54.5 47.5 50 20.5 45.5 47.5 34.5 24l-2.3 26.2L16 32.5Z"/>
      <circle cx="14.5" cy="28" r="4.6"/>
      <circle cx="33.5" cy="19.5" r="4.6"/>
      <circle cx="50" cy="15.5" r="4.9"/>
      <circle cx="66.5" cy="19.5" r="4.6"/>
      <circle cx="85.5" cy="28" r="4.6"/>
    </g>
    <path d="M29.2 68.5c6.4-2.5 13.6-3.7 20.8-3.7s14.4 1.2 20.8 3.7" fill="none" stroke="#9e978b" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M31.5 76.2c5.9-2 12.2-3 18.5-3s12.6 1 18.5 3" fill="none" stroke="#a8a296" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M33.5 82.8h33" fill="none" stroke="#b9b2a5" stroke-width="2.0" stroke-linecap="round"/>
  `),

  wk: svg(WHITE_DEFS, `
    <g fill="url(#wg)" stroke="#3a3835" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M46.5 10.5h7v6.2h6.5v6.8h-6.5V30h-7v-6.5H40v-6.8h6.5v-6.2Z"/>
      <path d="M50 32.5c-5.8-6.4-16.4-9.1-24.5-4.3-8.6 5.1-10.7 16.5-5.3 25.8 3.6 6.2 8.2 10.4 10.8 14.2v12.8c0 4.2 3.2 7.5 7.4 7.5h23.2c4.2 0 7.4-3.3 7.4-7.5V68.2c2.6-3.8 7.2-8 10.8-14.2 5.4-9.3 3.3-20.7-5.3-25.8-8.1-4.8-18.7-2.1-24.5 4.3Z"/>
    </g>
    <path d="M50 32.5v32" fill="none" stroke="#3a3835" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M50 40c-4.5-5-12.3-7.1-18.5-3.4-5.2 3.1-6.5 10.2-3.2 16 2.8 4.8 6.4 8.5 9.2 12" fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M31 68.5c6.2-2.6 12.6-3.9 19-3.9s12.8 1.3 19 3.9" fill="none" stroke="#9e978b" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M31.5 75.8c6-2.2 12.2-3.3 18.5-3.3s12.5 1.1 18.5 3.3" fill="none" stroke="#a8a296" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M33.5 82.6h33" fill="none" stroke="#b9b2a5" stroke-width="2.0" stroke-linecap="round"/>
  `),

  // ===== BLACK PIECES =====
  bp: svg(BLACK_DEFS, `
    <g fill="url(#bg)" stroke="#141312" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M50 18a12.5 12.5 0 1 0 0 25 12.5 12.5 0 1 0 0-25Z"/>
      <path d="M35.5 46.5c0-3.2 2.6-5.2 6.2-5.2h16.6c3.6 0 6.2 2 6.2 5.2 0 2.7-1.9 4.7-4.8 5.2 3.2 8.2 7.8 14.5 13.8 21.3 2.5 2.8 4.2 6.5 4.2 10.6 0 2.9-2.2 4.9-5.3 4.9H27.6c-3.1 0-5.3-2-5.3-4.9 0-4.1 1.7-7.8 4.2-10.6 6-6.8 10.6-13.1 13.8-21.3-2.9-.5-4.8-2.5-4.8-5.2Z"/>
    </g>
    <path d="M29 81.5h42" stroke="#85817a" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M40.5 47.2h19" stroke="#99958d" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M43 25a6.5 6.5 0 0 1 5-3.2" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M32 74c3.4-4 6.7-8.7 9.6-14.2" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="2.4" stroke-linecap="round"/>
  `),

  br: svg(BLACK_DEFS, `
    <g fill="url(#bg)" stroke="#141312" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M24 16h11v9.5h8.5V16h13v9.5H65V16h11v17.2c0 2.5-1.1 4.7-3 6.2l-5 3.9V68l5.5 5.2c2.1 2 3.3 4.6 3.3 7.5v3.5c0 2.4-1.9 4.3-4.4 4.3H27.6c-2.5 0-4.4-1.9-4.4-4.3v-3.5c0-2.9 1.2-5.5 3.3-7.5L32 68V43.3l-5-3.9c-1.9-1.5-3-3.7-3-6.2V16Z"/>
    </g>
    <path d="M26.5 35.5h47M33 43.3h34M31.5 68.2h37M26.5 80.5h47" fill="none" stroke="#b0aca4" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M35.5 47.5v17" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2.6" stroke-linecap="round"/>
  `),

  bn: svg(BLACK_DEFS, `
    <g fill="url(#bg)" stroke="#141312" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M23.5 88.5c-2.6 0-4.5-2-4.5-4.7 0-4.2 1.8-8.1 5.2-10.7 1.4-1.1 2.9-2.2 4.5-3.3 5.2-3.5 11.4-7.8 14.2-15.6.7-2 .9-4.1.6-6.2-3.7 2.8-8.3 5.1-13.2 6.2-3.5.8-7.4-1.1-8.5-4.5-.8-2.4-.2-5 1.4-6.9l6.3-7.4c2.4-2.8 4.4-6 5.9-9.4 1.6-3.7 4-7.2 7.5-9.5l-2.3-4.6c-.4-.9.4-1.9 1.3-1.6l7.5 2.4c1.3.4 2.7.5 4 .2l5.7-1.2c.9-.2 1.7.7 1.4 1.6l-1.3 3.9c8.6 2.8 15.1 9.6 18.4 18.7 3.7 10.2 4.3 22.1 2.2 35.1 2.8 2.8 4.3 6.3 4.3 10.3 0 2.7-1.9 4.7-4.5 4.7H23.5Z"/>
    </g>
    <path d="M26 78.2h51" fill="none" stroke="#a6a29a" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M51.5 21.5c9.8 3.2 16.5 11.2 18.6 21.8 1.5 7.4 1.3 15.6-.3 24.4" fill="none" stroke="#b8b4ac" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="38.5" cy="30.5" r="2.7" fill="#e5e1d8"/>
    <path d="M26.5 44.5c1.6.4 3.2-.2 4.1-1.5" fill="none" stroke="#c8c4bc" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M46.5 18.5c-4.5 4.2-7.3 9.2-9 13.5" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="2.4" stroke-linecap="round"/>
  `),

  bb: svg(BLACK_DEFS, `
    <g fill="url(#bg)" stroke="#141312" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="50" cy="15.5" r="5.5"/>
      <path d="M50 21.5c-11.5 8-19 20.5-19 31.8 0 6.5 3.3 11.7 8.4 14.5l-1.9 4.7H62.5l-1.9-4.7c5.1-2.8 8.4-8 8.4-14.5 0-11.3-7.5-23.8-19-31.8Z"/>
      <path d="M24.5 88.5c-2.6 0-4.5-1.9-4.5-4.5 0-5.3 3.9-9.5 11.2-11.2 4.6-1.1 11.1-1.5 18.8-1.5s14.2.4 18.8 1.5c7.3 1.7 11.2 5.9 11.2 11.2 0 2.6-1.9 4.5-4.5 4.5H24.5Z"/>
    </g>
    <path d="M55.5 31.5 45.2 45.2" fill="none" stroke="#c8c4bc" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M39.5 64.5h21" fill="none" stroke="#b0aca4" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M50 45.5v11.5M44.2 51.2h11.6" fill="none" stroke="#d0ccc4" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M28 81.2h44" fill="none" stroke="#a6a29a" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M44 29c-4.8 4.8-8.2 11.4-8.8 18.2" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2.3" stroke-linecap="round"/>
  `),

  bq: svg(BLACK_DEFS, `
    <g fill="url(#bg)" stroke="#141312" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M16 32.5 27.5 66.5 30 74.5c1.6 4.7-.2 7.2-.2 9.2 0 2.6 2 4.8 4.9 4.8h30.6c2.9 0 4.9-2.2 4.9-4.8 0-2-1.8-4.5-.2-9.2l2.5-8L84 32.5 67.8 50.2 65.5 24 54.5 47.5 50 20.5 45.5 47.5 34.5 24l-2.3 26.2L16 32.5Z"/>
      <circle cx="14.5" cy="28" r="4.6"/>
      <circle cx="33.5" cy="19.5" r="4.6"/>
      <circle cx="50" cy="15.5" r="4.9"/>
      <circle cx="66.5" cy="19.5" r="4.6"/>
      <circle cx="85.5" cy="28" r="4.6"/>
    </g>
    <path d="M29.2 68.5c6.4-2.5 13.6-3.7 20.8-3.7s14.4 1.2 20.8 3.7" fill="none" stroke="#c0bcb4" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M31.5 76.2c5.9-2 12.2-3 18.5-3s12.6 1 18.5 3" fill="none" stroke="#a6a29a" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M33.5 82.8h33" fill="none" stroke="#8f8b84" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M21 39 30 63.5" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="2.3" stroke-linecap="round"/>
  `),

  bk: svg(BLACK_DEFS, `
    <g fill="url(#bg)" stroke="#141312" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M46.5 10.5h7v6.2h6.5v6.8h-6.5V30h-7v-6.5H40v-6.8h6.5v-6.2Z"/>
      <path d="M50 32.5c-5.8-6.4-16.4-9.1-24.5-4.3-8.6 5.1-10.7 16.5-5.3 25.8 3.6 6.2 8.2 10.4 10.8 14.2v12.8c0 4.2 3.2 7.5 7.4 7.5h23.2c4.2 0 7.4-3.3 7.4-7.5V68.2c2.6-3.8 7.2-8 10.8-14.2 5.4-9.3 3.3-20.7-5.3-25.8-8.1-4.8-18.7-2.1-24.5 4.3Z"/>
    </g>
    <path d="M50 32.5v32" fill="none" stroke="#c0bcb4" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M50 40c-4.5-5-12.3-7.1-18.5-3.4-5.2 3.1-6.5 10.2-3.2 16 2.8 4.8 6.4 8.5 9.2 12" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M31 68.5c6.2-2.6 12.6-3.9 19-3.9s12.8 1.3 19 3.9" fill="none" stroke="#c0bcb4" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M31.5 75.8c6-2.2 12.2-3.3 18.5-3.3s12.5 1.1 18.5 3.3" fill="none" stroke="#a6a29a" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M33.5 82.6h33" fill="none" stroke="#8f8b84" stroke-width="2.0" stroke-linecap="round"/>
  `)
};

const URI_CACHE = new Map();

export const pieceSvg = (code) => PIECE_SVGS[code] || '';

export const pieceDataUri = (code) => {
  if (!PIECE_SVGS[code]) return '';
  if (!URI_CACHE.has(code)) {
    URI_CACHE.set(code, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(PIECE_SVGS[code])}`);
  }
  return URI_CACHE.get(code);
};

export const pieceNameDe = (type) => ({
  p: 'Bauer',
  n: 'Springer',
  b: 'Läufer',
  r: 'Turm',
  q: 'Dame',
  k: 'König'
})[type] || 'Figur';

export const pieceNameEn = (type) => ({
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king'
})[type] || 'piece';
