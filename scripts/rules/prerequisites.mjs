/**
 * Pré-requisitos de talentos e magias do grimório.
 * Texto livre ("Marcial Assassino", "Con 14+", "Antecipação 1+, leitura 1+") vira requisitos verificáveis.
 * O que não puder ser entendido é mostrado como aviso e NUNCA bloqueia por engano.
 */
import { TREE_INDEX, ORIGIN_CATALOG, ATTRIBUTES } from "../data/zero-data.mjs";
import { slug, n } from "../util.mjs";

const ATTRIBUTE_ALIASES = {
  for: "forca", forca: "forca", des: "destreza", destreza: "destreza", con: "constituicao", constituicao: "constituicao",
  von: "vontade", vontade: "vontade", int: "inteligencia", inteligencia: "inteligencia",
  sab: "sabedoria", sabedoria: "sabedoria", car: "carisma", carisma: "carisma"
};

const CLASS_BY_SLUG = Object.fromEntries(ORIGIN_CATALOG.classes.map(entry => [slug(entry.name), entry.id]));
const SUBCLASS_BY_SLUG = Object.fromEntries(ORIGIN_CATALOG.subclasses.map(entry => [slug(entry.name), entry]));

const SKILL_BY_SLUG = (() => {
  const map = new Map();
  for (const dura of Object.values(TREE_INDEX.duras)) {
    map.set(slug(dura.name), { duraId: dura.id, spec: null });
    for (const spec of dura.specs) if (!map.has(slug(spec))) map.set(slug(spec), { duraId: dura.id, spec });
  }
  return map;
})();

/** Separa em requisitos individuais. */
export function parseRequirements(text) {
  return String(text ?? "").split(/[,;]/).map(part => part.trim()).filter(Boolean).map(token => {
    const level = token.match(/^(.+?)\s+(\d+)\s*\+?$/);
    if (level) {
      const label = slug(level[1]);
      if (ATTRIBUTE_ALIASES[label]) return { kind: "attribute", attribute: ATTRIBUTE_ALIASES[label], min: Number(level[2]), text: token };
      const skill = SKILL_BY_SLUG.get(label);
      if (skill) return { kind: "skill", ...skill, min: Number(level[2]), text: token };
    }
    const cleaned = token.replace(/\s*[-–]\s*/g, " ");
    if (slug(cleaned) === slug("Classe Conjuradora")) return { kind: "class", classIds: ["mistico", "manipulador"], text: token };
    const words = cleaned.split(/\s+/);
    const classId = CLASS_BY_SLUG[slug(words[0])];
    if (classId) {
      const subclass = words.length > 1 ? SUBCLASS_BY_SLUG[slug(words.slice(1).join(" "))] : null;
      if (words.length === 1) return { kind: "class", classIds: [classId], text: token };
      if (subclass && subclass.classId === classId) return { kind: "subclass", classIds: [classId], subclassId: subclass.id, text: token };
    }
    return { kind: "name", name: token, text: token };
  });
}

/**
 * @param snapshot {
 *   attributes: {forca: 12, ...}, classId, subclassId,
 *   skillLevel(duraId, spec?) → número,
 *   ownedNames: Set<slug> de talentos/magias aprendidos (inclui upgrades "Nome+"),
 *   knownNames: Set<slug> de todos os nomes que existem no mundo (para saber se dá para verificar)
 * }
 */
export function checkPrerequisites(snapshot, { prerequisites = "", prerequisiteRefs = [] } = {}) {
  const missing = [], warnings = [];
  for (const requirement of parseRequirements(prerequisites)) {
    if (requirement.kind === "attribute") {
      if (n(snapshot.attributes?.[requirement.attribute]) < requirement.min) missing.push(requirement.text);
    } else if (requirement.kind === "skill") {
      if (n(snapshot.skillLevel?.(requirement.duraId, requirement.spec)) < requirement.min) missing.push(requirement.text);
    } else if (requirement.kind === "class") {
      if (!requirement.classIds.includes(snapshot.classId)) missing.push(requirement.text);
    } else if (requirement.kind === "subclass") {
      if (snapshot.subclassId !== requirement.subclassId) missing.push(requirement.text);
    } else {
      const key = slug(requirement.name);
      if (snapshot.ownedNames?.has(key)) continue;
      if (snapshot.knownNames?.has(key)) missing.push(requirement.text);
      else warnings.push(`Não foi possível verificar automaticamente: ${requirement.text}`);
    }
  }
  for (const ref of prerequisiteRefs) {
    const key = slug(ref.upgrade ? `${ref.nome ?? ref.name}` : (ref.nome ?? ref.name));
    const upgradeKey = ref.upgrade ? slug(ref.upgrade) : null;
    const owned = snapshot.ownedNames?.has(upgradeKey ?? key) || snapshot.ownedNames?.has(key);
    if (!owned && key && !missing.some(text => slug(text) === key)) missing.push(ref.upgrade ? `${ref.nome ?? ref.name} (${ref.upgrade})` : (ref.nome ?? ref.name));
  }
  return { met: missing.length === 0, missing, warnings };
}

export const ATTRIBUTE_KEYS = ATTRIBUTES.map(([key]) => key);
