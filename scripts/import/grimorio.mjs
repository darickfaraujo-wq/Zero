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

const inlineMd = value => esc(value)
  .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>").replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
  .replace(/(^|[\s(])\*([^*\s][^*\n]*?)\*(?=$|[\s).,;:!?])/g, "$1<em>$2</em>").replace(/(^|[\s(])_([^_\s][^_\n]*?)_(?=$|[\s).,;:!?])/g, "$1<em>$2</em>")
  .replace(/`([^`\n]+)`/g, "<code>$1</code>");

const tableCells = line => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(cell => cell.trim());

/**
 * Texto do grimório (que pode vir em Markdown) → HTML do sistema: parágrafos, títulos, listas, tabelas, negrito e itálico.
 * O sistema não renderiza Markdown, então nada dele pode sobrar no texto.
 */
export function plainToHtml(value) {
  const raw = text(value);
  if (!raw) return "";
  if (/<\/?(p|br|ul|ol|li|h\d|strong|em|b|i|div|span|table)\b/i.test(raw)) return raw;
  const lines = raw.replace(/\r\n?/g, "\n").split("\n"), out = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    if (/^\s*\|.*\|\s*$/.test(line)) { // tabela
      const block = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) block.push(lines[i++]);
      const separator = block.findIndex(row => /^\s*\|?[\s:|-]+\|?\s*$/.test(row) && row.includes("-"));
      const head = separator > 0 ? block.slice(0, separator) : [], body = block.filter((row, index) => index !== separator && !head.includes(row));
      const row = (cells, tag) => `<tr>${tableCells(cells).map(cell => `<${tag}>${inlineMd(cell)}</${tag}>`).join("")}</tr>`;
      out.push(`<table class="zero-table">${head.length ? `<thead>${head.map(r => row(r, "th")).join("")}</thead>` : ""}<tbody>${body.map(r => row(r, "td")).join("")}</tbody></table>`);
      continue;
    }
    const heading = line.match(/^\s*#{1,6}\s+(.*)$/);
    if (heading) { out.push(`<h4>${inlineMd(heading[1])}</h4>`); i += 1; continue; }
    if (/^\s*[-*•]\s+/.test(line)) { // lista
      const items = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, ""));
      out.push(`<ul>${items.map(item => `<li>${inlineMd(item)}</li>`).join("")}</ul>`); continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) { // lista numerada
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      out.push(`<ol>${items.map(item => `<li>${inlineMd(item)}</li>`).join("")}</ol>`); continue;
    }
    const paragraph = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(\||#{1,6}\s|[-*•]\s|\d+[.)]\s)/.test(lines[i])) paragraph.push(lines[i++]);
    if (!paragraph.length) { paragraph.push(lines[i++]); }
    const only = paragraph.length === 1 && paragraph[0].trim().length <= 60 && /:\s*$/.test(paragraph[0]);
    out.push(only ? `<p><strong>${inlineMd(paragraph[0].trim())}</strong></p>` : `<p>${paragraph.map(inlineMd).join("<br>")}</p>`);
  }
  return out.join("");
}

/**
 * Tira da descrição o texto de melhorias que o grimório repetiu nela (as melhorias já aparecem em uma seção própria).
 * Só remove quando a descrição da melhoria aparece idêntica (ignorando espaços) e leva junto o rótulo "Nome:" logo antes.
 */
export function stripUpgradeText(description, upgrades = []) {
  let result = text(description);
  for (const upgrade of upgrades ?? []) {
    const body = text(upgrade?.descricao).replace(/\s+/g, " ");
    if (body.length < 12) continue;
    const words = body.split(" ").map(word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
    const label = text(upgrade?.nome).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?:^|\\n)[ \\t]*(?:${label}\\s*:?\\s*)?${words}[ \\t]*`, "i");
    result = result.replace(pattern, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  return result;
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
    description: plainToHtml(stripUpgradeText(record.descricao, record.upgrades)),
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
  if (["talentos", "talento", "talents", "talent"].includes(kind)) return enhanceOfficial("talentos", record, { name, type: "talent", system: normalizeTalent(record) }, ctx);
  if (["equipamentos", "equipamento", "equipment"].includes(kind)) {
    const { type, system } = normalizeEquipment(record, ctx);
    return enhanceOfficial("equipamentos", record, { name, type, system }, ctx);
  }
  return null;
}
