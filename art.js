// Flatmates v3: the environment, drawn at character scale (people are ~60 px tall).
// Guidance followed from the installed pixel-art skills: hue-shifted 5-step ramps (deep, shadow, base, light,
// highlight), light from above-left, selective outlines (darkest on the shadow side), one ordered (Bayer) dither
// style for big gradients, no anti-aliasing, no pillow shading, and dense hand-placed clutter.
import { WW, WH, GROUND, CURB, CEIL, ROOF, feetY, BX0, BX1, STAIR_X0, STAIR_X1, APTS, ITEMS, baseFurniture, aptDoorX, SPOTS } from './world.js';
import { ramp } from './sprites.js';
export { person, SKINS, HAIRS, COATS } from './sprites.js';

// ---- primitives
export function R(c, x, y, w, h, col) { if (w <= 0 || h <= 0) return; c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
const rgbOf = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const D = GROUND - 448; // the neighbour blocks were laid out for a 448 px street line
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const bayer = (x, y) => BAYER[(x & 3) + ((y & 3) << 2)];
// Paint a rectangle pixel by pixel; fn returns a hex colour or null (keep what is there).
function tex(c, x0, y0, w, h, fn) {
  x0 = Math.round(x0); y0 = Math.round(y0); w = Math.round(w); h = Math.round(h);
  const img = c.getImageData(x0, y0, w, h), d = img.data, cache = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const col = fn(x, y);
    if (!col) continue;
    let v = cache.get(col); if (!v) { v = rgbOf(col); cache.set(col, v); }
    const i = (y * w + x) * 4; d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = 255;
  }
  c.putImageData(img, x0, y0);
}
// A shaded block: lit top and left, shadow right and bottom, outline darkest on the shadow side (selout).
function blk(c, x, y, w, h, hex, o = {}) {
  const r = ramp(hex);
  R(c, x, y, w, h, r[2]);
  R(c, x, y, w, 1, r[4]); R(c, x, y + 1, 1, h - 1, r[3]);
  R(c, x + w - 1, y + 1, 1, h - 1, r[1]); R(c, x, y + h - 1, w, 1, r[1]);
  if (!o.noOutline) { R(c, x + w, y + 1, 1, h, r[0]); R(c, x + 1, y + h, w, 1, r[0]); }
  return r;
}
function grain(c, x, y, w, h, hex, seed) {
  const r = ramp(hex), g = rng(seed);
  for (let i = 0; i < (w * h) / 18; i++) R(c, x + g() * (w - 2), y + g() * h, 2 + g() * 6, 1, g() < 0.5 ? r[1] : r[3]);
}
function aoFloor(c, x, w, fy) { R(c, x - 2, fy - 1, w + 4, 1, 'rgba(10,4,8,0.45)'); R(c, x, fy - 2, w, 1, 'rgba(10,4,8,0.25)'); }

// 3x5 pixel font (signs only; every word in the game is original)
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110', ' ': '000000000000000', '&': '010101010101011', '.': '000000000000010', '-': '000000111000000', "'": '010010000000000',
};
export function text(c, s, x, y, col, scale = 1) {
  c.fillStyle = col;
  let cx = Math.round(x);
  for (const ch of String(s).toUpperCase()) {
    const g = FONT[ch] || FONT[' '];
    for (let i = 0; i < 15; i++) if (g[i] === '1') c.fillRect(cx + (i % 3) * scale, Math.round(y) + ((i / 3) | 0) * scale, scale, scale);
    cx += 4 * scale;
  }
}
export const textWidth = (s, scale = 1) => String(s).length * 4 * scale - scale;
// Faint scribble lines that suggest handwriting or print without spelling anything.
function scribble(c, x, y, w, rows, col, seed, gap = 2) { const g = rng(seed); for (let i = 0; i < rows; i++) { let xx = x; while (xx < x + w - 2) { const l = 1 + ((g() * 4) | 0); R(c, xx, y + i * gap, Math.min(l, x + w - xx), 1, col); xx += l + 1; } } }

// ---- small props
function bottle(c, e, x, fy, h, hex, o = {}) {
  const r = ramp(hex), w = o.w || 4;
  R(c, x, fy - h, w, h, r[2]); R(c, x, fy - h, 1, h, r[3]); R(c, x + w - 1, fy - h, 1, h, r[1]);
  R(c, x + 1, fy - h - 3, Math.max(1, w - 2), 3, r[1]); R(c, x + 1, fy - h - 4, Math.max(1, w - 2), 1, o.cap || '#3a2a20');
  R(c, x + 1, fy - h + 2, 1, Math.max(1, h - 5), r[4]);
  if (o.label) { R(c, x, fy - h + (h >> 1) - 1, w, 3, o.label); R(c, x, fy - h + (h >> 1) - 1, w, 1, '#f0e0c0'); }
  if (e && o.glow) R(e, x + 1, fy - h + 1, 1, h - 3, o.glow);
}
function jar(c, x, fy, w, h, hex, lid = '#8a6a3a') { const r = ramp(hex); R(c, x, fy - h, w, h, r[2]); R(c, x, fy - h, 1, h, r[3]); R(c, x + w - 1, fy - h, 1, h, r[1]); R(c, x, fy - h - 2, w, 2, lid); R(c, x + 1, fy - h + 2, w - 2, 2, '#e8dcc0'); }
function books(c, x, fy, w, seed, hmin = 9, hmax = 14) {
  const g = rng(seed), cols = ['#8a2e2a', '#2a4a6a', '#c8a060', '#3e5d2a', '#6a3a6a', '#c86a3a', '#d8ccb0', '#2a2a3a', '#7a5a2a'];
  let bx = x;
  while (bx < x + w - 2) {
    const bw = 2 + ((g() * 3) | 0), bh = hmin + ((g() * (hmax - hmin)) | 0), r = ramp(cols[(g() * cols.length) | 0]);
    if (g() < 0.08 && bx + 8 < x + w) { for (let k = 0; k < bh; k++) R(c, bx + ((k / 3) | 0), fy - k - 1, bw, 1, r[2]); bx += 5; continue; }
    R(c, bx, fy - bh, bw, bh, r[2]); R(c, bx, fy - bh, bw, 1, r[3]); R(c, bx + bw - 1, fy - bh + 1, 1, bh - 1, r[1]);
    if (bh > 10) R(c, bx, fy - bh + 3, bw, 1, r[4]);
    bx += bw;
  }
}
function plate(c, x, fy, w, hex = '#e8e0d0') { const r = ramp(hex); R(c, x, fy - 2, w, 2, r[2]); R(c, x + 1, fy - 2, w - 2, 1, r[4]); R(c, x + 1, fy, w - 2, 1, r[0]); }
function mug(c, x, fy, hex) { const r = ramp(hex); R(c, x, fy - 5, 4, 5, r[2]); R(c, x, fy - 5, 1, 5, r[3]); R(c, x + 4, fy - 4, 1, 3, r[1]); R(c, x + 5, fy - 4, 1, 1, r[1]); R(c, x + 5, fy - 2, 1, 1, r[1]); }
function frame(c, x, y, w, h, kind, seed, gold) {
  const r = ramp(gold ? '#b8903a' : '#4a2c1c');
  R(c, x - 1, y - 1, w + 2, h + 2, r[0]); R(c, x, y, w, h, r[2]); R(c, x, y, w, 1, r[4]); R(c, x, y + h - 1, w, 1, r[1]);
  const ix = x + 2, iy = y + 2, iw = w - 4, ih = h - 4;
  if (kind === 0) {
    for (let yy = 0; yy < ih; yy++) R(c, ix, iy + yy, iw, 1, yy < ih * 0.55 ? (yy < ih * 0.3 ? '#4a3a6a' : '#c8704a') : yy < ih * 0.6 ? '#f0c070' : '#2a4a6a');
    R(c, ix + (iw * 0.6 | 0), iy + (ih * 0.35 | 0), 2, 2, '#f8e0a0');
  } else if (kind === 1) {
    R(c, ix, iy, iw, ih, '#3a4a3a'); R(c, ix + (iw >> 1) - 2, iy + 2, 4, 4, '#c89a6a'); R(c, ix + (iw >> 1) - 3, iy + 6, 7, ih - 6, '#2a2028');
  } else if (kind === 2) {
    R(c, ix, iy, iw, ih, '#e0d0b0'); R(c, ix + 1, iy + 1, iw >> 1, ih >> 1, '#c84a3a'); R(c, ix + (iw >> 1), iy + (ih >> 1), iw >> 1, ih >> 1, '#2a4a7a');
  } else {
    R(c, ix, iy, iw, ih, '#d8ccaa'); for (let k = 0; k < 3; k++) { R(c, ix + (iw >> 1), iy + 1 + k * 3, 1, 3, '#4a6a3a'); R(c, ix + (iw >> 1) - 2 + (k % 2) * 3, iy + 2 + k * 3, 2, 1, '#6a8a4a'); }
  }
  R(c, x, y + h + 1, w, 1, 'rgba(0,0,0,0.25)');
}
function plantPot(c, x, fy, seed, size = 1, kind = 0) { // x = left edge of the pot
  const g = rng(seed), pw = Math.round(10 * size), ph = Math.round(9 * size);
  const pr = ramp(['#a85a34', '#3a5a6a', '#d8d0c0', '#5a3a2a'][(g() * 4) | 0]);
  R(c, x, fy - ph, pw, ph, pr[2]); R(c, x, fy - ph, pw, 2, pr[3]); R(c, x - 1, fy - ph - 1, pw + 2, 2, pr[1]); R(c, x + pw - 2, fy - ph + 2, 2, ph - 2, pr[1]); R(c, x + 1, fy - 1, pw - 2, 1, pr[0]);
  const cx = x + pw / 2, base = fy - ph - 1, lr = ramp('#4f7a34');
  if (kind === 0) {
    for (let i = 0; i < 16 * size; i++) { const a = -Math.PI / 2 + (g() - 0.5) * 2.6, l = (6 + g() * 12) * size; for (let k = 0; k < l; k++) R(c, cx + Math.cos(a) * k, base + Math.sin(a) * k + (k * k) / (l * 3), k > l * 0.3 && k < l * 0.8 ? 2 : 1, 1, k < l * 0.5 ? lr[1] : g() < 0.3 ? lr[3] : lr[2]); }
  } else if (kind === 1) {
    for (let i = 0; i < 9 * size; i++) { const bx = cx - 4 * size + g() * 8 * size, bh = (10 + g() * 18) * size; for (let k = 0; k < bh; k++) R(c, bx + Math.sin(k / 6 + i) * 1.2, base - k, 2, 1, k > bh - 3 ? lr[3] : (i % 2 ? lr[2] : lr[1])); }
  } else {
    for (let i = 0; i < 26 * size; i++) R(c, cx + (g() - 0.5) * 16 * size, base - 4 + g() * 22 * size, 2, 2, g() < 0.4 ? lr[3] : g() < 0.5 ? lr[1] : lr[2]);
  }
}
function parcel(c, x, fy, w, h, seed) { const g = rng(seed); blk(c, x, fy - h, w, h, ['#b08a56', '#a07a48', '#c09a64'][(g() * 3) | 0]); R(c, x + (w >> 1) - 1, fy - h, 2, h, '#d8c8a0'); if (g() < 0.6) { R(c, x + 2, fy - h + 2, 5, 3, '#efe6d6'); R(c, x + 3, fy - h + 3, 3, 1, '#8a8a8a'); } }

// ---- lights. Pushes a light for the compositor and draws the fitting itself.
function bulb(c, e, lights, x, y, opts = {}) {
  const col = opts.color || '#ffc878', from = opts.from ?? y - 12;
  if (opts.cord !== false) R(c, x, from, 1, y - from, '#140c0c');
  if (opts.shade) {
    const r = ramp(opts.shade);
    R(c, x - 6, y, 13, 2, r[3]); R(c, x - 7, y + 2, 15, 4, r[2]); R(c, x - 7, y + 2, 15, 1, r[4]); R(c, x - 8, y + 5, 17, 1, r[1]); R(c, x - 1, y - 2, 3, 2, r[1]);
    R(c, x - 2, y + 6, 5, 2, '#fff4d8'); if (e) { R(e, x - 4, y + 6, 9, 1, '#fff0c8'); R(e, x - 2, y + 6, 5, 2, '#fff8e0'); }
    lights.push({ x: x + 0.5, y: y + 8, r: opts.r || 110, color: col, k: opts.k ?? 1, cone: true });
  } else {
    R(c, x - 1, y, 3, 1, '#3a3028'); R(c, x - 2, y + 1, 5, 4, '#fff0c0'); R(c, x - 1, y + 5, 3, 1, '#ffe0a0');
    if (e) { R(e, x - 2, y + 1, 5, 4, '#fff6d8'); R(e, x - 1, y + 5, 3, 1, '#ffe8b0'); }
    lights.push({ x: x + 0.5, y: y + 3, r: opts.r || 70, color: col, k: opts.k ?? 0.8 });
  }
}

// ---- furniture and decor (x = left edge, fy = floor line). Exported for the shop preview and placement.
export function item(c, e, k, x, fy, opts = {}) {
  const lights = opts.lights || [];
  switch (k) {
    case 'bed': {
      const w = 100, wr = ramp('#6a4028');
      aoFloor(c, x, w, fy);
      R(c, x, fy - 48, 6, 48, wr[1]); R(c, x + 1, fy - 48, 2, 48, wr[3]); R(c, x - 1, fy - 51, 8, 4, wr[2]); R(c, x - 1, fy - 51, 8, 1, wr[4]);
      for (let i = 0; i < 4; i++) R(c, x + 7 + i * 4, fy - 44, 2, 20, wr[1]);
      R(c, x + 6, fy - 46, 18, 3, wr[2]); R(c, x + 6, fy - 46, 18, 1, wr[4]);
      blk(c, x + 4, fy - 20, w - 6, 12, '#6a4028'); grain(c, x + 5, fy - 19, w - 9, 10, '#6a4028', x);
      R(c, x + 6, fy - 8, 4, 8, wr[1]); R(c, x + w - 8, fy - 8, 4, 8, wr[1]); R(c, x + w - 4, fy - 30, 4, 30, wr[1]); R(c, x + w - 4, fy - 31, 4, 1, wr[3]);
      const sh = ramp('#e8dcc8');
      R(c, x + 6, fy - 27, w - 10, 8, sh[2]); R(c, x + 6, fy - 27, w - 10, 1, sh[4]); R(c, x + 6, fy - 20, w - 10, 1, sh[1]);
      for (const [px2, pw] of [[8, 20], [12, 18]]) { R(c, x + px2, fy - 33, pw, 7, sh[3]); R(c, x + px2, fy - 33, pw, 1, sh[4]); R(c, x + px2 + pw - 2, fy - 31, 2, 5, sh[1]); R(c, x + px2 + 3, fy - 28, pw - 6, 1, sh[1]); }
      const qr = ramp(opts.cosy ? '#8a2e3e' : '#2e5a7a');
      R(c, x + 30, fy - 30, w - 34, 12, qr[2]); R(c, x + 30, fy - 30, w - 34, 1, qr[4]); R(c, x + 29, fy - 29, 1, 10, qr[1]);
      for (let i = 0; i < w - 36; i += 9) { R(c, x + 32 + i, fy - 27, 4, 1, qr[3]); R(c, x + 33 + i, fy - 26, 2, 1, qr[3]); R(c, x + 36 + i, fy - 22, 1, 3, qr[1]); }
      R(c, x + 30, fy - 18, w - 34, 2, qr[1]); R(c, x + w - 6, fy - 30, 2, 14, qr[1]);
      if (opts.cosy) { for (let i = 0; i < w - 38; i += 6) R(c, x + 32 + i, fy - 24, 2, 2, '#d9a441'); R(c, x + 26, fy - 36, 12, 6, '#d9a441'); R(c, x + 26, fy - 36, 12, 1, '#f0d070'); }
      break;
    }
    case 'nightstand': {
      const nr = ramp('#5a3420');
      aoFloor(c, x, 22, fy);
      blk(c, x, fy - 22, 22, 22, '#5a3420'); R(c, x + 2, fy - 18, 18, 7, nr[1]); R(c, x + 10, fy - 15, 2, 1, '#d8b050'); R(c, x + 2, fy - 9, 18, 7, nr[1]); R(c, x + 10, fy - 6, 2, 1, '#d8b050');
      books(c, x + 2, fy - 22, 10, x + 3, 3, 4);
      R(c, x + 14, fy - 27, 5, 5, '#2a3a2a'); R(c, x + 15, fy - 26, 3, 3, '#c8d8c0'); if (e) R(e, x + 15, fy - 26, 3, 2, '#9af0a0');
      R(c, x + 6, fy - 30, 2, 6, '#2a2018'); R(c, x + 2, fy - 38, 10, 8, '#d89a5a'); R(c, x + 3, fy - 39, 8, 1, '#f0c080'); R(c, x + 2, fy - 31, 10, 1, '#8a5a2a');
      if (e) { R(e, x + 3, fy - 31, 8, 1, '#ffe0a0'); R(e, x + 3, fy - 37, 8, 5, 'rgba(255,190,110,0.5)'); }
      lights.push({ x: x + 7, y: fy - 32, r: 60, color: '#ffb060', k: 0.75, cone: true });
      break;
    }
    case 'kitchen': {
      const w = 98, cr = ramp('#4e6e62');
      aoFloor(c, x, w, fy);
      tex(c, x, fy - 66, w - 22, 30, (tx, ty) => (ty % 6 === 5 || tx % 7 === 6) ? '#8a8e80' : ((tx / 7 | 0) + (ty / 6 | 0)) % 2 ? '#c8cbb8' : '#bcc0ac');
      R(c, x, fy - 30, w - 22, 30, cr[2]);
      for (let i = 0; i < 3; i++) { const dx = x + 2 + i * 25; R(c, dx, fy - 27, 22, 25, cr[1]); R(c, dx + 1, fy - 26, 20, 23, cr[2]); R(c, dx + 1, fy - 26, 20, 1, cr[3]); R(c, dx + 3, fy - 24, 16, 18, cr[3]); R(c, dx + 4, fy - 23, 14, 16, cr[2]); R(c, dx + (i === 1 ? 4 : 17), fy - 17, 1, 4, '#d8b050'); }
      R(c, x, fy - 3, w - 22, 3, cr[0]);
      R(c, x - 2, fy - 33, w - 18, 4, '#d8ccb4'); R(c, x - 2, fy - 33, w - 18, 1, '#f4ecdc'); R(c, x - 2, fy - 30, w - 18, 1, '#9a8e78');
      R(c, x + 8, fy - 34, 20, 2, '#6a7478'); R(c, x + 9, fy - 34, 18, 1, '#9aa4a8'); R(c, x + 16, fy - 44, 2, 10, '#a8b0b4'); R(c, x + 16, fy - 44, 7, 2, '#a8b0b4'); R(c, x + 22, fy - 43, 1, 2, '#c8d0d4');
      R(c, x + 30, fy - 34, 14, 1, '#8a9094'); for (let i = 0; i < 4; i++) R(c, x + 31 + i * 3, fy - 42, 2, 8, ['#e8e0d0', '#d8ccb8', '#e8e0d0', '#c8d8e0'][i]);
      R(c, x + 48, fy - 34, 26, 2, '#2a2a2e'); R(c, x + 50, fy - 35, 7, 1, '#3a3a40'); R(c, x + 62, fy - 35, 7, 1, '#3a3a40');
      const kr = ramp('#b8442e'); R(c, x + 50, fy - 43, 9, 8, kr[2]); R(c, x + 50, fy - 43, 9, 1, kr[4]); R(c, x + 51, fy - 42, 1, 6, kr[3]); R(c, x + 58, fy - 41, 3, 2, kr[1]); R(c, x + 52, fy - 46, 5, 3, '#2a2a2e');
      const pr = ramp('#8a9298'); R(c, x + 62, fy - 41, 11, 6, pr[2]); R(c, x + 62, fy - 41, 11, 1, pr[4]); R(c, x + 61, fy - 41, 1, 2, pr[1]); R(c, x + 73, fy - 40, 3, 1, '#2a2a2e');
      for (const sy of [fy - 70, fy - 86]) { R(c, x, sy, w - 22, 2, '#7a5030'); R(c, x, sy, w - 22, 1, '#a07040'); R(c, x + 3, sy + 2, 2, 3, '#4a2c18'); R(c, x + w - 27, sy + 2, 2, 3, '#4a2c18'); }
      for (let i = 0; i < 4; i++) plate(c, x + 4 + i * 2, fy - 70 - i * 2, 12, i % 2 ? '#e8e0d0' : '#d0dce0');
      jar(c, x + 22, fy - 70, 6, 8, '#c8b070'); jar(c, x + 30, fy - 70, 5, 10, '#a85a34', '#3a2a20'); jar(c, x + 37, fy - 70, 6, 7, '#5a7a3a');
      mug(c, x + 46, fy - 70, '#c84a3a'); mug(c, x + 54, fy - 70, '#e8dcc8'); mug(c, x + 62, fy - 70, '#3a6a8a');
      bottle(c, e, x + 4, fy - 86, 10, '#3a6a3a', { label: '#d8c090' }); bottle(c, e, x + 10, fy - 86, 12, '#7a2a2a'); bottle(c, e, x + 16, fy - 86, 8, '#c8a050', { w: 5 });
      books(c, x + 26, fy - 86, 22, x + 9, 8, 11);
      plantPot(c, x + 56, fy - 86, x + 3, 0.7, 2);
      R(c, x + 4, fy - 58, 50, 1, '#8a9094'); for (let i = 0; i < 6; i++) { R(c, x + 7 + i * 8, fy - 57, 1, 8 + (i % 3) * 2, '#6a6e72'); R(c, x + 6 + i * 8, fy - 49 + (i % 3) * 2, 3, 2, i % 2 ? '#6a6e72' : '#8a5a30'); }
      const fr = ramp('#d8d4c8'); R(c, x + w - 22, fy - 86, 22, 86, fr[2]); R(c, x + w - 22, fy - 86, 22, 1, fr[4]); R(c, x + w - 22, fy - 86, 1, 86, fr[3]); R(c, x + w - 1, fy - 85, 1, 85, fr[1]); R(c, x + w - 22, fy - 52, 22, 1, fr[1]);
      R(c, x + w - 19, fy - 74, 1, 14, '#8a8478'); R(c, x + w - 19, fy - 46, 1, 18, '#8a8478');
      R(c, x + w - 14, fy - 80, 3, 3, '#d84a3a'); R(c, x + w - 9, fy - 70, 5, 6, '#f0e8a0'); R(c, x + w - 13, fy - 64, 3, 3, '#3a7ab0');
      break;
    }
    case 'plant': aoFloor(c, x + 4, 12, fy); plantPot(c, x + 5, fy, x * 7, 1.1, 1); break;
    case 'lamp': {
      aoFloor(c, x + 3, 12, fy);
      R(c, x + 3, fy - 3, 12, 3, '#2a2220'); R(c, x + 4, fy - 4, 10, 1, '#4a3a30'); R(c, x + 8, fy - 52, 2, 49, '#3a2a22'); R(c, x + 8, fy - 52, 1, 49, '#5a4232');
      const lr = ramp('#c88a4a'); R(c, x + 1, fy - 66, 16, 13, lr[2]); R(c, x + 3, fy - 67, 12, 1, lr[3]); R(c, x + 1, fy - 66, 2, 13, lr[3]); R(c, x + 15, fy - 66, 2, 13, lr[1]); R(c, x, fy - 54, 18, 1, lr[1]);
      if (e) { R(e, x + 2, fy - 53, 14, 2, '#ffd890'); R(e, x + 3, fy - 64, 12, 10, 'rgba(255,190,110,0.5)'); }
      lights.push({ x: x + 9, y: fy - 54, r: 90, color: '#ffb35c', k: 1.0, cone: true });
      break;
    }
    case 'rug': {
      const rr = ramp('#8a2e2a');
      R(c, x, fy - 2, 76, 3, rr[2]); R(c, x + 2, fy - 2, 72, 1, rr[3]);
      for (let i = 4; i < 72; i += 8) { R(c, x + i, fy - 1, 4, 1, '#e8b860'); R(c, x + i + 1, fy - 2, 2, 1, '#2a3a5a'); }
      for (let i = 0; i < 6; i++) { R(c, x - 2, fy - 1 + (i % 2), 2, 1, '#d8c8a0'); R(c, x + 76, fy - 1 + (i % 2), 2, 1, '#d8c8a0'); }
      break;
    }
    case 'poster': {
      const y = fy - 92;
      R(c, x - 1, y - 1, 26, 36, '#140c0e'); R(c, x, y, 24, 34, '#e0c890');
      R(c, x, y, 24, 18, '#c84a3a'); for (let k = 0; k < 7; k++) R(c, x + 12 - k, y + 4 + k, k * 2 + 1, 1, '#f0d090');
      R(c, x, y + 18, 24, 5, '#2a3a5a'); R(c, x + 3, y + 25, 18, 1, '#3a2a20'); R(c, x + 6, y + 28, 12, 1, '#3a2a20'); R(c, x + 8, y + 31, 8, 1, '#8a2e2a');
      R(c, x + 21, y + 1, 2, 2, '#c8c0b0'); R(c, x + 1, y + 1, 2, 2, '#c8c0b0');
      break;
    }
    case 'strings': {
      const y = fy - 100;
      for (let i = 0; i < 96; i++) { const yy = y + Math.round(Math.sin(i / 96 * Math.PI * 3) * 3 + 3); R(c, x + i, yy, 1, 1, '#2a2018'); if (i % 6 === 3) { R(c, x + i - 1, yy + 2, 3, 3, '#ffd27a'); if (e) R(e, x + i - 1, yy + 2, 3, 3, '#ffe9a0'); } }
      for (let k = 0; k < 4; k++) lights.push({ x: x + 12 + k * 24, y: y + 6, r: 34, color: '#ffd27a', k: 0.4 });
      break;
    }
    case 'record': {
      aoFloor(c, x, 32, fy);
      blk(c, x, fy - 24, 32, 24, '#7a4a2a'); grain(c, x + 1, fy - 23, 30, 22, '#7a4a2a', x);
      R(c, x + 3, fy - 18, 26, 14, '#3a2014'); for (let i = 0; i < 9; i++) R(c, x + 4 + i * 3, fy - 17 + (i % 3), 2, 13 - (i % 3), ['#8a2e2a', '#2a3a5a', '#d8b070', '#3e5d2a', '#6a3a6a', '#c86a3a'][i % 6]);
      R(c, x + 1, fy - 29, 30, 5, '#2a2220'); R(c, x + 2, fy - 29, 28, 1, '#4a3a30');
      R(c, x + 6, fy - 31, 16, 2, '#111'); R(c, x + 12, fy - 31, 4, 2, '#c84a3a'); R(c, x + 25, fy - 37, 1, 8, '#a8a8a8'); R(c, x + 21, fy - 37, 5, 1, '#a8a8a8');
      break;
    }
    case 'sofa': {
      const w = 70, vr = ramp('#6a2a4e');
      aoFloor(c, x, w, fy);
      R(c, x + 4, fy - 4, 3, 4, '#3a2014'); R(c, x + w - 7, fy - 4, 3, 4, '#3a2014');
      R(c, x + 2, fy - 36, w - 4, 16, vr[2]); R(c, x + 2, fy - 36, w - 4, 1, vr[4]); R(c, x + 2, fy - 35, w - 4, 1, vr[3]);
      for (let i = 0; i < 3; i++) { R(c, x + 8 + i * 20, fy - 34, 1, 13, vr[1]); R(c, x + 10 + i * 20, fy - 31, 2, 2, vr[1]); }
      R(c, x + 6, fy - 22, w - 12, 8, vr[2]); R(c, x + 6, fy - 22, w - 12, 1, vr[4]); R(c, x + (w >> 1), fy - 22, 1, 8, vr[1]);
      R(c, x, fy - 26, 8, 22, vr[1]); R(c, x, fy - 27, 8, 2, vr[3]); R(c, x + w - 8, fy - 26, 8, 22, vr[1]); R(c, x + w - 8, fy - 27, 8, 2, vr[3]);
      R(c, x + 2, fy - 14, w - 4, 10, vr[1]); R(c, x + 2, fy - 5, w - 4, 1, vr[0]);
      const cu = ramp('#d9a441'); R(c, x + 10, fy - 32, 12, 10, cu[2]); R(c, x + 10, fy - 32, 12, 1, cu[4]); R(c, x + 20, fy - 30, 2, 8, cu[1]);
      R(c, x + 44, fy - 25, 20, 4, '#4a6a8a'); R(c, x + 44, fy - 25, 20, 1, '#6a8aa8'); for (let i = 0; i < 20; i += 4) R(c, x + 44 + i, fy - 21, 2, 2, '#4a6a8a');
      break;
    }
    case 'books': {
      aoFloor(c, x, 34, fy);
      const br = blk(c, x, fy - 84, 34, 84, '#5a3420'); R(c, x + 3, fy - 81, 28, 78, '#2a160c');
      for (let s = 0; s < 5; s++) { const sy = fy - 81 + s * 16 + 15; R(c, x + 2, sy, 30, 2, br[2]); R(c, x + 2, sy, 30, 1, br[3]); books(c, x + 3, sy, 28, x + s * 13, 9, 14); }
      R(c, x + 20, fy - 68, 6, 4, '#d8d0c0'); R(c, x + 6, fy - 20, 6, 4, '#c8a050');
      break;
    }
    case 'aquarium': {
      aoFloor(c, x, 44, fy);
      blk(c, x, fy - 24, 44, 24, '#3a2418'); R(c, x + 3, fy - 20, 18, 16, '#2a180e'); R(c, x + 23, fy - 20, 18, 16, '#2a180e');
      R(c, x + 1, fy - 58, 42, 34, '#164650'); R(c, x + 1, fy - 58, 42, 3, '#2a6a76'); R(c, x + 1, fy - 28, 42, 4, '#c8b080'); R(c, x + 1, fy - 29, 42, 1, '#e0c898');
      for (const [px2, ph] of [[6, 18], [8, 24], [34, 20], [36, 14], [20, 10]]) for (let k = 0; k < ph; k++) R(c, x + px2 + Math.round(Math.sin(k / 3)), fy - 28 - k, 1, 1, k % 3 ? '#4f8a3a' : '#6aaa4a');
      R(c, x, fy - 60, 44, 2, '#2a2a30'); R(c, x + 1, fy - 58, 1, 34, 'rgba(200,240,255,0.35)');
      if (e) { R(e, x + 2, fy - 56, 40, 27, 'rgba(70,190,210,0.30)'); R(e, x + 15, fy - 46, 5, 3, '#ff9a4a'); R(e, x + 26, fy - 38, 4, 2, '#ffd27a'); R(e, x + 10, fy - 36, 3, 2, '#ff6a8a'); for (let k = 0; k < 6; k++) R(e, x + 30, fy - 34 - k * 4, 1, 1, '#c8f0ff'); }
      lights.push({ x: x + 22, y: fy - 42, r: 60, color: '#5fd0e0', k: 0.6 });
      break;
    }
    case 'neon': {
      const y = fy - 96;
      const moon = [[12, 0, 12], [8, 1, 6], [5, 2, 4], [3, 3, 3], [2, 4, 3], [1, 5, 3], [1, 6, 2], [0, 7, 3], [0, 8, 3], [0, 9, 3], [0, 10, 3], [0, 11, 3], [1, 12, 2], [1, 13, 3], [2, 14, 3], [3, 15, 3], [5, 16, 4], [8, 17, 6], [12, 18, 12]];
      for (const [mx, my, mw] of moon) { R(c, x + 6 + mx, y + 4 + my, mw, 1, '#ffa0c0'); if (e) R(e, x + 6 + mx, y + 4 + my, mw, 1, '#ff7aa0'); }
      for (const [sx, sy] of [[30, 6], [34, 14], [27, 20]]) { R(c, x + sx, y + sy, 1, 1, '#fff0a0'); if (e) R(e, x + sx - 1, y + sy, 3, 1, '#fff6c0'); }
      lights.push({ x: x + 16, y: y + 14, r: 70, color: '#ff4f7a', k: 0.75 });
      break;
    }
    case 'arcade': {
      aoFloor(c, x, 30, fy);
      const ar = blk(c, x, fy - 70, 30, 70, '#2a2a6a');
      R(c, x + 2, fy - 68, 26, 8, '#c8402a'); R(c, x + 2, fy - 68, 26, 1, '#e8603a');
      R(c, x + 3, fy - 58, 24, 20, '#06060e'); R(c, x + 1, fy - 37, 28, 7, ar[3]); R(c, x + 1, fy - 37, 28, 1, ar[4]);
      R(c, x + 6, fy - 35, 2, 3, '#e84a3a'); R(c, x + 5, fy - 36, 4, 1, '#ff6a5a'); R(c, x + 14, fy - 34, 2, 2, '#4ae84a'); R(c, x + 19, fy - 34, 2, 2, '#e8d84a');
      R(c, x + 2, fy - 28, 26, 26, ar[1]); R(c, x + 11, fy - 22, 8, 6, '#1a1a2a'); R(c, x + 13, fy - 20, 4, 1, '#e8c040');
      if (e) { R(e, x + 3, fy - 67, 24, 6, '#ffd27a'); R(e, x + 4, fy - 57, 22, 18, '#2a4ac8'); R(e, x + 8, fy - 50, 4, 4, '#ffe24a'); R(e, x + 16, fy - 46, 3, 3, '#ff4a8a'); for (let k = 0; k < 5; k++) R(e, x + 5 + k * 4, fy - 41, 2, 1, '#8affc8'); }
      lights.push({ x: x + 15, y: fy - 48, r: 50, color: '#7ad0ff', k: 0.6 });
      break;
    }
  }
}

// ---- apartment interior
function wallpaper(c, x0, y0, w, h, base, kind, seed) {
  const r = ramp(base), g = rng(seed);
  const stains = Array.from({ length: 6 }, () => ({ x: g() * w, y: g() * h * 0.8, rx: 6 + g() * 22, ry: 4 + g() * 14 }));
  const peel = { x: 160 + g() * (w - 260), y: 20 + g() * 24, w: 12 + g() * 12, h: 8 + g() * 8 };
  tex(c, x0, y0, w, h, (x, y) => {
    const t = y < 24 ? (24 - y) / 24 : 0;
    let col = r[2];
    if (kind === 'stripe') col = x % 10 < 4 ? r[3] : x % 10 === 9 ? r[1] : r[2];
    else if (kind === 'diamond') { const u = (x + y) % 12, v = (x - y + 1200) % 12; col = u === 0 || v === 0 ? r[3] : r[2]; if (x % 12 === 6 && y % 12 === 0) col = r[4]; }
    else { const cx = (x % 14) - 7, cy = (y % 16) - 8, d = Math.abs(cx) + Math.abs(cy) * 0.8; col = d < 2 ? r[3] : (d > 4.5 && d < 5.6) ? r[3] : r[2]; }
    if (bayer(x, y) < t * 0.9) col = r[1];
    for (const s of stains) { const dx = (x - s.x) / s.rx, dy = (y - s.y) / s.ry; if (dx * dx + dy * dy < 1 && bayer(x, y) < 0.3) col = r[1]; }
    if (x > peel.x && x < peel.x + peel.w && y > peel.y && y < peel.y + peel.h) col = (x + y) % 5 === 0 ? '#9a8a74' : '#b8a88c';
    return col;
  });
  R(c, x0 + peel.x, y0 + peel.y + peel.h, peel.w, 1, r[0]); R(c, x0 + peel.x + peel.w, y0 + peel.y, 1, peel.h, r[0]);
}
function windowView(c, e, lights, x, y, w, h, seed) {
  const g = rng(seed), fr = ramp('#5a3a24');
  R(c, x - 5, y - 5, w + 10, h + 10, fr[1]); R(c, x - 4, y - 4, w + 8, h + 8, fr[2]); R(c, x - 4, y - 4, w + 8, 1, fr[4]);
  R(c, x - 7, y + h + 4, w + 14, 4, fr[2]); R(c, x - 7, y + h + 4, w + 14, 1, fr[4]); R(c, x - 6, y + h + 8, w + 12, 1, fr[0]);
  tex(c, x, y, w, h, (xx, yy) => bayer(xx, yy) < yy / h ? '#2a2038' : '#1a1428');
  for (let i = 0; i < 6; i++) {
    const bx = x + g() * w, bw = 8 + g() * 14, bh = 12 + g() * (h - 10);
    R(c, Math.max(x, bx), y + h - bh, Math.min(bw, x + w - bx), bh, i % 2 ? '#120e1a' : '#16121e');
    if (e) for (let k = 0; k < 7; k++) if (g() < 0.55) { const wx = bx + 2 + ((g() * (bw - 3)) | 0), wy = y + h - bh + 3 + ((g() * (bh - 5)) | 0); if (wx < x + w - 1) R(e, wx, wy, 1, 2, g() < 0.75 ? '#ffc870' : '#8ad8e8'); }
  }
  for (let k = 0; k < 8; k++) R(c, x + 3 + k, y + 3 + k * 2, 1, 2, 'rgba(255,240,220,0.10)');
  for (let k = 0; k < 12; k++) R(c, x + g() * w, y + g() * h, 1, 4 + g() * 6, 'rgba(180,200,230,0.18)');
  R(c, x + (w >> 1) - 1, y, 3, h, fr[2]); R(c, x + (w >> 1) - 1, y, 1, h, fr[3]); R(c, x, y + (h >> 1) - 1, w, 3, fr[2]); R(c, x, y + (h >> 1) - 1, w, 1, fr[3]);
  const cu = ramp(['#7a2a2a', '#3a5a4a', '#5a4a7a', '#8a6a3a'][(g() * 4) | 0]);
  for (const side of [-1, 1]) {
    const cx = side < 0 ? x - 14 : x + w + 2;
    for (let i = 0; i < 12; i++) R(c, cx + i, y - 6, 1, h + 14 - (side < 0 ? (12 - i) % 3 : i % 3), [cu[2], cu[3], cu[2], cu[1]][i % 4]);
    R(c, cx, y + 18, 12, 2, cu[0]); R(c, cx + 2, y + 17, 8, 1, '#d9a441');
  }
  R(c, x - 18, y - 9, w + 36, 2, '#3a3030'); R(c, x - 20, y - 10, 3, 4, '#b8903a'); R(c, x + w + 17, y - 10, 3, 4, '#b8903a');
  plantPot(c, x + 4, y + h + 4, seed, 0.6, 0);
  R(c, x + w - 12, y + h - 4, 3, 8, '#e8dcc0'); R(c, x + w - 11, y + h - 6, 1, 2, '#ffc070'); if (e) R(e, x + w - 11, y + h - 6, 1, 2, '#fff0a0');
  lights.push({ x: x + w - 11, y: y + h - 6, r: 22, color: '#ffb050', k: 0.45 });
  books(c, x + w - 28, y + h + 4, 12, seed + 4, 4, 6);
  const rr = ramp('#8a8a84');
  for (let i = 0; i < 10; i++) { R(c, x + 4 + i * (w - 8) / 10, y + h + 12, 3, 22, rr[2]); R(c, x + 4 + i * (w - 8) / 10, y + h + 12, 1, 22, rr[3]); }
  R(c, x + 3, y + h + 32, w - 6, 2, rr[1]); R(c, x + w - 2, y + h + 30, 4, 2, '#b8903a');
}
function ceilingBeam(c, x0, x1, top) {
  const br = ramp('#4a2c1a');
  R(c, x0, top, x1 - x0, 8, br[2]); R(c, x0, top, x1 - x0, 1, br[1]); R(c, x0, top + 7, x1 - x0, 1, br[0]);
  grain(c, x0, top + 1, x1 - x0, 6, '#4a2c1a', x0 + top);
  const pr = ramp('#6a6460');
  R(c, x0, top + 11, x1 - x0, 4, pr[2]); R(c, x0, top + 11, x1 - x0, 1, pr[4]); R(c, x0, top + 14, x1 - x0, 1, pr[1]);
  for (let x = x0 + 14; x < x1; x += 46) { R(c, x, top + 8, 2, 8, pr[0]); R(c, x - 1, top + 10, 4, 6, pr[1]); }
}
function coatHooks(c, x, y, seed) {
  const g = rng(seed);
  R(c, x, y, 30, 3, '#5a3420'); R(c, x, y, 30, 1, '#7a4a2c');
  for (let i = 0; i < 3; i++) R(c, x + 5 + i * 10, y + 3, 2, 3, '#b8903a');
  const cr = ramp(['#3a4a6a', '#6a3a2a', '#c8b088'][(g() * 3) | 0]);
  R(c, x + 3, y + 5, 9, 30, cr[2]); R(c, x + 3, y + 5, 2, 30, cr[1]); R(c, x + 10, y + 5, 2, 30, cr[3]); R(c, x + 6, y + 12, 1, 18, cr[1]);
  R(c, x + 14, y + 4, 10, 4, '#3a2a22'); R(c, x + 13, y + 7, 12, 2, '#2a1e18');
  R(c, x + 24, y + 6, 4, 10, '#a83a3a'); R(c, x + 25, y + 16, 2, 20, '#2a2020');
}
export function drawApartment(c, e, lights, apt, decor, opts = {}) {
  const fy = feetY(apt.floor), top = fy - CEIL, x0 = apt.x0, x1 = apt.x1, w = x1 - x0, A = apt.side === 'A';
  const at = (off, ww = 0) => (A ? x0 + off : x1 - off - ww);
  const seed = apt.floor * 131 + x0;
  wallpaper(c, x0, top, w, CEIL, apt.wall, apt.paper, seed);
  // wainscot with raised panels, chair rail and skirting
  const wr = ramp(apt.wall), pr = ramp(wr[1]);
  R(c, x0, fy - 36, w, 36, pr[2]);
  for (let x = x0 + 4; x < x1 - 18; x += 26) { R(c, x, fy - 30, 22, 20, pr[1]); R(c, x + 1, fy - 29, 20, 18, pr[2]); R(c, x + 1, fy - 29, 20, 1, pr[3]); R(c, x + 1, fy - 29, 1, 18, pr[3]); }
  R(c, x0, fy - 38, w, 3, wr[3]); R(c, x0, fy - 38, w, 1, wr[4]); R(c, x0, fy - 35, w, 1, wr[0]);
  R(c, x0, fy - 7, w, 7, '#3a2216'); R(c, x0, fy - 7, w, 1, '#5a3824');
  ceilingBeam(c, x0, x1, top);
  windowView(c, e, lights, at(128, 64), top + 26, 64, 54, seed);
  frame(c, at(22, 18), top + 30, 18, 14, seed % 4, seed + 1, true);
  frame(c, at(46, 14), top + 26, 14, 20, (seed >> 1) % 4, seed + 2, false);
  frame(c, at(66, 22), top + 34, 22, 14, (seed >> 2) % 4, seed + 3, seed % 2 === 0);
  const ck = at(206, 10);
  R(c, ck, top + 30, 10, 10, '#3a2a20'); R(c, ck + 1, top + 31, 8, 8, '#e8dcc0'); R(c, ck + 4, top + 32, 1, 4, '#1a1010'); R(c, ck + 5, top + 35, 3, 1, '#1a1010');
  const sw = at(w - 46, 4);
  R(c, sw, top + 62, 4, 6, '#d8d0c0'); R(c, sw + 1, top + 63, 2, 2, '#9a9080');
  R(c, sw, fy - 24, 5, 4, '#d8d0c0'); R(c, sw + 1, fy - 23, 1, 1, '#3a3030'); R(c, sw + 3, fy - 23, 1, 1, '#3a3030');
  for (let k = 0; k < 16; k++) R(c, sw + 2 + Math.round(Math.sin(k / 3) * 2), fy - 20 + k, 1, 1, '#1a1414');
  // door to the stairwell
  const dx = aptDoorX(apt) - 13, dr = ramp('#5a2e1e');
  R(c, dx - 4, fy - 80, 34, 80, dr[0]); R(c, dx - 3, fy - 79, 32, 79, dr[3]); R(c, dx, fy - 76, 26, 76, dr[2]);
  R(c, dx + 3, fy - 72, 20, 28, dr[1]); R(c, dx + 4, fy - 71, 18, 26, dr[2]); R(c, dx + 4, fy - 71, 18, 1, dr[3]);
  R(c, dx + 3, fy - 38, 20, 32, dr[1]); R(c, dx + 4, fy - 37, 18, 30, dr[2]); R(c, dx + 4, fy - 37, 18, 1, dr[3]);
  R(c, A ? dx + 21 : dx + 3, fy - 42, 2, 3, '#d8b050'); R(c, dx + 12, fy - 64, 2, 2, '#1a1010');
  R(c, dx + 6, fy - 88, 14, 7, '#1a1010'); text(c, apt.id, dx + 9, fy - 87, '#d9a441');
  R(c, dx - 2, fy - 2, 30, 2, '#6a5a3a'); for (let i = 0; i < 30; i += 3) R(c, dx - 2 + i, fy - 2, 1, 2, '#4a3a24');
  R(c, A ? dx - 30 : dx + 40, fy - 4, 7, 4, '#2a1a14'); R(c, A ? dx - 22 : dx + 48, fy - 4, 7, 4, '#3a2418');
  bulb(c, e, lights, (x0 + x1) >> 1, top + 26, { from: top + 15, shade: opts.shade || '#2e4a3e', r: 150, color: opts.lampColor || '#ffc070', k: 1 });
  const placed = (decor || []).filter(d => d.placed && ITEMS[d.k]);
  for (const d of placed.filter(d => ITEMS[d.k].layer === 'rug')) item(c, e, d.k, d.x, fy, { lights });
  for (const d of placed.filter(d => ITEMS[d.k].layer === 'wall')) item(c, e, d.k, d.x, fy, { lights });
  for (const b of baseFurniture(apt)) {
    const flip = !A && b.k === 'bed'; // headboard against the outer wall on both sides
    if (flip) { c.save(); c.translate(2 * b.x + b.w, 0); c.scale(-1, 1); }
    item(c, e, b.k, b.x, fy, { lights, cosy: opts.cosy });
    if (flip) c.restore();
    if (b.k === 'bed') item(c, e, 'nightstand', A ? b.x + 102 : b.x - 26, fy, { lights });
  }
  for (const d of placed.filter(d => ITEMS[d.k].layer === 'floor')) item(c, e, d.k, d.x, fy, { lights });
}

// ---- building pieces
function bricks(c, x, y, w, h, base, seed, dark = 1) {
  const g = rng(seed), r = ramp(base), m = ramp('#2c1814'), vals = new Map();
  tex(c, x, y, w, h, (xx, yy) => {
    const row = Math.floor(yy / 5), off = row % 2 ? 6 : 0, bx = Math.floor((xx + off) / 12);
    if (yy % 5 === 4 || (xx + off) % 12 === 11) return dark < 1 ? m[1] : m[2];
    const k = row * 1000 + bx;
    if (!vals.has(k)) vals.set(k, g());
    const v = vals.get(k);
    let i = v < 0.15 ? 1 : v > 0.88 ? 3 : 2;
    if (yy % 5 === 0) i = Math.min(4, i + 1);
    if (dark < 1 && bayer(xx, yy) > dark) i = Math.max(0, i - 1);
    return r[i];
  });
}
function slab(c, x0, x1, fy) {
  const r = ramp('#5a4c46');
  R(c, x0, fy, x1 - x0, 10, r[2]); R(c, x0, fy + 1, x1 - x0, 1, r[3]); R(c, x0, fy + 8, x1 - x0, 2, r[1]);
  R(c, x0, fy, x1 - x0, 2, '#6a4028'); R(c, x0, fy, x1 - x0, 1, '#8a5a36');
  for (let x = x0 + 7; x < x1; x += 19) R(c, x, fy + 4, 4, 2, r[1]);
  for (const cx of [x0 - 8, x1]) { R(c, cx, fy - 1, 8, 12, r[2]); R(c, cx, fy - 1, 8, 1, r[4]); R(c, cx, fy + 10, 8, 1, r[0]); R(c, cx + 2, fy + 4, 4, 2, r[1]); }
}
function lampPost(c, e, lights, x, broken) {
  const ir = ramp('#2e2c34');
  R(c, x - 5, GROUND - 8, 11, 8, ir[1]); R(c, x - 4, GROUND - 9, 9, 1, ir[3]); R(c, x - 3, GROUND - 14, 7, 6, ir[2]);
  R(c, x - 1, GROUND - 132, 4, 120, ir[2]); R(c, x - 1, GROUND - 132, 1, 120, ir[3]); R(c, x + 2, GROUND - 132, 1, 120, ir[1]);
  for (const ry of [GROUND - 60, GROUND - 100]) { R(c, x - 2, ry, 6, 3, ir[1]); R(c, x - 2, ry, 6, 1, ir[3]); }
  for (let i = 0; i < 22; i++) R(c, x + 1 + i, GROUND - 132 - Math.round(Math.sin(i / 22 * Math.PI) * 10), 2, 2, ir[2]);
  R(c, x + 18, GROUND - 132, 2, 6, ir[1]);
  R(c, x + 13, GROUND - 126, 12, 3, ir[1]); R(c, x + 14, GROUND - 123, 10, 9, '#3a3a40'); R(c, x + 15, GROUND - 122, 8, 7, broken ? '#6a6050' : '#fff0c0'); R(c, x + 13, GROUND - 114, 12, 2, ir[1]);
  if (e && !broken) { R(e, x + 15, GROUND - 122, 8, 7, '#fff6d8'); R(e, x + 14, GROUND - 113, 10, 1, 'rgba(255,220,150,0.6)'); }
  lights.push({ x: x + 19, y: GROUND - 116, r: 150, color: '#ffc27a', k: 1.2, cone: true, lamp: true, id: 'lamp' + x });
}
function hydrant(c, x) { const r = ramp('#a8322a'); R(c, x, GROUND - 16, 10, 16, r[2]); R(c, x, GROUND - 16, 2, 16, r[3]); R(c, x + 8, GROUND - 16, 2, 16, r[1]); R(c, x - 2, GROUND - 18, 14, 3, r[3]); R(c, x + 2, GROUND - 22, 6, 4, r[2]); R(c, x - 3, GROUND - 11, 3, 4, r[1]); R(c, x + 10, GROUND - 11, 3, 4, r[1]); R(c, x - 1, GROUND - 2, 12, 2, r[0]); }
function bin(c, x) { const r = ramp('#3a4a3e'); R(c, x, GROUND - 26, 18, 26, r[2]); for (let i = 2; i < 18; i += 4) R(c, x + i, GROUND - 24, 1, 22, r[1]); R(c, x - 1, GROUND - 28, 20, 3, r[3]); R(c, x + 2, GROUND - 34, 12, 6, '#1a1a1e'); R(c, x + 4, GROUND - 35, 5, 2, '#2a2a30'); R(c, x + 14, GROUND - 31, 6, 3, '#c8b890'); }
function bicycle(c, x) {
  const ink = '#1a1618';
  for (const wx of [x + 8, x + 40]) for (let a = 0; a < 6.28; a += 0.12) R(c, wx + Math.cos(a) * 9, GROUND - 10 + Math.sin(a) * 9, 1, 1, ink);
  for (let i = 0; i < 32; i++) R(c, x + 8 + i, GROUND - 10 - Math.round(i * 0.35), 1, 1, '#7a2a2a');
  for (let i = 0; i < 12; i++) R(c, x + 22 + i * 0.4, GROUND - 10 - i, 1, 1, '#7a2a2a');
  R(c, x + 20, GROUND - 23, 7, 2, '#2a1a14'); R(c, x + 36, GROUND - 26, 2, 8, ink); R(c, x + 33, GROUND - 26, 8, 1, ink);
  R(c, x + 30, GROUND - 22, 12, 6, '#6a4a2a'); for (let k = 0; k < 4; k++) R(c, x + 31 + k * 3, GROUND - 25, 2, 3, ['#d84a3a', '#e8c040', '#5a8a3a', '#e8e0d0'][k]);
}
function aframe(c, x) { const r = ramp('#2a2420'); for (let i = 0; i < 30; i++) R(c, x + 4 + i * 0.2, GROUND - 30 + i, 22 - i * 0.4, 1, r[2]); R(c, x + 6, GROUND - 28, 16, 18, '#1a1a1a'); scribble(c, x + 8, GROUND - 24, 12, 5, '#e8e0d0', x, 3); R(c, x + 9, GROUND - 26, 10, 1, '#e8a060'); }

// The whole static world. c = albedo, e = emissive, f = foreground (drawn over people). Returns the lights.
export function drawWorld(c, e, state, f) {
  const lights = [], prog = state.progress || {};
  c.clearRect(0, 0, WW, WH); if (e) e.clearRect(0, 0, WW, WH); if (f) f.clearRect(0, 0, WW, WH);
  drawLeftBlock(c, e, lights, prog.mural || 0);
  drawShop(c, e, lights, f);
  drawNoodleBar(c, e, lights, f);
  for (const apt of APTS) { const res = (state.homes || {})[apt.id] || {}; drawApartment(c, e, lights, apt, res.items, { cosy: res.cosy, lampColor: res.lamp }); }
  drawStairs(c, e, lights);
  for (const fl of [1, 2, 3]) slab(c, BX0, BX1, feetY(fl));
  for (const px of [BX0, BX1 - 6]) bricks(c, px, feetY(ROOF) - 14, 6, GROUND - feetY(ROOF) + 14, '#7a3a2a', px);
  for (const px of [STAIR_X0, STAIR_X1 - 4]) bricks(c, px, feetY(ROOF) + 10, 4, GROUND - feetY(ROOF) - 10, '#6a3a2c', px + 3);
  const dp = ramp('#4a4a52');
  R(c, BX1 + 6, feetY(ROOF) - 6, 5, GROUND - feetY(ROOF) + 6, dp[2]); R(c, BX1 + 6, feetY(ROOF) - 6, 1, GROUND - feetY(ROOF) + 6, dp[3]);
  for (let y = feetY(ROOF) + 20; y < GROUND; y += 60) R(c, BX1 + 4, y, 9, 3, dp[1]);
  R(c, BX1 + 4, GROUND - 6, 12, 6, dp[2]);
  const iv = rng(77), lr = ramp('#4f7a34');
  for (let i = 0; i < 260; i++) R(c, BX0 - 6 + iv() * 14, feetY(ROOF) - 8 + Math.pow(iv(), 1.4) * 260, 2, 2, iv() < 0.3 ? lr[3] : iv() < 0.5 ? lr[1] : lr[2]);
  drawRoof(c, e, lights, prog.garden || 0);

  // street: cobbled pavement, kerb, wet road
  tex(c, 0, GROUND, WW, CURB - GROUND, (x, y) => {
    const row = Math.floor(y / 5), off = row % 2 ? 9 : 0;
    if ((x + off) % 18 === 0 || y % 5 === 0) return '#3a302e';
    const h = Math.sin((Math.floor((x + off) / 18) * 31 + row * 17) * 12.9898) * 43758.5, v = h - Math.floor(h);
    return y % 5 === 1 ? (v < 0.3 ? '#6a5c56' : '#625450') : v < 0.25 ? '#4a3e3a' : v > 0.85 ? '#5a4c48' : '#524440';
  });
  R(c, 0, CURB, WW, 3, '#7a6a62'); R(c, 0, CURB, WW, 1, '#9a8a80'); R(c, 0, CURB + 3, WW, 2, '#241c1c');
  tex(c, 0, CURB + 5, WW, WH - CURB - 5, (x, y) => { const h = Math.sin((x * 7 + y * 131) * 12.9898) * 43758.5, v = h - Math.floor(h); return v < 0.07 ? '#2a2426' : v > 0.95 ? '#141012' : '#1c1719'; });
  for (let x = 30; x < WW; x += 90) R(c, x, WH - 14, 40, 3, '#6a5a3a');
  R(c, 620, CURB + 14, 30, 6, '#2a2426'); for (let i = 0; i < 6; i++) R(c, 624 + i * 4, CURB + 16, 2, 2, '#1a1416');
  R(c, 700, CURB - 2, 18, 3, '#1a1416'); for (let i = 0; i < 6; i++) R(c, 701 + i * 3, CURB - 2, 1, 3, '#3a3234');
  lampPost(c, e, lights, 236, state.lampBroken);
  lampPost(c, e, lights, 1158, false);
  lampPost(c, e, lights, 1640, false);
  hydrant(c, 214); bin(c, 1232); bicycle(c, 1530); aframe(c, 1192);
  plantPot(c, 742, GROUND, 10, 1.2, 1);
  drawLot(c, e, lights, prog.park || 0);
  drawBoard(c, e, lights);
  drawLaundry(c, e, lights);
  // overhead cables
  for (const [xa, ya, xb, yb, sag] of [[0, 120 + D, BX0, 150 + D, 18], [BX1, 140 + D, 1530, 110 + D, 22], [BX1, 170 + D, 1530, 150 + D, 16], [200, 60 + D, BX0, 90 + D, 12]])
    for (let i = 0; i <= 160; i++) { const t = i / 160; R(c, xa + (xb - xa) * t, ya + (yb - ya) * t + Math.sin(t * Math.PI) * sag, 1, 1, '#141012'); }
  return lights;
}

function drawLeftBlock(c, e, lights, mural) {
  bricks(c, 0, 30 + D, 352, GROUND - 30 - D, '#5a2e26', 11, 0.7);
  R(c, 0, 22 + D, 352, 10, '#3a2620'); R(c, 0, 22 + D, 352, 1, '#5a3a30'); R(c, 0, 31 + D, 352, 2, '#24140f');
  const g = rng(5);
  for (let fl = 0; fl < 4; fl++) for (let i = 0; i < 5; i++) {
    const wx = 14 + i * 64, wy = 52 + D + fl * 82; if (wy > 300 + D) continue;
    const fr = ramp('#3a2a24');
    R(c, wx - 3, wy - 6, 40, 4, fr[3]); R(c, wx - 3, wy - 6, 40, 1, fr[4]);
    R(c, wx - 1, wy - 1, 36, 46, fr[0]); R(c, wx, wy, 34, 44, '#120e18');
    const lit = g(), col = lit < 0.12 ? '#5a98a8' : '#b8783a';
    if (e && lit < 0.45) {
      R(e, wx, wy, 34, 44, col); R(e, wx, wy + 22, 34, 22, lit < 0.12 ? '#4a8898' : '#a06830'); R(e, wx + 2, wy + 2, 12, 18, 'rgba(255,230,180,0.25)');
      if (lit < 0.3) { R(e, wx + 6, wy + 14, 7, 30, 'rgba(30,14,8,0.85)'); R(e, wx + 7, wy + 8, 5, 6, 'rgba(30,14,8,0.85)'); }
      R(e, wx + 20, wy + 2, 12, 30, 'rgba(120,40,40,0.45)');
      lights.push({ x: wx + 17, y: wy + 24, r: 44, color: col, k: 0.35 });
    }
    R(c, wx + 16, wy, 2, 44, fr[2]); R(c, wx, wy + 21, 34, 2, fr[2]);
    R(c, wx - 4, wy + 44, 42, 4, fr[2]); R(c, wx - 4, wy + 44, 42, 1, fr[4]);
    if (g() < 0.35) { const ar = ramp('#8a8a88'); R(c, wx + 4, wy + 48, 26, 14, ar[2]); R(c, wx + 4, wy + 48, 26, 1, ar[4]); for (let k = 0; k < 6; k++) R(c, wx + 7 + k * 4, wy + 51, 2, 9, ar[1]); for (let k = 0; k < 8; k++) R(c, wx + 33, wy + 52 + k * 3, 1, 2, '#1a1a1a'); }
    else if (g() < 0.4) { plantPot(c, wx + 2, wy + 44, wx + wy, 0.8, 2); plantPot(c, wx + 20, wy + 44, wx * 3 + wy, 0.7, 0); }
  }
  const fe = '#1e1618';
  for (let fl = 0; fl < 3; fl++) { const y = 128 + D + fl * 82; R(c, 82, y, 70, 3, fe); for (let x = 82; x < 152; x += 4) R(c, x, y - 14, 1, 14, fe); R(c, 82, y - 15, 70, 2, fe); for (let k = 0; k < 13; k++) R(c, 92 + k * 4, y + 3 + k * 6, 5, 1, fe); R(c, 90, y + 3, 1, 80, fe); }
  // shuttered repair shop
  const sr = ramp('#4a4442');
  R(c, 8, GROUND - 92, 120, 92, sr[1]); for (let y = GROUND - 84; y < GROUND; y += 4) { R(c, 12, y, 112, 3, sr[2]); R(c, 12, y, 112, 1, sr[3]); }
  R(c, 4, GROUND - 106, 128, 14, '#4a2618'); R(c, 4, GROUND - 106, 128, 1, '#6a3a24'); text(c, 'REPAIRS', 40, GROUND - 102, '#d8a850', 2);
  for (const [px2, col] of [[140, '#c84a3a'], [166, '#e8c050']]) { R(c, px2, GROUND - 92, 22, 30, '#e8dcc0'); R(c, px2 + 1, GROUND - 91, 20, 16, col); R(c, px2 + 3, GROUND - 72, 16, 1, '#2a2020'); R(c, px2 + 3, GROUND - 69, 12, 1, '#2a2020'); }
  // bus stop shelter with a lightbox and bench
  const st = ramp('#2e3a42');
  R(c, 30, GROUND - 92, 168, 8, st[2]); R(c, 30, GROUND - 92, 168, 1, st[4]); R(c, 30, GROUND - 85, 168, 1, st[0]);
  for (const px2 of [36, 192]) { R(c, px2, GROUND - 84, 4, 84, st[1]); R(c, px2, GROUND - 84, 1, 84, st[3]); }
  R(c, 40, GROUND - 84, 152, 56, 'rgba(140,190,210,0.10)'); for (let k = 0; k < 14; k++) R(c, 44 + k * 2, GROUND - 80 + k * 3, 1, 3, 'rgba(220,240,255,0.18)');
  R(c, 44, GROUND - 80, 30, 52, '#14181e');
  if (e) { R(e, 46, GROUND - 78, 26, 48, '#b8dce8'); R(e, 48, GROUND - 76, 22, 20, '#3a7aa0'); R(e, 52, GROUND - 72, 14, 12, '#f0c070'); for (let k = 0; k < 6; k++) R(e, 48, GROUND - 52 + k * 3, 22, 1, '#5a8aa0'); }
  lights.push({ x: 59, y: GROUND - 54, r: 60, color: '#a8d8e8', k: 0.6 });
  const bw = ramp('#7a5030');
  R(c, 90, GROUND - 24, 70, 4, bw[2]); R(c, 90, GROUND - 24, 70, 1, bw[4]); R(c, 90, GROUND - 38, 70, 3, bw[2]); R(c, 90, GROUND - 38, 70, 1, bw[4]);
  for (const lx of [94, 154]) R(c, lx, GROUND - 40, 3, 40, '#2a2a30');
  // mural wall
  const mw = ramp('#6a625a');
  tex(c, 250, GROUND - 130, 102, 130, (x, y) => (y % 22 === 21 || (x + (Math.floor(y / 22) % 2) * 25) % 50 === 49) ? mw[1] : bayer(x, y) < 0.12 ? mw[3] : mw[2]);
  R(c, 250, GROUND - 132, 102, 3, mw[4]);
  drawMural(c, 254, GROUND - 124, mural);
}
function drawMural(c, x, y, p) {
  const w = 94;
  if (p <= 0) { for (let i = 0; i < 4; i++) R(c, x + 10 + i * 20, y + 30 + (i * 13) % 50, 8, 2, '#4a443e'); return; }
  if (p < 0.34) {
    for (let i = 0; i < w; i += 2) R(c, x + i, y + 70 + Math.round(Math.sin(i / 10) * 4), 1, 1, '#d8d0c0');
    for (let a = 0; a < 6.28; a += 0.15) R(c, x + 60 + Math.cos(a) * 14, y + 34 + Math.sin(a) * 14, 1, 1, '#d8d0c0');
    return;
  }
  tex(c, x, y, w, 70, (xx, yy) => ['#2a2050', '#4a2a6a', '#8a3a6a', '#d0603a', '#f0a050'][Math.min(4, Math.floor(yy / 70 * 5 + bayer(xx, yy) * 0.9))]);
  for (let a = 0; a < 6.28; a += 0.05) for (let rr = 0; rr < 13; rr++) R(c, x + 60 + Math.cos(a) * rr, y + 50 + Math.sin(a) * rr * 0.9, 1, 1, rr < 9 ? '#ffd070' : '#f0a050');
  if (p >= 0.67) {
    tex(c, x, y + 70, w, 46, (xx, yy) => (yy % 4 === 0 && (xx + yy * 3) % 9 < 4) ? '#4a8aaa' : bayer(xx, yy) < yy / 46 ? '#143a5a' : '#1e5a7a');
    for (let k = 0; k < 10; k++) R(c, x + 50 + k, y + 72 + k * 4, 22 - k * 2, 1, '#f0b040');
  }
  if (p >= 1) {
    for (const [bx, by] of [[14, 18], [28, 26], [20, 34]]) { R(c, x + bx, y + by, 4, 1, '#e8e0d0'); R(c, x + bx + 4, y + by - 1, 4, 1, '#e8e0d0'); }
    R(c, x + 16, y + 96, 26, 5, '#5a2a1a'); R(c, x + 18, y + 101, 22, 2, '#3a1a10'); R(c, x + 28, y + 76, 2, 20, '#2a1a10'); for (let k = 0; k < 16; k++) R(c, x + 30, y + 78 + k, Math.max(1, 12 - Math.abs(k - 8)), 1, '#e8dcc8');
  }
}
function drawShop(c, e, lights, f) {
  const x0 = 366, x1 = 722, fy = GROUND, top = fy - CEIL;
  const pw = ramp('#2e5248');
  tex(c, x0, top, x1 - x0, CEIL, (x, y) => { if (x % 16 === 15) return pw[0]; if (x % 16 === 0) return pw[3]; const t = y < 24 ? (24 - y) / 24 : 0; return bayer(x, y) < t ? pw[1] : (x % 16 < 3 ? pw[3] : pw[2]); });
  R(c, x0, fy - 30, x1 - x0, 30, '#3a2418'); R(c, x0, fy - 31, x1 - x0, 2, '#6a4428'); R(c, x0, fy - 31, x1 - x0, 1, '#8a5a34');
  ceilingBeam(c, x0, x1, top);
  // long shelves crowded with stock
  for (const sy of [fy - 66, fy - 92]) {
    R(c, x0 + 170, sy, 180, 3, '#6a4028'); R(c, x0 + 170, sy, 180, 1, '#9a6a3a'); R(c, x0 + 172, sy + 3, 2, 4, '#3a2014'); R(c, x0 + 344, sy + 3, 2, 4, '#3a2014');
    const g = rng(sy);
    let sx = x0 + 174;
    while (sx < x0 + 336) {
      const kind = (g() * 6) | 0;
      if (kind === 0) { R(c, sx + 3, sy - 4, 4, 4, '#3a2a22'); R(c, sx + 4, sy - 12, 2, 8, '#2a2018'); R(c, sx, sy - 20, 10, 8, ['#d8b070', '#c84a3a', '#4a8a7a'][(g() * 3) | 0]); R(c, sx + 1, sy - 21, 8, 1, '#f0d090'); sx += 14; }
      else if (kind === 1) { bottle(c, e, sx, sy, 10 + ((g() * 6) | 0), ['#3a6a5a', '#8a3a3a', '#c8a050', '#5a5a8a'][(g() * 4) | 0], { w: 5, label: g() < 0.5 ? '#e8dcc0' : null }); sx += 8; }
      else if (kind === 2) { R(c, sx, sy - 14, 12, 14, '#3a2a20'); R(c, sx + 1, sy - 13, 10, 10, '#e8dcc0'); R(c, sx + 5, sy - 11, 1, 4, '#1a1010'); R(c, sx + 5, sy - 8, 3, 1, '#1a1010'); sx += 15; }
      else if (kind === 3) { books(c, sx, sy, 16, sx, 8, 12); sx += 18; }
      else if (kind === 4) { jar(c, sx, sy, 8, 10, ['#c8b070', '#6a8a9a', '#a86a8a'][(g() * 3) | 0]); sx += 11; }
      else { frame(c, sx + 1, sy - 17, 12, 15, (g() * 4) | 0, sx, g() < 0.5); sx += 16; }
    }
  }
  // hanging lamps for sale at different heights
  const hang = [[40, 30, '#c84a3a'], [70, 18], [100, 40, '#d9a441'], [132, 24], [166, 34, '#4a8a7a'], [200, 14], [234, 28, '#e8dcc8'], [266, 20], [300, 36, '#8a4a8a'], [332, 22]];
  for (const [hx, len, shade] of hang) bulb(c, e, lights, x0 + hx, top + 15 + len, { from: top + 15, shade, r: shade ? 70 : 55, k: shade ? 0.55 : 0.5 });
  // parcel shelf
  const ps = ramp('#5a3420');
  R(c, x0 + 6, fy - 84, 3, 84, ps[1]); R(c, x0 + 54, fy - 84, 3, 84, ps[1]);
  for (const sy of [fy - 84, fy - 56, fy - 28]) { R(c, x0 + 6, sy, 51, 3, ps[2]); R(c, x0 + 6, sy, 51, 1, ps[4]); }
  parcel(c, x0 + 10, fy - 84, 16, 12, 1); parcel(c, x0 + 28, fy - 84, 22, 16, 2); parcel(c, x0 + 12, fy - 56, 24, 18, 3); parcel(c, x0 + 38, fy - 56, 14, 10, 4); parcel(c, x0 + 10, fy - 28, 18, 14, 5); parcel(c, x0 + 30, fy - 28, 22, 20, 6);
  parcel(c, x0 + 62, fy, 20, 16, 8); parcel(c, x0 + 64, fy - 16, 14, 10, 9);
  // counter with till, ledger and bell
  const ct = ramp('#5a2e1e');
  R(c, x0 + 92, fy - 34, 72, 34, ct[2]); R(c, x0 + 92, fy - 34, 1, 34, ct[3]); R(c, x0 + 163, fy - 34, 1, 34, ct[1]);
  for (let i = 0; i < 3; i++) { R(c, x0 + 96 + i * 22, fy - 30, 20, 26, ct[1]); R(c, x0 + 97 + i * 22, fy - 29, 18, 24, ct[2]); R(c, x0 + 97 + i * 22, fy - 29, 18, 1, ct[3]); }
  R(c, x0 + 88, fy - 38, 80, 5, '#9a6a3a'); R(c, x0 + 88, fy - 38, 80, 1, '#c89a5a'); R(c, x0 + 88, fy - 34, 80, 1, '#5a3420');
  const tl = ramp('#3e3c44'); R(c, x0 + 100, fy - 52, 24, 14, tl[2]); R(c, x0 + 100, fy - 52, 24, 1, tl[4]); R(c, x0 + 102, fy - 50, 20, 4, '#1a2a1a'); if (e) R(e, x0 + 103, fy - 49, 12, 2, '#7aff9a'); for (let k = 0; k < 4; k++) R(c, x0 + 103 + k * 5, fy - 44, 3, 2, '#6a6a72');
  R(c, x0 + 132, fy - 42, 14, 4, '#e8dcc0'); R(c, x0 + 133, fy - 41, 12, 1, '#a89878'); R(c, x0 + 152, fy - 43, 6, 5, '#c8a040'); R(c, x0 + 154, fy - 45, 2, 2, '#e8c060');
  // display floor: lamp, armchair, rolled rugs, record cabinet, mirror, palm
  item(c, e, 'lamp', x0 + 180, fy, { lights });
  const chr = ramp('#8a5a2a'); aoFloor(c, x0 + 206, 40, fy);
  R(c, x0 + 206, fy - 44, 40, 20, chr[2]); R(c, x0 + 206, fy - 44, 40, 1, chr[4]); R(c, x0 + 206, fy - 26, 40, 16, chr[1]); R(c, x0 + 210, fy - 26, 32, 6, chr[2]); R(c, x0 + 210, fy - 26, 32, 1, chr[3]); R(c, x0 + 204, fy - 34, 6, 24, chr[1]); R(c, x0 + 242, fy - 34, 6, 24, chr[1]); R(c, x0 + 210, fy - 10, 3, 10, '#3a2014'); R(c, x0 + 239, fy - 10, 3, 10, '#3a2014');
  for (let i = 0; i < 4; i++) { const rr = ramp(['#8a2e2a', '#2a4a6a', '#c8a050', '#5a3a6a'][i]); R(c, x0 + 254 + i * 7, fy - 56 + i * 3, 6, 56 - i * 3, rr[2]); R(c, x0 + 254 + i * 7, fy - 56 + i * 3, 2, 56 - i * 3, rr[3]); R(c, x0 + 254 + i * 7, fy - 56 + i * 3, 6, 2, rr[4]); }
  item(c, e, 'record', x0 + 284, fy, { lights });
  R(c, x0 + 322, fy - 64, 24, 62, '#5a3a20'); R(c, x0 + 324, fy - 62, 20, 58, '#6a8a98'); R(c, x0 + 326, fy - 60, 4, 40, 'rgba(255,255,255,0.25)');
  // storefront transom with gilded name; faint glass reflections
  R(c, x0, top + 16, x1 - x0, 14, '#1c1210'); R(c, x0, top + 16, x1 - x0, 1, '#3a2418'); R(c, x0, top + 29, x1 - x0, 1, '#0c0806');
  const nm = 'LAMPLIGHT SUPPLY', nx = x0 + ((x1 - x0 - textWidth(nm, 2)) >> 1);
  text(c, nm, nx, top + 19, '#d9a441', 2); if (e) text(e, nm, nx, top + 19, '#b88a30', 2);
  for (let i = 0; i < 5; i++) { const gx = x0 + 30 + i * 70; for (let k = 0; k < 18; k++) R(c, gx + k, top + 36 + k * 2, 1, 2, 'rgba(255,240,220,0.06)'); }
  if (f) { // striped awning drawn over people for depth
    const aw = ramp('#2e5a4a');
    for (let x = x0 - 4; x < x1 + 4; x++) { const s = Math.floor((x - x0) / 12) % 2; R(f, x, top + 2, 1, 12, s ? aw[2] : '#d8cbb0'); R(f, x, top + 14, 1, 2, s ? aw[1] : '#a89a80'); }
    for (let x = x0 - 4; x < x1 + 4; x += 12) { const s = Math.floor((x - x0) / 12) % 2; for (let k = 0; k < 6; k++) R(f, x + k, top + 16 + (k < 3 ? k : 5 - k), 12 - k * 2, 1, s ? aw[1] : '#a89a80'); }
  }
}
function drawNoodleBar(c, e, lights, f) {
  const x0 = 782, x1 = 1138, fy = GROUND, top = fy - CEIL;
  const ww = ramp('#3a2418');
  tex(c, x0, top, x1 - x0, 64, (x, y) => (x % 20 === 0 ? ww[0] : x % 20 === 1 ? ww[3] : (bayer(x, y) < (y < 20 ? (20 - y) / 20 : 0) ? ww[1] : ww[2])));
  tex(c, x0, top + 64, x1 - x0, CEIL - 64, (x, y) => (x % 8 === 7 || y % 8 === 7) ? '#6a7a6a' : (((x >> 3) + (y >> 3)) % 2 ? '#b8c4ac' : '#a4b498'));
  R(c, x0, top + 62, x1 - x0, 3, '#5a3a24'); R(c, x0, top + 62, x1 - x0, 1, '#8a5a34');
  ceilingBeam(c, x0, x1, top);
  // menu boards
  for (const [mx, mw] of [[x0 + 18, 56], [x0 + 82, 56], [x0 + 146, 40]]) { R(c, mx - 2, top + 34, mw + 4, 26, '#6a4428'); R(c, mx, top + 36, mw, 22, '#1e1a18'); scribble(c, mx + 3, top + 39, mw - 14, 6, '#e8dcc8', mx, 3); for (let k = 0; k < 6; k++) R(c, mx + mw - 8, top + 39 + k * 3, 5, 1, '#e8b860'); }
  // back shelves of bottles
  for (const sy of [top + 92, top + 76]) {
    R(c, x0 + 196, sy, 150, 2, '#6a4428'); R(c, x0 + 196, sy, 150, 1, '#9a6a3a');
    const g = rng(sy * 3);
    let bx = x0 + 198;
    while (bx < x0 + 340) { const col = ['#3a6a3a', '#7a2a2a', '#c8a050', '#2a3a6a', '#d8d0c0', '#5a2a4a', '#8a5a2a'][(g() * 7) | 0]; bottle(c, e, bx, sy, 7 + ((g() * 6) | 0), col, { w: 3 + ((g() * 2) | 0), label: g() < 0.4 ? '#e8dcc0' : null, glow: g() < 0.15 ? 'rgba(255,220,160,0.4)' : null }); bx += 6 + ((g() * 3) | 0); }
  }
  for (let i = 0; i < 5; i++) plate(c, x0 + 200, top + 60 - i * 3, 16, '#e8e0d0');
  for (let i = 0; i < 4; i++) { R(c, x0 + 226 + i * 12, top + 54, 10, 6, ['#c8402a', '#e8e0d0', '#2a4a6a', '#c8402a'][i]); R(c, x0 + 226 + i * 12, top + 54, 10, 1, '#fff2e0'); }
  R(c, x0 + 290, top + 44, 50, 1, '#8a9094'); for (let i = 0; i < 6; i++) { R(c, x0 + 293 + i * 8, top + 45, 1, 8 + (i % 2) * 3, '#7a7e82'); R(c, x0 + 291 + i * 8, top + 53 + (i % 2) * 3, 5, 3, '#9aa0a4'); }
  // cooking line at the far end
  const kx = x1 - 70;
  R(c, kx, fy - 40, 66, 6, '#2e2e34'); R(c, kx, fy - 40, 66, 1, '#4e4e56'); R(c, kx, fy - 34, 66, 34, '#3a3a42'); for (let i = 0; i < 3; i++) R(c, kx + 4 + i * 21, fy - 28, 18, 22, '#2a2a30');
  for (const [px2, pw2, ph2] of [[kx + 4, 18, 14], [kx + 26, 16, 10], [kx + 46, 16, 16]]) { const pr = ramp('#8a9298'); R(c, px2, fy - 40 - ph2, pw2, ph2, pr[2]); R(c, px2, fy - 40 - ph2, pw2, 1, pr[4]); R(c, px2, fy - 40 - ph2, 2, ph2, pr[3]); R(c, px2 + pw2 - 2, fy - 40 - ph2, 2, ph2, pr[1]); if (e) R(e, px2 + 1, fy - 40, pw2 - 2, 1, '#ff7a3a'); }
  lights.push({ x: kx + 30, y: fy - 42, r: 50, color: '#ff8a4a', k: 0.5 });
  R(c, kx, fy - 100, 60, 2, '#8a9094'); for (let i = 0; i < 5; i++) { R(c, kx + 4 + i * 12, fy - 98, 8, 12, '#efe6d6'); scribble(c, kx + 5 + i * 12, fy - 96, 6, 4, '#7a6a5a', i, 2); }
  // counter: timber top, red lacquer panels, bowls and chopsticks
  const cr = ramp('#8e2c24');
  R(c, x0 + 26, fy - 36, 230, 36, cr[2]); R(c, x0 + 26, fy - 36, 230, 2, cr[3]);
  for (let x = x0 + 32; x < x0 + 250; x += 22) { R(c, x, fy - 30, 18, 24, cr[1]); R(c, x + 1, fy - 29, 16, 22, cr[2]); R(c, x + 1, fy - 29, 16, 1, cr[3]); }
  R(c, x0 + 22, fy - 41, 238, 5, '#9a6a3a'); R(c, x0 + 22, fy - 41, 238, 1, '#d09a5a'); R(c, x0 + 22, fy - 37, 238, 1, '#5a3420');
  for (const bx of [x0 + 86, x0 + 146, x0 + 206]) { R(c, bx, fy - 47, 16, 6, '#e8e0d0'); R(c, bx + 1, fy - 48, 14, 1, '#d8a050'); R(c, bx + 12, fy - 54, 1, 8, '#6a3a1a'); R(c, bx + 14, fy - 54, 1, 8, '#6a3a1a'); }
  bottle(c, e, x0 + 120, fy - 41, 9, '#5a2a1a', { w: 4, cap: '#c8402a' }); bottle(c, e, x0 + 126, fy - 41, 7, '#c8a050', { w: 3, cap: '#e8e0d0' });
  for (const sx of SPOTS.stools) { const sr = ramp('#c8402a'); R(c, sx - 8, fy - 24, 18, 4, sr[2]); R(c, sx - 8, fy - 24, 18, 1, sr[4]); R(c, sx - 8, fy - 21, 18, 1, sr[0]); R(c, sx, fy - 20, 3, 18, '#3a3a40'); R(c, sx - 6, fy - 8, 15, 2, '#3a3a40'); R(c, sx - 7, fy - 2, 17, 2, '#2a2a30'); }
  plantPot(c, x0 + 6, fy, 31, 1.7, 1);
  // short cloth curtain, paper lanterns, dome lights
  for (let i = 0; i < 14; i++) { const nr = ramp('#2a3a6a'); R(c, x0 + 6 + i * 24, top + 16, 22, 14, nr[2]); R(c, x0 + 6 + i * 24, top + 16, 22, 1, nr[3]); R(c, x0 + 6 + i * 24 + 21, top + 17, 1, 13, nr[1]); }
  for (const lx of [x0 + 40, x0 + 150, x0 + 300]) {
    R(c, lx, top + 30, 1, 8, '#140c0c'); const lr = ramp('#c8322a');
    R(c, lx - 7, top + 38, 15, 20, lr[2]); R(c, lx - 9, top + 41, 19, 14, lr[2]); R(c, lx - 9, top + 41, 2, 14, lr[1]); R(c, lx + 8, top + 41, 2, 14, lr[1]); for (let k = 0; k < 4; k++) R(c, lx - 8, top + 42 + k * 4, 17, 1, lr[1]);
    R(c, lx - 5, top + 37, 11, 2, '#2a1a1a'); R(c, lx - 5, top + 58, 11, 2, '#2a1a1a'); R(c, lx, top + 60, 1, 6, '#e8c040');
    if (e) { R(e, lx - 6, top + 40, 13, 17, '#ff5a3a'); R(e, lx - 2, top + 43, 5, 10, '#ffc070'); }
    lights.push({ x: lx, y: top + 48, r: 80, color: '#ff6a3a', k: 0.75 });
  }
  for (const lx of [x0 + 96, x0 + 206]) bulb(c, e, lights, lx, top + 50, { from: top + 30, shade: '#1e2a4a', r: 110, k: 0.9 });
  const ns = 'NOODLES', nx = x0 + 216, ny = top + 40;
  R(c, nx - 4, ny - 3, textWidth(ns, 2) + 8, 16, '#140c0c'); text(c, ns, nx, ny, '#ff9a7a', 2); if (e) text(e, ns, nx, ny, '#ffb08a', 2);
  lights.push({ x: nx + 26, y: ny + 5, r: 70, color: '#ff6a4a', k: 0.6 });
  if (f) { // awning with marquee bulbs, over people
    const ar = ramp('#7a1e1e');
    R(f, x0 - 6, top - 2, x1 - x0 + 12, 10, ar[2]); R(f, x0 - 6, top - 2, x1 - x0 + 12, 1, ar[4]); R(f, x0 - 6, top + 7, x1 - x0 + 12, 2, ar[0]);
    for (let x = x0; x < x1; x += 10) { R(f, x + 2, top + 1, 4, 4, '#3a1a10'); R(f, x + 3, top + 2, 2, 2, '#ffe6a0'); if (e) R(e, x + 2, top + 1, 4, 4, '#fff0b8'); }
    for (let k = 0; k < 6; k++) lights.push({ x: x0 + 30 + k * 60, y: top + 4, r: 60, color: '#ffcf80', k: 0.6 });
  }
}
function drawStairs(c, e, lights) {
  const x0 = STAIR_X0 + 4, x1 = STAIR_X1 - 4, w = x1 - x0;
  for (let fl = 0; fl < ROOF; fl++) {
    const fy = feetY(fl), top = fy - CEIL, sw = ramp(fl === 0 ? '#4a3a34' : '#5a4a3e');
    tex(c, x0, top, w, CEIL, (x, y) => bayer(x, y) < (y < 30 ? (30 - y) / 30 : 0) * 0.9 ? sw[1] : (y % 40 === 0 ? sw[3] : sw[2]));
    R(c, x0, fy - 30, w, 30, sw[1]); R(c, x0, fy - 31, w, 1, sw[3]);
    const dir = fl % 2 ? -1 : 1;
    for (let s = 0; s < 24; s++) { const sx = dir > 0 ? x0 + 4 + s * 1.7 : x1 - 12 - s * 1.7, sy = fy - 6 - s * 5; R(c, sx, sy, 8, 3, '#7a6a5a'); R(c, sx, sy, 8, 1, '#9a8a78'); R(c, sx, sy + 3, 8, 2, '#3a2e28'); }
    for (let s = 0; s < 24; s += 3) R(c, dir > 0 ? x0 + 8 + s * 1.7 : x1 - 8 - s * 1.7, fy - 22 - s * 5, 1, 16, '#2a2020');
    for (let s = 0; s < 120; s++) R(c, dir > 0 ? x0 + 8 + s * 0.34 : x1 - 8 - s * 0.34, fy - 22 - s, 1, 1, '#5a3a24');
    bulb(c, e, lights, (x0 + x1) >> 1, top + 20, { from: top + 10, r: 60, k: 0.5, color: '#ffd8a0' });
    if (fl === 0) for (let i = 0; i < 4; i++) { R(c, x0 + 2 + i * 12, fy - 64, 11, 12, '#6a6a5a'); R(c, x0 + 3 + i * 12, fy - 63, 9, 1, '#8a8a7a'); R(c, x0 + 4 + i * 12, fy - 59, 7, 1, '#2a2a22'); R(c, x0 + 5 + i * 12, fy - 56, 5, 2, '#e8dcc0'); }
  }
  R(c, x0 + 6, GROUND - 92, w - 12, 12, '#1a1210'); text(c, 'NO 17', x0 + 10, GROUND - 89, '#d9a441');
}
function drawRoof(c, e, lights, garden) {
  const fy = feetY(ROOF);
  bricks(c, BX0 - 6, fy - 14, BX1 - BX0 + 12, 14, '#7a3a2a', 41);
  const cp = ramp('#6a5a52'); R(c, BX0 - 8, fy - 18, BX1 - BX0 + 16, 5, cp[2]); R(c, BX0 - 8, fy - 18, BX1 - BX0 + 16, 1, cp[4]); R(c, BX0 - 8, fy - 14, BX1 - BX0 + 16, 1, cp[0]);
  bricks(c, STAIR_X0, fy - 58, STAIR_X1 - STAIR_X0, 58, '#6a3a2c', 42); R(c, STAIR_X0 - 3, fy - 62, STAIR_X1 - STAIR_X0 + 6, 5, cp[2]); R(c, STAIR_X0 - 3, fy - 62, STAIR_X1 - STAIR_X0 + 6, 1, cp[4]);
  R(c, STAIR_X0 + 18, fy - 46, 24, 46, '#2a1c16'); R(c, STAIR_X0 + 20, fy - 44, 20, 44, '#3a2820'); R(c, STAIR_X0 + 36, fy - 24, 2, 3, '#d8b050');
  bulb(c, e, lights, STAIR_X0 + 30, fy - 54, { cord: false, r: 60, k: 0.55, color: '#ffd8a0' });
  const tx = 1020, tr = ramp('#6a4028');
  for (const lx of [tx + 4, tx + 26, tx + 50]) R(c, lx, fy - 40, 3, 40, '#2a2018');
  R(c, tx, fy - 42, 58, 4, '#2a2018');
  R(c, tx + 3, fy - 94, 52, 52, tr[2]); R(c, tx + 3, fy - 94, 3, 52, tr[3]); R(c, tx + 52, fy - 94, 3, 52, tr[1]); for (let y = fy - 88; y < fy - 42; y += 10) R(c, tx + 3, y, 52, 2, '#2a2018');
  for (let i = 0; i < 12; i++) R(c, tx - 2 + i * 5, fy - 104 + Math.abs(6 - i), 6, 10 - Math.abs(6 - i), '#3a2a20');
  R(c, 420, fy - 92, 2, 92, '#3a3a40'); R(c, 404, fy - 80, 34, 2, '#3a3a40'); R(c, 410, fy - 66, 22, 2, '#3a3a40'); R(c, 414, fy - 54, 14, 2, '#3a3a40'); if (e) R(e, 420, fy - 94, 2, 2, '#ff3a3a');
  lights.push({ x: 421, y: fy - 93, r: 16, color: '#ff3a3a', k: 0.7 });
  for (const vx of [470, 900]) { const vr = ramp('#5a5a5e'); R(c, vx, fy - 30, 10, 30, vr[2]); R(c, vx, fy - 30, 2, 30, vr[3]); R(c, vx - 3, fy - 34, 16, 4, vr[1]); R(c, vx - 3, fy - 34, 16, 1, vr[3]); }
  for (const ax of [830, 940]) { const acr = ramp('#8a8a88'); R(c, ax, fy - 28, 40, 28, acr[2]); R(c, ax, fy - 28, 40, 1, acr[4]); for (let k = 0; k < 8; k++) R(c, ax + 4 + k * 4, fy - 24, 2, 20, acr[1]); R(c, ax + 26, fy - 22, 10, 10, acr[0]); }
  if (garden <= 0) {
    R(c, 520, fy - 54, 2, 54, '#2a2018'); R(c, 700, fy - 54, 2, 54, '#2a2018');
    for (let i = 0; i < 180; i++) R(c, 520 + i, fy - 54 + Math.round(Math.sin(i / 180 * Math.PI) * 6), 1, 1, '#4a4038');
    for (const [sx, col, sw2, sh] of [[540, '#c84a3a', 20, 26], [574, '#e8dcc8', 18, 22], [604, '#3a5a8a', 24, 30], [646, '#d9a441', 16, 18], [668, '#6a3a6a', 14, 24]]) { const cr = ramp(col), yy = fy - 54 + Math.round(Math.sin((sx - 520) / 180 * Math.PI) * 6); R(c, sx, yy, sw2, sh, cr[2]); R(c, sx, yy, sw2, 2, cr[3]); R(c, sx + sw2 - 2, yy + 2, 2, sh - 2, cr[1]); R(c, sx + 2, yy - 1, 2, 2, '#c8b080'); R(c, sx + sw2 - 4, yy - 1, 2, 2, '#c8b080'); }
  }
  if (garden >= 0.34) for (let i = 0; i < 6; i++) { const px2 = 450 + i * 48; blk(c, px2, fy - 18, 40, 18, '#6a3a24'); R(c, px2 + 1, fy - 19, 38, 2, '#3a2418'); }
  if (garden >= 0.67) for (let i = 0; i < 6; i++) { const px2 = 450 + i * 48; plantPot(c, px2 + 6, fy - 18, i * 13, 1.0, i % 3); plantPot(c, px2 + 22, fy - 18, i * 17 + 3, 0.9, (i + 1) % 3); if (i % 2) for (let k = 0; k < 5; k++) R(c, px2 + 8 + k * 6, fy - 30 - (k % 2) * 4, 3, 3, k % 2 ? '#e84a3a' : '#f0c040'); }
  if (garden >= 1) {
    R(c, 740, fy - 60, 70, 60, 'rgba(170,220,210,0.22)'); for (let k = 0; k <= 7; k++) R(c, 740 + k * 10, fy - 60, 1, 60, '#7a9a90'); R(c, 740, fy - 60, 70, 2, '#9abab0');
    for (let i = 0; i < 380; i++) { const x = 420 + i, y = fy - 84 + Math.round(Math.sin(i / 380 * Math.PI) * 18); R(c, x, y, 1, 1, '#2a2018'); if (i % 12 === 5) { R(c, x - 1, y + 1, 3, 3, '#ffd27a'); if (e) R(e, x - 1, y + 1, 3, 3, '#ffe9a0'); } }
    for (let k = 0; k < 6; k++) lights.push({ x: 450 + k * 62, y: fy - 72, r: 60, color: '#ffd27a', k: 0.5 });
  }
}
function drawLot(c, e, lights, p) {
  const x0 = 1176, x1 = 1456;
  bricks(c, x0, GROUND - 150, x1 - x0, 150, '#5a2e26', 55, 0.75);
  R(c, x0, GROUND - 154, x1 - x0, 4, '#3a2620');
  for (let i = 0; i < 6; i++) { const gx = x0 + 20 + i * 44, gy = GROUND - 100 + (i % 3) * 14; for (let k = 0; k < 22; k++) R(c, gx + k, gy + Math.round(Math.sin(k / 3 + i) * 3), 2, 3, ['#4a6a9a', '#9a4a6a', '#6a9a4a', '#c8a040', '#8a5a9a', '#4a9a9a'][i]); }
  const g = rng(9), lr = ramp('#4f7a34');
  if (p < 0.34) {
    for (let i = 0; i < 40; i++) { const rr = ramp(g() < 0.5 ? '#4a3e38' : '#5a4e44'), w = 3 + g() * 8, h = 2 + g() * 6, x = x0 + g() * (x1 - x0); R(c, x, GROUND - h, w, h, rr[2]); R(c, x, GROUND - h, w, 1, rr[3]); }
    for (let i = 0; i < 60; i++) { const x = x0 + g() * (x1 - x0), h = 4 + g() * 12; for (let k = 0; k < h; k++) R(c, x + Math.sin(k / 3), GROUND - k, 1, 1, k > h - 3 ? lr[3] : lr[g() < 0.5 ? 1 : 2]); }
    R(c, x0 + 100, GROUND - 12, 22, 12, '#1a1a1a'); R(c, x0 + 104, GROUND - 9, 14, 6, '#2e2e2e'); R(c, x0 + 160, GROUND - 22, 30, 22, '#4a3a2a'); R(c, x0 + 160, GROUND - 22, 30, 2, '#6a5a44');
  } else {
    R(c, x0, GROUND - 6, x1 - x0, 6, '#4a3a2a');
    if (p >= 0.67) {
      for (let x = x0; x < x1; x++) R(c, x, GROUND - 8 - (x % 3 === 0 ? 2 : 0), 1, 8, x % 2 ? lr[2] : lr[1]);
      const bw = ramp('#7a5030'); R(c, x0 + 170, GROUND - 24, 60, 4, bw[2]); R(c, x0 + 170, GROUND - 24, 60, 1, bw[4]); R(c, x0 + 170, GROUND - 40, 60, 3, bw[2]); R(c, x0 + 172, GROUND - 42, 2, 42, '#2a2a30'); R(c, x0 + 226, GROUND - 42, 2, 42, '#2a2a30');
    }
    for (let i = 0; i < 18; i++) { const fx = x0 + 10 + i * 9; R(c, fx, GROUND - 16, 1, 8, lr[1]); R(c, fx - 1, GROUND - 18, 3, 3, ['#e84a6a', '#f0c040', '#e8e0f0', '#c86ad8'][i % 4]); }
  }
  if (p >= 1) {
    const tr = ramp('#4a2e1e'); R(c, x0 + 100, GROUND - 110, 10, 104, tr[2]); R(c, x0 + 100, GROUND - 110, 3, 104, tr[3]); R(c, x0 + 108, GROUND - 110, 2, 104, tr[1]);
    for (let i = 0; i < 520; i++) { const a = g() * 6.28, d = Math.sqrt(g()) * 54; R(c, x0 + 105 + Math.cos(a) * d * 1.3, GROUND - 140 + Math.sin(a) * d * 0.75, 3, 3, g() < 0.25 ? lr[3] : g() < 0.5 ? lr[1] : lr[2]); }
    for (let i = 0; i < 22; i++) { const bx = x0 + 50 + i * 5, by = GROUND - 110 + (i % 4) * 8; R(c, bx, by, 2, 2, '#ffd27a'); if (e) R(e, bx, by, 2, 2, '#ffe9a0'); }
    lights.push({ x: x0 + 105, y: GROUND - 110, r: 90, color: '#ffd27a', k: 0.55 });
  }
  if (p < 0.67) {
    R(c, x0, GROUND - 64, x1 - x0, 2, '#4a4a52'); R(c, x0, GROUND - 2, x1 - x0, 2, '#4a4a52');
    for (let x = x0; x < x1; x += 6) for (let k = 0; k < 60; k += 6) { R(c, x + (k % 12 ? 3 : 0), GROUND - 62 + k, 1, 1, '#5a5a62'); R(c, x + (k % 12 ? 2 : 1), GROUND - 61 + k, 1, 1, '#5a5a62'); R(c, x + (k % 12 ? 1 : 2), GROUND - 60 + k, 1, 1, '#3a3a42'); R(c, x + (k % 12 ? 0 : 3), GROUND - 59 + k, 1, 1, '#3a3a42'); }
    for (let x = x0; x <= x1; x += 70) { R(c, x, GROUND - 68, 3, 68, '#3a3a42'); R(c, x, GROUND - 68, 1, 68, '#5a5a62'); }
    blk(c, x0 + 190, GROUND - 52, 64, 26, '#d8cbb0'); text(c, 'TO LET', x0 + 199, GROUND - 46, '#8a2e2a', 2);
  }
}
function drawBoard(c, e, lights) {
  const x = SPOTS.board.x - 22, wr = ramp('#4a2e1e');
  R(c, x + 4, GROUND - 72, 4, 72, wr[1]); R(c, x + 38, GROUND - 72, 4, 72, wr[1]);
  R(c, x - 2, GROUND - 92, 50, 6, wr[2]); R(c, x - 2, GROUND - 92, 50, 1, wr[4]);
  blk(c, x, GROUND - 86, 46, 40, '#9a7444');
  const g = rng(3);
  for (let i = 0; i < 9; i++) { const nx = x + 3 + (i % 3) * 14 + ((g() * 3) | 0), ny = GROUND - 83 + ((i / 3) | 0) * 12 + ((g() * 2) | 0); R(c, nx, ny, 11, 10, ['#e8dcc8', '#f0d070', '#e8a8a8', '#a8d8e8', '#c8e8a8'][(g() * 5) | 0]); R(c, nx + 4, ny, 3, 1, '#c8322a'); scribble(c, nx + 1, ny + 3, 9, 3, 'rgba(40,30,30,0.55)', i * 7, 2); }
  R(c, x + 19, GROUND - 100, 8, 6, '#3a3a40'); R(c, x + 20, GROUND - 95, 6, 2, '#fff0c0'); if (e) R(e, x + 20, GROUND - 95, 6, 2, '#fff6d8');
  lights.push({ x: x + 23, y: GROUND - 90, r: 50, color: '#ffe0a0', k: 0.55, cone: true });
}
function drawLaundry(c, e, lights) {
  const x0 = 1530, x1 = WW;
  bricks(c, x0, 20 + D, x1 - x0, GROUND - 20 - D, '#5e3a2e', 61, 0.75);
  R(c, x0, 12 + D, x1 - x0, 10, '#3a2620'); R(c, x0, 12 + D, x1 - x0, 1, '#5a3a30');
  const g = rng(31);
  for (let fl = 0; fl < 4; fl++) for (let i = 0; i < 3; i++) {
    const wx = x0 + 20 + i * 72, wy = 40 + D + fl * 82; if (wy > 280 + D) continue;
    const fr = ramp('#3a2a24');
    R(c, wx - 3, wy - 6, 46, 4, fr[3]); R(c, wx - 1, wy - 1, 42, 48, fr[0]); R(c, wx, wy, 40, 46, '#120e18');
    const v = g();
    if (e && v < 0.5) { const col = v < 0.12 ? '#5a98a8' : v < 0.22 ? '#a8587a' : '#b8783a'; R(e, wx, wy, 40, 46, col); R(e, wx + 24, wy + 2, 14, 40, 'rgba(60,30,30,0.5)'); if (v < 0.35) R(e, wx + 6, wy + 18, 8, 28, 'rgba(20,10,8,0.8)'); lights.push({ x: wx + 20, y: wy + 24, r: 46, color: col, k: 0.32 }); }
    R(c, wx + 19, wy, 2, 46, fr[2]); R(c, wx, wy + 22, 40, 2, fr[2]); R(c, wx - 4, wy + 46, 48, 4, fr[2]); R(c, wx - 4, wy + 46, 48, 1, fr[4]);
    if (g() < 0.5) { for (let k = 0; k < 5; k++) R(c, wx + 2 + k * 8, wy + 52, 6, 10 + (k % 2) * 4, ramp(['#c84a3a', '#e8dcc8', '#3a5a8a', '#d9a441'][(k + i) % 4])[2]); R(c, wx, wy + 51, 40, 1, '#2a2a2a'); }
  }
  const lx = x0 + 10, lw = 214, top = GROUND - 110;
  tex(c, lx, top, lw, 110, (x, y) => (x % 12 === 11 || y % 12 === 11) ? '#7a8a84' : '#98aaa2');
  for (let i = 0; i < 6; i++) {
    const mx = lx + 8 + i * 34, mr = ramp('#e8ece8');
    R(c, mx, GROUND - 44, 30, 44, mr[2]); R(c, mx, GROUND - 44, 30, 1, mr[4]); R(c, mx + 29, GROUND - 43, 1, 43, mr[1]); R(c, mx, GROUND - 1, 30, 1, mr[0]);
    R(c, mx + 3, GROUND - 42, 24, 5, '#c8cec8'); R(c, mx + 5, GROUND - 41, 6, 3, '#3a4a4a'); if (e) R(e, mx + 6, GROUND - 40, 4, 1, '#7affa0');
    for (let a = 0; a < 6.28; a += 0.2) R(c, mx + 15 + Math.cos(a) * 10, GROUND - 22 + Math.sin(a) * 10, 2, 2, '#6a7478');
    R(c, mx + 7, GROUND - 30, 16, 16, '#3a5a6a'); R(c, mx + 9, GROUND - 28, 12, 12, i % 2 ? '#5a8a9a' : '#8a5a7a'); R(c, mx + 10, GROUND - 27, 3, 6, 'rgba(255,255,255,0.35)');
  }
  R(c, lx + 20, top + 24, 170, 3, '#8a9090'); for (let k = 0; k < 5; k++) R(c, lx + 24 + k * 34, top + 27, 26, 4, '#e8f4f0');
  if (e) for (let k = 0; k < 5; k++) R(e, lx + 24 + k * 34, top + 27, 26, 3, '#f0fff8');
  lights.push({ x: lx + lw / 2, y: top + 40, r: 150, color: '#a8e8e0', k: 0.5 });
  for (const gx of [lx, lx + 70, lx + 140, lx + lw - 3]) R(c, gx, top, 3, 110, '#2a3a40');
  R(c, lx - 4, top - 18, lw + 8, 16, '#1e3a40'); R(c, lx - 4, top - 18, lw + 8, 1, '#3e5a60');
  const ln = 'LAUNDRY 24', lnx = lx + ((lw - textWidth(ln, 2)) >> 1);
  text(c, ln, lnx, top - 15, '#8af0f0', 2); if (e) text(e, ln, lnx, top - 15, '#a0ffff', 2);
}

// ---- background skylines (scroll slower than the street)
export function skyline(c, e, w, h, seed, far) {
  const r = rng(seed);
  let x = -10;
  while (x < w) {
    const bw = (far ? 36 : 60) + r() * (far ? 60 : 90), bh = (far ? 110 : 90) + r() * 170;
    const col = far ? '#241c30' : '#18121c', cr = ramp(col);
    R(c, x, h - bh, bw, bh, col); R(c, x, h - bh, bw, 1, cr[3]);
    if (!far) for (let yy = h - bh + 10; yy < h; yy += 24) R(c, x, yy, bw, 2, cr[1]);
    if (r() < 0.4) R(c, x + bw * 0.3, h - bh - 10, bw * 0.3, 10, col);
    if (r() < 0.3) { R(c, x + bw * 0.6, h - bh - 26, 2, 26, col); if (e) R(e, x + bw * 0.6, h - bh - 28, 2, 2, '#ff4a4a'); }
    if (r() < 0.35 && !far) { const tx = x + 8; R(c, tx, h - bh - 22, 20, 16, '#120e14'); for (const lx of [tx + 2, tx + 16]) R(c, lx, h - bh - 6, 2, 6, '#120e14'); }
    if (e) {
      const step = far ? 5 : 8;
      for (let yy = h - bh + 6; yy < h - 4; yy += step) for (let xx = x + 4; xx < x + bw - 4; xx += step) { const v = r(); if (v < (far ? 0.14 : 0.16)) R(e, xx, yy, far ? 2 : 3, far ? 2 : 4, v < 0.03 ? '#9ad8e8' : v < 0.05 ? '#ff9ab0' : '#f0b060'); }
      if (!far && r() < 0.25) R(e, x + 6, h - bh + 20 + r() * 40, bw * 0.4, 6, ['#ff5a8a', '#5ad8ff', '#ffb04a'][(r() * 3) | 0]);
    }
    x += bw + (far ? 3 : 8) + r() * 10;
  }
}
