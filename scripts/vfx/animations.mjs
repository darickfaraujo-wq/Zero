/**
 * Animações de ataque feitas só com PIXI (sem arquivos de imagem ou som): as texturas (brilho, ponto, anel, corte, rastro)
 * são desenhadas por código e cada predefinição (golpe, projétil, tiro, orbe, raio, explosão, onda, pulso) as combina.
 * Cada cliente desenha a animação; quem aplica o ataque avisa os outros pelo socket do sistema.
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { resolveAnimation } from "../rules/animation.mjs";
import { damageTypeName } from "../documents/damage-types.mjs";
import { orderedEntries } from "../data/activities.mjs";

const CHANNEL = `system.${ZERO_ID}`;
const textures = new Map();
const rand = (min, max) => min + Math.random() * (max - min);
const ADD = () => globalThis.PIXI?.BLEND_MODES?.ADD ?? 1;

export const animationsEnabled = () => { try { return game.settings.get(ZERO_ID, "animations") !== false; } catch { return true; } };

/* ---------- texturas desenhadas por código ---------- */

function makeTexture(name) {
  const g = new PIXI.Graphics();
  if (name === "glow") { for (let i = 32; i > 0; i--) { g.beginFill(0xffffff, 0.045); g.drawCircle(32, 32, i); g.endFill(); } }
  else if (name === "dot") { g.beginFill(0xffffff, 1); g.drawCircle(8, 8, 6); g.endFill(); g.beginFill(0xffffff, 0.35); g.drawCircle(8, 8, 8); g.endFill(); }
  else if (name === "ring") { g.lineStyle(5, 0xffffff, 1); g.drawCircle(64, 64, 58); g.lineStyle(10, 0xffffff, 0.25); g.drawCircle(64, 64, 58); }
  else if (name === "slash") { g.lineStyle(14, 0xffffff, 0.35); g.arc(0, 0, 70, -1.1, 1.1); g.lineStyle(7, 0xffffff, 0.9); g.arc(0, 0, 70, -1.0, 1.0); g.lineStyle(2, 0xffffff, 1); g.arc(0, 0, 70, -0.9, 0.9); }
  else if (name === "streak") { for (let i = 0; i < 64; i++) { g.beginFill(0xffffff, (i / 64) ** 1.6); g.drawRect(i, 0, 1, 5); g.endFill(); } }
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

/** Roda `update(t)` (t de 0 a 1) a cada quadro durante `ms`. */
function run(ms, update) {
  return new Promise(resolve => {
    let elapsed = 0;
    const tick = () => {
      elapsed += canvas.app.ticker.deltaMS;
      const t = Math.min(1, elapsed / Math.max(1, ms));
      try { update(t); } catch (error) { console.warn("Zero | Falha na animação.", error); elapsed = ms; }
      if (t >= 1) { canvas.app.ticker.remove(tick); resolve(); }
    };
    canvas.app.ticker.add(tick);
  });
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
    for (const p of list) { p.sprite.x += p.vx * dt; p.sprite.y += p.vy * dt + gravity * t * dt * 60; p.vx *= 0.97; p.vy *= 0.97; p.sprite.alpha = 1 - ease.in(t); p.sprite.scale.set(p.sprite.scale.x * 0.995); }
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
  async slash(layer, { from, to, color, unit, hit }) {
    const angle = Math.atan2(to.y - from.y, to.x - from.x) || 0;
    const blade = makeSprite(layer, "slash", { x: to.x, y: to.y, color, scale: unit / 90, rotation: angle - 0.9, anchorX: 0.5 });
    const sweep = run(260, t => { blade.rotation = angle - 0.9 + 1.8 * ease.out(t); blade.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3; blade.scale.set((unit / 90) * (0.8 + 0.4 * t)); });
    await sweep; blade.destroy();
    if (hit) await impact(layer, to, color, unit);
  },
  async projectile(layer, ctx) { await fly(layer, ctx.from, ctx.to, { color: ctx.color, size: 0.45, speed: 1100, miss: !ctx.hit }); if (ctx.hit) await impact(layer, ctx.to, ctx.color, ctx.unit); },
  async tracer(layer, ctx) {
    const origin = ctx.from; flash(layer, origin, { color: 0xffe6a8, size: 0.9, ms: 140 });
    await fly(layer, ctx.from, ctx.to, { color: ctx.color === 0xffffff ? 0xffe6a8 : ctx.color, size: 1.1, speed: 3200, streak: true, trail: false, miss: !ctx.hit });
    if (ctx.hit) await impact(layer, ctx.to, 0xffd27a, ctx.unit);
  },
  async bolt(layer, ctx) { await fly(layer, ctx.from, ctx.to, { color: ctx.color, size: 0.9, speed: 900, miss: !ctx.hit }); if (ctx.hit) await impact(layer, ctx.to, ctx.color, ctx.unit, true); },
  async beam(layer, ctx) {
    const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
    await run(520, t => {
      g.clear(); const width = (1 - Math.abs(t * 2 - 1)) * (ctx.unit * 0.16) + 2, jitter = rand(-1, 1) * ctx.unit * 0.02;
      g.lineStyle(width * 3, ctx.color, 0.25).moveTo(ctx.from.x, ctx.from.y).lineTo(ctx.to.x + jitter, ctx.to.y + jitter);
      g.lineStyle(width, ctx.color, 0.9).moveTo(ctx.from.x, ctx.from.y).lineTo(ctx.to.x, ctx.to.y);
      g.lineStyle(Math.max(1, width * 0.35), 0xffffff, 1).moveTo(ctx.from.x, ctx.from.y).lineTo(ctx.to.x, ctx.to.y);
    });
    g.destroy();
    if (ctx.hit) await impact(layer, ctx.to, ctx.color, ctx.unit, true);
  },
  async burst(layer, ctx) { await impact(layer, ctx.to, ctx.color, ctx.unit, true); },
  async nova(layer, ctx) { await Promise.all([ring(layer, ctx.from, { color: ctx.color, radius: ctx.unit * 2.6, ms: 700 }), ring(layer, ctx.from, { color: ctx.color, radius: ctx.unit * 1.6, ms: 520, alpha: 0.6 }), flash(layer, ctx.from, { color: ctx.color, size: 2, ms: 420 })]); },
  async pulse(layer, ctx) {
    const at = ctx.to;
    const motes = Array.from({ length: 10 }, () => ({ s: makeSprite(layer, "dot", { x: at.x + rand(-0.4, 0.4) * ctx.unit, y: at.y + rand(0, 0.4) * ctx.unit, color: ctx.color, scale: rand(0.35, 0.7) }), v: rand(40, 110) }));
    await Promise.all([ring(layer, at, { color: ctx.color, radius: ctx.unit * 0.9, ms: 650 }), run(850, t => { for (const m of motes) { m.s.y -= m.v * (canvas.app.ticker.deltaMS / 1000); m.s.alpha = 1 - ease.in(t); } })]);
    motes.forEach(m => m.s.destroy());
  }
};
export const PRESET_IDS = Object.keys(PRESETS);

/** Desenha a animação neste cliente. `data`: { sceneId, preset, color, from:{x,y}, to:{x,y}, hit } */
export async function playLocal(data) {
  if (!animationsEnabled() || !canvas?.ready || !canvas.app || data?.sceneId !== canvas.scene?.id) return;
  const play = PRESETS[data.preset];
  if (!play) return;
  const layer = new PIXI.Container();
  layer.eventMode = "none"; layer.sortableChildren = false;
  canvas.interface.addChild(layer);
  try { await play(layer, { from: data.from, to: data.to ?? data.from, color: data.color ?? 0xffffff, hit: data.hit !== false, unit: canvas.grid?.size ?? 100 }); }
  catch (error) { console.warn("Zero | Falha na animação.", error); }
  finally { layer.destroy({ children: true }); }
}

/** Mostra para todos os clientes (e neste). */
export function broadcast(data) {
  if (!animationsEnabled() || !data?.preset) return;
  game.socket.emit(CHANNEL, { type: "vfx", payload: data });
  playLocal(data);
}

export function registerAnimationSocket() {
  game.socket.on(CHANNEL, message => { if (message?.type === "vfx") playLocal(message.payload); });
}

/* ---------- ligação com as atividades ---------- */

const tokenOf = actor => actor?.isToken ? actor.token?.object : actor?.getActiveTokens?.()[0];
const damageNames = activity => orderedEntries(activity?.damage?.parts).map(part => damageTypeName(part.type)).filter(Boolean);

/** Animação resolvida para uma atividade de um item (gravada no ataque pendente). */
export function animationFor(item, activity) {
  const firearm = Boolean(item.system?.magazine) || Object.values(item.system?.activities ?? {}).some(entry => entry?.type === "reload");
  return resolveAnimation(activity, { kind: item.type, firearm, damageTypeNames: damageNames(activity) });
}

/** Toca a animação de um ataque aplicado: de quem usou até o alvo (no próprio, só no lugar). */
export function playActivityAnimation({ animation, attacker, target, hit = true }) {
  const from = tokenOf(attacker)?.center, to = tokenOf(target)?.center ?? from;
  if (!animation?.preset || !from || !to || !canvas.scene) return;
  broadcast({ sceneId: canvas.scene.id, preset: animation.preset, color: animation.color, from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, hit });
}

/** Teste a partir da ficha do item: do token controlado até o alvo marcado (ou 4 casas à frente). */
export function previewAnimation(item, activityId) {
  const activity = item.system.activities?.[activityId], animation = activity && animationFor(item, activity);
  if (!animation) return ui.notifications.info("Esta atividade não tem animação.");
  const source = canvas.tokens?.controlled[0] ?? tokenOf(item.parent);
  if (!source) return ui.notifications.warn("Selecione um token para ver a animação (ou marque um alvo também).");
  const target = [...(game.user.targets ?? [])][0], size = canvas.grid?.size ?? 100;
  const from = source.center, to = target?.center ?? { x: from.x + size * 4, y: from.y };
  playLocal({ sceneId: canvas.scene.id, preset: animation.preset, color: animation.color, from, to, hit: true });
}
