/** Regras puras de aplicação de atividades: dano com redução, salvaguarda, cura e efeitos. */
import { n, integer } from "../util.mjs";
import { attackDamageTier, applyDamageReduction } from "./zero-rules.mjs";

/**
 * Resolve o dano de várias partes (cada uma com tipo) contra um alvo.
 * @param parts [{ total, type, label? }]
 * @param reduction percentual de redução física do alvo
 * @param physical (typeId) => boolean — se o tipo sofre a redução física (sem tipo = físico)
 * @param multiplier 1 = dano inteiro, 0.5 = metade (salvaguarda), 0 = nenhum
 */
export function resolveDamage(parts, { reduction = 0, physical = () => true, multiplier = 1, resistAll = false, flat = 0 } = {}) {
  const lines = parts.map(part => {
    const raw = Math.max(0, n(part.total));
    const scaled = Math.floor(raw * n(multiplier, 1) * (resistAll ? 0.5 : 1));
    const percent = physical(part.type ?? "") ? n(reduction) : 0;
    const final = applyDamageReduction(scaled, percent);
    return { type: part.type ?? "", label: part.label ?? "", raw, scaled, reduction: percent, final };
  });
  // Redução fixa (armadura equipada e guarda do escudo): corta o dano físico que sobrou, linha a linha.
  let left = Math.max(0, n(flat)), cut = 0;
  if (left > 0) for (const line of lines) {
    if (!physical(line.type)) continue;
    const take = Math.min(left, line.final);
    line.final -= take; left -= take; cut += take;
  }
  return { lines, raw: lines.reduce((sum, line) => sum + line.raw, 0), final: lines.reduce((sum, line) => sum + line.final, 0), flat: cut };
}

/** Soma o custo próprio da atividade ao custo de recurso do item, salvo quando a atividade o substitui. */
export function activityResourceCost({ resource = "none", mode = "item", amount = 0 } = {}, item = {}, { baseCostPaid = false } = {}) {
  const own = Math.max(0, n(amount));
  if (mode === "override" || baseCostPaid === true || baseCostPaid === resource || resource === "none") return own;
  const base = resource === "essence" ? n(item.essenceCost) : resource === "stamina" ? n(item.staminaCost) : 0;
  return own + Math.max(0, base);
}

/** Limite de ataques de um multi-ataque. */
export const MAX_MULTI_ATTACKS = 10;

/** Valor próprio de uma atividade consumível (ou null se ela não é consumível). */
export function consumableState(activity) {
  const store = activity?.consumable;
  if (!store?.enabled) return null;
  return { amount: Math.max(0, n(store.amount, 1)), value: Math.max(0, n(store.value)), max: Math.max(0, n(store.max)), prompt: Boolean(store.prompt), reloadItem: String(store.reloadItem ?? ""), rest: String(store.rest ?? "") };
}

/**
 * Multi-ataque: lista (em ordem) das atividades de ataque que serão usadas, repetindo cada uma `count` vezes.
 * { ids, distinct } ou { error }.
 */
export function multiAttackPlan(activity, activities = {}) {
  const multi = activity?.multi ?? {};
  const entries = [[multi.first, multi.firstCount], [multi.second, multi.secondCount]].filter(([id]) => id);
  if (!entries.length) return { error: "Escolha ao menos um ataque para o multi-ataque." };
  const ids = [];
  for (const [id, count] of entries) {
    const target = activities[id];
    if (!target || target.type !== "attack" || id === activity.id) return { error: "O multi-ataque só usa atividades de ataque deste item." };
    for (let i = 0; i < Math.min(MAX_MULTI_ATTACKS, Math.max(1, Math.trunc(n(count, 1)))); i++) ids.push(id);
  }
  if (ids.length > MAX_MULTI_ATTACKS) return { error: `O multi-ataque faz no máximo ${MAX_MULTI_ATTACKS} ataques.` };
  return { ids, distinct: [...new Set(ids)] };
}

/** Recarga: quanto devolver ao valor da atividade consumível alvo. { amount } ou { error }. */
export function reloadPlan(store, reload = {}) {
  if (!store) return { error: "A atividade escolhida não é consumível." };
  const room = store.max > 0 ? store.max - store.value : Infinity;
  if (room <= 0) return { error: "Já está cheio." };
  if (reload.full) return store.max > 0 ? { amount: room } : { error: "Defina o máximo da atividade consumível para recarregar tudo." };
  return { amount: Math.min(Math.max(1, Math.trunc(n(reload.amount, 1))), room) };
}

/** A atividade só existe depois de a melhoria que a libera ser adquirida (`upgrade` = índice da melhoria). */
export function activityLocked(system, activity) {
  const raw = activity?.upgrade;
  if (raw === undefined || raw === null || raw === "" || raw === -1 || raw === "-1") return false;
  const index = Number(raw);
  return Number.isInteger(index) && index >= 0 && !(system?.upgradesBought ?? []).map(Number).includes(index);
}

/** Atividades que não são ataque mas podem exigir acerto. */
export const HIT_ELIGIBLE_TYPES = ["damage", "heal", "effect"];

/** Rola acerto: todo ataque e, com "Exige acerto" ligado, dano/cura/efeito com alvo (não pessoal). */
export const activityRollsHit = activity => activity?.type === "attack" || (Boolean(activity?.requiresHit) && HIT_ELIGIBLE_TYPES.includes(activity?.type) && activity?.target?.type !== "self");

/** Acerto reaproveitado: atividade que não é ataque, chamada por outra que já rolou acerto, não rola de novo. */
export const inheritedAttack = (activity, parent) => activity?.type !== "attack" && activityRollsHit(activity) && parent?.attack ? parent.attack : null;

/** Precisa rolar o próprio acerto (e, portanto, perguntar as vantagens). */
export const needsOwnHitRoll = (activity, parent) => activityRollsHit(activity) && !inheritedAttack(activity, parent);

/**
 * Efeitos das condições do alvo sobre um ataque contra ele (`targetFx` = conditionEffects do alvo):
 * vantagem de quem ataca de perto (Caído), acerto automático corpo a corpo (Inconsciente) e acerto crítico (Paralisado, Inconsciente).
 */
export function targetConditionOnAttack(targetFx, { melee = false } = {}) {
  return {
    advantage: melee ? n(targetFx?.attackedNear) : 0,
    autoHit: melee && Boolean(targetFx?.autoHitMelee),
    critOnHit: Boolean(targetFx?.critAll) || (melee && Boolean(targetFx?.critMelee))
  };
}

/** Condições do alvo que dependem de o ataque ser corpo a corpo (para perguntar quando o sistema não sabe). */
export const dependsOnMelee = targetFx => n(targetFx?.attackedNear) > 0 || Boolean(targetFx?.autoHitMelee) || Boolean(targetFx?.critMelee);

/**
 * Resultado do ataque contra a defesa do alvo (um 20 nunca erra: no mínimo atinge a Stamina).
 * `autoHit` (corpo a corpo contra Inconsciente) acerta sempre; `critOnHit` torna crítico todo acerto.
 */
export function attackResult(total, critical, defense, { autoHit = false, critOnHit = false } = {}) {
  let tier = autoHit ? "life-stamina" : attackDamageTier(total, defense.armorClass, defense.evasion);
  if (critical && tier === "miss") tier = "stamina";
  const hit = tier !== "miss";
  return { tier, hit, critical: Boolean(critical) || (hit && critOnHit), automatic: autoHit };
}

/** Quanto do dano vale conforme o resultado da salvaguarda do alvo. */
export function saveMultiplier(result, onSuccess = "none") {
  if (result !== "pass") return 1;
  return onSuccess === "half" ? 0.5 : 0;
}

/** Onde o dano de uma atividade cai: o ataque segue CA/Evasão; as demais seguem o campo "aplica em". */
export function damageTargets(kind, applies, tier) {
  if (kind === "attack") return tier === "life-stamina" ? { stamina: true, life: true } : tier === "stamina" ? { stamina: true, life: false } : { stamina: false, life: false };
  return { stamina: applies !== "life", life: applies !== "stamina" };
}

/** Efeitos (aspecto/stamina/vida/condição) → variações com sinal já avaliadas. */
export function effectDelta(effect, amount) {
  const value = Math.abs(n(amount));
  return effect.mode === "decrease" ? -value : value;
}

export const WOUND_HEAL_NONE = -1;
export const woundOptions = log => (log ?? []).map((entry, index) => ({ index, ...entry })).filter(entry => n(entry.remaining) > 0);
export const _int = integer;
