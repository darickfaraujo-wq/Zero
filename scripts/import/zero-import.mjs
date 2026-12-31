/**
 * Planejamento da importação de itens (lógica pura, sem Foundry).
 * Entende o formato real do grimório (talentos/magias/equipamentos em português, campo "nome")
 * e o formato genérico antigo (name/type/system).
 */
import { SPELL_COSTS } from "../data/zero-data.mjs";
import { normalizeGrimorioRecord, isGrimorioRecord } from "./grimorio.mjs";
import { slug } from "../util.mjs";
import { legacyActivities } from "../data/activities.mjs";
import { damageTypeId } from "../data/damage-types.mjs";

const GROUP_TYPES = new Map([
  ["spell", "spell"], ["spells", "spell"], ["magia", "spell"], ["magias", "spell"],
  ["talent", "talent"], ["talents", "talent"], ["talento", "talent"], ["talentos", "talent"], ["feature", "talent"], ["features", "talent"],
  ["equipment", "equipment"], ["equipments", "equipment"], ["equipamento", "equipment"], ["equipamentos", "equipment"]
]);

const TYPE_ALIASES = new Map([
  ["spell", "spell"], ["magia", "spell"], ["talent", "talent"], ["feat", "talent"], ["talento", "talent"],
  ["equipment", "equipment"], ["equipamento", "equipment"], ["weapon", "weapon"], ["arma", "weapon"],
  ["feature", "feature"], ["condition", "condition"], ["modification", "modification"]
]);

export const TYPE_IMAGES = {
  spell: "icons/svg/book.svg", talent: "icons/svg/upgrade.svg", equipment: "icons/svg/item-bag.svg",
  weapon: "icons/weapons/swords/sword-simple.svg", feature: "icons/svg/book.svg",
  condition: "icons/svg/aura.svg", modification: "icons/svg/upgrade.svg"
};

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const text = value => typeof value === "string" ? value : value == null ? "" : isRecord(value) || Array.isArray(value) ? JSON.stringify(value) : String(value);
const nameKey = value => slug(text(value));
const numberValue = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isRecord(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

const recordName = record => text(record?.nome ?? record?.name ?? record?.label).trim();

function entryList(payload) {
  const entries = [];
  const add = (value, group) => {
    if (Array.isArray(value)) for (const record of value) entries.push({ record, group });
    else if (isRecord(value) && Array.isArray(value.items)) add(value.items, group);
    else if (isRecord(value) && recordName(value)) entries.push({ record: value, group });
  };
  if (Array.isArray(payload)) { add(payload); return entries; }
  if (!isRecord(payload)) throw new TypeError("O JSON precisa conter uma lista de itens ou um objeto com coleções.");
  if (isRecord(payload.packs)) {
    for (const [group, value] of Object.entries(payload.packs)) {
      if (GROUP_TYPES.has(nameKey(group)) || nameKey(group) === "items") add(value, group);
    }
  }
  for (const group of GROUP_TYPES.keys()) if (Object.prototype.hasOwnProperty.call(payload, group)) add(payload[group], group);
  if (Array.isArray(payload.items)) add(payload.items);
  else if (isRecord(payload.items) && Array.isArray(payload.items.items)) add(payload.items.items);
  if (recordName(payload)) add(payload);
  return entries;
}

function determineType(record, group) {
  const groupType = GROUP_TYPES.get(nameKey(group));
  const rawType = TYPE_ALIASES.get(nameKey(record.type));
  if (groupType === "talent" && (!rawType || rawType === "feature" || rawType === "talent")) return "talent";
  if (groupType === "spell" && (!rawType || rawType === "spell")) return "spell";
  if (groupType === "equipment" && (!rawType || rawType === "equipment" || rawType === "weapon")) return rawType ?? "equipment";
  return rawType ?? groupType ?? null;
}

function sourceSystemOf(record) {
  if (isRecord(record.system)) return record.system;
  if (isRecord(record.data?.system)) return record.data.system;
  if (isRecord(record.data)) return record.data;
  return {};
}

/** Formato genérico antigo (name/type/system). */
function normalizeLegacy(record, group, warnings) {
  const name = text(record.name ?? record.label).trim();
  if (!name) throw new TypeError("Um item importado está sem nome.");
  const type = determineType(record, group);
  if (!type) return null;
  const source = sourceSystemOf(record);
  const system = { description: text(source.description ?? record.description ?? record.summary) };
  if (type === "spell") {
    const rawLevel = Number(source.level ?? source.circle ?? source.nivel ?? record.level);
    let level = Number.isFinite(rawLevel) ? Math.min(9, Math.max(0, Math.trunc(rawLevel))) : 1;
    if (Number.isFinite(rawLevel) && level !== rawLevel) warnings.push(`${name}: nível ${rawLevel} ajustado para ${level} (magias Zero usam 0–9).`);
    const costs = SPELL_COSTS[Math.max(1, level)];
    Object.assign(system, {
      level, levelLabel: level === 0 ? "Fundamental" : String(level), school: text(source.school ?? source.schoolName),
      essenceCost: numberValue(source.essenceCost ?? source.essence, costs.essence), overload: level >= 1 ? costs.overload : 0,
      channelizerRequired: source.channelizerRequired !== false, personalization: text(source.personalization ?? source.version),
      modificationMaterial: text(source.modificationMaterial ?? source.material),
      source: text(source.source), components: text(source.components), time: text(source.time ?? source.castingTime),
      range: text(source.range), target: text(source.target), duration: text(source.duration), area: text(source.area),
      save: text(source.save), concentration: Boolean(source.concentration), ritual: Boolean(source.ritual),
      scaling: text(source.scaling), effectNotes: text(source.effectNotes ?? source.notes)
    });
  } else if (type === "talent") {
    const prerequisites = source.prerequisites ?? source.requirements ?? record.prerequisites ?? "";
    Object.assign(system, {
      cost: Math.max(0, numberValue(source.cost ?? source.pointCost ?? record.cost)), category: text(source.category ?? source.group),
      prerequisites: Array.isArray(prerequisites) ? prerequisites.map(text).join(", ") : text(prerequisites),
      effects: text(source.effects ?? source.effect)
    });
  } else if (type === "equipment") {
    Object.assign(system, {
      quantity: Math.max(0, numberValue(source.quantity, 1)), weight: Math.max(0, numberValue(source.weight)),
      price: text(source.price ?? source.cost), category: text(source.category ?? source.typeLabel),
      properties: text(source.properties), equipped: Boolean(source.equipped)
    });
  } else if (type === "weapon") {
    const damage = source.damage;
    const attribute = text(source.attackAttribute ?? source.attack?.attribute) || "forca";
    const formula = text(isRecord(damage) ? damage.formula ?? damage.parts : damage) || "1d4";
    const damageType = text(isRecord(damage) ? damage.type ?? damage.element : source.damageType);
    Object.assign(system, {
      attackAttribute: ["forca", "destreza", "acuidade", "conjuracao"].includes(attribute) ? attribute : "forca",
      activities: legacyActivities("weapon", { damage: formula, damageType, attackSkill: "acerto_armado" }, damageTypeId),
      category: text(source.category), properties: text(source.properties),
      quantity: Math.max(0, numberValue(source.quantity, 1)), weight: Math.max(0, numberValue(source.weight)),
      price: text(source.price ?? source.cost), equipped: Boolean(source.equipped)
    });
  } else system.category = text(source.category);
  return { name, type, img: text(record.img ?? record.image) || TYPE_IMAGES[type], system };
}

function normalizeItem(record, group, ctx) {
  if (!isRecord(record)) throw new TypeError("Cada item do JSON deve ser um objeto.");
  if (isGrimorioRecord(record)) {
    const item = normalizeGrimorioRecord(record, group, ctx);
    if (!item) return null;
    item.system.sourceJSON = stableStringify(record);
    item.img = text(record.imagem_url) || TYPE_IMAGES[item.type];
    return item;
  }
  return normalizeLegacy(record, group, ctx.warnings);
}

/** Todos os campos de `incoming` já existem com o mesmo valor em `current`? (campos extras do Foundry são ignorados) */
export function isSubset(incoming, current) {
  if (isRecord(incoming)) {
    if (!isRecord(current)) return false;
    return Object.entries(incoming).every(([key, value]) => isSubset(value, current[key]));
  }
  return stableStringify(incoming) === stableStringify(current);
}

const plainSystem = item => item._source?.system ?? item.system ?? {};
const identityOf = item => item.system?.sourceId ? `${item.type}#${item.system.sourceId}` : `${item.type}:${nameKey(item.name)}`;

function equalImported(existing, incoming) {
  const image = text(existing.img ?? TYPE_IMAGES[existing.type]);
  return existing.name === incoming.name && existing.type === incoming.type && image === incoming.img
    && isSubset(incoming.system, plainSystem(existing));
}

export function planItemImport(payload, existingItems = []) {
  const candidates = entryList(payload);
  if (!candidates.length) throw new TypeError("O JSON não contém magias, talentos ou equipamentos reconhecíveis.");

  const ctx = { warnings: [], fundamental: [], shields: [] };
  const skipped = [], conflicts = [], items = [], grouped = new Map();
  for (const { record, group } of candidates) {
    const item = normalizeItem(record, group, ctx);
    if (!item) { skipped.push(recordName(record) || "Item sem nome ou tipo compatível"); continue; }
    const key = identityOf(item);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  }
  for (const variants of grouped.values()) {
    if (variants.length > 1) {
      const first = variants[0];
      if (variants.every(item => stableStringify(item) === stableStringify(first))) items.push(first);
      else conflicts.push({ name: first.name, reason: `O JSON contém ${variants.length} versões diferentes do mesmo item ${first.type}; nenhuma foi importada.` });
    } else items.push(variants[0]);
  }
  if (!items.length && !conflicts.length) throw new TypeError("Nenhum item compatível foi encontrado no JSON.");

  const seenNames = new Map();
  for (const item of items) {
    const key = `${item.type}:${nameKey(item.name)}`;
    seenNames.set(key, [...(seenNames.get(key) ?? []), item.name]);
  }
  const repeated = [...seenNames.values()].filter(list => list.length > 1).map(list => list[0]);
  if (repeated.length) ctx.warnings.push(`Nomes repetidos no JSON (registros diferentes do mesmo tipo, todos importados): ${[...new Set(repeated)].join(", ")}.`);
  if (ctx.shields.length) ctx.warnings.push(`${ctx.shields.length} escudo(s) foram importados com bônus de CA 0, pois o grimório não informa o valor (edite no item).`);

  const creates = [], updates = [], unchanged = [];
  for (const item of items) {
    const identity = identityOf(item);
    let matches = existingItems.filter(existing => existing.type === item.type && existing.system?.sourceId && item.system.sourceId && existing.system.sourceId === item.system.sourceId);
    if (!matches.length) matches = existingItems.filter(existing => existing.type === item.type && nameKey(existing.name) === nameKey(item.name) && !(existing.system?.sourceId && item.system.sourceId && existing.system.sourceId !== item.system.sourceId));
    if (matches.length > 1) {
      conflicts.push({ name: item.name, reason: `Há ${matches.length} itens do tipo ${item.type} que correspondem a "${item.name}" no mundo.` });
      continue;
    }
    if (matches.length === 1) {
      (equalImported(matches[0], item) ? unchanged : updates).push({ existing: matches[0], data: item });
      continue;
    }
    // Nomes iguais em tipos diferentes (ex.: talento e magia "Duplicata") são itens distintos: não é conflito.
    void identity;
    creates.push(item);
  }
  return { creates, updates, unchanged, conflicts, skipped, warnings: ctx.warnings, total: candidates.length };
}

/** Atividades oficiais de versões antigas do sistema que não devem mais existir (a duração agora é da própria atividade, via melhoria). */
const LEGACY_OFFICIAL_ACTIVITIES = ["torre-duracao"];

/** Update plano: só os campos importados são sobrescritos; o que o jogador/mestre editou fora deles é preservado. */
export function buildItemUpdate(existing, desired) {
  const update = { name: desired.name, img: desired.img };
  const current = plainSystem(existing);
  const walk = (value, prefix, before) => {
    if (isRecord(value) && Object.keys(value).length) {
      if (isRecord(before)) {
        for (const key of Object.keys(before)) if (!(key in value)) update[`${prefix}.-=${key}`] = null;
        for (const [key, inner] of Object.entries(value)) walk(inner, `${prefix}.${key}`, before[key]);
      } else update[prefix] = clone(value);
    } else update[prefix] = clone(value);
  };
  for (const [key, value] of Object.entries(desired.system)) {
    if (key === "activities") { for (const [id, activity] of Object.entries(value)) {
      const next = clone(activity), before = current.activities?.[id];
      // ícone e arquivo de som escolhidos pelo mestre numa atividade oficial sobrevivem à sincronização
      if (before?.img && !next.img) next.img = before.img;
      if (before?.animation?.soundFile && next.animation && !next.animation.soundFile) next.animation.soundFile = before.animation.soundFile;
      update[`system.activities.${id}`] = next;
    } }
    else if (key === "extra") walk(value, `system.${key}`, current[key]);
    else update[`system.${key}`] = clone(value);
  }
  // Atividades oficiais que não existem mais nas definições (ou duplicadas de versões antigas) são removidas; as do mestre ficam.
  if (desired.system.activities && current.activities) {
    const wanted = new Set(Object.keys(desired.system.activities));
    for (const [id, activity] of Object.entries(current.activities)) if (!wanted.has(id) && (activity?.official || LEGACY_OFFICIAL_ACTIVITIES.includes(id))) update[`system.activities.-=${id}`] = null;
  }
  return update;
}
