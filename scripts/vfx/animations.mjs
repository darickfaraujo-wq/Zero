/**
 * Animações de ataque feitas só com PIXI (sem arquivos de imagem ou som): as texturas (brilho, ponto, anel, corte, rastro)
 * são desenhadas por código e cada predefinição (golpe, projétil, tiro, orbe, raio, explosão, onda, pulso) as combina.
 * Cada cliente desenha a animação; quem aplica o ataque avisa os outros pelo socket do sistema.
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { resolveAnimation, DEFAULT_SOUND } from "../rules/animation.mjs";
import { shapePath, zoneGeometry } from "../rules/shapes.mjs";
import { zoneDefined } from "../rules/zone.mjs";
import { damageTypeName } from "../documents/damage-types.mjs";
import { orderedEntries } from "../data/activities.mjs";
import { playSound } from "./sounds.mjs";
import { lookById } from "../rules/looks.mjs";
import { playLibrary, playLibrarySounds, layersFor } from "./library.mjs";
import { handmade, splat, crescent, STEP_MS } from "./handmade.mjs";

const CHANNEL = `system.${ZERO_ID}`;
const textures = new Map();
const rand = (min, max) => min + Math.random() * (max - min);
const ADD = () => globalThis.PIXI?.BLEND_MODES?.NORMAL ?? 0; // tinta por cima de tinta: nada de luz somada

export { playSound };
export const clientOpacity = () => { try { return Math.min(1, Math.max(0.1, Number(game.settings.get(ZERO_ID, "animationOpacity") ?? 100) / 100)); } catch { return 1; } };
/** Aparência escolhida na atividade, para acompanhar a animação até cada cliente. */
export const lookOf = a => ({ preset: a.preset, color: a.color, color2: a.color2, sound: a.sound, style: a.style, element: a.element, count: a.count, scale: a.scale, opacity: a.opacity, asset: a.asset, assetMode: a.assetMode, custom: a.custom, scene: a.scene, sceneSound: a.sceneSound });
/** Predefinições que já desenham a própria forma da área e a própria quantidade. */
const selfShaped = new Set(), selfCounted = new Set(["missiles"]);
export const animationsEnabled = () => { try { return game.settings.get(ZERO_ID, "animations") !== false; } catch { return true; } };

/* ---------- texturas desenhadas por código ---------- */

function makeTexture(name) {
  const g = new PIXI.Graphics();
  if (name === "glow") { splat(g, 32, 32, 25, 0xffffff, 0.45, 13); splat(g, 30, 34, 15, 0xffffff, 0.75, 9); splat(g, 34, 30, 7, 0xffffff, 1, 7); }
  else if (name === "dot") splat(g, 8, 8, 6.5, 0xffffff, 1, 7);
  else if (name === "ring") { const c = { x: 64, y: 64 }; crescent(g, c, 58, 0.2, 2.5, 11, 0xffffff); crescent(g, c, 55, 2.3, 3.9, 7, 0xffffff); crescent(g, c, 60, 4.2, 6.1, 9, 0xffffff); }
  else if (name === "slash") { g.lineStyle(14, 0xffffff, 0.35); g.arc(0, 0, 70, -1.1, 1.1); g.lineStyle(7, 0xffffff, 0.9); g.arc(0, 0, 70, -1.0, 1.0); g.lineStyle(2, 0xffffff, 1); g.arc(0, 0, 70, -0.9, 0.9); }
  else if (name === "star") { g.beginFill(0xffffff, 1); g.drawPolygon([33, 1, 37, 25, 61, 29, 40, 37, 35, 62, 27, 39, 2, 34, 25, 27]); g.endFill(); }
  else if (name === "arrow") { g.lineStyle(2.4, 0xffffff, 1); g.moveTo(0, 8).lineTo(50, 8); g.lineStyle(0); g.beginFill(0xffffff, 1); g.moveTo(50, 3).lineTo(62, 8).lineTo(50, 13).closePath(); g.endFill(); g.lineStyle(1.6, 0xffffff, 0.9); g.moveTo(0, 8).lineTo(-6, 3).moveTo(0, 8).lineTo(-6, 13).moveTo(6, 8).lineTo(0, 3).moveTo(6, 8).lineTo(0, 13); }
  else if (name === "streak") { g.beginFill(0xffffff, 1); g.drawPolygon([0, 2.6, 24, 1.4, 42, 0.6, 58, 0, 64, 2.4, 60, 4.8, 40, 4.2, 20, 3.5]); g.endFill(); }
  const bounds = g.getLocalBounds();
  const texture = canvas.app.renderer.generateTexture(g, { region: new PIXI.Rectangle(Math.floor(bounds.x) - 2, Math.floor(bounds.y) - 2, Math.ceil(bounds.width) + 4, Math.ceil(bounds.height) + 4), resolution: 2 });
  g.destroy();
  return texture;
}
const texture = name => { if (!textures.get(name)?.baseTexture?.valid) textures.set(name, makeTexture(name)); return textures.get(name); };

/* ---------- peças ---------- */

function makeSprite(layer, name, { x = 0, y = 0, color = 0xffffff, scale = 1, alpha = 1, rotation = 0, anchorX = 0.5 } = {}) {
  const sprite = new PIXI.Sprite(texture(name));
  sprite.anchor.set(anchorX, 0.5); sprite.position.set(x, y); sprite.tint = color; sprite.scale.set(scale); sprite.alpha = alpha; sprite.rotation = rotation; sprite.blendMode = ADD();
  layer.addChild(sprite);
  return sprite;
}

/** Roda `update(t)` (t de 0 a 1) durante `ms`, em 12 desenhos por segundo, como animação feita quadro a quadro. */
function run(ms, update) {
  return new Promise(resolve => {
    let elapsed = 0, drawn = -1;
    const tick = () => {
      elapsed += canvas.app.ticker.deltaMS;
      const frame = Math.floor(elapsed / STEP_MS), done = elapsed >= Math.max(1, ms);
      if (frame === drawn && !done) return;
      drawn = frame;
      const t = done ? 1 : Math.min(1, frame * STEP_MS / Math.max(1, ms));
      let failed = false;
      try { update(t); } catch (error) { console.warn("Zero | Falha na animação.", error); failed = true; }
      if (done || failed) { canvas.app.ticker.remove(tick); resolve(); }
    };
    canvas.app.ticker.add(tick);
  });
}

/** Treme a tela por um instante (e devolve a posição exata no fim). */
async function shake(ms, amplitude) {
  const pivot = canvas.stage.pivot; let ox = 0, oy = 0;
  await run(ms, t => { const k = (1 - t) * amplitude, dx = rand(-k, k), dy = rand(-k, k); pivot.x += dx - ox; pivot.y += dy - oy; ox = dx; oy = dy; });
  pivot.x -= ox; pivot.y -= oy;
}

const ease = { out: t => 1 - (1 - t) ** 3, in: t => t * t };

/** Estouro de partículas em `at`. */
async function sparks(layer, at, { count = 14, color = 0xffffff, speed = 160, ms = 520, size = 0.5, gravity = 0 } = {}) {
  const list = Array.from({ length: count }, () => {
    const angle = rand(0, Math.PI * 2), v = rand(speed * 0.35, speed);
    return { sprite: makeSprite(layer, "dot", { x: at.x, y: at.y, color, scale: rand(size * 0.6, size) }), vx: Math.cos(angle) * v, vy: Math.sin(angle) * v };
  });
  let last = 0;
  await run(ms, t => {
    const dt = (t - last) * ms / 1000; last = t;
    for (const p of list) { p.sprite.x += p.vx * dt; p.sprite.y += p.vy * dt; p.vx *= 0.97; p.vy *= 0.97; p.sprite.alpha = 1 - ease.in(t); p.sprite.scale.set(p.sprite.scale.x * 0.995); }
  });
  list.forEach(p => p.sprite.destroy());
}

async function flash(layer, at, { color, size = 1.4, ms = 260 } = {}) {
  const sprite = makeSprite(layer, "glow", { x: at.x, y: at.y, color });
  await run(ms, t => { sprite.scale.set(size * (0.4 + ease.out(t))); sprite.alpha = 1 - t; });
  sprite.destroy();
}

async function ring(layer, at, { color, radius = 90, ms = 520, alpha = 0.9 } = {}) {
  const sprite = makeSprite(layer, "ring", { x: at.x, y: at.y, color });
  await run(ms, t => { sprite.scale.set(0.1 + (radius / 64) * ease.out(t)); sprite.alpha = alpha * (1 - t); });
  sprite.destroy();
}

/** Estouro de impacto: clarão, anel e faíscas (versão menor para golpes e tiros). */
function impact(layer, at, color, unit, big = false) {
  const jobs = [flash(layer, at, { color, size: big ? 2.2 : 1.2 }), sparks(layer, at, { count: big ? 26 : 12, color, speed: unit * (big ? 2.2 : 1.6) })];
  if (big) jobs.push(ring(layer, at, { color, radius: unit * 1.1 }));
  return Promise.all(jobs);
}

/** Voo de um projétil (com rastro) de `from` até `to`; `miss` passa um pouco além do alvo. */
async function fly(layer, from, to, { color, sprite = "glow", size = 0.7, speed = 1400, trail = true, streak = false, miss = false }) {
  const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy) || 1, angle = Math.atan2(dy, dx), reach = miss ? 1.35 : 1;
  const ms = Math.min(1100, Math.max(160, dist * reach / speed * 1000));
  const body = streak ? makeSprite(layer, "streak", { x: from.x, y: from.y, color, scale: size, rotation: angle, anchorX: 1 }) : makeSprite(layer, sprite, { x: from.x, y: from.y, color, scale: size });
  const puffs = []; let next = 0;
  await run(ms, t => {
    body.position.set(from.x + dx * reach * t, from.y + dy * reach * t);
    if (miss) body.alpha = 1 - ease.in(Math.max(0, (t - 0.7) / 0.3));
    if (trail && !streak && t >= next) { next = t + 0.04; puffs.push({ s: makeSprite(layer, "glow", { x: body.x, y: body.y, color, scale: size * 0.6, alpha: 0.6 }), born: t }); }
    for (const puff of puffs) { const age = (t - puff.born) / 0.25; puff.s.alpha = Math.max(0, 0.6 * (1 - age)); puff.s.scale.set(size * 0.6 * (1 - age * 0.6)); }
  });
  body.destroy(); puffs.forEach(puff => puff.s.destroy());
}

/* ---------- predefinições ---------- */

const PRESETS = {
  /**
   * Corte de lâmina (camadas como no tutorial «sword slash» de VFX): um crescente que varre o anel em volta do atacante, voltado para o alvo;
   * erosão em faixas de vento que vão se desfazendo; borda de ataque quase branca; faíscas que saem pela tangente; e, ao acertar, uma linha de
   * impacto fina e longa, tangente ao golpe. No crítico, o mesmo efeito em dourado.
   */
  async slash(layer, ctx) {
    const { from, to, unit } = ctx, crit = Boolean(ctx.crit), color = crit ? 0xffc23a : ctx.color, hot = crit ? 0xfff2b8 : 0xffffff;
    const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy) || 1, base = Math.atan2(dy, dx), side = Math.random() < 0.5 ? -1 : 1;
    const heavy = ctx.style === "heavy", quick = ctx.style === "quick", mult = heavy ? 1.35 : quick ? 0.75 : 1;
    const reach = Math.max(unit * 0.85, Math.min(dist * 0.95, unit * (quick ? 1.5 : 1.9))), spread = heavy ? 1.6 : quick ? 1.3 : 1.85, start = base - side * spread;
    const angleAt = u => start + side * spread * 2 * u, pointAt = (u, radius) => ({ x: from.x + Math.cos(angleAt(u)) * radius, y: from.y + Math.sin(angleAt(u)) * radius });
    const strands = Array.from({ length: 11 }, (_, i) => { const k = i / 10; return { r: reach * (0.8 + 0.3 * k + rand(-0.015, 0.015)), tail: rand(0.45, 0.85), w: unit * rand(0.03, 0.09) * (1 - Math.abs(k - 0.45) * 0.8), alpha: rand(0.6, 1), gaps: Array.from({ length: 6 }, () => ({ at: rand(0, 1), len: rand(0.05, 0.15) })) }; });
    const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
    const specks = []; let landed = false, impactAt = 0;
    const total = heavy ? 900 : quick ? 560 : 760, sweepEnd = heavy ? 0.68 : 0.6, tangent = { x: -Math.sin(base), y: Math.cos(base) };
    await run(total, t => {
      g.clear();
      const sweep = Math.min(1, t / sweepEnd), head = 1 - (1 - sweep) ** 2.2, erosion = Math.min(1, Math.max(0, (t - 0.38) / 0.62)), life = 1 - erosion ** 2 * 0.85;
      // corpo do corte: crescente largo que afina para a cauda
      const bodyTail = Math.max(0, head - 0.8) + erosion * Math.min(0.8, head), steps = 40;
      for (let i = 0; i < steps; i++) {
        const k0 = i / steps, k1 = (i + 1) / steps, u0 = bodyTail + (head - bodyTail) * k0, u1 = bodyTail + (head - bodyTail) * k1, a = pointAt(u0, reach * 0.97), b = pointAt(u1, reach * 0.97), taper = Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * k1)) ** 0.6;
        g.lineStyle({ width: unit * 0.34 * mult * taper * (1 - erosion * 0.5), color, alpha: 0.5 * k1 ** 0.8 * life, cap: PIXI.LINE_CAP.ROUND }).moveTo(a.x, a.y).lineTo(b.x, b.y);
      }
      // faixas de vento / erosão: filetes em raios diferentes com pedaços que somem
      for (const strand of strands) {
        const tailU = Math.max(0, head - strand.tail) + erosion * Math.min(0.75, head) * (0.6 + strand.tail * 0.5), n2 = 44;
        for (let j = 0; j < n2; j++) {
          const f0 = j / n2, f1 = (j + 1) / n2, gap = strand.gaps.some(hole => f0 >= hole.at && f0 <= hole.at + hole.len * (1 + erosion * 3));
          if (gap) continue;
          const u0 = tailU + (head - tailU) * f0, u1 = tailU + (head - tailU) * f1, a = pointAt(u0, strand.r), b = pointAt(u1, strand.r);
          g.lineStyle({ width: strand.w * (0.35 + f1), color: f1 > 0.88 ? hot : color, alpha: Math.min(1, strand.alpha * f1 ** 0.7 * life), cap: PIXI.LINE_CAP.ROUND }).moveTo(a.x, a.y).lineTo(b.x, b.y);
        }
      }
      // borda de ataque: quase branca, mais clara que o resto
      if (head > 0.02 && head < 1) {
        const a = pointAt(Math.max(0, head - 0.1), reach * 0.99), b = pointAt(head, reach * 0.99);
        g.lineStyle({ width: unit * 0.14, color, alpha: 0.5, cap: PIXI.LINE_CAP.ROUND }).moveTo(a.x, a.y).lineTo(b.x, b.y);
        g.lineStyle({ width: unit * 0.06, color: hot, alpha: 1, cap: PIXI.LINE_CAP.ROUND }).moveTo(a.x, a.y).lineTo(b.x, b.y);
        if (Math.random() < 0.8) { const at = pointAt(head, reach * rand(0.9, 1.1)), speed = unit * rand(1.4, 3.2), ang = angleAt(head) + side * Math.PI / 2; specks.push({ s: makeSprite(layer, "dot", { x: at.x, y: at.y, color: hot, scale: rand(0.15, 0.32) }), vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, born: t }); }
      }
      // faíscas pela tangente
      for (const speck of specks) { const age = (t - speck.born) / 0.3; speck.s.x += speck.vx * STEP_MS / 1000; speck.s.y += speck.vy * STEP_MS / 1000; speck.s.alpha = Math.max(0, 1 - age); }
      // o golpe passa pela direção do alvo: o acerto
      if (!landed && head >= 0.5) {
        landed = true; impactAt = t;
        if (ctx.hit) { ctx.onHit(); if (heavy) shake(260, unit * 0.035); sparks(layer, to, { count: crit ? 18 : 9, color, speed: unit * (crit ? 2 : 1.4), size: 0.35, ms: 450 }); flash(layer, to, { color, size: crit ? 1.6 : 1, ms: 220 }); }
      }
      // linha de impacto: uma linha fina e longa, tangente ao golpe, que aparece logo após o acerto
      if (landed && ctx.hit) {
        const age = (t - impactAt) / 0.2;
        if (age <= 1) {
          const len = unit * (crit ? 3.4 : 2.6) * Math.min(1, age * 5) / 2, fade = 1 - age ** 2;
          g.lineStyle({ width: unit * 0.09, color, alpha: 0.35 * fade, cap: PIXI.LINE_CAP.ROUND }).moveTo(to.x - tangent.x * len, to.y - tangent.y * len).lineTo(to.x + tangent.x * len, to.y + tangent.y * len);
          g.lineStyle({ width: Math.max(2, unit * 0.025), color: hot, alpha: fade, cap: PIXI.LINE_CAP.ROUND }).moveTo(to.x - tangent.x * len, to.y - tangent.y * len).lineTo(to.x + tangent.x * len, to.y + tangent.y * len);
        }
      }
    });
    g.destroy(); specks.forEach(speck => speck.s.destroy());
  },
  /** Flecha/virote: voa em arco, vira para onde anda e fica cravada no alvo por um instante (ou passa direto se errar). */
  async arrow(layer, ctx) {
    const { from, to, unit, color } = ctx;
    const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy) || 1, reach = ctx.hit ? 1 : 1.3;
    const ms = Math.min(1000, Math.max(220, dist * reach / 1300 * 1000));
    const shaft = makeSprite(layer, "arrow", { x: from.x, y: from.y, color: color === 0xffffff ? 0xe8d9b5 : color, scale: unit / 130, anchorX: 0.92 });
    const glints = []; let next = 0, prev = { x: from.x, y: from.y };
    await run(ms, t => {
      const x = from.x + dx * reach * t, y = from.y + dy * reach * t;
      shaft.rotation = Math.atan2(y - prev.y, x - prev.x) || shaft.rotation; prev = { x, y };
      shaft.position.set(x, y); shaft.scale.set(unit / 130 * (1 + 0.3 * Math.sin(Math.PI * Math.min(1, t * reach)))); // vista de cima: a «altura» da flecha aparece como tamanho
      if (!ctx.hit) shaft.alpha = 1 - ease.in(Math.max(0, (t - 0.75) / 0.25));
      if (t >= next) { next = t + 0.05; glints.push({ s: makeSprite(layer, "dot", { x, y, color: 0xffffff, scale: 0.18, alpha: 0.5 }), born: t }); }
      for (const glint of glints) { const age = (t - glint.born) / 0.2; glint.s.alpha = Math.max(0, 0.5 * (1 - age)); }
    });
    glints.forEach(glint => glint.s.destroy());
    if (ctx.hit) {
      ctx.onHit(); sparks(layer, to, { count: 6, color: 0xffe6a8, speed: unit * 0.9, size: 0.3, ms: 300 });
      await run(650, t => { shaft.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3; shaft.x = to.x + Math.sin(t * 40) * (1 - t) * 1.5; });
    }
    shaft.destroy();
  },
  /** Só som (efeitos sem imagem, como o Burburinho). */
  async none() {},
  async projectile(layer, ctx) { await fly(layer, ctx.from, ctx.to, { color: ctx.color, size: 0.45, speed: 1100, miss: !ctx.hit }); if (ctx.hit) { ctx.onHit(); await impact(layer, ctx.to, ctx.color, ctx.unit); } },
  async tracer(layer, ctx) {
    const origin = ctx.from; flash(layer, origin, { color: 0xffe6a8, size: 0.9, ms: 140 });
    await fly(layer, ctx.from, ctx.to, { color: ctx.color === 0xffffff ? 0xffe6a8 : ctx.color, size: 1.1, speed: 3200, streak: true, trail: false, miss: !ctx.hit });
    if (ctx.hit) { ctx.onHit(); await impact(layer, ctx.to, 0xffd27a, ctx.unit); }
  },
  async bolt(layer, ctx) { await fly(layer, ctx.from, ctx.to, { color: ctx.color, size: 0.9, speed: 900, miss: !ctx.hit }); if (ctx.hit) { ctx.onHit(); await impact(layer, ctx.to, ctx.color, ctx.unit, true); } },
  async beam(layer, ctx) {
    const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
    await run(520, t => {
      g.clear(); const width = (1 - Math.abs(t * 2 - 1)) * (ctx.unit * 0.16) + 2, jitter = rand(-1, 1) * ctx.unit * 0.02;
      g.lineStyle(width * 3, ctx.color, 0.25).moveTo(ctx.from.x, ctx.from.y).lineTo(ctx.to.x + jitter, ctx.to.y + jitter);
      g.lineStyle(width, ctx.color, 0.9).moveTo(ctx.from.x, ctx.from.y).lineTo(ctx.to.x, ctx.to.y);
      g.lineStyle(Math.max(1, width * 0.35), 0xffffff, 1).moveTo(ctx.from.x, ctx.from.y).lineTo(ctx.to.x, ctx.to.y);
    });
    g.destroy();
    if (ctx.hit) { ctx.onHit(); await impact(layer, ctx.to, ctx.color, ctx.unit, true); }
  },
  async burst(layer, ctx) { ctx.onHit(); await impact(layer, ctx.to, ctx.color, ctx.unit, true); },
  async nova(layer, ctx) { await Promise.all([ring(layer, ctx.from, { color: ctx.color, radius: ctx.unit * 2.6, ms: 700 }), ring(layer, ctx.from, { color: ctx.color, radius: ctx.unit * 1.6, ms: 520, alpha: 0.6 }), flash(layer, ctx.from, { color: ctx.color, size: 2, ms: 420 })]); },
  async pulse(layer, ctx) {
    const at = ctx.to;
    const motes = Array.from({ length: 10 }, () => ({ s: makeSprite(layer, "dot", { x: at.x, y: at.y, color: ctx.color, scale: rand(0.35, 0.7) }), a: rand(0, Math.PI * 2), v: rand(0.4, 1.0) * ctx.unit }));
    await Promise.all([ring(layer, at, { color: ctx.color, radius: ctx.unit * 0.9, ms: 650 }), run(850, t => { for (const m of motes) { m.s.position.set(at.x + Math.cos(m.a) * m.v * ease.out(t), at.y + Math.sin(m.a) * m.v * ease.out(t)); m.s.alpha = 1 - ease.in(t); } })]);
    motes.forEach(m => m.s.destroy());
  }
};
export const PRESET_IDS = Object.keys(PRESETS);

/** Como o «missed» do Sequencer: quando erra, o golpe ou projétil passa ao lado do alvo (desvio lateral de 0,5 a 0,9 casa). */
function missedAim(from, to, unit) {
  const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy) || 1, side = Math.random() < 0.5 ? -1 : 1, off = unit * rand(0.5, 0.9) * side;
  return { x: to.x - dy / dist * off, y: to.y + dx / dist * off };
}

/** Raio (em «unidades» de casa) que cada animação de área ocupa naturalmente; serve para encolhê-la até caber na área atingida. */
const AREA_NOMINAL = { burst: 1.6, nova: 2.6, shockwave: 2.4, iceburst: 2.0, firepillar: 1.9, fireball: 2.4, tar: 1.3, silence: 1.9, seal: 1.0, chains: 1.5, barrier: 0.9, trap: 1.25, necro: 1.3, wind: 1.4, arcane: 1.4, heal: 1.2, bless: 1.0, haste: 1.2, pulse: 1.0, acid: 1.2, "summon-circle": 2.0, "summon-earth": 2.0, "summon-fire": 2.0, "summon-shadow": 2.0, "summon-holy": 2.0, "summon-ice": 2.0 };
const HIT_SOUND = { slash: "slashHit", arrow: "arrowHit", shot: "shotHit", zap: "zapHit", thunder: "zapHit", fireball: "fireballHit", acid: "acidHit", necro: "necroHit", frostray: "frostHit", missile: "zapHit" };
const TRAVELLING = new Set(["slash", "arrow", "projectile", "tracer", "bolt", "beam", "lightning", "missiles", "fireball", "frostray", "acid", "sig-necro", "sig-venom"]);
/** Efeitos que sobem ou voam acima da área: não são recortados nela. */
const UNCLIPPED = new Set(["sig-pyre", "sig-necro", "sig-venom", "sig-hush", "false-hydra"]); // só estas têm «chegada» (som de impacto separado)

/** Texto flutuante sobre o alvo (ex.: «Errou!»). */
function floatingLabel(at, text) {
  try { canvas.interface.createScrollingText(at, text, { anchor: CONST.TEXT_ANCHOR_POINTS?.TOP ?? 1, direction: CONST.TEXT_ANCHOR_POINTS?.TOP ?? 1, fontSize: 30, fill: "#ffffff", stroke: "#1b1b1b", strokeThickness: 5, jitter: 0.2, duration: 2200 }); }
  catch (error) { console.warn("Zero | Não foi possível mostrar o texto flutuante.", error); }
}

/** Desenha a animação e toca o som neste cliente. `data`: { sceneId, preset, color, sound, from:{x,y}, to:{x,y}, hit, label } */
export async function playLocal(data) {
  if (!canvas?.ready || !canvas.app || data?.sceneId !== canvas.scene?.id) return;
  const sound = data.sound === undefined ? DEFAULT_SOUND[data.preset] : data.sound;
  const scene = data.sceneSound ? lookById(data.scene) : null; // compêndio: som do PSFX; sem o módulo, as camadas do sistema
  if (scene) playLibrarySounds(data, { grid: canvas.grid?.size ?? 100 }).then(done => { if (!done) for (const own of scene.own) playSound(own.key, { delay: own.delay }); });
  else if (sound && sound !== "none") playSound(sound);
  if (data.label) floatingLabel(data.to ?? data.from, data.label);
  if (!animationsEnabled()) return;
  // acervo pronto (Sequencer + JB2A), quando houver; senão, o desenho do sistema
  if (data.preset !== "none" || data.asset) {
    const opacity = Math.min(1, Math.max(0.05, Number(data.opacity) || 1)) * clientOpacity();
    if (layersFor(data).length && await playLibrary(data, { opacity, grid: canvas.grid?.size ?? 100 })) return;
  }
  const wave = Boolean(data.wave && data.geom && !selfShaped.has(data.preset) && PRESETS.wave);
  const play = wave ? PRESETS.wave : PRESETS[data.preset];
  if (!play || data.preset === "none") return;
  const layer = new PIXI.Container();
  layer.eventMode = "none"; layer.sortableChildren = false;
  const finish = handmade(layer, { opacity: Math.min(1, Math.max(0.05, Number(data.opacity) || 1)) * clientOpacity() });
  canvas.interface.addChild(layer);
  const hitSound = sound && sound !== "none" && TRAVELLING.has(data.preset) ? HIT_SOUND[sound] : null;
  const grid = canvas.grid?.size ?? 100, scale = Math.min(3, Math.max(0.25, Number(data.scale) || 1));
  let unit = grid * scale;
  const hit = data.hit !== false, target = data.to ?? data.from;
  // Efeito de área: nada passa do tamanho da área atingida (as medidas se reduzem ao que cabe e o resultado é recortado no formato da área)
  let area = data.geom ?? null;
  if (!area && data.area) area = zoneGeometry(data.area, target, grid); // invocações informam a área em casas
  if (area && AREA_NOMINAL[data.preset]) unit = Math.min(unit, Math.max(grid * 0.5, Math.min(area.w, area.h)) / 2 / AREA_NOMINAL[data.preset]);
  let clip = null;
  if (area && (wave || (selfShaped.has(data.preset) && !UNCLIPPED.has(data.preset)) || (AREA_NOMINAL[data.preset] && data.preset !== "fireball"))) { clip = new PIXI.Graphics(); clip.beginFill(0xffffff); shapePath(clip, area); clip.endFill(); canvas.interface.addChild(clip); layer.mask = clip; }
  const aim = hit || !TRAVELLING.has(data.preset) ? target : missedAim(data.from, target, unit);
  const color = data.color ?? 0xffffff, count = Math.min(24, Math.max(0, Math.trunc(Number(data.count) || 0)));
  const ctx = { preset: data.preset, from: data.from, to: aim, color, color2: data.color2 ?? null, count, scale, hit, crit: Boolean(data.crit), style: data.style ?? "", element: data.element ?? "", unit, areaGeom: area, onHit: () => hitSound && playSound(hitSound) };
  // quantidade escolhida nas animações que não contam sozinhas: repete o disparo, um pouco espalhado
  const copies = !wave && count > 1 && !selfCounted.has(data.preset) ? count : 1;
  try {
    await Promise.all(Array.from({ length: copies }, async (_, i) => {
      if (i) await new Promise(resolve => setTimeout(resolve, i * 110));
      const spread = copies > 1 ? unit * 0.3 : 0;
      await play(layer, { ...ctx, to: { x: ctx.to.x + rand(-spread, spread), y: ctx.to.y + rand(-spread, spread) } });
    }));
  }
  catch (error) { console.warn("Zero | Falha na animação.", error); }
  finally { finish.stop(); layer.destroy({ children: true }); clip?.destroy(); }
}

/** Mostra (e toca) para todos os clientes, neste inclusive. */
export function broadcast(data) {
  if (!data?.preset) return;
  game.socket.emit(CHANNEL, { type: "vfx", payload: data });
  playLocal(data);
}

export function registerAnimationSocket() {
  game.socket.on(CHANNEL, message => { if (message?.type === "vfx") playLocal(message.payload); });
}

/* ---------- ligação com as atividades ---------- */

const slugText = list => list.filter(Boolean).join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const tokenOf = actor => actor?.isToken ? actor.token?.object : actor?.getActiveTokens?.()[0];
const damageNames = activity => orderedEntries(activity?.damage?.parts).map(part => damageTypeName(part.type)).filter(Boolean);

/** Animação resolvida para uma atividade de um item (gravada no ataque pendente). */
export function animationFor(item, activity) {
  const firearm = Boolean(item.system?.magazine) || Object.values(item.system?.activities ?? {}).some(entry => entry?.type === "reload");
  const archery = /arco|besta|flecha|virote|disparo\s*(manual|mecanico)|bow|crossbow/.test(slugText([item.name, activity.attack?.spec, item.system?.ammo, ...(item.system?.tags ?? [])]));
  return resolveAnimation(activity, { kind: item.type, firearm: firearm && !archery, archery, damageTypeNames: damageNames(activity), weaponName: item.name });
}

/** Toca a animação de um ataque aplicado: de quem usou até o alvo (no próprio, só no lugar). */
export function playActivityAnimation({ animation, attacker, target, hit = true, crit = false }) {
  const from = tokenOf(attacker)?.center, to = tokenOf(target)?.center ?? from;
  if (!animation?.preset || !from || !to || !canvas.scene) return;
  broadcast({ sceneId: canvas.scene.id, ...lookOf(animation), from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, hit, ...(crit ? { crit: true } : {}), ...(hit ? {} : { label: "Errou!" }) });
}

/** Teste a partir da ficha do item: do token controlado até o alvo marcado (ou 4 casas à frente). */
export function previewAnimation(item, activityId) {
  const activity = item.system.activities?.[activityId], animation = activity && animationFor(item, activity);
  if (!animation) return ui.notifications.info("Esta atividade não tem animação.");
  const source = canvas.tokens?.controlled[0] ?? tokenOf(item.parent);
  if (!source) return ui.notifications.warn("Selecione um token para ver a animação (ou marque um alvo também).");
  const target = [...(game.user.targets ?? [])][0], size = canvas.grid?.size ?? 100;
  const from = source.center, to = target?.center ?? { x: from.x + size * 4, y: from.y };
  let geom = null;
  if (zoneDefined(activity)) {
    const zone = activity.zone, angle = Math.atan2(to.y - from.y, to.x - from.x), tokenRadius = source.w / 2;
    geom = zoneGeometry(zone, ["emanation", "cone", "line"].includes(zone.shape) ? from : to, size, { angle, tokenRadius });
  }
  const self = geom && ["emanation", "cone", "line"].includes(activity.zone.shape);
  playLocal({ sceneId: canvas.scene.id, ...lookOf(animation), from, to: activity.zone?.shape === "emanation" ? from : to, hit: true, ...(geom ? { geom, wave: self } : {}) });
}

/* ---------- peças compartilhadas (invocações e outros módulos do sistema) ---------- */
export const fx = { makeSprite, run, sparks, flash, ring, ease, rand, ADD, texture };
/** Registra uma animação nova (id → função(layer, ctx)). */
export function registerPreset(id, play, { shaped = false, counted = false } = {}) { PRESETS[id] = play; if (shaped) selfShaped.add(id); if (counted) selfCounted.add(id); }
