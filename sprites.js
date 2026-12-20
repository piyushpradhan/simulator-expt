// Flatmates v3: hand-placed pixel sprites for people, authored as character grids (the "pixel-art-code" skill's
// approach), coloured from hue-shifted ramps (the "pixel-art" skill: shadows lean violet, highlights lean amber),
// with selective outlines that stay darkest on the side away from the light.

// ---- colour ramps
function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return '#' + ((1 << 24) | (f(0) << 16) | (f(8) << 8) | f(4)).toString(16).slice(1);
}
function towards(h, target, amt) { let d = ((target - h + 540) % 360) - 180; return h + Math.sign(d) * Math.min(Math.abs(d), amt); }
const rampCache = new Map();
// [deep, shadow, base, light, highlight]
export function ramp(hex, skin = false) {
  const ck = hex + (skin ? 's' : '');
  if (rampCache.has(ck)) return rampCache.get(ck);
  const [h, s, l] = hexToHsl(hex);
  const r = skin ? [
    hslToHex(towards(h, 345, 14), s * 0.62, l * 0.5),
    hslToHex(towards(h, 350, 7), s * 0.8, l * 0.78),
    hex,
    hslToHex(towards(h, 45, 6), s * 0.9, l + (1 - l) * 0.2),
    hslToHex(towards(h, 45, 10), s * 0.75, l + (1 - l) * 0.42),
  ] : [
    hslToHex(towards(h, 265, 34), Math.min(1, s * 1.05 + 0.05), l * 0.42),
    hslToHex(towards(h, 265, 16), Math.min(1, s * 1.05), l * 0.7),
    hex,
    hslToHex(towards(h, 48, 10), s * 0.95, l + (1 - l) * 0.22),
    hslToHex(towards(h, 48, 20), s * 0.8, l + (1 - l) * 0.45),
  ];
  rampCache.set(ck, r);
  return r;
}
export const shadeOf = (hex, i) => ramp(hex)[i];

// ---- looks
export const SKINS = ['#e9b48c', '#d09468', '#b0764e', '#8a5636', '#6a3f28', '#f1c6a2'];
export const HAIRS = ['#2a1a16', '#4a2c1c', '#7a4424', '#b0702e', '#cfc6b8', '#7a2030', '#363a4a'];
export const COATS = ['#c8b088', '#3e6a52', '#8e3a30', '#34466e', '#6e5440', '#7e5a8e', '#d6cfbf', '#3a3638'];
const PANTS = ['#2e2c3a', '#3a4c6a', '#4c3c2c', '#3a3a3e'];
const SHIRTS = ['#e8dcc6', '#c8d8e0', '#e0c8b0'];
const TIES = ['#9a2a28', '#2a4a7a', '#3e6a3a', '#b0802a'];

// ---- the grids (facing right). '.' is empty.
// Head: K outline, S skin, s shade, d deep shade, T skin light, W eye white, E pupil, h brow, M lips
const HEAD = [
  '.....KKKKK....',
  '...KKSSSSSKK..',
  '..KSSSSSSSSSK.',
  '.KSSSSSSSSSTK.',
  '.KsSSSSSSSSTTK',
  'KssSSSSShhSShK',
  'KsSdsSSSWESSEK',
  'KsddsSSSSSSSTK',
  'KsdsSSSSSSSSSK',
  'KssSSSSSSSSsSK',
  '.KsSSSSSSSMMK.',
  '.KssSSSSSSSSK.',
  '..KssSSSSSSK..',
  '...KKssssSK...',
  '.....KKKKK....',
];
// Hair overlays, drawn over the head grid at offset (-2,-2): A deep, H base, J light
const HAIR = [
  [ // short, side parted
    '....AAAAAAA.....',
    '..AAHHHHHHHAA...',
    '.AHHJJJHHHHHHA..',
    '.AHJJHHHHHHHHHA.',
    'AHHHHHHHHHHHHA..',
    'AHHHHHHAA.AAA...',
    'AHHHHHA.........',
    'AHHHHA..........',
    'AAHHA...........',
    '.AHHA...........',
    '.AAA............',
  ],
  [ // long, past the shoulders
    '....AAAAAAA.....',
    '..AAHHHHHHHAA...',
    '.AHHJJJJHHHHHA..',
    'AHHJJHHHHHHHHHA.',
    'AHHHHHHHHHHHHHA.',
    'AHHHHHHHHAAHHA..',
    'AHHHHHHA....HA..',
    'AHHHHHA.....A...',
    'AHHHHA..........',
    'AHHHHA..........',
    'AHHHHA..........',
    'AHHHHA..........',
    'AHHHHHA.........',
    'AHHHHHA.........',
    '.AHHHHA.........',
    '.AHHHHA.........',
    '.AHHHA..........',
    '..AHHA..........',
    '..AAA...........',
  ],
  [ // bun
    'AAAA............',
    'AHHAAAAAAAA.....',
    'AHHHHHHHHHHAA...',
    '.AHHJJJJHHHHHA..',
    '.AHJJHHHHHHHHHA.',
    'AHHHHHHHHHHHHA..',
    'AHHHHHHAA.AA....',
    'AHHHHA..........',
    '.AHHA...........',
    '.AAA............',
  ],
  [ // cap
    '....AAAAAAAA....',
    '...ACCCCCCCCA...',
    '..ACCDDCCCCCCA..',
    '..ACCCCCCCCCCCAA',
    '.AACCCCCCCCCCCCCA',
    'AHHAAAAAAAAAAAAA.',
    'AHHHA...........',
    'AHHA............',
    'AAA.............',
  ],
];
// Torso (jacket over shirt and tie): K outline, C coat, c shade, x deep fold, D light, L shirt, l shirt shade, R tie, G button
const TORSO = [
  '....KKKKKKKKK....',
  '..KKcCCLLLLCCKK..',
  '.KcCCCCDLRLDCCCK.',
  '.KcCCCCDlRLDCCCK.',
  'KccCCCCCDRDCCCCCK',
  'KcxCCCCCDRDCCCCCK',
  'KcxCCCCCCRCCCCCDK',
  'KcxcCCCCCCGCCCCDK',
  'KcxcCCCCCCCCCCCDK',
  'KcxcCCCCCCCCCCCDK',
  'KcxcCCCCCCGCCCCDK',
  'KccCCCCCCCCCCCCDK',
  'KcxcCCCCCCCCCCCK.',
  'KcxcCCcccCCCCCCK.',
  'KcxccCCCCCCGCCCK.',
  'KcxcCCCCCCCCCCCK.',
  'KccCCCCCCCCCCCCK.',
  'KcccxxxxxxxxcccK.',
  '.KKKKKKKKKKKKKK..',
];
// Long coat skirt, below the waist, with a back vent: same keys
const SKIRT = [
  'KcxcCCCCCCCCCCK.',
  'KcxcCCCCCCCCCCK.',
  'KcxcCCCCCCCCCDK.',
  'KcxcCCCCCxCCCDK.',
  'KcxcCCCCCxCCCDK.',
  'KcxcCCCCCxCCCDK.',
  'KcxcCCCCCxCCCCK.',
  'KcxcCCCCxKCCCCK.',
  'KcxcCCCCxKCCCCK.',
  'KccxCCCCxKCCCCK.',
  'KccxxxxxK.KxxxK.',
  '.KKKKKKK...KKK..',
];

let makeCanvas = null;
export function setCanvasFactory(f) { makeCanvas = f; }

function grid(c, rows, ox, oy, pal) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const k = row[x], col = pal[k];
      if (col) { c.fillStyle = col; c.fillRect(ox + x, oy + y, 1, 1); }
    }
  }
}
function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }

// A limb: a column of width w from (x0,y0) to (x1,y1), shaded left dark / right light, with an outline.
function limb(c, x0, y0, x1, y1, w, rp, outline) {
  const steps = Math.max(Math.abs(y1 - y0), Math.abs(x1 - x0), 1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
    px(c, x - 1, y, w + 2, 1, outline);
  }
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
    px(c, x, y, w, 1, rp[2]); px(c, x, y, 1, 1, rp[1]); if (w > 2) px(c, x + w - 1, y, 1, 1, rp[3]);
  }
}

// Leg poses: [hipX, kneeX, kneeY, footX] for back and front leg, relative to the sprite.
const LEGS = {
  stand: [[9, 9, 48, 9], [13, 13, 48, 13]],
  walk0: [[9, 7, 48, 4], [13, 15, 48, 17]],
  walk1: [[10, 10, 48, 9], [12, 13, 48, 13]],
  walk2: [[13, 15, 48, 17], [9, 7, 48, 4]],
  walk3: [[12, 13, 48, 13], [10, 10, 48, 9]],
};

const cache = new Map();
// Build (and cache) one frame of one look.
export function personSprite(look, frame, pose, carry) {
  const key = `${look.skin}.${look.hair}.${look.coat}.${look.style}.${look.cut}|${pose}|${frame}|${carry ? 1 : 0}`;
  if (cache.has(key)) return cache.get(key);
  const cv = makeCanvas(30, 64);
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  const skin = ramp(SKINS[look.skin % SKINS.length], true), hair = ramp(HAIRS[look.hair % HAIRS.length]);
  const coat = ramp(COATS[look.coat % COATS.length]);
  const pant = ramp(PANTS[(look.coat + look.skin) % PANTS.length]);
  const shirt = ramp(SHIRTS[look.hair % SHIRTS.length]), tie = ramp(TIES[look.coat % TIES.length]);
  const ink = '#1a1016', inkWarm = '#2a1a1c';
  const O = 3; // x offset so walking feet fit
  const headPal = { K: ink, S: skin[2], s: skin[1], d: skin[0], T: skin[3], W: '#f0e8e0', E: '#1a1016', h: hair[1], M: ramp(skin[1], true)[1] };
  const hairPal = { A: hair[0], H: hair[2], J: hair[3], C: coat[1], D: coat[3] };
  const coatPal = { K: ink, C: coat[2], c: coat[1], x: coat[0], D: coat[3], L: shirt[2], l: shirt[1], R: tie[2], G: '#d8b050' };
  const long = look.style === 0 || look.style === 3;

  if (pose === 'sleep') { // lying under a blanket, head on the pillow (facing up-right)
    const bl = ramp(COATS[(look.coat + 3) % COATS.length]);
    for (let x = 0; x < 30; x++) for (let y = 48; y < 60; y++) {
      const edge = y === 48 || x === 0;
      const v = y < 51 ? 3 : y > 57 ? 1 : 2;
      if (x < 22 || y > 52) px(c, x, y, 1, 1, edge ? bl[0] : bl[v]);
    }
    for (let x = 2; x < 22; x += 5) px(c, x, 52, 3, 1, bl[1]);
    grid(c, HEAD.map(r => r), 17, 44, headPal);
    px(c, 17, 54, 13, 6, bl[2]); px(c, 17, 54, 13, 1, bl[3]);
    cache.set(key, cv);
    return cv;
  }
  const sit = pose === 'sit';
  const bob = pose === 'walk' && (frame === 1 || frame === 3) ? 1 : 0;
  const top = 2 + bob;

  // ---- back arm (behind the body)
  const armSwing = pose === 'walk' ? [3, 0, -3, 0][frame] : 0;
  const workArm = pose === 'work' || carry;
  if (!workArm) limb(c, O + 6, top + 18, O + 6 - armSwing, top + 32, 3, ramp(coat[1]), ink);

  // ---- legs
  if (sit) { // thighs forward onto the seat, shins down to the floor
    const P2 = pant;
    px(c, O + 7, top + 33, 17, 7, ink);
    px(c, O + 8, top + 34, 15, 5, P2[2]); px(c, O + 8, top + 34, 15, 1, P2[3]); px(c, O + 8, top + 38, 15, 1, P2[1]);
    px(c, O + 18, top + 38, 6, 20 - top + 2, ink);
    px(c, O + 19, top + 38, 4, 19 - top + 2, P2[2]); px(c, O + 19, top + 38, 1, 19 - top + 2, P2[1]); px(c, O + 22, top + 38, 1, 19 - top + 2, P2[3]);
    px(c, O + 18, 58, 8, 3, ink); px(c, O + 19, 58, 6, 2, '#3a2420'); px(c, O + 22, 58, 3, 1, '#6a4434');
  } else {
    const key2 = pose === 'walk' ? 'walk' + frame : 'stand';
    const [b, f] = LEGS[key2];
    const kneeY = top + 46, footY = 57;
    limb(c, O + b[0], top + 36, O + b[1], kneeY, 3, ramp(pant[1]), ink);
    limb(c, O + b[1], kneeY, O + b[3], footY, 3, ramp(pant[1]), ink);
    px(c, O + b[3] - 1, 58, 7, 3, ink); px(c, O + b[3], 58, 5, 2, '#2a1a18');
    limb(c, O + f[0], top + 36, O + f[1], kneeY, 4, pant, ink);
    limb(c, O + f[1], kneeY, O + f[3], footY, 4, pant, ink);
    px(c, O + f[3] - 1, 58, 8, 3, ink); px(c, O + f[3], 58, 6, 2, '#3a2420'); px(c, O + f[3] + 3, 58, 3, 1, '#6a4434'); px(c, O + f[3], 60, 6, 1, '#140a0c');
  }

  // ---- torso and coat
  grid(c, TORSO, O + 2, top + 16, coatPal);
  if (long && !sit) {
    const skirt = pose === 'walk' && frame % 2 === 0 ? SKIRT.map((r, i) => (i > 6 ? (frame === 0 ? '.' + r.slice(0, -1) : r.slice(1) + '.') : r)) : SKIRT;
    grid(c, skirt, O + 2, top + 33, coatPal);
  }
  if (long) { // belt with buckle, pocket flap
    px(c, O + 3, top + 31, 14, 2, coat[0]); px(c, O + 3, top + 31, 14, 1, coat[1]); px(c, O + 12, top + 31, 3, 2, '#c8a050');
    if (!sit) { px(c, O + 11, top + 37, 5, 1, coat[0]); px(c, O + 11, top + 38, 5, 1, coat[1]); }
  } else { px(c, O + 11, top + 27, 4, 1, coat[0]); }
  if (look.style === 2) { // hoodie: hood behind the neck, pocket
    grid(c, ['.KKKK.', 'KcCCcK', 'KcCCcK', '.KccK.'], O + 1, top + 13, coatPal);
    px(c, O + 8, top + 27, 8, 4, coat[1]); px(c, O + 8, top + 27, 8, 1, coat[0]);
  }
  // ---- neck and head
  px(c, O + 9, top + 14, 4, 3, skin[1]); px(c, O + 11, top + 14, 2, 3, skin[2]);
  grid(c, HEAD, O + 4, top, headPal);
  const cut = look.cut % 4;
  grid(c, HAIR[cut], O + 2, top - 2, hairPal);
  if (look.hair === 1 && look.skin % 2 === 0 && cut !== 1) { // stubble
    for (const [bx, by] of [[9, 10], [11, 11], [8, 11], [10, 12], [12, 12]]) px(c, O + 4 + bx, top + by, 1, 1, hair[1]);
  }

  // ---- front arm
  const sleeve = coat, cuff = coat[0];
  if (carry) {
    limb(c, O + 11, top + 18, O + 15, top + 27, 4, sleeve, ink);
    limb(c, O + 15, top + 27, O + 21, top + 25, 3, sleeve, ink);
    // a parcel with tape and a label
    px(c, O + 16, top + 16, 12, 11, '#2a1a10');
    px(c, O + 17, top + 17, 10, 9, '#b08850'); px(c, O + 17, top + 17, 10, 1, '#d0a868'); px(c, O + 17, top + 25, 10, 1, '#8a6436');
    px(c, O + 21, top + 17, 2, 9, '#d8c8a0'); px(c, O + 18, top + 20, 3, 2, '#efe6d6');
    px(c, O + 25, top + 25, 3, 2, skin[2]);
  } else if (pose === 'work') {
    limb(c, O + 11, top + 18, O + 15, top + 27, 4, sleeve, ink);
    limb(c, O + 15, top + 27, O + 22, top + 26, 3, sleeve, ink);
    px(c, O + 22, top + 25, 3, 3, skin[2]); px(c, O + 23, top + 25, 1, 1, skin[3]);
  } else if (pose === 'phone') {
    limb(c, O + 11, top + 18, O + 13, top + 27, 4, sleeve, ink);
    limb(c, O + 13, top + 27, O + 15, top + 16, 3, sleeve, ink);
    px(c, O + 15, top + 9, 2, 6, '#1a1a22'); px(c, O + 16, top + 10, 1, 3, '#7ac8e8');
  } else if (pose === 'sit') {
    limb(c, O + 11, top + 18, O + 13, top + 30, 4, sleeve, ink);
    limb(c, O + 13, top + 30, O + 18, top + 34, 3, sleeve, ink);
    px(c, O + 18, top + 33, 3, 3, skin[2]);
  } else {
    const ax = O + 11 + armSwing;
    limb(c, O + 11, top + 18, ax, top + 32, 4, sleeve, ink);
    px(c, ax, top + 32, 4, 1, cuff);
    px(c, ax, top + 33, 4, 3, skin[2]); px(c, ax + 3, top + 33, 1, 2, skin[1]); px(c, ax, top + 33, 1, 1, skin[3]);
  }
  cache.set(key, cv);
  return cv;
}

// Draw a person with feet at (x, y). Same signature as before.
export function person(c, x, y, look, face = 1, frame = 0, pose = 'stand', carry = false) {
  const s = personSprite(look, frame, pose, carry);
  c.save();
  c.translate(Math.round(x), Math.round(y));
  if (face < 0) c.scale(-1, 1);
  c.drawImage(s, -15, -61);
  c.restore();
}
