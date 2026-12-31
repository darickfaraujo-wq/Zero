/**
 * Seletor de atividades de um item (clicar no nome do equipamento ou no espaço de macro) e o uso da atividade escolhida.
 * O seletor mostra o item (munição, cargas) e um cartão por atividade com tipo, ativação, dano, cargas, estado da luz e estoque de recarga.
 */
import { esc, n } from "../util.mjs";
import { selectDialog, askAdvantages } from "./dialogs.mjs";
import { ACTIVITY_ICONS, ACTIVITY_TYPES, ACTIVATIONS, orderedEntries } from "../data/activities.mjs";
import { consumableState, activityRollsHit } from "../rules/activities.mjs";
import { stockAvailable } from "../rules/carry.mjs";
import { activitiesOf } from "../documents/activities.mjs";
import { damageTypeName } from "../documents/damage-types.mjs";
import { isLit } from "../rules/light.mjs";
import { ammoOf } from "../sheets/helpers.mjs";
import { activityDuration, effectDuration, unitLabel } from "../rules/duration.mjs";

const ACTIVATION_LABELS = Object.fromEntries(ACTIVATIONS);
const ITEM_KINDS = { weapon: "Arma", equipment: "Equipamento", spell: "Magia", talent: "Talento", feature: "Característica", modification: "Modificação" };
const fmt = value => Math.round(n(value) * 100) / 100;
const warn = message => { ui.notifications.warn(message); return null; };

/** Cartão de uma atividade: { html, empty }. */
function activityCard(item, activity) {
  const store = consumableState(activity), chips = [], details = [];
  const empty = Boolean(store && store.amount > 0 && store.value < store.amount);
  if (ACTIVATION_LABELS[activity.activation]) chips.push(`<em>${esc(ACTIVATION_LABELS[activity.activation])}</em>`);
  if (activity.cost?.resource === "essence") chips.push("<em>Essência</em>");
  else if (activity.cost?.resource === "stamina") chips.push("<em>Stamina</em>");
  if (store) chips.push(`<em class="charge${store.max > 0 && store.value / store.max <= 0.25 ? " low" : ""}"><i class="fa-solid fa-layer-group"></i> ${fmt(store.value)}${store.max > 0 ? ` / ${fmt(store.max)}` : ""}</em>`);
  const damage = orderedEntries(activity.damage?.parts).map(part => `${part.formula}${part.type ? ` ${damageTypeName(part.type)}` : ""}`).join(" + ");
  if (damage) details.push(`<i class="fa-solid fa-burst"></i> ${esc(damage)}`);
  if (activity.type === "heal" && activity.heal?.formula) details.push(`<i class="fa-solid fa-heart-pulse"></i> ${esc(activity.heal.formula)}`);
  if (activity.zone?.shape) details.push(`<i class="fa-solid fa-vector-square"></i> área ${fmt(activity.zone.width)}×${fmt(activity.zone.shape === "circle" ? activity.zone.width : activity.zone.height || activity.zone.width)}`);
  const times = activity.type === "effect" ? orderedEntries(activity.effects).map(effect => effectDuration(item.system, activity, effect)) : activity.zone?.shape ? [activityDuration(item.system, activity)] : [];
  const time = times.find(entry => entry.value > 0);
  if (time) details.push(`<i class="fa-solid fa-hourglass-half"></i> ${time.value} ${unitLabel(time.unit, time.value)}`);
  let off = false;
  if (activity.type === "light") {
    const lit = isLit(item, activity.id);
    chips.unshift(`<em class="light ${lit ? "on" : "off"}">${lit ? "Ligada" : "Desligada"}</em>`);
    details.push(`<i class="fa-solid fa-sun"></i> luz ${fmt(activity.light?.bright)} / ${fmt(activity.light?.dim)}${activity.light?.vision?.enabled ? ` · visão ${fmt(activity.light.vision.range)}` : ""}`);
  }
  if (activity.type === "reload") {
    const source = String(activity.reload?.sourceItem ?? "").trim() || String(item.system.ammo ?? "").trim();
    if (source && item.parent?.items) {
      const stock = fmt(stockAvailable(item.parent.items, source));
      details.push(`<i class="fa-solid fa-box-open"></i> gasta ${esc(source)} · estoque ${stock}`);
      off = stock <= 0;
    }
  }
  return { empty: empty || off, html: `<span class="act-body"><span class="act-top"><b class="act-name">${esc(activity.name || ACTIVITY_TYPES[activity.type])}</b><span class="act-type">${esc(ACTIVITY_TYPES[activity.type] ?? "")}</span></span>${details.length ? `<span class="act-detail">${details.join(" · ")}</span>` : ""}${chips.length ? `<span class="act-chips">${chips.join("")}</span>` : ""}</span>` };
}

/** Cabeçalho do seletor: imagem, nome, categoria e as reservas do item (munição e cargas). */
function pickerHead(item) {
  const system = item.system, ammo = ammoOf(system, item.parent);
  const subtitle = [ITEM_KINDS[item.type] ?? "", system.category, system.range].filter(Boolean).join(" · ");
  const chips = [];
  if (ammo) chips.push(`<span class="chip${ammo.empty ? " low" : ""}"><i class="fa-solid fa-circle-dot"></i> Munição ${ammo.loaded} / ${ammo.max}${ammo.key ? ` · ${esc(ammo.key)}: ${ammo.stock ?? 0} no inventário` : ""}</span>`);
  for (const activity of orderedEntries(system.activities)) {
    const store = consumableState(activity);
    if (store && activity.type !== "attack") chips.push(`<span class="chip${store.max > 0 && store.value / store.max <= 0.25 ? " low" : ""}"><i class="fa-solid fa-layer-group"></i> ${esc(activity.name)} ${fmt(store.value)}${store.max > 0 ? ` / ${fmt(store.max)}` : ""}</span>`);
  }
  return `<div class="zero-picker-head"><img src="${esc(item.img)}" alt=""><div class="info"><b>${esc(item.name)}</b>${subtitle ? `<small>${esc(subtitle)}</small>` : ""}</div>${chips.length ? `<div class="chips">${chips.join("")}</div>` : ""}</div>`;
}

/**
 * Escolhe uma atividade do item. Com uma só atividade, devolve-a direto, a menos que `always` (macro) peça para mostrar o seletor.
 * Retorna a atividade ou null (cancelado / sem atividades).
 */
export async function chooseActivity(item, { types = null, title = "Usar atividade", always = false } = {}) {
  const list = activitiesOf(item).filter(activity => !types || types.includes(activity.type));
  if (!list.length) return warn(`${item.name} não tem atividades${types ? " desse tipo" : ""}. Adicione na ficha do item.`);
  if (list.length === 1 && !always) return list[0];
  const buttons = {};
  for (const activity of list) {
    const card = activityCard(item, activity);
    buttons[activity.id] = { img: activity.img, icon: `fa-solid ${ACTIVITY_ICONS[activity.type] ?? "fa-bolt"}`, class: `zero-activity-card ${activity.type}${card.empty ? " empty" : ""}`, label: activity.name || ACTIVITY_TYPES[activity.type] || "Atividade", html: card.html };
  }
  buttons.cancel = { label: "Cancelar" };
  const result = await selectDialog({ title, classes: ["zero-picker"], width: 520, content: `<div class="zero-dialog zero-activity-picker">${pickerHead(item)}</div>`, buttons });
  return list.find(activity => activity.id === result?.key) ?? null;
}

/** Usa a atividade escolhida (pergunta as vantagens quando ela rola acerto; magias seguem o fluxo de conjuração). */
export async function runItemActivity(actor, item, activity, { cast = false, freeEssence = false, noOverload = false } = {}) {
  let advantage = 0, spec = null, rollMode = null;
  if (activityRollsHit(activity)) {
    const asked = await askAdvantages(`${item.name}: ${activity.name}`);
    if (!asked) return;
    advantage = asked.advantage; rollMode = asked.rollMode;
  }
  if (cast) await actor.castZeroSpell(item, { activityId: activity.id, advantage, spec, rollMode, freeEssence, noOverload });
  else await actor.useActivity(item, activity.id, { advantage, spec, rollMode });
}

/** Espaço de macro: mostra as atividades do item e usa a escolhida. */
export async function useItemMacro(uuid) {
  const item = await fromUuid(uuid);
  const actor = item?.parent;
  if (!item || !actor) return warn("O item da macro não está mais em uma ficha.");
  if (!actor.isOwner && !game.user.isGM) return warn("Você não controla o personagem deste item.");
  const cast = item.type === "spell";
  if (!activitiesOf(item).length) {
    if (cast) return actor.castZeroSpell(item);
    return warn(`${item.name} não tem atividades.`);
  }
  const activity = await chooseActivity(item, { title: item.name, always: true });
  if (activity) await runItemActivity(actor, item, activity, { cast });
}

/** Arrastar um item da ficha para a barra de macros cria (ou reaproveita) a macro que abre as atividades dele. */
export function registerItemMacroHook() {
  Hooks.on("hotbarDrop", (bar, data, slot) => {
    if (data?.type !== "Item" || !/Actor\.[^.]+\.Item\.[^.]+$/.test(String(data.uuid ?? ""))) return;
    createItemMacro(data.uuid, slot).catch(error => { console.error("Zero | Falha ao criar a macro do item.", error); ui.notifications.error(error.message); });
    return false;
  });
}

async function createItemMacro(uuid, slot) {
  const item = await fromUuid(uuid);
  if (!item?.parent) return warn("Só itens que estão em uma ficha entram na barra de macros.");
  const command = `game.zero.api.useItemMacro("${uuid}");`;
  const MacroClass = foundry.documents?.Macro ?? globalThis.Macro;
  let macro = game.macros.find(entry => entry.command === command && entry.isOwner);
  if (!macro) macro = await MacroClass.create({ name: item.name, type: "script", img: item.img, scope: "global", command, flags: { zero: { itemMacro: true } } });
  await game.user.assignHotbarMacro(macro, slot);
}
