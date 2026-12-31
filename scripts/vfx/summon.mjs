/**
 * Invocações: animação e som de aparição (portal, terra, fogo, sombras, luz, gelo), o token da criatura e, opcionalmente, um efeito
 * que fica no chão (cratera, chão queimado, círculo arcano…) como um ladrilho da cena.
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { esc, n } from "../util.mjs";
import { chat } from "../chat/chat.mjs";
import { requestGM, registerSocketHandler } from "../socket/socket.mjs";
import { SUMMON_STYLES, summonOffsets, summonColor, summonSound, decalSource } from "../rules/summon.mjs";
import { sizeSquares } from "../rules/size.mjs";
import { fx, registerPreset, broadcast } from "./animations.mjs";
import { pickLocation, withSheetMinimized } from "./placement.mjs";

const { makeSprite, run, sparks, flash, ring, ease, rand, ADD } = fx;
const pick = list => list[Math.floor(Math.random() * list.length)];
const warn = message => { ui.notifications.warn(message); return null; };

/* ---------- animações de aparição ---------- */

/** Treme a tela por um instante (e devolve a posição exata no fim). */
async function shake(ms, amplitude) {
  const pivot = canvas.stage.pivot; let ox = 0, oy = 0;
  await run(ms, t => { const k = (1 - t) * amplitude, dx = rand(-k, k), dy = rand(-k, k); pivot.x += dx - ox; pivot.y += dy - oy; ox = dx; oy = dy; });
  pivot.x -= ox; pivot.y -= oy;
}

registerPreset("summon-circle", async (layer, ctx) => {
  const at = ctx.to, { color, unit } = ctx, R = unit * 1.15;
  const g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const glow = makeSprite(layer, "glow", { x: at.x, y: at.y, color, scale: 0.1, alpha: 0 });
  let burst = false;
  await run(2100, t => {
    const grow = ease.out(Math.min(1, t / 0.42)), fade = t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1, spin = t * 6;
    g.clear();
    g.lineStyle(4, color, 0.95 * fade).arc(at.x, at.y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * grow);
    g.lineStyle(2, color, 0.75 * fade).drawCircle(at.x, at.y, R * 0.82 * grow);
    for (let i = 0; i < 18; i++) { const a = spin + i * Math.PI / 9; g.lineStyle(2.2, color, 0.8 * fade).moveTo(at.x + Math.cos(a) * R * 0.86 * grow, at.y + Math.sin(a) * R * 0.86 * grow).lineTo(at.x + Math.cos(a) * R * 0.98 * grow, at.y + Math.sin(a) * R * 0.98 * grow); }
    for (let k = 0; k < 2; k++) { g.lineStyle(2, color, 0.7 * fade); for (let i = 0; i <= 3; i++) { const a = -spin * 0.6 + k * Math.PI / 3 + i * Math.PI * 2 / 3, x = at.x + Math.cos(a) * R * 0.62 * grow, y = at.y + Math.sin(a) * R * 0.62 * grow; i ? g.lineTo(x, y) : g.moveTo(x, y); } }
    // visto de cima: a luz que se abre aparece como raios que saem do centro e um disco brilhante
    const open = ease.out(Math.max(0, Math.min(1, (t - 0.4) / 0.35)));
    for (let i = 0; i < 16; i++) { const a = -spin * 0.3 + i * Math.PI / 8; g.lineStyle(3, 0xffffff, 0.6 * open * fade).moveTo(at.x + Math.cos(a) * R * 0.15, at.y + Math.sin(a) * R * 0.15).lineTo(at.x + Math.cos(a) * R * (0.3 + 0.65 * open), at.y + Math.sin(a) * R * (0.3 + 0.65 * open)); }
    glow.scale.set(R / 32 * grow * 1.25 * (1 + 0.25 * open)); glow.alpha = (0.5 * grow + 0.3 * open) * fade;
    if (!burst && t > 0.74) { burst = true; flash(layer, at, { color: 0xffffff, size: 2.4, ms: 420 }); sparks(layer, at, { count: 30, color, speed: unit * 2.2, ms: 900 }); ring(layer, at, { color, radius: unit * 2, ms: 700 }); }
  });
  g.destroy(); glow.destroy();
});

registerPreset("summon-earth", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); layer.addChild(g);
  const cracks = Array.from({ length: 10 }, (_, i) => { let angle = i * Math.PI * 2 / 10 + rand(-0.25, 0.25), x = at.x, y = at.y; const pts = [{ x, y }]; for (let k = 0; k < 6; k++) { angle += rand(-0.4, 0.4); x += Math.cos(angle) * unit * 0.24; y += Math.sin(angle) * unit * 0.24; pts.push({ x, y }); } return pts; });
  const debris = Array.from({ length: 22 }, () => ({ s: makeSprite(layer, "dot", { x: at.x, y: at.y, color: pick([0x4a3a28, 0x5e4a33, 0x2c2118, 0x7a6247]), scale: rand(0.5, 1.2), alpha: 0 }), a: rand(0, Math.PI * 2), d: unit * rand(0.6, 1.8), born: rand(0.36, 0.5) }));
  const dust = makeSprite(layer, "ring", { x: at.x, y: at.y, color: 0xb89a70, scale: 0.1, alpha: 0 });
  const puffs = Array.from({ length: 12 }, () => ({ s: makeSprite(layer, "glow", { x: at.x, y: at.y, color: 0x9a8160, scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), d: rand(0.3, 1) }));
  shake(1000, unit * 0.035); let boom = false;
  await run(2100, t => {
    g.clear();
    const progress = ease.out(Math.min(1, t / 0.4)), fade = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;
    for (const line of cracks) { const steps = progress * (line.length - 1); g.lineStyle(unit * 0.055, 0x120c07, 0.95 * fade).moveTo(line[0].x, line[0].y); for (let i = 1; i <= Math.floor(steps); i++) g.lineTo(line[i].x, line[i].y); const frac = steps % 1, i = Math.floor(steps); if (i < line.length - 1 && frac) g.lineTo(line[i].x + (line[i + 1].x - line[i].x) * frac, line[i].y + (line[i + 1].y - line[i].y) * frac); }
    if (!boom && t > 0.4) { boom = true; sparks(layer, at, { count: 14, color: 0xcdb48a, speed: unit * 1.6, size: 0.45, ms: 700 }); }
    for (const d of debris) { if (t < d.born) continue; const u = (t - d.born) / 0.55, e = ease.out(Math.min(1, u)); d.s.position.set(at.x + Math.cos(d.a) * d.d * e, at.y + Math.sin(d.a) * d.d * e); d.s.scale.set(0.5 + 0.7 * Math.sin(Math.PI * Math.min(1, u))); d.s.alpha = u > 1 ? Math.max(0, 1 - (u - 1) * 2.2) : 1; d.s.rotation = u * 6; }
    const wave = Math.max(0, (t - 0.4) / 0.5); dust.scale.set(0.1 + unit * 1.9 / 64 * ease.out(wave)); dust.alpha = 0.55 * (1 - wave) * (t > 0.4 ? 1 : 0);
    for (const p of puffs) { if (t < 0.4) continue; const u = Math.min(1, (t - 0.4) / 0.6); p.s.position.set(at.x + Math.cos(p.a) * unit * 1.1 * p.d * u, at.y + Math.sin(p.a) * unit * 1.1 * p.d * u); p.s.scale.set(unit * 0.017 * (0.4 + u)); p.s.alpha = 0.4 * (1 - u); }
  });
  g.destroy(); debris.forEach(d => d.s.destroy()); dust.destroy(); puffs.forEach(p => p.s.destroy());
});

registerPreset("summon-fire", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const flames = Array.from({ length: 46 }, () => ({ s: makeSprite(layer, "glow", { x: at.x, y: at.y, color: pick([0xff5a1a, 0xff7a1a, 0xffa43a, 0xffd27a]), scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), d: unit * rand(0.3, 1.5), born: rand(0, 0.5), size: rand(0.5, 1.1) }));
  const core = makeSprite(layer, "glow", { x: at.x, y: at.y, color: 0xff6a1a, scale: 0.1, alpha: 0 });
  let blast = false;
  await run(1900, t => {
    g.clear(); const open = ease.out(Math.min(1, t / 0.5)), fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
    g.lineStyle({ width: unit * 0.16, color: 0xff5a1a, alpha: 0.6 * fade }).drawCircle(at.x, at.y, unit * 1.3 * open); g.lineStyle({ width: unit * 0.05, color: 0xffd27a, alpha: 0.9 * fade }).drawCircle(at.x, at.y, unit * 1.3 * open);
    for (const f of flames) { const u = Math.min(1, Math.max(0, (t - f.born) / 0.55)); if (u <= 0) continue; const p = { x: at.x + Math.cos(f.a + u * 0.7) * f.d * (0.3 + 0.7 * ease.out(u)), y: at.y + Math.sin(f.a + u * 0.7) * f.d * (0.3 + 0.7 * ease.out(u)) }; f.s.position.set(p.x, p.y); f.s.scale.set(unit * 0.02 * f.size * (1 - u * 0.5)); f.s.alpha = Math.sin(Math.PI * u) * 0.9; }
    const k = Math.sin(Math.PI * Math.min(1, t / 0.9)); core.scale.set(unit * 0.05 * k + 0.1); core.alpha = 0.8 * k;
    if (!blast && t > 0.28) { blast = true; flash(layer, at, { color: 0xffb040, size: 2.6, ms: 380 }); sparks(layer, at, { count: 26, color: 0xffa43a, speed: unit * 2, size: 0.4, ms: 1000 }); }
  });
  g.destroy(); core.destroy(); flames.forEach(f => f.s.destroy());
});

registerPreset("summon-shadow", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx;
  const wisps = Array.from({ length: 30 }, (_, i) => ({ s: makeSprite(layer, "glow", { x: at.x, y: at.y, color: pick([0x1a0b2b, 0x2b1247, 0x3b1d66, 0x0a0410]), scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), r: unit * rand(1.1, 1.8), turns: rand(1.2, 2.2) * (i % 2 ? 1 : -1), born: rand(0, 0.3) }));
  const aura = makeSprite(layer, "glow", { x: at.x, y: at.y, color: 0x7a4ab0, scale: 0.1, alpha: 0 });
  let end = false;
  await run(2000, t => {
    for (const w of wisps) { const u = Math.min(1, Math.max(0, (t - w.born) / 0.65)); if (u <= 0) continue; const e = ease.out(u), a = w.a + e * w.turns * Math.PI, r = w.r * (1 - e * 0.85); w.s.blendMode = 0; w.s.position.set(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r); w.s.scale.set(unit * 0.03 * (1 - e * 0.4)); w.s.alpha = 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.1)); }
    const k = Math.sin(Math.PI * Math.min(1, t / 0.95)); aura.scale.set(unit * 0.035 * k + 0.1); aura.alpha = 0.7 * k;
    if (!end && t > 0.62) { end = true; ring(layer, at, { color: 0x9b6ad8, radius: unit * 1.7, ms: 700 }); sparks(layer, at, { count: 16, color: 0x9b6ad8, speed: unit * 1.2, size: 0.4, ms: 900 }); }
  });
  wisps.forEach(w => w.s.destroy()); aura.destroy();
});

registerPreset("summon-holy", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const halo = makeSprite(layer, "glow", { x: at.x, y: at.y, color: 0xffe9a8, scale: 0.1, alpha: 0 });
  const motes = Array.from({ length: 22 }, () => ({ s: makeSprite(layer, "star", { x: at.x, y: at.y, color: 0xfff0b0, scale: rand(0.15, 0.35), alpha: 0 }), a: rand(0, Math.PI * 2), d: rand(0.3, 1.2) * unit, born: rand(0.25, 0.6) }));
  let hit = false;
  await run(2000, t => {
    g.clear(); const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1, close = ease.out(Math.min(1, t / 0.28)); // anéis que se fecham sobre o centro e raios de luz
    for (let i = 0; i < 3; i++) { const u = Math.min(1, t / 0.28 + i * 0.12); g.lineStyle({ width: 3 - i * 0.6, color: i ? 0xffd96a : 0xffffff, alpha: 0.8 * fade }).drawCircle(at.x, at.y, unit * (2 - 1.3 * ease.out(u) + i * 0.15)); }
    for (let i = 0; i < 18; i++) { const a = t * 1.5 + i * Math.PI / 9; g.lineStyle({ width: 3, color: 0xfff4c2, alpha: 0.55 * close * fade }).moveTo(at.x + Math.cos(a) * unit * 0.25, at.y + Math.sin(a) * unit * 0.25).lineTo(at.x + Math.cos(a) * unit * (0.5 + 0.8 * close), at.y + Math.sin(a) * unit * (0.5 + 0.8 * close)); }
    halo.scale.set(unit * 0.04 * Math.min(1, t / 0.35) + 0.1); halo.alpha = 0.6 * Math.min(1, t / 0.3) * fade;
    for (const m of motes) { const u = (t - m.born) / 0.6; if (u <= 0) continue; const e = ease.out(Math.min(1, u)); m.s.position.set(at.x + Math.cos(m.a + u) * m.d * e, at.y + Math.sin(m.a + u) * m.d * e); m.s.rotation = u * 3; m.s.alpha = u > 1 ? 0 : Math.sin(Math.PI * u); }
    if (!hit && t > 0.28) { hit = true; flash(layer, at, { color: 0xffffff, size: 2.4, ms: 450 }); ring(layer, at, { color: 0xffd96a, radius: unit * 2.1, ms: 800 }); ring(layer, at, { color: 0xffffff, radius: unit * 1.3, ms: 600, alpha: 0.6 }); }
  });
  g.destroy(); halo.destroy(); motes.forEach(m => m.s.destroy());
});

registerPreset("summon-ice", async (layer, ctx) => {
  const at = ctx.to, { unit } = ctx, g = new PIXI.Graphics(); g.blendMode = ADD(); layer.addChild(g);
  const mist = Array.from({ length: 14 }, () => ({ s: makeSprite(layer, "glow", { x: at.x, y: at.y, color: 0xcdefff, scale: 0.01, alpha: 0 }), a: rand(0, Math.PI * 2), d: rand(0.3, 1) }));
  let shatter = false;
  await run(2000, t => {
    g.clear(); const grow = ease.out(Math.min(1, t / 0.4)), fade = t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1;
    for (let i = 0; i < 6; i++) { // floco de neve visto de cima
      const a = t * 0.4 + i * Math.PI / 3, tip = { x: at.x + Math.cos(a) * unit * 1.3 * grow, y: at.y + Math.sin(a) * unit * 1.3 * grow };
      g.lineStyle({ width: 2.4, color: 0xffffff, alpha: 0.95 * fade }).moveTo(at.x, at.y).lineTo(tip.x, tip.y);
      for (const k of [0.45, 0.72]) { const base = { x: at.x + Math.cos(a) * unit * 1.3 * grow * k, y: at.y + Math.sin(a) * unit * 1.3 * grow * k }; for (const sd of [-1, 1]) g.lineStyle({ width: 2, color: 0xbfe9ff, alpha: 0.85 * fade }).moveTo(base.x, base.y).lineTo(base.x + Math.cos(a + sd * 0.9) * unit * 0.3 * (1.2 - k), base.y + Math.sin(a + sd * 0.9) * unit * 0.3 * (1.2 - k)); }
    }
    g.lineStyle({ width: 2, color: 0xffffff, alpha: 0.8 * fade }).drawCircle(at.x, at.y, unit * 0.55 * grow);
    for (const m of mist) { if (t < 0.35) continue; const u = Math.min(1, (t - 0.35) / 0.65); m.s.position.set(at.x + Math.cos(m.a) * unit * 1.2 * m.d * u, at.y + Math.sin(m.a) * unit * 1.2 * m.d * u); m.s.scale.set(unit * 0.02 * (0.5 + u)); m.s.alpha = 0.35 * (1 - u); }
    if (!shatter && t > 0.38) { shatter = true; flash(layer, at, { color: 0xbfe9ff, size: 2.2, ms: 400 }); ring(layer, at, { color: 0xbfe9ff, radius: unit * 1.9, ms: 700 }); sparks(layer, at, { count: 26, color: 0xeaf8ff, speed: unit * 2.1, size: 0.35, ms: 900 }); }
  });
  g.destroy(); mist.forEach(m => m.s.destroy());
});

/* ---------- criação no mapa (mestre) ---------- */

const reveal = (tokens, ms) => setTimeout(() => tokens.forEach(token => token.update({ alpha: token.flags?.[ZERO_ID]?.summonAlpha ?? 1 }).catch(() => {})), ms);

/** Cria os tokens e o efeito no chão; só o mestre executa (jogadores pedem por socket). */
registerSocketHandler("summon", async (data, user) => {
  if (!user.isGM) { // jogadores só invocam pelas próprias atividades; o mestre pode invocar sem personagem (ferramenta do mestre)
    const by = await fromUuid(data.byUuid);
    if (!by || !by.testUserPermission(user, "OWNER")) throw new Error("Você não controla quem está invocando.");
  }
  return performSummon(data);
});

/** Casas que a criatura ocupa: o Tamanho da ficha (padrão Médio); fichas sem esse campo usam o token protótipo. */
export function creatureSquares(actor) {
  if (actor?.system?.size) return sizeSquares(actor.system.size);
  return Math.max(n(actor?.prototypeToken?.width, 1), n(actor?.prototypeToken?.height, 1));
}

/** Cria as criaturas (do tamanho da ficha) e, se pedido, o efeito no chão embaixo de cada uma: usada pelas atividades «Invocar» e pela ferramenta do mestre. */
export async function performSummon(data) {
  const { actorUuid, sceneId, x, y, count, style, disposition, keep, sound, byUuid, label } = data;
  const scene = game.scenes.get(sceneId);
  if (!scene) throw new Error("Cena não encontrada.");
  let source = await fromUuid(actorUuid);
  if (!source) throw new Error("A criatura a invocar não existe mais.");
  if (source.pack) source = await game.actors.importFromCompendium(game.packs.get(source.pack), source.id); // a ficha precisa existir no mundo
  const grid = scene.grid.size, squares = creatureSquares(source), offsets = summonOffsets(count), step = Math.max(1, squares), centers = [], datas = [];
  for (const [dx, dy] of offsets) {
    const doc = await source.getTokenDocument({ hidden: false });
    const token = doc.toObject();
    delete token._id;
    const cx = x + dx * step * grid, cy = y + dy * step * grid;
    centers.push({ x: cx, y: cy });
    Object.assign(token, { width: squares, height: squares, x: Math.round(cx - squares * grid / 2), y: Math.round(cy - squares * grid / 2), alpha: 0, flags: { ...(token.flags ?? {}), [ZERO_ID]: { summonedBy: byUuid, summonAlpha: n(doc.alpha, 1) || 1 } } });
    if (disposition !== "" && disposition !== undefined && disposition !== null) token.disposition = Number(disposition);
    datas.push(token);
  }
  const created = await scene.createEmbeddedDocuments("Token", datas);
  // a animação não passa muito do espaço das criaturas: um círculo que cobre todas elas com uma pequena folga
  const extent = Math.max(...offsets.map(([dx, dy]) => Math.hypot(dx, dy) * step)), diameter = (2 * extent + squares) * 1.25 + 0.5;
  broadcast({ sceneId, preset: `summon-${style}`, color: summonColor(style), sound: sound === undefined || sound === "" ? summonSound(style) : sound, from: { x, y }, to: { x, y }, hit: true, area: { shape: "circle", width: diameter } });
  reveal(created, 1000);
  if (keep?.enabled) setTimeout(() => centers.forEach(center => leaveDecal(scene, { center, squares, style, keep, byUuid }).catch(error => console.warn("Zero | Não foi possível deixar o efeito no chão.", error))), 750);
  return { names: created.map(token => token.name), label };
}

/** Ladrilho com a imagem do efeito (cratera, chão queimado…) EXATAMENTE embaixo da criatura, só um pouco maior que ela; aparece aos poucos e fica na cena. */
async function leaveDecal(scene, { center, squares, style, keep, byUuid }) {
  const factor = Math.min(1.6, Math.max(0.8, n(keep.scale, 1.3))), size = squares * factor * scene.grid.size;
  const [tile] = await scene.createEmbeddedDocuments("Tile", [{
    texture: { src: decalSource({ decal: keep.decal, style, decalImage: keep.image }, ZERO_ID) }, x: Math.round(center.x - size / 2), y: Math.round(center.y - size / 2), width: Math.round(size), height: Math.round(size),
    rotation: Math.floor(Math.random() * 360), alpha: 0, restrictions: { light: false, weather: false }, flags: { [ZERO_ID]: { decal: { style, by: byUuid } } }
  }]);
  for (const alpha of [0.3, 0.6, 0.85, 1]) { await new Promise(resolve => setTimeout(resolve, 130)); await tile.update({ alpha }).catch(() => {}); }
}

/* ---------- uso da atividade ---------- */

/** Antes de cobrar o uso: escolhe a criatura e o local (cancelar não custa nada). Retorna { point } ou null. */
export async function prepareSummon(actor, item, activity) {
  const config = activity.summon ?? {};
  if (!config.actorUuid) return { error: `${activity.name}: escolha a criatura a invocar na ficha do item.` };
  const source = await fromUuid(config.actorUuid).catch(() => null);
  if (!source) return { error: `${activity.name}: a criatura escolhida não existe mais.` };
  const size = creatureSquares(source);
  const point = await withSheetMinimized(actor, () => pickLocation({ size: Math.max(1, size) * Math.ceil(Math.sqrt(Math.max(1, n(config.count, 1)))), color: summonColor(config.style), message: `Invocar ${source.name}: clique no mapa para escolher o local (botão direito ou Esc cancela).` }));
  return point ? { point, name: source.name } : null;
}

/** Invoca: pede ao mestre para criar os tokens e o efeito, e avisa no chat. */
export async function useSummonActivity(actor, item, activity, prep) {
  const config = activity.summon ?? {};
  const result = await requestGM("summon", {
    actorUuid: config.actorUuid, sceneId: canvas.scene.id, x: prep.point.x, y: prep.point.y, count: Math.max(1, n(config.count, 1)), style: config.style || "circle",
    disposition: config.disposition ?? "", sound: activity.animation?.soundFile || (activity.animation?.sound ?? ""), byUuid: actor.uuid, label: item.name,
    keep: { enabled: Boolean(config.keepEffect), decal: config.decal || "", image: config.decalImage || "", scale: n(config.decalScale, 1.3) }
  });
  await chat(actor, `${item.name}: ${activity.name}`, `<p><b>${esc(actor.name)}</b> invocou <b>${esc((result?.names ?? [prep.name]).join(", "))}</b>${config.keepEffect ? " · o efeito fica no chão" : ""}.</p>`, { kind: "activity" });
  return { summon: true };
}
