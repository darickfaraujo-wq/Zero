/**
 * Identidade visual própria de magias (lote 1), uivos e rugidos, e a onda das áreas que saem de quem usa.
 * Todas respeitam: ctx.color / ctx.color2 (cores), ctx.count (quantidade; 0 = padrão), ctx.unit (tamanho) e ctx.areaGeom (forma).
 */
import { fx, registerPreset } from "./animations.mjs";
import { PALETTES } from "../rules/animation.mjs";
import { crescent, splat } from "./handmade.mjs";

const { run, sparks, flash, ease, rand, makeSprite, ADD } = fx;
const TAU = Math.PI * 2;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const clamp = t => Math.max(0, Math.min(1, t));
/** Progresso de uma fase dentro do tempo total (em ms). */
const phase = (ms, start, length) => clamp((ms - start) / length);
const pal = (ctx, preset) => { const [, second, glow] = PALETTES[preset] ?? []; return { main: ctx.color, dark: ctx.color2 ?? second ?? 0x222233, glow: glow ?? 0xffffff }; };
const polar = (c, a, r) => ({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });

/** Duas camadas de desenho (sombra opaca embaixo, luz somada em cima), redesenhadas a cada quadro por `total` ms. */
async function scene(layer, total, draw) {
  const shade = new PIXI.Graphics(), light = new PIXI.Graphics(); light.blendMode = ADD();
  layer.addChild(shade, light);
  await run(total, t => { shade.clear(); light.clear(); draw(shade, light, t * total); });
  shade.destroy(); light.destroy();
}
const line = (g, points, width, color, alpha) => { g.lineStyle({ width, color, alpha, cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND }).moveTo(points[0].x, points[0].y); for (const p of points.slice(1)) g.lineTo(p.x, p.y); g.lineStyle(0); };
const blob = (g, points, color, alpha) => { g.beginFill(color, alpha); g.drawPolygon(points.flatMap(p => [p.x, p.y])); g.endFill(); };
const star = (c, n, inner, outer, turn = 0) => Array.from({ length: n * 2 }, (_, i) => polar(c, turn + i * TAU / (n * 2), i % 2 ? inner : outer));

/* ---------- Projétil Necrosado: espinho de osso e fumaça ---------- */
registerPreset("sig-necro", async (layer, ctx) => {
  const { from, to, unit: u } = ctx, { main, dark, glow } = pal(ctx, "sig-necro"), shots = ctx.count || 1;
  await Promise.all(Array.from({ length: shots }, async (_, s) => {
    await wait(s * 160);
    const a = Math.atan2(to.y - from.y, to.x - from.x), side = shots > 1 ? (s - (shots - 1) / 2) * u * 0.35 : 0;
    const end = { x: to.x - Math.sin(a) * side, y: to.y + Math.cos(a) * side }, angle = Math.atan2(end.y - from.y, end.x - from.x);
    let hit = false;
    await scene(layer, 3000, (shade, light, ms) => {
      const prep = phase(ms, 0, 600), travel = ease.in(phase(ms, 800, 500)), after = phase(ms, 1300, 500), fade = phase(ms, 1800, 1200);
      if (ms < 800) for (let i = 0; i < 12; i++) { const r = u * 0.9 * (1 - prep) + u * 0.1, p = polar(from, i * TAU / 12 + ms / 300, r); shade.beginFill(dark, 0.8 * prep).drawCircle(p.x, p.y, u * 0.07).endFill(); light.beginFill(main, 0.5 * prep).drawCircle(p.x, p.y, u * 0.04).endFill(); }
      if (ms >= 600 && ms < 1300) {
        const head = { x: from.x + (end.x - from.x) * travel, y: from.y + (end.y - from.y) * travel };
        for (let k = -1; k <= 1; k++) line(light, Array.from({ length: 14 }, (_, i) => { const back = i * u * 0.11, wob = Math.sin(i * 0.8 - ms / 60 + k * 2) * u * 0.02 * i; return { x: head.x - Math.cos(angle) * back - Math.sin(angle) * wob * k, y: head.y - Math.sin(angle) * back + Math.cos(angle) * wob * (k || 1) }; }), u * 0.06, main, 0.35);
        const tip = polar(head, angle, u * 0.55), left = polar(head, angle + 2.6, u * 0.28), right = polar(head, angle - 2.6, u * 0.28), tail = polar(head, angle, -u * 0.35);
        blob(shade, [tip, left, tail, right], glow, 0.95); line(light, [tail, tip], u * 0.05, glow, 0.9);
      }
      if (ms >= 1300) {
        if (!hit && ctx.hit) { hit = true; ctx.onHit(); sparks(layer, end, { count: 14, color: glow, speed: u * 1.5, size: 0.35 }); }
        if (!ctx.hit) return;
        // veias que se espalham pelo alvo e o selo das quatro rodadas no chão
        for (let i = 0; i < 7; i++) { let p = end, dir = i * TAU / 7 + 0.3; const pts = [p]; for (let j = 0; j < 4; j++) { dir += Math.sin(i * 7 + j * 3) * 0.7; p = polar(p, dir, u * 0.2 * after); pts.push(p); } line(shade, pts, u * 0.07 * (1 - fade), dark, 0.9 * (1 - fade)); line(light, pts, u * 0.025, main, 0.9 * (1 - fade)); }
        for (let i = 0; i < 4; i++) { const start = i * TAU / 4 + 0.25 + ms / 2500; light.lineStyle(u * 0.04, main, (1 - fade) * after).arc(end.x, end.y, u * 0.75, start, start + 1.1).lineStyle(0); const pip = polar(end, start + 0.55, u * 0.9); light.beginFill(glow, (1 - phase(ms, 1900 + i * 220, 300)) * after).drawCircle(pip.x, pip.y, u * 0.06).endFill(); }
      }
    });
  }));
}, { counted: true, shaped: true });

/* ---------- Área Congelada: coroa de cristais que brota do chão ---------- */
registerPreset("sig-frost", async (layer, ctx) => {
  const { unit: u } = ctx, geom = ctx.areaGeom, c = geom ? { x: geom.cx ?? geom.x, y: geom.cy ?? geom.y } : ctx.from;
  const reach = geom?.reach ?? u * 1.6, { main, dark, glow } = pal(ctx, "sig-frost"), total = ctx.count || 18;
  // tufos desiguais: ângulos, distâncias e tamanhos irregulares, com falhas
  const tufts = Array.from({ length: Math.max(5, Math.round(total * 0.6)) }, (_, i) => ({ a: (i + rand(-0.35, 0.35)) * TAU / Math.max(5, Math.round(total * 0.6)), d: reach * rand(0.42, 0.95), size: rand(0.6, 1.45) }));
  const shards = tufts.flatMap(tuft => Array.from({ length: 1 + Math.floor(rand(0, 3.4)) }, (_, j) => ({ r: Math.min(2, Math.floor(tuft.d / reach * 3)), a: tuft.a + rand(-0.14, 0.14), d: tuft.d + rand(-0.06, 0.08) * reach, len: reach * rand(0.12, 0.34) * tuft.size * (j ? 0.6 : 1), w: reach * rand(0.03, 0.075) * tuft.size })));
  let hit = false;
  await scene(layer, 3600, (shade, light, ms) => {
    const sigil = phase(ms, 0, 800), breath = phase(ms, 800, 500), fade = 1 - phase(ms, 2600, 1000);
    // sigilo: floco de seis pontas que se desenha sob quem usa
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, r = reach * 0.7 * ease.out(sigil); line(light, [c, polar(c, a, r)], u * 0.03, main, 0.7 * fade); for (const k of [0.45, 0.7]) { const p = polar(c, a, r * k); line(light, [polar(p, a + 0.9, r * 0.16), p, polar(p, a - 0.9, r * 0.16)], u * 0.025, glow, 0.6 * fade); } }
    if (breath > 0 && breath < 1) for (let i = 0; i < 5; i++) crescent(light, c, reach * ease.out(breath) * (0.9 + (i % 3) * 0.07), i * 1.3, i * 1.3 + 0.85, u * 0.3 * (1 - breath), glow, 1 - breath * 0.6);
    shade.beginFill(dark, 0.22 * fade * sigil).drawCircle(c.x, c.y, reach).endFill();
    for (const s of shards) {
      const grow = ease.out(phase(ms, 1000 + s.r * 260, 320));
      if (grow <= 0) continue;
      const base = polar(c, s.a, s.d - s.len * 0.45), tip = polar(base, s.a + (s.w / reach - 0.05) * 5, s.len * grow), l = polar(base, s.a + Math.PI / 2, s.w * grow), r = polar(base, s.a - Math.PI / 2, s.w * grow);
      blob(shade, [l, tip, r], main, 0.85 * fade); blob(shade, [l, tip, base], dark, 0.7 * fade); line(light, [base, tip], u * 0.02, glow, fade);
    }
    if (ms > 1700 && !hit) { hit = true; ctx.onHit(); sparks(layer, c, { count: 36, color: glow, speed: reach * 2.2, size: 0.3, ms: 800 }); }
  });
}, { counted: true, shaped: true });

/* ---------- Torre de Fogo: pira em espiral que sobe do chão ---------- */
registerPreset("sig-pyre", async (layer, ctx) => {
  const { unit: u } = ctx, geom = ctx.areaGeom, c = geom ? { x: geom.cx ?? geom.x + geom.w / 2, y: geom.cy ?? geom.y + geom.h / 2 } : ctx.to;
  const r = geom ? Math.min(geom.w, geom.h) / 2 : u, { main, dark, glow } = pal(ctx, "sig-pyre"), arms = ctx.count || 3, height = r * 2.6;
  const embers = Array.from({ length: 40 }, () => ({ a: rand(0, TAU), d: rand(0.1, 1), born: rand(900, 2600), size: rand(0.03, 0.08) }));
  let hit = false;
  await scene(layer, 3700, (shade, light, ms) => {
    const sigil = phase(ms, 0, 800), rise = ease.out(phase(ms, 900, 500)), fade = 1 - phase(ms, 2700, 900);
    // triângulo alquímico do fogo dentro do círculo
    crescent(light, c, r * 0.95, -1.4, -1.4 + TAU * 0.94 * sigil, u * 0.09, main, fade);
    const tri = [0, 1, 2, 0].map(i => polar(c, -Math.PI / 2 + i * TAU / 3, r * 0.95 * ease.out(sigil))); line(light, tri, u * 0.04, glow, 0.8 * fade);
    shade.beginFill(dark, 0.4 * rise * fade).drawCircle(c.x, c.y, r).endFill();
    if (rise > 0) {
      if (!hit) { hit = true; ctx.onHit(); flash(layer, c, { color: glow, size: r / 30, ms: 350 }); }
      splat(light, c.x, c.y, r * 0.8 * rise, dark, 0.9 * fade, 15);
      for (let i = 0; i < arms * 3; i++) { // línguas de fogo: alturas e curvas diferentes a cada uma, redesenhadas a cada quadro
        const k = i / (arms * 3), x = c.x + (((i * 0.618) % 1) - 0.5) * r * 1.3, base = c.y + r * 0.25 * Math.sin(i * 2.3), tall = height * (0.35 + 0.65 * ((i * 0.37) % 1)) * rise * (0.8 + 0.3 * Math.sin(ms / 90 + i * 4));
        for (const [size, color] of [[1, dark], [0.74, main], [0.4, glow]]) {
          const w = r * 0.28 * size * (1.2 - Math.abs(x - c.x) / r), lean = Math.sin(ms / 160 + i * 1.7) * r * 0.3 + (c.x - x) * 0.35, h = tall * (size * 0.75 + 0.25);
          blob(light, [{ x: x - w, y: base }, { x: x - w * 0.9, y: base - h * 0.35 }, { x: x - w * 0.25 + lean * 0.5, y: base - h * 0.62 }, { x: x + lean, y: base - h }, { x: x + w * 0.2 + lean * 0.3, y: base - h * 0.55 }, { x: x + w * 0.95, y: base - h * 0.3 }, { x: x + w, y: base }, { x: x + k * w * 0.3, y: base + w * 0.6 }], color, fade);
        }
      }
    }
    for (const e of embers) { const age = (ms - e.born) / 900; if (age < 0 || age > 1) continue; const p = polar(c, e.a + age * 2, r * e.d); light.beginFill(glow, (1 - age) * fade).drawCircle(p.x, p.y - height * age, u * e.size).endFill(); }
  });
}, { counted: true, shaped: true });

/* ---------- Corrosão: frasco de veneno em arco, poça que escorre e sombra ---------- */
registerPreset("sig-venom", async (layer, ctx) => {
  const { from, to, unit: u } = ctx, { main, dark, glow } = pal(ctx, "sig-venom"), drips = ctx.count || 9;
  const puddle = Array.from({ length: 18 }, (_, i) => ({ a: i * TAU / 18, k: rand(0.55, 1.15) })), drops = Array.from({ length: drips }, (_, i) => ({ a: i * TAU / drips + rand(-0.2, 0.2), d: rand(0.6, 1.25) }));
  const end = ctx.to, arcAt = t => ({ x: from.x + (end.x - from.x) * t, y: from.y + (end.y - from.y) * t - Math.sin(Math.PI * t) * u * 1.6 });
  let hit = false;
  await scene(layer, 3400, (shade, light, ms) => {
    const prep = phase(ms, 0, 600), travel = phase(ms, 700, 700), splash = ease.out(phase(ms, 1400, 450)), fade = 1 - phase(ms, 2400, 1000);
    if (ms < 700) { for (let i = 0; i < 9; i++) { const k = (ms / 500 + i / 9) % 1, p = { x: from.x + Math.sin(i * 5) * u * 0.25, y: from.y + u * 0.2 - k * u * 0.7 }; light.beginFill(main, (1 - k) * prep).drawCircle(p.x, p.y, u * 0.06 * (1 - k) + 2).endFill(); } shade.beginFill(dark, 0.6 * prep).drawCircle(from.x, from.y, u * 0.22 * prep).endFill(); }
    if (ms >= 700 && ms < 1400) {
      for (let i = 8; i >= 0; i--) { const p = arcAt(Math.max(0, travel - i * 0.035)), size = u * (0.24 - i * 0.022); shade.beginFill(i ? dark : main, 0.9 - i * 0.08).drawCircle(p.x, p.y, size).endFill(); light.beginFill(main, 0.3).drawCircle(p.x, p.y, size * 1.3).endFill(); }
      const head = arcAt(travel); light.beginFill(glow, 0.9).drawCircle(head.x - u * 0.06, head.y - u * 0.07, u * 0.07).endFill();
    }
    if (ms >= 1400 && ctx.hit) {
      if (!hit) { hit = true; ctx.onHit(); sparks(layer, end, { count: 16, color: main, speed: u * 2, size: 0.4 }); }
      blob(shade, puddle.map(p => polar(end, p.a, u * 0.75 * p.k * splash)), dark, 0.75 * fade);
      blob(shade, puddle.map(p => polar(end, p.a + 0.15, u * 0.5 * p.k * splash)), main, 0.6 * fade);
      for (const d of drops) { const p = polar(end, d.a, u * d.d * splash); line(shade, [polar(end, d.a, u * 0.4), p], u * 0.06 * fade, main, 0.7 * fade); light.beginFill(main, 0.8 * fade).drawCircle(p.x, p.y, u * 0.08).endFill(); }
      for (let i = 0; i < 4; i++) line(shade, Array.from({ length: 10 }, (_, j) => polar(end, i * TAU / 4 + j * 0.22 + ms / 600, u * 0.09 * j * splash)), u * 0.09, dark, 0.85 * fade); // tentáculos de sombra
      // proteção trincando: um escudo que se parte (a resistência cai por uma rodada)
      const s = u * 0.32, y = end.y - u * 0.95, split = u * 0.18 * phase(ms, 2100, 600);
      for (const side of [-1, 1]) line(light, [{ x: end.x + side * split, y: y - s }, { x: end.x + side * (s + split), y: y - s * 0.7 }, { x: end.x + side * (s * 0.8 + split), y: y + s * 0.3 }, { x: end.x + side * split, y: y + s }, { x: end.x + side * (split + s * 0.25), y: y + s * 0.2 }, { x: end.x + side * split, y: y - s * 0.3 }, { x: end.x + side * split, y: y - s }], u * 0.035, glow, fade);
      for (let i = 0; i < 10; i++) { const k = (ms / 800 + i / 10) % 1; light.beginFill(glow, (1 - k) * fade * 0.7).drawCircle(end.x + Math.sin(i * 4.2) * u * 0.5, end.y - k * u * 0.6, u * 0.04 * (1 - k) + 1).endFill(); }
    }
  });
}, { counted: true, shaped: true });

/* ---------- Silêncio: anéis que se fecham e lacram a voz ---------- */
registerPreset("sig-hush", async (layer, ctx) => {
  const { from, to, unit: u } = ctx, { main, dark, glow } = pal(ctx, "sig-hush"), rings = ctx.count || 3;
  const c = { x: to.x, y: to.y };
  let hit = false;
  await scene(layer, 3200, (shade, light, ms) => {
    const prep = phase(ms, 0, 500), close = phase(ms, 600, 900), seal = ease.out(phase(ms, 1500, 300)), fade = 1 - phase(ms, 2300, 900);
    if (ms < 600) line(light, [{ x: from.x - u * 0.3 * prep, y: from.y }, { x: from.x + u * 0.3 * prep, y: from.y }], u * 0.06, glow, prep);
    if (!ctx.hit && ms > 900) return;
    for (let i = 0; i < rings; i++) {
      const k = ease.in(clamp(close * 1.4 - i * 0.18));
      if (ms < 600 + i * 120) continue;
      const radius = u * (1.7 - 1.35 * k) + i * u * 0.05;
      const wave = Array.from({ length: 49 }, (_, j) => polar(c, j * TAU / 48, radius + Math.sin(j * 1.57 + ms / 50) * u * 0.07 * (1 - k))); // a onda de voz vai ficando lisa
      line(light, wave, u * 0.035, main, 0.8 * fade);
    }
    if (seal > 0) {
      if (!hit) { hit = true; ctx.onHit(); flash(layer, c, { color: glow, size: u / 60, ms: 200 }); }
      shade.beginFill(dark, 0.55 * seal * fade).drawCircle(c.x, c.y, u * 0.48).endFill();
      light.lineStyle(u * 0.05, main, fade).drawCircle(c.x, c.y, u * 0.48).lineStyle(0);
      line(light, [{ x: c.x - u * 0.62 * seal, y: c.y }, { x: c.x + u * 0.62 * seal, y: c.y }], u * 0.1, glow, fade);
      for (let i = -2; i <= 2; i++) line(light, [{ x: c.x + i * u * 0.18 - u * 0.04, y: c.y - u * 0.14 * seal }, { x: c.x + i * u * 0.18 + u * 0.04, y: c.y + u * 0.14 * seal }], u * 0.035, glow, fade); // pontos de costura
    }
  });
}, { counted: true, shaped: true });

/* ---------- uivos e rugidos: a voz toma a forma da área ---------- */
/** Direção e abertura: as da área; sem área, para o alvo (ou para todos os lados). */
function voice(ctx, directed) {
  const geom = ctx.areaGeom, c = geom ? { x: geom.cx ?? ctx.from.x, y: geom.cy ?? ctx.from.y } : ctx.from;
  const aimedAtTarget = Math.hypot(ctx.to.x - c.x, ctx.to.y - c.y) > 2;
  const angle = geom ? geom.angle : (aimedAtTarget ? Math.atan2(ctx.to.y - c.y, ctx.to.x - c.x) : -Math.PI / 2);
  const spread = geom ? (geom.rays ? TAU : geom.spread || TAU) : (directed && aimedAtTarget ? Math.PI * 0.6 : TAU);
  return { c, angle, spread, reach: geom?.reach ?? ctx.unit * 3.2 };
}
const HOWLS = {
  "howl-wolf": { directed: false, count: 4, ms: 3200, jag: 0.04, beats: 11, width: 0.07, shake: 0 },
  "roar-beast": { directed: true, count: 6, ms: 2400, jag: 0.14, beats: 23, width: 0.15, shake: 0.06 },
  "roar-dragon": { directed: true, count: 9, ms: 3400, jag: 0.22, beats: 31, width: 0.22, shake: 0.11 },
  screech: { directed: true, count: 10, ms: 2000, jag: 0.09, beats: 61, width: 0.035, shake: 0.015 },
  wail: { directed: false, count: 5, ms: 3800, jag: 0.16, beats: 5, width: 0.1, shake: 0 }
};
async function shout(layer, ctx, id) {
  const spec = HOWLS[id], { c, angle, spread, reach } = voice(ctx, spec.directed), { main, dark, glow } = pal(ctx, id), u = ctx.unit, count = ctx.count || spec.count;
  if (spec.shake) shake(spec.ms * 0.6, (canvas.grid?.size ?? u) * spec.shake);
  ctx.onHit();
  await scene(layer, spec.ms, (shade, light, ms) => {
    const fade = 1 - phase(ms, spec.ms * 0.75, spec.ms * 0.25), travel = spec.ms * 0.45;
    for (let i = 0; i < count; i++) {
      const t = (ms - 200 - i * (spec.ms * 0.5 / count)) / travel;
      if (t < 0 || t > 1) continue;
      const radius = reach * ease.out(t), pieces = spread >= TAU - 0.01 ? 5 : 3;
      for (let p = 0; p < pieces; p++) {
        const slot = spread / pieces, seed = (i * 7 + p * 3) % 11 / 11, a0 = angle - spread / 2 + slot * (p + seed * 0.3), a1 = a0 + slot * (0.45 + 0.4 * ((seed * 5) % 1)), r = radius * (0.9 + 0.2 * seed);
        crescent(shade, c, r - u * spec.width, a0 + 0.08, a1, u * spec.width * 1.5 * (1 - t), dark, 0.8 * (1 - t) + 0.2);
        crescent(light, c, r, a0, a1, u * spec.width * 2.2 * (1 - t * 0.7), main, 0.9 * (1 - t) + 0.1);
        if (spec.jag > 0.05 && t < 0.7) { const a = a0 + (a1 - a0) * seed, n = polar(c, a, r * 1.12), s = u * spec.jag * 2.2 * (1 - t); blob(light, [polar(n, a, s), polar(n, a + 2.5, s * 0.3), polar(n, a - 2.5, s * 0.3)], glow, 1); }
      }
    }
    for (let i = 0; i < count && ms < spec.ms * 0.55; i++) { // linhas de velocidade saindo da garganta
      const a = angle - spread / 2 + spread * ((i * 0.618 + Math.floor(ms / 160) * 0.31) % 1), from = reach * (0.18 + 0.25 * ((i * 0.43) % 1)), len = reach * rand(0.12, 0.3), w = u * 0.05;
      blob(light, [polar(c, a, from), { x: polar(c, a, from + len * 0.4).x - Math.sin(a) * w, y: polar(c, a, from + len * 0.4).y + Math.cos(a) * w }, polar(c, a, from + len)], glow, fade);
    }
    const mouth = phase(ms, 0, 250) * fade; // garganta: o ponto de onde a voz sai
    splat(light, c.x, c.y, u * (0.3 + 0.06 * Math.sin(ms / 30)) * mouth, main, 0.8 * mouth);
    if (id === "howl-wolf") { const moon = { x: c.x, y: c.y - u * 1.6 }; light.beginFill(glow, 0.55 * mouth).drawCircle(moon.x, moon.y, u * 0.4).endFill(); shade.beginFill(dark, 0.9 * mouth).drawCircle(moon.x + u * 0.16, moon.y - u * 0.08, u * 0.35).endFill(); }
    if (id === "roar-dragon") for (let i = 0; i < 30; i++) { const k = (ms / 900 + i / 30) % 1, p = polar(c, angle - spread / 2 + spread * ((i * 0.61) % 1), reach * k); light.beginFill(i % 3 ? main : glow, (1 - k) * fade).drawCircle(p.x, p.y, u * 0.09 * (1 - k) + 1).endFill(); }
    if (id === "wail") for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + ms / 900, p = polar(c, a, reach * (0.25 + 0.5 * phase(ms, 0, spec.ms))); light.beginFill(glow, 0.5 * fade).drawEllipse(p.x, p.y, u * 0.2, u * 0.28).endFill(); shade.beginFill(dark, 0.9 * fade).drawCircle(p.x - u * 0.07, p.y - u * 0.06, u * 0.04).drawCircle(p.x + u * 0.07, p.y - u * 0.06, u * 0.04).drawEllipse(p.x, p.y + u * 0.1, u * 0.04, u * 0.08).endFill(); line(light, [p, polar(p, a + Math.PI, u * 0.6)], u * 0.1, main, 0.3 * fade); }
  });
}
for (const id of Object.keys(HOWLS)) registerPreset(id, (layer, ctx) => shout(layer, ctx, id), { shaped: true, counted: true });

/** Treme a tela por um instante, devolvendo a posição no fim. */
async function shake(ms, amplitude) {
  const pivot = canvas.stage?.pivot; if (!pivot) return;
  let ox = 0, oy = 0;
  await run(ms, t => { const k = (1 - t) * amplitude, dx = rand(-k, k), dy = rand(-k, k); pivot.x += dx - ox; pivot.y += dy - oy; ox = dx; oy = dy; });
  pivot.x -= ox; pivot.y -= oy;
}

/* ---------- Falsa Hydra: pescoços pálidos que cantam ---------- */
registerPreset("false-hydra", async (layer, ctx) => {
  const { c, reach } = voice(ctx, false), u = ctx.unit, { main, dark, glow } = pal(ctx, "false-hydra"), heads = ctx.count || 5;
  const necks = Array.from({ length: heads }, (_, i) => { const k = heads === 1 ? 0.5 : i / (heads - 1); return { a: -Math.PI / 2 + (k - 0.5) * 3.4 + rand(-0.15, 0.15), len: u * rand(1.3, 2.1), sway: rand(0, TAU), delay: i * 110 }; });
  ctx.onHit();
  await scene(layer, 4600, (shade, light, ms) => {
    const fade = 1 - phase(ms, 3700, 900);
    shade.beginFill(dark, 0.45 * phase(ms, 0, 700) * fade).drawEllipse(c.x, c.y, u * 0.9, u * 0.6).endFill();
    for (const [i, neck] of necks.entries()) {
      const grow = ease.out(phase(ms, 300 + neck.delay, 900)) * (1 - ease.in(phase(ms, 3600, 900)));
      if (grow <= 0) continue;
      const points = Array.from({ length: 17 }, (_, j) => { const k = j / 16, bend = Math.sin(k * 5 + ms / 420 + neck.sway) * u * 0.22 * k; const p = polar(c, neck.a, neck.len * k * grow); return { x: p.x - Math.sin(neck.a) * bend, y: p.y + Math.cos(neck.a) * bend }; });
      for (let j = 0; j < 16; j++) line(shade, [points[j], points[j + 1]], u * (0.2 - j * 0.006), main, fade);
      const head = points.at(-1), tilt = Math.sin(ms / 500 + neck.sway) * 0.3, sing = 0.5 + 0.5 * Math.sin(ms / 170 + i * 1.9);
      shade.beginFill(main, fade).drawEllipse(head.x, head.y, u * 0.17, u * 0.23).endFill();
      for (const side of [-1, 1]) shade.beginFill(dark, fade).drawEllipse(head.x + side * u * 0.07 + tilt * u * 0.04, head.y - u * 0.05, u * 0.035, u * 0.02).endFill();
      shade.beginFill(dark, fade).drawEllipse(head.x + tilt * u * 0.04, head.y + u * 0.1, u * 0.045, u * (0.025 + 0.07 * sing)).endFill();
      for (let n = 0; n < 2; n++) { const t = ((ms - 900 - neck.delay) / 1300 + n / 2) % 1; if (ms > 900 + neck.delay) light.lineStyle(u * 0.025, glow, 0.55 * (1 - t) * fade).drawCircle(head.x, head.y + u * 0.1, u * (0.15 + t * 0.9)).lineStyle(0); }
    }
    // o canto alcança a área inteira: anéis ondulados, quase invisíveis
    for (let i = 0; i < 4; i++) { const t = ((ms - 1100) / 1800 - i * 0.25); if (t < 0 || t > 1) continue; line(light, Array.from({ length: 65 }, (_, j) => polar(c, j * TAU / 64, reach * t * (1 + Math.sin(j * 7 * TAU / 64 + ms / 120) * 0.05))), u * 0.05, glow, 0.35 * (1 - t) * fade); }
  });
}, { shaped: true, counted: true });

/* ---------- onda das áreas que saem de quem usa (duração 0) ---------- */
registerPreset("wave", async (layer, ctx) => {
  const geom = ctx.areaGeom, u = ctx.unit, c = { x: geom?.cx ?? ctx.from.x, y: geom?.cy ?? ctx.from.y }, reach = geom?.reach ?? u * 3;
  const color = ctx.color, second = ctx.color2 ?? color, kind = ctx.element || (/fire|pillar/.test(ctx.preset) ? "fire" : /ice|frost/.test(ctx.preset) ? "cold" : /necro|tar/.test(ctx.preset) ? "necrotic" : "");
  const rays = geom?.rays, start = rays ? 0 : (geom?.angle ?? 0) - (geom?.spread ?? TAU) / 2, spread = rays ? TAU : geom?.spread ?? TAU;
  const amount = ctx.count || 48, bits = Array.from({ length: amount }, (_, i) => ({ a: rays ? rays[i % rays.length] + rand(-0.08, 0.08) : start + spread * (i + rand(0, 1)) / amount, lag: rand(0, 0.14), size: rand(0.6, 1.2) }));
  const ms = Math.min(1800, Math.max(800, reach / u * 260));
  let hit = false;
  await scene(layer, ms + 500, (shade, light, now) => {
    const t = clamp(now / ms), front = reach * (1 - (1 - t) ** 1.7), fade = 1 - phase(now, ms, 500);
    if (!hit && t > 0.6) { hit = true; ctx.onHit(); }
    for (const [offset, width, alpha] of [[0, 0.22, 0.9], [0.5, 0.16, 0.45], [1.1, 0.1, 0.25]]) {
      const r = front - u * offset; if (r <= 0) continue;
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + offset * 2.1 + (i % 2) * 0.35; crescent(light, c, r * (0.94 + (i * 5 % 4) * 0.035), a, a + 0.7 + (i * 3 % 5) * 0.11, u * width * 1.8, offset ? second : color, Math.min(1, alpha + 0.2) * fade); }
    }
    for (const b of bits) {
      const d = Math.max(0, front - reach * b.lag), p = polar(c, b.a, d), s = u * 0.16 * b.size;
      if (kind === "cold") blob(shade, [polar(p, b.a, s * 2), polar(p, b.a + 2, s * 0.7), polar(p, b.a - 2, s * 0.7)], color, 0.9 * fade);
      else if (kind === "fire") blob(light, [polar(p, b.a, s * 1.8), polar(p, b.a + 1.9, s), polar(p, b.a + Math.PI, s * (1.5 + Math.sin(now / 50 + b.a * 9))), polar(p, b.a - 1.9, s)], color, 0.75 * fade);
      else if (kind === "necrotic") line(shade, [p, polar(p, b.a + Math.PI + Math.sin(now / 90 + b.a * 5) * 0.4, s * 3)], s * 0.8, second, 0.8 * fade);
      else splat(light, p.x, p.y, s * 0.6, color, fade, 7);
    }
  });
}, { shaped: true, counted: true });
