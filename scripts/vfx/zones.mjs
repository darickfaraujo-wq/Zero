/**
 * Áreas que ficam em campo. Cada uma é uma Região do Foundry (o marcador, visível a todos) mais uma aparência em loop própria da magia
 * (zone-looks.mjs), desenhada por cada cliente e recortada no formato da área. Acompanha o combate:
 *  - enfraquece até o fim (sem texto sobre a área; a contagem vai nos cartões do chat), pulsa quando a rodada vira e dissipa ao acabar;
 *  - a cada rodada o mestre recebe um cartão (e quem conjurou) com a manutenção de essência, descontada sozinha, e, nas áreas que
 *    causam dano por rodada, quem está dentro dela com o botão para rolar e aplicar o dano da rodada;
 *  - termina sozinha quando a contagem acaba; sem duração, dura 1 rodada em combate e, fora dele, até ser removida à mão.
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { n, esc } from "../util.mjs";
import { chat } from "../chat/chat.mjs";
import { requestGM, registerSocketHandler } from "../socket/socket.mjs";
import { zoneGeometry, zoneStyleFor, zoneExpired, zoneRemaining, zonePower, rectTouchesZone, zoneDefined, zonePersists, effectiveZone } from "../rules/zone.mjs";
import { anchorFor, combatState, activityDuration, unitLabel } from "../rules/duration.mjs";
import { fromCaster } from "../rules/shapes.mjs";
import { fx, registerPreset, broadcast, lookOf, clientOpacity } from "./animations.mjs";
import { loopLibrary } from "./library.mjs";
import { handmade, STEP_MS } from "./handmade.mjs";
import { LOOKS, boundsOf, centerOfGeom, shapePath } from "./zone-looks.mjs";

const { run, rand } = fx;
const hex = value => `#${(Number(value) & 0xffffff).toString(16).padStart(6, "0")}`;
const isActiveGM = () => game.users.activeGM?.id === game.user.id;
/** Combate ativo e iniciado desta cena (ou sem cena definida). */
const combatFor = scene => [...game.combats].find(entry => entry.active && entry.started && (entry.scene?.id === scene.id || !entry.scene)) ?? null;

/* ---------- criação (mestre) ---------- */

registerSocketHandler("zone", async (data, user) => {
  const by = await fromUuid(data.byUuid);
  if (!by || !by.testUserPermission(user, "OWNER")) throw new Error("Você não controla quem criou a área.");
  const scene = game.scenes.get(data.sceneId);
  if (!scene) throw new Error("Cena não encontrada.");
  const grid = scene.grid.size, geom = zoneGeometry(data.zone, { x: data.x, y: data.y }, grid, { angle: n(data.zone.direction), tokenRadius: n(data.zone.tokenRadius) });
  const combat = combatFor(scene), state = combatState(combat);
  // Sem duração informada: em combate a área dura 1 rodada; fora de combate (ou com duração mas sem combate) ela fica até ser removida à mão, como uma forma.
  const duration = n(data.zone.duration) > 0 ? n(data.zone.duration) : (state ? 1 : 0);
  const [region] = await scene.createEmbeddedDocuments("Region", [{
    name: data.name, color: hex(data.color), visibility: CONST.REGION_VISIBILITY?.ALWAYS ?? 2, shapes: regionShapes(geom), behaviors: [], displayMeasurements: false,
    flags: { [ZERO_ID]: { zone: {
      style: data.style, color: data.color, geom, unit: duration > 0 ? data.zone.unit : "rounds", duration, combatId: null, ...(duration > 0 ? anchorFor(state) : null),
      remaining: state && duration > 0 ? duration : null, low: duration,
      opacity: data.opacity, follow: data.follow ?? null, def: data.zone,
      label: data.name, by: data.byUuid, ref: data.ref ?? null, perRound: Boolean(data.zone.perRound), upkeep: n(data.zone.upkeep)
    } } }
  }]);
  return { id: region?.id ?? null, inCombat: Boolean(state) };
});

function regionShapes(geom) {
  if (geom.shape === "circle") return [{ type: "circle", x: geom.x, y: geom.y, radius: geom.r }];
  if (geom.shape === "rect") return [{ type: "rectangle", x: Math.round(geom.x), y: Math.round(geom.y), width: Math.round(geom.w), height: Math.round(geom.h), rotation: 0 }];
  return [...geom.polys.map(points => ({ type: "polygon", points: points.map(Math.round) })), ...geom.holes.map(points => ({ type: "polygon", points: points.map(Math.round), hole: true }))];
}

/** Emanação que acompanha o token: a área é redesenhada onde ele parar. */
async function followToken(token, changes) {
  if (!isActiveGM() || (changes.x === undefined && changes.y === undefined)) return;
  const scene = token.parent, grid = scene.grid.size;
  for (const region of scene.regions.contents) {
    const zone = region.flags?.[ZERO_ID]?.zone;
    if (zone?.follow !== token.id) continue;
    const center = { x: (changes.x ?? token.x) + token.width * grid / 2, y: (changes.y ?? token.y) + token.height * grid / 2 };
    const geom = zoneGeometry(zone.def, center, grid, { angle: n(zone.def.direction), tokenRadius: n(zone.def.tokenRadius) });
    await region.update({ shapes: regionShapes(geom), [`flags.${ZERO_ID}.zone.geom`]: geom });
  }
}

/* ---------- a cada rodada ou turno (mestre) ---------- */

/** Criaturas dentro da área (menos quem conjurou). */
function creaturesInside(scene, zone, caster) {
  const grid = scene.grid.size;
  return scene.tokens.filter(token => token.actor && !token.actor.getFlag?.(ZERO_ID, "mapItemHolder") && token.actor.uuid !== caster?.uuid && token.actorId !== caster?.id
    && rectTouchesZone({ x: token.x, y: token.y, w: token.width * grid, h: token.height * grid }, zone.geom));
}

async function roundCard(region, zone, caster, remaining, upkeepLine) {
  const scene = region.parent, inside = creaturesInside(scene, zone, caster);
  let body = `<p><b>${esc(zone.label)}</b>: ${remaining > 0 ? `restam <b>${remaining}</b> ${unitLabel(zone.unit, remaining)}` : "última contagem"}.</p>${upkeepLine}`;
  if (zone.perRound) {
    body += inside.length ? `<p>Na área: ${inside.map(token => esc(token.name)).join(", ")}.</p>` : "<p>Ninguém está na área agora.</p>";
    if (inside.length) body += `<div class="zero-chat-actions"><button type="button" data-zero-zone-round="${region.id}" data-scene="${scene.id}">Rolar e aplicar o dano desta rodada</button></div>`;
  }
  await chat(caster ?? game.user.character ?? game.actors.contents[0], `Área em campo: ${zone.label}`, body, { kind: "zone", ...(caster ? { whisper: caster._notifyIds() } : {}) });
}

async function tickZones(combat) {
  if (!isActiveGM() || !combat?.started) return;
  const state = combatState(combat);
  for (const scene of game.scenes.contents) for (const region of [...scene.regions.contents]) {
    let zone = region.flags?.[ZERO_ID]?.zone;
    if (!zone || n(zone.duration) <= 0) continue;
    if (!zone.combatId) { // criada fora de combate: a contagem começa agora
      if (combatFor(scene)?.id !== combat.id) continue;
      await region.update({ [`flags.${ZERO_ID}.zone`]: { ...anchorFor(state), remaining: n(zone.duration), low: n(zone.duration) } });
      continue;
    }
    if (zone.combatId !== combat.id) continue;
    const caster = zone.by ? await fromUuid(zone.by).catch(() => null) : null;
    if (zoneExpired(zone, state)) {
      if (caster) await chat(caster, `Área em campo: ${zone.label}`, `<p><b>${esc(zone.label)}</b> terminou.</p>`, { kind: "zone", whisper: caster._notifyIds() });
      await region.delete(); continue;
    }
    const remaining = zoneRemaining(zone, state);
    if (remaining === null || remaining === zone.remaining) continue; // a contagem não mudou para esta área
    const low = zone.low ?? zone.remaining ?? n(zone.duration), spent = remaining < low; // voltar o combate não cobra de novo
    await region.update({ [`flags.${ZERO_ID}.zone.remaining`]: remaining, [`flags.${ZERO_ID}.zone.low`]: Math.min(low, remaining) });
    if (!spent) continue;
    zone = { ...zone, remaining };
    let upkeepLine = "";
    if (zone.upkeep > 0 && zone.unit === "rounds" && caster?.system?.magic?.essence) {
      const essence = n(caster.system.magic.essence.value);
      if (essence >= zone.upkeep) { await caster.update({ "system.magic.essence.value": essence - zone.upkeep }); upkeepLine = `<p>Manutenção: <b>−${zone.upkeep}</b> de essência (restam ${essence - zone.upkeep}).</p>`; }
      else { await chat(caster, `Área em campo: ${zone.label}`, `<p>${esc(caster.name)} não tem <b>${zone.upkeep}</b> de essência para manter <b>${esc(zone.label)}</b>: a área se desfaz.</p>`, { kind: "zone", whisper: caster._notifyIds() }); await region.delete(); continue; }
    }
    if (zone.perRound || upkeepLine) await roundCard(region, zone, caster, remaining, upkeepLine);
  }
}

/**
 * Depois de posicionar a área: pergunta quais das criaturas que estão nela são alvos (todas vêm marcadas) e marca os escolhidos como alvos de quem
 * lançou. Quem lançou só entra se for marcado à mão.
 */
async function promptAreaTargets(actor, geom) {
  const scene = canvas.scene, grid = scene.grid.size;
  const inside = scene.tokens.filter(token => token.actor && !token.actor.getFlag?.(ZERO_ID, "mapItemHolder") && rectTouchesZone({ x: token.x, y: token.y, w: token.width * grid, h: token.height * grid }, geom));
  if (!inside.length) return;
  const { selectDialog } = await import("../apps/dialogs.mjs");
  const rows = inside.map(token => { const self = token.actorId === actor.id; return `<label class="check"><input type="checkbox" name="t_${token.id}" ${self ? "" : "checked"}> ${esc(token.name)}${self ? " (quem lançou)" : ""}</label>`; }).join("");
  const asked = await selectDialog({ title: "Alvos da área", defaultButton: "ok", content: `<div class="zero-dialog"><p>Quais criaturas na área são alvos?</p>${rows}</div>`, buttons: { ok: { label: "Marcar alvos" }, cancel: { label: "Nenhum" } } });
  if (asked?.key !== "ok") return;
  for (const target of [...game.user.targets]) target.setTarget(false, { releaseOthers: false, groupSelection: true });
  for (const token of inside) if (asked.data.get(`t_${token.id}`) === "on") canvas.tokens.get(token.id)?.setTarget(true, { releaseOthers: false, groupSelection: true });
}

/** Botão do cartão da rodada: rola o dano da atividade e aplica em quem está dentro da área agora (só o mestre). */
async function applyRoundFromButton(button) {
  button.disabled = true;
  const scene = game.scenes.get(button.dataset.scene), region = scene?.regions.get(button.dataset.zeroZoneRound), zone = region?.flags?.[ZERO_ID]?.zone;
  if (!zone) { ui.notifications.warn("Esta área já terminou."); return; }
  const caster = await fromUuid(zone.by), item = caster?.items.get(zone.ref?.itemId), activity = item?.system?.activities?.[zone.ref?.activityId];
  if (!caster || !activity) { ui.notifications.warn("Não encontrei a magia que criou esta área."); return; }
  const targets = creaturesInside(scene, zone, caster).map(token => token.actor);
  const { applyZoneRound } = await import("../documents/activities.mjs");
  const count = await applyZoneRound(caster, item, activity, targets);
  ui.notifications.info(`${zone.label}: dano aplicado a ${count} criatura(s).`);
}

/* ---------- aparência em loop (cada cliente) ---------- */

function startZoneLoop(initial, id) {
  const video = loopLibrary(id, initial, { opacity: (Number(initial.opacity) || 1) * clientOpacity(), grid: canvas.grid.size });
  if (video) return { geom: JSON.stringify(initial.geom), update() {}, stop: video.stop };
  let zone = initial; const geom = zone.geom, unit = canvas.grid.size, bounds = boundsOf(geom), center = centerOfGeom(geom), look = LOOKS[zone.style] ?? LOOKS.arcane;
  const layer = new PIXI.Container(); layer.eventMode = "none"; canvas.interface.addChild(layer);
  const clipped = new PIXI.Container(); layer.addChild(clipped);
  const mask = new PIXI.Graphics(); mask.beginFill(0xffffff); shapePath(mask, geom); mask.endFill(); layer.addChild(mask); clipped.mask = mask; // nada passa dos limites da área
  const built = look(clipped, geom, unit);
  const finish = handmade(layer, { opacity: (Number(zone.opacity) || 1) * clientOpacity(), flat: false, wobble: 4, line: 1.8 });
  let pending = 0;
  const pulseRing = new PIXI.Graphics(); pulseRing.blendMode = PIXI.BLEND_MODES?.NORMAL ?? 0; clipped.addChild(pulseRing);
  const endRing = new PIXI.Graphics(); endRing.blendMode = PIXI.BLEND_MODES?.NORMAL ?? 0; layer.addChild(endRing);
  const color = Number(zone.color) || 0xffffff, reach = geom.reach ?? (geom.shape === "circle" ? geom.r : Math.hypot(geom.w, geom.h) / 2);
  let time = 0, fade = 0, pulse = 0, ended = -1;
  const tick = () => {
    pending += canvas.app.ticker.deltaMS;
    if (pending < STEP_MS) return;
    const dt = pending / 1000; time += dt; pending = 0;
    if (ended < 0) fade = Math.min(1, fade + dt / 0.8); else { fade = Math.max(0, fade - dt / 0.7); ended += dt; }
    pulse = Math.max(0, pulse - dt / 1.1);
    if (ended >= 0 && fade <= 0 && ended > 0.7) { canvas.app.ticker.remove(tick); finish.stop(); layer.destroy({ children: true }); return; }
    const duration = n(zone.duration), last = duration > 0 && zone.remaining !== null && zone.remaining !== undefined && zone.remaining <= 1;
    built.tick(dt, time, { fade, power: zonePower(zone), pulse, last });
    pulseRing.clear(); if (pulse > 0) pulseRing.lineStyle(Math.max(3, unit * 0.08), color, 0.8 * pulse).drawCircle(center.x, center.y, reach * (1 - pulse) * 1.15);
    endRing.clear(); if (ended >= 0) endRing.lineStyle(Math.max(3, unit * 0.1), color, 0.9 * Math.max(0, 1 - ended / 0.7)).drawCircle(center.x, center.y, reach * (0.4 + 0.8 * Math.min(1, ended / 0.7)));
  };
  canvas.app.ticker.add(tick);
  return {
    /** Recebe os dados novos da Região (ex.: rodadas restantes): pulsa quando a contagem muda. */
    geom: JSON.stringify(geom),
    update(next) { const changed = next.remaining !== zone.remaining; zone = { ...zone, ...next }; if (changed) pulse = 1; },
    stop() { ended = Math.max(ended, 0); } /* dissipa: um anel que se abre e a área some aos poucos */
  };
}

const live = new Map();
function sync() {
  if (!canvas?.ready || !canvas.scene) return;
  const regions = canvas.scene.regions.contents.filter(region => region.flags?.[ZERO_ID]?.zone), ids = new Set(regions.map(region => region.id));
  for (const [id, loop] of live) if (!ids.has(id)) { loop.stop(); live.delete(id); }
  for (const region of regions) if (!live.has(region.id)) live.set(region.id, startZoneLoop(foundry.utils.deepClone(region.flags[ZERO_ID].zone), region.id));
}

export function registerZoneHooks() {
  Hooks.on("canvasReady", () => { live.clear(); sync(); });
  Hooks.on("canvasTearDown", () => live.clear());
  Hooks.on("createRegion", region => { if (region.parent?.id === canvas.scene?.id) sync(); });
  Hooks.on("deleteRegion", region => { if (region.parent?.id === canvas.scene?.id) sync(); });
  Hooks.on("updateRegion", region => { if (region.parent?.id !== canvas.scene?.id) return; const zone = region.flags?.[ZERO_ID]?.zone; const loop = zone && live.get(region.id);
    if (!loop) return;
    if (JSON.stringify(zone.geom) !== loop.geom) { loop.stop(); live.delete(region.id); sync(); } // a área mudou de lugar
    else loop.update(foundry.utils.deepClone(zone)); });
  Hooks.on("updateToken", (token, changes) => { followToken(token, changes).catch(error => console.error("Zero | A área não acompanhou o token.", error)); });
  Hooks.on("updateCombat", (combat, changes) => { if ("round" in changes || "turn" in changes) tickZones(combat); });
  Hooks.on("deleteCombat", async combat => { // fim do combate: as áreas ligadas a ele também terminam
    if (!isActiveGM()) return;
    for (const scene of game.scenes) for (const region of scene.regions) if (region.flags?.[ZERO_ID]?.zone?.combatId === combat.id) await region.delete();
  });
  Hooks.on("renderChatMessageHTML", (message, html) => {
    html.querySelectorAll?.("[data-zero-zone-round]").forEach(button => {
      if (!game.user.isGM) { button.hidden = true; return; }
      button.addEventListener("click", event => { event.preventDefault(); applyRoundFromButton(button).catch(error => { console.error("Zero | Falha na rodada da área.", error); ui.notifications.error(error.message); button.disabled = false; }); });
    });
  });
}

/** Remove (à mão) as áreas em campo da cena atual: mestre. */
export async function clearZones() {
  if (!game.user.isGM || !canvas?.scene) return 0;
  const regions = canvas.scene.regions.filter(region => region.flags?.[ZERO_ID]?.zone);
  for (const region of regions) await region.delete();
  return regions.length;
}

/* ---------- marcador rápido (usado em áreas sem aparência) ---------- */

registerPreset("marker", async (layer, ctx) => {
  const g = new PIXI.Graphics(); layer.addChild(g);
  const geom = ctx.areaGeom;
  if (!geom) return;
  await run(1600, t => { g.clear(); const a = Math.sin(Math.PI * Math.min(1, t * 1.05)); g.beginFill(ctx.color, 0.18 * a); shapePath(g, geom); g.endFill(); g.lineStyle(3, ctx.color, 0.85 * a); shapePath(g, geom); });
  g.destroy();
});

/* ---------- uso pela atividade ---------- */


/**
 * Toca a animação da área e, se houver duração (ou nenhuma animação), deixa a área em campo.
 * Sem duração e com animação, ela aparece e some; as que saem de quem usa avançam como uma onda até o fim.
 */
export async function startArea(actor, item, activity, point, animation) {
  const zone = effectiveZone(item.system, activity), sceneId = canvas.scene.id, time = activityDuration(item.system, { ...activity, zone }); // com a melhoria adquirida, a duração vale na própria atividade
  const visual = (Boolean(animation?.preset) && animation.preset !== "none") || Boolean(animation?.asset), color = animation?.color ?? 0xffffff;
  const def = { shape: zone.shape, width: n(zone.width), height: n(zone.height), angle: point.angle ?? 0, tokenRadius: point.tokenRadius ?? 0, directions: zone.directions || "all" };
  const spec = { ...def, angle: n(zone.angle) }; // na definição, «angle» é a abertura; no uso, a direção
  const geom = zoneGeometry(spec, point, canvas.scene.grid.size, { angle: def.angle, tokenRadius: def.tokenRadius }), middle = { x: point.x, y: point.y };
  const persists = time.value > 0 || !visual;
  if (visual || animation?.sound) {
    const aim = fromCaster(zone.shape) ? { x: point.x + Math.cos(def.angle) * geom.reach, y: point.y + Math.sin(def.angle) * geom.reach } : middle;
    broadcast({ sceneId, ...lookOf(animation), preset: animation.preset || "none", from: fromCaster(zone.shape) ? middle : point, to: fromCaster(zone.shape) && zone.shape !== "emanation" ? aim : middle, hit: true, geom, wave: fromCaster(zone.shape) });
  }
  if (persists) await requestGM("zone", {
    sceneId, x: point.x, y: point.y,
    zone: { ...spec, direction: def.angle, duration: time.value, unit: time.unit, perRound: Boolean(zone.perRound), upkeep: n(zone.upkeep) },
    follow: zone.shape === "emanation" && zone.follow ? point.tokenId : null, opacity: animation?.opacity ?? 1,
    style: zoneStyleFor(zone, animation?.preset), color, name: `${item.name}: ${activity.name}`, byUuid: actor.uuid, ref: { itemId: item.id, activityId: activity.id }
  });
  if (activity.type !== "utility") await promptAreaTargets(actor, geom); // quem está na área é alvo ou é perguntado
}
export { zoneDefined, zonePersists };
