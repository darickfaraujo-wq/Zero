/**
 * Áreas que ficam em campo: uma Região do Foundry (o marcador de área, visível a todos, com o tamanho e a cor da atividade) mais um efeito
 * contínuo desenhado por cada cliente dentro dela (recortado ao formato da área). Dura em rodadas ou turnos do combate e some sozinha.
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { n } from "../util.mjs";
import { requestGM, registerSocketHandler } from "../socket/socket.mjs";
import { zoneGeometry, zoneStyleFor, zoneExpired, zonePersists, zoneDefined } from "../rules/zone.mjs";
import { fx, registerPreset, broadcast } from "./animations.mjs";

const { makeSprite, run, rand, ADD } = fx;
const pick = list => list[Math.floor(Math.random() * list.length)];
const hex = value => `#${(Number(value) & 0xffffff).toString(16).padStart(6, "0")}`;
const isActiveGM = () => game.users.activeGM?.id === game.user.id;

/* ---------- criação e expiração (mestre) ---------- */

const combatState = combat => combat ? { id: combat.id, round: combat.round ?? 0, turn: combat.turn ?? 0, turnCount: combat.turns?.length ?? 1 } : null;

registerSocketHandler("zone", async (data, user) => {
  const by = await fromUuid(data.byUuid);
  if (!by || !by.testUserPermission(user, "OWNER")) throw new Error("Você não controla quem criou a área.");
  const scene = game.scenes.get(data.sceneId);
  if (!scene) throw new Error("Cena não encontrada.");
  const grid = scene.grid.size, geom = zoneGeometry(data.zone, { x: data.x, y: data.y }, grid);
  const combat = game.combats.find(entry => entry.scene?.id === scene.id && entry.active) ?? null, state = combatState(combat);
  // Sem duração informada: em combate a área dura 1 rodada; fora de combate (ou com duração mas sem combate) ela fica até ser removida à mão, como uma forma.
  const duration = n(data.zone.duration) > 0 ? n(data.zone.duration) : (state ? 1 : 0);
  const shape = geom.shape === "circle" ? { type: "circle", x: geom.x, y: geom.y, radius: geom.r } : { type: "rectangle", x: Math.round(geom.x), y: Math.round(geom.y), width: Math.round(geom.w), height: Math.round(geom.h), rotation: 0 };
  const [region] = await scene.createEmbeddedDocuments("Region", [{
    name: data.name, color: hex(data.color), visibility: CONST.REGION_VISIBILITY?.ALWAYS ?? 2, shapes: [shape], behaviors: [], displayMeasurements: false,
    flags: { [ZERO_ID]: { zone: { style: data.style, color: data.color, geom, unit: duration > 0 ? data.zone.unit : "rounds", duration, combatId: state?.id ?? null, startRound: state?.round ?? 0, startAbs: state ? (Math.max(0, state.round - 1)) * state.turnCount + state.turn : 0, label: data.name, by: data.byUuid } } }
  }]);
  return { id: region?.id ?? null, inCombat: Boolean(state) };
});

async function purgeExpired(combat) {
  if (!isActiveGM() || !combat) return;
  const scene = combat.scene; if (!scene) return;
  const state = combatState(combat);
  for (const region of scene.regions) { const zone = region.flags?.[ZERO_ID]?.zone; if (zone && zoneExpired(zone, state)) await region.delete(); }
}

/* ---------- efeito contínuo (cada cliente) ---------- */

const STYLES = {
  fire: { tex: "glow", colors: [0xff5a1a, 0xff7a1a, 0xffa43a, 0xffd27a], size: [0.5, 1.1], life: [0.8, 1.5], rise: [0.5, 1.2], drift: 0.15, alpha: 0.85, density: 6, ground: 0xff5a1a, add: true },
  ice: { tex: "star", colors: [0xbfe9ff, 0xffffff, 0x7fd4ff], size: [0.12, 0.28], life: [1.2, 2.4], rise: [-0.05, 0.2], drift: 0.1, alpha: 0.95, density: 3, ground: 0x7fd4ff, add: true },
  acid: { tex: "ring", colors: [0x6bdc3b, 0xb6ff8a], size: [0.06, 0.16], life: [0.6, 1.2], rise: [0.1, 0.4], drift: 0.1, alpha: 0.9, density: 4, ground: 0x6bdc3b, add: true, grow: 2.2 },
  shadow: { tex: "glow", colors: [0x1a0b2b, 0x2b1247, 0x3b1d66], size: [0.6, 1.2], life: [1.4, 2.6], rise: [0.05, 0.3], drift: 0.2, alpha: 0.6, density: 2.5, ground: 0x2b1247, add: false },
  holy: { tex: "star", colors: [0xfff0b0, 0xffd96a, 0xffffff], size: [0.12, 0.3], life: [1.2, 2.4], rise: [0.25, 0.6], drift: 0.08, alpha: 0.95, density: 3, ground: 0xffd96a, add: true },
  nature: { tex: "dot", colors: [0x6bdc3b, 0x3f9a2a, 0x8a6a3a, 0xc8e86a], size: [0.3, 0.7], life: [1.5, 3], rise: [0.1, 0.35], drift: 0.2, alpha: 0.85, density: 3.5, ground: 0x3f9a2a, add: false },
  arcane: { tex: "star", colors: [0xb88cff, 0xffffff, 0x8fb8ff], size: [0.14, 0.3], life: [1, 2], rise: [0.1, 0.4], drift: 0.15, alpha: 0.95, density: 3, ground: 0xb88cff, add: true, runes: true },
  storm: { tex: "glow", colors: [0xfff04d, 0xbfe9ff], size: [0.2, 0.5], life: [0.25, 0.55], rise: [0, 0.1], drift: 0.6, alpha: 0.9, density: 2, ground: 0x5fd0ff, add: true, arcs: true }
};

function shapePath(g, geom) { if (geom.shape === "circle") g.drawCircle(geom.x, geom.y, geom.r); else g.drawRect(geom.x, geom.y, geom.w, geom.h); }
function randomPoint(geom) {
  if (geom.shape === "circle") { const a = rand(0, Math.PI * 2), d = Math.sqrt(Math.random()) * geom.r; return { x: geom.x + Math.cos(a) * d, y: geom.y + Math.sin(a) * d }; }
  return { x: geom.x + Math.random() * geom.w, y: geom.y + Math.random() * geom.h };
}

/** Efeito contínuo da área; devolve { stop() } (apaga aos poucos). */
function startZoneLoop(zone) {
  const style = STYLES[zone.style] ?? STYLES.arcane, geom = zone.geom, unit = canvas.grid.size;
  const layer = new PIXI.Container(); layer.eventMode = "none"; canvas.interface.addChild(layer);
  const mask = new PIXI.Graphics(); mask.beginFill(0xffffff); shapePath(mask, geom); mask.endFill(); layer.addChild(mask); layer.mask = mask; // nada passa dos limites da área
  const ground = new PIXI.Graphics(); layer.addChild(ground);
  const arcs = new PIXI.Graphics(); arcs.blendMode = ADD(); layer.addChild(arcs);
  const runes = new PIXI.Graphics(); runes.blendMode = ADD(); layer.addChild(runes);
  const squares = Math.max(1, (geom.shape === "circle" ? Math.PI * geom.r * geom.r : geom.w * geom.h) / (unit * unit)), count = Math.min(110, Math.max(12, Math.round(squares * style.density * 3)));
  const spawn = (age = Math.random()) => { // visto de cima: as partículas se afastam lentamente em qualquer direção (nada sobe) e cintilam no lugar
    const p = randomPoint(geom), s = makeSprite(layer, style.tex, { x: p.x, y: p.y, color: pick(style.colors), scale: 0.01, alpha: 0 }); if (!style.add) s.blendMode = 0;
    const angle = rand(0, Math.PI * 2), speed = Math.abs(rand(...style.rise)) + rand(0, style.drift);
    return { s, x: p.x, y: p.y, size: rand(...style.size), life: rand(...style.life), age, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, phase: rand(0, Math.PI * 2) };
  };
  const particles = Array.from({ length: count }, () => spawn());
  let time = 0, fade = 0, stopping = false, nextArc = 0;
  const tick = () => {
    const dt = canvas.app.ticker.deltaMS / 1000; time += dt;
    fade = stopping ? Math.max(0, fade - dt / 0.6) : Math.min(1, fade + dt / 0.8);
    if (stopping && fade <= 0) { canvas.app.ticker.remove(tick); layer.destroy({ children: true }); return; }
    ground.clear(); const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
    ground.beginFill(style.ground, (0.1 + 0.07 * pulse) * fade); shapePath(ground, geom); ground.endFill();
    ground.lineStyle(3, style.ground, 0.55 * fade); shapePath(ground, geom);
    for (const p of particles) {
      p.age += dt / p.life; if (p.age >= 1) Object.assign(p, spawn(0));
      p.x += p.vx * unit * dt; p.y += p.vy * unit * dt;
      const u = p.age, grow = style.grow ? 1 + u * style.grow : 1;
      p.s.position.set(p.x, p.y); p.s.scale.set(unit * 0.0155 * p.size * grow * (style.tex === "glow" ? 1.6 : 1) * (1 + 0.18 * Math.sin(time * 14 + p.phase))); p.s.alpha = style.alpha * Math.sin(Math.PI * Math.min(1, u)) * fade; p.s.rotation += dt * 0.6;
    }
    runes.clear();
    if (style.runes) { const r = Math.min(geom.shape === "circle" ? geom.r : Math.min(geom.w, geom.h) / 2, 9999) * 0.85, cx = geom.shape === "circle" ? geom.x : geom.cx, cy = geom.shape === "circle" ? geom.y : geom.cy; runes.lineStyle(2, style.ground, 0.55 * fade).drawCircle(cx, cy, r); for (let i = 0; i < 24; i++) { const a = time * 0.5 + i * Math.PI / 12; runes.moveTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9).lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } }
    arcs.clear();
    if (style.arcs && time > nextArc) { nextArc = time + rand(0.35, 0.9); zone._arc = { at: time, a: randomPoint(geom), b: randomPoint(geom), seed: Math.random() }; }
    if (style.arcs && zone._arc && time - zone._arc.at < 0.14) { const { a, b } = zone._arc, pts = [a]; for (let i = 1; i < 7; i++) { const u = i / 7; pts.push({ x: a.x + (b.x - a.x) * u + rand(-1, 1) * unit * 0.15, y: a.y + (b.y - a.y) * u + rand(-1, 1) * unit * 0.15 }); } pts.push(b); for (const [w, c, al] of [[unit * 0.1, 0x7fd4ff, 0.4], [unit * 0.03, 0xffffff, 1]]) { arcs.lineStyle(w, c, al * fade).moveTo(pts[0].x, pts[0].y); for (const q of pts.slice(1)) arcs.lineTo(q.x, q.y); } }
  };
  canvas.app.ticker.add(tick);
  return { stop() { stopping = true; } };
}

/* ---------- sincronização com as regiões da cena ---------- */

const live = new Map();
function sync() {
  if (!canvas?.ready || !canvas.scene) return;
  const regions = canvas.scene.regions.contents.filter(region => region.flags?.[ZERO_ID]?.zone), ids = new Set(regions.map(region => region.id));
  for (const [id, loop] of live) if (!ids.has(id)) { loop.stop(); live.delete(id); }
  for (const region of regions) if (!live.has(region.id)) live.set(region.id, startZoneLoop(foundry.utils.deepClone(region.flags[ZERO_ID].zone)));
}
const clearAll = () => { for (const loop of live.values()) loop.stop(); live.clear(); };

export function registerZoneHooks() {
  Hooks.on("canvasReady", () => { live.clear(); sync(); });
  Hooks.on("canvasTearDown", () => live.clear());
  Hooks.on("createRegion", region => { if (region.parent?.id === canvas.scene?.id) sync(); });
  Hooks.on("deleteRegion", region => { if (region.parent?.id === canvas.scene?.id) sync(); });
  Hooks.on("updateCombat", (combat, changes) => { if ("round" in changes || "turn" in changes) purgeExpired(combat); });
  Hooks.on("deleteCombat", async combat => { // fim do combate: as áreas ligadas a ele também terminam
    if (!isActiveGM()) return;
    for (const scene of game.scenes) for (const region of scene.regions) if (region.flags?.[ZERO_ID]?.zone?.combatId === combat.id) await region.delete();
  });
}

/** Remove (à mão) as áreas em campo da cena atual: mestre. */
export async function clearZones() {
  if (!game.user.isGM || !canvas?.scene) return 0;
  const regions = canvas.scene.regions.filter(region => region.flags?.[ZERO_ID]?.zone);
  for (const region of regions) await region.delete();
  return regions.length;
}

/* ---------- marcador rápido (área instantânea sem animação) ---------- */

registerPreset("marker", async (layer, ctx) => {
  const g = new PIXI.Graphics(); layer.addChild(g);
  const geom = ctx.areaGeom;
  if (!geom) return;
  await run(1600, t => { g.clear(); const a = Math.sin(Math.PI * Math.min(1, t * 1.05)); g.beginFill(ctx.color, 0.18 * a); shapePath(g, geom); g.endFill(); g.lineStyle(3, ctx.color, 0.85 * a); shapePath(g, geom); });
  g.destroy();
});

/* ---------- uso pela atividade ---------- */

/** Dados da área para a animação (casas). */
export const areaPayload = zone => ({ shape: zone.shape, width: n(zone.width), height: n(zone.height) || n(zone.width) });

/** Toca a animação no ponto (limitada ao tamanho da área) e, se durar, cria a área em campo. */
export async function startArea(actor, item, activity, point, animation) {
  const zone = activity.zone, area = areaPayload(zone), sceneId = canvas.scene.id;
  const visual = animation && animation.preset && animation.preset !== "none";
  const color = animation?.color ?? 0xffffff;
  if (visual || animation?.sound) broadcast({ sceneId, preset: animation.preset || "none", color, sound: animation.sound, from: point, to: point, hit: true, area });
  await requestGM("zone", { sceneId, x: point.x, y: point.y, zone: { shape: zone.shape, width: n(zone.width), height: n(zone.height), duration: n(zone.duration), unit: zone.unit || "rounds" }, style: zoneStyleFor(zone, animation?.preset), color, name: `${item.name}: ${activity.name}`, byUuid: actor.uuid });
}
export { zoneDefined, zonePersists, clearAll };
