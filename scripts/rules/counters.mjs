/**
 * Aspectos (contadores): Veneno, Radiante/Luz, Morte, Quentura, Congelamento, Sangue e Sombra.
 * Lógica pura portada do sistema anterior, mais a detecção de "estado calmo" usada para
 * evitar trabalho desnecessário a cada mudança do tempo do mundo.
 */
import { ASPECT_MAX_KEYS, COUNTER_DEFINITIONS, DEFAULT_ASPECT_MAX, LIMB_FACTORS, defaultCounters } from "../data/zero-data.mjs";
import { n, integer, clamp, clone, mergeDefaults } from "../util.mjs";

export const COUNTER_ICONS = {
  veneno: "fa-vial", radiante: "fa-sun", morte: "fa-skull", quentura: "fa-temperature-high",
  congelamento: "fa-snowflake", sangue: "fa-droplet", sombra: "fa-moon"
};

export function bloodMaximum(system) {
  const race = system.details?.race ?? "humano";
  const factors = LIMB_FACTORS[race] ?? LIMB_FACTORS.humano;
  return Object.entries(factors).reduce((max, [limb, factor]) => {
    return max * Math.pow(1 - factor, Math.max(0, integer(system.details?.lostLimbs?.[limb])));
  }, 100);
}

/** Sangue e Sombra seguem em porcentagem; os demais aspectos são numéricos (valor / máximo editável). */
export const isNumericCounter = key => !["sangue", "sombra"].includes(key);

/** Ficha antiga: o máximo ainda está gravado em `reference` (substituído pelo cálculo por raça e talentos). */
export const hasLegacyCounterMax = raw => raw?.reference !== undefined && raw?.reference !== null;

const round6 = value => Math.round(value * 1e6) / 1e6;

/**
 * Máximo dos aspectos numéricos: máximo da raça → "definir" (havendo vários, o maior) → soma dos "somar"; mínimo 1.
 * O ajuste manual (`overrides`, 0 = sem ajuste) prevalece sobre o cálculo. Retorna, por aspecto,
 * { value, calculated, base, set, add, manual, hasManual }.
 */
export function computeAspectMaxima({ raceMax = {}, modifiers = [], overrides = {} } = {}) {
  const valid = (Array.isArray(modifiers) ? modifiers : []).filter(entry => entry && ASPECT_MAX_KEYS.includes(entry.aspecto) && ["definir", "somar"].includes(entry.modo) && Number.isFinite(Number(entry.valor)));
  const out = {};
  for (const key of ASPECT_MAX_KEYS) {
    const base = n(raceMax?.[key], DEFAULT_ASPECT_MAX);
    const sets = valid.filter(entry => entry.aspecto === key && entry.modo === "definir").map(entry => Number(entry.valor));
    const add = valid.filter(entry => entry.aspecto === key && entry.modo === "somar").reduce((sum, entry) => sum + Number(entry.valor), 0);
    const set = sets.length ? Math.max(...sets) : null;
    const calculated = round6(Math.max(1, (set ?? base) + add));
    const manual = n(overrides?.[key]) > 0 ? round6(Math.max(1, n(overrides[key]))) : 0;
    out[key] = { value: manual || calculated, calculated, base, set, add, manual, hasManual: manual > 0 };
  }
  return out;
}

/**
 * Conversão (única) de fichas antigas: máximo antigo 100 → valor atual proporcional ao máximo padrão (40/100 → 4/10);
 * máximo antigo diferente de 100 era um ajuste manual → vira `maxOverride`, sem mexer no valor.
 * Devolve uma lista { key, value?, maxOverride? } só com os contadores que ainda têm `reference`.
 */
export function legacyCounterMigration(counters = {}) {
  const changes = [];
  for (const key of Object.keys(COUNTER_DEFINITIONS)) {
    const raw = counters?.[key];
    if (!hasLegacyCounterMax(raw)) continue;
    const change = { key };
    if (isNumericCounter(key)) {
      const definition = COUNTER_DEFINITIONS[key];
      const reference = n(raw.reference) > 0 ? n(raw.reference) : n(definition.stageMax ?? definition.max, 100);
      if (reference === 100) change.value = Math.round(n(raw.value) / 100 * DEFAULT_ASPECT_MAX * 1000) / 1000;
      else change.maxOverride = reference;
    }
    changes.push(change);
  }
  return changes;
}

export function counterStage(key, raw, system) {
  const definition = COUNTER_DEFINITIONS[key];
  // "máximo" = valor que equivale a 100% (o estágio final). Quentura e Congelamento ainda vão até 150% desse valor.
  let normalMax;
  if (key === "sangue") normalMax = bloodMaximum(system);
  else if (!isNumericCounter(key)) normalMax = n(definition.stageMax ?? definition.max, 100);
  else if (hasLegacyCounterMax(raw)) normalMax = n(raw.reference) > 0 ? n(raw.reference) : n(definition.stageMax ?? definition.max, 100);
  else normalMax = n(system.counterMax?.[key]) > 0 ? n(system.counterMax[key]) : DEFAULT_ASPECT_MAX;
  const overflow = definition.stageMax ? definition.max / definition.stageMax : 1;
  const cap = key === "sangue" ? normalMax : normalMax * overflow;
  const value = clamp(raw.value, 0, cap);
  const pct = normalMax ? round6(value / normalMax * 100) : 0;
  let rank = 0;
  if (definition.inverse) {
    if (key === "sangue") rank = pct <= 0 ? 4 : pct <= 50 ? 3 : pct <= 70 ? 2 : pct <= 80 ? 1 : 0;
    else rank = pct <= 0 ? 4 : pct <= 25 ? 3 : pct <= 50 ? 2 : pct <= 75 ? 1 : 0;
  } else if (pct >= 100) rank = 3;
  else if (pct >= 67) rank = 2;
  else if (pct >= 33) rank = 1;
  const dcBase = key === "quentura" ? 10 : key === "sangue" ? 20 : null;
  const testDcOverride = Math.max(0, n(raw.testDcOverride));
  return {
    key, ...clone(raw), value, normalMax, cap, percent: pct, rank, reference: normalMax, numeric: isNumericCounter(key),
    aspectName: definition.label, label: definition.stages[rank] ?? definition.stages.at(-1),
    stageName: definition.stages[rank] ?? definition.stages.at(-1), inverse: definition.inverse,
    icon: COUNTER_ICONS[key] ?? "fa-circle",
    nextTestDc: dcBase === null ? null : testDcOverride || dcBase + Math.max(0, integer(raw.constitutionChecks)) * 5,
    testDcOverride,
    isHeat: key === "quentura", isBlood: key === "sangue", isDeath: key === "morte",
    immobilized: key === "congelamento" && pct >= 150
  };
}

export function counterCards(system) {
  const counters = mergeDefaults(defaultCounters(), system.counters ?? {});
  return Object.keys(COUNTER_DEFINITIONS).map(key => counterStage(key, counters[key], system));
}

export function interactionCards(cards) {
  const by = Object.fromEntries(cards.map(card => [card.key, card]));
  const active = key => (by[key]?.rank ?? 0) >= 1;
  const pct = key => by[key]?.percent ?? 0;
  const list = [
    ["esvaecimento", "Esvaecimento", pct("sombra") + pct("sangue") < 100, "Sombra + Sangue abaixo de 100%."],
    ["combustao", "Combustão Espiritual", active("morte") && active("radiante"), "Morte e Radiante/Luz ativos."],
    ["purificacao", "Purificação Forçada", (by.radiante?.rank ?? 0) >= 2 && pct("sombra") <= 50, "Radiante/Luz II e perda de memória por Sombra."],
    ["dissolucao", "Dissolução Existencial", (by.morte?.rank ?? 0) >= 2 && pct("sombra") <= 50, "Morte II e perda de memória por Sombra."],
    ["putrefacao", "Putrefação Viva", active("morte") && active("veneno"), "Morte e Veneno ativos."],
    ["falencia", "Falência Vital", active("morte") && active("sangue"), "Morte e Sangue em estado crítico."],
    ["septicemia", "Septicemia Acelerada", active("quentura") && active("veneno"), "Quentura e Veneno ativos."],
    ["colapso", "Colapso Hipovolêmico", (by.quentura?.rank ?? 0) >= 2 && pct("sangue") < 70, "Quentura II e Sangue abaixo de 70%."],
    ["cristalizacao", "Cristalização Hemática", pct("sangue") < 50 && active("congelamento"), "Sangue abaixo de 50% e Congelamento ativo."],
    ["metabolismo", "Metabolismo Lento", active("congelamento"), "Congelamento ativo."],
    ["choque", "Choque Térmico", active("quentura") && active("congelamento"), "Quentura e Congelamento ativos."]
  ];
  return list.map(([id, name, enabled, description]) => ({ id, name, enabled, description }));
}

/** Desvantagem e falha automática impostas pelos aspectos a um teste de dura-mater. */
export function counterTestRule(cards, dura) {
  const by = Object.fromEntries(cards.map(card => [card.key, card]));
  const physical = ["forca", "destreza", "constituicao"].includes(dura.attribute);
  const disadvantaged = (physical && ((by.congelamento?.rank ?? 0) >= 1 || (by.quentura?.rank ?? 0) >= 2))
    || (["inteligencia", "sabedoria"].includes(dura.attribute) && (by.sombra?.rank ?? 0) >= 1)
    || (dura.id === "concentracao_magica" && (by.sangue?.rank ?? 0) >= 1);
  return { disadvantaged, automaticFailure: dura.attribute === "forca" && (by.veneno?.rank ?? 0) >= 3 };
}

/**
 * "Calmo" = nenhum aspecto fora do estado normal. Atores calmos não precisam ser percorridos a cada
 * mudança do tempo do mundo (os relógios são reancorados quando deixam de ser calmos).
 */
export function countersAreQuiet(system) {
  const counters = mergeDefaults(defaultCounters(), system.counters ?? {});
  for (const key of Object.keys(COUNTER_DEFINITIONS)) {
    const card = counterStage(key, counters[key], system);
    const resting = card.inverse ? card.value >= card.normalMax : card.value <= 0;
    if (!resting || card.rounds > 0) return false;
  }
  return true;
}

/** Aspectos que ativaram, desativaram ou mudaram de estágio entre dois estados. */
export function aspectChanges(before, after) {
  const by = Object.fromEntries(before.map(card => [card.key, card]));
  const changes = [];
  for (const card of after) {
    const old = by[card.key];
    if (!old || old.rank === card.rank) continue;
    const kind = old.rank === 0 ? "activated" : card.rank === 0 ? "deactivated" : "stage";
    changes.push({ key: card.key, label: card.aspectName, from: old.stageName, to: card.stageName, fromRank: old.rank, toRank: card.rank, kind, value: card.value, reference: card.reference, numeric: card.numeric, percent: card.percent });
  }
  return changes;
}

/** Interações que passaram a valer ou deixaram de valer. */
export function interactionChanges(before, after) {
  const was = Object.fromEntries(before.map(item => [item.id, item.enabled]));
  return after.filter(item => Boolean(was[item.id]) !== Boolean(item.enabled)).map(item => ({ ...item, kind: item.enabled ? "activated" : "deactivated" }));
}
