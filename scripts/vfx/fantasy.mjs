/**
 * Animações de fantasia vistas DE CIMA (o mapa é plano): nada sobe nem cai; os efeitos se espalham, giram ou se fecham no plano do chão
 * (anéis, raios, espirais, estilhaços radiais) e a «altura» é sugerida por brilho e tamanho. Estilo das mais usadas com o Sequencer/JB2A.
 * Tudo desenhado por código (PIXI), sem arquivos.
 */
import { fx, registerPreset } from "./animations.mjs";

const { makeSprite, run, sparks, flash, ring, ease, rand, ADD } = fx;
const pick = list => list[Math.floor(Math.random() * list.length)];
const wait = ms => run(ms, () => {});
const ROUND = () => ({ cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND });
const curve = (a, c, b, u) => ({ x: (1 - u) ** 2 * a.x + 2 * (1 - u) * u * c.x + u * u * b.x, y: (1 - u) ** 2 * a.y + 2 * (1 - u) * u * c.y + u * u * b.y });
const polar = (at, angle, radius) => ({ x: at.x + Math.cos(angle) * radius, y: at.y + Math.sin(angle) * radius });

async function shake(ms, amplitude) {
  const pivot = canvas.stage.pivot; let ox = 0, oy = 0;
  await run(ms, t => { const k = (1 - t) * amplitude, dx = rand(-k, k), dy = rand(-k, k); pivot.x += dx - ox; pivot.y += dy - oy; ox = dx; oy = dy; });
  pivot.x -= ox; pivot.y -= oy;
}

/** Projétil luminoso por uma curva no plano (com rastro). `arc` sugere altura aumentando o brilho no meio do caminho. */
async function dart(layer, from, to, { color, size = 0.5, ms = 500, bend = 0, trail = 0.6, arc = false }) {
  const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, ctrl = { x: (from.x + to.x) / 2 - dy / len * bend, y: (from.y + to.y) / 2 + dx / len * bend };
  const body = makeSprite(layer, "glow", { x: from.x, y: from.y, color, scale: size }), core = makeSprite(layer, "dot", { x: from.x, y: from.y, color: 0xffffff, scale: size * 0.9 });
  const puffs = []; let next = 0;
  await run(ms, t => {
    const at = curve(from, ctrl, to, t), height = arc ? 1 + 0.45 * Math.sin(Math.PI * t) : 1;
    body.position.set(at.x, at.y); core.position.set(at.x, at.y); body.scale.set(size * height); core.scale.set(size * 0.9 * height);
    if (t >= next) { next = t + 0.03; puffs.push({ s: makeSprite(layer, "glow", { x: at.x + rand(-3, 3), y: at.y + rand(-3, 3), color, scale: size * 0.7, alpha: trail }), born: t }); }
    for (const puff of puffs) { const age = Math.min(1, (t - puff.born) / 0.25); puff.s.alpha = trail * (1 - age); puff.s.scale.set(size * 0.7 * (1 - age * 0.7)); }
  });
  body.destroy(); core.destroy(); puffs.forEach(puff => puff.s.destroy());
}

const smallImpact = (layer, at, color, unit) => Promise.all([flash(layer, at, { color, size: 1.2, ms: 240 }), sparks(layer, at, { count: 10, color, speed: unit * 1.5, size: 0.4, ms: 480 })]);

/** Raios (traços) saindo do centro. */
function spokes(g, at, { count = 16, from = 0.3, to = 1, rotation = 0, width = 2, color = 0xffffff, alpha = 1 }) {
  for (let i = 0; i < count; i++) { const a = rotation + i * Math.PI * 2 / count; g.lineStyle({ width, color, alpha, ...ROUND() }).moveTo(at.x + Math.cos(a) * from, at.y + Math.sin(a) * from).lineTo(at.x + Math.cos(a) * to, at.y + Math.sin(a) * to); }
}
/** Floco de neve de 6 braços (visto de cima). */
function snowflake(g, at, R, { color = 0xbfe9ff, alpha = 1, rotation = 0, width = 2 } = {}) {
  for (let i = 0; i < 6; i++) {
    const a = rotation + i * Math.PI / 3, tip = polar(at, a, R);
    g.lineStyle({ width, color, alpha, ...ROUND() }).moveTo(at.x, at.y).lineTo(tip.x, tip.y);
    for (const k of [0.45, 0.7]) { const base = polar(at, a, R * k); for (const s of [-1, 1]) { const end = polar(base, a + s * 0.9, R * 0.22 * (1.2 - k)); g.lineStyle({ width: width * 0.8, color, alpha, ...ROUND() }).moveTo(base.x, base.y).lineTo(end.x, end.y); } }
  }
}
/** Estilhaços de gelo saindo do ponto, em todas as direções. */
async function iceShards(layer, at, unit, color = 0xbfe9ff, ms = 800) {
  const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const shards = Array.from({ length: 14 }, (_, i) => ({ a: i * Math.PI * 2 / 14 + rand(-0.12, 0.12), len: unit * rand(0.6, 1.3), w: unit * rand(0.05, 0.1) }));
  await run(ms, t => {
    g.clear(); const grow = ease.out(Math.min(1, t / 0.45)), fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
    for (const sh of shards) { const tip = polar(at, sh.a, sh.len * grow), bx = Math.cos(sh.a + Math.PI / 2) * sh.w, by = Math.sin(sh.a + Math.PI / 2) * sh.w; g.lineStyle(1.4, 0xffffff, 0.9 * fade).beginFill(color, 0.45 * fade).moveTo(at.x + bx, at.y + by).lineTo(tip.x, tip.y).lineTo(at.x - bx, at.y - by).closePath().endFill(); }
  });
  g.destroy();
}

/* ---------- ataques e dano ---------- */

registerPreset("lightning", async (layer, ctx) => {
  const { from, to, unit, color } = ctx, len = Math.hypot(to.x - from.x, to.y - from.y) || 1, nx = -(to.y - from.y) / len, ny = (to.x - from.x) / len;
  const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const build = (spread = 0.34) => { const segs = Math.max(6, Math.round(len / (unit * 0.32))), pts = [from]; for (let i = 1; i < segs; i++) { const u = i / segs, off = rand(-1, 1) * unit * spread * Math.sin(Math.PI * u) ** 0.6; pts.push({ x: from.x + (to.x - from.x) * u + nx * off, y: from.y + (to.y - from.y) * u + ny * off }); } pts.push(to); return pts; };
  const branchFrom = main => Array.from({ length: 4 }, () => { const start = main[1 + Math.floor(Math.random() * (main.length - 2))]; let ang = Math.atan2(to.y - from.y, to.x - from.x) + rand(-1.1, 1.1), x = start.x, y = start.y; const pts = [{ x, y }]; for (let k = 0; k < 4; k++) { ang += rand(-0.5, 0.5); x += Math.cos(ang) * unit * 0.3; y += Math.sin(ang) * unit * 0.3; pts.push({ x, y }); } return pts; });
  let main = build(), side = build(0.5), branches = branchFrom(main), last = -1;
  flash(layer, from, { color, size: 1.4, ms: 240 }); if (ctx.hit) ctx.onHit();
  const poly = pts => { g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); };
  await run(600, t => {
    const frame = Math.floor(t * 22); if (frame !== last) { last = frame; main = build(); side = build(0.5); branches = branchFrom(main); }
    const fade = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1, flick = 0.6 + Math.random() * 0.4;
    g.clear();
    for (const [w, c, a] of [[unit * 0.32, color, 0.18], [unit * 0.14, color, 0.7], [unit * 0.05, 0xffffff, 1]]) { g.lineStyle({ width: w, color: c, alpha: a * fade * flick, ...ROUND() }); poly(main); g.lineStyle({ width: w * 0.5, color: c, alpha: a * fade * flick * 0.7, ...ROUND() }); poly(side); for (const b of branches) { g.lineStyle({ width: w * 0.5, color: c, alpha: a * fade * flick * 0.8, ...ROUND() }); poly(b); } }
  });
  await run(280, t => { g.clear(); g.lineStyle({ width: unit * 0.16, color, alpha: 0.3 * (1 - t), ...ROUND() }); poly(main); }); // brilho que fica no ar
  g.destroy();
  if (ctx.hit) await Promise.all([flash(layer, to, { color: 0xffffff, size: 2, ms: 300 }), ring(layer, to, { color, radius: unit * 1.1, ms: 420 }), sparks(layer, to, { count: 18, color, speed: unit * 2.2, size: 0.35, ms: 560 })]);
});
registerPreset("missiles", async (layer, ctx) => {
  const { from, to, unit, color } = ctx;
  await Promise.all(Array.from({ length: ctx.count || 3 }, async (_, i) => {
    await wait(i * 140);
    await dart(layer, from, to, { color, size: 0.45, ms: 460 + (i % 5) * 70, bend: unit * [0.9, -0.9, 0.25][i % 3] * rand(0.7, 1.2) });
    if (ctx.hit) { if (i === 0) ctx.onHit(); await smallImpact(layer, { x: to.x + rand(-8, 8), y: to.y + rand(-8, 8) }, color, unit); }
  }));
});

registerPreset("fireball", async (layer, ctx) => {
  const { from, to, unit } = ctx, dist = Math.hypot(to.x - from.x, to.y - from.y);
  await dart(layer, from, to, { color: 0xff7a1a, size: 1.0, ms: Math.min(950, Math.max(300, dist / 1.1)), bend: unit * 0.3, trail: 0.9, arc: true });
  if (!ctx.hit) return;
  ctx.onHit(); shake(560, unit * 0.045);
  // explosão vista de cima, como a do JB2A: esfera de fogo (branco → amarelo → laranja → vermelho), onda de choque, chamas, fumaça e o chão chamuscado
  const spheres = [[0xffffff, 0.055], [0xffd27a, 0.075], [0xff7a1a, 0.1], [0xc8280a, 0.125]].map(([c, size]) => ({ s: makeSprite(layer, "glow", { x: to.x, y: to.y, color: c, scale: 0.01, alpha: 0 }), size }));
  const scorch = makeSprite(layer, "glow", { x: to.x, y: to.y, color: 0x120a06, scale: 0.01, alpha: 0 }); scorch.blendMode = 0;
  const flames = Array.from({ length: 34 }, () => ({ s: makeSprite(layer, "glow", { x: to.x, y: to.y, color: pick([0xff5a1a, 0xff7a1a, 0xffa43a, 0xffd27a]), scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), d: unit * rand(0.3, 1.5), size: rand(0.8, 1.6) }));
  const smoke = Array.from({ length: 12 }, () => ({ s: makeSprite(layer, "glow", { x: to.x, y: to.y, color: 0x2a1d12, scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), d: unit * rand(0.5, 1.5) }));
  for (const sm of smoke) sm.s.blendMode = 0;
  flash(layer, to, { color: 0xffffff, size: 3.4, ms: 320 }); ring(layer, to, { color: 0xff7a1a, radius: unit * 2.5, ms: 700 }); ring(layer, to, { color: 0xffd27a, radius: unit * 1.7, ms: 520, alpha: 0.7 }); sparks(layer, to, { count: 34, color: 0xffa43a, speed: unit * 2.8, size: 0.4, ms: 950 });
  await run(1200, t => {
    const grow = ease.out(Math.min(1, t / 0.32)), fade = t > 0.4 ? Math.max(0, 1 - (t - 0.4) / 0.6) : 1;
    spheres.forEach((sp, i) => { sp.s.scale.set(unit * sp.size * grow * (1 + 0.15 * i)); sp.s.alpha = 0.95 * fade * (1 - i * 0.12); });
    scorch.scale.set(unit * 0.09 * grow); scorch.alpha = 0.5 * Math.min(1, t / 0.3) * (1 - Math.max(0, (t - 0.55) / 0.45));
    for (const f of flames) { const u = Math.min(1, t / 0.7), p = polar(to, f.a, f.d * ease.out(u)); f.s.position.set(p.x, p.y); f.s.scale.set(unit * 0.03 * f.size * (0.5 + u)); f.s.alpha = 0.9 * Math.sin(Math.PI * Math.min(1, u)); }
    for (const sm of smoke) { const u = Math.min(1, Math.max(0, (t - 0.2) / 0.8)), p = polar(to, sm.a, sm.d * u); sm.s.position.set(p.x, p.y); sm.s.scale.set(unit * 0.04 * (0.4 + u)); sm.s.alpha = 0.45 * Math.sin(Math.PI * u); }
  });
  spheres.forEach(sp => sp.s.destroy()); scorch.destroy(); flames.forEach(f => f.s.destroy()); smoke.forEach(sm => sm.s.destroy());
});
registerPreset("frostray", async (layer, ctx) => {
  const { from, to, unit, color } = ctx, len = Math.hypot(to.x - from.x, to.y - from.y) || 1, nx = -(to.y - from.y) / len, ny = (to.x - from.x) / len;
  const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const flakes = Array.from({ length: 28 }, () => { const u = rand(0.05, 1); return { s: makeSprite(layer, "star", { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u, color: 0xeaf8ff, scale: rand(0.12, 0.3), alpha: 0 }), u, drift: rand(-1, 1) * unit * 0.6, born: rand(0.05, 0.6) }; });
  if (ctx.hit) ctx.onHit();
  await run(760, t => {
    g.clear(); const grow = Math.min(1, t / 0.18), fade = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1, wob = Math.sin(t * 60) * unit * 0.015;
    const ex = from.x + (to.x - from.x) * grow, ey = from.y + (to.y - from.y) * grow;
    for (const [w, c, a] of [[unit * 0.2, color, 0.22], [unit * 0.09, 0xbfe9ff, 0.8], [unit * 0.03, 0xffffff, 1]]) g.lineStyle({ width: w, color: c, alpha: a * fade, ...ROUND() }).moveTo(from.x, from.y).lineTo(ex + nx * wob, ey + ny * wob);
    for (const f of flakes) { const u = (t - f.born) / 0.35; if (u <= 0) continue; f.s.position.set(from.x + (to.x - from.x) * f.u + nx * f.drift * u, from.y + (to.y - from.y) * f.u + ny * f.drift * u); f.s.rotation = u * 3; f.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u); }
  });
  g.destroy(); flakes.forEach(f => f.s.destroy());
  if (ctx.hit) await Promise.all([iceShards(layer, to, unit, color), flash(layer, to, { color: 0xeaf8ff, size: 1.8, ms: 300 })]);
});

registerPreset("iceburst", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  flash(layer, at, { color: 0xbfe9ff, size: 2.4, ms: 380 }); ring(layer, at, { color: 0xbfe9ff, radius: unit * 2, ms: 700 });
  sparks(layer, at, { count: 24, color: 0xeaf8ff, speed: unit * 2.1, size: 0.35, ms: 900 });
  await run(1100, t => { g.clear(); const grow = ease.out(Math.min(1, t / 0.4)), fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1; snowflake(g, at, unit * 1.7 * grow, { color: 0xeaf8ff, alpha: 0.95 * fade, rotation: t * 0.4, width: 2.4 }); snowflake(g, at, unit * 1.0 * grow, { color: ctx.color, alpha: 0.7 * fade, rotation: -t * 0.6 + 0.5, width: 2 }); });
  g.destroy();
});

registerPreset("acid", async (layer, ctx) => {
  const { from, to, unit } = ctx, color = 0x6bdc3b;
  await dart(layer, from, to, { color, size: 0.7, ms: 620, bend: -unit * 0.7, trail: 0.5, arc: true });
  if (!ctx.hit) return;
  ctx.onHit();
  const puddle = [0, 1, 2, 3].map(() => makeSprite(layer, "glow", { x: to.x + rand(-0.3, 0.3) * unit, y: to.y + rand(-0.3, 0.3) * unit, color, scale: 0.01, alpha: 0.7 }));
  for (const pu of puddle) pu.blendMode = 0;
  sparks(layer, to, { count: 22, color, speed: unit * 1.9, size: 0.45, ms: 800 });
  const bubbles = Array.from({ length: 8 }, () => ({ s: makeSprite(layer, "ring", { x: to.x + rand(-0.5, 0.5) * unit, y: to.y + rand(-0.5, 0.5) * unit, color: 0xb6ff8a, scale: 0.01, alpha: 0 }), born: rand(0.1, 0.7) }));
  await run(1300, t => {
    puddle.forEach(pu => { pu.scale.set(unit * 0.03 * ease.out(Math.min(1, t / 0.4))); pu.alpha = 0.55 * (1 - Math.max(0, (t - 0.6) / 0.4)); });
    for (const b of bubbles) { const u = (t - b.born) / 0.25; if (u <= 0) continue; b.s.scale.set(0.05 + u * 0.12); b.s.alpha = u > 1 ? 0 : 0.9 * (1 - u); }
  });
  puddle.forEach(pu => pu.destroy()); bubbles.forEach(b => b.s.destroy());
});

registerPreset("shockwave", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  flash(layer, at, { color: 0xffffff, size: 2, ms: 240 }); shake(380, unit * 0.04); ring(layer, at, { color, radius: unit * 2.4, ms: 650 }); ring(layer, at, { color: 0xffffff, radius: unit * 1.6, ms: 480, alpha: 0.6 });
  await run(700, t => { g.clear(); const e = ease.out(t); spokes(g, at, { count: 18, from: unit * 0.3 + unit * 1.6 * e, to: unit * 0.8 + unit * 1.9 * e, rotation: 0.1, width: unit * 0.04, color, alpha: 0.8 * (1 - t) }); });
  g.destroy();
});

/* ---------- cura e proteção ---------- */

registerPreset("heal", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const motes = Array.from({ length: 20 }, (_, i) => ({ s: makeSprite(layer, "star", { x: at.x, y: at.y, color: i % 4 === 0 ? 0xffffff : color, scale: rand(0.14, 0.3), alpha: 0 }), phase: i / 20 * Math.PI * 2, born: rand(0, 0.35), reach: rand(0.7, 1.15) }));
  const pluses = Array.from({ length: 8 }, (_, i) => ({ a: i / 8 * Math.PI * 2 + rand(-0.2, 0.2), d: rand(0.6, 1.1) * unit, born: rand(0.1, 0.5), size: rand(0.08, 0.14) * unit }));
  const glow = makeSprite(layer, "glow", { x: at.x, y: at.y, color, scale: 0.1, alpha: 0 });
  ring(layer, at, { color, radius: unit * 1.1, ms: 800 });
  await run(1600, t => {
    g.clear(); const k = Math.sin(Math.PI * Math.min(1, t / 0.9)), arm = unit * 0.5 * k, thick = unit * 0.16 * k;
    glow.scale.set(unit * 0.03 * k + 0.1); glow.alpha = 0.6 * k;
    g.lineStyle({ width: thick * 2.2, color, alpha: 0.35 * k, ...ROUND() }).moveTo(at.x - arm, at.y).lineTo(at.x + arm, at.y).moveTo(at.x, at.y - arm).lineTo(at.x, at.y + arm); // cruz de cura
    g.lineStyle({ width: thick * 0.7, color: 0xffffff, alpha: 0.95 * k, ...ROUND() }).moveTo(at.x - arm, at.y).lineTo(at.x + arm, at.y).moveTo(at.x, at.y - arm).lineTo(at.x, at.y + arm);
    for (const m of pluses) { const u = (t - m.born) / 0.7; if (u <= 0 || u >= 1) continue; const p = polar(at, m.a + u * 0.8, m.d * ease.out(u)), a = Math.sin(Math.PI * u); // cruzezinhas de luz que se espalham
      g.lineStyle({ width: Math.max(2, m.size * 0.45), color: 0xffffff, alpha: 0.9 * a, ...ROUND() }).moveTo(p.x - m.size, p.y).lineTo(p.x + m.size, p.y).moveTo(p.x, p.y - m.size).lineTo(p.x, p.y + m.size);
      g.lineStyle({ width: Math.max(4, m.size * 0.9), color, alpha: 0.3 * a, ...ROUND() }).moveTo(p.x - m.size, p.y).lineTo(p.x + m.size, p.y).moveTo(p.x, p.y - m.size).lineTo(p.x, p.y + m.size); }
    for (const m of motes) { const u = (t - m.born) / 0.75; if (u <= 0) continue; const a = m.phase + u * 6, r = unit * m.reach * ease.out(Math.min(1, u)), p = polar(at, a, r); m.s.position.set(p.x, p.y); m.s.rotation = u * 4; m.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u); }
  });
  g.destroy(); motes.forEach(m => m.s.destroy()); glow.destroy();
});
registerPreset("bless", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const motes = Array.from({ length: 18 }, () => ({ s: makeSprite(layer, "star", { x: at.x, y: at.y, color: pick([color, 0xffffff]), scale: rand(0.12, 0.28), alpha: 0 }), a: rand(0, Math.PI * 2), d: rand(0.5, 1.2) * unit, born: rand(0.1, 0.6) }));
  await run(1600, t => {
    g.clear(); const grow = ease.out(Math.min(1, t / 0.4)), fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
    spokes(g, at, { count: 20, from: unit * 0.2, to: unit * (0.4 + 0.9 * grow), rotation: t * 1.2, width: 3, color, alpha: 0.7 * fade });
    spokes(g, at, { count: 10, from: unit * 0.1, to: unit * (0.3 + 0.6 * grow), rotation: -t * 0.8, width: 2.4, color: 0xffffff, alpha: 0.9 * fade });
    g.lineStyle({ width: 3, color, alpha: 0.9 * fade }).drawCircle(at.x, at.y, unit * 0.8 * grow); g.lineStyle({ width: 2, color: 0xffffff, alpha: 0.6 * fade }).drawCircle(at.x, at.y, unit * 0.5 * grow);
    for (const m of motes) { const u = (t - m.born) / 0.7; if (u <= 0) continue; const p = polar(at, m.a + u * 1.5, m.d * ease.out(Math.min(1, u))); m.s.position.set(p.x, p.y); m.s.rotation = u * 3; m.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u); }
  });
  g.destroy(); motes.forEach(m => m.s.destroy());
});

registerPreset("barrier", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  flash(layer, at, { color, size: 1.6, ms: 300 });
  await run(1300, t => {
    g.clear(); const R = unit * 0.85 * ease.out(Math.min(1, t / 0.22)), fade = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1, pulse = 0.7 + Math.sin(t * 22) * 0.15;
    g.lineStyle(0).beginFill(color, 0.12 * fade * pulse).drawCircle(at.x, at.y, R).endFill();
    g.lineStyle({ width: 4, color, alpha: 0.95 * fade }).drawCircle(at.x, at.y, R); g.lineStyle({ width: 1.5, color: 0xffffff, alpha: 0.9 * fade }).drawCircle(at.x, at.y, R);
    for (let ring2 = 0; ring2 < 3; ring2++) for (let i = 0; i < 6 * Math.max(1, ring2); i++) { const a = i / Math.max(1, 6 * ring2) * Math.PI * 2, d = R * ring2 * 0.34, hx = at.x + Math.cos(a) * d, hy = at.y + Math.sin(a) * d, hr = R * 0.17; g.lineStyle({ width: 1.2, color, alpha: 0.55 * fade * pulse }); for (let k = 0; k <= 6; k++) { const ka = k / 6 * Math.PI * 2 + Math.PI / 6, px = hx + Math.cos(ka) * hr, py = hy + Math.sin(ka) * hr; k ? g.lineTo(px, py) : g.moveTo(px, py); } }
  });
  g.destroy();
});

registerPreset("haste", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const lines = Array.from({ length: 12 }, () => ({ y: rand(-0.7, 0.7) * unit, len: rand(0.8, 1.8) * unit, born: rand(0, 0.35) })), ghost = makeSprite(layer, "glow", { x: at.x, y: at.y, color, scale: unit * 0.025, alpha: 0 });
  ring(layer, at, { color, radius: unit * 1.0, ms: 500 });
  await run(1000, t => {
    g.clear(); for (const l of lines) { const u = (t - l.born) / 0.4; if (u <= 0 || u > 1) continue; const x = at.x - unit * 1.2 + unit * 2.4 * ease.out(u); g.lineStyle({ width: unit * 0.03, color: 0xffffff, alpha: 0.9 * (1 - u), ...ROUND() }).moveTo(x - l.len * (1 - u * 0.5), at.y + l.y).lineTo(x, at.y + l.y); g.lineStyle({ width: unit * 0.09, color, alpha: 0.3 * (1 - u), ...ROUND() }).moveTo(x - l.len * 0.8, at.y + l.y).lineTo(x, at.y + l.y); }
    ghost.alpha = 0.5 * Math.sin(Math.PI * Math.min(1, t / 0.7));
  });
  g.destroy(); ghost.destroy();
});

registerPreset("wind", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx;
  const bits = Array.from({ length: 34 }, (_, i) => ({ s: makeSprite(layer, "dot", { x: at.x, y: at.y, color: i % 3 ? 0xdff6ff : color, scale: rand(0.25, 0.55), alpha: 0 }), phase: rand(0, Math.PI * 2), r0: rand(0.1, 0.4) * unit, r1: rand(0.8, 1.4) * unit, born: rand(0, 0.4), spin: rand(5, 9) }));
  ring(layer, at, { color, radius: unit * 1.3, ms: 800, alpha: 0.5 });
  await run(1700, t => { for (const b of bits) { const u = (t - b.born) / 0.9; if (u <= 0) continue; const p = polar(at, b.phase + u * b.spin, b.r0 + (b.r1 - b.r0) * ease.out(Math.min(1, u))); b.s.position.set(p.x, p.y); b.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u) * 0.9; } });
  bits.forEach(b => b.s.destroy());
});

registerPreset("arcane", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx;
  const stars = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2 + rand(-0.15, 0.15); return { s: makeSprite(layer, "star", { x: at.x, y: at.y, color: i % 3 ? color : 0xffffff, scale: rand(0.18, 0.42), alpha: 0 }), a, d: unit * rand(0.6, 1.4) }; });
  flash(layer, at, { color, size: 1.8, ms: 320 }); ring(layer, at, { color, radius: unit * 1.2, ms: 700 });
  await run(1000, t => { for (const st of stars) { const p = polar(at, st.a, st.d * ease.out(t)); st.s.position.set(p.x, p.y); st.s.rotation = t * 5; st.s.alpha = Math.sin(Math.PI * Math.min(1, t * 1.05)); } });
  stars.forEach(st => st.s.destroy());
});

/* ---------- controle e sombras ---------- */

registerPreset("chains", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  let locked = false;
  await run(1300, t => {
    g.clear(); const close = ease.out(Math.min(1, t / 0.55)), R = unit * (1.5 - 1.05 * close), fade = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + t * 1.4, p = polar(at, a, R); g.lineStyle({ width: 3, color: i % 2 ? 0xdfe6ee : ctx.color, alpha: 0.95 * fade }); g.drawEllipse(p.x, p.y, unit * 0.11, unit * 0.06); }
    g.lineStyle({ width: 2, color: ctx.color, alpha: 0.5 * fade }).drawCircle(at.x, at.y, R);
    if (!locked && t > 0.55) { locked = true; flash(layer, at, { color: 0xdfe6ee, size: 1.6, ms: 300 }); sparks(layer, at, { count: 12, color: 0xffffff, speed: unit * 1.2, size: 0.3, ms: 500 }); }
  });
  g.destroy();
});

registerPreset("seal", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  let stamped = false;
  await run(1300, t => {
    g.clear(); const grow = ease.out(Math.min(1, t / 0.35)), fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1, R = unit * 0.95 * grow, spin = t * 3;
    g.lineStyle({ width: 3.5, color, alpha: 0.95 * fade }).drawCircle(at.x, at.y, R); g.lineStyle({ width: 1.8, color, alpha: 0.7 * fade }).drawCircle(at.x, at.y, R * 0.8);
    for (let k = 0; k < 2; k++) { g.lineStyle({ width: 2, color, alpha: 0.8 * fade }); for (let i = 0; i <= 3; i++) { const p = polar(at, spin * (k ? -1 : 1) + k * Math.PI / 3 + i * Math.PI * 2 / 3, R * 0.78); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } }
    spokes(g, at, { count: 12, from: R * 0.88, to: R, rotation: spin * 0.5, width: 2, color: 0xffffff, alpha: 0.7 * fade });
    if (!stamped && t > 0.35) { stamped = true; flash(layer, at, { color, size: 2.2, ms: 360 }); ring(layer, at, { color, radius: unit * 1.7, ms: 600 }); }
  });
  g.destroy();
});

registerPreset("silence", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const motes = Array.from({ length: 16 }, () => ({ s: makeSprite(layer, "dot", { x: at.x, y: at.y, color: 0xcfd8ff, scale: rand(0.2, 0.45), alpha: 0 }), a: rand(0, Math.PI * 2), d: unit * rand(1, 1.8), born: rand(0, 0.3) }));
  await run(1400, t => {
    g.clear(); for (let i = 0; i < 4; i++) { const u = (t - i * 0.12) / 0.7; if (u <= 0 || u >= 1) continue; g.lineStyle({ width: 3 - u * 2, color: 0xcfd8ff, alpha: 0.8 * (1 - u) }).drawCircle(at.x, at.y, unit * (1.9 - 1.7 * ease.out(u))); }
    for (const m of motes) { const u = (t - m.born) / 0.7; if (u <= 0) continue; const p = polar(at, m.a, m.d * (1 - ease.out(Math.min(1, u)))); m.s.position.set(p.x, p.y); m.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u); }
  });
  g.destroy(); motes.forEach(m => m.s.destroy());
});

registerPreset("tar", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx;
  const blobs = Array.from({ length: 9 }, () => { const p = polar(at, rand(0, Math.PI * 2), rand(0, 0.7) * unit), s = makeSprite(layer, "glow", { x: p.x, y: p.y, color: 0x120a1a, scale: 0.01, alpha: 0.9 }); s.blendMode = 0; return { s, size: rand(0.03, 0.06) * unit, born: rand(0, 0.3) }; });
  const bubbles = Array.from({ length: 8 }, () => { const p = polar(at, rand(0, Math.PI * 2), rand(0, 0.8) * unit); return { s: makeSprite(layer, "ring", { x: p.x, y: p.y, color: 0x7a4ab0, scale: 0.01, alpha: 0 }), born: rand(0.3, 0.9) }; });
  await run(1700, t => {
    for (const b of blobs) { const u = Math.min(1, Math.max(0, (t - b.born) / 0.5)); b.s.scale.set(b.size * ease.out(u)); b.s.alpha = 0.9 * (1 - Math.max(0, (t - 0.75) / 0.25)); }
    for (const b of bubbles) { const u = (t - b.born) / 0.22; if (u <= 0) continue; b.s.scale.set(0.04 + u * 0.1); b.s.alpha = u > 1 ? 0 : 0.8 * (1 - u); }
  });
  blobs.forEach(b => b.s.destroy()); bubbles.forEach(b => b.s.destroy());
});

registerPreset("necro", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx;
  const wisps = Array.from({ length: 22 }, (_, i) => ({ s: makeSprite(layer, "glow", { x: at.x, y: at.y, color: i % 3 ? color : 0x6bdc3b, scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), r0: unit * rand(0.1, 0.4), r1: unit * rand(0.9, 1.6), born: rand(0, 0.4), turns: rand(0.8, 1.6) * (i % 2 ? 1 : -1) }));
  flash(layer, at, { color: 0x2a0b3d, size: 2, ms: 400 }); ring(layer, at, { color, radius: unit * 1.3, ms: 750 });
  await run(1500, t => { for (const w of wisps) { const u = (t - w.born) / 0.85; if (u <= 0) continue; const p = polar(at, w.a + u * w.turns * Math.PI * 2, w.r0 + (w.r1 - w.r0) * ease.out(Math.min(1, u))); w.s.position.set(p.x, p.y); w.s.scale.set(unit * 0.03 * (1 - u * 0.4)); w.s.alpha = u > 1 ? 0 : 0.8 * Math.sin(Math.PI * u); } });
  wisps.forEach(w => w.s.destroy());
});

registerPreset("trap", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); layer.addChild(g);
  let snapped = false;
  await run(900, t => {
    g.clear(); const close = ease.in(Math.min(1, t / 0.3)), R = unit * (1.1 - 0.85 * close), fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, tip = polar(at, a, R), base = polar(at, a, unit * 1.25), bx = Math.cos(a + Math.PI / 2) * unit * 0.07, by = Math.sin(a + Math.PI / 2) * unit * 0.07; g.lineStyle(1.5, 0x3a3027, fade).beginFill(0xcfc6bb, fade).moveTo(base.x + bx, base.y + by).lineTo(tip.x, tip.y).lineTo(base.x - bx, base.y - by).closePath().endFill(); }
    if (!snapped && t > 0.3) { snapped = true; ctx.onHit(); sparks(layer, at, { count: 12, color: 0xffd27a, speed: unit * 1.4, size: 0.35, ms: 500 }); ring(layer, at, { color: 0xb89a70, radius: unit * 1.3, ms: 500, alpha: 0.6 }); shake(250, unit * 0.03); }
  });
  g.destroy();
});

/** Erupção de fogo vista de cima: anel de fogo que se abre, núcleo quente e línguas de fogo em todas as direções. */
registerPreset("firepillar", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const core = makeSprite(layer, "glow", { x: at.x, y: at.y, color: 0xff5a1a, scale: 0.1, alpha: 0 });
  const flames = Array.from({ length: 44 }, () => ({ s: makeSprite(layer, "glow", { x: at.x, y: at.y, color: pick([0xff3a1a, 0xff5a1a, 0xff7a1a, 0xffa43a, 0xffd27a]), scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), d: unit * rand(0.2, 1.7), born: rand(0.05, 0.5), size: rand(0.9, 1.8) }));
  flash(layer, at, { color: 0xffb040, size: 3, ms: 400 }); ring(layer, at, { color: 0xff7a1a, radius: unit * 1.9, ms: 650 }); shake(900, unit * 0.04); sparks(layer, at, { count: 28, color: 0xffa43a, speed: unit * 2.4, size: 0.4, ms: 1100 });
  await run(1700, t => {
    g.clear(); const open = ease.out(Math.min(1, t / 0.3)), fade = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
    g.lineStyle({ width: unit * 0.18, color: 0xff5a1a, alpha: 0.7 * fade }).drawCircle(at.x, at.y, unit * 1.4 * open); g.lineStyle({ width: unit * 0.06, color: 0xffd27a, alpha: 0.9 * fade }).drawCircle(at.x, at.y, unit * 1.4 * open);
    spokes(g, at, { count: 14, from: unit * 0.3, to: unit * (0.5 + 1.1 * open), rotation: t * 0.8, width: unit * 0.07, color: 0xff7a1a, alpha: 0.6 * fade });
    core.scale.set(unit * 0.05 * (0.6 + 0.4 * Math.sin(t * 18))); core.alpha = 0.8 * fade * open;
    for (const f of flames) { const u = Math.min(1, Math.max(0, (t - f.born) / 0.6)); if (u <= 0) continue; const p = polar(at, f.a + u * 0.6, f.d * ease.out(u)); f.s.position.set(p.x, p.y); f.s.scale.set(unit * 0.03 * f.size * (1 - u * 0.4)); f.s.alpha = 0.9 * Math.sin(Math.PI * u) * fade; }
  });
  g.destroy(); core.destroy(); flames.forEach(f => f.s.destroy());
});

/* ---------- golpes por tipo de arma (como as animações de D&D no Foundry) ---------- */

/** Estocada de lança ou rapieira: a ponta avança em linha reta até o alvo com riscos de velocidade e volta. */
registerPreset("thrust", async (layer, ctx) => {
  const { from, to, unit } = ctx, crit = Boolean(ctx.crit), color = crit ? 0xffc23a : ctx.color, hot = crit ? 0xfff2b8 : 0xffffff;
  const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy) || 1, ux = dx / dist, uy = dy / dist, nx = -uy, ny = ux;
  const hand = { x: from.x + ux * unit * 0.3, y: from.y + uy * unit * 0.3 }, end = { x: to.x - ux * unit * 0.15, y: to.y - uy * unit * 0.15 };
  const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  let landed = false;
  await run(520, t => {
    g.clear(); const out = ease.out(Math.min(1, t / 0.32)), back = t > 0.5 ? ease.in((t - 0.5) / 0.5) : 0;
    const tip = { x: hand.x + (end.x - hand.x) * out, y: hand.y + (end.y - hand.y) * out }, tail = { x: hand.x + (tip.x - hand.x) * back, y: hand.y + (tip.y - hand.y) * back }, fade = 1 - back * 0.7;
    for (let i = 0; i < 14; i++) { const k0 = i / 14, k1 = (i + 1) / 14, a = { x: tail.x + (tip.x - tail.x) * k0, y: tail.y + (tip.y - tail.y) * k0 }, b = { x: tail.x + (tip.x - tail.x) * k1, y: tail.y + (tip.y - tail.y) * k1 }, w = unit * 0.12 * k1;
      g.lineStyle({ width: w * 2.4, color, alpha: 0.22 * k1 * fade, ...ROUND() }).moveTo(a.x, a.y).lineTo(b.x, b.y); g.lineStyle({ width: w, color: hot, alpha: 0.95 * k1 * fade, ...ROUND() }).moveTo(a.x, a.y).lineTo(b.x, b.y); }
    for (const off of [-1, 1]) g.lineStyle({ width: 2, color, alpha: 0.55 * (1 - back) * Math.min(1, out), ...ROUND() }).moveTo(tail.x + nx * unit * 0.13 * off, tail.y + ny * unit * 0.13 * off).lineTo(tip.x + nx * unit * 0.13 * off - ux * unit * 0.5, tip.y + ny * unit * 0.13 * off - uy * unit * 0.5);
    if (!landed && t > 0.3) { landed = true; if (ctx.hit) { ctx.onHit(); sparks(layer, to, { count: crit ? 16 : 9, color, speed: unit * 1.6, size: 0.35, ms: 420 }); flash(layer, to, { color, size: 1.1, ms: 220 }); ring(layer, to, { color, radius: unit * 0.7, ms: 360 }); } }
  });
  g.destroy();
});

/** Pancada de maça, martelo ou clava: o golpe vem de cima, esmaga o ponto, abre rachaduras e levanta poeira. */
registerPreset("smash", async (layer, ctx) => {
  const { from, to, unit } = ctx, crit = Boolean(ctx.crit), color = crit ? 0xffc23a : ctx.color, base = Math.atan2(to.y - from.y, to.x - from.x) || 0;
  const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g); const cracks = new PIXI.Graphics(); layer.addChild(cracks);
  const lines = Array.from({ length: 9 }, (_, i) => { let a = i * Math.PI * 2 / 9 + rand(-0.3, 0.3), x = to.x, y = to.y; const pts = [{ x, y }]; for (let k = 0; k < 4; k++) { a += rand(-0.4, 0.4); x += Math.cos(a) * unit * 0.2; y += Math.sin(a) * unit * 0.2; pts.push({ x, y }); } return pts; });
  let slammed = false, slamAt = 0;
  await run(960, t => {
    g.clear(); cracks.clear();
    const swing = ease.out(Math.min(1, t / 0.28)), fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
    if (t < 0.34) { const start = base + Math.PI - 1.1, end = start + 2.2 * swing, r = unit * 0.95; g.lineStyle({ width: unit * 0.3, color, alpha: 0.3, ...ROUND() }).arc(to.x, to.y, r, start, end); g.lineStyle({ width: unit * 0.1, color: 0xffffff, alpha: 0.95, ...ROUND() }).arc(to.x, to.y, r, start + 1.4 * swing, end); }
    if (!slammed && t > 0.28) { slammed = true; slamAt = t; if (ctx.hit) { ctx.onHit(); shake(320, unit * 0.05); flash(layer, to, { color, size: 1.8, ms: 280 }); ring(layer, to, { color, radius: unit * 1.5, ms: 520 }); ring(layer, to, { color: 0xb89a70, radius: unit * 1.1, ms: 620, alpha: 0.6 }); sparks(layer, to, { count: crit ? 24 : 14, color: 0xcdb48a, speed: unit * 1.8, size: 0.45, ms: 700 }); } }
    if (slammed && ctx.hit) { const u = Math.min(1, (t - slamAt) / 0.2); for (const line of lines) { const steps = u * (line.length - 1); cracks.lineStyle({ width: unit * 0.045, color: 0x120c07, alpha: 0.9 * fade, ...ROUND() }).moveTo(line[0].x, line[0].y); for (let i = 1; i <= Math.floor(steps); i++) cracks.lineTo(line[i].x, line[i].y); } }
  });
  g.destroy(); cracks.destroy();
});

/* ---------- projétil mágico por elemento (fogo, gelo, ácido, necrótico, radiante, força…) ---------- */

const ELEMENTS = {
  fire: { trail: 0xff7a1a, spark: "dot", tints: [0xff5a1a, 0xffa43a, 0xffd27a] }, cold: { trail: 0x9fe0ff, spark: "star", tints: [0xffffff, 0xbfe9ff] },
  acid: { trail: 0x6bdc3b, spark: "dot", tints: [0x6bdc3b, 0xb6ff8a] }, necrotic: { trail: 0x9b59d0, spark: "glow", tints: [0x2a0b3d, 0x9b59d0, 0x6bdc3b] },
  radiant: { trail: 0xffe066, spark: "star", tints: [0xffffff, 0xfff0b0] }, psychic: { trail: 0xff66cc, spark: "star", tints: [0xff66cc, 0xffffff] },
  force: { trail: 0xb88cff, spark: "star", tints: [0xb88cff, 0xffffff] }, lightning: { trail: 0xfff04d, spark: "star", tints: [0xfff04d, 0xbfe9ff, 0xffffff] }
};

async function elementImpact(layer, at, element, color, unit) {
  const jobs = [flash(layer, at, { color, size: 1.8, ms: 300 })];
  if (element === "fire") { jobs.push(sparks(layer, at, { count: 16, color: 0xffa43a, speed: unit * 1.8, size: 0.45, ms: 640 }), ring(layer, at, { color: 0xff7a1a, radius: unit * 1.1, ms: 460 })); }
  else if (element === "cold") jobs.push(iceShards(layer, at, unit * 0.9, 0xbfe9ff, 700));
  else if (element === "acid") jobs.push(sparks(layer, at, { count: 16, color: 0x6bdc3b, speed: unit * 1.6, size: 0.45, ms: 700 }), ring(layer, at, { color: 0xb6ff8a, radius: unit * 0.9, ms: 480, alpha: 0.7 }));
  else if (element === "necrotic") jobs.push(ring(layer, at, { color: 0x9b59d0, radius: unit * 1.2, ms: 620 }), sparks(layer, at, { count: 12, color: 0x6bdc3b, speed: unit * 1.2, size: 0.4, ms: 700 }));
  else if (element === "radiant") { const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g); jobs.push(run(520, t => { g.clear(); spokes(g, at, { count: 14, from: unit * 0.15, to: unit * (0.35 + 0.9 * ease.out(t)), rotation: t * 0.8, width: 3, color: 0xfff4c2, alpha: 0.9 * (1 - t) }); }).then(() => g.destroy()), ring(layer, at, { color, radius: unit * 1.0, ms: 460 })); }
  else jobs.push(ring(layer, at, { color, radius: unit * 1.2, ms: 520 }), sparks(layer, at, { count: 14, color, speed: unit * 1.6, size: 0.4, ms: 600 }));
  await Promise.all(jobs);
}

registerPreset("bolt", async (layer, ctx) => {
  const { from, to, unit } = ctx, look = ELEMENTS[ctx.element] ?? ELEMENTS.force, color = ctx.color === 0xffffff ? look.trail : ctx.color;
  const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy) || 1, bend = unit * 0.2 * (Math.random() < 0.5 ? -1 : 1), reach = ctx.hit ? 1 : 1.3, ms = Math.min(950, Math.max(300, dist * reach / 0.95));
  const ctrl = { x: (from.x + to.x) / 2 - dy / dist * bend, y: (from.y + to.y) / 2 + dx / dist * bend }, end = ctx.hit ? to : { x: from.x + dx * reach, y: from.y + dy * reach };
  const outer = makeSprite(layer, "glow", { x: from.x, y: from.y, color, scale: 1.3, alpha: 0.6 }), mid = makeSprite(layer, "glow", { x: from.x, y: from.y, color: 0xffffff, scale: 0.7, alpha: 0.9 }), core = makeSprite(layer, "dot", { x: from.x, y: from.y, color: 0xffffff, scale: 0.7 });
  const bits = []; let next = 0;
  await run(ms, t => {
    const at = curve(from, ctrl, end, t); for (const sp of [outer, mid, core]) sp.position.set(at.x, at.y);
    const pulse = 1 + 0.12 * Math.sin(t * 40); outer.scale.set(1.3 * pulse); if (!ctx.hit) for (const sp of [outer, mid, core]) sp.alpha *= t > 0.8 ? 0.9 : 1;
    if (t >= next) { next = t + 0.025; const a = rand(0, Math.PI * 2); bits.push({ s: makeSprite(layer, look.spark, { x: at.x, y: at.y, color: pick(look.tints), scale: rand(0.15, 0.4), alpha: 0.9 }), vx: Math.cos(a) * unit * rand(0.2, 0.7), vy: Math.sin(a) * unit * rand(0.2, 0.7), born: t }); }
    for (const b of bits) { const age = Math.min(1, (t - b.born) / 0.3); b.s.x += b.vx * canvas.app.ticker.deltaMS / 1000; b.s.y += b.vy * canvas.app.ticker.deltaMS / 1000; b.s.alpha = 0.9 * (1 - age); b.s.scale.set(b.s.scale.x * 0.99); }
  });
  [outer, mid, core].forEach(sp => sp.destroy()); bits.forEach(b => b.s.destroy());
  if (ctx.hit) { ctx.onHit(); await elementImpact(layer, to, ctx.element, color, unit); }
});
