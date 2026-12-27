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
import { SOUND_OPTIONS } from "../vfx/sounds.mjs";
import { SUMMON_STYLES, SUMMON_DISPOSITIONS } from "../rules/summon.mjs";
import { ZONE_SHAPES, ZONE_UNITS, ZONE_STYLES } from "../rules/zone.mjs";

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

export class ZeroItemSheet extends HandlebarsMixin()(ItemSheetV2()) {
  static DEFAULT_OPTIONS = {
    classes: ["zero", "sheet", "item-sheet"],
    position: { width: 680, height: 760 },
    window: { resizable: true, icon: "fa-solid fa-scroll" },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      editImage: ZeroItemSheet.editImage, addActivity: ZeroItemSheet.addActivity, deleteActivity: ZeroItemSheet.deleteActivity,
      addPart: ZeroItemSheet.addPart, deletePart: ZeroItemSheet.deletePart, addEffect: ZeroItemSheet.addEffect, deleteEffect: ZeroItemSheet.deleteEffect,
      addAspectModifier: ZeroItemSheet.addAspectModifier, deleteAspectModifier: ZeroItemSheet.deleteAspectModifier, removeFromContainer: ZeroItemSheet.removeFromContainer, previewAnimation: ZeroItemSheet.previewAnimation
    }
  };

  static PARTS = { sheet: { template: `systems/${ZERO_ID}/templates/item/sheet.hbs`, scrollable: [".zero-item-body"] } };

  static async editImage() {
    const picker = new foundry.applications.apps.FilePicker.implementation({ type: "image", current: this.document.img, callback: path => this.document.update({ img: path }) });
    return picker.browse();
  }

  /* ---- atividades ---- */
  static async addActivity(event, target) {
    const type = target.dataset.type;
    const sort = Object.keys(this.item.system.activities ?? {}).length;
    const activity = newActivity(type, { id: randomID(), sort });
    if (type === "attack") activity.attack.skill = this.item.type === "spell" ? "precisao_magica" : "acerto_armado";
    if (["attack", "damage", "save"].includes(type)) activity.damage.parts = { [randomID()]: newDamagePart("1d6 + @mod") };
    if (type === "heal") activity.heal.formula = "1d6";
    if (type === "effect") activity.effects = { [randomID()]: newEffect("aspect") };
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
        ...full, icon: ACTIVITY_ICONS[activity.type] ?? "fa-circle", typeLabel: ACTIVITY_TYPES[activity.type] ?? activity.type,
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
          kindOptions: sel(EFFECT_KINDS, effect.kind),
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
    return Object.assign(context, {
      item, system, editable: this.isEditable, type,
      is: Object.fromEntries(["spell", "talent", "weapon", "equipment", "race", "class", "subclass", "feature", "condition", "modification", "damagetype"].map(key => [key, key === type])),
      hasPoints: ["spell", "talent", "weapon", "equipment"].includes(type), hasUpgrades: ["spell", "talent"].includes(type),
      hasActivities: ITEM_TYPES_WITH_ACTIVITIES.includes(type),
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
      activities: this.activityViews(), activityTypes: Object.entries(ACTIVITY_TYPES).map(([id, label]) => ({ id, label, icon: ACTIVITY_ICONS[id] })),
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
