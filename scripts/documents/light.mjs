/**
 * Atividade "Iluminar": liga e desliga a luz e a visão dos tokens do personagem que carrega o item.
 *  - o estado fica numa flag do item (`zero.light` = { on, activityId, backup }), junto com o que o token tinha antes;
 *  - ao desligar, ou se o item sair do inventário ainda ligado, tudo volta ao que era antes de ligar;
 *  - um item largado no mapa vira um token (de um ator \"Itens no mapa\") que emite a luz se estava ligado.
 */
import { ZERO_ID } from "../data/zero-data.mjs";
import { esc } from "../util.mjs";
import { ActorBase } from "../compat.mjs";
import { chat } from "../chat/chat.mjs";
import { orderedEntries } from "../data/activities.mjs";
import { isLit, lightState, tokenLightUpdate, snapshotToken, darkLight } from "../rules/light.mjs";
import { requestGM, registerSocketHandler } from "../socket/socket.mjs";

const FLAG = "light";
const warn = message => { ui.notifications.warn(message); return false; };
const isZeroActor = actor => Boolean(actor?.system?.skillTree && actor?.system?.counters);

export { isLit, lightState };
export const isMapItemHolder = actor => Boolean(actor?.getFlag?.(ZERO_ID, "mapItemHolder"));
export const lightActivities = item => orderedEntries(item?.system?.activities).filter(activity => activity.type === "light");

const tokenKey = doc => `${doc.parent?.id ?? doc.parentId ?? "cena"}_${doc.id}`; // sem pontos: vira chave de flag

/** Tokens vinculados ao personagem em todas as cenas (ou o próprio token, se o ator for de um token solto). */
function tokenDocsOf(actor) {
  if (actor.isToken) return actor.token ? [actor.token] : [];
  const docs = [];
  for (const scene of game.scenes ?? []) for (const token of scene.tokens) if (token.actorId === actor.id && token.actorLink) docs.push(token);
  return docs;
}

const protoUpdate = data => Object.fromEntries(Object.entries(data).map(([key, value]) => [`prototypeToken.${key}`, value]));

/** Devolve ao personagem (token protótipo e tokens) o que havia antes de a luz ser ligada. */
export async function restoreLight(actor, state) {
  if (!actor || !state?.on) return;
  const backup = state.backup ?? {};
  try {
    if (!actor.isToken && backup.proto) await actor.update(protoUpdate(backup.proto));
    for (const doc of tokenDocsOf(actor)) {
      const snap = backup.tokens?.[tokenKey(doc)] ?? backup.proto;
      if (snap) await doc.update(snap);
    }
  } catch (error) { console.warn("Zero | Não foi possível devolver a luz do token.", error); }
}

async function applyLight(item, activity) {
  const actor = item.parent, update = tokenLightUpdate(activity.light);
  const backup = { proto: null, tokens: {} };
  if (!actor.isToken) { backup.proto = snapshotToken(actor.prototypeToken); await actor.update(protoUpdate(update)); }
  for (const doc of tokenDocsOf(actor)) { backup.tokens[tokenKey(doc)] = snapshotToken(doc); await doc.update(update); }
  await item.setFlag(ZERO_ID, FLAG, { on: true, activityId: activity.id, backup });
}

/** Liga ou desliga a luz de uma atividade «Iluminar». Só uma luz de item fica ligada por vez no personagem. Retorna { on }. */
export async function toggleItemLight(actor, item, activity) {
  const state = lightState(item), same = isLit(item, activity.id);
  if (state?.on) { await restoreLight(actor, state); await item.unsetFlag(ZERO_ID, FLAG); }
  if (same) return { on: false };
  for (const other of actor.items) {
    if (other.id === item.id || !isLit(other)) continue;
    await restoreLight(actor, lightState(other)); await other.unsetFlag(ZERO_ID, FLAG);
  }
  await applyLight(item, activity);
  return { on: true };
}

/** Usado pela atividade: alterna e publica o aviso no chat. */
export async function useLightActivity(actor, item, activity) {
  const { on } = await toggleItemLight(actor, item, activity);
  const light = activity.light ?? {}, vision = light.vision?.enabled ? ` · visão ${Number(light.vision.range) || 0}` : "";
  await chat(actor, `${item.name}: ${activity.name}`, on
    ? `<p><b>Ligada.</b> Luz ${Number(light.bright) || 0} / ${Number(light.dim) || 0}${esc(vision)}</p>`
    : "<p><b>Desligada.</b> A luz e a visão voltaram ao normal.</p>", { kind: "activity" });
  return { light: true, on };
}

/* ------------------------------------------------------------------ */
/* Itens no mapa                                                        */
/* ------------------------------------------------------------------ */

async function ensureHolderActor() {
  const found = game.actors.find(isMapItemHolder);
  if (found) return found;
  return ActorBase().create({
    name: "Itens no mapa", type: "creature", img: "icons/svg/item-bag.svg", ownership: { default: 3 },
    flags: { [ZERO_ID]: { mapItemHolder: true } }, prototypeToken: { actorLink: false, disposition: 0 }
  });
}

const mapItemInfo = tokenDoc => tokenDoc?.flags?.[ZERO_ID]?.mapItem ?? null;
export const isMapItemToken = tokenDoc => Boolean(mapItemInfo(tokenDoc));

/** Dados do item de um token do mapa: o item de verdade do token (editável), se já existir; senão a cópia guardada na flag. */
const mapItemData = tokenDoc => {
  const real = tokenDoc?.actor?.items?.contents?.[0];
  return real ? real.toObject() : (mapItemInfo(tokenDoc)?.item ?? null);
};

/**
 * Garante que o token do mapa tenha o item como item de verdade (ficha de equipamento e atividades).
 * Tokens criados antes desta versão só tinham uma cópia na flag: o item é criado na primeira vez que a ficha abre.
 */
export async function ensureMapItem(tokenDoc) {
  const actor = tokenDoc?.actor, info = mapItemInfo(tokenDoc);
  if (!actor || !info?.item) return null;
  const existing = actor.items.contents[0];
  if (existing) return existing;
  const data = foundry.utils.deepClone(info.item);
  delete data._id;
  const [created] = await actor.createEmbeddedDocuments("Item", [data]);
  return created ?? null;
}

/** Posição (canto do token) ao lado do token do personagem, ou no centro da vista. */
function positionNear(actor) {
  const token = actor.getActiveTokens?.()[0]?.document, size = canvas.grid?.size ?? 100;
  if (token) return { x: token.x + size * Math.max(1, token.width ?? 1), y: token.y };
  const pivot = canvas.stage?.pivot ?? { x: 0, y: 0 };
  return { x: pivot.x - size / 2, y: pivot.y - size / 2 };
}

/** Solta o item no mapa: cria o token (luz acesa se o item estava ligado) e tira o item da ficha. */
export async function dropItemOnMap(item, position = null) {
  const actor = item?.parent;
  if (!isZeroActor(actor)) return warn("Só itens de uma ficha podem ser largados no mapa.");
  if (!actor.isOwner && !game.user.isGM) return warn("Você não controla este personagem.");
  const scene = canvas.scene;
  if (!scene) return warn("Não há cena ativa para largar o item.");
  const at = position ?? positionNear(actor);
  await requestGM("dropItemOnMap", { itemUuid: item.uuid, sceneId: scene.id, x: at.x, y: at.y });
  await item.delete(); // se estava ligado, a luz do personagem volta ao normal (hook deleteItem)
  ui.notifications.info(`${item.name} foi largado no mapa.`);
  return true;
}

registerSocketHandler("dropItemOnMap", async ({ itemUuid, sceneId, x, y }, user) => {
  const item = await fromUuid(itemUuid), actor = item?.parent;
  if (!item || !isZeroActor(actor) || !actor.testUserPermission(user, "OWNER")) throw new Error("Você não controla este item.");
  const scene = game.scenes.get(sceneId);
  if (!scene) throw new Error("Cena não encontrada.");
  const holder = await ensureHolderActor();
  const state = lightState(item), activity = state?.on ? item.system.activities?.[state.activityId] : null;
  const data = item.toObject();
  delete data._id; delete data.folder; delete data.sort;
  if (data.flags?.[ZERO_ID]) delete data.flags[ZERO_ID][FLAG]; // o estado ligado passa para o token
  const tokenData = {
    name: item.name, actorId: holder.id, actorLink: false, x: Math.round(x), y: Math.round(y), width: 1, height: 1, texture: { src: item.img },
    disposition: 0, displayName: CONST.TOKEN_DISPLAY_MODES?.HOVER ?? 30, sight: { enabled: false },
    light: activity ? tokenLightUpdate(activity.light).light : darkLight(),
    flags: { [ZERO_ID]: { mapItem: { item: data, lit: Boolean(activity), activityId: activity?.id ?? lightActivities(item)[0]?.id ?? "" } } }
  };
  const [token] = await scene.createEmbeddedDocuments("Token", [tokenData]);
  if (token) await ensureMapItem(token);
  return token?.id ?? null;
});

/** Liga/desliga a luz de um item que está no mapa (token do item). */
export async function toggleMapItemLight(tokenDoc) {
  const info = mapItemInfo(tokenDoc), activity = mapItemData(tokenDoc)?.system?.activities?.[info?.activityId];
  if (!activity || activity.type !== "light") return warn("Este item não tem uma atividade de iluminar.");
  const on = !info.lit;
  await tokenDoc.update({ light: on ? tokenLightUpdate(activity.light).light : darkLight(), [`flags.${ZERO_ID}.mapItem.lit`]: on });
  return on;
}

/** Quem pode pegar o item: os personagens dos outros tokens selecionados ou, sem eles, os que o usuário controla. */
async function chooseCarrier(tokenDoc) {
  const holder = actor => !actor || isMapItemHolder(actor) || !isZeroActor(actor) || (!actor.isOwner && !game.user.isGM);
  let candidates = [...new Set(canvas.tokens.controlled.filter(token => token.document.id !== tokenDoc.id).map(token => token.actor))].filter(actor => !holder(actor));
  if (!candidates.length) candidates = game.actors.filter(actor => !holder(actor) && actor.type === "character");
  if (candidates.length <= 1) return candidates[0] ?? null;
  const { selectDialog } = await import("../apps/dialogs.mjs");
  const result = await selectDialog({
    title: "Pegar item", defaultButton: "ok",
    content: `<div class="zero-dialog"><label>Quem pega <select name="actor">${candidates.map(actor => `<option value="${esc(actor.id)}">${esc(actor.name)}</option>`).join("")}</select></label></div>`,
    buttons: { ok: { label: "Pegar" }, cancel: { label: "Cancelar" } }
  });
  return result?.key === "ok" ? game.actors.get(result.data.get("actor")) : null;
}

/** Pega o item do mapa para a ficha de um personagem (a luz volta a ficar ligada nele se estava acesa). */
export async function pickUpMapItem(tokenDoc) {
  const info = mapItemInfo(tokenDoc);
  if (!info) return false;
  const actor = await chooseCarrier(tokenDoc);
  if (!actor) return warn("Selecione o token de quem vai pegar o item (ou controle um personagem).");
  const created = await requestGM("pickUpMapItem", { tokenUuid: tokenDoc.uuid, actorUuid: actor.uuid });
  const item = actor.items.get(created?.itemId);
  if (item && created.lit) { const activity = item.system.activities?.[created.activityId]; if (activity?.type === "light") await toggleItemLight(actor, item, activity); }
  ui.notifications.info(`${actor.name} pegou ${item?.name ?? "o item"}.`);
  return true;
}

registerSocketHandler("pickUpMapItem", async ({ tokenUuid, actorUuid }, user) => {
  const tokenDoc = await fromUuid(tokenUuid), actor = await fromUuid(actorUuid), info = mapItemInfo(tokenDoc);
  if (!info) throw new Error("Este token não é um item.");
  if (!isZeroActor(actor) || !actor.testUserPermission(user, "OWNER")) throw new Error("Você não controla quem vai pegar o item.");
  const data = foundry.utils.deepClone(mapItemData(tokenDoc) ?? info.item);
  delete data._id;
  data.system = { ...data.system, containerId: "" };
  const [item] = await actor.createEmbeddedDocuments("Item", [data]);
  await tokenDoc.delete();
  return { itemId: item?.id ?? null, lit: Boolean(info.lit), activityId: info.activityId };
});

/* ------------------------------------------------------------------ */
/* Ganchos                                                              */
/* ------------------------------------------------------------------ */

export function registerLightHooks() {
  // Item que sai do inventário (apagado, largado no mapa, passado a outro) ainda ligado: a luz e a visão do personagem voltam ao padrão.
  Hooks.on("deleteItem", (item, options, userId) => {
    if (userId !== game.user.id) return;
    const state = lightState(item);
    if (state?.on && item.parent) restoreLight(item.parent, state);
  });

  // Arrastar o item da ficha para o mapa.
  Hooks.on("dropCanvasData", (canvasRef, data) => {
    if (data?.type !== "Item" || !/Actor\.[^.]+\.Item\.[^.]+$/.test(String(data.uuid ?? ""))) return; // só itens que estão numa ficha
    fromUuid(data.uuid).then(item => {
      if (!item?.parent || !isZeroActor(item.parent)) return;
      const size = canvas.grid?.size ?? 100;
      let point = { x: data.x - size / 2, y: data.y - size / 2 };
      try { point = canvas.grid.getSnappedPoint(point, { mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER }); } catch { /* sem encaixe na grade */ }
      return dropItemOnMap(item, point);
    }).catch(error => { console.error("Zero | Falha ao largar o item no mapa.", error); ui.notifications.error(error.message); });
    return false;
  });

  // Botões do HUD do token do item: acender/apagar e pegar.
  Hooks.on("renderTokenHUD", (hud, html) => {
    const doc = hud.document ?? hud.object?.document, info = mapItemInfo(doc);
    if (!info) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const column = root?.querySelector?.(".col.right") ?? root?.querySelector?.(".col.left") ?? root;
    if (!column) return;
    const add = (icon, title, handler, active = false) => {
      const button = document.createElement("button");
      button.type = "button"; button.className = `control-icon${active ? " active" : ""}`; button.dataset.tooltip = title; button.setAttribute("aria-label", title);
      button.innerHTML = `<i class="fa-solid ${icon}"></i>`;
      button.addEventListener("click", async event => {
        event.preventDefault(); event.stopPropagation();
        try { await handler(); hud.render?.(); } catch (error) { console.error("Zero | Falha no item do mapa.", error); ui.notifications.error(error.message); }
      });
      column.append(button);
    };
    if (mapItemData(doc)?.system?.activities?.[info.activityId]?.type === "light") add("fa-lightbulb", info.lit ? "Apagar" : "Acender", () => toggleMapItemLight(doc), Boolean(info.lit));
    add("fa-hand", "Pegar o item", () => pickUpMapItem(doc));
  });
}
