/**
 * Conversão do formato real do grimório (talentos / magias / equipamentos, campos em português)
 * para os dados de Item do sistema Zero. Lógica pura.
 */
import { SPELL_COSTS } from "../data/zero-data.mjs";
import { esc, n, slug } from "../util.mjs";
import { newActivity, newDamagePart } from "../data/activities.mjs";
import { damageTypeId } from "../data/damage-types.mjs";
import { parseDamage, parseArmorBase, parseAttackAttribute } from "../rules/items.mjs";
import { enhanceOfficial } from "./official-items.mjs";

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const text = value => typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();

/** Texto simples do grimório → HTML seguro (parágrafos e quebras de linha). */
export function plainToHtml(value) {
  const raw = text(value);
  if (!raw) return "";
  if (/<\/?(p|br|ul|ol|li|h\d|strong|em|b|i|div|span)\b/i.test(raw)) return raw;
  return raw.split(/\n{2,}/).map(block => `<p>${esc(block).replace(/\n/g, "<br>")}</p>`).join("");
}

export function isGrimorioRecord(record) {
  return isRecord(record) && typeof record.nome === "string";
}

const refList = refs => (Array.isArray(refs) ? refs : []).filter(isRecord).map(ref => ({
  type: text(ref.tipo), sourceId: text(ref.registro_id), name: text(ref.nome), upgrade: text(ref.upgrade)
}));

const upgradeList = upgrades => (Array.isArray(upgrades) ? upgrades : []).filter(isRecord).map(entry => ({
  name: text(entry.nome), description: plainToHtml(entry.descricao), cost: Math.max(0, n(entry.custo)),
  requirements: text(entry.requisitos), refs: refList(entry.requisitos_refs)
}));

function commonSystem(record) {
  return {
    description: plainToHtml(record.descricao),
    sourceId: text(record.id),
    sourceJSON: "",
    tags: (Array.isArray(record.tags) ? record.tags : []).map(text).filter(Boolean),
    cost: Math.max(0, n(record.custo_pontos)),
    prerequisites: text(record.requisitos),
    prerequisiteRefs: refList(record.requisitos_refs),
    author: text(record.autor)
  };
}

function extraFields(record) {
  const extra = record.campos_extras;
  if (isRecord(extra)) return extra;
  if (Array.isArray(extra) && extra.length) return { lista: extra };
  return {};
}

export function normalizeSpell(record, ctx) {
  const rawLevel = text(record.nivel);
  const parsed = Number(rawLevel);
  let level, levelLabel = rawLevel;
  if (/^fundamental$/i.test(rawLevel)) {
    level = 0; levelLabel = "Fundamental"; ctx.fundamental.push(record.nome);
  } else if (/^especial$/i.test(rawLevel)) {
    level = 0; levelLabel = "Especial";
  } else if (Number.isFinite(parsed) && parsed >= 1) {
    level = Math.min(9, Math.trunc(parsed));
    if (level !== parsed) ctx.warnings.push(`${record.nome}: nível ${parsed} ajustado para ${level} (magias Zero usam 1–9).`);
  } else {
    level = 1; ctx.warnings.push(`${record.nome}: nível "${rawLevel}" não reconhecido; usado nível 1.`);
  }
  const damage = parseDamage(record.dano);
  if (!damage.valid) ctx.warnings.push(`${record.nome}: dano "${text(record.dano)}" não pôde ser interpretado como fórmula; mantido só como texto.`);
  const tags = commonSystem(record).tags;
  return {
    ...commonSystem(record),
    level, levelLabel,
    school: tags[0] ?? "",
    essenceCost: Math.max(0, n(record.custo_essencia)),
    overload: level >= 1 ? SPELL_COSTS[level].overload : 0,
    channelizerRequired: false,
    time: text(record.custo_acao), target: text(record.alvos_area), range: text(record.alcance), duration: text(record.duracao),
    effectNotes: text(record.efeitos_extras),
    activities: damage.formula ? damageActivity("damage", damage) : {},
    summonLevel: text(record.invocacao_nivel), summonQuantity: text(record.invocacao_quantidade),
    consumable: text(record.consumivel), versatility: text(record.versatilidade),
    upgrades: upgradeList(record.upgrades), upgradeCostMode: "individual", upgradeCostSingle: 0,
    extra: extraFields(record)
  };
}

export function normalizeTalent(record) {
  const mode = text(record.modo_custo_upgrade) === "unico" ? "unico" : "individual";
  return {
    ...commonSystem(record),
    category: commonSystem(record).tags[0] ?? "",
    effects: "",
    upgrades: upgradeList(record.upgrades), upgradeCostMode: mode, upgradeCostSingle: Math.max(0, n(record.custo_upgrade_unico)),
    extra: extraFields(record)
  };
}

/** Atividade (id estável, para a reimportação ser idempotente) a partir do texto de dano do grimório. */
function damageActivity(kind, damage, { skill = "acerto_armado" } = {}) {
  const note = [damage.note, damage.variants.length > 1 ? `Variantes: ${damage.variants.join(" / ")}` : ""].filter(Boolean).join(" · ");
  const parts = damage.formula ? { p0: newDamagePart(damage.formula, damageTypeId(damage.type), note) } : {};
  if (kind === "attack") return { ataque: newActivity("attack", { id: "ataque", name: "Ataque", attack: { skill, attribute: "item", bonus: 0 }, damage: { applies: "both", parts } }) };
  return { dano: newActivity("damage", { id: "dano", name: "Dano", damage: { applies: "both", parts } }) };
}

/** Decide se um equipamento é arma, armadura/escudo ou item comum. */
export function classifyEquipment(record) {
  const tags = (Array.isArray(record.tags) ? record.tags : []).map(slug);
  const damage = parseDamage(record.dano);
  const isArmor = tags.includes("armadura") || Boolean(parseArmorBase(record.atributo));
  const isShield = tags.includes("escudo");
  const isChanneler = tags.includes("catalizador") || tags.includes("canalizador");
  const isWeapon = !isArmor && !isShield && !isChanneler && (tags.includes("arma") || Boolean(damage.formula));
  return { isArmor, isShield, isWeapon, isChanneler, damage };
}

export function normalizeEquipment(record, ctx) {
  const kind = classifyEquipment(record);
  const base = {
    ...commonSystem(record),
    size: text(record.tamanho), range: text(record.alcance), ammo: text(record.municao),
    slots: Math.max(0, n(record.slots)), bonus: text(record.bonus),
    quantity: 1, weight: 0, price: "", equipped: false,
    channeler: (Array.isArray(record.tags) ? record.tags : []).some(tag => slug(tag) === "catalizador" || slug(tag) === "canalizador"),
    extra: extraFields(record)
  };
  if (kind.isWeapon) {
    if (!kind.damage.valid) ctx.warnings.push(`${record.nome}: dano "${text(record.dano)}" não pôde ser interpretado; revise a fórmula.`);
    return {
      type: "weapon",
      system: {
        ...base, category: base.tags[0] ?? "", properties: base.tags.slice(1).join(", "),
        attackAttribute: parseAttackAttribute(record.atributo),
        activities: damageActivity("attack", kind.damage)
      }
    };
  }
  const armor = kind.isArmor ? parseArmorBase(record.atributo) : null;
  if (kind.isShield) ctx.shields.push(record.nome);
  return {
    type: "equipment",
    system: {
      ...base, category: kind.isShield ? "Escudo" : kind.isArmor ? "Armadura" : (base.tags[0] ?? ""),
      properties: base.tags.slice(1).join(", "),
      armorBase: armor?.base ?? 0, armorAddsDex: armor?.addsDex ?? true, armorClassBonus: 0,
      attackAttribute: kind.isChanneler ? parseAttackAttribute(record.atributo) : "forca",
      activities: kind.isChanneler && kind.damage.formula ? damageActivity("attack", kind.damage) : {}
    }
  };
}

/**
 * @param group "magias" | "talentos" | "equipamentos" (ou equivalentes)
 * @returns {{name, type, system}} pronto para o importador, ou null se o grupo for desconhecido
 */
export function normalizeGrimorioRecord(record, group, ctx) {
  const name = text(record.nome);
  if (!name) throw new TypeError("Um item importado está sem nome.");
  const kind = slug(group);
  if (["magias", "magia", "spells", "spell"].includes(kind)) return enhanceOfficial("magias", record, { name, type: "spell", system: normalizeSpell(record, ctx) }, ctx);
  if (["talentos", "talento", "talents", "talent"].includes(kind)) return { name, type: "talent", system: normalizeTalent(record) };
  if (["equipamentos", "equipamento", "equipment"].includes(kind)) {
    const { type, system } = normalizeEquipment(record, ctx);
    return enhanceOfficial("equipamentos", record, { name, type, system }, ctx);
  }
  return null;
}
