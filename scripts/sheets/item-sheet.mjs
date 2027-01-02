/**
 * Ficha de item (ApplicationV2), com editor de atividades no estilo do D&D: cada atividade tem campos próprios
 * (ataque, dano, salvaguarda, cura, efeitos) em vez de JSON.
 */
import { ZERO_ID, COUNTER_DEFINITIONS, ASPECT_MAX_KEYS, DEFAULT_ASPECT_MAX, TREE_INDEX } from "../data/zero-data.mjs";
import { SIZES, isContainer, slotCost, containerLayout, canStore } from "../rules/carry.mjs";
import { n } from "../util.mjs";
import { HIT_ELIGIBLE_TYPES } from "../rules/activities.mjs";
import { HandlebarsMixin, ItemSheetV2, enrichHTML, randomID, removeKey } from "../compat.mjs";
import { CONDITIONS } from "../data/conditions.mjs";
import {
  ACTIVITY_TYPES, ACTIVITY_ICONS, ACTIVATIONS, TARGET_TYPES, ATTACK_SKILLS, ATTACK_ATTRIBUTES, DAMAGE_APPLIES, SAVE_SUCCESS,
  EFFECT_KINDS, EFFECT_MODES, LIGHT_ANIMATIONS, newActivity, newDamagePart, newEffect, orderedEntries
} from "../data/activities.mjs";
import { damageTypeOptions } from "../documents/damage-types.mjs";
import { ANIMATION_PRESETS } from "../rules/animation.mjs";
import { previewAnimation } from "../vfx/animations.mjs";
import { pickLibrary, ASSET_MODES } from "../vfx/library.mjs";
import { runItemActivity } from "../apps/activity-picker.mjs";
import { DURATION_UNITS, activityDuration, effectDuration, unitLabel } from "../rules/duration.mjs";
import { SOUND_OPTIONS } from "../vfx/sounds.mjs";
import { SUMMON_STYLES, SUMMON_DISPOSITIONS } from "../rules/summon.mjs";
import { ZONE_SHAPES, ZONE_UNITS, ZONE_STYLES } from "../rules/zone.mjs";
import { ZONE_DIRECTIONS, SHAPE_LABELS, shapeSummary } from "../rules/shapes.mjs";

const ATTACK_ATTRIBUTES_ITEM = [["forca", "Força"], ["destreza", "Destreza"], ["acuidade", "Acuidade (maior entre Força e Destreza)"], ["conjuracao", "Atributo de conjuração"]];
const ITEM_TYPES_WITH_ACTIVITIES = ["weapon", "equipment", "spell", "talent", "feature", "modification"];
const sel = (list, value) => list.map(([id, label]) => ({ id, label, selected: id === value }));
/** Animações de luz e modos de visão do Foundry em uso (com a lista padrão como plano B). */
const lightAnimationList = () => {
  const found = Object.entries(globalThis.CONFIG?.Canvas?.lightAnimations ?? {}).map(([id, entry]) => [id, game.i18n.localize(entry?.label ?? id)]);
  return found.length ? [["", "Nenhuma"], ...found] : LIGHT_ANIMATIONS;
};
const visionModeList = () => {
  const found = Object.entries(globalThis.CONFIG?.Canvas?.visionModes ?? {}).map(([id, entry]) => [id, game.i18n.localize(entry?.label ?? id)]);
  return [["", "Não alterar o modo"], ...(found.length ? found : [["basic", "Básica"], ["darkvision", "Visão no escuro"], ["monochromatic", "Monocromática"], ["tremorsense", "Sentido de tremor"], ["lightAmplification", "Amplificação de luz"]])];
};
/** Fichas do mundo que podem ser invocadas (a escolhida, mesmo que tenha saído do mundo, continua na lista). */
const summonActors = current => {
  const list = [["", "— escolha a criatura —"], ...game.actors.filter(actor => !actor.getFlag?.("zero", "mapItemHolder") && actor.type !== "character").map(actor => [actor.uuid, actor.name])];
  if (current && !list.some(([id]) => id === current)) list.push([current, current]);
  return list;
};
const SAVE_DURAS = [["forca_magica", "Força mágica"], ...ATTACK_SKILLS.filter(([id]) => id !== "acerto_armado"), ["acerto_armado", "Acerto Armado"]];

const ITEM_TYPE_NAMES = { weapon: "Arma", equipment: "Equipamento", spell: "Magia", talent: "Talento", feature: "Característica", modification: "Modificação", race: "Raça", class: "Classe", subclass: "Subclasse", condition: "Condição", damagetype: "Tipo de dano" };
const TYPE_HINTS = {
  attack: "Rola acerto e dano", multiattack: "Dois ataques de uma vez", damage: "Rola dano sem acerto", save: "O alvo testa contra a sua CD",
  heal: "Cura vida ou feridas", effect: "Aplica condição, marca ou aspecto", reload: "Recarrega munição ou cargas", light: "Liga luz e visão do token",
  summon: "Coloca uma criatura no mapa", utility: "Outros usos e rolagens"
};
const ACTIVATION_NAMES = Object.fromEntries(ACTIVATIONS);
const fileName = path => { const last = String(path ?? "").split("/").pop(); try { return decodeURIComponent(last); } catch { return last; } };
const formatDuration = time => time.value > 0 ? `${time.value} ${unitLabel(time.unit, time.value)}` : "";

/** Linha de resumo de uma atividade: ativação, dano ou cura, área, duração e custo. */
function activitySummary(system, activity) {
  const out = [ACTIVITY_TYPES[activity.type]];
  if (activity.activation) out.push(ACTIVATION_NAMES[activity.activation]);
  if (["attack", "damage", "save"].includes(activity.type)) out.push(orderedEntries(activity.damage?.parts).map(part => part.formula).filter(Boolean).join(" + "));
  if (activity.type === "heal") out.push(activity.heal?.formula);
  if (activity.range) out.push(activity.range);
  if (activity.zone?.shape) out.push(shapeSummary(activity.zone));
  const times = activity.type === "effect" ? orderedEntries(activity.effects).map(effect => formatDuration(effectDuration(system, activity, effect))).filter(Boolean)
    : activity.zone?.shape ? [formatDuration(activityDuration(system, activity))] : [];
  if (times[0]) out.push(`dura ${times[0]}`);
  return out.filter(Boolean).join(" · ");
}

/** O que a duração da atividade vai fazer de fato (mostrado abaixo do campo). */
function effectHint(system, activity) {
  const own = activity.zone?.shape ? Number(activity.zone.duration) : Number(activity.duration?.value);
  if (own > 0) return "Começa no turno em que a atividade é usada e acaba quando esse turno volta.";
  const time = activityDuration(system, activity);
  if (time.value > 0) return `Em 0, vale a duração escrita no item: ${formatDuration(time)}.`;
  return activity.zone?.shape ? "Sem duração: com animação, a área aparece e some quando ela acaba; sem animação, fica 1 rodada em combate." : "Sem duração: condições e marcas ficam até serem removidas.";
}

/** Dados principais do item, no cabeçalho. */
function itemFacts(item) {
  const system = item.system, facts = [];
  const add = (label, value) => { if (value !== undefined && value !== null && String(value) !== "") facts.push({ label, value }); };
  if (item.type === "spell") { add("Nível", system.levelLabel || system.level); add("Essência", system.essenceCost); add("Ação", system.time); add("Alcance", system.range); add("Alvos", system.target); add("Duração", system.duration); }
  if (["weapon", "equipment"].includes(item.type)) { add("Categoria", system.category); add("Alcance", system.range); add("Qtd.", system.quantity); if (Number(system.weight) > 0) add("Peso", `${system.weight} kg`); }
  if (["talent", "spell", "weapon", "equipment"].includes(item.type) && Number(system.cost) > 0) add("Pontos", system.cost);
  if (Number(system.staminaCost) > 0) add("Stamina", system.staminaCost);
  if (item.type === "talent") add("Requisitos", system.prerequisites);
  return facts;
}

export class ZeroItemSheet extends HandlebarsMixin()(ItemSheetV2()) {
  static DEFAULT_OPTIONS = {
    classes: ["zero", "sheet", "item-sheet"],
    position: { width: 700, height: 780 },
    window: { resizable: true, icon: "fa-solid fa-scroll" },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      editImage: ZeroItemSheet.editImage, addActivity: ZeroItemSheet.addActivity, deleteActivity: ZeroItemSheet.deleteActivity,
      addPart: ZeroItemSheet.addPart, deletePart: ZeroItemSheet.deletePart, addEffect: ZeroItemSheet.addEffect, deleteEffect: ZeroItemSheet.deleteEffect,
      addAspectModifier: ZeroItemSheet.addAspectModifier, deleteAspectModifier: ZeroItemSheet.deleteAspectModifier, removeFromContainer: ZeroItemSheet.removeFromContainer, previewAnimation: ZeroItemSheet.previewAnimation,
      showTab: ZeroItemSheet.showTab, showSubTab: ZeroItemSheet.showSubTab, openActivity: ZeroItemSheet.openActivity, closeActivity: ZeroItemSheet.closeActivity,
      toggleTypes: ZeroItemSheet.toggleTypes, duplicateActivity: ZeroItemSheet.duplicateActivity, useActivity: ZeroItemSheet.useActivity,
      pickLibraryAsset: ZeroItemSheet.pickLibraryAsset, builtinAsset: ZeroItemSheet.builtinAsset, pickFile: ZeroItemSheet.pickFile, clearFile: ZeroItemSheet.clearFile, playFile: ZeroItemSheet.playFile
    }
  };

  static PARTS = { sheet: { template: `systems/${ZERO_ID}/templates/item/sheet.hbs`, scrollable: [".zero-item-body"] } };

  static async editImage() {
    const picker = new foundry.applications.apps.FilePicker.implementation({ type: "image", current: this.document.img, callback: path => this.document.update({ img: path }) });
    return picker.browse();
  }

  /* ---- navegação (fica guardada na janela: a ficha é redesenhada a cada alteração) ---- */
  #tab = null;
  #subTab = "identity";
  #activityId = null;
  #choosing = false;

  static showTab(event, target) { this.#tab = target.dataset.tab; this.#activate("tab", this.#tab); }
  static showSubTab(event, target) { this.#subTab = target.dataset.tab; this.#activate("subtab", this.#subTab); }
  /** Troca de aba sem redesenhar (não perde o que está sendo digitado). */
  #activate(group, id) {
    for (const element of this.element.querySelectorAll(`[data-${group}-button]`)) element.classList.toggle("active", element.dataset.tab === id);
    for (const element of this.element.querySelectorAll(`[data-${group}-panel]`)) element.classList.toggle("active", element.dataset[`${group}Panel`] === id);
  }
  static openActivity(event, target) { this.#activityId = target.dataset.activity; this.#subTab = "identity"; this.#tab = "activities"; return this.render(); }
  static closeActivity() { this.#activityId = null; return this.render(); }
  static toggleTypes() { this.#choosing = !this.#choosing; return this.render(); }

  static async duplicateActivity(event, target) {
    const source = this.item.system.activities?.[target.dataset.activity];
    if (!source) return;
    const id = randomID(), copy = foundry.utils.deepClone(source);
    Object.assign(copy, { id, name: `${source.name} (cópia)`, sort: Object.keys(this.item.system.activities).length, official: false });
    await this.item.update({ [`system.activities.${id}`]: copy });
  }

  static async useActivity(event, target) {
    const actor = this.item.parent, id = target.dataset.activity, activity = this.item.system.activities?.[id];
    if (!actor || !activity) return;
    return runItemActivity(actor, this.item, { ...activity, id }, { cast: this.item.type === "spell" });
  }

  /* ---- arquivos: o navegador de arquivos do próprio Foundry ---- */
  static async pickFile(event, target) {
    const { path, kind } = target.dataset;
    const Picker = foundry.applications.apps.FilePicker.implementation;
    const picker = new Picker({ type: kind, current: foundry.utils.getProperty(this.item, path) || "", callback: file => this.item.update({ [path]: file }) });
    return picker.browse();
  }
  static async clearFile(event, target) { await this.item.update({ [target.dataset.path]: "" }); }
  static async playFile(event, target) {
    const src = foundry.utils.getProperty(this.item, target.dataset.path);
    if (src) await foundry.audio.AudioHelper.play({ src, volume: 0.8, loop: false }, false);
  }

  /* ---- animação pronta (Sequencer) ---- */
  static async pickLibraryAsset(event, target) {
    const { path } = target.dataset, key = await pickLibrary(foundry.utils.getProperty(this.item, path) || "");
    if (key) await this.item.update({ [path]: key });
  }
  static async builtinAsset(event, target) { await this.item.update({ [target.dataset.path]: "builtin" }); }

  /* ---- atividades ---- */
  static async addActivity(event, target) {
    const type = target.dataset.type;
    const sort = Object.keys(this.item.system.activities ?? {}).length;
    const activity = newActivity(type, { id: randomID(), sort });
    if (type === "attack") activity.attack.skill = this.item.type === "spell" ? "precisao_magica" : "acerto_armado";
    if (["attack", "damage", "save"].includes(type)) activity.damage.parts = { [randomID()]: newDamagePart("1d6 + @mod") };
    if (type === "heal") activity.heal.formula = "1d6";
    if (type === "effect") activity.effects = { [randomID()]: newEffect("aspect") };
    this.#choosing = false; this.#activityId = activity.id; this.#subTab = "identity";
    await this.item.update({ [`system.activities.${activity.id}`]: activity });
  }
  static async deleteActivity(event, target) {
    event?.preventDefault?.(); event?.stopPropagation?.(); // o botão fica dentro de um <summary>: não abre nem fecha o <details>
    const id = target.dataset.activity, activities = this.item.system.activities ?? {};
    if (!(id in activities)) return;
    const updates = {};
    removeKey(updates, "system.activities", id);
    for (const [otherId, activity] of Object.entries(activities)) {
      if (otherId === id) continue;
      if (activity?.calls && id in activity.calls) removeKey(updates, `system.activities.${otherId}.calls`, id);
      // referências por id (valores simples, não chaves): voltam ao vazio
      if (activity?.multi?.first === id) updates[`system.activities.${otherId}.multi.first`] = "";
      if (activity?.multi?.second === id) updates[`system.activities.${otherId}.multi.second`] = "";
      if (activity?.reload?.activityId === id && !activity.reload.itemId) updates[`system.activities.${otherId}.reload.activityId`] = "";
    }
    if (this.#activityId === id) this.#activityId = null;
    await this.item.update(updates);
  }
  /** Modificadores de máximo do talento: lista gravada inteira a cada alteração (listas são substituídas, não mescladas). */
  static async addAspectModifier(event) {
    event?.preventDefault?.();
    const list = Array.isArray(this.item.system.aspectModifiers) ? this.item.system.aspectModifiers : [];
    await this.item.update({ "system.aspectModifiers": [...list.map(entry => ({ ...entry })), { aspecto: ASPECT_MAX_KEYS[0], modo: "somar", valor: 1 }] });
  }

  static async deleteAspectModifier(event, target) {
    event?.preventDefault?.();
    const list = Array.isArray(this.item.system.aspectModifiers) ? this.item.system.aspectModifiers : [];
    await this.item.update({ "system.aspectModifiers": list.filter((entry, index) => index !== Number(target.dataset.index)).map(entry => ({ ...entry })) });
  }

  /** Guarda no contêiner um item solto (arrastado do inventário) respeitando slots e kg. */
  async storeDropped(data) {
    if (data?.type !== "Item" || !this.item.parent) return false;
    const dropped = await fromUuid(data.uuid);
    if (!dropped || dropped.parent !== this.item.parent) { ui.notifications.warn("Só dá para guardar itens do mesmo personagem."); return false; }
    return this.item.parent.storeItem(dropped.id, this.item.id);
  }

  static async removeFromContainer(event, target) {
    event?.preventDefault?.();
    return this.item.parent?.storeItem(target.dataset.itemId, "");
  }

  static async previewAnimation(event, target) { event?.preventDefault?.(); previewAnimation(this.item, target.dataset.activity); }

  static async addPart(event, target) {
    const count = Object.keys(this.item.system.activities?.[target.dataset.activity]?.damage?.parts ?? {}).length;
    await this.item.update({ [`system.activities.${target.dataset.activity}.damage.parts.${randomID()}`]: { ...newDamagePart("1d6"), sort: count } });
  }
  static async deletePart(event, target) {
    event?.preventDefault?.();
    await this.item.update(removeKey({}, `system.activities.${target.dataset.activity}.damage.parts`, target.dataset.part));
  }
  static async addEffect(event, target) {
    const count = Object.keys(this.item.system.activities?.[target.dataset.activity]?.effects ?? {}).length;
    await this.item.update({ [`system.activities.${target.dataset.activity}.effects.${randomID()}`]: { ...newEffect("aspect"), sort: count } });
  }
  static async deleteEffect(event, target) {
    event?.preventDefault?.();
    await this.item.update(removeKey({}, `system.activities.${target.dataset.activity}.effects`, target.dataset.effect));
  }

  activityViews() {
    const all = orderedEntries(this.item.system.activities);
    const ownerItems = [...(this.item.parent?.items ?? [])];
    const consumableEntries = item => Object.entries(item?.system?.activities ?? {}).filter(([, entry]) => entry?.consumable?.enabled).map(([key, entry]) => [key, entry.name || "Atividade"]);
    return all.map(activity => {
      const full = newActivity(activity.type, activity);
      const cost = full.cost ?? { resource: "none", mode: "item", amount: 0 };
      return {
        ...full, summary: activitySummary(this.item.system, full), effectHint: effectHint(this.item.system, full),
        durationPath: full.zone.shape ? "zone" : "duration", durationValue: full.zone.shape ? full.zone.duration : full.duration.value,
        durationUnitOptions: sel(DURATION_UNITS, full.zone.shape ? full.zone.unit : full.duration.unit),
        soundName: fileName(full.animation.soundFile), decalName: fileName(full.summon.decalImage),
        icon: ACTIVITY_ICONS[activity.type] ?? "fa-circle", typeLabel: ACTIVITY_TYPES[activity.type] ?? activity.type,
        cost: {
          resource: cost.resource ?? "none", mode: cost.mode ?? "item", amount: n(cost.amount),
          resourceNone: (cost.resource ?? "none") === "none",
          resourceEssence: cost.resource === "essence",
          resourceStamina: cost.resource === "stamina", resourceItem: cost.resource === "item", itemKey: cost.item ?? "", itemAsk: Boolean(cost.ask),
          modeItem: (cost.mode ?? "item") === "item",
          modeOverride: cost.mode === "override"
        },
        isMulti: activity.type === "multiattack", isReload: activity.type === "reload",
        canConsume: !["multiattack", "reload", "light"].includes(activity.type),
        upgradeOptions: sel([["", "Sempre disponível"], ...(this.item.system.upgrades ?? []).map((upgrade, index) => [String(index), `Melhoria: ${upgrade.name || index + 1}`])], String(full.upgrade ?? "")),
        consumableRestOptions: sel([["", "Nunca"], ["short", "Descanso curto e longo"], ["long", "Só no descanso longo"]], full.consumable.rest),
        specOptions: sel([["", "Automática (a de maior nível)"], ...[...new Set([...(TREE_INDEX.duras[full.attack.skill]?.specs ?? []), ...(full.attack.spec ? [full.attack.spec] : []), ...Object.keys(this.item.parent?.system?.skillTree?.duras?.[full.attack.skill]?.specs ?? {})])].map(name => [name, name])], full.attack.spec),
        multiFirstOptions: sel([["", "— Nenhum —"], ...all.filter(entry => entry.type === "attack" && entry.id !== activity.id).map(entry => [entry.id, entry.name || "Ataque"])], full.multi.first),
        multiSecondOptions: sel([["", "— Nenhum —"], ...all.filter(entry => entry.type === "attack" && entry.id !== activity.id).map(entry => [entry.id, entry.name || "Ataque"])], full.multi.second),
        reloadItemOptions: sel([["", "Qualquer item"], ...ownerItems.map(other => [other.id, other.name])], full.consumable.reloadItem),
        reloadTargetItems: sel([["", "Este item"], ...ownerItems.filter(other => other.id !== this.item.id).map(other => [other.id, other.name])], full.reload.itemId),
        reloadActivityOptions: sel([["", "Primeira consumível"], ...consumableEntries(full.reload.itemId ? ownerItems.find(other => other.id === full.reload.itemId) : this.item)], full.reload.activityId),
        callOptions: all.filter(entry => entry.id !== activity.id).map(entry => ({
          id: entry.id, name: entry.name, selected: Boolean(activity.calls?.[entry.id])
        })),
        canRequireHit: HIT_ELIGIBLE_TYPES.includes(activity.type), requiresHit: Boolean(activity.requiresHit), usesHit: activity.type === "attack" || (Boolean(activity.requiresHit) && HIT_ELIGIBLE_TYPES.includes(activity.type)),
        isAttack: activity.type === "attack", isDamage: activity.type === "damage", isSave: activity.type === "save", isHeal: activity.type === "heal", isEffect: activity.type === "effect", isUtility: activity.type === "utility",
        hasDamage: ["attack", "damage", "save"].includes(activity.type), hasTarget: !["utility", "reload", "multiattack", "light", "summon"].includes(activity.type),
        widthLabel: SHAPE_LABELS[full.zone.shape]?.[0], heightLabel: SHAPE_LABELS[full.zone.shape]?.[1] || (full.zone.shape === "emanation" && !["all", "front"].includes(full.zone.directions) ? "Espessura das retas" : ""),
        directionOptions: sel(ZONE_DIRECTIONS, full.zone.directions), isEmanation: full.zone.shape === "emanation", hasAngle: full.zone.shape === "cone" || (full.zone.shape === "emanation" && full.zone.directions === "front"),
        opacity: full.animation.opacity ?? 100, animCount: full.animation.count ?? 0, animScale: full.animation.scale ?? 100, color2: full.animation.color2 || "#ffffff",
        assetName: full.animation.asset === "builtin" ? "Desenho do próprio sistema" : full.animation.asset ? fileName(full.animation.asset) : "Automática (JB2A, se instalado)",
        hasAsset: Boolean(full.animation.asset), assetModeOptions: sel(ASSET_MODES, full.animation.assetMode ?? ""),
        canZone: ["attack", "damage", "save", "heal", "effect", "utility"].includes(activity.type), zoneShapeOptions: sel(ZONE_SHAPES, full.zone.shape), zoneUnitOptions: sel(ZONE_UNITS, full.zone.unit), zoneStyleOptions: sel(ZONE_STYLES, full.zone.style), zonePersists: Number(full.zone.duration) > 0, zoneUpgradeOptions: sel([["", "Nenhuma"], ...(this.item.system.upgrades ?? []).map((upgrade, index) => [String(index), `Melhoria: ${upgrade.name || index + 1}`])], String(full.zone.extended?.upgrade ?? "")), zoneExtendedUnitOptions: sel(ZONE_UNITS, full.zone.extended?.unit ?? "rounds"),
        isSummon: activity.type === "summon", summonActorOptions: sel(summonActors(full.summon.actorUuid), full.summon.actorUuid), summonStyleOptions: sel(SUMMON_STYLES.map(([id, name]) => [id, name]), full.summon.style),
        summonDecalOptions: sel([["", "Do estilo escolhido"], ...SUMMON_STYLES.map(([id, name]) => [id, name])], full.summon.decal), summonDispositionOptions: sel(SUMMON_DISPOSITIONS, String(full.summon.disposition ?? "")),
        summonSoundOptions: sel(SOUND_OPTIONS, full.animation.sound ?? ""),
        canAnimate: ["attack", "damage", "save", "heal", "effect", "utility"].includes(activity.type), animationOptions: sel(ANIMATION_PRESETS, full.animation.preset), soundOptions: sel(SOUND_OPTIONS, full.animation.sound ?? ""),
        isLight: activity.type === "light", lightAnimationOptions: sel(lightAnimationList(), full.light.animation), visionModeOptions: sel(visionModeList(), full.light.vision.mode),
        activationOptions: sel(ACTIVATIONS, full.activation), targetOptions: sel(TARGET_TYPES, full.target.type),
        skillOptions: sel(ATTACK_SKILLS, full.attack.skill), attributeOptions: sel(ATTACK_ATTRIBUTES, full.attack.attribute),
        appliesOptions: sel(DAMAGE_APPLIES, full.damage.applies), saveDuraOptions: sel(SAVE_DURAS, full.save.dura), saveSuccessOptions: sel(SAVE_SUCCESS, full.save.onSuccess),
        parts: orderedEntries(activity.damage?.parts).map(part => ({ ...part, typeOptions: damageTypeOptions(part.type) })),
        effects: orderedEntries(activity.effects).map(effect => ({
          ...effect, isAspect: effect.kind === "aspect", isCondition: effect.kind === "condition", isMark: effect.kind === "mark", isNumeric: !["condition", "mark"].includes(effect.kind),
          kindOptions: sel(EFFECT_KINDS, effect.kind), isTimed: effect.kind === "mark" || (effect.kind === "condition" && effect.mode !== "remove"),
          unitOptions: sel(DURATION_UNITS, effect.unit ?? "rounds"),
          aspectOptions: sel(Object.entries(COUNTER_DEFINITIONS).map(([key, def]) => [key, def.label]), effect.aspect),
          conditionOptions: sel(CONDITIONS.map(condition => [condition.id, condition.name]), effect.condition),
          modeOptions: sel(effect.kind === "temp" ? [["highest", "Vale a maior"], ["add", "Somar à atual"]] : effect.kind === "condition" ? EFFECT_MODES.filter(([id]) => id === "apply" || id === "remove") : EFFECT_MODES.filter(([id]) => id === "increase" || id === "decrease"), effect.mode)
        }))
      };
    });
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.item, type = item.type, system = item.system;
    const hasActivities = ITEM_TYPES_WITH_ACTIVITIES.includes(type);
    const activities = this.activityViews();
    const current = activities.find(entry => entry.id === this.#activityId) ?? null;
    if (current) current.descriptionHTML = await enrichHTML(current.description, { relativeTo: item, secrets: item.isOwner });
    else this.#activityId = null;
    const tabs = [
      { id: "description", label: "Descrição", icon: "fa-book-open" },
      ...(this.isEditable ? [{ id: "details", label: "Detalhes", icon: "fa-sliders" }] : []),
      ...(hasActivities ? [{ id: "activities", label: "Atividades", icon: "fa-bolt", count: activities.length }] : []),
      ...(isContainer(system) && item.parent?.items ? [{ id: "contents", label: "Conteúdo", icon: "fa-box-open" }] : [])
    ];
    if (!tabs.some(tab => tab.id === this.#tab)) this.#tab = tabs.some(tab => tab.id === "contents") ? "contents" : "description";
    const subTabs = [{ id: "identity", label: "Identidade", icon: "fa-tag" }, { id: "activation", label: "Ativação", icon: "fa-hourglass-half" }, { id: "effect", label: "Efeito", icon: "fa-burst" }, { id: "visual", label: "Visual e som", icon: "fa-volume-high" }]
      .filter(tab => tab.id !== "visual" || current?.canAnimate || current?.isSummon);
    if (!subTabs.some(tab => tab.id === this.#subTab)) this.#subTab = "identity";
    return Object.assign(context, {
      tabs: tabs.map(tab => ({ ...tab, active: tab.id === this.#tab })), on: Object.fromEntries(tabs.map(tab => [tab.id, tab.id === this.#tab])),
      subTabs: subTabs.map(tab => ({ ...tab, active: tab.id === this.#subTab })), sub: Object.fromEntries(subTabs.map(tab => [tab.id, tab.id === this.#subTab])),
      current, choosing: this.#choosing, onActor: Boolean(item.parent) && item.isOwner, facts: itemFacts(item),
      typeName: ITEM_TYPE_NAMES[type] ?? type,
      item, system, editable: this.isEditable, type,
      is: Object.fromEntries(["spell", "talent", "weapon", "equipment", "race", "class", "subclass", "feature", "condition", "modification", "damagetype"].map(key => [key, key === type])),
      hasPoints: ["spell", "talent", "weapon", "equipment"].includes(type), hasUpgrades: ["spell", "talent"].includes(type),
      hasActivities,
      tagsText: (system.tags ?? []).join(", "),
      upgradesJson: JSON.stringify(system.upgrades ?? [], null, 2), refsJson: JSON.stringify(system.prerequisiteRefs ?? [], null, 2),
      attackAttributes: sel(ATTACK_ATTRIBUTES_ITEM, system.attackAttribute),
      sizeOptions: sel([["", "— Sem tamanho —"], ...Object.entries(SIZES).map(([id, size]) => [id, `${size.label} · ${size.slots} slot(s)`])], system.sizeCode),
      slotCostValue: slotCost(system),
      containerView: isContainer(system) && this.item.parent?.items ? { ...containerLayout(this.item.parent.items, this.item), retrievalLabel: ({ free: "Sacar: ação livre", bonus: "Sacar: ação rápida", action: "Sacar: uma ação" })[system.container.retrieval] ?? "" } : null,
      duraLinkOptions: sel([["", "Nenhuma"], ...Object.entries(TREE_INDEX.duras).map(([id, dura]) => [id, dura.name])], system.linkedDura),
      containerOptions: sel([["", "Fora de contêiner"], ...[...(this.item.parent?.items ?? [])].filter(other => other.id !== this.item.id && isContainer(other.system)).map(other => [other.id, other.name])], system.containerId),
      weightActivityOptions: sel([["", "Peso fixo"], ...Object.entries(system.activities ?? {}).filter(([, entry]) => entry?.consumable?.enabled).map(([key, entry]) => [key, `${entry.name || "Atividade"} (${entry.consumable.value}/${entry.consumable.max})`])], system.weightActivity),
      raceAspectMax: ASPECT_MAX_KEYS.map(key => ({ key, label: COUNTER_DEFINITIONS[key].label, value: system.aspectMax?.[key] ?? DEFAULT_ASPECT_MAX })),
      aspectModifiers: (Array.isArray(system.aspectModifiers) ? system.aspectModifiers : []).map((entry, index) => ({
        index, valor: entry.valor,
        aspectOptions: sel(ASPECT_MAX_KEYS.map(key => [key, COUNTER_DEFINITIONS[key].label]), entry.aspecto), modeOptions: sel([["somar", "Somar"], ["definir", "Definir"]], entry.modo)
      })),
      activities, activityTypes: Object.entries(ACTIVITY_TYPES).map(([id, label]) => ({ id, label, icon: ACTIVITY_ICONS[id], hint: TYPE_HINTS[id] })),
      descriptionHTML: await enrichHTML(system.description, { relativeTo: item, secrets: item.isOwner })
    });
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const root = this.element;
    const dropZone = root.querySelector("[data-zero-container-drop]");
    if (dropZone) {
      dropZone.addEventListener("dragover", event => { event.preventDefault(); dropZone.classList.add("drag-over"); });
      dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
      dropZone.addEventListener("drop", async event => {
        event.preventDefault(); dropZone.classList.remove("drag-over");
        let data = null;
        try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch { /* não é um item */ }
        await this.storeDropped(data);
      });
    }
    root.querySelector("[data-zero-tags]")?.addEventListener("change", event => {
      this.item.update({ "system.tags": event.currentTarget.value.split(",").map(tag => tag.trim()).filter(Boolean) });
    });
    root.querySelectorAll("[data-zero-mod]").forEach(row => row.addEventListener("change", event => {
      event.stopPropagation();
      const rows = [...root.querySelectorAll("[data-zero-mod]")];
      const list = rows.map(element => ({ aspecto: element.querySelector("[data-mod-aspect]").value, modo: element.querySelector("[data-mod-mode]").value, valor: Number(element.querySelector("[data-mod-value]").value) || 0 }));
      this.item.update({ "system.aspectModifiers": list });
    }));
    root.querySelectorAll("[data-zero-json]").forEach(area => area.addEventListener("change", event => {
      const field = event.currentTarget.dataset.zeroJson;
      try {
        const value = JSON.parse(event.currentTarget.value || "[]");
        if (!Array.isArray(value)) throw new Error("Esperada uma lista JSON.");
        this.item.update({ [`system.${field}`]: value });
      } catch (error) {
        ui.notifications.error(`JSON inválido em ${field}: ${error.message}`);
        event.currentTarget.classList.add("invalid");
      }
    }));
  }
}
