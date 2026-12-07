/**
 * Efeitos configuráveis das feridas (definidos pelo mestre; nenhum vem pré-definido).
 * Regra: { id, label, enabled, interval, target, aspect, amount, unit, direction, perWound, onlyUntreated, minSeverity }
 */
import { n, integer } from "../util.mjs";

/** Duração de cada intervalo em segundos (uma rodada de combate = 15 s, como nos testes de Morte). */
export const WOUND_INTERVALS = { round: 15, minute: 60, hour: 3600, day: 86400 };
export const WOUND_INTERVAL_LABELS = { round: "por rodada (combate)", minute: "por minuto", hour: "por hora", day: "por dia" };
export const WOUND_TARGETS = { aspect: "Aspecto", life: "Vida", stamina: "Stamina" };
export const SEVERITY_RANK = { light: 0, wound: 1, "light-scar": 2, "deep-scar": 3 };

export function newWoundRule(overrides = {}) {
  return {
    id: overrides.id ?? `w${Math.random().toString(36).slice(2, 9)}`, label: "Nova regra", enabled: true, interval: "round",
    target: "aspect", aspect: "sangue", amount: 1, unit: "percent", direction: "decrease", perWound: true, onlyUntreated: false, minSeverity: "", ...overrides
  };
}

/** Feridas que ainda valem para a regra. */
export function matchingWounds(log, rule) {
  return (log ?? []).filter(entry => n(entry.remaining) > 0
    && (!rule.onlyUntreated || !entry.treated)
    && (!rule.minSeverity || (SEVERITY_RANK[entry.injury] ?? 0) >= (SEVERITY_RANK[rule.minSeverity] ?? 0)));
}

/**
 * Variação (com sinal) que a regra causa depois de `times` intervalos.
 * @param bases { reference, lifeMax, staminaMax } — base do percentual conforme o alvo
 */
export function woundEffect(rule, log, times, bases = {}) {
  const wounds = matchingWounds(log, rule);
  const count = rule.perWound ? wounds.length : (wounds.length ? 1 : 0);
  if (!count || !integer(times)) return { delta: 0, count };
  const base = rule.target === "life" ? n(bases.lifeMax) : rule.target === "stamina" ? n(bases.staminaMax) : n(bases.reference, 100);
  const unitValue = rule.unit === "percent" ? n(rule.amount) * base / 100 : n(rule.amount);
  const delta = unitValue * count * integer(times);
  return { delta: rule.direction === "increase" ? delta : -delta, count };
}

export function describeWoundRule(rule) {
  const target = rule.target === "aspect" ? `${rule.aspect}` : rule.target === "life" ? "Vida" : "Stamina";
  return `${rule.direction === "increase" ? "+" : "−"}${rule.amount}${rule.unit === "percent" ? "%" : ""} de ${target} ${WOUND_INTERVAL_LABELS[rule.interval]}${rule.perWound ? ", por ferida" : ""}`;
}
