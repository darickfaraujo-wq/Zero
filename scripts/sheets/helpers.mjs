/**
 * Preparação de dados para as fichas (a parte "pura" do contexto).
 */
import { itemWeight, WEIGHT_UNIT, SIZES, slotCost, isContainer, usageFraction, stockAvailable } from "../rules/carry.mjs";
import { consumableState } from "../rules/activities.mjs";
import { ATTRIBUTES, ATTRIBUTE_ABBR, MARK_LEGEND, TREE_INDEX, SKILL_TREE, COUNTER_DEFINITIONS, SPELL_COSTS } from "../data/zero-data.mjs";
import { ASPECT_INFO } from "../data/aspects.mjs";
import { DEITIES } from "../data/deities.mjs";
import { n, integer, esc, signed, tableT, slug } from "../util.mjs";
import { upgradeSuccessChance, classifyInjury } from "../rules/zero-rules.mjs";
import { araLevelForTotal, araRequirement, araTotal, duraLevel, getTree, isLearned, levelOf, piaRequirement, stressFor } from "../rules/tree.mjs";
import { COUNTER_ICONS } from "../rules/counters.mjs";
import { orderedEntries, ACTIVITY_ICONS } from "../data/activities.mjs";
import { damageTypeName } from "../documents/damage-types.mjs";

export const TABS = [
  { id: "ficha", label: "Ficha", icon: "fa-user" },
  { id: "pericias", label: "Perícias", icon: "fa-sitemap" },
  { id: "talentos", label: "Talentos", icon: "fa-star" },
  { id: "magias", label: "Magias", icon: "fa-wand-sparkles" },
  { id: "combate", label: "Combate", icon: "fa-shield-halved" },
  { id: "aspectos", label: "Aspectos", icon: "fa-droplet" },
  { id: "ferimentos", label: "Ferimentos", icon: "fa-heart-pulse" },
  { id: "biografia", label: "Biografia", icon: "fa-book-open" }
];

export const pct = (value, max) => max > 0 ? Math.max(0, Math.min(100, Math.round(n(value) / n(max) * 100))) : 0;

/** Limiares de exaustão por nível de magia, do nível 9 ao 1 (17, 23, 28, 32, 35, 37, 38, 39, 40). */
export const OVERLOAD_THRESHOLDS = Object.entries(SPELL_COSTS).map(([level, cost]) => ({ level: Number(level), threshold: cost.threshold })).sort((a, b) => b.level - a.level);
/** A barra de sobrecarga usa o maior limiar como 100%. */
export const OVERLOAD_SCALE = Math.max(...OVERLOAD_THRESHOLDS.map(entry => entry.threshold));

/** Valores atuais editáveis na ficha: caminho no ator, de onde vem o máximo (`null` = sem máximo; mínimo sempre 0). */
export const VITAL_FIELDS = [
  { path: "system.resources.life.value", max: actor => actor.system.resources.life.max },
  { path: "system.resources.life.temp", max: null },
  { path: "system.resources.stamina.value", max: actor => actor.system.resources.stamina.max },
  { path: "system.magic.essence.value", max: actor => actor.system.magic.essence.max },
  { path: "system.magic.overload", max: null }
];

/**
 * Valida os valores atuais enviados pela ficha (formato expandido ou plano): campo vazio ou inválido não altera nada;
 * Vida, Stamina e Essência ficam entre 0 e o máximo; Sobrecarga, no mínimo 0. Modifica e devolve `data`.
 */
export function clampVitalsSubmit(data, actor) {
  if (!data || typeof data !== "object") return data;
  for (const { path, max } of VITAL_FIELDS) {
    const keys = path.split(".");
    let holder = data, key = path;
    const trail = []; // [objeto, chave] percorridos, para remover pais que ficarem vazios
    if (!(path in data)) {
      for (const part of keys.slice(0, -1)) { trail.push([holder, part]); holder = holder?.[part]; if (!holder || typeof holder !== "object") { holder = null; break; } }
      key = keys.at(-1);
      if (!holder || !(key in holder)) continue;
    }
    const raw = holder[key];
    const value = typeof raw === "string" && raw.trim() === "" ? NaN : Number(raw);
    if (raw === null || raw === undefined || !Number.isFinite(value)) {
      delete holder[key];
      for (const [parent, part] of trail.reverse()) { if (Object.keys(parent[part]).length) break; delete parent[part]; }
      continue;
    }
    const limit = max ? n(max(actor)) : Infinity;
    holder[key] = Math.min(Math.max(value, 0), limit);
  }
  return data;
}

/**
 * Pontos atuais (disponíveis) editados à mão na ficha. O disponível é "total − gastos"; ao editá-lo, gravamos os gastos
 * (e, se o novo valor passar do total, também o total). Só age quando o campo mudou em relação ao valor atual.
 */
export function pointsSubmit(data, actor) {
  if (!data || typeof data !== "object" || !("zeroPointsAvailable" in data)) return data;
  const raw = data.zeroPointsAvailable;
  delete data.zeroPointsAvailable;
  const value = typeof raw === "string" && raw.trim() === "" ? NaN : Number(raw);
  const points = actor?.system?.points ?? {};
  const current = Math.max(0, n(points.total) - n(points.spent));
  if (!Number.isFinite(value) || value < 0 || value === current) return data;
  data.system ??= {};
  data.system.points ??= {};
  const total = Math.max(n(data.system.points.total ?? points.total), value);
  data.system.points.total = total;
  data.system.points.spent = total - value;
  return data;
}

/** Barra de sobrecarga: sem máximo; acima da escala a barra fica cheia e o valor real continua visível. */
export function overloadView(overload, { showWhenZero = true } = {}) {
  const raw = Math.max(0, n(overload)), value = Math.round(raw * 10) / 10;
  return {
    value, scale: OVERLOAD_SCALE, pct: Math.round(Math.min(100, raw / OVERLOAD_SCALE * 100) * 10) / 10, over: raw > OVERLOAD_SCALE,
    marks: OVERLOAD_THRESHOLDS.map(entry => ({ ...entry, left: Math.round((1 - entry.threshold / OVERLOAD_SCALE) * 1000) / 10, reached: raw >= entry.threshold })), // barra invertida: o valor 0 fica na direita
    tooltip: `Limiares de exaustão por nível de magia (9 a 1): ${OVERLOAD_THRESHOLDS.map(entry => entry.threshold).join(", ")}`,
    visible: showWhenZero || raw > 0
  };
}

export function attributeRows(actor) {
  const system = actor.system, creation = system.creation ?? {}, rolls = creation.attributeRolls ?? [];
  return ATTRIBUTES.map(([key, label]) => {
    const assigned = integer(creation.assignments?.[key], -1);
    return {
      key, label, abbr: ATTRIBUTE_ABBR[key], value: n(system.attributes[key].value),
      effectiveValue: n(system.attributes[key].effectiveValue, system.attributes[key].value), raceBonus: n(system.attributes[key].raceBonus), raceBonusText: signed(system.attributes[key].raceBonus),
      mod: n(system.attributes[key].mod),
      modText: `${n(system.attributes[key].mod) >= 0 ? "+" : ""}${n(system.attributes[key].mod)}`,
      assigned,
      options: rolls.map(roll => ({
        index: roll.index, label: `Rolagem ${roll.index + 1} (${roll.value})`, selected: assigned === roll.index,
        taken: !(assigned === roll.index) && ATTRIBUTES.some(([other]) => other !== key && integer(creation.assignments?.[other], -1) === roll.index)
      }))
    };
  });
}

export function treeRows(actor) {
  const system = actor.system, tree = getTree(system.skillTree), creating = actor.isCreating, created = !creating;
  const raceSkills = system.raceSkillBonuses ?? {};
  const available = n(system.points.available);
  return SKILL_TREE.map(pia => {
    const piaState = tree.pias[pia.id];
    const aras = pia.aracnoids.map(ara => {
      const state = tree.aracnoids[ara.id];
      const total = araTotal(tree, ara.id), target = integer(state.level) + 1, required = araRequirement(target);
      const attempts = integer(state.attempts);
      const duras = ara.duras.map(def => {
        const entry = tree.duras[def.id], baseEffectiveLevel = duraLevel(entry), raceBonus = n(raceSkills[def.id]), level = baseEffectiveLevel + raceBonus, stress = stressFor(entry);
        const learned = isLearned(def, entry);
        const specNames = [...new Set([...def.specs, ...Object.keys(entry.specs)])];
        const targetRoll = 6 * level;
        const successPoints = integer(entry.successPoints);
        // evoluir: precisa de ponto de sucesso da dura-mater e de tentativa da aracnoide (perícia V precisa estar aprendida)
        const canUpgrade = (baseEffectiveLevel >= 1 || !def.learn) && successPoints >= 1 && attempts >= 1;
        return {
          id: def.id, name: def.name, attribute: def.attribute, abbr: def.attribute ? ATTRIBUTE_ABBR[def.attribute] : "—",
          mark: def.marks, marks: [...def.marks].map(letter => ({ letter, ...MARK_LEGEND[letter] })), description: def.description,
          level, generalLevel: baseEffectiveLevel, baseLevel: integer(entry.level), raceBonus, stress, successPoints, passive: def.passive, practice: def.practice, learn: def.learn, custom: def.custom, table: def.table,
          tablePercent: def.table ? tableT(level) : null,
          learned, canRoll: created && Boolean(def.attribute) && !def.passive && learned, needsLearn: level < 1,
          hasSpecs: specNames.length > 0, hasOwnedSpecs: Object.keys(entry.specs).length > 0, specs: specNames.map(name => ({ name, level: integer(entry.specs[name]) })),
          specNames, hasLevelSpecs: Object.values(entry.specs).some(value => value > 0),
          targetRoll, chance: successPoints >= 1 ? Math.round(upgradeSuccessChance(successPoints, targetRoll) * 100) : 0,
          canUpgrade, canTrain: def.practice && baseEffectiveLevel >= 1 && successPoints >= 1,
          canBuy: creating && available >= 1, canDowngrade: baseEffectiveLevel >= 1, canRestore: Boolean(entry.redoLevels?.[baseEffectiveLevel + 1]),
          great: tree.greatSuccesses.includes(def.id), greatAvailable: tree.greatSuccesses.length < 2 || tree.greatSuccesses.includes(def.id),
          favorite: (system.favorites ?? []).includes(def.id), piaName: pia.name, araName: ara.name,
          // a busca acha a dura-mater (ex.: Equitação) pelo nome, sigla do atributo, especializações, descrição, aracnoide e pia-mater, sem acento nem maiúsculas
          searchText: slug([def.name, def.attribute ? ATTRIBUTE_ABBR[def.attribute] : "", ...specNames, def.description, ara.name, pia.name].join(" "))
        };
      });
      return {
        id: ara.id, name: ara.name, level: integer(state.level), total, required, successPoints: integer(state.successPoints), attempts,
        webUses: integer(state.webUses), canUpgrade: total >= required,
        // gerar tentativas só com ponto de sucesso da aracnoide; comprar tentativa só na criação
        canGenerate: created && integer(state.successPoints) >= 1, canBuyAttempt: creating && available >= 1, duras,
        nextLevel: target, maxByTotal: araLevelForTotal(total)
      };
    });
    const levels = aras.map(ara => ara.level), totalLevels = levels.reduce((sum, level) => sum + level, 0);
    const nextPia = integer(piaState.level) + 1;
    return {
      id: pia.id, name: pia.name, level: integer(piaState.level), aracnoids: aras,
      canUpgrade: totalLevels >= piaRequirement(nextPia) && Math.min(...levels) >= nextPia, nextLevel: nextPia, requiredTotal: piaRequirement(nextPia)
    };
  });
}

export function counterRows(actor) {
  return (actor.system.counterCards ?? []).map(card => {
    const info = ASPECT_INFO[card.key];
    const round = value => Math.round(value * 100) / 100;
    const reference = round(card.reference), maxInfo = actor.system.counterMaxInfo?.[card.key];
    const baseIndex = info?.stages?.[0]?.name === "Normal" ? card.rank : card.rank - 1;
    return {
      key: card.key, label: card.aspectName, stage: card.stageName, rank: card.rank, icon: COUNTER_ICONS[card.key] ?? "fa-circle",
      numeric: card.numeric, value: round(card.value), reference, manualMax: Boolean(maxInfo?.hasManual), calculatedMax: maxInfo ? round(maxInfo.calculated) : reference, percent: round(card.percent), bar: Math.min(100, Math.max(0, Math.round(card.percent))),
      inverse: card.inverse, dc: card.nextTestDc, held: Boolean(card.held), treated: Boolean(card.treated),
      isDeath: card.isDeath, isBlood: card.isBlood, isHeat: card.isHeat, isShadow: card.key === "sombra", isCold: card.key === "congelamento",
      description: info?.description ?? "", note: info?.note ?? "",
      stages: (info?.stages ?? []).map((stage, index) => {
        const percent = parseFloat(stage.threshold);
        return {
          name: stage.name, threshold: stage.threshold, lines: stage.lines, current: index === baseIndex,
          // Em aspectos numéricos o limiar também aparece como número (percentual × máximo)
          numericValue: card.numeric && Number.isFinite(percent) ? round(percent * reference / 100) : null
        };
      })
    };
  });
}

export function injuryRows(actor) {
  return (actor.system.damageLog ?? []).map((entry, index) => {
    const info = classifyInjury(entry.amount, actor.system.resources.life.max);
    return { index, location: "", restBonus: { short: false, long: false }, ...entry, amount: Math.round(n(entry.amount) * 10) / 10, remaining: Math.round(n(entry.remaining) * 10) / 10, label: info.label, category: info.category };
  }).reverse();
}

export function deityInfo(id) { return DEITIES.find(deity => deity.id === id) ?? null; }
export const deityOptions = selected => [{ id: "", name: "—", selected: !selected }, ...DEITIES.map(deity => ({ id: deity.id, name: deity.cipher ? `${deity.name} (cifrada)` : deity.name, selected: deity.id === selected }))];

/**
 * Munição de uma arma: o que está carregado (atividade de ataque consumível) e o estoque do calibre no inventário
 * (a atividade de recarga aponta o item de origem). null se a arma não usa munição.
 */
export function ammoOf(system, actor) {
  const activities = Object.values(system.activities ?? {});
  const gun = activities.find(activity => activity.type === "attack" && consumableState(activity));
  if (!gun) return null;
  const store = consumableState(gun), reload = activities.find(activity => activity.type === "reload" && activity.reload?.sourceItem);
  const key = reload?.reload?.sourceItem || system.ammo || "";
  return { loaded: Math.round(store.value * 100) / 100, max: Math.round(store.max * 100) / 100, key, stock: key && actor?.items ? Math.round(stockAvailable(actor.items, key) * 100) / 100 : null, empty: store.value <= 0 };
}

export function itemRows(items, actor, { learnable = false } = {}) {
  return items.map(item => {
    const system = item.system;
    const check = learnable ? actor.checkItemPrerequisites(item) : { met: true, missing: [], warnings: [] };
    const bought = new Set((system.upgradesBought ?? []).map(Number));
    return {
      id: item.id, uuid: item.uuid, name: item.name, img: item.img, type: item.type, system,
      quantity: n(system.quantity, 1), weight: n(system.weight), totalWeight: itemWeight(system), weightUnit: WEIGHT_UNIT,
      sizeCode: system.sizeCode ?? "", sizeLabel: SIZES[system.sizeCode]?.label ?? "", slots: slotCost(system) * n(system.quantity, 1), isContainer: isContainer(system),
      pools: Object.values(system.activities ?? {}).map(activity => ({ activity, store: consumableState(activity) })).filter(entry => entry.store).map(({ activity, store }) => ({ name: activity.name, value: Math.round(store.value * 100) / 100, max: Math.round(store.max * 100) / 100, low: store.max > 0 && store.value / store.max <= 0.25 })),
      ammo: ammoOf(system, actor), lit: Boolean(item.flags?.zero?.light?.on),
      containerName: system.containerId ? (actor?.items?.get?.(system.containerId)?.name ?? "") : "", usePct: Math.round(usageFraction(system) * 100), hasUses: Boolean(system.weightActivity),
      activities: orderedEntries(system.activities).map(activity => ({ id: activity.id, name: activity.name, type: activity.type, icon: ACTIVITY_ICONS[activity.type] ?? "fa-circle", damage: orderedEntries(activity.damage?.parts).map(part => `${part.formula}${part.type ? ` ${damageTypeName(part.type)}` : ""}`).join(" + ") })),
      cost: n(system.cost), learned: Boolean(system.learned) || n(system.cost) === 0, needsLearning: n(system.cost) > 0 && !system.learned,
      tags: system.tags ?? [], searchText: slug([item.name, ...(system.tags ?? []), system.school, system.prerequisites].join(" ")),
      prereqMet: check.met, missing: check.missing, warnings: check.warnings, prerequisites: system.prerequisites,
      level: n(system.level), levelLabel: system.levelLabel || (n(system.level) === 0 ? "Fundamental" : String(system.level)),
      upgrades: (system.upgrades ?? []).map((upgrade, index) => {
        const requirement = learnable ? actor.checkItemPrerequisites(item, upgrade) : { met: true, missing: [] };
        const cost = system.upgradeCostMode === "unico" ? (bought.size ? 0 : n(system.upgradeCostSingle)) : n(upgrade.cost);
        const unlocks = Object.values(system.activities ?? {}).filter(activity => String(activity.upgrade ?? "") !== "" && Number(activity.upgrade) === index).map(activity => activity.name || "Atividade");
        return { index, name: upgrade.name, description: upgrade.description, cost, bought: bought.has(index), met: requirement.met, missing: requirement.missing, unlocks };
      })
    };
  });
}

export function spellGroups(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.level;
    if (!groups.has(key)) groups.set(key, { level: key, label: key === 0 ? "Fundamentais" : `Nível ${key}`, spells: [] });
    groups.get(key).spells.push(row);
  }
  return [...groups.values()].sort((a, b) => a.level - b.level);
}

