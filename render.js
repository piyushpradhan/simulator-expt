// Flatmates v3: the lighting compositor. Albedo x light map, then glow, bloom, rain, wet-road reflections, grain.
import { VW, VH, WW, WH, CURB, GROUND } from './world.js';
import { drawWorld, skyline, person } from './art.js';
import { setCanvasFactory } from './sprites.js';

const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export class Renderer {
  constructor(make) {
    this.make = make; setCanvasFactory(make);
    this.world = make(WW, WH); this.worldEmit = make(WW, WH); this.fore = make(WW, WH);
    this.far = make(Math.ceil(VW + (WW - VW) * 0.25) + 20, 360); this.farEmit = make(this.far.width, 360);
    this.mid = make(Math.ceil(VW + (WW - VW) * 0.5) + 20, 360); this.midEmit = make(this.mid.width, 360);
    skyline(this.far.getContext('2d'), this.farEmit.getContext('2d'), this.far.width, 360, 4, true);
    skyline(this.mid.getContext('2d'), this.midEmit.getContext('2d'), this.mid.width, 360, 9, false);
    this.rim = make(40, 72); this.rim2 = make(40, 72);
    this.lights = [];
    this.splash = [];
    // grain and vignette
    this.grain = make(128, 128);
    const g = this.grain.getContext('2d');
    for (let i = 0; i < 2200; i++) { const v = Math.random() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect((Math.random() * 128) | 0, (Math.random() * 128) | 0, 1, 1); }
    this.setView(VW, VH);
  }
  // The internal screen size; a smaller view is a closer camera (same pixels, drawn bigger).
  setView(vw, vh) {
    const make = this.make;
    this.vw = vw; this.vh = vh;
    this.albedo = make(vw, vh); this.lit = make(vw, vh); this.light = make(vw, vh); this.glow = make(vw, vh);
    this.emit = make(vw, vh); this.out = make(vw, vh);
    this.bloomA = make(vw >> 2, vh >> 2); this.bloomB = make(vw >> 3, vh >> 3);
    this.drops = Array.from({ length: Math.round(220 * vw * vh / (VW * VH)) }, (_, i) => ({ x: (i * 97.3) % vw, y: (i * 53.7) % vh, s: 0.7 + ((i * 37) % 10) / 20 }));
    this.vig = make(vw, vh);
    const v = this.vig.getContext('2d');
    const gr = v.createRadialGradient(vw / 2, vh * 0.45, vh * 0.35, vw / 2, vh / 2, vw * 0.7);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(120,100,120,1)');
    v.fillStyle = gr; v.fillRect(0, 0, vw, vh);
  }
  build(state) {
    this.lights = drawWorld(this.world.getContext('2d'), this.worldEmit.getContext('2d'), state, this.fore.getContext('2d'));
  }
  // dyn: { dark (0..1), rain, t, people: [{x,y,look,face,frame,pose,carry}], flicker: {id: bool}, extraLights: [] , drawDyn(ctx, emitCtx) }
  frame(cx, cy, dyn) {
    const VW = this.vw, VH = this.vh;
    cx = Math.round(cx); cy = Math.round(cy);
    const { dark, rain, t } = dyn;
    const A = this.albedo.getContext('2d'), L = this.light.getContext('2d'), G = this.glow.getContext('2d'), E = this.emit.getContext('2d'), O = this.out.getContext('2d'), W = this.lit.getContext('2d');
    for (const c of [A, L, G, E, O, W]) { c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.imageSmoothingEnabled = false; }

    // 1. world albedo (static + people)
    A.clearRect(0, 0, VW, VH);
    A.drawImage(this.world, -cx, -cy);
    E.clearRect(0, 0, VW, VH);
    E.drawImage(this.worldEmit, -cx, -cy);
    A.save(); A.translate(-cx, -cy); E.save(); E.translate(-cx, -cy);
    if (dyn.drawDyn) dyn.drawDyn(A, E);
    for (const p of dyn.people) person(A, p.x, p.y, p.look, p.face, p.frame, p.pose, p.carry);
    A.restore(); E.restore();
    A.drawImage(this.fore, -cx, -cy); // awnings and the like pass in front of people

    // 2. light map: ambient plus every light in view
    const night = hex('#2e2848'), day = hex('#b4b0b8'), dusk = hex('#8a6a6a');
    const amb = dark > 0.6 ? mix(dusk, night, (dark - 0.6) / 0.4) : mix(day, dusk, Math.max(0, (dark - 0.2) / 0.4));
    L.fillStyle = rgb(amb); L.fillRect(0, 0, VW, VH);
    G.clearRect(0, 0, VW, VH);
    L.globalCompositeOperation = 'lighter'; G.globalCompositeOperation = 'lighter';
    const all = this.lights.concat(dyn.extraLights || []);
    for (const l of all) {
      if (l.lamp && dark < 0.45) continue;
      const sx = l.x - cx, sy = l.y - cy;
      if (sx < -l.r * 1.6 || sx > VW + l.r * 1.6 || sy < -l.r * 1.6 || sy > VH + l.r * 1.6) continue;
      let k = l.k * (0.35 + 0.65 * dark);
      if (dyn.flicker && dyn.flicker[l.id]) k *= (Math.sin(t * 37) + Math.sin(t * 23.3) > 0.6 ? 0.15 : 0.9);
      const c = hex(l.color);
      for (const [ctx, kk, rr] of [[L, k, 1], [G, k * 0.55, 0.8]]) {
        const r = l.r * rr;
        const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
        gr.addColorStop(0, rgb(c, Math.min(1, kk))); gr.addColorStop(0.35, rgb(c, Math.min(1, kk * 0.45))); gr.addColorStop(1, rgb(c, 0));
        ctx.fillStyle = gr; ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
        if (l.cone) { // a soft pool of light below the source
          ctx.save(); ctx.translate(sx, sy + r * 0.55); ctx.scale(1, 0.55);
          const g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.9);
          g2.addColorStop(0, rgb(c, Math.min(1, kk * 0.5))); g2.addColorStop(1, rgb(c, 0));
          ctx.fillStyle = g2; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore();
        }
      }
    }
    L.globalCompositeOperation = 'source-over'; G.globalCompositeOperation = 'source-over';

    // 3. lit world = albedo x light, keeping albedo's shape
    W.clearRect(0, 0, VW, VH);
    W.drawImage(this.albedo, 0, 0);
    W.globalCompositeOperation = 'multiply'; W.drawImage(this.light, 0, 0);
    W.globalCompositeOperation = 'destination-in'; W.drawImage(this.albedo, 0, 0);
    W.globalCompositeOperation = 'source-over';

    // 4. sky and skyline behind
    const skyTop = mix(hex('#0d0a16'), hex('#5a6a7a'), 1 - dark), skyBot = mix(hex('#3a2434'), hex('#a8a4a0'), 1 - dark);
    const sg = O.createLinearGradient(0, 0, 0, VH);
    sg.addColorStop(0, rgb(skyTop)); sg.addColorStop(0.75, rgb(skyBot)); sg.addColorStop(1, rgb(skyBot));
    O.fillStyle = sg; O.fillRect(0, 0, VW, VH);
    // parallax: each skyline's foot sits behind the street blocks at the floor-2 view and drifts with the camera
    const farX = -Math.round(cx * 0.25), farY = Math.round(GROUND - 150 - 170 - (cy - 170) * 0.25 - 360);
    const midX = -Math.round(cx * 0.5), midY = Math.round(GROUND - 120 - 170 - (cy - 170) * 0.5 - 360);
    O.globalAlpha = 0.85 + 0.15 * dark; O.drawImage(this.far, farX, farY); O.globalAlpha = 1;
    O.fillStyle = rgb(skyBot, 0.35 * dark); O.fillRect(0, 0, VW, VH);
    O.drawImage(this.mid, midX, midY);
    O.globalAlpha = dark; O.drawImage(this.farEmit, farX, farY); O.drawImage(this.midEmit, midX, midY); O.globalAlpha = 1;
    // haze between the skyline and the street
    const hz = O.createLinearGradient(0, VH * 0.2, 0, VH);
    hz.addColorStop(0, 'rgba(90,60,80,0)'); hz.addColorStop(1, `rgba(120,80,90,${0.25 * dark + 0.1})`);
    O.fillStyle = hz; O.fillRect(0, 0, VW, VH);

    // 5. lit world, then glowing things
    O.drawImage(this.lit, 0, 0);
    O.globalAlpha = 0.25 + 0.75 * dark; O.drawImage(this.emit, 0, 0); O.globalAlpha = 1;

    // 6. rim light on people, from the brightest light nearby
    this.rimLights(O, cx, cy, dyn, all, dark);

    // 7. volumetric glow and bloom
    O.globalCompositeOperation = 'screen'; O.globalAlpha = 0.32; O.drawImage(this.glow, 0, 0); O.globalAlpha = 1;
    const B1 = this.bloomA.getContext('2d'), B2 = this.bloomB.getContext('2d');
    B1.imageSmoothingEnabled = B2.imageSmoothingEnabled = true; O.imageSmoothingEnabled = true;
    B1.clearRect(0, 0, VW >> 2, VH >> 2); B1.drawImage(this.emit, 0, 0, VW >> 2, VH >> 2); B1.globalAlpha = 0.6; B1.drawImage(this.glow, 0, 0, VW >> 2, VH >> 2); B1.globalAlpha = 1;
    B2.clearRect(0, 0, VW >> 3, VH >> 3); B2.drawImage(this.bloomA, 0, 0, VW >> 3, VH >> 3);
    O.globalCompositeOperation = 'lighter';
    O.globalAlpha = 0.35 + 0.35 * dark; O.drawImage(this.bloomA, 0, 0, VW, VH);
    O.globalAlpha = 0.45 + 0.35 * dark; O.drawImage(this.bloomB, 0, 0, VW, VH);
    O.globalAlpha = 1; O.globalCompositeOperation = 'source-over'; O.imageSmoothingEnabled = false;

    // 8. wet road: mirror what's above the curb, with a ripple
    const ry = CURB + 3 - cy;
    if (ry < VH) {
      const a = rain ? 0.5 : 0.3;
      for (let y = Math.max(0, ry); y < VH; y++) {
        const d = y - ry, src = ry - 2 - d * 1.15;
        if (src < 0) break;
        const wob = Math.round(Math.sin(d * 0.9 + t * (rain ? 6 : 2)) * (rain ? 1.4 : 0.6) * Math.min(1, d / 6));
        O.globalAlpha = a * (1 - d / (VH - ry + 30));
        O.drawImage(this.out, 0, Math.round(src), VW, 1, wob, y, VW, 1);
      }
      O.globalAlpha = 1;
      O.fillStyle = 'rgba(16,12,20,0.18)'; O.fillRect(0, ry, VW, VH - ry);
    }

    // 9. rain
    if (rain) {
      O.globalCompositeOperation = 'lighter';
      O.fillStyle = 'rgba(150,160,200,0.28)';
      for (const d of this.drops) {
        d.y += 5.5 * d.s; d.x -= 0.9 * d.s;
        if (d.y > VH) { d.y -= VH + 10; d.x = (d.x + 137) % VW; if (Math.random() < 0.5) this.splash.push({ x: d.x, y: GROUND - cy + (Math.random() * 6) | 0, t: 0 }); }
        if (d.x < 0) d.x += VW;
        O.fillRect(Math.round(d.x), Math.round(d.y), 1, d.s > 1 ? 4 : 3);
      }
      O.fillStyle = 'rgba(170,180,220,0.4)';
      this.splash = this.splash.filter(s => (s.t += 1) < 6);
      for (const s of this.splash) { O.fillRect(s.x - (s.t >> 1), s.y - 1, 1, 1); O.fillRect(s.x + (s.t >> 1), s.y - 1, 1, 1); }
      O.globalCompositeOperation = 'source-over';
    }

    // 10. vignette and film grain
    O.globalCompositeOperation = 'multiply'; O.drawImage(this.vig, 0, 0);
    O.globalCompositeOperation = 'overlay'; O.globalAlpha = 0.07;
    const gx = ((t * 977) % 128) | 0, gy = ((t * 613) % 128) | 0;
    for (let y = -gy; y < VH; y += 128) for (let x = -gx; x < VW; x += 128) O.drawImage(this.grain, x, y);
    O.globalAlpha = 1; O.globalCompositeOperation = 'source-over';
    return this.out;
  }
  rimLights(O, cx, cy, dyn, all, dark) {
    const R = this.rim.getContext('2d');
    R.imageSmoothingEnabled = false;
    for (const p of dyn.people) {
      if (p.pose === 'sleep') continue;
      let best = null, bs = 0;
      for (const l of all) {
        if (l.lamp && dark < 0.45) continue;
        const dx = l.x - p.x, dy = l.y - (p.y - 32), d = Math.hypot(dx, dy);
        if (d > l.r) continue;
        const s = l.k * (1 - d / l.r);
        if (s > bs) { bs = s; best = { dx, dy, l }; }
      }
      if (!best || bs < 0.12) continue;
      const ox = Math.abs(best.dx) > 4 ? Math.sign(best.dx) : 0, oy = best.dy < -8 ? -1 : 0;
      if (!ox && !oy) continue;
      const R2 = this.rim2.getContext('2d');
      R.globalCompositeOperation = 'source-over'; R.clearRect(0, 0, 40, 72); R2.clearRect(0, 0, 40, 72);
      person(R, 20, 66, p.look, p.face, p.frame, p.pose, p.carry);
      person(R2, 20 - ox, 66 - oy, p.look, p.face, p.frame, p.pose, p.carry);
      R.globalCompositeOperation = 'destination-out'; R.drawImage(this.rim2, 0, 0);
      R.globalCompositeOperation = 'source-atop'; R.fillStyle = best.l.color; R.fillRect(0, 0, 40, 72);
      R.globalCompositeOperation = 'source-over';
      O.globalCompositeOperation = 'lighter'; O.globalAlpha = Math.min(0.75, bs * 1.5 * (0.4 + dark * 0.6));
      O.drawImage(this.rim, Math.round(p.x) - 20 - cx, Math.round(p.y) - 66 - cy);
      O.globalAlpha = 1; O.globalCompositeOperation = 'source-over';
    }
  }
}
