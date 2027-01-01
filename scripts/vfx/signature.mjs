/**
 * Identidade visual própria de magias (lote 1), uivos e rugidos, e a onda das áreas que saem de quem usa.
 * Todas respeitam: ctx.color / ctx.color2 (cores), ctx.count (quantidade; 0 = padrão), ctx.unit (tamanho) e ctx.areaGeom (forma).
 */
import { fx, registerPreset } from "./animations.mjs";
import { PALETTES } from "../rules/animation.mjs";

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
  const rings = [0.45, 0.72, 0.98], shards = rings.flatMap((ring, r) => Array.from({ length: Math.round(total * (0.5 + r * 0.35)) }, (_, i) => ({ r, a: i * TAU / Math.round(total * (0.5 + r * 0.35)) + r * 0.4 + rand(-0.08, 0.08), d: reach * ring * rand(0.92, 1.06), len: reach * rand(0.16, 0.3) * (1 + r * 0.25), w: reach * rand(0.04, 0.07) })));
  let hit = false;
  await scene(layer, 3600, (shade, light, ms) => {
    const sigil = phase(ms, 0, 800), breath = phase(ms, 800, 500), fade = 1 - phase(ms, 2600, 1000);
    // sigilo: floco de seis pontas que se desenha sob quem usa
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, r = reach * 0.7 * ease.out(sigil); line(light, [c, polar(c, a, r)], u * 0.03, main, 0.7 * fade); for (const k of [0.45, 0.7]) { const p = polar(c, a, r * k); line(light, [polar(p, a + 0.9, r * 0.16), p, polar(p, a - 0.9, r * 0.16)], u * 0.025, glow, 0.6 * fade); } }
    if (breath > 0 && breath < 1) light.lineStyle(u * 0.25 * (1 - breath), glow, 0.7 * (1 - breath)).drawCircle(c.x, c.y, reach * ease.out(breath)).lineStyle(0);
    shade.beginFill(dark, 0.22 * fade * sigil).drawCircle(c.x, c.y, reach).endFill();
    for (const s of shards) {
      const grow = ease.out(phase(ms, 1000 + s.r * 260, 320));
      if (grow <= 0) continue;
      const base = polar(c, s.a, s.d - s.len * 0.45), tip = polar(base, s.a, s.len * grow), l = polar(base, s.a + Math.PI / 2, s.w * grow), r = polar(base, s.a - Math.PI / 2, s.w * grow);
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
    light.lineStyle(u * 0.04, main, 0.8 * sigil * fade).drawCircle(c.x, c.y, r * 0.95).lineStyle(0);
    const tri = [0, 1, 2, 0].map(i => polar(c, -Math.PI / 2 + i * TAU / 3, r * 0.95 * ease.out(sigil))); line(light, tri, u * 0.04, glow, 0.8 * fade);
    shade.beginFill(dark, 0.4 * rise * fade).drawCircle(c.x, c.y, r).endFill();
    if (rise > 0) {
      if (!hit) { hit = true; ctx.onHit(); flash(layer, c, { color: glow, size: r / 30, ms: 350 }); }
      for (let level = 0; level < 12; level++) { // coluna: discos cada vez mais altos e estreitos
        const k = level / 11, y = c.y - height * k * rise, w = r * (0.85 - k * 0.55) * (1 + 0.12 * Math.sin(ms / 70 + level));
        light.beginFill(k > 0.6 ? dark : main, 0.17 * fade * rise).drawEllipse(c.x + Math.sin(ms / 130 + level * 0.9) * r * 0.12 * k, y, w, w * 0.6).endFill();
      }
      for (let arm = 0; arm < arms; arm++) for (const [width, color, alpha] of [[0.16, main, 0.7], [0.05, glow, 0.95]]) {
        line(light, Array.from({ length: 26 }, (_, i) => { const k = i / 25, a = arm * TAU / arms + k * 7 - ms / 150, w = r * (0.9 - k * 0.6); return { x: c.x + Math.cos(a) * w, y: c.y + Math.sin(a) * w * 0.45 - height * k * rise }; }), u * width, color, alpha * fade);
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
      const radius = reach * ease.out(t), steps = 72;
      const arc = Array.from({ length: steps + 1 }, (_, j) => { const a = angle - spread / 2 + spread * j / steps; return polar(c, a, radius * (1 + Math.sin(j * spec.beats * TAU / steps + ms / 40 + i) * spec.jag * (1 - t * 0.5))); });
      line(shade, arc, u * spec.width * 2 * (1 - t), dark, 0.5 * (1 - t));
      line(light, arc, u * spec.width * (1 - t * 0.6), main, 0.9 * (1 - t) + 0.1);
      line(light, arc, u * spec.width * 0.25, glow, 0.8 * (1 - t));
    }
    const mouth = phase(ms, 0, 250) * fade; // garganta: o ponto de onde a voz sai
    light.beginFill(main, 0.35 * mouth).drawCircle(c.x, c.y, u * (0.35 + 0.06 * Math.sin(ms / 30))).endFill();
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
      light.lineStyle(u * width, offset ? second : color, alpha * fade).drawCircle(c.x, c.y, r).lineStyle(0);
    }
    light.beginFill(color, 0.1 * fade).drawCircle(c.x, c.y, front).endFill();
    for (const b of bits) {
      const d = Math.max(0, front - reach * b.lag), p = polar(c, b.a, d), s = u * 0.16 * b.size;
      if (kind === "cold") blob(shade, [polar(p, b.a, s * 2), polar(p, b.a + 2, s * 0.7), polar(p, b.a - 2, s * 0.7)], color, 0.9 * fade);
      else if (kind === "fire") blob(light, [polar(p, b.a, s * 1.8), polar(p, b.a + 1.9, s), polar(p, b.a + Math.PI, s * (1.5 + Math.sin(now / 50 + b.a * 9))), polar(p, b.a - 1.9, s)], color, 0.75 * fade);
      else if (kind === "necrotic") line(shade, [p, polar(p, b.a + Math.PI + Math.sin(now / 90 + b.a * 5) * 0.4, s * 3)], s * 0.8, second, 0.8 * fade);
      else light.beginFill(color, 0.9 * fade).drawCircle(p.x, p.y, s * 0.5).endFill();
    }
  });
}, { shaped: true, counted: true });
