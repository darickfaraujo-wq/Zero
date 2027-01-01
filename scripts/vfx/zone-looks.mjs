/**
 * Aparência contínua das áreas em campo, uma para cada magia/elemento (vista de cima e sempre dentro do formato da área):
 * gelo (chão congelado com flocos e rachaduras), fogo (chão queimado com lava e chamas), parede de terra (pedras empilhadas),
 * ácido (poça borbulhante), sombras (poça escura com tentáculos), luz sagrada (raios e halo), arcano (círculo de runas),
 * tempestade (nuvem com relâmpagos) e natureza (trepadeiras). Cada uma recebe `k`: { fade, power, pulse, last } a cada quadro, para
 * enfraquecer conforme a duração acaba, brilhar quando a rodada vira e tremeluzir na última rodada.
 */
import { fx } from "./animations.mjs";

const { makeSprite, rand, ADD } = fx;
const pick = list => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

import { shapePath, pointInGeom } from "../rules/shapes.mjs";
export { shapePath };
export const boundsOf = g => g.shape === "circle" ? { x: g.x - g.r, y: g.y - g.r, w: g.r * 2, h: g.r * 2 } : { x: g.x, y: g.y, w: g.w, h: g.h };
export const centerOfGeom = g => g.shape === "circle" ? { x: g.x, y: g.y } : { x: g.cx ?? g.x + g.w / 2, y: g.cy ?? g.y + g.h / 2 };
export function randomPoint(g) {
  if (g.shape === "poly") { for (let i = 0; i < 24; i++) { const x = rand(g.x, g.x + g.w), y = rand(g.y, g.y + g.h); if (pointInGeom(x, y, g)) return { x, y }; } return { x: g.polys[0][0], y: g.polys[0][1] }; }
  if (g.shape === "circle") { const a = rand(0, Math.PI * 2), d = Math.sqrt(Math.random()) * g.r; return { x: g.x + Math.cos(a) * d, y: g.y + Math.sin(a) * d }; }
  return { x: g.x + Math.random() * g.w, y: g.y + Math.random() * g.h };
}
const areaIn = (g, unit) => (g.shape === "circle" ? Math.PI * g.r * g.r : g.w * g.h) / (unit * unit);
const fill = (g, geom, color, alpha) => { g.beginFill(color, alpha); shapePath(g, geom); g.endFill(); return g; };
const ROUND = () => ({ cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND });
const walk = (start, angle, segments, length, wobble = 0.6) => { const pts = [start]; let { x, y } = start; for (let i = 0; i < segments; i++) { angle += rand(-wobble, wobble); x += Math.cos(angle) * length; y += Math.sin(angle) * length; pts.push({ x, y }); } return pts; };
const poly = (g, pts) => { g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); };
const flicker = k => (k.last ? 0.55 + 0.45 * Math.random() : 1);

/** Floco de neve de 6 braços desenhado em `g`. */
function snowflake(g, at, R, rotation, color, alpha) {
  for (let i = 0; i < 6; i++) {
    const a = rotation + i * Math.PI / 3, tip = { x: at.x + Math.cos(a) * R, y: at.y + Math.sin(a) * R };
    g.lineStyle({ width: 1.8, color, alpha, ...ROUND() }).moveTo(at.x, at.y).lineTo(tip.x, tip.y);
    for (const f of [0.45, 0.72]) { const base = { x: at.x + Math.cos(a) * R * f, y: at.y + Math.sin(a) * R * f }; for (const s of [-1, 1]) g.lineStyle({ width: 1.4, color, alpha, ...ROUND() }).moveTo(base.x, base.y).lineTo(base.x + Math.cos(a + s * 0.9) * R * 0.24 * (1.2 - f), base.y + Math.sin(a + s * 0.9) * R * 0.24 * (1.2 - f)); }
  }
}

/* ---------- gelo: Área Congelada ---------- */
function ice(layer, geom, unit) {
  const b = boundsOf(geom), area = areaIn(geom, unit);
  const base = fill(new PIXI.Graphics(), geom, 0xbfe6ff, 0.3), frost = new PIXI.Graphics(), sheen = new PIXI.Graphics(); sheen.blendMode = ADD(); layer.addChild(base, frost, sheen);
  for (let i = 0; i < Math.max(6, area * 2); i++) { frost.lineStyle({ width: 1.6, color: 0xffffff, alpha: 0.55, ...ROUND() }); poly(frost, walk(randomPoint(geom), rand(0, Math.PI * 2), 4, unit * rand(0.12, 0.3))); }
  for (let i = 0; i < Math.max(4, area * 1.3); i++) snowflake(frost, randomPoint(geom), unit * rand(0.16, 0.34), rand(0, Math.PI), pick([0xffffff, 0xdff4ff, 0x9fd8ff]), 0.8);
  const stars = Array.from({ length: Math.min(26, Math.max(8, Math.round(area * 3))) }, () => { const p = randomPoint(geom); return { s: makeSprite(layer, "star", { x: p.x, y: p.y, color: 0xffffff, scale: rand(0.12, 0.26), alpha: 0 }), ph: rand(0, 6.28), sp: rand(1.2, 2.6) }; });
  const mist = Array.from({ length: 5 }, () => { const p = randomPoint(geom); return { s: makeSprite(layer, "glow", { x: p.x, y: p.y, color: 0xcdefff, scale: unit * 0.03, alpha: 0 }), vx: rand(-0.06, 0.06) * unit, vy: rand(-0.06, 0.06) * unit }; });
  return { tick(dt, time, k) {
    base.alpha = k.fade * (0.5 + 0.5 * k.power) * flicker(k); frost.alpha = Math.min(1, k.fade * (0.55 + 0.45 * k.power) + k.pulse * 0.35);
    sheen.clear(); const cycle = (time % 4.5) / 4.5, x0 = b.x - b.h + (b.w + b.h) * cycle; sheen.beginFill(0xffffff, 0.15 * k.fade * k.power).drawPolygon([x0, b.y + b.h, x0 + unit * 0.5, b.y + b.h, x0 + unit * 0.5 + b.h, b.y, x0 + b.h, b.y]).endFill();
    for (const st of stars) { const v = Math.sin(time * st.sp + st.ph); st.s.alpha = v > 0 ? v ** 3 * k.fade * k.power : 0; if (v < -0.98) { const p = randomPoint(geom); st.s.position.set(p.x, p.y); } st.s.rotation += dt; }
    for (const m of mist) { m.s.x += m.vx * dt; m.s.y += m.vy * dt; if (m.s.x < b.x || m.s.x > b.x + b.w) m.vx *= -1; if (m.s.y < b.y || m.s.y > b.y + b.h) m.vy *= -1; m.s.alpha = 0.16 * k.fade * k.power * (1 + k.pulse); }
  } };
}

/* ---------- fogo: Torre de Fogo / chamas ---------- */
function fire(layer, geom, unit) {
  const area = areaIn(geom, unit), base = fill(new PIXI.Graphics(), geom, 0x1b0e08, 0.55), lavaA = new PIXI.Graphics(), lavaB = new PIXI.Graphics(); lavaA.blendMode = ADD(); lavaB.blendMode = ADD(); layer.addChild(base, lavaA, lavaB);
  for (let i = 0; i < Math.max(6, area * 3); i++) { const pts = walk(randomPoint(geom), rand(0, Math.PI * 2), 5, unit * rand(0.14, 0.26)), g = i % 2 ? lavaA : lavaB; g.lineStyle({ width: 4, color: 0xff5a1a, alpha: 0.55, ...ROUND() }); poly(g, pts); g.lineStyle({ width: 1.6, color: 0xffd27a, alpha: 0.95, ...ROUND() }); poly(g, pts); }
  const flames = Array.from({ length: clamp(Math.round(area * 5), 10, 60) }, () => { const p = randomPoint(geom); return { s: makeSprite(layer, "glow", { x: p.x, y: p.y, color: pick([0xff3a1a, 0xff5a1a, 0xff7a1a, 0xffa43a, 0xffd27a]), scale: 0.01, alpha: 0 }), x: p.x, y: p.y, size: rand(0.8, 1.6), ph: rand(0, 6.28), sp: rand(5, 11) }; });
  const embers = Array.from({ length: clamp(Math.round(area * 4), 8, 40) }, () => { const p = randomPoint(geom), a = rand(0, 6.28); return { s: makeSprite(layer, "dot", { x: p.x, y: p.y, color: 0xffa43a, scale: rand(0.2, 0.4), alpha: 0 }), x: p.x, y: p.y, vx: Math.cos(a) * rand(0.1, 0.35) * unit, vy: Math.sin(a) * rand(0.1, 0.35) * unit, age: Math.random(), life: rand(0.8, 1.6) }; });
  const heat = new PIXI.Graphics(); heat.blendMode = ADD(); layer.addChild(heat);
  return { tick(dt, time, k) {
    base.alpha = k.fade * (0.6 + 0.4 * k.power); lavaA.alpha = k.fade * k.power * (0.5 + 0.5 * Math.sin(time * 5)) + k.pulse * 0.4; lavaB.alpha = k.fade * k.power * (0.5 + 0.5 * Math.sin(time * 5 + 2.4)) + k.pulse * 0.4;
    for (const f of flames) { const w = 0.5 + 0.5 * Math.sin(time * f.sp + f.ph); f.s.position.set(f.x + Math.sin(time * 3 + f.ph) * unit * 0.05, f.y + Math.cos(time * 2.4 + f.ph) * unit * 0.05); f.s.scale.set(unit * 0.022 * f.size * (0.7 + 0.5 * w) * (0.55 + 0.45 * k.power)); f.s.alpha = k.fade * (0.35 + 0.5 * w) * k.power * flicker(k) + k.pulse * 0.3; }
    for (const e of embers) { e.age += dt / e.life; if (e.age >= 1) { const p = randomPoint(geom); e.x = p.x; e.y = p.y; e.age = 0; } e.x += e.vx * dt; e.y += e.vy * dt; e.s.position.set(e.x, e.y); e.s.alpha = k.fade * k.power * Math.sin(Math.PI * e.age); }
    heat.clear(); heat.lineStyle(4, 0xff7a1a, k.fade * k.power * (0.25 + 0.2 * Math.sin(time * 4))); shapePath(heat, geom);
  } };
}

/* ---------- parede de terra: Parede Natural ---------- */
function wall(layer, geom, unit) {
  const b = boundsOf(geom), blocks = new PIXI.Graphics(), edge = new PIXI.Graphics(), crumble = new PIXI.Graphics(); edge.blendMode = ADD(); layer.addChild(blocks, crumble, edge);
  const row = unit * 0.22, palette = [0x5a4632, 0x6b543b, 0x4a3a28, 0x7a6247, 0x575049, 0x6b6257];
  for (let y = b.y, r = 0; y < b.y + b.h; y += row, r++) {
    let x = b.x - (r % 2 ? unit * 0.18 : 0);
    while (x < b.x + b.w) {
      const w = unit * rand(0.28, 0.5), j = () => rand(-2, 2), moss = Math.random() < 0.12;
      const pts = [x + j(), y + j(), x + w + j(), y + j(), x + w + j(), y + row + j(), x + j(), y + row + j()];
      blocks.lineStyle(1.6, 0x1b130c, 0.95).beginFill(moss ? 0x4f6b32 : pick(palette), 1).drawPolygon(pts).endFill();
      blocks.lineStyle(1.2, 0xe3cfa8, 0.28).moveTo(pts[0] + 1, pts[1] + 1).lineTo(pts[2] - 1, pts[3] + 1);
      x += w;
    }
  }
  for (let i = 0; i < Math.max(3, areaIn(geom, unit) * 4); i++) { crumble.lineStyle({ width: 1.6, color: 0x120c07, alpha: 0.9, ...ROUND() }); poly(crumble, walk(randomPoint(geom), rand(0, 6.28), 3, unit * rand(0.1, 0.2), 0.9)); }
  const dust = Array.from({ length: 10 }, () => { const p = randomPoint(geom); return { s: makeSprite(layer, "glow", { x: p.x, y: p.y, color: 0x9a8160, scale: 0.01, alpha: 0 }), age: Math.random(), life: rand(1.4, 2.6) }; });
  return { tick(dt, time, k) {
    blocks.alpha = k.fade * (0.78 + 0.22 * k.power); crumble.alpha = k.fade * (1 - k.power) * 1.6 * flicker(k); // com o tempo a parede racha
    edge.clear(); edge.lineStyle(3, 0xcdb48a, k.fade * (0.18 + 0.2 * Math.sin(time * 2.4) + k.pulse * 0.5)); shapePath(edge, geom);
    for (const d of dust) { d.age += dt / d.life; if (d.age >= 1) { const p = randomPoint(geom); d.s.position.set(p.x, p.y); d.age = 0; } d.s.scale.set(unit * 0.012 * (0.5 + d.age)); d.s.alpha = 0.3 * k.fade * Math.sin(Math.PI * d.age) * (1 - k.power + 0.2); }
  } };
}

/* ---------- ácido ---------- */
function acid(layer, geom, unit) {
  const b = boundsOf(geom), base = fill(new PIXI.Graphics(), geom, 0x4fbf2a, 0.4), shine = new PIXI.Graphics(), pops = new PIXI.Graphics(); shine.blendMode = ADD(); pops.blendMode = ADD(); layer.addChild(base, shine, pops);
  const bubbles = Array.from({ length: clamp(Math.round(areaIn(geom, unit) * 3), 8, 40) }, () => ({ ...randomPoint(geom), age: Math.random(), life: rand(0.7, 1.5), r: unit * rand(0.06, 0.14) }));
  return { tick(dt, time, k) {
    base.alpha = k.fade * (0.55 + 0.45 * k.power) * flicker(k) + k.pulse * 0.2; shine.clear(); for (let i = 0; i < 4; i++) { const y = b.y + ((time * 0.15 + i / 4) % 1) * b.h; shine.lineStyle(2, 0xd7ff9a, 0.22 * k.fade * k.power).moveTo(b.x, y).lineTo(b.x + b.w, y + Math.sin(time * 2 + i) * unit * 0.05); }
    pops.clear(); for (const bu of bubbles) { bu.age += dt / bu.life; if (bu.age >= 1) { Object.assign(bu, randomPoint(geom), { age: 0 }); } const r = bu.r * (0.3 + bu.age); pops.lineStyle(2, 0xcaff8a, 0.8 * k.fade * k.power * (1 - bu.age)).drawCircle(bu.x, bu.y, r); }
  } };
}

/* ---------- sombras ---------- */
function shadow(layer, geom, unit) {
  const c = centerOfGeom(geom), reach = geom.shape === "circle" ? geom.r : Math.hypot(geom.w, geom.h) / 2;
  const base = fill(new PIXI.Graphics(), geom, 0x14081f, 0.65), tendrils = new PIXI.Graphics(); layer.addChild(base, tendrils);
  const arms = Array.from({ length: 9 }, (_, i) => ({ a: i * Math.PI * 2 / 9, ph: rand(0, 6.28), w: unit * rand(0.06, 0.12) }));
  const wisps = Array.from({ length: 8 }, () => { const s = makeSprite(layer, "glow", { x: c.x, y: c.y, color: 0x3b1d66, scale: 0.01, alpha: 0 }); s.blendMode = 0; return { s, a: rand(0, 6.28), r: rand(0.2, 0.8) * reach, sp: rand(0.2, 0.6) }; });
  return { tick(dt, time, k) {
    base.alpha = k.fade * (0.55 + 0.45 * k.power) + k.pulse * 0.15; tendrils.clear();
    for (const arm of arms) { let prev = c; for (let s = 1; s <= 8; s++) { const u = s / 8, a = arm.a + Math.sin(time * 0.8 + arm.ph + u * 2) * 0.45 * u + time * 0.1, p = { x: c.x + Math.cos(a) * reach * u * 0.95, y: c.y + Math.sin(a) * reach * u * 0.95 }; tendrils.lineStyle({ width: arm.w * (1 - u * 0.8), color: 0x4a2480, alpha: 0.75 * k.fade * k.power * flicker(k), ...ROUND() }).moveTo(prev.x, prev.y).lineTo(p.x, p.y); prev = p; } }
    for (const w of wisps) { const a = w.a + time * w.sp; w.s.position.set(c.x + Math.cos(a) * w.r, c.y + Math.sin(a) * w.r); w.s.scale.set(unit * 0.03); w.s.alpha = 0.5 * k.fade * k.power; }
  } };
}

/* ---------- luz sagrada ---------- */
function holy(layer, geom, unit) {
  const c = centerOfGeom(geom), reach = geom.shape === "circle" ? geom.r : Math.hypot(geom.w, geom.h) / 2;
  const base = fill(new PIXI.Graphics(), geom, 0xffe9a8, 0.2), rays = new PIXI.Graphics(); rays.blendMode = ADD(); layer.addChild(base, rays);
  const motes = Array.from({ length: clamp(Math.round(areaIn(geom, unit) * 3), 8, 36) }, () => { const p = randomPoint(geom); return { s: makeSprite(layer, "star", { x: p.x, y: p.y, color: pick([0xfff0b0, 0xffd96a, 0xffffff]), scale: rand(0.12, 0.28), alpha: 0 }), ph: rand(0, 6.28), sp: rand(0.8, 1.8) }; });
  return { tick(dt, time, k) {
    base.alpha = k.fade * (0.6 + 0.4 * k.power) + k.pulse * 0.3; rays.clear(); const halo = 0.85 + 0.15 * Math.sin(time * 2);
    for (let i = 0; i < 20; i++) { const a = time * 0.25 + i * Math.PI / 10; rays.lineStyle(i % 2 ? 2 : 4, 0xfff4c2, 0.28 * k.fade * k.power * flicker(k)).moveTo(c.x + Math.cos(a) * reach * 0.1, c.y + Math.sin(a) * reach * 0.1).lineTo(c.x + Math.cos(a) * reach * 1.2, c.y + Math.sin(a) * reach * 1.2); }
    rays.lineStyle(3, 0xffd96a, 0.6 * k.fade * k.power * halo).drawCircle(c.x, c.y, reach * 0.55 * halo);
    for (const m of motes) { const v = Math.sin(time * m.sp + m.ph); m.s.alpha = v > 0 ? v * k.fade * k.power : 0; m.s.rotation += dt * 0.8; }
  } };
}

/* ---------- arcano ---------- */
function arcane(layer, geom, unit) {
  const c = centerOfGeom(geom), r = (geom.shape === "circle" ? geom.r : Math.min(geom.w, geom.h) / 2) * 0.88;
  const base = fill(new PIXI.Graphics(), geom, 0x6a4aa0, 0.16), glyph = new PIXI.Graphics(); glyph.blendMode = ADD(); layer.addChild(base, glyph);
  const sparks = Array.from({ length: clamp(Math.round(areaIn(geom, unit) * 3), 8, 30) }, () => { const p = randomPoint(geom); return { s: makeSprite(layer, "star", { x: p.x, y: p.y, color: pick([0xb88cff, 0xffffff, 0x8fb8ff]), scale: rand(0.12, 0.3), alpha: 0 }), ph: rand(0, 6.28), sp: rand(1, 2.4) }; });
  return { tick(dt, time, k) {
    base.alpha = k.fade * (0.6 + 0.4 * k.power) + k.pulse * 0.3; glyph.clear(); const col = 0xb88cff, a = k.fade * k.power * flicker(k);
    glyph.lineStyle(3, col, 0.9 * a).drawCircle(c.x, c.y, r); glyph.lineStyle(1.6, col, 0.7 * a).drawCircle(c.x, c.y, r * 0.8);
    for (let n = 0; n < 2; n++) { glyph.lineStyle(2, col, 0.8 * a); for (let i = 0; i <= 3; i++) { const ang = time * 0.5 * (n ? -1 : 1) + n * Math.PI / 3 + i * Math.PI * 2 / 3, x = c.x + Math.cos(ang) * r * 0.78, y = c.y + Math.sin(ang) * r * 0.78; i ? glyph.lineTo(x, y) : glyph.moveTo(x, y); } }
    for (let i = 0; i < 24; i++) { const ang = time * 0.3 + i * Math.PI / 12; glyph.lineStyle(2, 0xffffff, 0.6 * a).moveTo(c.x + Math.cos(ang) * r * 0.9, c.y + Math.sin(ang) * r * 0.9).lineTo(c.x + Math.cos(ang) * r, c.y + Math.sin(ang) * r); }
    for (const s of sparks) { const v = Math.sin(time * s.sp + s.ph); s.s.alpha = v > 0 ? v ** 2 * k.fade * k.power : 0; s.s.rotation += dt; }
  } };
}

/* ---------- tempestade ---------- */
function storm(layer, geom, unit) {
  const base = fill(new PIXI.Graphics(), geom, 0x1a2433, 0.4), arcs = new PIXI.Graphics(); arcs.blendMode = ADD(); layer.addChild(base, arcs);
  let next = 0, arc = null;
  return { tick(dt, time, k) {
    base.alpha = k.fade * (0.6 + 0.4 * k.power) * (0.8 + 0.2 * Math.sin(time * 3)); arcs.clear();
    if (time > next) { next = time + rand(0.3, 0.8); arc = { at: time, a: randomPoint(geom), b: randomPoint(geom) }; }
    if (arc && time - arc.at < 0.14) { const pts = [arc.a]; for (let i = 1; i < 7; i++) { const u = i / 7; pts.push({ x: arc.a.x + (arc.b.x - arc.a.x) * u + rand(-1, 1) * unit * 0.15, y: arc.a.y + (arc.b.y - arc.a.y) * u + rand(-1, 1) * unit * 0.15 }); } pts.push(arc.b); for (const [w, c, al] of [[unit * 0.1, 0x7fd4ff, 0.4], [unit * 0.03, 0xffffff, 1]]) { arcs.lineStyle({ width: w, color: c, alpha: al * k.fade * k.power, ...ROUND() }); poly(arcs, pts); } }
  } };
}

/* ---------- natureza (trepadeiras) ---------- */
function nature(layer, geom, unit) {
  const b = boundsOf(geom), c = centerOfGeom(geom), base = fill(new PIXI.Graphics(), geom, 0x3f9a2a, 0.24), vines = new PIXI.Graphics(); layer.addChild(base, vines);
  const count = Math.max(6, Math.round(areaIn(geom, unit) * 4));
  for (let i = 0; i < count; i++) {
    const edge = randomPoint(geom), start = { x: edge.x < c.x ? b.x : b.x + b.w, y: edge.y }, pts = walk(start, Math.atan2(c.y - start.y, c.x - start.x), 6, unit * rand(0.12, 0.2), 0.7);
    vines.lineStyle({ width: unit * 0.045, color: 0x2f6b1d, alpha: 0.95, ...ROUND() }); poly(vines, pts);
    pts.forEach((p, j) => { if (j % 2 === 0 && j > 0) vines.lineStyle(0).beginFill(pick([0x6bdc3b, 0x8aef4a, 0x3f9a2a]), 0.95).drawEllipse(p.x + rand(-4, 4), p.y + rand(-4, 4), unit * 0.07, unit * 0.04).endFill(); });
  }
  const pollen = Array.from({ length: 14 }, () => { const p = randomPoint(geom); return { s: makeSprite(layer, "dot", { x: p.x, y: p.y, color: 0xc8e86a, scale: rand(0.2, 0.4), alpha: 0 }), x: p.x, y: p.y, ph: rand(0, 6.28) }; });
  return { tick(dt, time, k) {
    base.alpha = k.fade * (0.6 + 0.4 * k.power); vines.alpha = k.fade * (0.75 + 0.25 * k.power) * flicker(k) + k.pulse * 0.2;
    for (const p of pollen) { p.s.position.set(p.x + Math.sin(time + p.ph) * unit * 0.15, p.y + Math.cos(time * 0.8 + p.ph) * unit * 0.15); p.s.alpha = k.fade * k.power * (0.4 + 0.4 * Math.sin(time * 1.6 + p.ph)); }
  } };
}

export const LOOKS = { ice, fire, wall, acid, shadow, holy, arcane, storm, nature };
