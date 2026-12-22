/**
 * Animações de fantasia no estilo das mais usadas com o Sequencer/JB2A: relâmpago ramificado, dardos mágicos, bola de fogo, raio de gelo, ácido,
 * cura em espiral, bênção, barreira, onda de choque, correntes, selo, silêncio, breu, necromancia, velocidade, vento, brilho arcano, armadilha
 * e coluna de fogo. Tudo desenhado por código (PIXI), sem arquivos.
 */
import { fx, registerPreset } from "./animations.mjs";

const { makeSprite, run, sparks, flash, ring, ease, rand, ADD } = fx;
const pick = list => list[Math.floor(Math.random() * list.length)];
const wait = ms => run(ms, () => {});
const ROUND = () => ({ cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND });
const curve = (a, c, b, u) => ({ x: (1 - u) ** 2 * a.x + 2 * (1 - u) * u * c.x + u * u * b.x, y: (1 - u) ** 2 * a.y + 2 * (1 - u) * u * c.y + u * u * b.y });

async function shake(ms, amplitude) {
  const pivot = canvas.stage.pivot; let ox = 0, oy = 0;
  await run(ms, t => { const k = (1 - t) * amplitude, dx = rand(-k, k), dy = rand(-k, k); pivot.x += dx - ox; pivot.y += dy - oy; ox = dx; oy = dy; });
  pivot.x -= ox; pivot.y -= oy;
}

/** Projétil luminoso por uma curva (com rastro); `bend` curva o caminho para o lado. */
async function dart(layer, from, to, { color, size = 0.5, ms = 500, bend = 0, trail = 0.6 }) {
  const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, ctrl = { x: (from.x + to.x) / 2 - dy / len * bend, y: (from.y + to.y) / 2 + dx / len * bend };
  const body = makeSprite(layer, "glow", { x: from.x, y: from.y, color, scale: size }), core = makeSprite(layer, "dot", { x: from.x, y: from.y, color: 0xffffff, scale: size * 0.9 });
  const puffs = []; let next = 0;
  await run(ms, t => {
    const at = curve(from, ctrl, to, t); body.position.set(at.x, at.y); core.position.set(at.x, at.y);
    if (t >= next) { next = t + 0.03; puffs.push({ s: makeSprite(layer, "glow", { x: at.x + rand(-3, 3), y: at.y + rand(-3, 3), color, scale: size * 0.7, alpha: trail }), born: t }); }
    for (const puff of puffs) { const age = Math.min(1, (t - puff.born) / 0.25); puff.s.alpha = trail * (1 - age); puff.s.scale.set(size * 0.7 * (1 - age * 0.7)); }
  });
  body.destroy(); core.destroy(); puffs.forEach(puff => puff.s.destroy());
}

const smallImpact = (layer, at, color, unit) => Promise.all([flash(layer, at, { color, size: 1.2, ms: 240 }), sparks(layer, at, { count: 10, color, speed: unit * 1.5, size: 0.4, ms: 480 })]);

/** Estilhaços de gelo saindo do ponto. */
async function iceShards(layer, at, unit, color = 0xbfe9ff, ms = 800) {
  const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const shards = Array.from({ length: 14 }, (_, i) => ({ a: i * Math.PI * 2 / 14 + rand(-0.12, 0.12), len: unit * rand(0.6, 1.3), w: unit * rand(0.05, 0.1) }));
  await run(ms, t => {
    g.clear(); const grow = ease.out(Math.min(1, t / 0.45)), fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
    for (const sh of shards) { const tipx = at.x + Math.cos(sh.a) * sh.len * grow, tipy = at.y + Math.sin(sh.a) * sh.len * grow * 0.85, bx = Math.cos(sh.a + Math.PI / 2) * sh.w, by = Math.sin(sh.a + Math.PI / 2) * sh.w; g.lineStyle(1.4, 0xffffff, 0.9 * fade).beginFill(color, 0.45 * fade).moveTo(at.x + bx, at.y + by).lineTo(tipx, tipy).lineTo(at.x - bx, at.y - by).closePath().endFill(); }
  });
  g.destroy();
}

/* ---------- ataques e dano ---------- */

registerPreset("lightning", async (layer, ctx) => {
  const { from, to, unit, color } = ctx, len = Math.hypot(to.x - from.x, to.y - from.y) || 1, nx = -(to.y - from.y) / len, ny = (to.x - from.x) / len;
  const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const build = () => { const segs = Math.max(6, Math.round(len / (unit * 0.32))), pts = [from]; for (let i = 1; i < segs; i++) { const u = i / segs, off = rand(-1, 1) * unit * 0.34 * Math.sin(Math.PI * u) ** 0.6; pts.push({ x: from.x + (to.x - from.x) * u + nx * off, y: from.y + (to.y - from.y) * u + ny * off }); } pts.push(to); return pts; };
  const branchFrom = main => Array.from({ length: 3 }, () => { const start = main[1 + Math.floor(Math.random() * (main.length - 2))]; let ang = Math.atan2(to.y - from.y, to.x - from.x) + rand(-1.1, 1.1), x = start.x, y = start.y; const pts = [{ x, y }]; for (let k = 0; k < 4; k++) { ang += rand(-0.5, 0.5); x += Math.cos(ang) * unit * 0.3; y += Math.sin(ang) * unit * 0.3; pts.push({ x, y }); } return pts; });
  let main = build(), branches = branchFrom(main), last = -1;
  flash(layer, from, { color, size: 1.2, ms: 220 }); if (ctx.hit) ctx.onHit();
  const poly = pts => { g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); };
  await run(560, t => {
    const frame = Math.floor(t * 20); if (frame !== last) { last = frame; main = build(); branches = branchFrom(main); }
    const fade = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1, flick = 0.6 + Math.random() * 0.4;
    g.clear();
    for (const [w, c, a] of [[unit * 0.24, color, 0.22], [unit * 0.1, color, 0.75], [unit * 0.035, 0xffffff, 1]]) { g.lineStyle({ width: w, color: c, alpha: a * fade * flick, ...ROUND() }); poly(main); for (const b of branches) { g.lineStyle({ width: w * 0.55, color: c, alpha: a * fade * flick * 0.8, ...ROUND() }); poly(b); } }
  });
  g.destroy();
  if (ctx.hit) await Promise.all([flash(layer, to, { color: 0xffffff, size: 1.6, ms: 260 }), sparks(layer, to, { count: 14, color, speed: unit * 2, size: 0.35, ms: 520 })]);
});

registerPreset("missiles", async (layer, ctx) => {
  const { from, to, unit, color } = ctx;
  await Promise.all([0, 1, 2].map(async i => {
    await wait(i * 140);
    await dart(layer, from, to, { color, size: 0.45, ms: 460 + i * 70, bend: unit * [0.9, -0.9, 0.25][i] * rand(0.7, 1.2) });
    if (ctx.hit) { if (i === 0) ctx.onHit(); await smallImpact(layer, { x: to.x + rand(-8, 8), y: to.y + rand(-8, 8) }, color, unit); }
  }));
});

registerPreset("fireball", async (layer, ctx) => {
  const { from, to, unit } = ctx, dist = Math.hypot(to.x - from.x, to.y - from.y);
  await dart(layer, from, to, { color: 0xff7a1a, size: 0.95, ms: Math.min(950, Math.max(300, dist / 1.1)), bend: unit * 0.3, trail: 0.85 });
  if (!ctx.hit) return;
  ctx.onHit(); shake(500, unit * 0.04);
  const flames = Array.from({ length: 30 }, () => ({ s: makeSprite(layer, "glow", { x: to.x, y: to.y, color: pick([0xff5a1a, 0xff7a1a, 0xffa43a, 0xffd27a]), scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), d: unit * rand(0.2, 1.3), rise: unit * rand(0.4, 1.4), size: rand(0.8, 1.6) }));
  const smoke = Array.from({ length: 10 }, () => ({ s: makeSprite(layer, "glow", { x: to.x, y: to.y, color: 0x2a1d12, scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), d: unit * rand(0.3, 1) }));
  for (const sm of smoke) sm.s.blendMode = 0;
  flash(layer, to, { color: 0xffffff, size: 3.2, ms: 300 }); ring(layer, to, { color: 0xff7a1a, radius: unit * 2.4, ms: 650 }); sparks(layer, to, { count: 30, color: 0xffa43a, speed: unit * 2.6, size: 0.4, ms: 900, gravity: 1.5 });
  await run(1100, t => {
    for (const f of flames) { const u = Math.min(1, t / 0.7); f.s.position.set(to.x + Math.cos(f.a) * f.d * ease.out(u), to.y + Math.sin(f.a) * f.d * 0.7 * ease.out(u) - f.rise * u); f.s.scale.set(unit * 0.03 * f.size * (0.5 + u)); f.s.alpha = 0.9 * Math.sin(Math.PI * Math.min(1, u)); }
    for (const sm of smoke) { const u = Math.min(1, Math.max(0, (t - 0.2) / 0.8)); sm.s.position.set(to.x + Math.cos(sm.a) * sm.d * u, to.y + Math.sin(sm.a) * sm.d * 0.6 * u - unit * 0.9 * u); sm.s.scale.set(unit * 0.04 * (0.4 + u)); sm.s.alpha = 0.45 * Math.sin(Math.PI * u); }
  });
  flames.forEach(f => f.s.destroy()); smoke.forEach(sm => sm.s.destroy());
});

registerPreset("frostray", async (layer, ctx) => {
  const { from, to, unit, color } = ctx, len = Math.hypot(to.x - from.x, to.y - from.y) || 1, nx = -(to.y - from.y) / len, ny = (to.x - from.x) / len;
  const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const flakes = Array.from({ length: 28 }, () => { const u = rand(0.05, 1); return { s: makeSprite(layer, "star", { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u, color: 0xeaf8ff, scale: rand(0.12, 0.3), alpha: 0 }), u, drift: rand(-1, 1) * unit * 0.5, born: rand(0.05, 0.6) }; });
  if (ctx.hit) ctx.onHit();
  await run(760, t => {
    g.clear(); const grow = Math.min(1, t / 0.18), fade = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1, wob = Math.sin(t * 60) * unit * 0.015;
    const ex = from.x + (to.x - from.x) * grow, ey = from.y + (to.y - from.y) * grow;
    for (const [w, c, a] of [[unit * 0.2, color, 0.22], [unit * 0.09, 0xbfe9ff, 0.8], [unit * 0.03, 0xffffff, 1]]) g.lineStyle({ width: w, color: c, alpha: a * fade, ...ROUND() }).moveTo(from.x, from.y).lineTo(ex + nx * wob, ey + ny * wob);
    for (const f of flakes) { const u = (t - f.born) / 0.35; if (u <= 0) continue; f.s.position.set(from.x + (to.x - from.x) * f.u + nx * f.drift * u, from.y + (to.y - from.y) * f.u + ny * f.drift * u + unit * 0.6 * u); f.s.rotation = u * 3; f.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u); }
  });
  g.destroy(); flakes.forEach(f => f.s.destroy());
  if (ctx.hit) await Promise.all([iceShards(layer, to, unit, color), flash(layer, to, { color: 0xeaf8ff, size: 1.8, ms: 300 })]);
});

registerPreset("iceburst", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx;
  flash(layer, at, { color: 0xbfe9ff, size: 2.4, ms: 380 }); ring(layer, at, { color: 0xbfe9ff, radius: unit * 2, ms: 700 });
  sparks(layer, at, { count: 24, color: 0xeaf8ff, speed: unit * 2.1, size: 0.35, ms: 900, gravity: 1.5 });
  await iceShards(layer, at, unit * 1.4, ctx.color, 950);
});

registerPreset("acid", async (layer, ctx) => {
  const { from, to, unit } = ctx, color = 0x6bdc3b;
  await dart(layer, from, to, { color, size: 0.7, ms: 620, bend: -unit * 0.9, trail: 0.5 });
  if (!ctx.hit) return;
  ctx.onHit();
  const puddle = [0, 1, 2, 3].map(() => makeSprite(layer, "glow", { x: to.x + rand(-0.3, 0.3) * unit, y: to.y + rand(-0.2, 0.2) * unit, color, scale: 0.01, alpha: 0.7 }));
  for (const pu of puddle) pu.blendMode = 0;
  sparks(layer, to, { count: 22, color, speed: unit * 1.9, size: 0.45, ms: 800, gravity: 3 });
  const bubbles = Array.from({ length: 8 }, () => ({ s: makeSprite(layer, "ring", { x: to.x + rand(-0.5, 0.5) * unit, y: to.y + rand(-0.3, 0.3) * unit, color: 0xb6ff8a, scale: 0.01, alpha: 0 }), born: rand(0.1, 0.7) }));
  await run(1300, t => {
    puddle.forEach(pu => { pu.scale.set(unit * 0.03 * ease.out(Math.min(1, t / 0.4))); pu.alpha = 0.55 * (1 - Math.max(0, (t - 0.6) / 0.4)); });
    for (const b of bubbles) { const u = (t - b.born) / 0.25; if (u <= 0) continue; b.s.scale.set(0.05 + u * 0.12); b.s.alpha = u > 1 ? 0 : 0.9 * (1 - u); }
  });
  puddle.forEach(pu => pu.destroy()); bubbles.forEach(b => b.s.destroy());
});

registerPreset("shockwave", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  flash(layer, at, { color: 0xffffff, size: 2, ms: 240 }); shake(380, unit * 0.04); ring(layer, at, { color, radius: unit * 2.4, ms: 650 }); ring(layer, at, { color: 0xffffff, radius: unit * 1.6, ms: 480, alpha: 0.6 });
  await run(700, t => {
    g.clear(); const e = ease.out(t), fade = 1 - t;
    for (let i = 0; i < 18; i++) { const a = i * Math.PI * 2 / 18 + 0.1, r0 = unit * 0.3 + unit * 1.6 * e, r1 = r0 + unit * (0.5 + (i % 3) * 0.2) * (1 - t * 0.5); g.lineStyle({ width: unit * 0.04, color, alpha: 0.8 * fade, ...ROUND() }).moveTo(at.x + Math.cos(a) * r0, at.y + Math.sin(a) * r0 * 0.8).lineTo(at.x + Math.cos(a) * r1, at.y + Math.sin(a) * r1 * 0.8); }
  });
  g.destroy();
});

/* ---------- cura e proteção ---------- */

registerPreset("heal", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx;
  const motes = Array.from({ length: 20 }, (_, i) => ({ s: makeSprite(layer, "star", { x: at.x, y: at.y, color: i % 4 === 0 ? 0xffffff : color, scale: rand(0.14, 0.3), alpha: 0 }), phase: i / 20 * Math.PI * 2, h: rand(0.6, 1.2), born: rand(0, 0.35) }));
  const glow = makeSprite(layer, "glow", { x: at.x, y: at.y, color, scale: 0.1, alpha: 0 });
  ring(layer, at, { color, radius: unit * 1.1, ms: 800 });
  await run(1500, t => {
    const k = Math.sin(Math.PI * Math.min(1, t / 0.9)); glow.scale.set(unit * 0.03 * k + 0.1); glow.alpha = 0.6 * k;
    for (const m of motes) { const u = (t - m.born) / 0.75; if (u <= 0) continue; const a = m.phase + u * 7; m.s.position.set(at.x + Math.cos(a) * unit * 0.5 * (1 - u * 0.4), at.y + unit * 0.45 - unit * 1.5 * m.h * ease.out(Math.min(1, u)) + Math.sin(a) * unit * 0.12); m.s.rotation = u * 4; m.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u); }
  });
  motes.forEach(m => m.s.destroy()); glow.destroy();
});

registerPreset("bless", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const rays = makeSprite(layer, "glow", { x: at.x, y: at.y - unit * 1.6, color: 0xfff4c2, scale: 0.1, alpha: 0 });
  const motes = Array.from({ length: 18 }, () => ({ s: makeSprite(layer, "star", { x: at.x, y: at.y, color: pick([color, 0xffffff]), scale: rand(0.12, 0.28), alpha: 0 }), a: rand(0, Math.PI * 2), d: rand(0.2, 0.9) * unit, born: rand(0.1, 0.6), v: rand(0.8, 1.6) * unit }));
  await run(1600, t => {
    g.clear(); const down = ease.out(Math.min(1, t / 0.3)), fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
    rays.scale.set(unit * 0.02, unit * 0.07 * down); rays.y = at.y - 32 * unit * 0.07 * down + unit * 0.3; rays.alpha = 0.7 * fade;
    g.lineStyle({ width: 3, color, alpha: 0.9 * fade }).drawCircle(at.x, at.y + unit * 0.2, unit * 0.7 * ease.out(Math.min(1, t / 0.5)));
    g.lineStyle({ width: 2, color: 0xffffff, alpha: 0.6 * fade }).drawCircle(at.x, at.y + unit * 0.2, unit * 0.45 * ease.out(Math.min(1, t / 0.6)));
    for (const m of motes) { const u = (t - m.born) / 0.7; if (u <= 0) continue; m.s.position.set(at.x + Math.cos(m.a) * m.d, at.y + Math.sin(m.a) * m.d * 0.4 - m.v * u); m.s.rotation = u * 3; m.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u); }
  });
  g.destroy(); rays.destroy(); motes.forEach(m => m.s.destroy());
});

registerPreset("barrier", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  flash(layer, at, { color, size: 1.6, ms: 300 });
  await run(1300, t => {
    g.clear(); const R = unit * 0.85 * ease.out(Math.min(1, t / 0.22)), fade = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1, pulse = 0.7 + Math.sin(t * 22) * 0.15;
    g.lineStyle(0).beginFill(color, 0.12 * fade * pulse).drawCircle(at.x, at.y, R).endFill();
    g.lineStyle({ width: 4, color, alpha: 0.95 * fade }).drawCircle(at.x, at.y, R); g.lineStyle({ width: 1.5, color: 0xffffff, alpha: 0.9 * fade }).drawCircle(at.x, at.y, R);
    // colmeia de hexágonos dentro da cúpula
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
  const bits = Array.from({ length: 34 }, (_, i) => ({ s: makeSprite(layer, "dot", { x: at.x, y: at.y, color: i % 3 ? 0xdff6ff : color, scale: rand(0.25, 0.55), alpha: 0 }), phase: rand(0, Math.PI * 2), r: rand(0.35, 1.0) * unit, h: rand(0.6, 1.8) * unit, born: rand(0, 0.4), spin: rand(5, 9) }));
  ring(layer, at, { color, radius: unit * 1.3, ms: 800, alpha: 0.5 });
  await run(1700, t => { for (const b of bits) { const u = (t - b.born) / 0.9; if (u <= 0) continue; const a = b.phase + u * b.spin; b.s.position.set(at.x + Math.cos(a) * b.r * (0.6 + u * 0.5), at.y + unit * 0.3 + Math.sin(a) * b.r * 0.35 - b.h * u); b.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u) * 0.9; } });
  bits.forEach(b => b.s.destroy());
});

registerPreset("arcane", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx;
  const stars = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2 + rand(-0.15, 0.15); return { s: makeSprite(layer, "star", { x: at.x, y: at.y, color: i % 3 ? color : 0xffffff, scale: rand(0.18, 0.42), alpha: 0 }), a, d: unit * rand(0.6, 1.4) }; });
  flash(layer, at, { color, size: 1.8, ms: 320 }); ring(layer, at, { color, radius: unit * 1.2, ms: 700 });
  await run(1000, t => { for (const st of stars) { const u = ease.out(t); st.s.position.set(at.x + Math.cos(st.a) * st.d * u, at.y + Math.sin(st.a) * st.d * u * 0.8); st.s.rotation = t * 5; st.s.alpha = Math.sin(Math.PI * Math.min(1, t * 1.05)); } });
  stars.forEach(st => st.s.destroy());
});

/* ---------- controle e sombras ---------- */

registerPreset("chains", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  let locked = false;
  await run(1300, t => {
    g.clear(); const close = ease.out(Math.min(1, t / 0.55)), R = unit * (1.5 - 1.05 * close), fade = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + t * 1.4, x = at.x + Math.cos(a) * R, y = at.y + Math.sin(a) * R * 0.75; g.lineStyle({ width: 3, color: i % 2 ? 0xdfe6ee : ctx.color, alpha: 0.95 * fade }); g.drawEllipse(x, y, unit * 0.11, unit * 0.06); }
    g.lineStyle({ width: 2, color: ctx.color, alpha: 0.5 * fade }).drawEllipse(at.x, at.y, R, R * 0.75);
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
    for (let k = 0; k < 2; k++) { g.lineStyle({ width: 2, color, alpha: 0.8 * fade }); for (let i = 0; i <= 3; i++) { const a = spin * (k ? -1 : 1) + k * Math.PI / 3 + i * Math.PI * 2 / 3, x = at.x + Math.cos(a) * R * 0.78, y = at.y + Math.sin(a) * R * 0.78; i ? g.lineTo(x, y) : g.moveTo(x, y); } }
    for (let i = 0; i < 12; i++) { const a = spin * 0.5 + i * Math.PI / 6; g.lineStyle({ width: 2, color: 0xffffff, alpha: 0.7 * fade }).moveTo(at.x + Math.cos(a) * R * 0.88, at.y + Math.sin(a) * R * 0.88).lineTo(at.x + Math.cos(a) * R, at.y + Math.sin(a) * R); }
    if (!stamped && t > 0.35) { stamped = true; flash(layer, at, { color, size: 2.2, ms: 360 }); ring(layer, at, { color, radius: unit * 1.7, ms: 600 }); }
  });
  g.destroy();
});

registerPreset("silence", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const motes = Array.from({ length: 16 }, () => ({ s: makeSprite(layer, "dot", { x: at.x, y: at.y, color: 0xcfd8ff, scale: rand(0.2, 0.45), alpha: 0 }), a: rand(0, Math.PI * 2), d: unit * rand(1, 1.8), born: rand(0, 0.3) }));
  await run(1400, t => {
    g.clear(); for (let i = 0; i < 4; i++) { const u = (t - i * 0.12) / 0.7; if (u <= 0 || u >= 1) continue; g.lineStyle({ width: 3 - u * 2, color: 0xcfd8ff, alpha: 0.8 * (1 - u) }).drawCircle(at.x, at.y, unit * (1.9 - 1.7 * ease.out(u))); }
    for (const m of motes) { const u = (t - m.born) / 0.7; if (u <= 0) continue; m.s.position.set(at.x + Math.cos(m.a) * m.d * (1 - ease.out(Math.min(1, u))), at.y + Math.sin(m.a) * m.d * 0.7 * (1 - ease.out(Math.min(1, u)))); m.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u); }
  });
  g.destroy(); motes.forEach(m => m.s.destroy());
});

registerPreset("tar", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx;
  const blobs = Array.from({ length: 9 }, () => { const s = makeSprite(layer, "glow", { x: at.x + rand(-0.7, 0.7) * unit, y: at.y + rand(-0.45, 0.45) * unit, color: 0x120a1a, scale: 0.01, alpha: 0.9 }); s.blendMode = 0; return { s, size: rand(0.03, 0.06) * unit, born: rand(0, 0.3) }; });
  const bubbles = Array.from({ length: 8 }, () => ({ s: makeSprite(layer, "ring", { x: at.x + rand(-0.8, 0.8) * unit, y: at.y + rand(-0.5, 0.5) * unit, color: 0x7a4ab0, scale: 0.01, alpha: 0 }), born: rand(0.3, 0.9) }));
  await run(1700, t => {
    for (const b of blobs) { const u = Math.min(1, Math.max(0, (t - b.born) / 0.5)); b.s.scale.set(b.size * ease.out(u)); b.s.alpha = 0.9 * (1 - Math.max(0, (t - 0.75) / 0.25)); }
    for (const b of bubbles) { const u = (t - b.born) / 0.22; if (u <= 0) continue; b.s.scale.set(0.04 + u * 0.1); b.s.alpha = u > 1 ? 0 : 0.8 * (1 - u); }
  });
  blobs.forEach(b => b.s.destroy()); bubbles.forEach(b => b.s.destroy());
});

registerPreset("necro", async (layer, ctx) => {
  const at = ctx.to, { unit, color } = ctx;
  const wisps = Array.from({ length: 22 }, (_, i) => ({ s: makeSprite(layer, "glow", { x: at.x, y: at.y, color: i % 3 ? color : 0x6bdc3b, scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), r: unit * rand(0.3, 1.0), h: unit * rand(0.8, 1.8), born: rand(0, 0.4), turns: rand(1, 2) * (i % 2 ? 1 : -1) }));
  flash(layer, at, { color: 0x2a0b3d, size: 2, ms: 400 }); ring(layer, at, { color, radius: unit * 1.3, ms: 750 });
  await run(1500, t => { for (const w of wisps) { const u = (t - w.born) / 0.85; if (u <= 0) continue; const a = w.a + u * w.turns * Math.PI * 2; w.s.position.set(at.x + Math.cos(a) * w.r, at.y + unit * 0.2 + Math.sin(a) * w.r * 0.4 - w.h * u); w.s.scale.set(unit * 0.03 * (1 - u * 0.5)); w.s.alpha = u > 1 ? 0 : 0.8 * Math.sin(Math.PI * u); } });
  wisps.forEach(w => w.s.destroy());
});

registerPreset("trap", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); layer.addChild(g);
  let snapped = false;
  await run(900, t => {
    g.clear(); const close = ease.in(Math.min(1, t / 0.3)), R = unit * (1.1 - 0.85 * close), fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, tipx = at.x + Math.cos(a) * R, tipy = at.y + Math.sin(a) * R * 0.8, bx = Math.cos(a + Math.PI / 2) * unit * 0.07, by = Math.sin(a + Math.PI / 2) * unit * 0.07; g.lineStyle(1.5, 0x3a3027, fade).beginFill(0xcfc6bb, fade).moveTo(at.x + Math.cos(a) * unit * 1.25 + bx, at.y + Math.sin(a) * unit * 1.0 + by).lineTo(tipx, tipy).lineTo(at.x + Math.cos(a) * unit * 1.25 - bx, at.y + Math.sin(a) * unit * 1.0 - by).closePath().endFill(); }
    if (!snapped && t > 0.3) { snapped = true; ctx.onHit(); sparks(layer, at, { count: 12, color: 0xffd27a, speed: unit * 1.4, size: 0.35, ms: 500 }); ring(layer, at, { color: 0xb89a70, radius: unit * 1.3, ms: 500, alpha: 0.6 }); shake(250, unit * 0.03); }
  });
  g.destroy();
});

registerPreset("firepillar", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx;
  const column = makeSprite(layer, "glow", { x: at.x, y: at.y, color: 0xff5a1a, scale: 0.1, alpha: 0 });
  const flames = Array.from({ length: 44 }, () => ({ s: makeSprite(layer, "glow", { x: at.x, y: at.y, color: pick([0xff3a1a, 0xff5a1a, 0xff7a1a, 0xffa43a, 0xffd27a]), scale: 0.01, alpha: 0 }), dx: rand(-0.45, 0.45) * unit, rise: unit * rand(1.4, 3.4), born: rand(0.05, 0.5), size: rand(0.9, 1.8) }));
  flash(layer, at, { color: 0xffb040, size: 3, ms: 400 }); ring(layer, at, { color: 0xff7a1a, radius: unit * 1.9, ms: 650 }); shake(900, unit * 0.04); sparks(layer, at, { count: 28, color: 0xffa43a, speed: unit * 2.4, size: 0.4, ms: 1100, gravity: -1.8 });
  await run(1700, t => {
    const up = ease.out(Math.min(1, t / 0.25)), fade = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
    column.scale.set(unit * 0.045, unit * 0.1 * up); column.y = at.y - 32 * unit * 0.1 * up + unit * 0.3; column.alpha = 0.75 * fade;
    for (const f of flames) { const u = Math.min(1, Math.max(0, (t - f.born) / 0.6)); if (u <= 0) continue; f.s.position.set(at.x + f.dx * (0.5 + u), at.y - f.rise * ease.out(u)); f.s.scale.set(unit * 0.03 * f.size * (1 - u * 0.4)); f.s.alpha = 0.9 * Math.sin(Math.PI * u) * fade; }
  });
  column.destroy(); flames.forEach(f => f.s.destroy());
});
