/**
 * Interpretação dos textos do grimório: dano, armadura e atributo de ataque. Lógica pura.
 */
import { n, slug } from "../util.mjs";

const DICE = /^\d*d\d+$/i;

/**
 * "1d4+mod" → fórmula "1d4+@mod"; "1d6/1d8/1d12" → variantes; "1d4 contundente" → tipo; "1d4/alvo" → nota.
 * Retorna sempre uma fórmula válida para Roll (ou string vazia quando não há dado).
 */
export function parseDamage(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return { formula: "", variants: [], type: "", note: "", valid: true };
  let note = "", type = "";
  let body = text;
  const perTarget = body.match(/\/\s*alvo/i);
  if (perTarget) { note = "por alvo"; body = body.replace(/\/\s*alvo/i, ""); }
  const typeMatch = body.match(/\b(contundente|cortante|perfurante|el[eé]trico|fogo|g[eê]lo|[aá]cido|necr[oó]tico|radiante|ps[ií]quico|veneno)\b/i);
  if (typeMatch) { type = typeMatch[1].toLowerCase(); body = body.replace(typeMatch[0], ""); }
  const variants = body.split("/").map(part => normalizeFormula(part)).filter(Boolean);
  const valid = variants.length > 0 && variants.every(isValidFormula);
  return { formula: valid ? variants[0] : "", variants: valid ? variants : [], type, note, valid };
}

function normalizeFormula(part) {
  return String(part ?? "").replace(/\s+/g, "").replace(/(^|[+\-])(mod|str|for|dex|des|con|int|sab|car|von)\b/gi, (_, sign, token) => {
    const map = { mod: "mod", str: "for", for: "for", dex: "des", des: "des" };
    return `${sign}@${map[token.toLowerCase()] ?? token.toLowerCase()}`;
  });
}

function isValidFormula(formula) {
  const terms = formula.replace(/-/g, "+-").split("+").filter(Boolean);
  return terms.length > 0 && terms.every(term => {
    const bare = term.replace(/^-/, "");
    return DICE.test(bare) || /^\d+$/.test(bare) || /^@(mod|for|des|con|int|sab|car|von)$/.test(bare);
  });
}

/** "11+dex" → {base: 11, addsDex: true}; "18" → {base: 18, addsDex: false}; vazio → null. */
export function parseArmorBase(raw) {
  const text = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, "");
  const match = text.match(/^(\d+)(\+(dex|des))?$/);
  if (!match) return null;
  return { base: Number(match[1]), addsDex: Boolean(match[2]) };
}

/** Atributo de ataque da arma: Str/Dex vira "acuidade" (o maior entre Força e Destreza). */
export function parseAttackAttribute(raw) {
  const words = String(raw ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (!words.length) return "forca";
  const hasStr = words.some(word => ["str", "for", "forca"].includes(word));
  const hasDex = words.some(word => ["dex", "des", "destreza"].includes(word));
  const hasCast = words.some(word => ["conj", "conjuracao", "cast", "magia"].includes(word));
  if (hasStr && hasDex) return "acuidade";
  if (hasStr) return "forca";
  if (hasDex) return "destreza";
  if (hasCast) return "conjuracao";
  return "forca";
}

/** Modificador usado para o dano/acerto conforme o atributo escolhido na arma. */
export function weaponModifier(attribute, mods) {
  if (attribute === "acuidade") return Math.max(n(mods.forca), n(mods.destreza));
  if (attribute === "conjuracao") return n(mods.conjuracao);
  return n(mods[attribute]);
}

/** Dados para Roll.evaluate: @mod/@for/@des etc. */
export function damageRollData(mods, attribute) {
  return {
    mod: weaponModifier(attribute, mods), for: n(mods.forca), des: n(mods.destreza), con: n(mods.constituicao),
    int: n(mods.inteligencia), sab: n(mods.sabedoria), car: n(mods.carisma), von: n(mods.vontade)
  };
}
