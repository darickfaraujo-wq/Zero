/**
 * Árvore de perícias (Pia-mater › Aracnoide › Dura-mater): lógica pura.
 * Dura-mater SEM especialização: o nível é o `level` (upável).
 * Dura-mater COM especialização: o nível geral é obrigatoriamente a SOMA dos níveis das especializações e não sobe sozinho;
 * `level` fica sempre em 0 (normalizeTree move qualquer nível geral antigo para a especialização "Geral").
 */
import { TREE_INDEX, defaultSkillTree } from "../data/zero-data.mjs";
import { n, integer, clamp, mergeDefaults, specKey } from "../util.mjs";

/** Especialização que recebe o nível geral antigo de fichas anteriores à regra "geral = soma das especializações". */
export const GENERAL_SPEC = "Geral";

/** Nível geral (soma das especializações quando existem) — `level` é 0 nas durais com especialização. */
export const duraLevel = entry => integer(entry?.level) + Object.values(entry?.specs ?? {}).reduce((sum, value) => sum + Math.max(0, integer(value)), 0);

/** Nomes das especializações de uma dura-mater: as da definição e as que a ficha já tem (personalizadas ou não). */
export const specNames = (definition, entry) => [...new Set([...(definition?.specs ?? []), ...Object.keys(entry?.specs ?? {})])];

/** Nível usado em um teste ou em uma dificuldade: o da especialização escolhida ou o geral (soma). */
export const levelForSpec = (entry, spec) => spec ? Math.max(0, integer(entry?.specs?.[spec])) : duraLevel(entry);

/** Especialização de maior nível (empate: a primeira) — usada quando um acerto não informa qual somar. */
export function bestSpec(entry) {
  let best = null;
  for (const [name, value] of Object.entries(entry?.specs ?? {})) if (best === null || integer(value) > integer(entry.specs[best])) best = name;
  return best;
}

/** Ficha anterior à regra "geral = soma das especializações": tem nível geral gravado em uma dura-mater com especialização. */
export const hasLegacyGeneralLevel = tree => Object.entries(tree?.duras ?? {}).some(([id, entry]) => integer(entry?.level) > 0 && TREE_INDEX.duras[id] && specNames(TREE_INDEX.duras[id], entry).length > 0);

/** Estresse: pontos de sucesso acima do dobro do nível efetivo (mínimo 2). */
export function stressFor(entry) {
  const floor = Math.max(2, duraLevel(entry) * 2);
  return Math.max(0, integer(entry?.successPoints) - floor);
}

/** Antecipação virou especialização de Leitura (ficha original). Dados antigos são incorporados. */
export function migrateSkillTree(raw) {
  const tree = raw ?? {};
  const old = tree.duras?.antecipacao;
  if (old) {
    tree.duras.leitura ??= {};
    const leitura = tree.duras.leitura;
    leitura.specs ??= {};
    const level = Math.max(0, integer(old.level) + Object.values(old.specs ?? {}).reduce((sum, value) => sum + integer(value), 0));
    if (level > 0) leitura.specs.Antecipação = Math.max(integer(leitura.specs.Antecipação), level);
    delete tree.duras.antecipacao;
  }
  return tree;
}

/** Tree completa, sem ids desconhecidos, com todos os campos padrão. */
export function getTree(raw) {
  const tree = mergeDefaults(defaultSkillTree(), migrateSkillTree(raw ? JSON.parse(JSON.stringify(raw)) : {}));
  for (const key of Object.keys(tree.duras)) if (!TREE_INDEX.duras[key]) delete tree.duras[key];
  for (const key of Object.keys(tree.aracnoids)) if (!TREE_INDEX.aracnoids[key]) delete tree.aracnoids[key];
  for (const key of Object.keys(tree.pias)) if (!TREE_INDEX.pias[key]) delete tree.pias[key];
  return tree;
}

/**
 * `foldSpecs` (padrão): dura-mater com especialização não tem nível geral próprio; o nível geral antigo vira a especialização "Geral"
 * (o nível total não muda). Criaturas não têm especializações na ficha e ficam de fora.
 */
export function normalizeTree(tree, { foldSpecs = true } = {}) {
  for (const [id, entry] of Object.entries(tree.duras)) {
    entry.level = Math.max(0, integer(entry.level));
    entry.successPoints = Math.max(0, integer(entry.successPoints));
    entry.specs ??= {};
    const cleaned = {};
    for (const [name, value] of Object.entries(entry.specs)) {
      const key = specKey(name);
      if (key) cleaned[key] = Math.max(0, integer(value));
    }
    entry.specs = cleaned;
    if (foldSpecs && entry.level > 0 && specNames(TREE_INDEX.duras[id], entry).length > 0) {
      entry.specs[GENERAL_SPEC] = Math.max(0, integer(entry.specs[GENERAL_SPEC])) + entry.level;
      entry.level = 0;
    }
    entry.stress = stressFor(entry);
    entry.upgradeInvestment = Math.max(0, integer(entry.upgradeInvestment));
    entry.levelHistory ??= {};
    entry.redoLevels ??= {};
    entry.trainedAt = n(entry.trainedAt);
  }
  for (const entry of Object.values(tree.aracnoids)) {
    entry.level = Math.max(0, integer(entry.level));
    entry.successPoints = Math.max(0, integer(entry.successPoints));
    entry.webUses = clamp(integer(entry.webUses), 0, entry.level);
    entry.attempts = Math.max(0, integer(entry.attempts));
  }
  tree.attempts = 0; // as tentativas agora são individuais de cada aracnoide
  tree.greatSuccesses = [...new Set((tree.greatSuccesses ?? []).filter(key => tree.duras[key]))].slice(0, 2);
  tree.pendingSuccesses ??= [];
  return tree;
}

export const levelOf = (tree, duraId) => duraLevel(tree.duras?.[duraId]);
export const specLevel = (tree, duraId, spec) => integer(tree.duras?.[duraId]?.specs?.[spec]);

/** Soma dos níveis das dura-maters de uma aracnoide. */
export function araTotal(tree, araId) {
  return TREE_INDEX.aracnoids[araId].duras.reduce((sum, dura) => sum + levelOf(tree, dura.id), 0);
}

/** Maior nível de aracnoide alcançável com um total de níveis de dura-mater: N(N+1)/2 + 2 por nível. */
export function araLevelForTotal(total) {
  let level = 0;
  while ((level + 1) * (level + 2) / 2 + 2 <= total) level += 1;
  return level;
}

export const araRequirement = targetLevel => targetLevel * (targetLevel + 1) / 2 + 2;

/** Pia-mater: soma de níveis das aracnoides (10 por nível acima de 1) e todas precisam alcançar o nível. */
export function piaRequirement(targetLevel) { return 10 * (targetLevel - 1); }

/** Atributo limitante de certas perícias mágicas: o nível não pode superar o valor do atributo. */
export function limitedAttributeFor(duraId) {
  if (duraId === "eficiencia_magica") return "inteligencia";
  if (["recuperacao_magica", "recuperacao_sobrecarregada"].includes(duraId)) return "constituicao";
  return null;
}

/** Uma perícia com marca V sem nível ainda não foi aprendida e não pode ser usada. */
export function isLearned(definition, entry) {
  return !definition.learn || duraLevel(entry) >= 1;
}

/** Pode rolar um teste próprio? (passivas e não aprendidas não podem; ataques usam allowPassive.) */
export function rollBlockReason(definition, entry, { allowPassive = false } = {}) {
  if (!definition.attribute) return "Esta dura-mater é passiva e não possui rolagem definida.";
  if (definition.passive && !allowPassive) return `${definition.name} é passiva: soma bônus a outros testes e não tem rolagem própria.`;
  if (!isLearned(definition, entry)) return `${definition.name} precisa ser aprendida (marca V) antes de ser usada.`;
  return "";
}

/**
 * Treino (marca I): testa a evolução sem gastar tentativa da aracnoide. Os pontos de sucesso da
 * dura-mater se perdem qualquer que seja o resultado. Aprendizado soma ao total.
 */
export function resolveTraining({ successPoints, level, rolls, bonus = 0 }) {
  const points = Math.max(0, integer(successPoints));
  const results = (rolls ?? []).slice(0, points).map(value => integer(value));
  if (results.length !== points) throw new RangeError("O treino exige um d10 para cada ponto de sucesso.");
  const sum = results.reduce((total, value) => total + value, 0);
  const total = sum + Math.max(0, integer(bonus));
  const target = 6 * Math.max(0, integer(level));
  return { results, sum, bonus: Math.max(0, integer(bonus)), total, target, success: points > 0 && total >= target };
}
