/**
 * Uso e aplicação de atividades de itens (ataque, dano, salvaguarda, cura, efeito, utilidade).
 * O alvo é escolhido DEPOIS do lançamento: o botão "Aplicar" do chat usa os tokens selecionados naquele momento
 * e pergunta antes de aplicar (acerto contra a defesa, resultado da salvaguarda, qual ferida curar…).
 */
import { n, integer, esc, clone, signed } from "../util.mjs";
import { RollClass, randomID } from "../compat.mjs";
import { chat } from "../chat/chat.mjs";
import { chatButton, testBodyHtml } from "../chat/cards.mjs";
import { orderedEntries, ACTIVITY_TYPES, CONFIRM_DURA } from "../data/activities.mjs";
import { TREE_INDEX, ATTRIBUTE_ABBR, COUNTER_DEFINITIONS } from "../data/zero-data.mjs";
import { CONDITIONS } from "../data/conditions.mjs";
import { damageRollData, weaponModifier } from "../rules/items.mjs";
import { resolveDamage, attackResult, saveMultiplier, damageTargets, effectDelta, woundOptions, activityResourceCost, activityRollsHit, inheritedAttack, targetConditionOnAttack, activityLocked, consumableState, multiAttackPlan, reloadPlan } from "../rules/activities.mjs";
import { levelOf } from "../rules/tree.mjs";
import { effectDuration, unitLabel } from "../rules/duration.mjs";
import { damageTypeName, isPhysicalDamage } from "./damage-types.mjs";
import { selectDialog, askConsume, askAdvantages, confirmDialog } from "../apps/dialogs.mjs";
import { exhaustsItem, findStock, planStock, stockAvailable } from "../rules/carry.mjs";
import { requestGM, registerSocketHandler } from "../socket/socket.mjs";
import { isLit, useLightActivity } from "./light.mjs";
import { animationFor, playActivityAnimation } from "../vfx/animations.mjs";
import { prepareSummon, useSummonActivity } from "../vfx/summon.mjs";
import { startArea } from "../vfx/zones.mjs";
import { zoneDefined, effectiveZone } from "../rules/zone.mjs";
import { fromCaster, aimed } from "../rules/shapes.mjs";
import { pickArea, withSheetMinimized } from "../vfx/placement.mjs";

const warn = message => { ui.notifications.warn(message); return false; };
const isZeroActor = actor => Boolean(actor?.system?.skillTree && actor?.system?.counters);
const ACTION_KEYS = ["action", "bonus", "movement", "reaction"];

async function evalFormula(formula, data) {
  const text = String(formula ?? "").trim();
  if (!text) return null;
  try {
    const roll = await new (RollClass())(text, data).evaluate();
    return { roll, total: n(roll.total), formula: roll.formula };
  } catch (error) {
    console.warn(`Zero | Fórmula inválida: "${text}"`, error);
    return null;
  }
}

/** Atividades usáveis do item (as liberadas por uma melhoria ainda não adquirida ficam de fora; `all` traz todas). */
export const activitiesOf = (item, { all = false } = {}) => orderedEntries(item?.system?.activities)
  .filter(activity => all || !activityLocked(item.system, activity))
  .map(activity => ({ ...activity, id: activity.id, icon: ACTIVITY_TYPES[activity.type] ? activity.type : "utility" }));

function attributeFor(item, activity) {
  const chosen = activity.attack?.attribute ?? "item";
  if (chosen !== "item") return chosen;
  return item.system.attackAttribute ?? (item.type === "spell" ? "conjuracao" : "forca");
}

function rollDataFor(actor, item, attribute) {
  const mods = actor.modifiers(), tree = actor.system.skillTree;
  return { ...damageRollData(mods, attribute), mag: levelOf(tree, "forca_magica"), prec: levelOf(tree, "precisao_magica"), ps: levelOf(tree, "primeiros_socorros"), conj: mods.conjuracao, nivel: n(item.system.level) };
}

async function rollDamageParts(activity, data) {
  const parts = [], rolls = [];
  for (const part of orderedEntries(activity.damage?.parts)) {
    const evaluated = await evalFormula(part.formula, data);
    if (!evaluated) continue;
    rolls.push(evaluated.roll);
    parts.push({ formula: evaluated.formula, total: evaluated.total, type: part.type ?? "", note: part.note ?? "" });
  }
  return { parts, rolls, total: parts.reduce((sum, part) => sum + part.total, 0) };
}

async function evaluateEffects(activity, data, item) {
  const effects = [], rolls = [];
  for (const effect of orderedEntries(activity.effects)) {
    const amount = effect.kind === "condition" || effect.kind === "mark" ? null : await evalFormula(["stamina", "life", "aspect", "temp", "guard"].includes(effect.kind) ? effect.amount : "", data);
    if (amount) rolls.push(amount.roll);
    const time = effectDuration(item?.system, activity, effect);
    effects.push({ kind: effect.kind, aspect: effect.aspect, mode: effect.mode, condition: effect.condition, amount: amount?.total ?? 0, formula: amount?.formula ?? "", delta: effect.kind === "condition" || effect.kind === "mark" ? 0 : ["temp", "guard"].includes(effect.kind) ? Math.max(0, amount?.total ?? 0) : effectDelta(effect, amount?.total ?? 0),
      ...(effect.kind === "mark" ? { markName: effect.markName, uses: n(effect.uses), duration: effect.duration ?? "", note: effect.note ?? "" } : {}), ...(effect.kind === "condition" || effect.kind === "mark" ? { rounds: time.value, unit: time.unit } : {}) });
  }
  return { effects, rolls };
}

const damageLines = parts => parts.map(part => `<li>${esc(part.formula)} = <b>${part.total}</b>${part.type ? ` ${esc(damageTypeName(part.type))}` : ""}${part.note ? ` <small>(${esc(part.note)})</small>` : ""}</li>`).join("");

export function effectText(effect) {
  if (effect.kind === "aspect") return `${esc(COUNTER_DEFINITIONS[effect.aspect]?.label ?? effect.aspect)} ${signed(effect.delta)}`;
  if (effect.kind === "stamina") return `Stamina ${signed(effect.delta)}`;
  if (effect.kind === "life") return `Vida ${signed(effect.delta)}`;
  if (effect.kind === "temp") return `Vida temporária +${effect.delta}`;
  if (effect.kind === "guard") return `Guarda: reduz o próximo dano em ${effect.delta}`;
  if (effect.kind === "mark") return `Marca ${esc(effect.markName || "sem nome")}${effect.uses ? ` (${effect.uses} uso(s))` : ""}${n(effect.rounds) > 0 ? ` por ${effect.rounds} ${unitLabel(effect.unit, n(effect.rounds))}` : ""}`;
  const name = CONDITIONS.find(entry => entry.id === effect.condition)?.name ?? effect.condition;
  return `${effect.mode === "remove" ? "Remove" : "Aplica"} ${esc(name)}${effect.mode !== "remove" && n(effect.rounds) > 0 ? ` por ${effect.rounds} ${unitLabel(effect.unit, n(effect.rounds))}` : ""}`;
}

/** Gasta a economia de ação indicada pela atividade (sem bloquear se já estiver gasta). */
async function spendActivation(actor, activation) {
  if (!ACTION_KEYS.includes(activation) || n(actor.system.actions?.[activation]) < 1) return;
  await actor.update({ [`system.actions.${activation}`]: 0 });
}

/** Itens cujo consumo ligado ao peso zerou durante um uso: somem quando o uso termina (a menos que estejam "em caixa"). */
const exhausted = new Map();
const markExhausted = (item, activityId) => { if (exhaustsItem(item.system, activityId)) exhausted.set(item.id, { item, activityId }); };

async function settleExhaustedItems(actor) {
  for (const [id, { item, activityId }] of [...exhausted]) {
    exhausted.delete(id);
    if (item.parent !== actor || !actor.items.get(id) || !exhaustsItem(item.system, activityId)) continue;
    const name = item.name;
    await item.delete();
    ui.notifications.info(`${name} acabou e saiu do inventário.`);
  }
}

/** Gasta um item de estoque (munição, material…) distribuindo pelos itens que casam com `key`. */
async function consumeStock(actor, key, amount) {
  const plan = planStock(actor.items, key, amount);
  for (const { item, activityId, take, value } of plan.takes) {
    await item.update({ [`system.activities.${activityId}.consumable.value`]: Math.round((value - take) * 1e6) / 1e6 });
    markExhausted(item, activityId);
  }
  return plan;
}

/** O item tem uma atividade de recarga que abastece esta atividade consumível (ou qualquer uma, se a recarga não escolhe)? */
const hasReloadActivity = (item, activityId) => Object.values(item.system.activities ?? {}).some(entry => entry?.type === "reload" && (!entry.reload?.itemId || entry.reload.itemId === item.id) && (!entry.reload?.activityId || entry.reload.activityId === activityId));

const fmtNumber = value => String(Math.round(n(value) * 100) / 100).replace(".", ",");

/** Linha do cartão com o que sobrou do valor próprio da atividade consumível. */
const consumableLine = (activity, store, remaining) => `<p>${esc(activity.name)}: restante <b>${fmtNumber(remaining)}</b>${store.max > 0 ? ` / ${fmtNumber(store.max)}` : ""}</p>`;
const refillButton = (actor, item, activityId) => chatButton({ attr: "zero-refill", value: activityId, actorUuid: actor.uuid, itemUuid: item.uuid, label: "Reabastecer" });

/** Reabastece o valor próprio de uma atividade consumível pelo chat (sem gastar ação). `amount` vazio = até o máximo. */
export async function refillConsumable(item, activityId, amount = null) {
  const activity = item?.system?.activities?.[activityId], store = consumableState(activity);
  if (!store) return warn("Esta atividade não é consumível.");
  const room = store.max > 0 ? store.max - store.value : Infinity;
  if (room <= 0) return warn(`${activity.name} já está cheia.`);
  const add = amount === null || amount === undefined || amount === "" ? room : Math.min(Math.max(0, n(amount)), room);
  if (!Number.isFinite(add) || add <= 0) return warn("Informe uma quantidade maior que zero (ou deixe vazio para encher).");
  const after = Math.round((store.value + add) * 1e6) / 1e6;
  await item.update({ [`system.activities.${activityId}.consumable.value`]: after });
  return { added: add, value: after };
}

/**
 * Valida e pergunta tudo o que uma atividade precisa ANTES de cobrar qualquer coisa (consumo do valor próprio, multi-ataque,
 * recarga). Retorna { consume, multi, reload }, { error } ou null quando o usuário cancela.
 */
export async function prepareActivityUse(actor, item, activity, { consumeChoice = null, attackChoices = null } = {}) {
  const out = { consume: null, multi: null, reload: null };
  const store = consumableState(activity);
  if (store && store.amount > 0) {
    let choice = consumeChoice ?? "consume", spend = store.amount;
    if (!consumeChoice && store.prompt) {
      const asked = await askConsume({ title: `${item.name}: ${activity.name}`, amount: store.amount, value: store.value, max: store.max });
      if (!asked) return null;
      choice = asked.key; spend = asked.amount;
    }
    if (choice === "consume" && store.value < spend) return { error: `Sem carga: ${activity.name} tem ${fmtNumber(store.value)} e este uso gasta ${fmtNumber(spend)}. Recarregue ou reabasteça pelo chat.` };
    out.consume = choice; out.amount = spend;
  }
  if (activity.cost?.resource === "item" && n(activity.cost.amount) > 0 && activity.cost.ask) {
    // "Perguntar antes de gastar" (ativo por padrão nas marcas): pode seguir sem usar o item
    const use = await confirmDialog({ title: `${item.name}: ${activity.name}`, yes: "Usar", no: "Não usar", defaultYes: true, content: `<div class="zero-dialog"><p>Usar <b>${esc(activity.cost.item)}</b> (gasta ${fmtNumber(activity.cost.amount)})?</p></div>` });
    out.skipItemCost = !use;
  }
  if (activity.cost?.resource === "item" && n(activity.cost.amount) > 0 && !out.skipItemCost) {
    const need = n(activity.cost.amount), key = String(activity.cost.item ?? "");
    if (stockAvailable(actor.items, key) < need) return { error: `Sem ${key || "item"}: ${activity.name} precisa de ${fmtNumber(need)} e só há ${fmtNumber(stockAvailable(actor.items, key))}.` };
  }
  if (activity.type === "multiattack") {
    const multi = await prepareMultiAttack(actor, item, activity, attackChoices);
    if (!multi) return null;
    if (multi.error) return multi;
    out.multi = multi;
  }
  if (activity.type === "reload") {
    out.reload = await prepareReload(actor, item, activity);
    if (out.reload.cancelled) return null;
    if (out.reload.error) return out.reload;
  }
  if (activity.type === "summon") { // escolhe o local antes de cobrar qualquer coisa
    const summon = await prepareSummon(actor, item, activity);
    if (!summon) return null;
    if (summon.error) return summon;
    out.summon = summon;
  }
  if (zoneDefined(activity)) { // atividade com área: escolhe onde ela fica antes de cobrar qualquer coisa
    const zone = effectiveZone(item.system, activity);
    let caster = null;
    if (fromCaster(zone.shape)) {
      const token = actor.isToken ? actor.token?.object : actor.getActiveTokens?.()[0];
      if (!token) return { error: "Coloque o token de quem usa na cena: esta área sai dele." };
      caster = { tokenId: token.id, x: token.center.x, y: token.center.y, tokenRadius: token.w / 2 };
    }
    const point = caster && !aimed(zone) ? { x: caster.x, y: caster.y, angle: 0 }
      : await withSheetMinimized(actor, () => pickArea(zone, { origin: caster, tokenRadius: caster?.tokenRadius ?? 0, message: `${activity.name}: ${caster ? "mova o mouse para apontar e clique" : "clique no mapa para posicionar a área"} (botão direito ou Esc cancela).` }));
    if (!point) return null;
    Object.assign(point, caster ? { tokenId: caster.tokenId, tokenRadius: caster.tokenRadius } : {});
    out.zonePoint = point;
  }
  return out;
}

/** Multi-ataque: valida os ataques, confere as cargas de todos e pergunta (uma vez por ataque) vantagens, especialização e consumo. */
async function prepareMultiAttack(actor, item, activity, attackChoices) {
  let rollMode = null;
  const plan = multiAttackPlan(activity, item.system.activities);
  if (plan.error) return plan;
  const uses = Object.fromEntries(plan.distinct.map(id => [id, plan.ids.filter(entry => entry === id).length]));
  const choices = {};
  for (const id of plan.distinct) {
    const inner = item.system.activities[id], store = consumableState(inner), count = uses[id], given = attackChoices?.[id];
    let consume = given?.consume ?? "consume";
    if (store && store.amount > 0) {
      if (store.prompt && !given?.consume) {
        const asked = await askConsume({ title: `${item.name}: ${inner.name}${count > 1 ? ` ×${count}` : ""}`, amount: store.amount * count, value: store.value, max: store.max });
        if (!asked) return null;
        consume = asked.key;
      }
      if (consume === "consume" && store.value < store.amount * count) return { error: `Sem carga: ${inner.name} tem ${fmtNumber(store.value)} e ${count} ataque(s) gastam ${fmtNumber(store.amount * count)}. Recarregue ou reabasteça pelo chat.` };
    }
    let asked = given && given.advantage !== undefined ? given : null;
    if (!asked) {
      const result = await askAdvantages(`${item.name}: ${inner.name}${count > 1 ? ` ×${count}` : ""}`);
      if (!result) return null;
      asked = { advantage: result.advantage, spec: null, rollMode: result.rollMode }; // a especialização é a configurada em cada ataque
      rollMode ??= result.rollMode;
    }
    choices[id] = { advantage: n(asked.advantage), spec: asked.spec ?? null, consume };
  }
  return { ...plan, uses, choices, rollMode };
}

/** Executa os ataques de um multi-ataque de uma vez: o custo e a ação são cobrados uma vez; cada ataque só gasta o próprio custo. */
async function runMultiAttack(actor, item, activity, multi, { store, remaining }) {
  const summary = multi.distinct.map(id => `${esc(item.system.activities[id].name)}${multi.uses[id] > 1 ? ` ×${multi.uses[id]}` : ""}`).join(" + ");
  let body = `<p>${multi.ids.length} ataque(s): ${summary}</p>`;
  if (store) body += consumableLine(activity, store, remaining);
  await chat(actor, `${item.name}: ${activity.name}`, body, { kind: "activity" });
  const results = [];
  for (let index = 0; index < multi.ids.length; index++) {
    const id = multi.ids[index], choice = multi.choices[id];
    const result = await useActivity(actor, item, id, { advantage: choice.advantage, spec: choice.spec, called: true, consumeChoice: choice.consume, rollMode: multi.rollMode, label: `${index + 1}/${multi.ids.length}` });
    if (!result) { warn(`Multi-ataque interrompido no ataque ${index + 1} de ${multi.ids.length}.`); break; }
    results.push(result);
  }
  return { multi: true, results, pending: results.at(-1)?.pending ?? null };
}

/** Munição solta do calibre (itens que não são pentes). */
const looseStock = (actor, key) => findStock(actor.items, key).filter(entry => !entry.item.system.magazine);
const looseAvailable = (actor, key) => looseStock(actor, key).reduce((sum, entry) => sum + entry.value, 0);

/** Gasta munição solta do calibre, na ordem do inventário. */
async function consumeLoose(actor, key, amount) {
  let left = Math.max(0, n(amount));
  for (const entry of looseStock(actor, key)) {
    if (left <= 0) break;
    const take = Math.min(entry.value, left);
    await entry.item.update({ [`system.activities.${entry.activityId}.consumable.value`]: Math.round((entry.value - take) * 1e6) / 1e6 });
    markExhausted(entry.item, entry.activityId);
    left -= take;
  }
}

/**
 * Recarga: encontra a atividade consumível alvo e quanto devolver (nada é cobrado nem alterado aqui).
 * A munição gasta é a indicada na atividade ou, se estiver vazia, a da própria arma (campo Munição).
 * Arma de pente: a recarga «tudo» troca o pente (o pente de estoque entra; ou, com munição solta, carrega-se do estoque) e
 * as munições que estavam na arma viram um pente novo, a menos que a arma esteja vazia. Recargas parciais só usam munição solta.
 */
async function prepareReload(actor, item, activity) {
  const reload = activity.reload ?? {};
  const targetItem = reload.itemId ? actor.items.get(reload.itemId) : item;
  if (!targetItem) return { error: "O item a recarregar não existe mais." };
  const entries = Object.entries(targetItem.system.activities ?? {});
  const found = reload.activityId ? entries.find(([key]) => key === reload.activityId) : entries.find(([, entry]) => consumableState(entry));
  const store = consumableState(found?.[1]);
  if (!found || !store) return { error: "Escolha uma atividade consumível para recarregar." };
  if (store.reloadItem && store.reloadItem !== item.id) return { error: `${found[1].name} só pode ser recarregada por outro item.` };
  const source = String(reload.sourceItem ?? "").trim() || String(targetItem.system.ammo ?? "").trim();
  const isMagazineGun = Boolean(source) && Boolean(targetItem.system.magazine);
  if (isMagazineGun && reload.full) {
    // 1 unidade do estoque marcada como pente é o pente inteiro (vale a capacidade da arma)
    const magazine = findStock(actor.items, source).find(entry => entry.item.system.magazine);
    if (magazine) return prepareMagazineReload(targetItem, found, store, magazine);
    return prepareLooseSwap(actor, targetItem, found, store, source);
  }
  const plan = reloadPlan(store, reload);
  if (plan.error) return { error: `${found[1].name}: ${plan.error}` };
  let amount = plan.amount;
  if (source) {
    const available = Math.floor(isMagazineGun ? looseAvailable(actor, source) : stockAvailable(actor.items, source));
    if (available <= 0) return { error: `Sem ${source} para recarregar ${found[1].name}.` };
    amount = Math.min(amount, available); // recarrega o que houver
  }
  return { targetItem, key: found[0], activity: found[1], store, amount, source, looseOnly: isMagazineGun };
}

/**
 * Arma de pente sem pente no inventário: carrega do estoque de munição solta, e as munições que estavam na arma
 * viram um pente novo (a menos que ela estivesse vazia). Pergunta antes se o pente novo ficaria com menos do que a arma já tinha.
 */
async function prepareLooseSwap(actor, targetItem, found, store, source) {
  const capacity = store.max, loaded = store.value, fmt = number => Math.round(number * 100) / 100;
  if (capacity <= 0) return { error: `${found[1].name}: defina a capacidade para trocar o pente.` };
  if (loaded >= capacity) return { error: `${found[1].name}: já está cheio.` };
  const available = Math.floor(looseAvailable(actor, source));
  if (available <= 0) return { error: `Sem ${source} para recarregar ${found[1].name}.` };
  const newLoaded = Math.min(capacity, available);
  if (loaded > 0 && newLoaded <= loaded) {
    const ok = await confirmDialog({
      title: "Trocar o pente", yes: "Trocar",
      content: `<div class="zero-dialog"><p>${esc(found[1].name)} tem <b>${fmt(loaded)}</b> e o estoque de ${esc(source)} só permite carregar <b>${fmt(newLoaded)}</b>.</p><p>Trocar mesmo assim? As ${fmt(loaded)} atuais viram um pente novo no inventário.</p></div>`
    });
    if (!ok) return { cancelled: true };
  }
  return { mode: "swap", targetItem, key: found[0], activity: found[1], store, amount: newLoaded, newLoaded, returned: loaded, source };
}

/**
 * Recarga por pente: o pente do estoque entra inteiro (até a capacidade da arma); o que sobrar vira munição solta (sem a função
 * pente); as munições que já estavam na arma voltam para um pente novo da mesma munição. Pergunta antes se os valores diferem.
 */
async function prepareMagazineReload(targetItem, found, store, magazine) {
  const capacity = store.max, loaded = store.value, inside = magazine.value, fmt = number => Math.round(number * 100) / 100;
  if (capacity <= 0) return { error: `${found[1].name}: defina a capacidade para usar pentes.` };
  if (loaded >= capacity && inside <= loaded) return { error: `${found[1].name}: já está cheio.` };
  const newLoaded = Math.min(capacity, inside), remainder = Math.max(0, inside - capacity);
  if (inside !== capacity) {
    const ok = await confirmDialog({
      title: "Pente diferente da arma", yes: "Carregar",
      content: `<div class="zero-dialog"><p>O pente tem <b>${fmt(inside)}</b> e ${esc(found[1].name)} comporta <b>${fmt(capacity)}</b>.</p><p>Carregar <b>${fmt(newLoaded)}</b>${remainder ? ` e manter <b>${fmt(remainder)}</b> como munição solta (sem a função pente)` : ""}?</p></div>`
    });
    if (!ok) return { cancelled: true };
  }
  return { mode: "magazine", targetItem, key: found[0], activity: found[1], store, amount: newLoaded, magazineItem: magazine.item, magazineActivityId: magazine.activityId, newLoaded, remainder, returned: loaded };
}

/** Cópia de um item (sem id) para criar o pente devolvido. */
const itemCopy = item => {
  const data = item.toObject?.() ?? { name: item.name, type: item.type, img: item.img, system: JSON.parse(JSON.stringify(item.system)) };
  delete data._id; return data;
};

async function applyMagazineReload(actor, item, activity, reloading) {
  const { targetItem, key, magazineItem, magazineActivityId, newLoaded, remainder, returned } = reloading;
  const round = value => Math.round(value * 1e6) / 1e6;
  await targetItem.update({ [`system.activities.${key}.consumable.value`]: round(newLoaded) });
  if (remainder > 0) await magazineItem.update({ "system.magazine": false, [`system.activities.${magazineActivityId}.consumable.value`]: round(remainder) });
  else { await magazineItem.update({ [`system.activities.${magazineActivityId}.consumable.value`]: 0 }); markExhausted(magazineItem, magazineActivityId); }
  if (returned > 0) {
    const copy = itemCopy(magazineItem);
    copy.system.magazine = true; copy.system.quantity = 1; copy.system.containerId = "";
    copy.system.activities[magazineActivityId].consumable.value = round(returned);
    await actor.createEmbeddedDocuments("Item", [copy]);
  }
  const fmt = number => Math.round(number * 100) / 100;
  await chat(actor, `${item.name}: ${activity.name}`, `<p>${esc(reloading.activity.name)}: pente de <b>${fmt(newLoaded)}</b> carregado${remainder ? ` · ${fmt(remainder)} ficaram soltas` : ""}${returned ? ` · ${fmt(returned)} voltaram para um pente` : ""}</p>`, { kind: "activity" });
  return { reload: true, magazine: true, amount: newLoaded, value: newLoaded };
}

/** Troca de pente com munição solta: guarda as munições da arma num pente novo e carrega a arma gastando do estoque. */
async function applyLooseSwap(actor, item, activity, reloading) {
  const { targetItem, key, newLoaded, returned, source } = reloading, round = value => Math.round(value * 1e6) / 1e6, fmt = number => Math.round(number * 100) / 100;
  if (returned > 0) {
    const template = looseStock(actor, source)[0];
    if (template) {
      const copy = itemCopy(template.item);
      copy.system.magazine = true; copy.system.quantity = 1; copy.system.containerId = ""; copy.system.equipped = false;
      const store = copy.system.activities[template.activityId].consumable;
      store.value = round(returned); store.max = Math.max(n(store.max), round(returned));
      await actor.createEmbeddedDocuments("Item", [copy]);
    }
  }
  await consumeLoose(actor, source, newLoaded);
  await targetItem.update({ [`system.activities.${key}.consumable.value`]: round(newLoaded) });
  await chat(actor, `${item.name}: ${activity.name}`, `<p>${esc(reloading.activity.name)}: <b>${fmt(newLoaded)}</b> carregada(s) de ${esc(source)}${returned ? ` · ${fmt(returned)} guardada(s) num pente novo` : ""}</p>`, { kind: "activity" });
  return { reload: true, swap: true, amount: newLoaded, value: newLoaded };
}

async function applyReload(actor, item, activity, reloading) {
  if (reloading.mode === "magazine") return applyMagazineReload(actor, item, activity, reloading);
  if (reloading.mode === "swap") return applyLooseSwap(actor, item, activity, reloading);
  if (reloading.source) { if (reloading.looseOnly) await consumeLoose(actor, reloading.source, reloading.amount); else await consumeStock(actor, reloading.source, reloading.amount); }
  const after = Math.round((reloading.store.value + reloading.amount) * 1e6) / 1e6;
  await reloading.targetItem.update({ [`system.activities.${reloading.key}.consumable.value`]: after });
  const where = reloading.targetItem === item ? "" : `${esc(reloading.targetItem.name)} · `;
  await chat(actor, `${item.name}: ${activity.name}`, `<p>${where}${esc(reloading.activity.name)}: <b>+${fmtNumber(reloading.amount)}</b> → ${fmtNumber(after)}${reloading.store.max > 0 ? ` / ${fmtNumber(reloading.store.max)}` : ""}</p>`, { kind: "activity" });
  return { reload: true, amount: reloading.amount, value: after };
}

export async function useActivity(actor, item, activityId, options = {}) {
  // Item ligado a uma dura-mater (kit): pergunta se também fará o teste dela (a menos que o teste já tenha chamado o item)
  const linked = !options.called && !options.skipLink ? String(item.system?.linkedDura ?? "") : "";
  const wantsTest = linked && TREE_INDEX.duras[linked] ? await confirmDialog({ title: `${item.name}: ${item.system.activities?.[activityId]?.name ?? ""}`, yes: "Fazer o teste", no: "Só usar o item", defaultYes: true, content: `<div class="zero-dialog"><p>Fazer também um teste de <b>${esc(TREE_INDEX.duras[linked].name)}</b>?</p></div>` }) : false;
  const result = await runActivity(actor, item, activityId, options);
  if (!options.called) await settleExhaustedItems(actor);
  if (wantsTest && result) await actor.rollDura(linked, { postToChat: true });
  return result;
}

/**
 * Usa uma atividade: rola o que for preciso e publica o cartão com os botões de confirmar sucesso e de aplicar.
 * @param advantage vantagens líquidas informadas pelo jogador (testes de acerto)
 * @param called true quando a atividade foi chamada por outra: não conjura de novo, não cobra o custo-base do item
 *   e não gasta outra ação (só o custo próprio da atividade, se houver)
 * @param parentPendingId aplicação pendente da atividade que chamou: se ela já rolou acerto, o resultado é reaproveitado
 * @param label sufixo do título do cartão (ex.: "2/3" nos ataques de um multi-ataque)
 * @param consumeChoice "consume" | "skip": decide o consumo sem perguntar (usado pelo multi-ataque)
 * @param attackChoices { [idDoAtaque]: { advantage, spec, consume } } respostas já dadas ao multi-ataque (sem perguntar)
 * @param prepared resultado de prepareActivityUse (a conjuração prepara antes de cobrar a essência)
 */
async function runActivity(actor, item, activityId, { advantage = 0, baseCostPaid = false, called = false, parentPendingId = null, spec = null, label = "", consumeChoice = null, attackChoices = null, prepared = null, rollMode = null } = {}) {
  const activity = item?.system?.activities?.[activityId];
  if (!activity) return warn("A atividade selecionada não existe mais.");
  if (activityLocked(item.system, activity)) return warn(`${activity.name}: libere antes a melhoria «${item.system.upgrades?.[Number(activity.upgrade)]?.name ?? activity.upgrade}».`);
  if (!actor.checkActionAllowed()) return null;
  const blocked = actor.playBlockedReason();
  if (blocked) return warn(blocked);
  const cost = activity.cost ?? { resource: "none", mode: "item", amount: 0 };
  const lightOff = activity.type === "light" && isLit(item, activityId); // apagar a luz não custa nada
  const totalCost = lightOff ? 0 : activityResourceCost(cost, item.system, { baseCostPaid: called ? true : baseCostPaid });
  if (cost.resource === "essence" && totalCost > 0) {
    const essence = n(actor.system.magic?.essence?.value);
    if (essence < totalCost) return warn(`Essência insuficiente: a atividade custa ${totalCost}.`);
  }
  if (cost.resource === "stamina" && totalCost > 0) {
    const stamina = n(actor.system.resources?.stamina?.value);
    if (stamina < totalCost) return warn(`Stamina insuficiente: a atividade custa ${totalCost}.`);
  }
  const type = activity.type;

  // Consumível, multi-ataque e recarga: tudo é validado e perguntado antes de cobrar qualquer coisa
  const store = consumableState(activity);
  let prep = prepared;
  if (!prep) {
    prep = await prepareActivityUse(actor, item, activity, { consumeChoice, attackChoices });
    if (!prep) return null;
    if (prep.error) return warn(prep.error);
  }
  const consumed = store && store.amount > 0 && prep.consume === "consume" ? n(prep.amount, store.amount) : 0;
  const multi = prep.multi ?? null, reloading = prep.reload ?? null;
  const attribute = attributeFor(item, activity);
  const data = rollDataFor(actor, item, attribute);
  const rolls = [];
  if (!called && !lightOff) await spendActivation(actor, activity.activation);
  if (cost.resource === "essence" && totalCost > 0) {
    await actor.update({ "system.magic.essence.value": n(actor.system.magic.essence.value) - totalCost });
  } else if (cost.resource === "stamina" && totalCost > 0) {
    await actor.update({ "system.resources.stamina.value": n(actor.system.resources.stamina.value) - totalCost });
  }
  if (consumed) { await item.update({ [`system.activities.${activityId}.consumable.value`]: Math.round((store.value - consumed) * 1e6) / 1e6 }); markExhausted(item, activityId); }
  if (activity.cost?.resource === "item" && n(activity.cost.amount) > 0 && !prep.skipItemCost) await consumeStock(actor, String(activity.cost.item ?? ""), n(activity.cost.amount));
  const remaining = store ? Math.round((store.value - consumed) * 1e6) / 1e6 : null;
  if (type === "multiattack") return runMultiAttack(actor, item, activity, multi, { store, remaining });
  if (type === "reload") {
    const animation = animationFor(item, activity); // só o som da recarga
    if (animation) playActivityAnimation({ animation, attacker: actor, target: actor, hit: true });
    return applyReload(actor, item, activity, reloading);
  }
  if (type === "light") return useLightActivity(actor, item, activity);
  if (type === "summon") return useSummonActivity(actor, item, activity, prep.summon);
  if (prep.zonePoint) await startArea(actor, item, activity, prep.zonePoint, animationFor(item, activity)); // animação e sinalizador da área; fica em campo se tiver duração
  if (type === "utility" && !prep.zonePoint) { // utilidades só animam/soam se tiverem animação ou som escolhidos (ex.: Burburinho)
    const animation = animationFor(item, activity);
    // itens do compêndio: o que é «no alvo» vai para o token marcado, se houver
    const marked = animation?.scene ? [...(game.user.targets ?? [])][0]?.actor : null;
    if (animation) playActivityAnimation({ animation, attacker: actor, target: marked ?? actor, hit: true });
  }
  if (type === "utility" && String(activity.roll?.formula ?? "").trim()) {
    const rolled = await evalFormula(activity.roll.formula, data);
    if (!rolled) { ui.notifications.warn(`${item.name}: fórmula de rolagem inválida.`); return null; }
    await chat(actor, `${item.name}: ${activity.name}`, `<p>Rolagem: ${esc(rolled.formula)} = <b>${rolled.total}</b></p>${activity.roll.note ? `<p><small>${esc(activity.roll.note)}</small></p>` : ""}`, { rolls: [rolled.roll], kind: "activity" });
    return { rolled: true, total: rolled.total };
  }

  let attack = null, damage = null, heal = null, effects = [], save = null, confirmationId = null, confirmDura = null, inherited = false;
  const selfTarget = activity.target?.type === "self";
  const parent = parentPendingId ? (actor.system.pendingAttacks ?? []).find(entry => entry.id === parentPendingId) ?? null : null;
  const reused = called ? inheritedAttack(activity, parent) : null;
  if (reused) { attack = clone(reused); inherited = true; }
  else if (activityRollsHit(activity)) {
    confirmDura = activity.attack?.skill || (item.type === "spell" ? CONFIRM_DURA.spell : CONFIRM_DURA.weapon);
    const label = attribute === "acuidade" ? "acuidade" : attribute === "conjuracao" ? "conj" : (ATTRIBUTE_ABBR[attribute] ?? "atr").toLowerCase();
    attack = await actor.rollDura(confirmDura, {
      advantage, postToChat: false, allowPassive: true, attack: true, spec: spec || activity.attack?.spec || null, attributeMod: weaponModifier(attribute, actor.modifiers()),
      attributeLabel: label, bonus: n(activity.attack?.bonus), confirm: true
    });
    if (!attack) return null;
    rolls.push(attack.roll);
    confirmationId = attack.confirmationId;
  }
  if (["attack", "damage", "save"].includes(type)) { damage = await rollDamageParts(activity, data); rolls.push(...damage.rolls); }
  if (type === "save") {
    const dc = await evalFormula(activity.save?.dc || "10 + @mag + @conj", data);
    save = { dc: dc?.total ?? 10, dura: activity.save?.dura || CONFIRM_DURA.save, onSuccess: activity.save?.onSuccess ?? "none" };
    if (dc) rolls.push(dc.roll);
    confirmDura = save.dura;
    confirmationId = await actor.createPendingConfirmation(save.dura);
  }
  if (type === "heal") { heal = await evalFormula(activity.heal?.formula, data); if (heal) rolls.push(heal.roll); }
  if (type === "effect") { const evaluated = await evaluateEffects(activity, data, item); effects = evaluated.effects; rolls.push(...evaluated.rolls); }

  const pending = {
    id: randomID(), kind: type, itemName: item.name, activityName: activity.name, attackerName: actor.name, createdAt: n(game.time?.worldTime),
    melee: inherited ? Boolean(parent?.melee) : Boolean(activity.attack?.melee),
    requiresHit: type !== "attack" && Boolean(attack), calledBy: called ? parent?.id ?? null : null,
    attack: attack ? {
      total: attack.total, critical: attack.critical, fumble: attack.fumble, dice: attack.dice, chosen: attack.chosen,
      mode: attack.mode, criticalTarget: attack.criticalTarget, requiredCriticalDice: attack.requiredCriticalDice
    } : null,
    damage: damage ? { applies: activity.damage?.applies ?? "both", parts: damage.parts } : null,
    heal: heal ? { total: heal.total } : null, effects, save, applied: [],
    animation: prep.zonePoint ? null : animationFor(item, activity) // atividade de área já animou no ponto escolhido
  };
  const needsApply = ["attack", "damage", "save", "heal", "effect"].includes(type);
  if (needsApply && !(selfTarget && ["heal", "effect"].includes(type))) {
    await actor.update({ "system.pendingAttacks": [...(actor.system.pendingAttacks ?? []), pending].slice(-100) });
  }

  // cartão
  let body = "";
  if (attack && inherited) body += `<p>Acerto do ataque: <b>${n(attack.total)}</b></p>`;
  else if (attack) body += testBodyHtml({ ...attack, parts: attack.parts, notes: attack.notes, hideDc: true });
  if (save) body += `<p>Salvaguarda: CD <b>${save.dc}</b></p>`;
  if (damage?.parts.length) body += `<ul class="zero-damage">${damageLines(damage.parts)}</ul>${damage.parts.length > 1 ? `<p>Dano total: <b>${damage.total}</b></p>` : ""}`;
  if (heal) body += `<p>Cura: ${esc(heal.formula)} = <b>${heal.total}</b></p>`;
  if (effects.length) body += `<ul>${effects.map(effect => `<li>${effectText(effect)}</li>`).join("")}</ul>`;
  if (activity.description) body += `<div class="zero-rich">${activity.description}</div>`;
  if (store) body += consumableLine(activity, store, remaining);
  const buttons = [];
  if (confirmationId) buttons.push(chatButton({ attr: "zero-success", value: confirmationId, actorUuid: actor.uuid, extra: 'data-gm-only="true"', label: `Confirmar ${attack ? "acerto" : "uso"}: ${TREE_INDEX.duras[confirmDura]?.name ?? "dura-mater"}` }));
  if (needsApply && !(selfTarget && ["heal", "effect"].includes(type))) {
    const label = { attack: "Aplicar dano", damage: "Aplicar dano", save: "Aplicar", heal: "Aplicar cura", effect: "Aplicar efeito" }[type];
    buttons.push(chatButton({ attr: "zero-apply", value: pending.id, actorUuid: actor.uuid, extra: 'data-gm-only="true"', label })); // aplicar dano/efeitos é coisa do mestre
  }
  const calledIds = Object.keys(activity.calls ?? {}).filter(id => id !== activityId && activity.calls[id]);
  for (const calledId of calledIds) {
    const child = item.system.activities?.[calledId];
    if (child) buttons.push(chatButton({ attr: "zero-call", value: calledId, actorUuid: actor.uuid, itemUuid: item.uuid, extra: `data-parent-pending="${esc(pending.id)}"`, label: `Usar: ${child.name || "Atividade"}` }));
  }
  // Armas com atividade de recarga (armas de fogo) recarregam pela própria atividade: sem botão de reabastecer no chat
  if (store && !hasReloadActivity(item, activityId)) buttons.push(refillButton(actor, item, activityId));
  if (buttons.length) body += `<div class="zero-chat-actions">${buttons.join("")}</div>`;
  await chat(actor, `${item.name}: ${activity.name}${label ? ` (${label})` : ""}`, body || "<p>Atividade usada.</p>", { rolls, kind: type === "attack" ? "attack" : "activity", rollMode });

  if (selfTarget && ["heal", "effect"].includes(type)) await performApplication({ attacker: actor, pending, target: actor, decision: { woundIndex: -1 } });
  return { pending, attack, damage };
}

/* ------------------------------------------------------------------ */
/* Aplicação ao alvo                                                    */
/* ------------------------------------------------------------------ */

const targetsOfUser = () => [...new Set([...(game.user.targets ?? [])].map(token => token.actor).filter(isZeroActor))];

function defenseOf(target) {
  return {
    armorClass: n(target.system.defense?.armorClass, 10),
    evasion: target.system.fx?.evasionDisabled ? 0 : n(target.system.defense?.evasion, 10)
  };
}

/** Resultado do acerto contra este alvo, já com as condições dele (Caído, Paralisado, Inconsciente). */
const attackOutcome = (pending, target, total, critical) => attackResult(total, critical, defenseOf(target), targetConditionOnAttack(target.system.fx, { melee: Boolean(pending.melee) }));

function previewDamage(pending, target, multiplier = 1) {
  return resolveDamage(pending.damage?.parts ?? [], {
    reduction: n(target.system.defense?.reductionPercent), physical: isPhysicalDamage, multiplier, flat: n(target.system.defense?.flatReduction) + n(target.system.guard),
    resistAll: Boolean(target.system.fx?.resistAll)
  });
}

const hasDetectionSense = actor => Object.values(actor.system.senses ?? {}).some(sense => sense && n(sense.distance, 1) >= 0);

async function attackAgainstTarget(pending, attacker, target) {
  const attack = pending.attack;
  let targetAdvantage = n(target.system.fx?.attacked) + targetConditionOnAttack(target.system.fx, { melee: Boolean(pending.melee) }).advantage;
  if ((target.system.conditions?.active ?? []).includes("invisivel") && hasDetectionSense(attacker)) targetAdvantage = Math.min(0, targetAdvantage + 1);
  const originalNet = attack.mode === "advantage" ? attack.dice.length - 1 : attack.mode === "disadvantage" ? 1 - attack.dice.length : 0;
  const net = originalNet + targetAdvantage;
  const count = 1 + Math.abs(net);
  const dice = attack.dice.slice(0, count);
  while (dice.length < count) {
    const roll = await new (RollClass())("1d20").evaluate();
    dice.push(integer(roll.total));
  }
  const chosen = net < 0 ? Math.min(...dice) : Math.max(...dice);
  const modifier = n(attack.total) - n(attack.chosen);
  const critical = dice.filter(value => value >= integer(attack.criticalTarget, 20)).length >= integer(attack.requiredCriticalDice, dice.length);
  return { ...attack, dice, chosen, total: chosen + modifier, critical, mode: net < 0 ? "disadvantage" : net > 0 ? "advantage" : "normal", targetAdvantage };
}

/** Pergunta ao usuário o que aplicar neste alvo. Retorna a decisão ou null (cancelado). */
async function askDecision(pending, target, attacker) {
  const seeDamage = game.user.isGM || target.isOwner; // o dano real só aparece para o mestre e para o dono do alvo
  const head = `<p><b>${esc(pending.itemName)} — ${esc(pending.activityName)}</b><br>Alvo: <b>${esc(target.name)}</b>${pending.applied?.includes(target.uuid) ? " <i>(já aplicado antes)</i>" : ""}</p>`;
  let body = "", applyLabel = "Aplicar";
  const kind = pending.kind;
  let targetAttack = null, hitMissed = false;
  if (kind !== "attack" && pending.requiresHit && pending.attack) {
    // "Exige acerto": o resultado do acerto é comparado com a CA/Evasão deste alvo; errou, não aplica (só o mestre força).
    targetAttack = await attackAgainstTarget(pending, attacker, target);
    const defense = defenseOf(target), result = attackOutcome(pending, target, targetAttack.total, targetAttack.critical);
    hitMissed = !result.hit;
    body += `<p>Acerto <b>${targetAttack.total}</b> · CA ${defense.armorClass} · Evasão ${defense.evasion} → <b>${result.hit ? (result.automatic ? "acerta (automático)" : "acerta") : "erra"}</b>${result.hit && result.critical ? " · crítico" : ""}</p>`;
  }
  if (kind === "attack") {
    targetAttack = await attackAgainstTarget(pending, attacker, target);
    const defense = defenseOf(target), result = attackOutcome(pending, target, targetAttack.total, targetAttack.critical), dmg = previewDamage(pending, target);
    const diceText = targetAttack.targetAdvantage ? `<p>Condição do alvo: ${targetAttack.targetAdvantage > 0 ? "vantagem" : "desvantagem"} para quem ataca · dados ${targetAttack.dice.join(", ")}</p>` : "";
    body = `${diceText}<p>Acerto <b>${targetAttack.total}</b> · CA ${defense.armorClass} · Evasão ${defense.evasion} → <b>${result.hit ? (result.tier === "stamina" ? "acerta (Stamina)" : "acerta (Stamina e Vida)") : "erra"}</b>${result.hit && result.critical ? " · crítico" : ""}${result.automatic ? " · automático" : ""}</p>${result.hit && seeDamage ? `<p>Dano final: <b>${dmg.final}</b>${target.system.fx?.resistAll ? " (resistência a todo dano)" : dmg.lines.some(line => line.reduction) ? ` (redução física ${dmg.lines.find(line => line.reduction).reduction}%)` : ""}</p>` : ""}`;
    applyLabel = result.hit ? "Aplicar dano" : "Aplicar mesmo assim";
  } else if (kind === "damage") {
    const dmg = previewDamage(pending, target);
    body = seeDamage ? `<p>Dano final: <b>${dmg.final}</b>${dmg.raw !== dmg.final ? ` (antes da redução: ${dmg.raw})` : ""}</p>` : "<p>O dano será aplicado ao alvo.</p>";
    applyLabel = "Aplicar dano";
  } else if (kind === "save") {
    body = `<p>CD da salvaguarda: <b>${pending.save.dc}</b></p><label class="check"><input type="radio" name="save" value="fail" checked> O alvo falhou na salvaguarda</label><label class="check"><input type="radio" name="save" value="pass"> O alvo passou na salvaguarda${pending.save.onSuccess === "half" ? " (metade do dano)" : " (sem dano)"}</label>${pending.damage?.parts.length ? `<p>Dano inteiro: <b>${previewDamage(pending, target).final}</b></p>` : ""}`;
  } else if (kind === "heal") {
    const wounds = woundOptions(target.system.damageLog);
    body = `<p>Cura: <b>${pending.heal.total}</b></p><label>Qual ferida recebe a cura?<select name="wound"><option value="-1">Nenhuma (apenas Vida)</option>${wounds.map(w => `<option value="${w.index}">${esc(w.source || "Ferida")}${w.reason ? ` — ${esc(w.reason)}` : ""} (faltam ${Math.round(n(w.remaining) * 10) / 10})${w.treated ? " · tratada" : ""}</option>`).join("")}</select></label>
      <label class="check"><input type="checkbox" name="treat"> Registrar como tratamento da ferida</label>
      <label class="check"><input type="checkbox" name="short"> Bônus de descanso curto</label><label class="check"><input type="checkbox" name="long"> Bônus de descanso longo</label>`;
    applyLabel = "Aplicar cura";
  } else if (kind === "effect") {
    body = `<ul>${pending.effects.map(effect => `<li>${effectText(effect)}</li>`).join("")}</ul>`;
    applyLabel = "Aplicar efeito";
  }
  const canApply = !hitMissed || game.user.isGM;
  if (hitMissed) applyLabel = "Aplicar mesmo assim";
  const result = await selectDialog({
    title: "Aplicar", defaultButton: canApply ? "apply" : "skip",
    content: `<div class="zero-dialog">${head}${body}</div>`,
    buttons: { ...(canApply ? { apply: { label: applyLabel } } : {}), ...(game.user.isGM ? { visual: { label: "Só animação" } } : {}), skip: { label: "Pular este alvo" } }
  });
  if (result?.key === "visual") {
    // mostra a animação (e o «Errou!») sem aplicar nada nem causar dano
    const pick = await selectDialog({ title: "Só animação", defaultButton: "hit", content: `<div class="zero-dialog"><p>Mostrar a animação em <b>${esc(target.name)}</b> como:</p></div>`, buttons: { hit: { label: "Acerto" }, miss: { label: "Erro" }, cancel: { label: "Cancelar" } } });
    if (!pick || pick.key === "cancel") return null;
    return { visualOnly: true, hit: pick.key === "hit" };
  }
  if (result?.key !== "apply") return null;
  const form = result.data;
  return {
    save: form?.get("save") ?? "fail", woundIndex: integer(form?.get("wound") ?? -1, -1), treat: form?.get("treat") === "on",
    short: form?.get("short") === "on", long: form?.get("long") === "on", force: result.key === "apply" && (kind === "attack" || hitMissed),
    ...(targetAttack ? { attackTotal: targetAttack.total, attackCritical: targetAttack.critical } : {})
  };
}

/** Botão "Aplicar" do chat: usa os tokens selecionados agora e pergunta antes de aplicar em cada um. */
/**
 * Rodada de uma área em campo: rola de novo o dano da atividade (e os efeitos encadeados, como «Congelamento +1») e aplica em cada criatura
 * dentro da área. Só o mestre chama (pelo botão do cartão da rodada). Retorna quantas criaturas foram atingidas.
 */
export async function applyZoneRound(actor, item, activity, targets) {
  if (activity?.type !== "damage") return 0;
  const data = rollDataFor(actor, item, attributeFor(item, activity));
  const damage = await rollDamageParts(activity, data);
  const chained = [];
  for (const id of Object.keys(activity.calls ?? {}).filter(key => activity.calls[key])) {
    const link = item.system.activities?.[id];
    if (link?.type === "effect") { const evaluated = await evaluateEffects(link, data, item); chained.push({ activity: link, effects: evaluated.effects }); }
  }
  const base = { itemName: item.name, attackerName: actor.name, createdAt: n(game.time?.worldTime), melee: false, requiresHit: false, attack: null, heal: null, save: null, applied: [], animation: null };
  const pending = { ...base, id: randomID(), kind: "damage", activityName: activity.name, damage: { applies: activity.damage?.applies ?? "both", parts: damage.parts }, effects: [] };
  let applied = 0;
  for (const target of targets) {
    if (await performApplication({ attacker: actor, pending, target, decision: {} }) !== false) applied += 1;
    for (const link of chained) await performApplication({ attacker: actor, pending: { ...base, id: randomID(), kind: "effect", activityName: link.activity.name, damage: null, effects: link.effects }, target, decision: {} });
  }
  return applied;
}

export async function applyPending(actor, pendingId) {
  const pending = (actor.system.pendingAttacks ?? []).find(entry => entry.id === pendingId);
  if (!pending) return warn("Esta aplicação não está mais disponível.");
  const targets = targetsOfUser();
  if (!targets.length) return warn("Selecione um alvo (clique no token) e aplique de novo.");
  let applied = 0;
  for (const target of targets) {
    const decision = await askDecision(pending, target, actor);
    if (!decision) continue;
    if (decision.visualOnly) { playActivityAnimation({ animation: pending.animation, attacker: actor, target, hit: decision.hit }); continue; }
    try {
      const done = (target.isOwner || game.user.isGM)
        ? await performApplication({ attacker: actor, pending, target, decision })
        : await requestGM("applyActivity", { attackerUuid: actor.uuid, pendingId, targetUuid: target.uuid, decision });
      if (done !== false) applied += 1;
    } catch (error) {
      console.error("Zero | Falha ao aplicar.", error);
      ui.notifications.error(`Não foi possível aplicar em ${target.name}: ${error.message}`);
    }
  }
  return applied;
}

async function markApplied(attacker, pendingId, targetUuid) {
  const list = clone(attacker.system.pendingAttacks ?? []);
  const entry = list.find(item => item.id === pendingId);
  if (!entry) return;
  entry.applied = [...new Set([...(entry.applied ?? []), targetUuid])];
  await attacker.update({ "system.pendingAttacks": list });
}

/** Executa a aplicação (exige permissão de escrita no alvo: dono ou mestre). */
export async function performApplication({ attacker, pending, target, decision = {} }) {
  const kind = pending.kind;
  const sys = target.system;
  const lines = [];
  let evadeSuccess = false;
  let evadeAraId = null;
  if (kind !== "attack" && pending.requiresHit && pending.attack) {
    const total = n(decision.attackTotal, pending.attack.total), critical = decision.attackCritical ?? pending.attack.critical;
    if (!attackOutcome(pending, target, total, critical).hit && !decision.force) {
      playActivityAnimation({ animation: pending.animation, attacker, target, hit: false });
      await chat(attacker, `${pending.itemName}: ${pending.activityName}`, `<p><b>${esc(target.name)}</b>: errou (acerto ${total}) · nada foi aplicado</p>`, { kind: "applied" });
      return false;
    }
  }
  let animationHit = true, animationCrit = false;
  if (["attack", "damage", "save"].includes(kind) && pending.damage) {
    let tier = null, multiplier = 1, attackCrit = false;
    if (kind === "attack") {
      const attackTotal = n(decision.attackTotal, pending.attack.total);
      const attackCritical = decision.attackCritical ?? pending.attack.critical;
      const result = attackOutcome(pending, target, attackTotal, attackCritical);
      attackCrit = result.hit && result.critical;
      tier = result.hit ? result.tier : (decision.force ? "stamina" : "miss");
      animationHit = tier !== "miss"; animationCrit = attackCrit;
      if (result.hit && !result.automatic && attackTotal > n(target.system.defense?.armorClass, 10)) {
        evadeSuccess = true;
        evadeAraId = TREE_INDEX.duras?.evasao?.araId ?? null;
      }
    } else if (kind === "save") multiplier = saveMultiplier(decision.save, pending.save?.onSuccess);
    const where = damageTargets(kind, pending.damage.applies, tier);
    const dmg = resolveDamage(pending.damage.parts, { reduction: n(sys.defense?.reductionPercent), physical: isPhysicalDamage, multiplier, resistAll: Boolean(sys.fx?.resistAll), flat: n(sys.defense?.flatReduction) + n(sys.guard) });
    const updates = {};
    if (n(sys.guard) > 0 && dmg.flat > 0) updates["system.guard"] = 0; // a guarda do escudo vale para um dano
    if (evadeSuccess) {
      updates["system.skillTree.duras.evasao.successPoints"] = integer(target.system.skillTree?.duras?.evasao?.successPoints) + 1;
      if (evadeAraId) updates[`system.skillTree.aracnoids.${evadeAraId}.successPoints`] = integer(target.system.skillTree?.aracnoids?.[evadeAraId]?.successPoints) + 1;
    }
    if (where.stamina && dmg.final) updates["system.resources.stamina.value"] = Math.max(0, n(sys.resources.stamina.value) - dmg.final);
    let tempAbsorbed = 0;
    if (where.life && dmg.final) {
      const built = target._lifeDamageUpdate(dmg.final, { source: attacker.name, reason: pending.itemName, damageType: pending.damage.parts[0]?.type ?? "" });
      if (built) { Object.assign(updates, built.updates); tempAbsorbed = built.absorbed; }
    }
    if (Object.keys(updates).length) await target.update(updates);
    const reduced = dmg.lines.find(line => line.reduction && line.final !== line.scaled);
    if (tier === "miss") lines.push(`<b>${esc(target.name)}</b>: errou (acerto ${n(decision.attackTotal, pending.attack.total)})`);
    else lines.push(`<b>${esc(target.name)}</b>: ${where.stamina ? `−${dmg.final} Stamina` : ""}${where.stamina && where.life ? " e " : ""}${where.life ? `−${dmg.final} Vida` : ""}${reduced ? ` (redução ${reduced.reduction}%)` : ""}${dmg.flat ? ` · −${dmg.flat} pela armadura/guarda` : ""}${tempAbsorbed ? ` · ${Math.round(tempAbsorbed * 100) / 100} absorvido pela vida temporária` : ""}${attackCrit ? " · crítico" : ""}${kind === "save" ? ` · salvaguarda ${decision.save === "pass" ? "passou" : "falhou"}` : ""}`);
  }
  if (kind === "heal" && pending.heal) {
    const amount = n(pending.heal.total);
    if (integer(decision.woundIndex, -1) >= 0) {
      const healed = await target.healInjury(decision.woundIndex, amount, { treat: decision.treat, short: decision.short, long: decision.long });
      lines.push(`<b>${esc(target.name)}</b>: ferida curada em ${healed}${decision.treat ? " (tratada)" : ""}`);
    } else {
      await target.applyHealing(amount);
      lines.push(`<b>${esc(target.name)}</b>: +${amount} Vida`);
    }
  }
  if (kind === "effect") {
    for (const effect of pending.effects ?? []) {
      if (effect.kind === "aspect" && COUNTER_DEFINITIONS[effect.aspect]) await target.adjustCounter(effect.aspect, effect.delta);
      else if (effect.kind === "stamina") await target._applyStaminaDelta(effect.delta);
      else if (effect.kind === "life") { if (effect.delta < 0) await target.applyLifeDamage(-effect.delta, { source: attacker.name, reason: pending.itemName }); else await target.applyHealing(effect.delta); }
      else if (effect.kind === "condition") {
        await target.setCondition(effect.condition, effect.mode !== "remove");
        if (effect.mode === "remove") await target.clearEffectTimer("condition", effect.condition); // a duração (em rodadas) acaba sozinha no combate
        else if (n(effect.rounds) > 0) await target.addEffectTimer({ kind: "condition", key: effect.condition, rounds: effect.rounds, unit: effect.unit, label: CONDITIONS.find(entry => entry.id === effect.condition)?.name ?? effect.condition, source: `${attacker.name}: ${pending.itemName}` });
        else await target.clearEffectTimer("condition", effect.condition); // sem duração: fica até remover
      }
      else if (effect.kind === "guard") await target.update({ "system.guard": effect.delta });
      else if (effect.kind === "temp") await target.grantTempLife(effect.delta, { mode: effect.mode === "add" ? "add" : "highest" });
      else if (effect.kind === "mark") await target.addMark({ name: effect.markName, uses: effect.uses, duration: effect.duration, note: effect.note, rounds: effect.rounds, unit: effect.unit, source: `${attacker.name}: ${pending.itemName}` });
    }
    lines.push(`<b>${esc(target.name)}</b>: ${(pending.effects ?? []).map(effectText).join(", ")}`);
  }
  playActivityAnimation({ animation: pending.animation, attacker, target, hit: animationHit, crit: animationCrit });
  await markApplied(attacker, pending.id, target.uuid);
  // Dano real (Vida/Stamina): só o mestre e quem controla o alvo recebem a mensagem; os demais veem apenas a animação.
  const damaged = (["attack", "damage", "save"].includes(kind) && animationHit && Boolean(pending.damage)) || (kind === "effect" && (pending.effects ?? []).some(effect => ["life", "stamina"].includes(effect.kind) && n(effect.delta) < 0));
  if (lines.length) await chat(attacker, `${pending.itemName}: ${pending.activityName}`, `<p>${lines.join("<br>")}</p>`, { kind: "applied", ...(damaged ? { whisper: target._notifyIds() } : {}) });
  return true;
}

export function registerActivitySocketHandlers() {
  registerSocketHandler("applyActivity", async ({ attackerUuid, pendingId, targetUuid, decision }, user) => {
    const attacker = await fromUuid(attackerUuid), target = await fromUuid(targetUuid);
    if (!isZeroActor(attacker) || !isZeroActor(target)) throw new Error("Personagem inválido.");
    if (!attacker.testUserPermission(user, "OWNER")) throw new Error("Você não controla quem usou a atividade.");
    const pending = (attacker.system.pendingAttacks ?? []).find(entry => entry.id === pendingId);
    if (!pending) throw new Error("Esta aplicação não está mais disponível.");
    const clean = {
      save: decision?.save === "pass" ? "pass" : "fail", woundIndex: integer(decision?.woundIndex, -1),
      treat: Boolean(decision?.treat), short: Boolean(decision?.short), long: Boolean(decision?.long),
      force: Boolean(decision?.force) && (pending.kind === "attack" || !pending.requiresHit || user?.isGM === true),
      attackTotal: Number.isFinite(Number(decision?.attackTotal)) ? n(decision.attackTotal) : undefined,
      attackCritical: Boolean(decision?.attackCritical)
    };
    return (await performApplication({ attacker, pending, target, decision: clean })) !== false;
  });
}
