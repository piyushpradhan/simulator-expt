// Flatmates v3: the game. Movement, jobs, credits, the shop, decorating, buying your flat, community projects,
// neighbours (other players online) and three ambient flatmates who live in whichever flats are free.
import * as W from './world.js';
import { Renderer } from './render.js';
import { SKINS, HAIRS, COATS } from './art.js';
import { connect, nameBook } from './net.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rand = (a, b) => a + Math.random() * (b - a);
const hash = n => { const h = Math.sin(n * 12.9898) * 43758.5453; return h - Math.floor(h); };
const LOCAL_KEY = 'flatmates-v2';

const NPCS = [
  { id: 'npc-ira', name: 'Ira', look: { skin: 1, hair: 0, coat: 6, style: 3, cut: 2 }, decor: [['plant', 140], ['books', 180], ['poster', 90]] },
  { id: 'npc-kabir', name: 'Kabir', look: { skin: 3, hair: 1, coat: 4, style: 1, cut: 0 }, decor: [['rug', 140], ['record', 184], ['poster', 90]] },
  { id: 'npc-noor', name: 'Noor', look: { skin: 5, hair: 5, coat: 2, style: 2, cut: 1 }, decor: [['arcade', 186], ['plant', 140], ['strings', 10]] },
];

export function start(opts = {}) {
  const make = opts.make || ((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
  const view = $('view'), vctx = view.getContext('2d');
  const R = new Renderer(make);
  // camera zoom: a smaller internal view shows people bigger, with every pixel still the same size as its neighbours
  const ZOOMS = [{ w: 384, h: 216, feet: 0.7, name: 'Wide' }, { w: 320, h: 180, feet: 0.76, name: 'Medium' }, { w: 256, h: 144, feet: 0.82, name: 'Close' }];
  let zoom = 2;
  try { const z = Number(localStorage.getItem('flatmates-zoom')); if (z >= 0 && z < ZOOMS.length) zoom = z; } catch (e) { /* private mode */ }
  let vw = 0, vh = 0;
  function setZoom(z, say) {
    zoom = Math.max(0, Math.min(ZOOMS.length - 1, z));
    vw = ZOOMS[zoom].w; vh = ZOOMS[zoom].h;
    view.width = vw; view.height = vh; R.setView(vw, vh);
    try { localStorage.setItem('flatmates-zoom', String(zoom)); } catch (e) { /* ignore */ }
    if (typeof fit === 'function') fit();
    const zb = $('bZoom'); if (zb) zb.textContent = 'View: ' + ZOOMS[zoom].name;
    if (say) toast(ZOOMS[zoom].name + ' view.');
  }
  setZoom(zoom);

  // ---- my resident record
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); } catch (e) { /* private mode */ }
  let me = W.cleanResident('me', saved || {
    apt: '1A', credits: W.START_CREDITS, rentDay: W.gameDay(),
    look: { skin: (Math.random() * 6) | 0, hair: (Math.random() * 7) | 0, coat: (Math.random() * 8) | 0, style: (Math.random() * 4) | 0, cut: (Math.random() * 4) | 0 },
  });
  if (!me.apt) me.apt = '1A';
  if (!me.rentDay) me.rentDay = W.gameDay();
  { const ap = W.aptById(me.apt); for (const i of me.items) if (i.placed && (!W.ITEMS[i.k] || i.x < ap.x0 || i.x + W.ITEMS[i.k].w > ap.x1)) i.placed = false; } // things placed under the old layout go back to storage

  // ---- movers (me, ambient flatmates)
  const mover = (x, floor) => ({ x, floor, y: W.feetY(floor), face: 1, steps: [], pose: 'stand', frame: 0, dist: 0, climb: null });
  const startApt = W.aptById(me.apt);
  const P = mover(W.aptDoorX(startApt) + (startApt.side === 'A' ? -30 : 30), startApt.floor);
  let act = null;          // current timed action
  let carry = null;        // parcel: flat id to deliver to
  let placing = null;      // item index being placed
  let decorating = false;
  const npcs = NPCS.map((n, i) => ({ ...n, m: mover(120 + i * 300, 0), wait: rand(1, 6), home: null, state: 'idle' }));

  // ---- shared world state
  let net = null, mode = 'local', ready = false, readOnly = false;
  const residents = new Map();     // id -> clean resident (others)
  const peers = new Map();         // peer label -> {by, p, x, ...}
  let names = nameBook(null);

  function others() { return [...residents.values()].filter(r => r.id !== net?.id); }
  function allResidents() { return others().concat([{ ...me, id: net?.id || 'me' }]); }

  // ---- local world events
  let lampFixedBlock = -1, swept = new Set(), parcelAt = 0, waterAt = 0;
  const block = () => Math.floor(Date.now() / 1000 / 180);
  const lampBroken = () => hash(block() * 3.1) < 0.5 && lampFixedBlock !== block();
  const litter = () => { const b = block(); return [0, 1, 2].map(i => ({ id: b * 10 + i, x: 20 + hash(b * 7 + i) * 1700 })).filter(l => !swept.has(l.id) && (l.x < W.BX0 - 10 || l.x > W.BX1 + 10)); };

  // ---- flats: who lives where, what's in them
  function homes() {
    const h = {};
    for (const a of W.APTS) h[a.id] = { items: [], cosy: false, people: [] };
    for (const r of allResidents()) if (r.apt && h[r.apt]) { const ap = W.aptById(r.apt); h[r.apt].items.push(...r.items.filter(i => i.placed && W.ITEMS[i.k] && i.x >= ap.x0 && i.x + W.ITEMS[i.k].w <= ap.x1)); h[r.apt].cosy ||= r.upgrades.includes('cosybed'); h[r.apt].people.push(r.id); }
    // ambient flatmates take the flats no player lives in
    const free = W.APTS.filter(a => !h[a.id].people.length).map(a => a.id).reverse();
    npcs.forEach((n, i) => {
      n.home = free[i] || null;
      if (n.home) { const apt = W.aptById(n.home); for (const [k, off] of n.decor) h[n.home].items.push({ k, x: apt.side === 'A' ? apt.x0 + off : apt.x1 - off - W.ITEMS[k].w, placed: true }); }
    });
    return h;
  }
  let builtSig = '';
  function rebuild(force) {
    const h = homes(), tot = W.projectTotals(allResidents());
    const progress = {};
    for (const p of W.PROJECTS) { const f = tot[p.id] / p.goal; progress[p.id] = f >= 1 ? 1 : f >= 0.67 ? 0.67 : f >= 0.34 ? 0.34 : f > 0 ? 0.1 : 0; }
    const lb = lampBroken();
    const sig = JSON.stringify([Object.entries(h).map(([k, v]) => [k, v.items, v.cosy]), progress, lb]);
    if (sig === builtSig && !force) return;
    builtSig = sig;
    R.build({ homes: h, progress, lampBroken: lb });
  }

  // ---- movement
  function routeTo(m, floor, x) {
    m.steps = [];
    x = Math.max(floor === 0 ? 8 : W.BX0 + 8, Math.min(floor === 0 ? W.WW - 8 : W.BX1 - 8, x));
    if (m.floor !== floor) { m.steps.push({ walk: W.STAIR_CX }); m.steps.push({ climb: floor }); }
    m.steps.push({ walk: x });
  }
  function stepMover(m, dt, speed = W.WALK) {
    const s = m.steps[0];
    if (!s) { if (m.pose === 'walk') m.pose = 'stand'; return true; }
    if (s.walk !== undefined) {
      const d = s.walk - m.x;
      m.pose = 'walk';
      if (Math.abs(d) < 0.6) { m.x = s.walk; m.steps.shift(); }
      else { const mv = Math.sign(d) * Math.min(Math.abs(d), speed * dt); m.x += mv; m.face = Math.sign(d); m.dist += Math.abs(mv); }
    } else if (s.climb !== undefined) {
      if (!m.climb) m.climb = { from: m.floor, t: 0 };
      const n = Math.abs(s.climb - m.climb.from), dur = W.CLIMB * n;
      m.climb.t += dt;
      const k = Math.min(1, m.climb.t / dur);
      m.y = W.feetY(m.climb.from) + (W.feetY(s.climb) - W.feetY(m.climb.from)) * k;
      const zig = (k * n * 2) % 2;
      m.x = W.STAIR_X0 + 8 + (zig < 1 ? zig : 2 - zig) * 16;
      m.face = zig < 1 ? 1 : -1;
      m.pose = 'walk'; m.dist += speed * dt * 0.7;
      if (k >= 1) { m.floor = s.climb; m.y = W.feetY(m.floor); m.x = W.STAIR_CX; m.climb = null; m.steps.shift(); }
    }
    m.frame = Math.floor(m.dist / 5) % 4;
    if (m.steps.length === 0 && !m.climb) { m.y = W.feetY(m.floor); m.pose = 'stand'; return true; }
    return false;
  }

  // ---- hotspots: everything you can use
  function hotspots() {
    const hs = [];
    const S = W.SPOTS;
    hs.push({ id: 'shop', floor: 0, x: S.shopCounter.x, w: 60, h: 60, label: 'Browse Lamplight Supply', go: () => openPanel('shop') });
    if (!carry && Date.now() > parcelAt) hs.push({ id: 'parcel', floor: 0, x: S.parcels.x, w: 40, h: 90, label: `Pick up a parcel (+${W.PAY.parcel})`, go: pickParcel });
    for (const a of W.APTS) if (carry === a.id) hs.push({ id: 'door' + a.id, floor: a.floor, x: W.aptDoorX(a), w: 28, h: 80, label: `Deliver the parcel to ${a.id}`, go: deliver });
    hs.push({ id: 'noodle', floor: 0, x: S.noodleCounter.x, w: 200, h: 60, label: 'Noodle bar', go: noodleMenu });
    if (lampBroken() && W.darkness(W.gameMinutes()) > 0.45) hs.push({ id: 'lamp', floor: 0, x: S.lamp.x + 10, w: 30, h: 140, label: `Fix the flickering lamp (+${W.PAY.lamp})`, go: () => timed('Fixing the lamp', 4, 'work', () => { lampFixedBlock = block(); pay(W.PAY.lamp, 'You fixed the street lamp'); rebuild(); }) });
    for (const l of litter()) hs.push({ id: 'lit' + l.id, floor: 0, x: l.x, w: 16, h: 16, label: `Sweep up litter (+${W.PAY.sweep})`, go: () => timed('Sweeping', 2, 'work', () => { swept.add(l.id); pay(W.PAY.sweep, 'The pavement looks better'); }) });
    hs.push({ id: 'roof', floor: W.ROOF, x: S.roof.x, w: 240, h: 60, label: Date.now() > waterAt ? `Water the roof plants (+${W.PAY.water})` : 'The plants are watered', go: () => { if (Date.now() < waterAt) return toast('The roof plants are fine for now.'); timed('Watering', 3, 'work', () => { waterAt = Date.now() + 90000; pay(W.PAY.water, 'The roof plants drank it up'); }); } });
    hs.push({ id: 'board', floor: 0, x: S.board.x + 1, w: 48, h: 100, label: 'Community board', go: () => openPanel('board') });
    hs.push({ id: 'lot', floor: 0, x: S.lot.x, w: 260, h: 80, label: 'The empty lot', go: () => openPanel('board') });
    hs.push({ id: 'mural', floor: 0, x: S.mural.x, w: 100, h: 130, label: 'The blank wall', go: () => openPanel('board') });
    hs.push({ id: 'bench', floor: 0, x: S.bench.x, w: 70, h: 44, label: 'Sit at the bus stop', go: () => timed('Resting', 6, 'sit', () => { need('energy', 8); need('fun', 5); }, { sitY: -1 }) });
    // home
    const apt = W.aptById(me.apt);
    if (apt) {
      const fy = W.feetY(apt.floor);
      for (const b of W.baseFurniture(apt)) {
        if (b.k === 'bed') hs.push({ id: 'bed', floor: apt.floor, x: b.x + 50, w: 100, h: 50, label: 'Sleep', go: () => timed('Sleeping', 10, 'sleep', () => { need('energy', me.upgrades.includes('cosybed') ? 70 : 40); toast('You feel rested.'); }, { sleepAt: apt.side === 'A' ? [b.x + 28, fy - 17, -1] : [b.x + 72, fy - 17, 1] }) });
        if (b.k === 'kitchen') hs.push({ id: 'cook', floor: apt.floor, x: b.x + 40, w: 76, h: 90, label: 'Cook a meal (4 credits)', go: () => { if (me.credits < 4) return toast('You need 4 credits for groceries.'); timed('Cooking', 6, 'work', () => { me.credits -= 4; need('hunger', 45); need('fun', 3); save(); toast('A proper home-cooked meal.'); }); } });
      }
      for (const it of me.items.filter(i => i.placed && W.ITEMS[i.k].use)) {
        const u = W.ITEMS[it.k].use;
        hs.push({ id: 'use' + it.k + it.x, floor: apt.floor, x: it.x + W.ITEMS[it.k].w / 2, w: W.ITEMS[it.k].w + 4, h: 70, label: u.label, go: () => timed(u.label, 6, it.k === 'sofa' ? 'sit' : 'stand', () => { need(u.need, u.rate * 4); if (u.also) need(u.also, u.rate * 2); }, it.k === 'sofa' ? { sitY: -1 } : {}) });
      }
    }
    return hs;
  }
  function nearest() {
    let best = null, bd = 1e9;
    for (const h of hotspots()) {
      if (h.floor !== P.floor || P.climb) continue;
      const d = Math.abs(h.x - P.x);
      if (d < h.w / 2 + 8 && d < bd) { bd = d; best = h; }
    }
    return best;
  }

  // ---- actions and economy
  function need(n, v) { me.needs[n] = Math.max(0, Math.min(100, me.needs[n] + v)); }
  function moodMul() { const avg = (me.needs.energy + me.needs.hunger + me.needs.fun) / 3, low = Math.min(me.needs.energy, me.needs.hunger, me.needs.fun); return low < 8 ? 0.5 : avg > 70 ? 1.2 : avg < 30 ? 0.75 : 1; }
  function pay(base, msg) {
    const amt = Math.round(base * moodMul());
    me.credits += amt; me.tasks += 1;
    floaty('+' + amt);
    toast(`${msg}. +${amt} credits${amt > base ? ' (good mood bonus)' : amt < base ? ' (tired and hungry, so less)' : ''}.`);
    save();
  }
  function timed(label, dur, pose, done, o = {}) {
    act = { label, dur, t: 0, pose, done, ...o };
    P.steps = [];
  }
  function pickParcel() {
    const mine = me.apt;
    const opts = W.APTS.map(a => a.id).filter(id => id !== mine);
    carry = opts[(Math.random() * opts.length) | 0];
    toast(`Parcel for flat ${carry}. Take it up the stairs to their door.`);
  }
  function deliver() {
    carry = null; parcelAt = Date.now() + 20000;
    pay(W.PAY.parcel, 'Parcel delivered');
  }
  function noodleMenu() {
    choose('Kettle & Steam noodle bar', [
      { label: `Work a shift (+${W.PAY.shift})`, note: 'Eight seconds behind the counter', go: () => { if (me.needs.energy < 10) return toast('Too tired to work. Sleep first.'); timed('Working a shift', 8, 'work', () => { need('energy', -12); need('hunger', -6); pay(W.PAY.shift, 'Shift done'); }, { at: 1100 }); } },
      { label: 'Eat a bowl (8 credits)', note: 'Hunger +55', go: () => { if (me.credits < 8) return toast('You need 8 credits.'); me.credits -= 8; timed('Eating noodles', 5, 'sit', () => { need('hunger', 55); need('fun', 6); save(); toast('Hot broth, rain outside. Lovely.'); }, { at: W.SPOTS.stools[(Math.random() * W.SPOTS.stools.length) | 0] + 1, sitY: -1 }); } },
    ]);
  }

  // ---- shop, decorating, flat
  function buy(k) {
    const it = W.ITEMS[k];
    if (me.credits < it.price) return toast(`You need ${it.price - Math.floor(me.credits)} more credits.`);
    if (k === 'cosybed') { if (me.upgrades.includes('cosybed')) return toast('Your bed is already cosy.'); me.upgrades.push('cosybed'); me.credits -= it.price; save(); rebuild(); emit({ k: 'buy', item: k }); toast('Your bed is now very cosy.'); return drawPanel(); }
    if (me.items.length >= 30) return toast('Your storage is full.');
    me.credits -= it.price;
    me.items.push({ k, x: 0, placed: false });
    emit({ k: 'buy', item: k });
    save();
    toast(`Bought a ${it.name.toLowerCase()}. Open Home to place it in your flat.`);
    drawPanel();
  }
  function startPlacing(i) {
    closePanel();
    const apt = W.aptById(me.apt);
    if (P.floor !== apt.floor) routeTo(P, apt.floor, (apt.x0 + apt.x1) / 2);
    placing = i; decorating = true;
    hint('Click inside your flat to place it. Esc to stop.');
  }
  function fits(k, x, ignore) {
    const apt = W.aptById(me.apt), it = W.ITEMS[k];
    if (x < apt.x0 + 2 || x + it.w > apt.x1 - 2) return false;
    if (it.layer === 'floor') {
      const A = apt.side === 'A', blocks = W.baseFurniture(apt).map(b => [b.x, b.x + b.w]).concat([[W.aptDoorX(apt) - 16, W.aptDoorX(apt) + 16]]);
      const bed = W.baseFurniture(apt)[0]; blocks.push(A ? [bed.x + 100, bed.x + 126] : [bed.x - 26, bed.x]);
      for (const o of me.items) if (o !== ignore && o.placed && W.ITEMS[o.k].layer === 'floor') blocks.push([o.x, o.x + W.ITEMS[o.k].w]);
      return blocks.every(([a, b]) => x + it.w <= a || x >= b);
    }
    return true;
  }
  function buyFlat() {
    if (me.owned) return;
    if (me.credits < W.APT_PRICE) return toast(`You need ${W.APT_PRICE - Math.floor(me.credits)} more credits.`);
    me.credits -= W.APT_PRICE; me.owned = true; save(); emit({ k: 'own', apt: me.apt });
    toast(`Flat ${me.apt} is yours. No more rent.`); drawPanel();
  }
  function moveFlat(id) {
    if (id === me.apt) return;
    if (me.owned) return toast('You own your flat. Moving out would give it up.');
    me.items.forEach(i => { i.placed = false; });
    me.apt = id; save(); rebuild();
    const apt = W.aptById(id); routeTo(P, apt.floor, (apt.x0 + apt.x1) / 2);
    toast(`You moved into flat ${id}. Your things are in storage; place them from Home.`); drawPanel();
  }
  function contribute(pid, amt) {
    if (me.credits < amt) return toast(`You need ${amt} credits.`);
    me.credits -= amt; me.contrib[pid] = (me.contrib[pid] || 0) + amt; save(); rebuild();
    const p = W.PROJECTS.find(x => x.id === pid);
    emit({ k: 'fund', p: pid, amt });
    toast(`You put ${amt} credits into the ${p.name.toLowerCase()}.`); drawPanel();
  }

  // ---- saving
  let saveTimer = null, writing = Promise.resolve(), dirty = false;
  function payload() { return { apt: me.apt, credits: Math.round(me.credits), owned: me.owned, items: me.items, upgrades: me.upgrades, contrib: me.contrib, look: me.look, needs: Object.fromEntries(W.NEEDS.map(n => [n, Math.round(me.needs[n])])), rentDay: me.rentDay, tasks: me.tasks }; }
  function save() {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(payload())); } catch (e) { /* ignore */ }
    if (mode !== 'shared' || !ready || readOnly) return;
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 1200);
  }
  function flush() {
    if (!dirty) return;
    dirty = false;
    const body = payload();
    writing = writing.then(() => net.db.doc('residents/' + net.id).set(body)).catch(e => {
      if (e && e.code === 'invalid_argument') { readOnly = true; status(); toast('You can look around, but this page is view-only for you, so progress stays on this device.'); }
    });
  }

  // ---- network
  connect().then(n => {
    net = n;
    if (!n) return status();
    names = nameBook(n.user);
    if (n.room) setupRoom(n.room);
    if (!n.db || !n.id) return status();
    mode = 'shared'; status();
    let first = true;
    const timer = setTimeout(() => { if (!ready) { mode = 'local'; status('The shared building could not be reached. Playing on this device.'); } }, 12000);
    n.db.collection('residents').onSnapshot(snap => {
      residents.clear();
      let mine = null;
      for (const d of snap.docs) { const r = W.cleanResident(d.id, d.data()); if (d.id === n.id) mine = r; else residents.set(d.id, r); }
      if (first && !snap.metadata.fromCache) {
        first = false; clearTimeout(timer); ready = true;
        if (mine) { const keepPos = me.apt === mine.apt; me = mine; { const ap = W.aptById(me.apt); if (ap) for (const i of me.items) if (i.placed && (!W.ITEMS[i.k] || i.x < ap.x0 || i.x + W.ITEMS[i.k].w > ap.x1)) i.placed = false; } if (!keepPos) { const a = W.aptById(me.apt); P.floor = a.floor; P.y = W.feetY(a.floor); P.x = (a.x0 + a.x1) / 2; } }
        else { // join the building, bringing this device's progress
          me.apt = W.pickFlat(others(), n.id);
          me.items.forEach(i => { i.placed = false; });
          const a = W.aptById(me.apt); P.floor = a.floor; P.y = W.feetY(a.floor); P.x = (a.x0 + a.x1) / 2;
          toast(`Welcome to No 17. You rent flat ${me.apt}.`);
          dirty = true; flush();
        }
        mode = 'shared'; status();
      }
      names.want(others().map(r => r.id));
      rebuild(); drawPanel();
    }, e => { if (!ready) { mode = 'local'; status('The shared building could not be reached. Playing on this device.'); } });
  });
  function setupRoom(room) {
    room.onPeers(ch => {
      peers.clear();
      for (const p of ch.peers) {
        if (p.sameTab || p.kind !== 'viewer') continue;
        const s = p.presence || {};
        if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
        peers.set(p.peer, { by: p.by, x: Math.max(0, Math.min(W.WW, s.x)), y: Math.max(0, Math.min(W.WH, s.y)), face: s.face < 0 ? -1 : 1, pose: ['stand', 'walk', 'sit', 'work', 'sleep', 'phone'].includes(s.pose) ? s.pose : 'stand', frame: (s.frame | 0) & 3, carry: !!s.carry, look: W.cleanResident('x', { look: s.look }).look, isMe: p.isMe });
      }
      names.want([...peers.values()].map(p => p.by));
      status();
    }, () => {});
    room.on('ev', msg => {
      if (msg.sameTab) return;
      const d = msg.data || {}, who = names.get(msg.by) || 'A neighbour';
      if (d.k === 'buy' && W.ITEMS[d.item]) feed(`${who} bought a ${W.ITEMS[d.item].name.toLowerCase()}.`);
      if (d.k === 'fund') { const p = W.PROJECTS.find(x => x.id === d.p); if (p) feed(`${who} put ${Math.max(0, Math.min(9999, d.amt | 0))} credits into the ${p.name.toLowerCase()}.`); }
      if (d.k === 'own' && W.aptById(d.apt)) feed(`${who} bought flat ${d.apt}.`);
      if (d.k === 'wave') feed(`${who} waves.`);
    }, () => {});
  }
  let lastPres = '';
  function presence() {
    if (!net || !net.room) return;
    const s = { x: Math.round(P.x), y: Math.round(P.y), face: P.face, pose: act ? act.pose : P.pose, frame: P.frame, carry: !!carry, look: me.look };
    if (act && act.sleepAt) { s.x = act.sleepAt[0]; s.y = act.sleepAt[1]; }
    const k = JSON.stringify(s);
    if (k !== lastPres) { lastPres = k; net.room.presence(s).catch(() => {}); }
  }
  function emit(data) { if (net && net.room) net.room.emit('ev', data).catch(() => {}); }

  // ---- HUD
  const toasts = $('toasts');
  function toast(t) { feed(t); }
  function feed(t) {
    const li = document.createElement('li');
    li.textContent = t;
    toasts.prepend(li);
    while (toasts.children.length > 4) toasts.lastChild.remove();
    setTimeout(() => li.classList.add('old'), 6000);
  }
  function hint(t) { const h = $('hint'); h.textContent = t; h.hidden = !t; }
  const floats = [];
  function floaty(t) { floats.push({ t, x: P.x, y: P.y - 70, a: 1.6 }); }
  function status(msg) {
    const el = $('net');
    const online = [...peers.values()].filter(p => !p.isMe).length;
    if (msg) el.textContent = msg;
    else if (mode === 'shared' && ready) el.textContent = readOnly ? 'Shared building, view only' : online ? `Shared building · ${online} neighbour${online > 1 ? 's' : ''} here now` : 'Shared building · nobody else here right now';
    else if (mode === 'shared') el.textContent = 'Connecting to the shared building…';
    else el.textContent = 'Playing on this device';
  }
  function hud() {
    const m = W.gameMinutes();
    $('clock').textContent = W.clock(m);
    $('weather').textContent = W.raining() ? 'Rain' : W.darkness(m) > 0.6 ? 'Clear night' : 'Overcast';
    $('credits').textContent = Math.floor(me.credits);
    for (const n of W.NEEDS) { const b = $('n-' + n); b.style.width = me.needs[n].toFixed(0) + '%'; b.dataset.l = me.needs[n] < 20 ? 'low' : me.needs[n] < 50 ? 'mid' : 'ok'; }
    $('flat').textContent = `Flat ${me.apt}${me.owned ? ', owned' : ', rented'}`;
  }

  // panels
  let panel = null;
  function openPanel(name) { panel = name; $('panel').hidden = false; drawPanel(); $('panel').focus(); }
  function closePanel() { panel = null; $('panel').hidden = true; }
  $('panel').addEventListener('click', e => {
    const b = e.target.closest('button[data-a]');
    if (!b) return;
    const [a, v, w] = b.dataset.a.split(':');
    if (a === 'close') closePanel();
    if (a === 'buy') buy(v);
    if (a === 'place') startPlacing(Number(v));
    if (a === 'store') { me.items[Number(v)].placed = false; save(); rebuild(); drawPanel(); }
    if (a === 'own') buyFlat();
    if (a === 'move') moveFlat(v);
    if (a === 'fund') contribute(v, Number(w));
    if (a === 'look') { me.look[v] = (me.look[v] + 1) % ({ skin: SKINS.length, hair: HAIRS.length, coat: COATS.length, style: 4, cut: 4 })[v]; save(); drawPanel(); }
    if (a === 'tab') openPanel(v);
  });
  function bar(v, goal) { const f = Math.min(1, v / goal); return `<span class="pbar"><b style="width:${(f * 100).toFixed(1)}%"></b></span>`; }
  function drawPanel() {
    if (!panel) return;
    const el = $('panelBody');
    const cr = Math.floor(me.credits);
    const tabs = `<nav class="tabs">${[['home', 'Home'], ['shop', 'Shop'], ['board', 'Community'], ['look', 'Wardrobe'], ['help', 'How to play']].map(([k, l]) => `<button data-a="tab:${k}" aria-pressed="${panel === k}">${l}</button>`).join('')}</nav>`;
    let body = '';
    if (panel === 'shop') {
      body = `<h2>Lamplight Supply</h2><p class="sub">You have ${cr} credits. Things you buy go to storage; place them from Home.</p><ul class="grid">` +
        W.SHOP_ORDER.map(k => { const it = W.ITEMS[k], owned = k === 'cosybed' && me.upgrades.includes('cosybed'); return `<li><b>${esc(it.name)}</b><small>${esc(it.blurb)}</small><button data-a="buy:${k}" ${owned ? 'disabled' : ''}>${owned ? 'Owned' : it.price + ' cr'}</button></li>`; }).join('') + '</ul>';
    } else if (panel === 'home') {
      const apt = W.aptById(me.apt);
      const daysLeft = me.owned ? '' : `Rent is ${W.RENT} credits a day (a day is 24 minutes).`;
      body = `<h2>Flat ${esc(me.apt)}</h2><p class="sub">${me.owned ? 'You own this flat. No rent to pay.' : `You rent this flat. ${daysLeft}`}</p>` +
        (me.owned ? '' : `<div class="row"><span>Buy it outright for ${W.APT_PRICE} credits</span>${bar(cr, W.APT_PRICE)}<button data-a="own" ${cr < W.APT_PRICE ? 'disabled' : ''}>Buy flat</button></div>`) +
        `<h3>Your things</h3>` + (me.items.length ? '<ul class="list">' + me.items.map((it, i) => `<li><span>${esc(W.ITEMS[it.k].name)}</span>${it.placed ? `<button data-a="store:${i}">Put away</button><button data-a="place:${i}">Move</button>` : `<button data-a="place:${i}">Place</button>`}</li>`).join('') + '</ul>' : '<p class="sub">Nothing yet. The shop on the ground floor sells furniture and lights.</p>') +
        (me.owned ? '' : `<h3>Other flats</h3><ul class="list">${W.APTS.filter(a => a.id !== me.apt).map(a => { const n = allResidents().filter(r => r.apt === a.id).length; return `<li><span>Flat ${a.id} · ${n ? n + ' living there' : 'free'}</span><button data-a="move:${a.id}">Move in</button></li>`; }).join('')}</ul>`);
    } else if (panel === 'board') {
      const tot = W.projectTotals(allResidents());
      const nb = others();
      body = `<h2>Community board</h2><p class="sub">Projects everyone in the building pays into. When one is funded, it appears on the street for all of us.</p>` +
        W.PROJECTS.map(p => `<div class="proj"><div><b>${esc(p.name)}</b><small>${esc(p.blurb)} · ${Math.min(tot[p.id], p.goal)} of ${p.goal}${me.contrib[p.id] ? ` · you gave ${me.contrib[p.id]}` : ''}</small>${bar(tot[p.id], p.goal)}</div>${tot[p.id] >= p.goal ? '<span class="done">Built</span>' : `<span class="btns"><button data-a="fund:${p.id}:10" ${cr < 10 ? 'disabled' : ''}>Give 10</button><button data-a="fund:${p.id}:50" ${cr < 50 ? 'disabled' : ''}>Give 50</button></span>`}</div>`).join('') +
        `<h3>Neighbours</h3>` + (mode === 'shared' && ready ? (nb.length ? '<ul class="list">' + nb.map(r => `<li><span>${esc(names.get(r.id) || 'Neighbour')} · flat ${esc(r.apt || '?')}${r.owned ? ' (owner)' : ''}</span><small>${r.tasks} jobs done</small></li>`).join('') + '</ul>' : '<p class="sub">Nobody else has moved in yet. Share this page with friends as Contributors so they can.</p>') : '<p class="sub">You are playing on this device, so projects only count your own credits.</p>') +
        `<h3>Odd jobs today</h3><ul class="list"><li><span>Noodle bar shift</span><small>+${W.PAY.shift}</small></li><li><span>Deliver parcels from the shop</span><small>+${W.PAY.parcel}</small></li><li><span>Fix the flickering street lamp (at night)</span><small>+${W.PAY.lamp}</small></li><li><span>Water the roof plants</span><small>+${W.PAY.water}</small></li><li><span>Sweep up litter on the street</span><small>+${W.PAY.sweep}</small></li></ul>`;
    } else if (panel === 'look') {
      body = `<h2>Wardrobe</h2><p class="sub">Everyone in the building sees you like this.</p><div class="look"><canvas id="lookCanvas" width="40" height="70"></canvas><div>` +
        [['skin', 'Skin'], ['hair', 'Hair colour'], ['cut', 'Hair style'], ['coat', 'Coat colour'], ['style', 'Coat style']].map(([k, l]) => `<button data-a="look:${k}">${l}</button>`).join('') + '</div></div>';
    } else if (panel === 'help') {
      body = `<h2>How to play</h2><ul class="help"><li>Click where you want to go, or use A and D. W and S take the stairs.</li><li>Click something to use it, or press E when you're next to it.</li><li>Use the View button, the mouse wheel or the + and - keys to move the camera closer or further out.</li><li>Earn credits with odd jobs: shifts at the noodle bar, parcels from the shop, sweeping, the roof plants and the flickering lamp.</li><li>Keep energy, hunger and fun up. Happy people earn a 20% bonus; exhausted ones earn half.</li><li>Rent is ${W.RENT} credits each game day. Save ${W.APT_PRICE} to buy your flat.</li><li>Spend credits at Lamplight Supply and place things from Home.</li><li>Pay into community projects on the board. Funded projects change the street for everyone.</li></ul>`;
    }
    el.innerHTML = tabs + body;
    if (panel === 'look') drawLook();
  }
  function drawLook() {
    const c = $('lookCanvas');
    if (!c) return;
    import('./art.js').then(({ person }) => { const x = c.getContext('2d'); x.clearRect(0, 0, 40, 70); x.imageSmoothingEnabled = false; person(x, 20, 66, me.look, 1, 0, 'stand'); });
  }
  function choose(title, items) {
    const m = $('choice');
    m.innerHTML = `<p>${esc(title)}</p>` + items.map((it, i) => `<button data-i="${i}">${esc(it.label)}<small>${esc(it.note || '')}</small></button>`).join('') + '<button data-i="-1" class="quiet">Never mind</button>';
    m.hidden = false;
    m.onclick = e => { const b = e.target.closest('button[data-i]'); if (!b) return; m.hidden = true; const i = Number(b.dataset.i); if (i >= 0) items[i].go(); };
    m.querySelector('button').focus();
  }
  for (const [id, p] of [['bHome', 'home'], ['bBoard', 'board'], ['bLook', 'look'], ['bHelp', 'help']]) $(id).addEventListener('click', () => (panel === p ? closePanel() : openPanel(p)));
  $('bZoom').addEventListener('click', () => setZoom((zoom + ZOOMS.length - 1) % ZOOMS.length, true));
  view.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  $('bWave').addEventListener('click', () => { emit({ k: 'wave' }); toast('You wave at the street.'); });

  // ---- input
  let camX = 0, camY = 0;
  function toWorld(cx, cy) {
    const r = view.getBoundingClientRect();
    return [camX + (cx - r.left) / r.width * vw, camY + (cy - r.top) / r.height * vh];
  }
  let hover = null, mouseW = null;
  view.addEventListener('pointermove', e => {
    const [x, y] = toWorld(e.clientX, e.clientY);
    mouseW = [x, y];
    hover = hitTest(x, y);
    view.style.cursor = hover ? 'pointer' : 'default';
  });
  function hitTest(x, y) {
    for (const h of hotspots()) { const fy = W.feetY(h.floor); if (Math.abs(x - h.x) <= h.w / 2 && y <= fy + 4 && y >= fy - h.h) return h; }
    return null;
  }
  view.addEventListener('click', e => {
    $('choice').hidden = true;
    const [x, y] = toWorld(e.clientX, e.clientY);
    if (decorating && placing !== null) {
      const it = me.items[placing], k = it.k, apt = W.aptById(me.apt);
      const px = Math.round(x - W.ITEMS[k].w / 2);
      if (W.floorAt(x, y) !== apt.floor || !fits(k, px, it)) return toast("That spot doesn't fit. Try another spot in your flat.");
      it.x = px; it.placed = true; placing = null; decorating = false; hint('');
      save(); rebuild(); toast(`Placed the ${W.ITEMS[k].name.toLowerCase()}.`);
      return;
    }
    const h = hitTest(x, y);
    act = null;
    if (h) { target = h; routeTo(P, h.floor, Array.isArray(h.at) ? h.at[0] : h.x); return; }
    target = null;
    const f = W.floorAt(x, y);
    if (f !== 0 || (y > W.feetY(1) + 6 && y < W.WH)) routeTo(P, f, x);
  });
  let target = null;
  const keys = new Set();
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input,select,textarea')) return;
    const k = e.key.toLowerCase();
    if (k === '+' || k === '=') setZoom(zoom + 1);
    if (k === '-' || k === '_') setZoom(zoom - 1);
    if (k === 'escape') { closePanel(); $('choice').hidden = true; if (placing !== null) { placing = null; decorating = false; hint(''); } }
    if (['a', 'd', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); act = null; target = null; P.steps = []; e.preventDefault(); }
    if ((k === 'w' || k === 'arrowup' || k === 's' || k === 'arrowdown') && !P.climb && Math.abs(P.x - W.STAIR_CX) < 14) {
      e.preventDefault();
      const to = P.floor + (k === 'w' || k === 'arrowup' ? 1 : -1);
      if (to >= 0 && to <= W.ROOF) { act = null; P.steps = [{ walk: W.STAIR_CX }, { climb: to }]; }
    }
    if ((k === 'e' || k === 'enter') && !panel) { const h = nearest(); if (h) { e.preventDefault(); act = null; h.go(); } }
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // ---- ambient flatmates
  function npcThink(n) {
    const h = W.gameMinutes() / 60, home = n.home && W.aptById(n.home);
    const night = h >= 23 || h < 7;
    const r = Math.random();
    if (night && home) { n.state = 'sleep'; const b = W.baseFurniture(home)[0]; routeTo(n.m, home.floor, b.x + 40); n.sleepAt = home.side === 'A' ? [b.x + 28, W.feetY(home.floor) - 17, -1] : [b.x + 72, W.feetY(home.floor) - 17, 1]; return; }
    n.sleepAt = null;
    if (r < 0.25) { n.state = 'eat'; routeTo(n.m, 0, W.SPOTS.stools[(Math.random() * W.SPOTS.stools.length) | 0] + 1); return; }
    if (r < 0.45 && home) { n.state = 'home'; routeTo(n.m, home.floor, rand(home.x0 + 60, home.x1 - 60)); return; }
    if (r < 0.6) { n.state = 'shop'; routeTo(n.m, 0, rand(400, 700)); return; }
    if (r < 0.72) { n.state = 'bench'; routeTo(n.m, 0, rand(100, 150)); return; }
    if (r < 0.8) { n.state = 'roof'; routeTo(n.m, W.ROOF, rand(450, 700)); return; }
    n.state = 'stroll'; routeTo(n.m, 0, rand(20, W.WW - 20));
  }

  // ---- fit the screen: whole-pixel scaling when there's room, smooth below that
  function fit() {
    const st = $('stage'), w = st.clientWidth, h = st.clientHeight;
    let k = Math.min(w / vw, h / vh);
    if (k >= 2) k = Math.floor(k);
    view.style.width = Math.floor(vw * k) + 'px';
    view.style.height = Math.floor(vh * k) + 'px';
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe($('stage'));
  fit();

  // ---- main loop
  rebuild(true);
  status(); hud();
  $('loading').remove();
  let last = performance.now(), tick = 0, rentT = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; tick += dt;
    // needs drain while you play
    need('energy', -0.045 * dt); need('hunger', -0.06 * dt); need('fun', -0.05 * dt);
    // rent once per game day
    rentT -= dt;
    if (rentT <= 0) {
      rentT = 5;
      const d = W.gameDay();
      if (d > me.rentDay) { if (!me.owned) { me.credits -= W.RENT; toast(`Rent day: ${W.RENT} credits paid for flat ${me.apt}.`); } me.rentDay = d; save(); }
      rebuild();
      names.want(others().map(r => r.id).concat([...peers.values()].map(p => p.by)));
    }
    // keyboard walking
    const kl = keys.has('a') || keys.has('arrowleft'), kr = keys.has('d') || keys.has('arrowright');
    if ((kl || kr) && !P.climb) {
      const dir = kr ? 1 : -1, sp = W.WALK * (me.needs.energy < 8 ? 0.6 : 1);
      const nx = P.x + dir * sp * dt;
      if (W.canStand(P.floor, nx)) { P.x = nx; P.dist += sp * dt; }
      P.face = dir; P.pose = 'walk'; P.frame = Math.floor(P.dist / 5) % 4;
    } else if (!act) {
      const arrived = stepMover(P, dt, W.WALK * (me.needs.energy < 8 ? 0.6 : 1));
      if (arrived && target) { const t = target; target = null; if (Math.abs(P.x - (Array.isArray(t.at) ? t.at[0] : t.x)) < 40) t.go(); }
    }
    // timed action
    if (act) {
      if (act.at !== undefined && Math.abs(P.x - act.at) > 1) { const d = act.at - P.x; P.x += Math.sign(d) * Math.min(Math.abs(d), W.WALK * dt); P.face = Math.sign(d); P.pose = 'walk'; P.dist += W.WALK * dt; P.frame = Math.floor(P.dist / 5) % 4; }
      else {
        act.t += dt;
        if (act.t >= act.dur) { const d = act.done; act = null; d(); }
      }
    }
    // npcs
    for (const n of npcs) {
      if (n.m.steps.length) stepMover(n.m, dt, W.WALK * 0.75);
      else { n.wait -= dt; if (n.wait <= 0) { npcThink(n); n.wait = n.state === 'sleep' ? 40 : rand(6, 20); } }
    }
    // camera
    const tx = Math.max(0, Math.min(W.WW - vw, P.x - vw / 2)), ty = Math.max(0, Math.min(W.WH - vh, P.y - vh * ZOOMS[zoom].feet));
    camX += (tx - camX) * Math.min(1, dt * 4); camY += (ty - camY) * Math.min(1, dt * 4);

    // draw
    const m = W.gameMinutes(), dark = W.darkness(m), rain = W.raining();
    const people = [];
    for (const n of npcs) {
      const sleeping = n.state === 'sleep' && !n.m.steps.length && n.sleepAt;
      const sitting = n.state === 'eat' && !n.m.steps.length;
      people.push({ x: sleeping ? n.sleepAt[0] : n.m.x, y: sleeping ? n.sleepAt[1] : sitting ? n.m.y - 1 : n.m.y, look: n.look, face: sleeping ? n.sleepAt[2] : n.m.face, frame: n.m.frame, pose: sleeping ? 'sleep' : sitting ? 'sit' : n.m.pose, name: n.name, npc: true });
    }
    for (const p of peers.values()) people.push({ x: p.x, y: p.y, look: p.look, face: p.face, frame: p.frame, pose: p.pose, carry: p.carry, name: names.get(p.by) || 'Neighbour', peer: true });
    const meP = { x: P.x, y: P.y, look: me.look, face: P.face, frame: P.frame, pose: P.pose, carry: !!carry, me: true };
    if (act && act.t > 0) { meP.pose = act.pose; if (act.sleepAt) { meP.x = act.sleepAt[0]; meP.y = act.sleepAt[1]; meP.face = act.sleepAt[2]; } if (act.sitY) meP.y = P.y + act.sitY; }
    people.push(meP);
    const out = R.frame(camX, camY, {
      dark, rain, t: now / 1000, people,
      flicker: { lamp236: lampBroken() },
      drawDyn: (A, E) => {
        // steam from the noodle pots
        for (let i = 0; i < 9; i++) { const k = (now / 1000 * 0.6 + i / 9) % 1, sx = 1080 + (i % 3) * 20 + Math.sin(k * 6 + i) * 2, sy = W.GROUND - 58 - k * 26; A.fillStyle = `rgba(230,225,215,${0.35 * (1 - k)})`; A.fillRect(Math.round(sx), Math.round(sy), 2, 2); }
        // litter
        for (const l of litter()) { A.fillStyle = '#c8b890'; A.fillRect(l.x - 3, W.GROUND - 2, 3, 2); A.fillStyle = '#8a6a4a'; A.fillRect(l.x + 1, W.GROUND - 3, 2, 3); A.fillStyle = '#d84a3a'; A.fillRect(l.x - 1, W.GROUND - 3, 2, 1); }
        // placing ghost
        if (decorating && placing !== null && mouseW) {
          const it = me.items[placing], d = W.ITEMS[it.k], apt = W.aptById(me.apt), px = Math.round(mouseW[0] - d.w / 2), ok = fits(it.k, px, it);
          A.fillStyle = ok ? 'rgba(140,220,140,0.45)' : 'rgba(230,80,80,0.45)';
          const hh = d.layer === 'wall' ? 30 : d.layer === 'rug' ? 3 : 60, yy = d.layer === 'wall' ? W.feetY(apt.floor) - 98 : W.feetY(apt.floor) - hh;
          A.fillRect(px, yy, d.w, hh);
        }
        // hover outline on hotspots
        if (hover) { const fy = W.feetY(hover.floor); E.fillStyle = 'rgba(255,220,150,0.5)'; E.fillRect(Math.round(hover.x - hover.w / 2), fy + 1, hover.w, 1); }
      },
    });
    vctx.imageSmoothingEnabled = false;
    vctx.drawImage(out, 0, 0);
    labels(people);
    presence();
    if ((tick % 0.2) < dt) hud();
    requestAnimationFrame(frame);
  }
  // labels in screen space: names, prompts, progress
  const lab = $('labels');
  function labels(people) {
    const r = view.getBoundingClientRect(), sr = $('stage').getBoundingClientRect(), sx = r.width / vw, sy = r.height / vh;
    const pos = (x, y) => [(x - camX) * sx + r.left - sr.left, (y - camY) * sy + r.top - sr.top];
    let html = '';
    for (const p of people) {
      if (p.me) continue;
      const [x, y] = pos(p.x, p.y - (p.pose === 'sleep' ? 22 : 66));
      if (x < -40 || x > sr.width + 40 || y < -20 || y > sr.height + 20) continue;
      html += `<span class="tag${p.peer ? ' peer' : ''}" style="transform:translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)">${esc(p.name)}${p.pose === 'sleep' ? ' · asleep' : ''}</span>`;
    }
    const [mx, my] = pos(P.x, (act && act.sleepAt ? act.sleepAt[1] - 22 : P.y - 68));
    if (act && act.t > 0) html += `<span class="tag me" style="transform:translate(${Math.round(mx)}px,${Math.round(my)}px) translate(-50%,-100%)">${esc(act.label)}<i><b style="width:${(Math.min(1, act.t / act.dur) * 100).toFixed(0)}%"></b></i></span>`;
    else { const h = nearest(); if (h && !P.steps.length) html += `<span class="tag me prompt" style="transform:translate(${Math.round(mx)}px,${Math.round(my)}px) translate(-50%,-100%)"><kbd>E</kbd> ${esc(h.label)}</span>`; else if (carry) html += `<span class="tag me" style="transform:translate(${Math.round(mx)}px,${Math.round(my)}px) translate(-50%,-100%)">Parcel for ${esc(carry)}</span>`; }
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.a -= 0.016; f.y -= 0.3; if (f.a <= 0) { floats.splice(i, 1); continue; } const [fx, fy] = pos(f.x, f.y); html += `<span class="float" style="opacity:${Math.min(1, f.a)};transform:translate(${Math.round(fx)}px,${Math.round(fy)}px) translate(-50%,-100%)">${esc(f.t)}</span>`; }
    lab.innerHTML = html;
  }
  requestAnimationFrame(frame);
  toast(saved ? 'Welcome back to No 17.' : 'You rent a furnished flat at No 17. Odd jobs pay credits; the community board lists them.');
  return { state: () => ({ me, P, act, carry, npcs, mode, ready, cam: [camX, camY], view: [vw, vh], setZoom }), hotspots, R };
}
